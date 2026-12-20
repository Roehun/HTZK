import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { basename } from 'node:path';
import { In, Repository } from 'typeorm';
import * as XLSX from 'xlsx';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { isExcelFile, resolveStorageKey } from '../../config/storage.config';
import { AuditService } from '../system/audit.service';
import { ImportTask, ImportTaskStatus, ImportTaskType } from '../system/entities/import-task.entity';
import { QuestionBlankAnswer } from './entities/question-blank-answer.entity';
import { QuestionCategory } from './entities/question-category.entity';
import { QuestionOption } from './entities/question-option.entity';
import { QuestionRubric } from './entities/question-rubric.entity';
import { Question, QuestionType } from './entities/question.entity';
import { QuestionService } from './question.service';

interface RowError {
  row: number;
  reason: string;
}

interface ValidRow {
  row: number;
  categoryId: string;
  type: number;
  stem: string;
  difficulty: number;
  standardAnswer: string | string[] | null;
  options: Array<{ optionKey: string; content: string; isCorrect: number; sortNo: number }>;
  blankAnswers: Array<{ blankIndex: number; acceptableAnswers: string[]; score: string; caseSensitive: number }>;
  rubrics: Array<{ content: string; score: string; sortNo: number }>;
  blankCount: number;
  scoreSuggest: string | null;
  sortNo: number | null;
}

interface ParsedResult {
  totalRows: number;
  valid: ValidRow[];
  errors: RowError[];
}

const HEADERS = [
  '分类名称',
  '题型',
  '题干',
  '选项A',
  '选项B',
  '选项C',
  '选项D',
  '选项E',
  '选项F',
  '正确答案',
  '解析',
  '难度',
  '建议分值',
  '排序号',
  '填空答案',
  '评分要点',
];
const REQUIRED_HEADERS = ['分类名称', '题型', '题干'];

/** 超过该行数时改为后台异步导入，前端通过任务状态轮询进度（Q-04） */
const ASYNC_ROW_THRESHOLD = 500;

const TYPE_MAP: Record<string, QuestionType> = {
  单选: QuestionType.SINGLE,
  单选题: QuestionType.SINGLE,
  多选: QuestionType.MULTIPLE,
  多选题: QuestionType.MULTIPLE,
  判断: QuestionType.JUDGE,
  判断题: QuestionType.JUDGE,
  填空: QuestionType.BLANK,
  填空题: QuestionType.BLANK,
  问答: QuestionType.ESSAY,
  问答题: QuestionType.ESSAY,
  简答: QuestionType.ESSAY,
  简答题: QuestionType.ESSAY,
};

const DIFFICULTY_MAP: Record<string, number> = { 易: 1, 简单: 1, 1: 1, 中: 2, 中等: 2, 2: 2, 难: 3, 困难: 3, 3: 3 };

/**
 * 题目批量导入（Q-04）：统一模板 → 全量预校验并逐行报错 → 确认后写入。
 * 超过阈值的文件转后台异步执行，任务状态可轮询。
 */
@Injectable()
export class QuestionImportService {
  constructor(
    @InjectRepository(Question) private readonly questions: Repository<Question>,
    @InjectRepository(QuestionCategory) private readonly categories: Repository<QuestionCategory>,
    @InjectRepository(ImportTask) private readonly tasks: Repository<ImportTask>,
    private readonly questionService: QuestionService,
    private readonly audit: AuditService,
  ) {}

  buildTemplate(): Buffer {
    const worksheet = XLSX.utils.aoa_to_sheet([
      HEADERS,
      [
        '安全生产',
        '单选',
        '进入生产区域前必须佩戴的个人防护用品是？',
        '安全帽',
        '手套',
        '口罩',
        '耳塞',
        '',
        '',
        'A',
        '进入生产区域必须佩戴安全帽',
        '易',
        2,
        1,
        '',
        '',
      ],
      [
        '安全生产',
        '填空',
        '安全生产的三级教育包括____、____、____。',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '依次为厂级、车间级、班组级',
        '中',
        6,
        2,
        '厂级|公司级;车间级;班组级',
        '',
      ],
    ]);
    worksheet['!cols'] = [
      { wch: 14 },
      { wch: 10 },
      { wch: 40 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 12 },
      { wch: 30 },
      { wch: 8 },
      { wch: 10 },
      { wch: 10 },
      { wch: 30 },
      { wch: 30 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, '题目导入');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  async preview(file: Express.Multer.File | undefined, operatorId: string, requestId: string | null) {
    if (!file) {
      throw new BizException(ErrorCode.PARAM_INVALID, '请选择要导入的 Excel 文件');
    }
    if (!isExcelFile(file.originalname)) {
      throw new BizException(ErrorCode.PARAM_INVALID, '仅支持 .xlsx 或 .xls 格式的文件');
    }
    const maxSizeMb = Number(process.env.IMPORT_MAX_FILE_MB ?? 5);
    if (file.size > maxSizeMb * 1024 * 1024) {
      throw new BizException(ErrorCode.PARAM_INVALID, `文件大小不能超过 ${maxSizeMb}MB`);
    }

    const parsed = await this.parseAndValidate(file.path);
    const task = await this.tasks.save(
      this.tasks.create({
        taskType: ImportTaskType.QUESTION,
        fileName: file.originalname.slice(0, 300),
        storageKey: `imports/${basename(file.path)}`,
        status: parsed.valid.length > 0 ? ImportTaskStatus.VALIDATED : ImportTaskStatus.FAILED,
        totalRows: parsed.totalRows,
        successRows: 0,
        failedRows: parsed.errors.length,
        errorSummary: this.buildErrorSummary(parsed),
        createdBy: operatorId,
      }),
    );

    await this.audit.record({
      operatorId,
      module: 'QUESTION',
      action: 'IMPORT',
      targetType: 'IMPORT_TASK',
      targetId: task.id,
      after: {
        stage: 'VALIDATE',
        totalRows: parsed.totalRows,
        validRows: parsed.valid.length,
        failedRows: parsed.errors.length,
      },
      requestId,
    });

    return {
      taskId: task.id,
      totalRows: parsed.totalRows,
      validRows: parsed.valid.length,
      failedRows: parsed.errors.length,
      errors: parsed.errors.slice(0, 50),
    };
  }

  /** 确认导入：行数较少时同步执行，超过阈值转后台任务并立即返回 */
  async confirm(taskId: string, operatorId: string, requestId: string | null) {
    const task = await this.tasks.findOne({ where: { id: taskId } });
    if (!task) {
      throw new BizException(ErrorCode.NOT_FOUND, '导入任务不存在', HttpStatus.NOT_FOUND);
    }
    if (task.taskType !== ImportTaskType.QUESTION) {
      throw new BizException(ErrorCode.PARAM_INVALID, '仅支持题目导入任务');
    }
    if (task.status !== ImportTaskStatus.VALIDATED) {
      throw new BizException(ErrorCode.CONFLICT, '该任务已处理或校验未通过，不能导入', HttpStatus.CONFLICT);
    }

    const parsed = await this.parseAndValidate(resolveStorageKey(task.storageKey));
    if (parsed.valid.length === 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, '没有可导入的有效数据，请修正错误后重新上传');
    }

    const startedAt = new Date();
    if (parsed.totalRows > ASYNC_ROW_THRESHOLD) {
      await this.tasks.update(task.id, { status: ImportTaskStatus.IMPORTING, startedAt });
      void this.runImport(task.id, parsed, operatorId, requestId);
      return {
        taskId: task.id,
        status: ImportTaskStatus.IMPORTING,
        async: true,
        totalRows: parsed.totalRows,
      };
    }

    await this.tasks.update(task.id, { status: ImportTaskStatus.IMPORTING, startedAt });
    const result = await this.runImport(task.id, parsed, operatorId, requestId);
    return { ...result, async: false };
  }

  /** 错误报告：把逐行错误导出为 Excel，便于业务人员修正后重传 */
  async buildErrorReport(taskId: string): Promise<Buffer> {
    const task = await this.tasks.findOne({ where: { id: taskId } });
    if (!task) {
      throw new BizException(ErrorCode.NOT_FOUND, '导入任务不存在', HttpStatus.NOT_FOUND);
    }
    const summary = (task.errorSummary ?? {}) as { errors?: RowError[] };
    const rows: Array<[number | string, string]> = [['行号', '错误原因']];
    for (const error of summary.errors ?? []) {
      rows.push([error.row, error.reason]);
    }
    if (rows.length === 1) {
      rows.push(['-', '本次导入没有错误记录']);
    }
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    worksheet['!cols'] = [{ wch: 10 }, { wch: 60 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, '错误报告');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  private async runImport(
    taskId: string,
    parsed: ParsedResult,
    operatorId: string,
    requestId: string | null,
  ): Promise<{ taskId: string; imported: number; failed: number; status: ImportTaskStatus; errors: RowError[] }> {
    const errors = [...parsed.errors];
    let imported = 0;

    const seenStems = new Set<string>();
    const maxSortByCategory = await this.loadMaxSortNo(parsed.valid.map((row) => row.categoryId));

    for (const row of parsed.valid) {
      const key = `${row.categoryId}|${row.type}|${row.stem}`;
      if (seenStems.has(key)) {
        errors.push({ row: row.row, reason: '与文件内其他行的题型、分类和题干重复' });
        continue;
      }
      seenStems.add(key);

      const existed = await this.questions.findOne({
        where: { categoryId: row.categoryId, type: row.type, stem: row.stem },
        select: ['id'],
      });
      if (existed) {
        errors.push({ row: row.row, reason: '同分类下已存在相同题干的题目' });
        continue;
      }

      let sortNo = row.sortNo;
      if (sortNo === null) {
        sortNo = (maxSortByCategory.get(row.categoryId) ?? 0) + 1;
      }
      maxSortByCategory.set(row.categoryId, Math.max(maxSortByCategory.get(row.categoryId) ?? 0, sortNo));

      try {
        await this.questions.manager.transaction(async (manager) => {
          const question = await manager.getRepository(Question).save(
            manager.getRepository(Question).create({
              categoryId: row.categoryId,
              type: row.type,
              stem: row.stem,
              difficulty: row.difficulty,
              standardAnswer: row.standardAnswer,
              analysis: null,
              blankCount: row.blankCount,
              scoreSuggest: row.scoreSuggest,
              sortNo,
              status: 1,
              source: 'IMPORT',
              createdBy: operatorId,
              updatedBy: operatorId,
            }),
          );
          if (row.options.length > 0) {
            await manager.getRepository(QuestionOption).insert(
              row.options.map((option) => ({ ...option, questionId: question.id })),
            );
          }
          if (row.blankAnswers.length > 0) {
            await manager.getRepository(QuestionBlankAnswer).insert(
              row.blankAnswers.map((blank) => ({ ...blank, questionId: question.id })),
            );
          }
          if (row.rubrics.length > 0) {
            await manager.getRepository(QuestionRubric).insert(
              row.rubrics.map((rubric) => ({ ...rubric, questionId: question.id })),
            );
          }
        });
        imported += 1;
      } catch (error) {
        errors.push({ row: row.row, reason: error instanceof BizException ? error.message : '写入失败，请检查该行数据' });
      }
    }

    const status =
      imported === 0
        ? ImportTaskStatus.FAILED
        : errors.length > 0
          ? ImportTaskStatus.PARTIAL_FAILED
          : ImportTaskStatus.SUCCESS;

    await this.tasks.update(taskId, {
      status,
      successRows: imported,
      failedRows: errors.length,
      errorSummary: { errorTotal: errors.length, validRows: parsed.valid.length, errors: errors.slice(0, 500) },
      finishedAt: new Date(),
    });

    await this.audit.record({
      operatorId,
      module: 'QUESTION',
      action: 'IMPORT',
      targetType: 'IMPORT_TASK',
      targetId: taskId,
      after: { stage: 'IMPORT', imported, failedRows: errors.length },
      requestId,
    });

    return { taskId, imported, failed: errors.length, status, errors: errors.slice(0, 50) };
  }

  private async loadMaxSortNo(categoryIds: string[]): Promise<Map<string, number>> {
    const unique = [...new Set(categoryIds)];
    if (unique.length === 0) {
      return new Map();
    }
    const rows = await this.questions
      .createQueryBuilder('question')
      .select('question.categoryId', 'categoryId')
      .addSelect('MAX(question.sortNo)', 'maxSortNo')
      .where('question.categoryId IN (:...categoryIds)', { categoryIds: unique })
      .groupBy('question.categoryId')
      .getRawMany<{ categoryId: string; maxSortNo: string | null }>();
    return new Map(rows.map((row) => [String(row.categoryId), Number(row.maxSortNo ?? 0)]));
  }

  private async parseAndValidate(filePath: string): Promise<ParsedResult> {
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.readFile(filePath);
    } catch {
      throw new BizException(ErrorCode.PARAM_INVALID, 'Excel 文件解析失败，请使用导入模板重新填写');
    }
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new BizException(ErrorCode.PARAM_INVALID, '文件中没有工作表');
    }

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
      header: 1,
      defval: '',
      blankrows: false,
    });
    const header = (matrix[0] ?? []).map((cell) => String(cell ?? '').trim());
    const missing = REQUIRED_HEADERS.filter((name) => !header.includes(name));
    if (missing.length > 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, `缺少必填列：${missing.join('、')}，请使用导入模板`);
    }

    const columnOf = (name: string): number => header.indexOf(name);
    const dataRows = matrix
      .slice(1)
      .map((cells, index) => ({ row: index + 2, cells }))
      .filter(({ cells }) => cells.some((cell) => String(cell ?? '').trim() !== ''));

    const maxRows = Number(process.env.IMPORT_MAX_ROWS ?? 2000);
    if (dataRows.length > maxRows) {
      throw new BizException(ErrorCode.PARAM_INVALID, `单次导入不能超过 ${maxRows} 行，请拆分文件后重试`);
    }

    const cell = (row: { cells: unknown[] }, name: string): string => {
      const index = columnOf(name);
      return index < 0 ? '' : String(row.cells[index] ?? '').trim();
    };

    const categoryNames = [...new Set(dataRows.map((row) => cell(row, '分类名称')).filter(Boolean))];
    const categoryMap = new Map<string, QuestionCategory>();
    if (categoryNames.length > 0) {
      const categories = await this.categories.find({ where: { name: In(categoryNames) } });
      for (const category of categories) {
        categoryMap.set(category.name, category);
      }
    }

    const valid: ValidRow[] = [];
    const errors: RowError[] = [];

    for (const row of dataRows) {
      const categoryName = cell(row, '分类名称');
      const typeText = cell(row, '题型');
      const stem = cell(row, '题干');

      if (!categoryName) {
        errors.push({ row: row.row, reason: '分类名称不能为空' });
        continue;
      }
      if (!stem) {
        errors.push({ row: row.row, reason: '题干不能为空' });
        continue;
      }
      if (stem.length > 5000) {
        errors.push({ row: row.row, reason: '题干长度不能超过 5000 个字符' });
        continue;
      }
      const category = categoryMap.get(categoryName);
      if (!category) {
        errors.push({ row: row.row, reason: `分类「${categoryName}」不存在，请先在题库分类中创建` });
        continue;
      }
      if (category.status !== 1) {
        errors.push({ row: row.row, reason: `分类「${categoryName}」已停用` });
        continue;
      }
      const type = TYPE_MAP[typeText];
      if (!type) {
        errors.push({ row: row.row, reason: '题型必须为单选、多选、判断、填空或问答' });
        continue;
      }
      const difficulty = DIFFICULTY_MAP[cell(row, '难度') || '中'];
      if (!difficulty) {
        errors.push({ row: row.row, reason: '难度必须为易、中、难或 1/2/3' });
        continue;
      }

      const scoreText = cell(row, '建议分值');
      const scoreSuggest = scoreText === '' ? undefined : Number(scoreText);
      if (scoreText !== '' && (!Number.isFinite(scoreSuggest as number) || (scoreSuggest as number) < 0)) {
        errors.push({ row: row.row, reason: '建议分值必须为不小于 0 的数字' });
        continue;
      }
      const sortText = cell(row, '排序号');
      const sortNo = sortText === '' ? null : Number(sortText);
      if (sortText !== '' && (!Number.isInteger(sortNo) || (sortNo as number) < 0)) {
        errors.push({ row: row.row, reason: '排序号必须为不小于 0 的整数' });
        continue;
      }

      const optionKeys = ['选项A', '选项B', '选项C', '选项D', '选项E', '选项F'];
      const options = optionKeys
        .map((name, index) => ({
          optionKey: String.fromCharCode(65 + index),
          content: cell(row, name),
          isCorrect: 0,
          sortNo: index + 1,
        }))
        .filter((option) => option.content !== '');

      const answerText = cell(row, '正确答案');
      const standardAnswer = this.parseStandardAnswer(type, answerText);

      const blankAnswers = this.parseBlankAnswers(cell(row, '填空答案'));
      const rubrics = this.parseRubrics(cell(row, '评分要点'));

      try {
        const normalized = this.questionService.buildNormalized({
          categoryId: category.id,
          type,
          stem,
          standardAnswer,
          options: options.map((option) => ({ ...option, isCorrect: option.isCorrect })),
          blankAnswers,
          rubrics,
          scoreSuggest,
        });

        valid.push({
          row: row.row,
          categoryId: category.id,
          type,
          stem,
          difficulty,
          standardAnswer: normalized.standardAnswer,
          options: normalized.options,
          blankAnswers: normalized.blankAnswers,
          rubrics: normalized.rubrics,
          blankCount: normalized.blankCount,
          scoreSuggest: scoreSuggest === undefined ? null : scoreSuggest.toFixed(2),
          sortNo,
        });
      } catch (error) {
        errors.push({ row: row.row, reason: error instanceof BizException ? error.message : '题目校验未通过' });
      }
    }

    return { totalRows: dataRows.length, valid, errors };
  }

  private parseStandardAnswer(type: QuestionType, text: string): string | string[] | null {
    if (!text) {
      return null;
    }
    if (type === QuestionType.JUDGE || type === QuestionType.ESSAY) {
      return text;
    }
    const keys = text
      .split(/[,，、\s]+/)
      .flatMap((item) => (item.length > 1 && /^[A-Za-z]+$/.test(item) ? item.split('') : [item]))
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean);
    if (keys.length === 0) {
      return null;
    }
    return type === QuestionType.SINGLE ? keys[0] : keys;
  }

  /** 分号分隔每个空，竖线分隔同空的可接受答案 */
  private parseBlankAnswers(text: string): Array<{ blankIndex: number; acceptableAnswers: string[]; caseSensitive?: number }> {
    if (!text) {
      return [];
    }
    return text
      .split(/[;；]/)
      .map((segment) => segment.trim())
      .filter(Boolean)
      .map((segment, index) => ({
        blankIndex: index + 1,
        acceptableAnswers: segment
          .split(/[|｜]/)
          .map((item) => item.trim())
          .filter(Boolean),
      }));
  }

  /** 分号分隔多个要点，冒号后的数字为该要点分值 */
  private parseRubrics(text: string): Array<{ content: string; score: number; sortNo: number }> {
    if (!text) {
      return [];
    }
    return text
      .split(/[;；]/)
      .map((segment) => segment.trim())
      .filter(Boolean)
      .map((segment, index) => {
        const [content, scoreText] = segment.split(/[:：]/);
        return {
          content: (content ?? '').trim(),
          score: Number(scoreText ?? 0) || 0,
          sortNo: index + 1,
        };
      })
      .filter((item) => item.content !== '');
  }

  private buildErrorSummary(parsed: ParsedResult): Record<string, unknown> {
    return {
      errorTotal: parsed.errors.length,
      validRows: parsed.valid.length,
      errors: parsed.errors.slice(0, 500),
    };
  }
}
