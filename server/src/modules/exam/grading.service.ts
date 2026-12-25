import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { round2, toScore } from '../../common/utils/score.util';
import { RequestActor } from '../../common/types/request.types';
import { AuditService } from '../system/audit.service';
import { AdminUser } from '../org/entities/admin-user.entity';
import { AdminUserRole } from '../org/entities/admin-user-role.entity';
import { Role } from '../org/entities/role.entity';
import { QuestionType } from '../question/entities/question.entity';
import { QueryGradingTaskDto } from './dto/grading.dto';
import { GradeTaskDto } from './dto/grading.dto';
import { AttemptService, SnapshotContent, SnapshotQuestion } from './attempt.service';
import { ExamAnswer } from './entities/exam-answer.entity';
import { ExamAttempt } from './entities/exam-attempt.entity';
import { Exam } from './entities/exam.entity';
import { GradeRevision } from './entities/grade-revision.entity';
import { GradingRecord } from './entities/grading-record.entity';
import { GradingTask, GradingTaskStatus } from './entities/grading-task.entity';

const GRADER_ROLES = ['EXAM_ADMIN', 'SYSTEM_ADMIN'];

export const GRADING_TASK_STATUS_TEXT: Record<GradingTaskStatus, string> = {
  [GradingTaskStatus.UNASSIGNED]: '待分配',
  [GradingTaskStatus.PENDING]: '待阅卷',
  [GradingTaskStatus.GRADED]: '已阅卷',
  [GradingTaskStatus.VOID]: '已作废',
};

/** 阅卷（GRADE-01 ~ GRADE-10）：任务分配、匿名评分、暂存提交、改分留痕与阅卷进度 */
@Injectable()
export class GradingService {
  constructor(
    @InjectRepository(GradingTask) private readonly tasks: Repository<GradingTask>,
    @InjectRepository(GradingRecord) private readonly records: Repository<GradingRecord>,
    @InjectRepository(GradeRevision) private readonly revisionRepo: Repository<GradeRevision>,
    @InjectRepository(ExamAnswer) private readonly answers: Repository<ExamAnswer>,
    @InjectRepository(ExamAttempt) private readonly attempts: Repository<ExamAttempt>,
    @InjectRepository(Exam) private readonly exams: Repository<Exam>,
    @InjectRepository(AdminUser) private readonly admins: Repository<AdminUser>,
    private readonly attemptService: AttemptService,
    private readonly audit: AuditService,
  ) {}

  /** 阅卷任务列表：阅卷员只能看到分配给自己的任务（权限取并集） */
  async list(query: QueryGradingTaskDto, actor: RequestActor) {
    const qb = this.tasks.createQueryBuilder('task');
    if (query.examId) {
      qb.andWhere('task.examId = :examId', { examId: query.examId });
    }
    if (query.status !== undefined) {
      qb.andWhere('task.status = :status', { status: query.status });
    }
    if (query.questionId) {
      qb.andWhere('task.questionId = :questionId', { questionId: query.questionId });
    }
    const onlyMine = query.mine === true || !this.hasExamPrivilege(actor);
    if (onlyMine) {
      qb.andWhere('task.graderAdminId = :adminId', { adminId: actor.id });
    }

    qb.orderBy('task.createdAt', 'ASC')
      .addOrderBy('task.id', 'ASC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const [examMap, graderMap] = await Promise.all([
      this.loadExamMap(rows.map((row) => row.examId)),
      this.loadAdminMap(rows.map((row) => row.graderAdminId).filter((id): id is string => Boolean(id))),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        examId: row.examId,
        examName: examMap.get(row.examId)?.name ?? '',
        questionId: row.questionId,
        attemptId: row.attemptId,
        status: row.status,
        statusText: GRADING_TASK_STATUS_TEXT[row.status],
        graderAdminId: row.graderAdminId,
        graderName: row.graderAdminId ? graderMap.get(row.graderAdminId) ?? null : null,
        assignedAt: row.assignedAt,
        submittedAt: row.submittedAt,
        deadlineAt: row.deadlineAt,
        overdue: Boolean(row.deadlineAt && row.status === GradingTaskStatus.PENDING && row.deadlineAt.getTime() < Date.now()),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** 可分配阅卷员列表：启用中的考试管理员、系统管理员与阅卷员 */
  async graders() {
    const admins = await this.admins.find({ where: { status: 1 }, order: { id: 'ASC' } });
    if (admins.length === 0) {
      return [];
    }
    const adminIds = admins.map((admin) => admin.id);
    const [links, roles] = await Promise.all([
      this.admins.manager.getRepository(AdminUserRole).find({ where: { adminUserId: In(adminIds) } }),
      this.admins.manager.getRepository(Role).find(),
    ]);
    const codeById = new Map(roles.map((role) => [role.id, role.code]));
    const codesByAdmin = new Map<string, string[]>();
    for (const link of links) {
      const code = codeById.get(link.roleId);
      if (!code) {
        continue;
      }
      const list = codesByAdmin.get(link.adminUserId) ?? [];
      list.push(code);
      codesByAdmin.set(link.adminUserId, list);
    }
    return admins
      .map((admin) => ({
        id: admin.id,
        account: admin.account,
        name: admin.name,
        roles: codesByAdmin.get(admin.id) ?? [],
      }))
      .filter((admin) => admin.roles.some((code) => GRADER_ROLES.includes(code) || code === 'GRADER'));
  }

  /** 批量分配：只有待分配或待阅卷的任务可以改派 */
  async assign(taskIds: string[], graderAdminId: string, operatorId: string, requestId: string | null) {
    const grader = await this.admins.findOne({ where: { id: graderAdminId } });
    if (!grader || grader.status !== 1) {
      throw new BizException(ErrorCode.PARAM_INVALID, '阅卷员不存在或已停用');
    }
    const tasks = await this.tasks.find({ where: { id: In(taskIds) } });
    if (tasks.length !== taskIds.length) {
      throw new BizException(ErrorCode.PARAM_INVALID, '部分阅卷任务不存在，请刷新后重试');
    }
    const graded = tasks.filter((task) => task.status === GradingTaskStatus.GRADED);
    if (graded.length > 0) {
      throw new BizException(ErrorCode.CONFLICT, '已阅卷的任务不能重新分配', HttpStatus.CONFLICT);
    }

    const now = new Date();
    for (const task of tasks) {
      task.graderAdminId = grader.id;
      task.status = GradingTaskStatus.PENDING;
      task.assignedAt = now;
      await this.tasks.save(task);
    }
    await this.audit.record({
      operatorId,
      module: 'GRADING',
      action: 'UPDATE',
      targetType: 'GRADING_TASK',
      targetId: null,
      after: { taskIds, graderAdminId: grader.id, count: tasks.length },
      requestId,
    });
    return { assigned: tasks.length };
  }

  /** 阅卷详情：隐藏考生姓名、工号与部门（GRADE-03） */
  async detail(taskId: string, actor: RequestActor) {
    const task = await this.findTaskOrFail(taskId);
    this.assertCanGrade(task, actor);
    const attempt = await this.attempts.findOne({ where: { id: task.attemptId } });
    if (!attempt) {
      throw new BizException(ErrorCode.NOT_FOUND, '作答记录不存在', HttpStatus.NOT_FOUND);
    }
    const content = attempt.contentSnapshot as unknown as SnapshotContent;
    const question = content.questions.find((item) => item.questionId === task.questionId);
    if (!question) {
      throw new BizException(ErrorCode.CONFLICT, '题目快照缺失，无法阅卷', HttpStatus.CONFLICT);
    }
    const answer = await this.answers.findOne({ where: { id: task.examAnswerId } });
    const record = await this.records.findOne({ where: { gradingTaskId: task.id } });
    const exam = await this.exams.findOne({ where: { id: task.examId }, select: ['id', 'name'] });

    return {
      taskId: task.id,
      examId: task.examId,
      examName: exam?.name ?? '',
      attemptId: task.attemptId,
      status: task.status,
      statusText: GRADING_TASK_STATUS_TEXT[task.status],
      deadlineAt: task.deadlineAt,
      question: this.toGradingQuestion(question),
      answer: answer?.answer ?? null,
      maxScore: answer?.maxScore ?? question.score,
      currentScore: answer?.score ?? '0.00',
      gradingStatus: answer?.gradingStatus ?? 0,
      record: record
        ? {
          totalScore: record.totalScore,
          rubricScores: record.rubricScores,
          comment: record.gradingComment,
          submittedAt: record.submittedAt,
        }
        : null,
    };
  }

  /** 评分：按要点给分并校验合计，草稿不影响已阅数量（GRADE-04 / GRADE-05） */
  async grade(taskId: string, dto: GradeTaskDto, actor: RequestActor, requestId: string | null) {
    const task = await this.findTaskOrFail(taskId);
    this.assertCanGrade(task, actor);
    if (task.status === GradingTaskStatus.GRADED && dto.draft) {
      throw new BizException(ErrorCode.CONFLICT, '已提交评分的任务不能暂存，请使用改分功能', HttpStatus.CONFLICT);
    }

    const answer = await this.answers.findOne({ where: { id: task.examAnswerId } });
    if (!answer) {
      throw new BizException(ErrorCode.NOT_FOUND, '作答明细不存在', HttpStatus.NOT_FOUND);
    }
    const attempt = await this.attempts.findOne({ where: { id: task.attemptId } });
    if (!attempt) {
      throw new BizException(ErrorCode.NOT_FOUND, '作答记录不存在', HttpStatus.NOT_FOUND);
    }
    const content = attempt.contentSnapshot as unknown as SnapshotContent;
    const question = content.questions.find((item) => item.questionId === task.questionId);
    const maxScore = Number(answer.maxScore);
    const totalScore = round2(Number(dto.totalScore));
    if (totalScore > maxScore + 0.001) {
      throw new BizException(ErrorCode.PARAM_INVALID, `得分不能超过本题满分 ${maxScore}`);
    }

    let rubricScores: Array<{ rubric_id: string; score: number }> | null = null;
    if (dto.rubricScores && dto.rubricScores.length > 0) {
      const rubrics = new Map((question?.rubrics ?? []).map((rubric) => [rubric.id, Number(rubric.score)]));
      let sum = 0;
      rubricScores = [];
      for (const item of dto.rubricScores) {
        const rubricMax = rubrics.get(item.rubricId);
        if (rubricMax === undefined) {
          throw new BizException(ErrorCode.PARAM_INVALID, '评分要点不属于该题目');
        }
        if (item.score > rubricMax + 0.001) {
          throw new BizException(ErrorCode.PARAM_INVALID, '要点得分不能超过该要点分值');
        }
        sum += item.score;
        rubricScores.push({ rubric_id: item.rubricId, score: round2(item.score) });
      }
      if (Math.abs(round2(sum) - totalScore) > 0.01) {
        throw new BizException(ErrorCode.PARAM_INVALID, '各要点得分合计必须等于本题总得分');
      }
    }

    const now = new Date();
    const isDraft = dto.draft === true;
    const existing = await this.records.findOne({ where: { gradingTaskId: task.id } });
    if (existing) {
      existing.totalScore = toScore(totalScore);
      existing.rubricScores = rubricScores;
      existing.gradingComment = dto.comment?.trim() || null;
      existing.graderAdminId = actor.id;
      existing.submittedAt = now;
      await this.records.save(existing);
    } else {
      await this.records.insert({
        gradingTaskId: task.id,
        attemptId: task.attemptId,
        questionId: task.questionId,
        rubricScores,
        totalScore: toScore(totalScore),
        gradingComment: dto.comment?.trim() || null,
        graderAdminId: actor.id,
        submittedAt: now,
      });
    }

    if (isDraft) {
      if (task.status === GradingTaskStatus.UNASSIGNED) {
        task.status = GradingTaskStatus.PENDING;
        task.graderAdminId = task.graderAdminId ?? actor.id;
        task.assignedAt = task.assignedAt ?? now;
        await this.tasks.save(task);
      }
      return { taskId: task.id, status: task.status, statusText: GRADING_TASK_STATUS_TEXT[task.status], draft: true };
    }

    task.status = GradingTaskStatus.GRADED;
    task.submittedAt = now;
    task.graderAdminId = task.graderAdminId ?? actor.id;
    await this.tasks.save(task);

    answer.score = toScore(totalScore);
    answer.gradingStatus = 2;
    await this.answers.save(answer);

    await this.attemptService.recalculateAttempt(task.attemptId);

    await this.audit.record({
      operatorId: actor.id,
      module: 'GRADING',
      action: 'GRADE',
      targetType: 'GRADING_TASK',
      targetId: task.id,
      after: { totalScore: toScore(totalScore), attemptId: task.attemptId, questionId: task.questionId },
      requestId,
    });

    return { taskId: task.id, status: task.status, statusText: GRADING_TASK_STATUS_TEXT[task.status], draft: false };
  }

  /** 改分：必须填写原因，保留改分前后值与操作人（GRADE-07） */
  async reviseAnswerScore(
    attemptId: string,
    questionId: string,
    revisedScore: number,
    reason: string,
    operatorId: string,
    requestId: string | null,
  ) {
    const answer = await this.answers.findOne({ where: { attemptId, questionId } });
    if (!answer) {
      throw new BizException(ErrorCode.NOT_FOUND, '作答明细不存在', HttpStatus.NOT_FOUND);
    }
    if (answer.gradingStatus !== 2) {
      throw new BizException(ErrorCode.CONFLICT, '该题尚未完成阅卷，不能改分', HttpStatus.CONFLICT);
    }
    const maxScore = Number(answer.maxScore);
    const nextScore = round2(Number(revisedScore));
    if (nextScore > maxScore + 0.001) {
      throw new BizException(ErrorCode.PARAM_INVALID, `改分后分数不能超过本题满分 ${maxScore}`);
    }
    if (Math.abs(nextScore - Number(answer.score)) < 0.001) {
      throw new BizException(ErrorCode.PARAM_INVALID, '改分后分数与原分数相同');
    }

    const task = await this.tasks.findOne({ where: { examAnswerId: answer.id } });
    const record = task ? await this.records.findOne({ where: { gradingTaskId: task.id } }) : null;
    const originalScore = answer.score;

    await this.answers.manager.transaction(async (manager) => {
      await manager.getRepository(ExamAnswer).update(answer.id, { score: toScore(nextScore) });
      if (record) {
        await manager.getRepository(GradingRecord).update(record.id, { totalScore: toScore(nextScore) });
      }
      await manager.getRepository(GradeRevision).insert({
        gradingRecordId: record?.id ?? '0',
        attemptId,
        questionId,
        originalScore,
        revisedScore: toScore(nextScore),
        reason: reason.trim(),
        operatorAdminId: operatorId,
      });
    });

    await this.attemptService.recalculateAttempt(attemptId);
    await this.audit.record({
      operatorId,
      module: 'GRADING',
      action: 'REVISE',
      targetType: 'EXAM_ANSWER',
      targetId: answer.id,
      before: { score: originalScore },
      after: { score: toScore(nextScore), reason: reason.trim() },
      requestId,
    });
    return { attemptId, questionId, originalScore, revisedScore: toScore(nextScore) };
  }

  async revisions(attemptId: string) {
    const rows = await this.revisionRepo.find({ where: { attemptId }, order: { createdAt: 'DESC' } });
    return rows.map((row) => ({
      id: row.id,
      questionId: row.questionId,
      originalScore: row.originalScore,
      revisedScore: row.revisedScore,
      reason: row.reason,
      operatorAdminId: row.operatorAdminId,
      createdAt: row.createdAt,
    }));
  }

  /** 阅卷进度：应阅、已阅、未阅与单题进度（GRADE-08） */
  async progress(examId: string) {
    const tasks = await this.tasks.find({ where: { examId } });
    const active = tasks.filter((task) => task.status !== GradingTaskStatus.VOID);
    const graded = active.filter((task) => task.status === GradingTaskStatus.GRADED);
    const unassigned = active.filter((task) => task.status === GradingTaskStatus.UNASSIGNED);
    const pending = active.filter((task) => task.status === GradingTaskStatus.PENDING);

    const byQuestion = new Map<string, { total: number; graded: number; pending: number; unassigned: number }>();
    for (const task of active) {
      const entry = byQuestion.get(task.questionId) ?? { total: 0, graded: 0, pending: 0, unassigned: 0 };
      entry.total += 1;
      if (task.status === GradingTaskStatus.GRADED) {
        entry.graded += 1;
      } else if (task.status === GradingTaskStatus.PENDING) {
        entry.pending += 1;
      } else {
        entry.unassigned += 1;
      }
      byQuestion.set(task.questionId, entry);
    }

    const exam = await this.exams.findOne({ where: { id: examId }, select: ['id', 'name'] });
    const attempts = await this.attempts.find({ where: { examId }, select: ['id', 'status'] });
    const needGradingAttempts = attempts.filter((attempt) => [2, 3, 4, 5].includes(attempt.status));

    return {
      examId,
      examName: exam?.name ?? '',
      totalTasks: active.length,
      graded: graded.length,
      pending: pending.length,
      unassigned: unassigned.length,
      percent: active.length === 0 ? 100 : round2((graded.length / active.length) * 100),
      attemptCount: attempts.length,
      gradingAttemptCount: needGradingAttempts.length,
      questions: [...byQuestion.entries()].map(([questionId, value]) => ({ questionId, ...value })),
    };
  }

  private toGradingQuestion(question: SnapshotQuestion) {
    return {
      questionId: question.questionId,
      type: question.type as QuestionType,
      stem: question.stem,
      score: question.score,
      blankCount: question.blankCount,
      options: question.options.map((option) => ({ optionKey: option.optionKey, content: option.content })),
      standardAnswer: question.standardAnswer,
      analysis: question.analysis,
      rubrics: question.rubrics,
    };
  }

  private async findTaskOrFail(taskId: string): Promise<GradingTask> {
    const task = await this.tasks.findOne({ where: { id: taskId } });
    if (!task) {
      throw new BizException(ErrorCode.NOT_FOUND, '阅卷任务不存在', HttpStatus.NOT_FOUND);
    }
    return task;
  }

  /** 阅卷员只能处理分配给自己的任务，考试管理员与系统管理员可处理全部任务 */
  private assertCanGrade(task: GradingTask, actor: RequestActor): void {
    if (this.hasExamPrivilege(actor)) {
      return;
    }
    if (task.graderAdminId !== actor.id) {
      throw new BizException(ErrorCode.FORBIDDEN, '该阅卷任务未分配给你', HttpStatus.FORBIDDEN);
    }
  }

  private hasExamPrivilege(actor: RequestActor): boolean {
    return actor.roles.some((role) => GRADER_ROLES.includes(role));
  }

  private async loadExamMap(ids: string[]): Promise<Map<string, Exam>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) {
      return new Map();
    }
    const rows = await this.exams.find({ where: { id: In(unique) } });
    return new Map(rows.map((row) => [row.id, row]));
  }

  private async loadAdminMap(ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) {
      return new Map();
    }
    const rows = await this.admins.find({ where: { id: In(unique) }, select: ['id', 'name'] });
    return new Map(rows.map((row) => [row.id, row.name]));
  }
}
