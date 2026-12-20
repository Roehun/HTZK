import { createHash } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { round2, sumScores, toScore } from '../../common/utils/score.util';
import { AuditService } from '../system/audit.service';
import { QuestionCategoryService } from '../question/question-category.service';
import { QuestionService } from '../question/question.service';
import { Question, QuestionType } from '../question/entities/question.entity';
import {
  CreatePaperDto,
  CreateRandomPaperDto,
  QueryPaperDto,
  RandomRuleDto,
  UpdatePaperDto,
} from './dto/paper.dto';
import { Exam, ExamStatus } from './entities/exam.entity';
import { ExamAttempt } from './entities/exam-attempt.entity';
import { PaperQuestion } from './entities/paper-question.entity';
import { PaperSnapshot } from './entities/paper-snapshot.entity';
import { Paper } from './entities/paper.entity';

export interface PaperQuestionView {
  questionId: string;
  type: QuestionType;
  stem: string;
  score: string;
  sortNo: number;
  status: number;
}

export interface PaperView {
  id: string;
  name: string;
  description: string | null;
  composeType: number;
  enabledTypes: number[];
  questionCount: number;
  totalScore: string;
  multiChoiceStrategy: number;
  blankIgnoreCase: number;
  status: number;
  version: number;
  questions?: PaperQuestionView[];
  createdAt: Date;
  updatedAt: Date;
}

export interface PaperPage {
  items: PaperView[];
  total: number;
  page: number;
  pageSize: number;
}

interface SelectedQuestion {
  questionId: string;
  score: number;
}

/** 组卷（PAPER-01 ~ PAPER-04）：手工/随机组卷、总分校验、试卷快照 */
@Injectable()
export class PaperService {
  constructor(
    @InjectRepository(Paper) private readonly papers: Repository<Paper>,
    @InjectRepository(PaperQuestion) private readonly paperQuestions: Repository<PaperQuestion>,
    @InjectRepository(PaperSnapshot) private readonly snapshots: Repository<PaperSnapshot>,
    @InjectRepository(Question) private readonly questions: Repository<Question>,
    @InjectRepository(Exam) private readonly exams: Repository<Exam>,
    @InjectRepository(ExamAttempt) private readonly attempts: Repository<ExamAttempt>,
    private readonly questionService: QuestionService,
    private readonly categoryService: QuestionCategoryService,
    private readonly audit: AuditService,
  ) {}

  async list(query: QueryPaperDto): Promise<PaperPage> {
    const qb = this.papers.createQueryBuilder('paper');
    const keyword = query.keyword?.trim();
    if (keyword) {
      qb.andWhere('paper.name LIKE :keyword', { keyword: `%${keyword}%` });
    }
    if (query.status !== undefined) {
      qb.andWhere('paper.status = :status', { status: query.status });
    }
    qb.orderBy('paper.createdAt', 'DESC')
      .addOrderBy('paper.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    return {
      items: rows.map((row) => this.toView(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async detail(id: string): Promise<PaperView> {
    const paper = await this.findOrFail(id);
    const rows = await this.paperQuestions.find({ where: { paperId: id }, order: { sortNo: 'ASC', id: 'ASC' } });
    const bundles = await this.questionService.loadBundles(rows.map((row) => row.questionId));
    return {
      ...this.toView(paper),
      questions: rows.map((row) => {
        const bundle = bundles.get(row.questionId);
        return {
          questionId: row.questionId,
          type: bundle?.question.type ?? QuestionType.SINGLE,
          stem: bundle?.question.stem ?? '（题目已删除）',
          score: row.score,
          sortNo: row.sortNo,
          status: bundle?.question.status ?? 0,
        };
      }),
    };
  }

  /** 手工组卷：从启用题目中选题并设置每题分值，实时计算总题数与总分 */
  async createManual(dto: CreatePaperDto, operatorId: string, requestId: string | null): Promise<PaperView> {
    const enabledTypes = this.normalizeEnabledTypes(dto.enabledTypes);
    const selected = await this.validateSelection(dto.questions, enabledTypes);
    const totalScore = round2(selected.reduce((total, item) => total + item.score, 0));
    this.assertTotalScore(totalScore);

    const saved = await this.papers.manager.transaction(async (manager) => {
      const paper = await manager.getRepository(Paper).save(
        manager.getRepository(Paper).create({
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          composeType: 1,
          enabledTypes,
          questionCount: selected.length,
          totalScore: toScore(totalScore),
          multiChoiceStrategy: dto.multiChoiceStrategy ?? 1,
          blankIgnoreCase: dto.blankIgnoreCase ?? 1,
          status: 1,
          version: 1,
          createdBy: operatorId,
        }),
      );
      await this.replaceQuestions(manager, paper.id, selected);
      return paper;
    });

    await this.audit.record({
      operatorId,
      module: 'EXAM',
      action: 'CREATE',
      targetType: 'PAPER',
      targetId: saved.id,
      after: { name: saved.name, questionCount: saved.questionCount, totalScore: saved.totalScore },
      requestId,
    });
    return this.detail(saved.id);
  }

  /** 随机组卷预览：只返回抽题结果，不落库；数量不足直接拒绝（PAPER-02） */
  async previewRandom(dto: CreateRandomPaperDto): Promise<{ questions: PaperQuestionView[]; totalScore: string }> {
    const enabledTypes = this.normalizeEnabledTypes(dto.enabledTypes);
    const selected = await this.pickByRules(dto.rules, enabledTypes);
    const bundles = await this.questionService.loadBundles(selected.map((item) => item.questionId));
    return {
      questions: selected.map((item, index) => {
        const bundle = bundles.get(item.questionId);
        return {
          questionId: item.questionId,
          type: bundle?.question.type ?? QuestionType.SINGLE,
          stem: bundle?.question.stem ?? '',
          score: toScore(item.score),
          sortNo: index + 1,
          status: bundle?.question.status ?? 1,
        };
      }),
      totalScore: toScore(sumScores(selected.map((item) => item.score))),
    };
  }

  async createRandom(dto: CreateRandomPaperDto, operatorId: string, requestId: string | null): Promise<PaperView> {
    const enabledTypes = this.normalizeEnabledTypes(dto.enabledTypes);
    const selected = await this.pickByRules(dto.rules, enabledTypes);
    const totalScore = round2(selected.reduce((total, item) => total + item.score, 0));
    this.assertTotalScore(totalScore);

    const saved = await this.papers.manager.transaction(async (manager) => {
      const paper = await manager.getRepository(Paper).save(
        manager.getRepository(Paper).create({
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          composeType: 2,
          enabledTypes,
          questionCount: selected.length,
          totalScore: toScore(totalScore),
          multiChoiceStrategy: dto.multiChoiceStrategy ?? 1,
          blankIgnoreCase: dto.blankIgnoreCase ?? 1,
          status: 1,
          version: 1,
          createdBy: operatorId,
        }),
      );
      await this.replaceQuestions(manager, paper.id, selected);
      return paper;
    });

    await this.audit.record({
      operatorId,
      module: 'EXAM',
      action: 'CREATE',
      targetType: 'PAPER',
      targetId: saved.id,
      after: {
        name: saved.name,
        composeType: 2,
        questionCount: saved.questionCount,
        totalScore: saved.totalScore,
      },
      requestId,
    });
    return this.detail(saved.id);
  }

  /** 修改试卷：已被非草稿考试引用时禁止改动，避免与已有快照不一致 */
  async update(id: string, dto: UpdatePaperDto, operatorId: string, requestId: string | null): Promise<PaperView> {
    const paper = await this.findOrFail(id);
    await this.assertNotInUse(paper.id, '修改');

    const before = {
      name: paper.name,
      totalScore: paper.totalScore,
      questionCount: paper.questionCount,
      status: paper.status,
    };
    const enabledTypes = dto.enabledTypes ? this.normalizeEnabledTypes(dto.enabledTypes) : paper.enabledTypes;

    if (dto.questions) {
      const selected = await this.validateSelection(dto.questions, enabledTypes);
      const totalScore = round2(selected.reduce((total, item) => total + item.score, 0));
      this.assertTotalScore(totalScore);
      await this.papers.manager.transaction(async (manager) => {
        await this.replaceQuestions(manager, paper.id, selected);
        await manager.getRepository(Paper).update(paper.id, {
          questionCount: selected.length,
          totalScore: toScore(totalScore),
          enabledTypes,
          version: paper.version + 1,
          name: dto.name?.trim() ?? paper.name,
          description: dto.description === undefined ? paper.description : dto.description.trim() || null,
          multiChoiceStrategy: dto.multiChoiceStrategy ?? paper.multiChoiceStrategy,
          blankIgnoreCase: dto.blankIgnoreCase ?? paper.blankIgnoreCase,
        });
      });
    } else {
      paper.name = dto.name?.trim() ?? paper.name;
      if (dto.description !== undefined) {
        paper.description = dto.description.trim() || null;
      }
      paper.enabledTypes = enabledTypes;
      paper.multiChoiceStrategy = dto.multiChoiceStrategy ?? paper.multiChoiceStrategy;
      paper.blankIgnoreCase = dto.blankIgnoreCase ?? paper.blankIgnoreCase;
      paper.version += 1;
      await this.papers.save(paper);
    }

    const updated = await this.findOrFail(paper.id);
    await this.audit.record({
      operatorId,
      module: 'EXAM',
      action: 'UPDATE',
      targetType: 'PAPER',
      targetId: paper.id,
      before,
      after: {
        name: updated.name,
        totalScore: updated.totalScore,
        questionCount: updated.questionCount,
        version: updated.version,
      },
      requestId,
    });
    return this.detail(paper.id);
  }

  async setStatus(id: string, status: number, operatorId: string, requestId: string | null): Promise<PaperView> {
    const paper = await this.findOrFail(id);
    if (status !== 1) {
      await this.assertNotInUse(paper.id, '停用');
    }
    const before = { status: paper.status };
    paper.status = status;
    await this.papers.save(paper);
    await this.audit.record({
      operatorId,
      module: 'EXAM',
      action: 'UPDATE',
      targetType: 'PAPER',
      targetId: paper.id,
      before,
      after: { status },
      requestId,
    });
    return this.detail(paper.id);
  }

  async remove(id: string, operatorId: string, requestId: string | null): Promise<void> {
    const paper = await this.findOrFail(id);
    const referenced = await this.exams.count({ where: { paperId: paper.id } });
    if (referenced > 0) {
      throw new BizException(ErrorCode.CONFLICT, '试卷已被考试引用，不能删除', HttpStatus.CONFLICT);
    }
    await this.papers.manager.transaction(async (manager) => {
      await manager.getRepository(PaperQuestion).delete({ paperId: paper.id });
      await manager.getRepository(Paper).delete(paper.id);
    });
    await this.audit.record({
      operatorId,
      module: 'EXAM',
      action: 'DELETE',
      targetType: 'PAPER',
      targetId: paper.id,
      before: { name: paper.name, totalScore: paper.totalScore },
      requestId,
    });
  }

  /**
   * 生成试卷快照（PAPER-04）：固定题目、选项、答案、分值与顺序，
   * 同一版本只生成一次，内容带 SHA-256 校验值防止被篡改。
   */
  async createSnapshot(paper: Paper, operatorId: string): Promise<PaperSnapshot> {
    const existing = await this.snapshots.findOne({ where: { paperId: paper.id, version: paper.version } });
    if (existing) {
      return existing;
    }

    const rows = await this.paperQuestions.find({
      where: { paperId: paper.id },
      order: { sortNo: 'ASC', id: 'ASC' },
    });
    const bundles = await this.questionService.loadBundles(rows.map((row) => row.questionId));

    const questions = rows.map((row, index) => {
      const bundle = bundles.get(row.questionId);
      if (!bundle) {
        throw new BizException(ErrorCode.CONFLICT, '试卷中存在已被删除的题目，请重新组卷后发布', HttpStatus.CONFLICT);
      }
      const { question } = bundle;
      return {
        questionId: question.id,
        type: question.type,
        stem: question.stem,
        difficulty: question.difficulty,
        score: row.score,
        sortNo: index + 1,
        standardAnswer: question.standardAnswer,
        analysis: question.analysis,
        blankCount: question.blankCount,
        options: bundle.options.map((option) => ({
          optionKey: option.optionKey,
          content: option.content,
          isCorrect: option.isCorrect,
          sortNo: option.sortNo,
        })),
        blankAnswers: bundle.blankAnswers.map((blank) => ({
          blankIndex: blank.blankIndex,
          acceptableAnswers: blank.acceptableAnswers,
          score: blank.score,
          caseSensitive: blank.caseSensitive,
        })),
        rubrics: bundle.rubrics.map((rubric) => ({
          id: rubric.id,
          content: rubric.content,
          score: rubric.score,
          sortNo: rubric.sortNo,
        })),
      };
    });

    const content = {
      paperId: paper.id,
      name: paper.name,
      version: paper.version,
      totalScore: paper.totalScore,
      questionCount: questions.length,
      multiChoiceStrategy: paper.multiChoiceStrategy,
      blankIgnoreCase: paper.blankIgnoreCase,
      questions,
    };
    const checksum = createHash('sha256').update(JSON.stringify(content)).digest('hex');

    return this.snapshots.save(
      this.snapshots.create({
        paperId: paper.id,
        version: paper.version,
        content,
        questionCount: questions.length,
        totalScore: paper.totalScore,
        checksum,
        createdBy: operatorId,
      }),
    );
  }

  async findOrFail(id: string): Promise<Paper> {
    const paper = await this.papers.findOne({ where: { id } });
    if (!paper) {
      throw new BizException(ErrorCode.NOT_FOUND, '试卷不存在', HttpStatus.NOT_FOUND);
    }
    return paper;
  }

  private normalizeEnabledTypes(types: number[]): number[] {
    const unique = [...new Set(types)].sort((a, b) => a - b);
    if (unique.length === 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, '至少启用一种题型');
    }
    return unique;
  }

  /** 手工选题校验：不重复、必须启用、题型在白名单内、分值合法 */
  private async validateSelection(
    items: Array<{ questionId: string; score: number }>,
    enabledTypes: number[],
  ): Promise<SelectedQuestion[]> {
    const ids = items.map((item) => item.questionId);
    const duplicated = ids.filter((id, index) => ids.indexOf(id) !== index);
    if (duplicated.length > 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, `同一题目不能重复进入试卷：${[...new Set(duplicated)].join('、')}`);
    }

    const bundles = await this.questionService.loadBundles(ids);
    const selected: SelectedQuestion[] = [];
    for (const item of items) {
      const bundle = bundles.get(item.questionId);
      if (!bundle) {
        throw new BizException(ErrorCode.PARAM_INVALID, `题目 ${item.questionId} 不存在`);
      }
      this.questionService.assertUsable(bundle.question, enabledTypes);
      const score = round2(Number(item.score));
      if (!Number.isFinite(score) || score <= 0) {
        throw new BizException(ErrorCode.PARAM_INVALID, '单题分值必须大于 0');
      }
      selected.push({ questionId: item.questionId, score });
    }
    return selected;
  }

  /** 随机抽题：逐条规则按分类、题型、难度抽题，题目不足时直接报错 */
  private async pickByRules(rules: RandomRuleDto[], enabledTypes: number[]): Promise<SelectedQuestion[]> {
    const selected: SelectedQuestion[] = [];
    const used = new Set<string>();

    for (const [index, rule] of rules.entries()) {
      if (rule.type !== undefined && !enabledTypes.includes(rule.type)) {
        throw new BizException(ErrorCode.PARAM_INVALID, `第 ${index + 1} 条规则的题型不在试卷启用题型内`);
      }
      const score = round2(Number(rule.score));
      if (!Number.isFinite(score) || score < 0) {
        throw new BizException(ErrorCode.PARAM_INVALID, `第 ${index + 1} 条规则的单题分值不合法`);
      }

      const qb = this.questions.createQueryBuilder('question').where('question.status = 1');
      if (rule.categoryId) {
        const categoryIds = await this.categoryService.collectDescendantIds(rule.categoryId);
        qb.andWhere('question.categoryId IN (:...categoryIds)', { categoryIds });
      }
      if (rule.type !== undefined) {
        qb.andWhere('question.type = :type', { type: rule.type });
      } else {
        qb.andWhere('question.type IN (:...enabledTypes)', { enabledTypes });
      }
      if (rule.difficulty !== undefined) {
        qb.andWhere('question.difficulty = :difficulty', { difficulty: rule.difficulty });
      }
      if (used.size > 0) {
        qb.andWhere('question.id NOT IN (:...used)', { used: [...used] });
      }
      qb.orderBy('RAND()').take(rule.count);

      const rows = await qb.getMany();
      if (rows.length < rule.count) {
        throw new BizException(
          ErrorCode.CONFLICT,
          `第 ${index + 1} 条规则可用题目不足：需要 ${rule.count} 道，实际 ${rows.length} 道`,
          HttpStatus.CONFLICT,
        );
      }
      for (const row of rows) {
        used.add(row.id);
        selected.push({ questionId: row.id, score });
      }
    }

    return selected;
  }

  private assertTotalScore(totalScore: number): void {
    if (totalScore <= 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, '试卷总分必须大于 0');
    }
  }

  /** 试卷被非草稿考试引用时不允许修改或停用 */
  private async assertNotInUse(paperId: string, action: string): Promise<void> {
    const activeExams = await this.exams.find({
      where: { paperId },
      select: ['id', 'name', 'status'],
    });
    const locked = activeExams.filter((exam) => exam.status !== ExamStatus.DRAFT);
    if (locked.length > 0) {
      throw new BizException(
        ErrorCode.CONFLICT,
        `试卷已被考试「${locked[0].name}」使用，不能${action}；如需调整请新建试卷`,
        HttpStatus.CONFLICT,
      );
    }
    if (activeExams.length > 0) {
      const attempted = await this.attempts.count({ where: { examId: In(activeExams.map((exam) => exam.id)) } });
      if (attempted > 0) {
        throw new BizException(ErrorCode.CONFLICT, '试卷已有作答记录，不能修改，请新建试卷', HttpStatus.CONFLICT);
      }
    }
  }

  private async replaceQuestions(
    manager: EntityManager,
    paperId: string,
    items: SelectedQuestion[],
  ): Promise<void> {
    const repository = manager.getRepository(PaperQuestion);
    await repository.delete({ paperId });
    if (items.length > 0) {
      await repository.insert(
        items.map((item, index) => ({
          paperId,
          questionId: item.questionId,
          score: toScore(item.score),
          sortNo: index + 1,
        })),
      );
    }
  }

  private toView(paper: Paper): PaperView {
    return {
      id: paper.id,
      name: paper.name,
      description: paper.description,
      composeType: paper.composeType,
      enabledTypes: paper.enabledTypes,
      questionCount: paper.questionCount,
      totalScore: paper.totalScore,
      multiChoiceStrategy: paper.multiChoiceStrategy,
      blankIgnoreCase: paper.blankIgnoreCase,
      status: paper.status,
      version: paper.version,
      createdAt: paper.createdAt,
      updatedAt: paper.updatedAt,
    };
  }
}
