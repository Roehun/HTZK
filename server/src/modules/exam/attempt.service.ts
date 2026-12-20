import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { judgeObjective } from '../../common/utils/answer.util';
import { round2, sumScores, toScore } from '../../common/utils/score.util';
import { AuditService } from '../system/audit.service';
import { AuditOperatorType } from '../system/entities/audit-log.entity';
import { Department } from '../org/entities/department.entity';
import { Employee } from '../org/entities/employee.entity';
import { QuestionType } from '../question/entities/question.entity';
import { QueryAttemptDto, SaveAnswersDto } from './dto/exam.dto';
import { AttemptStatus, ExamAttempt } from './entities/exam-attempt.entity';
import { ExamAnswer } from './entities/exam-answer.entity';
import { ExamStatus, Exam } from './entities/exam.entity';
import { ExamScope } from './entities/exam-scope.entity';
import { GradingTask, GradingTaskStatus } from './entities/grading-task.entity';
import { PaperSnapshot } from './entities/paper-snapshot.entity';
import { ExamDisplayStatus, ExamService } from './exam.service';

export interface SnapshotOption {
  optionKey: string;
  content: string;
  isCorrect: number;
  sortNo: number;
}

export interface SnapshotBlank {
  blankIndex: number;
  acceptableAnswers: string[];
  score: string;
  caseSensitive: number;
}

export interface SnapshotRubric {
  id: string;
  content: string;
  score: string;
  sortNo: number;
}

export interface SnapshotQuestion {
  questionId: string;
  type: QuestionType;
  stem: string;
  difficulty: number;
  score: string;
  sortNo: number;
  standardAnswer: string | string[] | null;
  analysis: string | null;
  blankCount: number;
  options: SnapshotOption[];
  blankAnswers: SnapshotBlank[];
  rubrics: SnapshotRubric[];
}

export interface SnapshotContent {
  paperId: string;
  name: string;
  version: number;
  totalScore: string;
  questionCount: number;
  multiChoiceStrategy: number;
  blankIgnoreCase: number;
  questions: SnapshotQuestion[];
}

export const ATTEMPT_STATUS_TEXT: Record<AttemptStatus, string> = {
  [AttemptStatus.IN_PROGRESS]: '进行中',
  [AttemptStatus.PENDING_GRADING]: '待阅卷',
  [AttemptStatus.GRADING]: '阅卷中',
  [AttemptStatus.GRADED]: '已出分',
  [AttemptStatus.PUBLISHED]: '已发布',
  [AttemptStatus.VOID]: '已作废',
};

export interface EmployeeExamItem {
  id: string;
  name: string;
  description: string | null;
  questionCount: number;
  totalScore: string;
  passScore: string;
  durationMinutes: number;
  attemptLimit: number;
  startAt: Date;
  endAt: Date;
  needGrading: boolean;
  displayStatus: ExamDisplayStatus;
  displayStatusText: string;
  remainingAttempts: number;
  attemptId: string | null;
  attemptStatus: AttemptStatus | null;
  attemptStatusText: string | null;
  totalScoreOfAttempt: string | null;
  isPass: number | null;
  canEnter: boolean;
}

export interface EmployeeExamPage {
  items: EmployeeExamItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AttemptQuestionView {
  questionId: string;
  type: QuestionType;
  score: string;
  sortNo: number;
  stem: string;
  blankCount: number;
  options: Array<{ optionKey: string; content: string }>;
}

/** 考试作答（EXAM-05 ~ EXAM-09）：进入校验、自动保存、幂等交卷与自动判分 */
@Injectable()
export class AttemptService {
  private readonly logger = new Logger(AttemptService.name);

  constructor(
    @InjectRepository(Exam) private readonly exams: Repository<Exam>,
    @InjectRepository(ExamAttempt) private readonly attempts: Repository<ExamAttempt>,
    @InjectRepository(ExamAnswer) private readonly answers: Repository<ExamAnswer>,
    @InjectRepository(ExamScope) private readonly scopes: Repository<ExamScope>,
    @InjectRepository(PaperSnapshot) private readonly snapshots: Repository<PaperSnapshot>,
    @InjectRepository(GradingTask) private readonly gradingTasks: Repository<GradingTask>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    private readonly examService: ExamService,
    private readonly audit: AuditService,
  ) {}

  /** 员工端考试列表：只返回参考范围内的考试，并附带本人作答状态与剩余次数 */
  async listMyExams(employeeId: string, page: number, pageSize: number): Promise<EmployeeExamPage> {
    const employee = await this.employees.findOne({ where: { id: employeeId } });
    if (!employee) {
      throw new BizException(ErrorCode.UNAUTHORIZED, '登录状态已失效，请重新登录', HttpStatus.UNAUTHORIZED);
    }

    const exams = await this.exams.find({
      where: { status: In([ExamStatus.PUBLISHED, ExamStatus.FINISHED, ExamStatus.CLOSED]) },
      order: { startAt: 'DESC', id: 'DESC' },
    });
    const allowed = await this.filterExamsInScope(exams, employee);
    const visible = exams.filter((exam) => allowed.has(exam.id));

    const start = (page - 1) * pageSize;
    const paged = visible.slice(start, start + pageSize);
    const attempts = paged.length > 0
      ? await this.attempts.find({
        where: { employeeId, examId: In(paged.map((exam) => exam.id)), status: In([1, 2, 3, 4, 5]) },
        order: { attemptNo: 'ASC' },
      })
      : [];
    const snapshotIds = paged.map((exam) => exam.paperSnapshotId).filter((id) => id && id !== '0');
    const snapshots = snapshotIds.length > 0
      ? await this.snapshots.find({ where: { id: In(snapshotIds) } })
      : [];
    const snapshotMap = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot.content as unknown as SnapshotContent]));

    const items = paged.map((exam) => {
      const mine = attempts.filter((attempt) => attempt.examId === exam.id);
      const latest = mine.length > 0 ? mine[mine.length - 1] : null;
      const remainingAttempts = Math.max(exam.attemptLimit - mine.filter((item) => item.status !== AttemptStatus.VOID).length, 0);
      const displayStatus = this.examService.computeDisplayStatus(exam);
      const ongoing = latest && latest.status === AttemptStatus.IN_PROGRESS;
      const content = snapshotMap.get(exam.paperSnapshotId);
      return {
        id: exam.id,
        name: exam.name,
        description: exam.description,
        questionCount: content?.questionCount ?? 0,
        totalScore: content?.totalScore ?? '0.00',
        passScore: exam.passScore,
        durationMinutes: exam.durationMinutes,
        attemptLimit: exam.attemptLimit,
        startAt: exam.startAt,
        endAt: exam.endAt,
        needGrading: exam.needGrading === 1,
        displayStatus,
        displayStatusText: this.displayStatusText(displayStatus),
        remainingAttempts,
        attemptId: latest?.id ?? null,
        attemptStatus: latest?.status ?? null,
        attemptStatusText: latest ? ATTEMPT_STATUS_TEXT[latest.status] : null,
        totalScoreOfAttempt: latest && latest.status === AttemptStatus.PUBLISHED ? latest.totalScore : null,
        isPass: latest && latest.status === AttemptStatus.PUBLISHED ? latest.isPass : null,
        canEnter:
          displayStatus === ExamDisplayStatus.ONGOING && (remainingAttempts > 0 || Boolean(ongoing)),
      } satisfies EmployeeExamItem;
    });

    return { items, total: visible.length, page, pageSize };
  }

  /** 进入考试前的说明页信息：校验时间、范围、次数与账号状态（EXAM-05） */
  async intro(examId: string, employeeId: string) {
    const exam = await this.examService.findOrFail(examId);
    this.assertExamUsable(exam);
    await this.examService.assertEmployeeInScope(exam.id, employeeId);

    const snapshot = await this.loadSnapshot(exam);
    const now = new Date();
    if (now.getTime() < exam.startAt.getTime()) {
      throw new BizException(ErrorCode.CONFLICT, '考试尚未开始，请稍后再进入', HttpStatus.CONFLICT);
    }
    if (now.getTime() > exam.endAt.getTime()) {
      throw new BizException(ErrorCode.CONFLICT, '考试已结束，不能进入', HttpStatus.CONFLICT);
    }

    const attempts = await this.attempts.find({ where: { examId: exam.id, employeeId } });
    const ongoing = attempts.find((attempt) => attempt.status === AttemptStatus.IN_PROGRESS);
    const remainingAttempts = Math.max(exam.attemptLimit - attempts.filter((item) => item.status !== AttemptStatus.VOID).length, 0);
    if (!ongoing && remainingAttempts <= 0) {
      throw new BizException(ErrorCode.CONFLICT, '作答次数已用完，不能再次参加', HttpStatus.CONFLICT);
    }

    return {
      id: exam.id,
      name: exam.name,
      description: exam.description,
      durationMinutes: exam.durationMinutes,
      attemptLimit: exam.attemptLimit,
      remainingAttempts,
      questionCount: snapshot.questionCount,
      totalScore: snapshot.totalScore,
      passScore: exam.passScore,
      startAt: exam.startAt,
      endAt: exam.endAt,
      serverTime: now,
      needGrading: exam.needGrading === 1,
      ongoingAttemptId: ongoing?.id ?? null,
      deadlineAt: ongoing?.deadlineAt ?? null,
    };
  }

  /** 创建作答记录：重复点击复用进行中的记录，唯一索引兜底并发 */
  async enter(examId: string, employeeId: string) {
    const exam = await this.examService.findOrFail(examId);
    this.assertExamUsable(exam);
    await this.examService.assertEmployeeInScope(exam.id, employeeId);

    const now = new Date();
    if (now.getTime() < exam.startAt.getTime()) {
      throw new BizException(ErrorCode.CONFLICT, '考试尚未开始，请稍后再进入', HttpStatus.CONFLICT);
    }
    if (now.getTime() > exam.endAt.getTime()) {
      throw new BizException(ErrorCode.CONFLICT, '考试已结束，不能进入', HttpStatus.CONFLICT);
    }

    const existing = await this.attempts.find({ where: { examId: exam.id, employeeId } });
    const ongoing = existing.find((attempt) => attempt.status === AttemptStatus.IN_PROGRESS);
    if (ongoing) {
      // 已在进行中：刷新截止时间后直接返回原记录，避免重复创建
      if (now.getTime() > ongoing.deadlineAt.getTime()) {
        await this.submitAttempt(ongoing, true);
        throw new BizException(ErrorCode.CONFLICT, '本次作答已达截止时间，已自动交卷', HttpStatus.CONFLICT);
      }
      return this.toAttemptView(ongoing);
    }

    const used = existing.filter((attempt) => attempt.status !== AttemptStatus.VOID).length;
    if (used >= exam.attemptLimit) {
      throw new BizException(ErrorCode.CONFLICT, '作答次数已用完，不能再次参加', HttpStatus.CONFLICT);
    }

    const snapshot = await this.loadSnapshot(exam);
    const content = this.applyShuffle(snapshot, exam);
    const deadlineAt = new Date(
      Math.min(now.getTime() + exam.durationMinutes * 60 * 1000, exam.endAt.getTime()),
    );

    let attempt: ExamAttempt;
    try {
      attempt = await this.attempts.manager.transaction(async (manager) => {
        const created = await manager.getRepository(ExamAttempt).save(
          manager.getRepository(ExamAttempt).create({
            examId: exam.id,
            employeeId,
            attemptNo: used + 1,
            contentSnapshot: content as unknown as Record<string, unknown>,
            startedAt: now,
            deadlineAt,
            submittedAt: null,
            durationSeconds: null,
            status: AttemptStatus.IN_PROGRESS,
            objectiveScore: '0.00',
            subjectiveScore: null,
            totalScore: null,
            isPass: null,
            autoSubmitted: 0,
          }),
        );
        await manager.getRepository(ExamAnswer).insert(
          content.questions.map((question) => ({
            attemptId: created.id,
            questionId: question.questionId,
            questionType: question.type,
            answer: null as never,
            maxScore: question.score,
            score: '0.00',
            isCorrect: null,
            gradingStatus: question.type === QuestionType.ESSAY ? 1 : 0,
            answeredAt: null,
          })) as never,
        );
        return created;
      });
    } catch (error) {
      if (isDuplicateEntry(error)) {
        throw new BizException(ErrorCode.CONFLICT, '考试正在进行中，请刷新后继续作答', HttpStatus.CONFLICT);
      }
      throw error;
    }

    return this.toAttemptView(attempt);
  }

  /** 断网或刷新后恢复作答：返回题目、已保存答案与服务端截止时间 */
  async getAttempt(attemptId: string, employeeId: string) {
    const attempt = await this.findOwnedAttempt(attemptId, employeeId);
    if (attempt.status === AttemptStatus.IN_PROGRESS && new Date().getTime() > attempt.deadlineAt.getTime()) {
      await this.submitAttempt(attempt, true);
    }
    if (attempt.status !== AttemptStatus.IN_PROGRESS) {
      return {
        ...this.toAttemptView(attempt, false),
        submitted: true,
        statusText: ATTEMPT_STATUS_TEXT[attempt.status],
      };
    }
    return this.toAttemptView(attempt);
  }

  /** 自动保存：只写入快照内的题目，保存成功与本地暂存需前端区分提示 */
  async saveAnswers(attemptId: string, employeeId: string, dto: SaveAnswersDto) {
    const attempt = await this.findOwnedAttempt(attemptId, employeeId);
    if (attempt.status !== AttemptStatus.IN_PROGRESS) {
      throw new BizException(ErrorCode.CONFLICT, '本次作答已结束，不能继续保存', HttpStatus.CONFLICT);
    }
    const exam = await this.examService.findOrFail(attempt.examId);
    const now = new Date();
    if (now.getTime() > attempt.deadlineAt.getTime()) {
      await this.submitAttempt(attempt, true);
      throw new BizException(ErrorCode.CONFLICT, '本次作答已到截止时间，已自动交卷', HttpStatus.CONFLICT);
    }
    if (exam.status === ExamStatus.CLOSED) {
      await this.submitAttempt(attempt, true);
      throw new BizException(ErrorCode.CONFLICT, '考试已关闭，已按已保存答案自动交卷', HttpStatus.CONFLICT);
    }

    const content = attempt.contentSnapshot as unknown as SnapshotContent;
    const validIds = new Set(content.questions.map((question) => question.questionId));
    const rows = dto.answers.filter((item) => validIds.has(item.questionId));
    if (rows.length === 0) {
      return { savedAt: now, savedCount: 0 };
    }

    await this.attempts.manager.transaction(async (manager) => {
      const repository = manager.getRepository(ExamAnswer);
      for (const item of rows) {
        await repository.update(
          { attemptId: attempt.id, questionId: item.questionId },
          { answer: (item.answer ?? null) as never, answeredAt: now },
        );
      }
    });
    return { savedAt: now, savedCount: rows.length };
  }

  /** 交卷：幂等，重复提交只生成一次成绩（EXAM-07 / EXAM-08） */
  async submit(attemptId: string, employeeId: string) {
    const attempt = await this.findOwnedAttempt(attemptId, employeeId);
    if (attempt.status !== AttemptStatus.IN_PROGRESS) {
      return {
        attemptId: attempt.id,
        status: attempt.status,
        statusText: ATTEMPT_STATUS_TEXT[attempt.status],
        alreadySubmitted: true,
        objectiveScore: attempt.objectiveScore,
      };
    }
    await this.submitAttempt(attempt, false);
    const refreshed = await this.attempts.findOne({ where: { id: attempt.id } });
    return {
      attemptId: attempt.id,
      status: refreshed?.status ?? attempt.status,
      statusText: ATTEMPT_STATUS_TEXT[refreshed?.status ?? attempt.status],
      alreadySubmitted: false,
      objectiveScore: refreshed?.objectiveScore ?? attempt.objectiveScore,
      needGrading: refreshed ? refreshed.status !== AttemptStatus.GRADED && refreshed.status !== AttemptStatus.PUBLISHED : false,
      objectiveOnly: true,
    };
  }

  /** 我的成绩列表：总分仅在成绩发布后返回 */
  async listMyResults(employeeId: string, query: QueryAttemptDto) {
    const qb = this.attempts
      .createQueryBuilder('attempt')
      .where('attempt.employeeId = :employeeId', { employeeId })
      .andWhere('attempt.status IN (:...statuses)', {
        statuses: [AttemptStatus.PENDING_GRADING, AttemptStatus.GRADING, AttemptStatus.GRADED, AttemptStatus.PUBLISHED],
      });
    if (query.examId) {
      qb.andWhere('attempt.examId = :examId', { examId: query.examId });
    }
    qb.orderBy('attempt.submittedAt', 'DESC')
      .addOrderBy('attempt.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const exams = rows.length > 0
      ? await this.exams.find({ where: { id: In(rows.map((row) => row.examId)) }, select: ['id', 'name', 'passScore'] })
      : [];
    const examMap = new Map(exams.map((exam) => [exam.id, exam]));

    return {
      items: rows.map((row) => {
        const exam = examMap.get(row.examId);
        const published = row.status === AttemptStatus.PUBLISHED;
        return {
          attemptId: row.id,
          examId: row.examId,
          examName: exam?.name ?? '',
          attemptNo: row.attemptNo,
          status: row.status,
          statusText: ATTEMPT_STATUS_TEXT[row.status],
          submittedAt: row.submittedAt,
          durationSeconds: row.durationSeconds,
          objectiveScore: row.objectiveScore,
          totalScore: published ? row.totalScore : null,
          passScore: exam?.passScore ?? null,
          isPass: published ? row.isPass : null,
          needGrading: row.status === AttemptStatus.PENDING_GRADING || row.status === AttemptStatus.GRADING,
        };
      }),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** 成绩详情：解析与标准答案按考试配置开放，未开放时不下发（EXAM-09） */
  async result(attemptId: string, employeeId: string) {
    const attempt = await this.findOwnedAttempt(attemptId, employeeId);
    if (attempt.status === AttemptStatus.IN_PROGRESS) {
      throw new BizException(ErrorCode.CONFLICT, '本次考试尚未交卷', HttpStatus.CONFLICT);
    }
    const exam = await this.examService.findOrFail(attempt.examId);
    const content = attempt.contentSnapshot as unknown as SnapshotContent;
    const answers = await this.answers.find({ where: { attemptId: attempt.id } });
    const answerMap = new Map(answers.map((answer) => [answer.questionId, answer]));
    const analysisVisible = this.isAnalysisVisible(exam, attempt);
    const published = attempt.status === AttemptStatus.PUBLISHED;

    return {
      attemptId: attempt.id,
      examId: exam.id,
      examName: exam.name,
      status: attempt.status,
      statusText: ATTEMPT_STATUS_TEXT[attempt.status],
      submittedAt: attempt.submittedAt,
      durationSeconds: attempt.durationSeconds,
      objectiveScore: attempt.objectiveScore,
      subjectiveScore: published ? attempt.subjectiveScore : null,
      totalScore: published ? attempt.totalScore : null,
      passScore: exam.passScore,
      isPass: published ? attempt.isPass : null,
      needGrading: attempt.status === AttemptStatus.PENDING_GRADING || attempt.status === AttemptStatus.GRADING,
      analysisVisible,
      questions: content.questions.map((question) => {
        const answer = answerMap.get(question.questionId);
        return {
          questionId: question.questionId,
          type: question.type,
          stem: question.stem,
          sortNo: question.sortNo,
          maxScore: question.score,
          myAnswer: answer?.answer ?? null,
          score: analysisVisible || published ? answer?.score ?? '0.00' : null,
          isCorrect: analysisVisible ? answer?.isCorrect ?? null : null,
          gradingStatus: answer?.gradingStatus ?? 0,
          standardAnswer: analysisVisible ? question.standardAnswer : null,
          analysis: analysisVisible ? question.analysis : null,
          options: question.options.map((option) => ({
            optionKey: option.optionKey,
            content: option.content,
            isCorrect: analysisVisible ? option.isCorrect : null,
          })),
          blankAnswers: analysisVisible
            ? question.blankAnswers.map((blank) => ({
              blankIndex: blank.blankIndex,
              acceptableAnswers: blank.acceptableAnswers,
              score: blank.score,
            }))
            : [],
          rubrics: analysisVisible ? question.rubrics : [],
        };
      }),
    };
  }

  /** 到期或考试关闭时批量自动交卷，由定时任务与关键接口触发 */
  async autoSubmitExpired(now = new Date()): Promise<number> {
    const expired = await this.attempts
      .createQueryBuilder('attempt')
      .where('attempt.status = :status', { status: AttemptStatus.IN_PROGRESS })
      .andWhere('attempt.deadlineAt <= :now', { now })
      .orderBy('attempt.deadlineAt', 'ASC')
      .take(200)
      .getMany();

    let submitted = 0;
    for (const attempt of expired) {
      try {
        await this.submitAttempt(attempt, true);
        submitted += 1;
      } catch (error) {
        this.logger.error(`自动交卷失败 attempt=${attempt.id}: ${(error as Error).message}`);
      }
    }
    return submitted;
  }

  /** 关闭考试时对进行中的作答按已保存答案自动交卷 */
  async autoSubmitByExam(examId: string): Promise<number> {
    const ongoing = await this.attempts.find({
      where: { examId, status: AttemptStatus.IN_PROGRESS },
      take: 500,
    });
    let submitted = 0;
    for (const attempt of ongoing) {
      try {
        await this.submitAttempt(attempt, true);
        submitted += 1;
      } catch (error) {
        this.logger.error(`关闭考试自动交卷失败 attempt=${attempt.id}: ${(error as Error).message}`);
      }
    }
    return submitted;
  }

  /** 阅卷完成后重算总分与及格状态，阅卷与改分流程共用 */
  async recalculateAttempt(attemptId: string): Promise<void> {
    const attempt = await this.attempts.findOne({ where: { id: attemptId } });
    if (!attempt) {
      return;
    }
    const exam = await this.examService.findOrFail(attempt.examId);
    const answers = await this.answers.find({ where: { attemptId } });
    const objective = sumScores(
      answers.filter((answer) => answer.questionType !== QuestionType.ESSAY).map((answer) => answer.score),
    );
    const subjective = sumScores(
      answers.filter((answer) => answer.questionType === QuestionType.ESSAY).map((answer) => answer.score),
    );
    const pending = answers.filter(
      (answer) => answer.questionType === QuestionType.ESSAY && answer.gradingStatus !== 2,
    ).length;

    attempt.objectiveScore = toScore(objective);
    if (exam.needGrading === 1) {
      attempt.subjectiveScore = toScore(subjective);
      if (pending > 0) {
        if (attempt.status !== AttemptStatus.PUBLISHED) {
          attempt.status = answers.some((answer) => answer.questionType === QuestionType.ESSAY && answer.gradingStatus === 2)
            ? AttemptStatus.GRADING
            : AttemptStatus.PENDING_GRADING;
        }
        attempt.totalScore = null;
        attempt.isPass = null;
      } else {
        const totalScore = round2(objective + subjective);
        attempt.totalScore = toScore(totalScore);
        attempt.isPass = totalScore >= Number(exam.passScore) ? 1 : 0;
        attempt.gradedAt = attempt.gradedAt ?? new Date();
        if (attempt.status !== AttemptStatus.PUBLISHED) {
          attempt.status = AttemptStatus.GRADED;
        }
      }
    } else {
      attempt.subjectiveScore = null;
      const totalScore = round2(objective);
      attempt.totalScore = toScore(totalScore);
      attempt.isPass = totalScore >= Number(exam.passScore) ? 1 : 0;
      attempt.gradedAt = attempt.gradedAt ?? new Date();
      if (attempt.status !== AttemptStatus.PUBLISHED) {
        attempt.status = AttemptStatus.GRADED;
      }
    }
    await this.attempts.save(attempt);
  }

  /** 成绩发布：仅已出分的记录可发布（GRADE-09） */
  async publishScores(examId: string, operatorId: string, requestId: string | null): Promise<{ published: number }> {
    const exam = await this.examService.findOrFail(examId);
    const pending = await this.attempts.count({
      where: { examId: exam.id, status: In([AttemptStatus.PENDING_GRADING, AttemptStatus.GRADING]) },
    });
    if (pending > 0) {
      throw new BizException(ErrorCode.CONFLICT, `还有 ${pending} 份作答未完成阅卷，不能发布成绩`, HttpStatus.CONFLICT);
    }
    const gradable = await this.attempts.find({ where: { examId: exam.id, status: AttemptStatus.GRADED } });
    const now = new Date();
    for (const attempt of gradable) {
      attempt.status = AttemptStatus.PUBLISHED;
      attempt.publishedAt = now;
      await this.attempts.save(attempt);
    }
    await this.audit.record({
      operatorId,
      module: 'GRADING',
      action: 'PUBLISH',
      targetType: 'EXAM',
      targetId: exam.id,
      after: { published: gradable.length },
      requestId,
    });
    return { published: gradable.length };
  }

  /** 管理端作答名单：含员工与部门信息，用于成绩明细与导出核对 */
  async listExamAttempts(examId: string, page: number, pageSize: number) {
    const exam = await this.examService.findOrFail(examId);
    const [rows, total] = await this.attempts.findAndCount({
      where: { examId: exam.id },
      order: { employeeId: 'ASC', attemptNo: 'ASC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    const employeeIds = [...new Set(rows.map((row) => row.employeeId))];
    const employees = employeeIds.length > 0
      ? await this.employees.find({ where: { id: In(employeeIds) } })
      : [];
    const departmentIds = [...new Set(employees.map((employee) => employee.departmentId))];
    const departments = departmentIds.length > 0
      ? await this.departments.find({ where: { id: In(departmentIds) }, select: ['id', 'name'] })
      : [];
    const employeeMap = new Map(employees.map((employee) => [employee.id, employee]));
    const departmentMap = new Map(departments.map((department) => [department.id, department.name]));

    return {
      items: rows.map((row) => {
        const employee = employeeMap.get(row.employeeId);
        return {
          attemptId: row.id,
          attemptNo: row.attemptNo,
          employeeId: row.employeeId,
          employeeNo: employee?.employeeNo ?? '',
          employeeName: employee?.name ?? '',
          departmentName: employee ? departmentMap.get(employee.departmentId) ?? null : null,
          status: row.status,
          statusText: ATTEMPT_STATUS_TEXT[row.status],
          objectiveScore: row.objectiveScore,
          subjectiveScore: row.subjectiveScore,
          totalScore: row.totalScore,
          isPass: row.isPass,
          startedAt: row.startedAt,
          submittedAt: row.submittedAt,
          durationSeconds: row.durationSeconds,
          autoSubmitted: row.autoSubmitted,
        };
      }),
      total,
      page,
      pageSize,
    };
  }

  async findOwnedAttempt(attemptId: string, employeeId: string): Promise<ExamAttempt> {
    const attempt = await this.attempts.findOne({ where: { id: attemptId } });
    if (!attempt) {
      throw new BizException(ErrorCode.NOT_FOUND, '作答记录不存在', HttpStatus.NOT_FOUND);
    }
    if (attempt.employeeId !== employeeId) {
      throw new BizException(ErrorCode.FORBIDDEN, '无权查看他人的作答记录', HttpStatus.FORBIDDEN);
    }
    return attempt;
  }

  /** 交卷主流程：判分客观题、生成阅卷任务、写入成绩状态 */
  async submitAttempt(attempt: ExamAttempt, auto: boolean): Promise<void> {
    if (attempt.status !== AttemptStatus.IN_PROGRESS) {
      return;
    }
    const exam = await this.examService.findOrFail(attempt.examId);
    const content = attempt.contentSnapshot as unknown as SnapshotContent;
    const answers = await this.answers.find({ where: { attemptId: attempt.id } });
    const answerMap = new Map(answers.map((answer) => [answer.questionId, answer]));
    const now = new Date();

    let objectiveScore = 0;
    const tasks: Array<{ examAnswerId: string; questionId: string }> = [];

    await this.attempts.manager.transaction(async (manager) => {
      const answerRepo = manager.getRepository(ExamAnswer);
      for (const question of content.questions) {
        const answer = answerMap.get(question.questionId);
        if (!answer) {
          continue;
        }
        if (question.type === QuestionType.ESSAY) {
          await answerRepo.update(answer.id, { score: '0.00', isCorrect: null, gradingStatus: 1 });
          tasks.push({ examAnswerId: answer.id, questionId: question.questionId });
          continue;
        }
        const outcome = judgeObjective(
          {
            type: question.type,
            standardAnswer: question.standardAnswer,
            blankCount: question.blankCount,
            maxScore: question.score,
            blankAnswers: question.blankAnswers,
            multiChoiceStrategy: content.multiChoiceStrategy,
          },
          answer.answer,
        );
        objectiveScore += outcome.score;
        await answerRepo.update(answer.id, {
          score: toScore(outcome.score),
          isCorrect: outcome.correct ? 1 : 0,
          gradingStatus: 0,
        });
      }

      const taskRepo = manager.getRepository(GradingTask);
      for (const task of tasks) {
        const exists = await taskRepo.findOne({ where: { examAnswerId: task.examAnswerId } });
        if (!exists) {
          await taskRepo.insert({
            attemptId: attempt.id,
            examId: exam.id,
            questionId: task.questionId,
            examAnswerId: task.examAnswerId,
            graderAdminId: null,
            status: GradingTaskStatus.UNASSIGNED,
            deadlineAt: null,
            assignedAt: null,
            submittedAt: null,
          });
        }
      }

      attempt.objectiveScore = toScore(objectiveScore);
      attempt.submittedAt = now;
      attempt.durationSeconds = Math.max(Math.floor((now.getTime() - attempt.startedAt.getTime()) / 1000), 0);
      attempt.autoSubmitted = auto ? 1 : 0;
      if (exam.needGrading === 1) {
        attempt.status = AttemptStatus.PENDING_GRADING;
        attempt.totalScore = null;
        attempt.isPass = null;
      } else {
        const totalScore = round2(objectiveScore);
        attempt.status = AttemptStatus.GRADED;
        attempt.subjectiveScore = null;
        attempt.totalScore = toScore(totalScore);
        attempt.isPass = totalScore >= Number(exam.passScore) ? 1 : 0;
        attempt.gradedAt = now;
      }
      await manager.getRepository(ExamAttempt).save(attempt);
    });

    await this.audit.record({
      operatorId: attempt.employeeId,
      operatorType: AuditOperatorType.EMPLOYEE,
      module: 'EXAM',
      action: 'UPDATE',
      targetType: 'EXAM_ATTEMPT',
      targetId: attempt.id,
      after: { stage: auto ? 'AUTO_SUBMIT' : 'SUBMIT', objectiveScore: toScore(objectiveScore) },
      result: 1,
      requestId: null,
    });
  }

  private async toAttemptView(attempt: ExamAttempt, withAnswers = true) {
    const exam = await this.examService.findOrFail(attempt.examId);
    const content = attempt.contentSnapshot as unknown as SnapshotContent;
    const answers = withAnswers
      ? await this.answers.find({ where: { attemptId: attempt.id } })
      : [];
    const answerMap = new Map(answers.map((answer) => [answer.questionId, answer]));

    const questions: AttemptQuestionView[] = content.questions.map((question) => ({
      questionId: question.questionId,
      type: question.type,
      score: question.score,
      sortNo: question.sortNo,
      stem: question.stem,
      blankCount: question.blankCount,
      options: question.options.map((option) => ({ optionKey: option.optionKey, content: option.content })),
    }));

    return {
      attemptId: attempt.id,
      examId: attempt.examId,
      examName: exam.name,
      attemptNo: attempt.attemptNo,
      status: attempt.status,
      statusText: ATTEMPT_STATUS_TEXT[attempt.status],
      startedAt: attempt.startedAt,
      deadlineAt: attempt.deadlineAt,
      serverTime: new Date(),
      durationMinutes: exam.durationMinutes,
      questionCount: content.questionCount,
      totalScore: content.totalScore,
      questions,
      answers: withAnswers
        ? questions.map((question) => ({
          questionId: question.questionId,
          answer: answerMap.get(question.questionId)?.answer ?? null,
        }))
        : [],
      submitted: attempt.status !== AttemptStatus.IN_PROGRESS,
    };
  }

  private async loadSnapshot(exam: Exam): Promise<SnapshotContent> {
    if (!exam.paperSnapshotId || exam.paperSnapshotId === '0') {
      throw new BizException(ErrorCode.CONFLICT, '考试尚未发布或试卷快照缺失，请联系管理员', HttpStatus.CONFLICT);
    }
    const snapshot = await this.snapshots.findOne({ where: { id: exam.paperSnapshotId } });
    if (!snapshot) {
      throw new BizException(ErrorCode.CONFLICT, '试卷快照不存在，请联系管理员', HttpStatus.CONFLICT);
    }
    return snapshot.content as unknown as SnapshotContent;
  }

  /** 按考试配置打乱题目与选项顺序，答案与分值不变 */
  private applyShuffle(content: SnapshotContent, exam: Exam): SnapshotContent {
    const questions = content.questions.map((question) => ({
      ...question,
      options: exam.shuffleOption === 1 ? shuffleArray([...question.options]) : [...question.options],
    }));
    const ordered = exam.shuffleQuestion === 1 ? shuffleArray(questions) : questions;
    return {
      ...content,
      questions: ordered.map((question, index) => ({ ...question, sortNo: index + 1 })),
    };
  }

  private isAnalysisVisible(exam: Exam, attempt: ExamAttempt): boolean {
    if (attempt.status === AttemptStatus.PUBLISHED) {
      return true;
    }
    const now = new Date();
    if (exam.analysisOpenType === 1) {
      return now.getTime() > exam.endAt.getTime();
    }
    if (exam.analysisOpenType === 2) {
      // 成绩发布后才开放解析，未发布前一律不下发
      return false;
    }
    return Boolean(exam.analysisOpenAt && now.getTime() >= exam.analysisOpenAt.getTime());
  }

  private assertExamUsable(exam: Exam): void {
    if (exam.status === ExamStatus.DRAFT) {
      throw new BizException(ErrorCode.CONFLICT, '考试尚未发布', HttpStatus.CONFLICT);
    }
    if (exam.status === ExamStatus.CLOSED) {
      throw new BizException(ErrorCode.CONFLICT, '考试已关闭，不能参加', HttpStatus.CONFLICT);
    }
  }

  private displayStatusText(status: ExamDisplayStatus): string {
    switch (status) {
      case ExamDisplayStatus.ONGOING:
        return '进行中';
      case ExamDisplayStatus.PUBLISHED:
        return '未开始';
      case ExamDisplayStatus.FINISHED:
        return '已结束';
      case ExamDisplayStatus.CLOSED:
        return '已关闭';
      default:
        return '草稿';
    }
  }

  /** 批量判断考试是否在员工参考范围内，避免逐个考试查询 */
  private async filterExamsInScope(exams: Exam[], employee: Employee): Promise<Set<string>> {
    const result = new Set<string>();
    if (exams.length === 0) {
      return result;
    }
    const scopeRows = await this.scopes.find({ where: { examId: In(exams.map((exam) => exam.id)) } });
    const allScopeExams = new Set(scopeRows.filter((row) => row.scopeType === 1).map((row) => row.examId));
    const directExams = new Set(
      scopeRows.filter((row) => row.scopeType === 3 && row.targetId === employee.id).map((row) => row.examId),
    );

    const departmentScopes = scopeRows.filter((row) => row.scopeType === 2);
    const expandedByScope = new Map<string, Set<string>>();
    if (departmentScopes.length > 0) {
      const allDepartments = await this.departments.find({ select: ['id', 'parentId'] });
      const childrenMap = new Map<string, string[]>();
      for (const row of allDepartments) {
        const list = childrenMap.get(row.parentId) ?? [];
        list.push(row.id);
        childrenMap.set(row.parentId, list);
      }
      for (const scope of departmentScopes) {
        const key = `${scope.examId}-${scope.targetId}-${scope.includeChildren}`;
        if (expandedByScope.has(key)) {
          continue;
        }
        const ids = new Set<string>([scope.targetId]);
        if (scope.includeChildren === 1) {
          const queue = [...(childrenMap.get(scope.targetId) ?? [])];
          while (queue.length > 0) {
            const current = queue.shift() as string;
            ids.add(current);
            queue.push(...(childrenMap.get(current) ?? []));
          }
        }
        expandedByScope.set(key, ids);
      }
    }

    for (const exam of exams) {
      if (allScopeExams.has(exam.id) || directExams.has(exam.id)) {
        result.add(exam.id);
        continue;
      }
      const matched = departmentScopes.some(
        (scope) =>
          scope.examId === exam.id &&
          expandedByScope.get(`${scope.examId}-${scope.targetId}-${scope.includeChildren}`)?.has(employee.departmentId),
      );
      if (matched) {
        result.add(exam.id);
      }
    }
    return result;
  }
}

function shuffleArray<T>(items: T[]): T[] {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
  return items;
}

function isDuplicateEntry(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === 'ER_DUP_ENTRY';
}
