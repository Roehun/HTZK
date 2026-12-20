import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { normalizeStandardAnswer } from '../../common/utils/answer.util';
import { round2, toScore } from '../../common/utils/score.util';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { AuditService } from '../system/audit.service';
import { PaperQuestion } from '../exam/entities/paper-question.entity';
import { CreateQuestionDto, QueryQuestionDto, UpdateQuestionDto } from './dto/question.dto';
import { QuestionBlankAnswer } from './entities/question-blank-answer.entity';
import { QuestionCategory } from './entities/question-category.entity';
import { QuestionOption } from './entities/question-option.entity';
import { QuestionRubric } from './entities/question-rubric.entity';
import { Question, QuestionType } from './entities/question.entity';
import { QuestionCategoryService } from './question-category.service';

export interface QuestionOptionView {
  optionKey: string;
  content: string;
  isCorrect: number;
  sortNo: number;
}

export interface QuestionBlankView {
  blankIndex: number;
  acceptableAnswers: string[];
  score: string;
  caseSensitive: number;
}

export interface QuestionRubricView {
  id: string;
  content: string;
  score: string;
  sortNo: number;
}

export interface QuestionView {
  id: string;
  categoryId: string;
  categoryName: string | null;
  type: QuestionType;
  stem: string;
  difficulty: number;
  standardAnswer: string | string[] | null;
  analysis: string | null;
  blankCount: number;
  scoreSuggest: string | null;
  sortNo: number;
  status: number;
  source: string;
  options: QuestionOptionView[];
  blankAnswers: QuestionBlankView[];
  rubrics: QuestionRubricView[];
  createdAt: Date;
  updatedAt: Date;
}

export interface QuestionPage {
  items: QuestionView[];
  total: number;
  page: number;
  pageSize: number;
}

export interface QuestionBundle {
  question: Question;
  options: QuestionOption[];
  blankAnswers: QuestionBlankAnswer[];
  rubrics: QuestionRubric[];
}

/** 题库维护（Q-01 ~ Q-09）：题目 CRUD、上下架、检索与详情装配 */
@Injectable()
export class QuestionService {
  constructor(
    @InjectRepository(Question) private readonly questions: Repository<Question>,
    @InjectRepository(QuestionOption) private readonly options: Repository<QuestionOption>,
    @InjectRepository(QuestionBlankAnswer) private readonly blanks: Repository<QuestionBlankAnswer>,
    @InjectRepository(QuestionRubric) private readonly rubrics: Repository<QuestionRubric>,
    @InjectRepository(QuestionCategory) private readonly categories: Repository<QuestionCategory>,
    @InjectRepository(PaperQuestion) private readonly paperQuestions: Repository<PaperQuestion>,
    private readonly categoryService: QuestionCategoryService,
    private readonly audit: AuditService,
  ) {}

  async list(query: QueryQuestionDto): Promise<QuestionPage> {
    const qb = this.questions.createQueryBuilder('question');
    if (query.categoryId) {
      const categoryIds = query.includeChildren
        ? await this.categoryService.collectDescendantIds(query.categoryId)
        : [query.categoryId];
      qb.andWhere('question.categoryId IN (:...categoryIds)', { categoryIds });
    }
    if (query.type !== undefined) {
      qb.andWhere('question.type = :type', { type: query.type });
    }
    if (query.difficulty !== undefined) {
      qb.andWhere('question.difficulty = :difficulty', { difficulty: query.difficulty });
    }
    if (query.status !== undefined) {
      qb.andWhere('question.status = :status', { status: query.status });
    }
    const keyword = query.keyword?.trim();
    if (keyword) {
      qb.andWhere('question.stem LIKE :keyword', { keyword: `%${keyword}%` });
    }

    qb.orderBy('question.sortNo', 'ASC')
      .addOrderBy('question.id', 'ASC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const bundles = await this.loadBundles(rows.map((row) => row.id));
    const categoryNames = await this.loadCategoryNames(rows.map((row) => row.categoryId));
    return {
      items: rows.map((row) => this.toView(bundles.get(row.id), categoryNames.get(row.categoryId) ?? null)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async detail(id: string): Promise<QuestionView> {
    const question = await this.findOrFail(id);
    const bundles = await this.loadBundles([id]);
    const categoryNames = await this.loadCategoryNames([question.categoryId]);
    return this.toView(bundles.get(id), categoryNames.get(question.categoryId) ?? null);
  }

  async create(dto: CreateQuestionDto, operatorId: string, requestId: string | null): Promise<QuestionView> {
    const category = await this.categoryService.findOrFail(dto.categoryId);
    if (category.status !== 1) {
      throw new BizException(ErrorCode.CONFLICT, '分类已停用，不能新增题目', HttpStatus.CONFLICT);
    }
    const normalized = this.buildNormalized(dto);
    await this.assertNotDuplicated(dto.categoryId, dto.type, dto.stem.trim(), null);

    const sortNo = dto.sortNo ?? (await this.nextSortNo(dto.categoryId));
    const saved = await this.questions.manager.transaction(async (manager) => {
      const question = await manager.getRepository(Question).save(
        manager.getRepository(Question).create({
          categoryId: dto.categoryId,
          type: dto.type,
          stem: dto.stem.trim(),
          difficulty: dto.difficulty ?? 2,
          standardAnswer: normalized.standardAnswer,
          analysis: dto.analysis?.trim() || null,
          blankCount: normalized.blankCount,
          scoreSuggest: dto.scoreSuggest === undefined ? null : toScore(dto.scoreSuggest),
          sortNo,
          status: dto.status ?? 1,
          source: 'MANUAL',
          createdBy: operatorId,
          updatedBy: operatorId,
        }),
      );
      await this.replaceChildren(manager, question.id, normalized);
      return question;
    });

    await this.audit.record({
      operatorId,
      module: 'QUESTION',
      action: 'CREATE',
      targetType: 'QUESTION',
      targetId: saved.id,
      after: this.snapshot(saved),
      requestId,
    });
    return this.detail(saved.id);
  }

  async update(id: string, dto: UpdateQuestionDto, operatorId: string, requestId: string | null): Promise<QuestionView> {
    const question = await this.findOrFail(id);
    const before = this.snapshot(question);
    const bundles = await this.loadBundles([id]);
    const current = bundles.get(id);

    const nextType = dto.type ?? question.type;
    const nextCategoryId = dto.categoryId ?? question.categoryId;
    const nextStem = (dto.stem ?? question.stem).trim();

    if (dto.categoryId !== undefined && dto.categoryId !== question.categoryId) {
      const category = await this.categoryService.findOrFail(dto.categoryId);
      if (category.status !== 1) {
        throw new BizException(ErrorCode.CONFLICT, '分类已停用，不能移动到该分类', HttpStatus.CONFLICT);
      }
    }
    if (nextType !== question.type || nextCategoryId !== question.categoryId || nextStem !== question.stem) {
      await this.assertNotDuplicated(nextCategoryId, nextType, nextStem, question.id);
    }

    const normalized = this.buildNormalized({
      categoryId: nextCategoryId,
      type: nextType,
      stem: nextStem,
      standardAnswer: dto.standardAnswer !== undefined ? dto.standardAnswer : question.standardAnswer,
      options: dto.options ?? current?.options.map((item) => ({
        optionKey: item.optionKey,
        content: item.content,
        isCorrect: item.isCorrect,
      })),
      blankAnswers:
        dto.blankAnswers ??
        current?.blankAnswers.map((item) => ({
          blankIndex: item.blankIndex,
          acceptableAnswers: item.acceptableAnswers,
          caseSensitive: item.caseSensitive,
        })),
      rubrics:
        dto.rubrics ??
        current?.rubrics.map((item) => ({
          content: item.content,
          score: Number(item.score),
          sortNo: item.sortNo,
        })),
      scoreSuggest: dto.scoreSuggest,
    });

    question.type = nextType;
    question.categoryId = nextCategoryId;
    question.stem = nextStem;
    if (dto.difficulty !== undefined) {
      question.difficulty = dto.difficulty;
    }
    question.standardAnswer = normalized.standardAnswer;
    if (dto.analysis !== undefined) {
      question.analysis = dto.analysis.trim() || null;
    }
    question.blankCount = normalized.blankCount;
    if (dto.scoreSuggest !== undefined) {
      question.scoreSuggest = toScore(dto.scoreSuggest);
    }
    if (dto.sortNo !== undefined) {
      question.sortNo = dto.sortNo;
    }
    question.updatedBy = operatorId;

    await this.questions.manager.transaction(async (manager) => {
      await manager.getRepository(Question).save(question);
      await this.replaceChildren(manager, question.id, normalized);
    });

    await this.audit.record({
      operatorId,
      module: 'QUESTION',
      action: 'UPDATE',
      targetType: 'QUESTION',
      targetId: question.id,
      before,
      after: this.snapshot(question),
      requestId,
    });
    return this.detail(question.id);
  }

  /** 停用不影响历史试卷与成绩（Q-05） */
  async setStatus(id: string, status: number, operatorId: string, requestId: string | null): Promise<QuestionView> {
    const question = await this.findOrFail(id);
    if (question.status !== status) {
      const before = { status: question.status };
      question.status = status;
      question.updatedBy = operatorId;
      await this.questions.save(question);
      await this.audit.record({
        operatorId,
        module: 'QUESTION',
        action: 'UPDATE',
        targetType: 'QUESTION',
        targetId: question.id,
        before,
        after: { status },
        requestId,
      });
    }
    return this.detail(id);
  }

  /** 删除：已被试卷引用的题目不允许物理删除，只能停用 */
  async remove(id: string, operatorId: string, requestId: string | null): Promise<void> {
    const question = await this.findOrFail(id);
    const referenced = await this.paperQuestions.count({ where: { questionId: question.id } });
    if (referenced > 0) {
      throw new BizException(ErrorCode.CONFLICT, '题目已被试卷引用，不能删除，可改为停用', HttpStatus.CONFLICT);
    }
    await this.questions.manager.transaction(async (manager) => {
      await manager.getRepository(QuestionOption).delete({ questionId: question.id });
      await manager.getRepository(QuestionBlankAnswer).delete({ questionId: question.id });
      await manager.getRepository(QuestionRubric).delete({ questionId: question.id });
      await manager.getRepository(Question).delete(question.id);
    });
    await this.audit.record({
      operatorId,
      module: 'QUESTION',
      action: 'DELETE',
      targetType: 'QUESTION',
      targetId: question.id,
      before: this.snapshot(question),
      requestId,
    });
  }

  /** 供练习、组卷复用：批量装载题目及其选项、填空答案与评分要点 */
  async loadBundles(ids: string[]): Promise<Map<string, QuestionBundle>> {
    const unique = [...new Set(ids)].filter(Boolean);
    if (unique.length === 0) {
      return new Map();
    }
    const [questions, options, blanks, rubrics] = await Promise.all([
      this.questions.find({ where: { id: In(unique) } }),
      this.options.find({ where: { questionId: In(unique) }, order: { sortNo: 'ASC', id: 'ASC' } }),
      this.blanks.find({ where: { questionId: In(unique) }, order: { blankIndex: 'ASC' } }),
      this.rubrics.find({ where: { questionId: In(unique) }, order: { sortNo: 'ASC', id: 'ASC' } }),
    ]);

    const result = new Map<string, QuestionBundle>();
    for (const question of questions) {
      result.set(question.id, {
        question,
        options: options.filter((item) => item.questionId === question.id),
        blankAnswers: blanks.filter((item) => item.questionId === question.id),
        rubrics: rubrics.filter((item) => item.questionId === question.id),
      });
    }
    return result;
  }

  async findOrFail(id: string): Promise<Question> {
    const question = await this.questions.findOne({ where: { id } });
    if (!question) {
      throw new BizException(ErrorCode.NOT_FOUND, '题目不存在', HttpStatus.NOT_FOUND);
    }
    return question;
  }

  /** 状态与题型白名单校验，组卷时复用 */
  assertUsable(question: Question, enabledTypes: number[]): void {
    if (question.status !== 1) {
      throw new BizException(ErrorCode.PARAM_INVALID, `题目「${question.stem.slice(0, 20)}」已停用，不能加入试卷`);
    }
    if (!enabledTypes.includes(question.type)) {
      throw new BizException(ErrorCode.PARAM_INVALID, `题目「${question.stem.slice(0, 20)}」的题型不在试卷启用题型内`);
    }
  }

  private async nextSortNo(categoryId: string): Promise<number> {
    const row = await this.questions
      .createQueryBuilder('question')
      .select('MAX(question.sortNo)', 'maxSortNo')
      .where('question.categoryId = :categoryId', { categoryId })
      .getRawOne<{ maxSortNo: string | null }>();
    return Number(row?.maxSortNo ?? 0) + 1;
  }

  private async assertNotDuplicated(
    categoryId: string,
    type: number,
    stem: string,
    selfId: string | null,
  ): Promise<void> {
    const existing = await this.questions.findOne({ where: { categoryId, type, stem } });
    if (existing && existing.id !== selfId) {
      throw new BizException(ErrorCode.CONFLICT, '同分类下已存在相同题干的题目', HttpStatus.CONFLICT);
    }
  }

  /** 题型规则校验（Q-03）：按题型收敛为标准答案、选项、填空与评分要点；手工录入与批量导入共用 */
  buildNormalized(input: {
    categoryId?: string;
    type: number;
    stem: string;
    standardAnswer?: string | string[] | null;
    options?: Array<{ optionKey: string; content: string; isCorrect?: number }>;
    blankAnswers?: Array<{ blankIndex: number; acceptableAnswers: string[]; caseSensitive?: number }>;
    rubrics?: Array<{ content: string; score: number; sortNo?: number }>;
    scoreSuggest?: number;
  }): {
    standardAnswer: string | string[] | null;
    options: Array<{ optionKey: string; content: string; isCorrect: number; sortNo: number }>;
    blankAnswers: Array<{ blankIndex: number; acceptableAnswers: string[]; score: string; caseSensitive: number }>;
    rubrics: Array<{ content: string; score: string; sortNo: number }>;
    blankCount: number;
  } {
    if (!input.stem || !input.stem.trim()) {
      throw new BizException(ErrorCode.PARAM_INVALID, '题干不能为空');
    }

    const type = input.type;
    if (![1, 2, 3, 4, 5].includes(type)) {
      throw new BizException(ErrorCode.PARAM_INVALID, '题型不合法');
    }

    if (type === QuestionType.SINGLE || type === QuestionType.MULTIPLE) {
      const options = (input.options ?? []).map((item, index) => ({
        optionKey: item.optionKey.trim().toUpperCase(),
        content: item.content.trim(),
        isCorrect: item.isCorrect ?? 0,
        sortNo: index + 1,
      }));
      if (options.length < 2) {
        throw new BizException(ErrorCode.PARAM_INVALID, '选择题至少需要两个选项');
      }
      const keys = new Set<string>();
      for (const option of options) {
        if (!/^[A-Z]$/.test(option.optionKey)) {
          throw new BizException(ErrorCode.PARAM_INVALID, '选项标识必须为单个大写字母');
        }
        if (keys.has(option.optionKey)) {
          throw new BizException(ErrorCode.PARAM_INVALID, `选项标识 ${option.optionKey} 重复`);
        }
        keys.add(option.optionKey);
        if (!option.content) {
          throw new BizException(ErrorCode.PARAM_INVALID, `选项 ${option.optionKey} 内容不能为空`);
        }
      }

      let correctKeys = options.filter((item) => item.isCorrect === 1).map((item) => item.optionKey);
      const declared = normalizeStandardAnswer(input.standardAnswer);
      if (correctKeys.length === 0 && declared) {
        correctKeys = (Array.isArray(declared) ? declared : [declared]).map((item) => String(item).toUpperCase());
      }
      correctKeys = [...new Set(correctKeys)].sort();
      const unknown = correctKeys.filter((key) => !keys.has(key));
      if (unknown.length > 0) {
        throw new BizException(ErrorCode.PARAM_INVALID, `标准答案 ${unknown.join('、')} 不在选项中`);
      }

      if (type === QuestionType.SINGLE) {
        if (correctKeys.length !== 1) {
          throw new BizException(ErrorCode.PARAM_INVALID, '单选题必须且只能有一个正确答案');
        }
        this.markCorrect(options, correctKeys);
        return {
          standardAnswer: correctKeys[0],
          options,
          blankAnswers: [],
          rubrics: [],
          blankCount: 0,
        };
      }

      if (correctKeys.length < 2) {
        throw new BizException(ErrorCode.PARAM_INVALID, '多选题至少需要两个正确答案');
      }
      this.markCorrect(options, correctKeys);
      return { standardAnswer: correctKeys, options, blankAnswers: [], rubrics: [], blankCount: 0 };
    }

    if (type === QuestionType.JUDGE) {
      const judge = this.parseJudgeAnswer(input.standardAnswer);
      if (!judge) {
        throw new BizException(ErrorCode.PARAM_INVALID, '判断题答案必须为正确或错误');
      }
      return { standardAnswer: judge, options: [], blankAnswers: [], rubrics: [], blankCount: 0 };
    }

    if (type === QuestionType.BLANK) {
      const blanks = (input.blankAnswers ?? []).map((item) => ({
        blankIndex: item.blankIndex,
        acceptableAnswers: item.acceptableAnswers.map((answer) => answer.trim()).filter(Boolean),
        caseSensitive: item.caseSensitive ?? 0,
      }));
      if (blanks.length === 0) {
        throw new BizException(ErrorCode.PARAM_INVALID, '填空题必须配置每空可接受答案');
      }
      const sorted = [...blanks].sort((a, b) => a.blankIndex - b.blankIndex);
      sorted.forEach((item, index) => {
        if (item.blankIndex !== index + 1) {
          throw new BizException(ErrorCode.PARAM_INVALID, '填空题空序号必须从 1 开始且连续');
        }
        if (item.acceptableAnswers.length === 0) {
          throw new BizException(ErrorCode.PARAM_INVALID, `第 ${item.blankIndex} 空至少配置一个可接受答案`);
        }
      });

      const totalScore = input.scoreSuggest;
      const blanksWithScore = sorted.map((item) => {
        const per = totalScore ? round2(totalScore / sorted.length) : 0;
        return {
          blankIndex: item.blankIndex,
          acceptableAnswers: item.acceptableAnswers,
          score: toScore(per),
          caseSensitive: item.caseSensitive,
        };
      });
      return { standardAnswer: null, options: [], blankAnswers: blanksWithScore, rubrics: [], blankCount: sorted.length };
    }

    // 问答题：必须有参考答案或评分要点（Q-03）
    const rubrics = (input.rubrics ?? []).map((item, index) => ({
      content: item.content.trim(),
      score: toScore(item.score),
      sortNo: item.sortNo ?? index + 1,
    }));
    const essayAnswer =
      typeof input.standardAnswer === 'string' ? input.standardAnswer.trim() : '';
    if (!essayAnswer && rubrics.length === 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, '问答题必须填写参考答案或评分要点');
    }
    const rubricTotal = rubrics.reduce((total, item) => total + Number(item.score), 0);
    if (input.scoreSuggest !== undefined && rubricTotal > input.scoreSuggest + 0.001) {
      throw new BizException(ErrorCode.PARAM_INVALID, '评分要点分值合计不能超过题目建议分值');
    }
    return {
      standardAnswer: essayAnswer || null,
      options: [],
      blankAnswers: [],
      rubrics,
      blankCount: 0,
    };
  }

  private markCorrect(
    options: Array<{ optionKey: string; content: string; isCorrect: number; sortNo: number }>,
    correctKeys: string[],
  ): void {
    for (const option of options) {
      option.isCorrect = correctKeys.includes(option.optionKey) ? 1 : 0;
    }
  }

  private parseJudgeAnswer(value: string | string[] | null | undefined): string | null {
    const raw = Array.isArray(value) ? value[0] : value;
    if (raw === null || raw === undefined || raw === '') {
      return null;
    }
    const text = String(raw).trim().toLowerCase();
    if (['true', '1', '对', '正确', 't', 'y', 'yes'].includes(text)) {
      return 'true';
    }
    if (['false', '0', '错', '错误', 'f', 'n', 'no'].includes(text)) {
      return 'false';
    }
    return null;
  }

  private async replaceChildren(
    manager: EntityManager,
    questionId: string,
    normalized: {
      options: Array<{ optionKey: string; content: string; isCorrect: number; sortNo: number }>;
      blankAnswers: Array<{ blankIndex: number; acceptableAnswers: string[]; score: string; caseSensitive: number }>;
      rubrics: Array<{ content: string; score: string; sortNo: number }>;
    },
  ): Promise<void> {
    const optionRepo = manager.getRepository(QuestionOption);
    const blankRepo = manager.getRepository(QuestionBlankAnswer);
    const rubricRepo = manager.getRepository(QuestionRubric);
    await optionRepo.delete({ questionId });
    await blankRepo.delete({ questionId });
    await rubricRepo.delete({ questionId });

    if (normalized.options.length > 0) {
      await optionRepo.insert(
        normalized.options.map((item) => ({
          questionId,
          optionKey: item.optionKey,
          content: item.content,
          isCorrect: item.isCorrect,
          sortNo: item.sortNo,
        })),
      );
    }
    if (normalized.blankAnswers.length > 0) {
      await blankRepo.insert(
        normalized.blankAnswers.map((item) => ({
          questionId,
          blankIndex: item.blankIndex,
          acceptableAnswers: item.acceptableAnswers,
          score: item.score,
          caseSensitive: item.caseSensitive,
        })),
      );
    }
    if (normalized.rubrics.length > 0) {
      await rubricRepo.insert(
        normalized.rubrics.map((item) => ({
          questionId,
          content: item.content,
          score: item.score,
          sortNo: item.sortNo,
        })),
      );
    }
  }

  private async loadCategoryNames(ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) {
      return new Map();
    }
    const rows = await this.categories.find({ where: { id: In(unique) }, select: ['id', 'name'] });
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  private toView(bundle: QuestionBundle | undefined, categoryName: string | null): QuestionView {
    if (!bundle) {
      throw new BizException(ErrorCode.NOT_FOUND, '题目不存在', HttpStatus.NOT_FOUND);
    }
    const { question } = bundle;
    return {
      id: question.id,
      categoryId: question.categoryId,
      categoryName,
      type: question.type,
      stem: question.stem,
      difficulty: question.difficulty,
      standardAnswer: question.standardAnswer,
      analysis: question.analysis,
      blankCount: question.blankCount,
      scoreSuggest: question.scoreSuggest,
      sortNo: question.sortNo,
      status: question.status,
      source: question.source,
      options: bundle.options.map((item) => ({
        optionKey: item.optionKey,
        content: item.content,
        isCorrect: item.isCorrect,
        sortNo: item.sortNo,
      })),
      blankAnswers: bundle.blankAnswers.map((item) => ({
        blankIndex: item.blankIndex,
        acceptableAnswers: item.acceptableAnswers,
        score: item.score,
        caseSensitive: item.caseSensitive,
      })),
      rubrics: bundle.rubrics.map((item) => ({
        id: item.id,
        content: item.content,
        score: item.score,
        sortNo: item.sortNo,
      })),
      createdAt: question.createdAt,
      updatedAt: question.updatedAt,
    };
  }

  private snapshot(question: Question): Record<string, unknown> {
    return {
      categoryId: question.categoryId,
      type: question.type,
      stem: question.stem,
      difficulty: question.difficulty,
      standardAnswer: question.standardAnswer,
      status: question.status,
      sortNo: question.sortNo,
    };
  }
}
