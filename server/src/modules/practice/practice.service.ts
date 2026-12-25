import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { judgeObjective } from '../../common/utils/answer.util';
import { round2, sumScores, toScore } from '../../common/utils/score.util';
import { Paper } from '../exam/entities/paper.entity';
import { PaperQuestion } from '../exam/entities/paper-question.entity';
import { QuestionCategoryService } from '../question/question-category.service';
import { QuestionBlankAnswer } from '../question/entities/question-blank-answer.entity';
import { QuestionOption } from '../question/entities/question-option.entity';
import { Question, QuestionType } from '../question/entities/question.entity';
import { QuestionCategory } from '../question/entities/question-category.entity';
import { SystemConfigService } from '../system/system-config.service';
import {
  CreatePracticeSessionDto,
  QueryFavoriteDto,
  QueryPracticeSessionDto,
  QueryWrongQuestionDto,
  SubmitPracticeAnswersDto,
} from './dto/practice.dto';
import { FavoriteQuestion } from './entities/favorite-question.entity';
import { PracticeAnswer } from './entities/practice-answer.entity';
import { PracticeProgress } from './entities/practice-progress.entity';
import { PracticeMode, PracticeSession, PracticeStatus } from './entities/practice-session.entity';
import { WrongQuestion, WrongQuestionSource, WrongQuestionStatus } from './entities/wrong-question.entity';

export interface PracticeQuestionView {
  questionId: string;
  type: QuestionType;
  stem: string;
  difficulty: number;
  maxScore: string;
  options: Array<{ optionKey: string; content: string }>;
  blankCount: number;
  sortNo: number;
}

/** 练习与学习簿（LEARN-01 ~ LEARN-07）：顺序/随机练习、断点续练、错题本与收藏 */
@Injectable()
export class PracticeService {
  constructor(
    @InjectRepository(PracticeSession) private readonly sessions: Repository<PracticeSession>,
    @InjectRepository(PracticeAnswer) private readonly answers: Repository<PracticeAnswer>,
    @InjectRepository(PracticeProgress) private readonly progressRows: Repository<PracticeProgress>,
    @InjectRepository(WrongQuestion) private readonly wrongQuestions: Repository<WrongQuestion>,
    @InjectRepository(FavoriteQuestion) private readonly favorites: Repository<FavoriteQuestion>,
    @InjectRepository(Question) private readonly questions: Repository<Question>,
    @InjectRepository(QuestionOption) private readonly options: Repository<QuestionOption>,
    @InjectRepository(QuestionBlankAnswer) private readonly blanks: Repository<QuestionBlankAnswer>,
    @InjectRepository(QuestionCategory) private readonly categories: Repository<QuestionCategory>,
    @InjectRepository(Paper) private readonly papers: Repository<Paper>,
    @InjectRepository(PaperQuestion) private readonly paperQuestions: Repository<PaperQuestion>,
    private readonly categoryService: QuestionCategoryService,
    private readonly systemConfig: SystemConfigService,
  ) {}

  /** 练习分类入口：只统计可作为练习的题目（问答题不进入练习） */
  async categoryList() {
    const rows = await this.categories.find({ where: { status: 1 }, order: { sortNo: 'ASC', id: 'ASC' } });
    const counts = await this.questions
      .createQueryBuilder('question')
      .select('question.categoryId', 'categoryId')
      .addSelect('COUNT(*)', 'total')
      .where('question.status = 1')
      .andWhere('question.type != :essay', { essay: QuestionType.ESSAY })
      .groupBy('question.categoryId')
      .getRawMany<{ categoryId: string; total: string }>();
    const countMap = new Map(counts.map((row) => [String(row.categoryId), Number(row.total)]));
    const totalAll = counts.reduce((total, row) => total + Number(row.total), 0);

    return {
      totalQuestions: totalAll,
      items: rows.map((row) => ({
        id: row.id,
        parentId: row.parentId,
        name: row.name,
        questionCount: countMap.get(row.id) ?? 0,
      })),
    };
  }

  /** 题库列表：只展示已发布的试卷，题量按实际可练习题目统计（问答题不计入） */
  async paperList() {
    const papers = await this.papers.find({ where: { status: 2 }, order: { updatedAt: 'DESC', id: 'DESC' } });
    if (papers.length === 0) {
      return { items: [] };
    }
    const counts = await this.paperQuestions
      .createQueryBuilder('pq')
      .innerJoin(Question, 'question', 'question.id = pq.questionId')
      .select('pq.paperId', 'paperId')
      .addSelect('COUNT(*)', 'total')
      .where('pq.paperId IN (:...ids)', { ids: papers.map((paper) => paper.id) })
      .andWhere('question.status = 1')
      .andWhere('question.type != :essay', { essay: QuestionType.ESSAY })
      .groupBy('pq.paperId')
      .getRawMany<{ paperId: string; total: string }>();
    const countMap = new Map(counts.map((row) => [String(row.paperId), Number(row.total)]));

    return {
      items: papers.map((paper) => ({
        id: paper.id,
        name: paper.name,
        description: paper.description,
        questionCount: countMap.get(paper.id) ?? 0,
        totalScore: paper.totalScore,
        updatedAt: paper.updatedAt,
      })),
    };
  }

  /** 按题库（试卷）创建练习：题目取自试卷题目关联，顺序练习支持按题库断点续练 */
  private async createPaperSession(dto: CreatePracticeSessionDto, employeeId: string) {
    const paper = await this.papers.findOne({ where: { id: dto.paperId } });
    if (!paper || paper.status !== 2) {
      throw new BizException(ErrorCode.NOT_FOUND, '题库不存在或未发布', HttpStatus.NOT_FOUND);
    }

    const links = await this.paperQuestions.find({
      where: { paperId: paper.id },
      order: { sortNo: 'ASC', id: 'ASC' },
    });
    const questionRows = links.length > 0
      ? await this.questions.find({ where: { id: In(links.map((link) => link.questionId)), status: 1 } })
      : [];
    const eligible = new Set(
      questionRows.filter((question) => question.type !== QuestionType.ESSAY).map((question) => question.id),
    );
    const orderedIds = links.map((link) => link.questionId).filter((id) => eligible.has(id));
    if (orderedIds.length === 0) {
      throw new BizException(ErrorCode.NOT_FOUND, '该题库暂无可练习的题目', HttpStatus.NOT_FOUND);
    }

    if (dto.mode === PracticeMode.RANDOM) {
      const count = dto.count ?? 10;
      const shuffled = [...orderedIds].sort(() => Math.random() - 0.5).slice(0, count);
      return this.createAndLoad(employeeId, {
        mode: dto.mode,
        categoryId: null,
        paperId: paper.id,
        difficulty: null,
        questionIds: shuffled,
      });
    }

    const progress = await this.findProgress(employeeId, '0', paper.id);
    const startIndex = progress ? Math.min(progress.lastPosition, orderedIds.length) : 0;
    const remaining = orderedIds.slice(startIndex);
    const questionIds = remaining.length > 0 ? remaining : orderedIds;

    return this.createAndLoad(employeeId, {
      mode: dto.mode,
      categoryId: null,
      paperId: paper.id,
      difficulty: null,
      questionIds,
      startPosition: remaining.length > 0 ? startIndex : 0,
    });
  }

  /** 创建练习：顺序练习按排序号出题并从中断位置继续，随机练习重新抽题 */
  async createSession(dto: CreatePracticeSessionDto, employeeId: string) {
    if (dto.paperId) {
      return this.createPaperSession(dto, employeeId);
    }
    const categoryIds = dto.categoryId
      ? dto.includeChildren === false
        ? [dto.categoryId]
        : await this.categoryService.collectDescendantIds(dto.categoryId)
      : [];

    const qb = this.questions
      .createQueryBuilder('question')
      .where('question.status = 1')
      .andWhere('question.type != :essay', { essay: QuestionType.ESSAY });
    if (categoryIds.length > 0) {
      qb.andWhere('question.categoryId IN (:...categoryIds)', { categoryIds });
    }
    if (dto.difficulty !== undefined) {
      qb.andWhere('question.difficulty = :difficulty', { difficulty: dto.difficulty });
    }

    if (dto.mode === PracticeMode.RANDOM) {
      const count = dto.count ?? 10;
      qb.orderBy('RAND()').take(count);
      const rows = await qb.getMany();
      if (rows.length === 0) {
        throw new BizException(ErrorCode.NOT_FOUND, '当前筛选条件下没有可练习的题目', HttpStatus.NOT_FOUND);
      }
      return this.createAndLoad(employeeId, {
        mode: dto.mode,
        categoryId: dto.categoryId ?? null,
        difficulty: dto.difficulty ?? null,
        questionIds: rows.map((row) => row.id),
      });
    }

    qb.orderBy('question.sortNo', 'ASC').addOrderBy('question.id', 'ASC');
    const rows = await qb.getMany();
    if (rows.length === 0) {
      throw new BizException(ErrorCode.NOT_FOUND, '当前筛选条件下没有可练习的题目', HttpStatus.NOT_FOUND);
    }

    const progress = await this.findProgress(employeeId, dto.categoryId ?? '0');
    const startIndex = progress ? Math.min(progress.lastPosition, rows.length) : 0;
    const remaining = rows.slice(startIndex);
    const questionIds = (remaining.length > 0 ? remaining : rows).map((row) => row.id);

    return this.createAndLoad(employeeId, {
      mode: dto.mode,
      categoryId: dto.categoryId ?? null,
      difficulty: dto.difficulty ?? null,
      questionIds,
      startPosition: remaining.length > 0 ? startIndex : 0,
    });
  }

  async sessionDetail(sessionId: string, employeeId: string) {
    const session = await this.findOwnedSession(sessionId, employeeId);
    return this.toSessionView(session);
  }

  /** 单题作答：练习即时判分并返回答案与解析（LEARN-02） */
  async answer(sessionId: string, questionId: string, answer: unknown, employeeId: string) {
    const session = await this.findOwnedSession(sessionId, employeeId);
    if (session.status !== PracticeStatus.IN_PROGRESS) {
      throw new BizException(ErrorCode.CONFLICT, '本次练习已结束，不能继续作答', HttpStatus.CONFLICT);
    }
    if (!session.questionIds.includes(questionId)) {
      throw new BizException(ErrorCode.PARAM_INVALID, '该题目不属于本次练习');
    }
    const question = await this.questions.findOne({ where: { id: questionId } });
    if (!question) {
      throw new BizException(ErrorCode.NOT_FOUND, '题目不存在', HttpStatus.NOT_FOUND);
    }
    if (question.type === QuestionType.ESSAY) {
      throw new BizException(ErrorCode.PARAM_INVALID, '问答题不参与练习');
    }

    const maxScore = Number(question.scoreSuggest ?? 1) || 1;
    const blanks = question.type === QuestionType.BLANK
      ? await this.blanks.find({ where: { questionId }, order: { blankIndex: 'ASC' } })
      : [];

    const outcome = judgeObjective(
      {
        type: question.type,
        standardAnswer: question.standardAnswer,
        blankCount: question.blankCount,
        maxScore,
        blankAnswers: blanks,
      },
      answer,
    );

    const existing = await this.answers.findOne({ where: { sessionId, questionId } });
    if (existing) {
      existing.answer = answer;
      existing.isCorrect = outcome.correct ? 1 : 0;
      existing.score = toScore(outcome.score);
      await this.answers.save(existing);
    } else {
      await this.answers.insert({
        sessionId,
        employeeId,
        questionId,
        answer: answer as never,
        isCorrect: outcome.correct ? 1 : 0,
        score: toScore(outcome.score),
      });
    }

    await this.updateWrongBook(employeeId, questionId, outcome.correct === true);
    if (session.mode === PracticeMode.SEQUENTIAL) {
      await this.advanceProgress(employeeId, session, questionId);
    }

    const options = question.type === QuestionType.SINGLE || question.type === QuestionType.MULTIPLE
      ? await this.options.find({ where: { questionId }, order: { sortNo: 'ASC' } })
      : [];

    return {
      questionId,
      isCorrect: outcome.correct === true,
      score: toScore(outcome.score),
      maxScore: toScore(maxScore),
      standardAnswer: question.standardAnswer,
      analysis: question.analysis,
      options: options.map((option) => ({
        optionKey: option.optionKey,
        content: option.content,
        isCorrect: option.isCorrect,
      })),
      blankAnswers: blanks.map((blank) => ({
        blankIndex: blank.blankIndex,
        acceptableAnswers: blank.acceptableAnswers,
        score: blank.score,
      })),
    };
  }

  /** 提交练习：汇总得分与答对数，可重新练习（LEARN-02） */
  async submit(sessionId: string, dto: SubmitPracticeAnswersDto, employeeId: string) {
    const session = await this.findOwnedSession(sessionId, employeeId);
    if (session.status !== PracticeStatus.IN_PROGRESS) {
      return this.toSessionView(session);
    }

    const answeredRows = await this.answers.find({ where: { sessionId } });
    const answeredIds = new Set(answeredRows.map((row) => row.questionId));
    for (const item of dto.answers ?? []) {
      // 已作答的题目不再重复判分，避免错题次数被重复累加
      if (session.questionIds.includes(item.questionId) && !answeredIds.has(item.questionId)) {
        await this.answer(sessionId, item.questionId, item.answer, employeeId);
      }
    }

    const answers = await this.answers.find({ where: { sessionId } });
    const correctCount = answers.filter((row) => row.isCorrect === 1).length;
    const questions = await this.questions.find({ where: { id: In(session.questionIds) }, select: ['id', 'scoreSuggest'] });
    const maxScoreMap = new Map(questions.map((row) => [row.id, Number(row.scoreSuggest ?? 1) || 1]));
    const totalMax = sumScores(session.questionIds.map((id) => maxScoreMap.get(id) ?? 1));

    session.status = PracticeStatus.SUBMITTED;
    session.correctCount = correctCount;
    session.score = toScore(sumScores(answers.map((row) => row.score)));
    session.submittedAt = new Date();
    await this.sessions.save(session);

    if (session.mode === PracticeMode.SEQUENTIAL) {
      await this.completeProgress(employeeId, session);
    }

    return {
      ...(await this.toSessionView(session)),
      correctCount,
      totalCount: session.questionCount,
      score: session.score,
      totalScore: toScore(totalMax),
      accuracy: session.questionCount === 0 ? 0 : round2((correctCount / session.questionCount) * 100),
    };
  }

  async mySessions(query: QueryPracticeSessionDto, employeeId: string) {
    const qb = this.sessions.createQueryBuilder('session').where('session.employeeId = :employeeId', { employeeId });
    if (query.mode !== undefined) {
      qb.andWhere('session.mode = :mode', { mode: query.mode });
    }
    qb.orderBy('session.createdAt', 'DESC')
      .addOrderBy('session.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const categoryNames = await this.loadCategoryNames(rows.map((row) => row.categoryId).filter((id): id is string => Boolean(id)));
    return {
      items: rows.map((row) => ({
        id: row.id,
        mode: row.mode,
        modeText: row.mode === PracticeMode.SEQUENTIAL ? '顺序练习' : '随机练习',
        categoryId: row.categoryId,
        categoryName: row.categoryId ? categoryNames.get(row.categoryId) ?? null : '全部题目',
        questionCount: row.questionCount,
        correctCount: row.correctCount,
        score: row.score,
        status: row.status,
        statusText: row.status === PracticeStatus.SUBMITTED ? '已提交' : row.status === PracticeStatus.ABANDONED ? '已放弃' : '进行中',
        submittedAt: row.submittedAt,
        createdAt: row.createdAt,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** 顺序练习进度：用于「继续练习」入口，按分类与按题库分别返回 */
  async progressList(employeeId: string) {
    const rows = (await this.progressRows.find({ where: { employeeId }, order: { lastPracticedAt: 'DESC' } }))
      .filter((row) => row.lastPosition > 0);
    const categoryNames = await this.loadCategoryNames(rows.map((row) => row.categoryId).filter((id) => id !== '0'));
    const paperIds = rows.filter((row) => row.paperId && row.paperId !== '0').map((row) => row.paperId);
    const papers = paperIds.length > 0
      ? await this.papers.find({ where: { id: In(paperIds) }, select: ['id', 'name'] })
      : [];
    const paperNames = new Map(papers.map((paper) => [paper.id, paper.name]));
    return rows.map((row) => ({
      categoryId: row.categoryId,
      paperId: row.paperId === '0' ? null : row.paperId,
      categoryName: row.paperId !== '0'
        ? paperNames.get(row.paperId) ?? '题库练习'
        : row.categoryId === '0'
          ? '全部题目'
          : categoryNames.get(row.categoryId) ?? null,
      lastQuestionId: row.lastQuestionId,
      lastPosition: row.lastPosition,
      completedCount: row.completedCount,
      lastPracticedAt: row.lastPracticedAt,
    }));
  }

  /** 错题本列表：默认只看仍在错题本中的题目 */
  async wrongList(query: QueryWrongQuestionDto, employeeId: string) {
    const qb = this.wrongQuestions
      .createQueryBuilder('wrong')
      .where('wrong.employeeId = :employeeId', { employeeId })
      .andWhere('wrong.status = :status', { status: WrongQuestionStatus.ACTIVE })
      .andWhere('wrong.mastered = 0');

    const keyword = query.keyword?.trim();
    if (keyword || query.categoryId) {
      qb.innerJoin(Question, 'question', 'question.id = wrong.questionId');
    }
    if (keyword) {
      qb.andWhere('question.stem LIKE :keyword', { keyword: `%${keyword}%` });
    }
    if (query.categoryId) {
      qb.andWhere('question.categoryId = :categoryId', { categoryId: query.categoryId });
    }

    qb.orderBy('wrong.lastWrongAt', 'DESC')
      .addOrderBy('wrong.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const questions = rows.length > 0
      ? await this.questions.find({ where: { id: In(rows.map((row) => row.questionId)) } })
      : [];
    const questionMap = new Map(questions.map((question) => [question.id, question]));

    return {
      items: rows.map((row) => {
        const question = questionMap.get(row.questionId);
        return {
          questionId: row.questionId,
          type: question?.type ?? null,
          typeText: this.questionTypeText(question?.type),
          stem: question?.stem ?? '（题目已停用）',
          difficulty: question?.difficulty ?? null,
          wrongCount: row.wrongCount,
          consecutiveCorrectCount: row.consecutiveCorrectCount,
          lastWrongAt: row.lastWrongAt,
          source: row.source,
        };
      }),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** 标记已掌握：不再参与错题重练，历史错误记录保留 */
  async masterWrong(questionId: string, employeeId: string) {
    const row = await this.wrongQuestions.findOne({ where: { employeeId, questionId } });
    if (!row) {
      throw new BizException(ErrorCode.NOT_FOUND, '错题记录不存在', HttpStatus.NOT_FOUND);
    }
    row.mastered = 1;
    row.masteredAt = new Date();
    row.status = WrongQuestionStatus.REMOVED;
    await this.wrongQuestions.save(row);
    return { questionId, mastered: true };
  }

  async favoriteList(query: QueryFavoriteDto, employeeId: string) {
    const qb = this.favorites.createQueryBuilder('favorite').where('favorite.employeeId = :employeeId', { employeeId });
    const keyword = query.keyword?.trim();
    if (keyword) {
      qb.innerJoin(Question, 'question', 'question.id = favorite.questionId')
        .andWhere('question.stem LIKE :keyword', { keyword: `%${keyword}%` });
    }
    qb.orderBy('favorite.createdAt', 'DESC')
      .addOrderBy('favorite.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const questions = rows.length > 0
      ? await this.questions.find({ where: { id: In(rows.map((row) => row.questionId)) } })
      : [];
    const questionMap = new Map(questions.map((question) => [question.id, question]));

    return {
      items: rows.map((row) => {
        const question = questionMap.get(row.questionId);
        return {
          questionId: row.questionId,
          type: question?.type ?? null,
          typeText: this.questionTypeText(question?.type),
          stem: question?.stem ?? '（题目已停用）',
          difficulty: question?.difficulty ?? null,
          status: question?.status ?? 0,
          source: row.source,
          createdAt: row.createdAt,
        };
      }),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async addFavorite(questionId: string, source: string, employeeId: string) {
    const question = await this.questions.findOne({ where: { id: questionId } });
    if (!question) {
      throw new BizException(ErrorCode.NOT_FOUND, '题目不存在', HttpStatus.NOT_FOUND);
    }
    const existing = await this.favorites.findOne({ where: { employeeId, questionId } });
    if (existing) {
      return { questionId, favorited: true };
    }
    await this.favorites.insert({ employeeId, questionId, source: source || 'PRACTICE' });
    return { questionId, favorited: true };
  }

  async removeFavorite(questionId: string, employeeId: string) {
    await this.favorites.delete({ employeeId, questionId });
    return { questionId, favorited: false };
  }

  private async createAndLoad(
    employeeId: string,
    input: {
      mode: number;
      categoryId: string | null;
      paperId?: string | null;
      difficulty: number | null;
      questionIds: string[];
      startPosition?: number;
    },
  ) {
    const maxQuestions = Number(process.env.PRACTICE_MAX_QUESTIONS ?? 200);
    const questionIds = input.questionIds.slice(0, maxQuestions);
    const session = await this.sessions.save(
      this.sessions.create({
        employeeId,
        mode: input.mode,
        categoryId: input.categoryId,
        paperId: input.paperId ?? null,
        difficulty: input.difficulty,
        questionIds,
        questionCount: questionIds.length,
        correctCount: 0,
        score: null,
        status: PracticeStatus.IN_PROGRESS,
        submittedAt: null,
      }),
    );
    return {
      ...(await this.toSessionView(session)),
      startPosition: input.startPosition ?? 0,
    };
  }

  private async toSessionView(session: PracticeSession) {
    const questions = await this.loadQuestionViews(session.questionIds);
    const answers = await this.answers.find({ where: { sessionId: session.id } });
    return {
      sessionId: session.id,
      mode: session.mode,
      modeText: session.mode === PracticeMode.SEQUENTIAL ? '顺序练习' : '随机练习',
      categoryId: session.categoryId,
      paperId: session.paperId,
      status: session.status,
      statusText: session.status === PracticeStatus.SUBMITTED ? '已提交' : session.status === PracticeStatus.ABANDONED ? '已放弃' : '进行中',
      questionCount: session.questionCount,
      correctCount: session.correctCount,
      score: session.score,
      submittedAt: session.submittedAt,
      questions,
      answers: answers.map((row) => ({
        questionId: row.questionId,
        answer: row.answer,
        isCorrect: row.isCorrect === 1,
        score: row.score,
      })),
    };
  }

  /** 题目视图不返回标准答案与解析，避免答题前泄露（PRD 7.2） */
  private async loadQuestionViews(ids: string[]): Promise<PracticeQuestionView[]> {
    if (ids.length === 0) {
      return [];
    }
    const questions = await this.questions.find({ where: { id: In(ids) } });
    const questionMap = new Map(questions.map((question) => [question.id, question]));
    const options = await this.options.find({
      where: { questionId: In(ids) },
      order: { sortNo: 'ASC' },
    });

    return ids
      .map((id) => {
        const question = questionMap.get(id);
        if (!question) {
          return null;
        }
        return {
          questionId: question.id,
          type: question.type,
          stem: question.stem,
          difficulty: question.difficulty,
          maxScore: toScore(Number(question.scoreSuggest ?? 1) || 1),
          options: options
            .filter((option) => option.questionId === question.id)
            .map((option) => ({ optionKey: option.optionKey, content: option.content })),
          blankCount: question.blankCount,
          sortNo: question.sortNo,
        } satisfies PracticeQuestionView;
      })
      .filter((item): item is PracticeQuestionView => item !== null);
  }

  /** 错题本维护：答错累加、答对递增连对次数，达阈值自动移出（LEARN-04 / LEARN-05） */
  private async updateWrongBook(employeeId: string, questionId: string, correct: boolean): Promise<void> {
    const existing = await this.wrongQuestions.findOne({ where: { employeeId, questionId } });
    const threshold = await this.systemConfig.getNumber('wrong_remove_correct_count', 2);
    const now = new Date();

    if (!correct) {
      if (existing) {
        existing.wrongCount += 1;
        existing.consecutiveCorrectCount = 0;
        existing.lastWrongAt = now;
        existing.status = WrongQuestionStatus.ACTIVE;
        existing.source = WrongQuestionSource.PRACTICE;
        await this.wrongQuestions.save(existing);
      } else {
        await this.wrongQuestions.insert({
          employeeId,
          questionId,
          wrongCount: 1,
          consecutiveCorrectCount: 0,
          lastWrongAt: now,
          lastCorrectAt: null,
          mastered: 0,
          masteredAt: null,
          source: WrongQuestionSource.PRACTICE,
          status: WrongQuestionStatus.ACTIVE,
        });
      }
      return;
    }

    if (!existing) {
      return;
    }
    existing.consecutiveCorrectCount += 1;
    existing.lastCorrectAt = now;
    if (threshold > 0 && existing.consecutiveCorrectCount >= threshold) {
      existing.status = WrongQuestionStatus.REMOVED;
    }
    await this.wrongQuestions.save(existing);
  }

  private async advanceProgress(employeeId: string, session: PracticeSession, questionId: string): Promise<void> {
    const categoryId = session.paperId ? '0' : session.categoryId ?? '0';
    const paperId = session.paperId ?? '0';
    const position = session.questionIds.indexOf(questionId) + 1;
    let progress = await this.findProgress(employeeId, categoryId, paperId);
    if (!progress) {
      progress = await this.progressRows.save(
        this.progressRows.create({
          employeeId,
          categoryId,
          paperId,
          lastQuestionId: questionId,
          lastPosition: position,
          completedCount: 1,
          lastPracticedAt: new Date(),
        }),
      );
      return;
    }
    progress.lastQuestionId = questionId;
    progress.lastPosition = Math.max(progress.lastPosition, position);
    progress.completedCount = Math.max(progress.completedCount, position);
    progress.lastPracticedAt = new Date();
    await this.progressRows.save(progress);
  }

  private async completeProgress(employeeId: string, session: PracticeSession): Promise<void> {
    const categoryId = session.paperId ? '0' : session.categoryId ?? '0';
    const progress = await this.findProgress(employeeId, categoryId, session.paperId ?? '0');
    if (!progress) {
      return;
    }
    progress.lastPosition = 0;
    progress.lastQuestionId = null;
    progress.lastPracticedAt = new Date();
    await this.progressRows.save(progress);
  }

  private findProgress(employeeId: string, categoryId: string, paperId = '0'): Promise<PracticeProgress | null> {
    return this.progressRows.findOne({ where: { employeeId, categoryId, paperId } });
  }

  private async findOwnedSession(sessionId: string, employeeId: string): Promise<PracticeSession> {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session) {
      throw new BizException(ErrorCode.NOT_FOUND, '练习记录不存在', HttpStatus.NOT_FOUND);
    }
    if (session.employeeId !== employeeId) {
      throw new BizException(ErrorCode.FORBIDDEN, '无权访问他人的练习记录', HttpStatus.FORBIDDEN);
    }
    return session;
  }

  private async loadCategoryNames(ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) {
      return new Map();
    }
    const rows = await this.categories.find({ where: { id: In(unique) }, select: ['id', 'name'] });
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  private questionTypeText(type: QuestionType | undefined | null): string {
    switch (type) {
      case QuestionType.SINGLE:
        return '单选题';
      case QuestionType.MULTIPLE:
        return '多选题';
      case QuestionType.JUDGE:
        return '判断题';
      case QuestionType.BLANK:
        return '填空题';
      case QuestionType.ESSAY:
        return '问答题';
      default:
        return '未知题型';
    }
  }
}
