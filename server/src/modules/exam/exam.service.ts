import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { toScore } from '../../common/utils/score.util';
import { AuditService } from '../system/audit.service';
import { Department } from '../org/entities/department.entity';
import { Employee } from '../org/entities/employee.entity';
import { Question, QuestionType } from '../question/entities/question.entity';
import { CreateExamDto, ExamScopeDto, QueryExamDto, UpdateExamDto } from './dto/exam.dto';
import { Exam, ExamStatus } from './entities/exam.entity';
import { ExamAttempt } from './entities/exam-attempt.entity';
import { ExamScope } from './entities/exam-scope.entity';
import { PaperQuestion } from './entities/paper-question.entity';
import { Paper } from './entities/paper.entity';
import { PaperService } from './paper.service';

/** 列表展示状态由后端统一计算（EXAM-03） */
export enum ExamDisplayStatus {
  DRAFT = 1,
  PUBLISHED = 2,
  ONGOING = 3,
  FINISHED = 4,
  CLOSED = 5,
}

export const EXAM_DISPLAY_STATUS_TEXT: Record<ExamDisplayStatus, string> = {
  [ExamDisplayStatus.DRAFT]: '草稿',
  [ExamDisplayStatus.PUBLISHED]: '已发布',
  [ExamDisplayStatus.ONGOING]: '进行中',
  [ExamDisplayStatus.FINISHED]: '已结束',
  [ExamDisplayStatus.CLOSED]: '已关闭',
};

export interface ExamScopeView {
  scopeType: number;
  targetId: string;
  targetName: string | null;
  includeChildren: number;
}

export interface ExamView {
  id: string;
  name: string;
  description: string | null;
  paperId: string;
  paperName: string | null;
  questionCount: number;
  totalScore: string;
  needGrading: boolean;
  startAt: Date;
  endAt: Date;
  durationMinutes: number;
  attemptLimit: number;
  passScore: string;
  shuffleQuestion: number;
  shuffleOption: number;
  scoreVisibleStrategy: number;
  analysisOpenType: number;
  analysisOpenAt: Date | null;
  status: ExamStatus;
  displayStatus: ExamDisplayStatus;
  displayStatusText: string;
  publishedAt: Date | null;
  closedAt: Date | null;
  scopes: ExamScopeView[];
  attemptCount: number;
  submittedCount: number;
  createdAt: Date;
}

export interface ExamPage {
  items: ExamView[];
  total: number;
  page: number;
  pageSize: number;
}

/** 考试管理（EXAM-01 ~ EXAM-04）：创建、修改、发布快照、关闭与参考范围校验 */
@Injectable()
export class ExamService {
  constructor(
    @InjectRepository(Exam) private readonly exams: Repository<Exam>,
    @InjectRepository(ExamScope) private readonly scopes: Repository<ExamScope>,
    @InjectRepository(ExamAttempt) private readonly attempts: Repository<ExamAttempt>,
    @InjectRepository(Paper) private readonly papers: Repository<Paper>,
    @InjectRepository(PaperQuestion) private readonly paperQuestions: Repository<PaperQuestion>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    private readonly paperService: PaperService,
    private readonly audit: AuditService,
  ) {}

  async list(query: QueryExamDto): Promise<ExamPage> {
    const qb = this.exams.createQueryBuilder('exam');
    const keyword = query.keyword?.trim();
    if (keyword) {
      qb.andWhere('exam.name LIKE :keyword', { keyword: `%${keyword}%` });
    }
    if (query.status !== undefined) {
      qb.andWhere('exam.status = :status', { status: query.status });
    }
    qb.orderBy('exam.createdAt', 'DESC')
      .addOrderBy('exam.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const items = await Promise.all(rows.map((row) => this.toView(row)));
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async detail(id: string): Promise<ExamView> {
    const exam = await this.findOrFail(id);
    return this.toView(exam);
  }

  async create(dto: CreateExamDto, operatorId: string, requestId: string | null): Promise<ExamView> {
    const paper = await this.paperService.findOrFail(dto.paperId);
    if (paper.status === 3) {
      throw new BizException(ErrorCode.CONFLICT, '试卷已停用，不能用于考试', HttpStatus.CONFLICT);
    }
    if (paper.questionCount <= 0 || Number(paper.totalScore) <= 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, '试卷必须至少包含一道题目且总分大于 0');
    }
    const { startAt, endAt } = this.normalizeWindow(dto.startAt, dto.endAt);
    if (Number(dto.passScore) > Number(paper.totalScore)) {
      throw new BizException(ErrorCode.PARAM_INVALID, '及格分不能大于试卷总分');
    }
    const scopeRows = await this.validateScopes(dto.scopes);
    const needGrading = await this.paperHasEssay(paper.id);

    const saved = await this.exams.manager.transaction(async (manager) => {
      const exam = await manager.getRepository(Exam).save(
        manager.getRepository(Exam).create({
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          paperId: paper.id,
          paperSnapshotId: '0',
          startAt,
          endAt,
          durationMinutes: dto.durationMinutes,
          attemptLimit: dto.attemptLimit ?? 1,
          passScore: toScore(dto.passScore),
          shuffleQuestion: dto.shuffleQuestion ?? 0,
          shuffleOption: dto.shuffleOption ?? 0,
          scoreVisibleStrategy: dto.scoreVisibleStrategy ?? 1,
          analysisOpenType: dto.analysisOpenType ?? 1,
          analysisOpenAt: dto.analysisOpenAt ? new Date(dto.analysisOpenAt) : null,
          needGrading: needGrading ? 1 : 0,
          status: ExamStatus.DRAFT,
          publishedAt: null,
          closedAt: null,
          createdBy: operatorId,
        }),
      );
      await this.replaceScopes(manager, exam.id, scopeRows);
      return exam;
    });

    await this.audit.record({
      operatorId,
      module: 'EXAM',
      action: 'CREATE',
      targetType: 'EXAM',
      targetId: saved.id,
      after: { name: saved.name, paperId: saved.paperId, startAt: saved.startAt, endAt: saved.endAt },
      requestId,
    });
    return this.toView(saved);
  }

  /** 仅草稿可修改：发布后试卷以快照为准，避免影响已下发内容 */
  async update(id: string, dto: UpdateExamDto, operatorId: string, requestId: string | null): Promise<ExamView> {
    const exam = await this.findOrFail(id);
    if (exam.status !== ExamStatus.DRAFT) {
      throw new BizException(ErrorCode.CONFLICT, '已发布的考试不能修改，请关闭后重新创建', HttpStatus.CONFLICT);
    }
    const before = {
      name: exam.name,
      paperId: exam.paperId,
      startAt: exam.startAt,
      endAt: exam.endAt,
      passScore: exam.passScore,
    };

    if (dto.paperId !== undefined && dto.paperId !== exam.paperId) {
      const paper = await this.paperService.findOrFail(dto.paperId);
      if (paper.status === 3) {
        throw new BizException(ErrorCode.CONFLICT, '试卷已停用，不能用于考试', HttpStatus.CONFLICT);
      }
      exam.paperId = paper.id;
      exam.needGrading = (await this.paperHasEssay(paper.id)) ? 1 : 0;
      if (Number(exam.passScore) > Number(paper.totalScore)) {
        exam.passScore = toScore(Number(paper.totalScore) * 0.6);
      }
    }
    if (dto.startAt !== undefined || dto.endAt !== undefined) {
      const window = this.normalizeWindow(
        dto.startAt ?? exam.startAt.toISOString(),
        dto.endAt ?? exam.endAt.toISOString(),
      );
      exam.startAt = window.startAt;
      exam.endAt = window.endAt;
    }
    if (dto.name !== undefined) {
      exam.name = dto.name.trim();
    }
    if (dto.description !== undefined) {
      exam.description = dto.description.trim() || null;
    }
    if (dto.durationMinutes !== undefined) {
      exam.durationMinutes = dto.durationMinutes;
    }
    if (dto.attemptLimit !== undefined) {
      exam.attemptLimit = dto.attemptLimit;
    }
    if (dto.passScore !== undefined) {
      const paper = await this.paperService.findOrFail(exam.paperId);
      if (dto.passScore > Number(paper.totalScore)) {
        throw new BizException(ErrorCode.PARAM_INVALID, '及格分不能大于试卷总分');
      }
      exam.passScore = toScore(dto.passScore);
    }
    if (dto.shuffleQuestion !== undefined) {
      exam.shuffleQuestion = dto.shuffleQuestion;
    }
    if (dto.shuffleOption !== undefined) {
      exam.shuffleOption = dto.shuffleOption;
    }
    if (dto.scoreVisibleStrategy !== undefined) {
      exam.scoreVisibleStrategy = dto.scoreVisibleStrategy;
    }
    if (dto.analysisOpenType !== undefined) {
      exam.analysisOpenType = dto.analysisOpenType;
    }
    if (dto.analysisOpenAt !== undefined) {
      exam.analysisOpenAt = dto.analysisOpenAt ? new Date(dto.analysisOpenAt) : null;
    }
    if (exam.analysisOpenType === 3 && !exam.analysisOpenAt) {
      throw new BizException(ErrorCode.PARAM_INVALID, '解析开放方式为指定时间时必须填写开放时间');
    }

    const scopeRows = dto.scopes ? await this.validateScopes(dto.scopes) : null;

    const saved = await this.exams.manager.transaction(async (manager) => {
      const result = await manager.getRepository(Exam).save(exam);
      if (scopeRows) {
        await this.replaceScopes(manager, exam.id, scopeRows);
      }
      return result;
    });

    await this.audit.record({
      operatorId,
      module: 'EXAM',
      action: 'UPDATE',
      targetType: 'EXAM',
      targetId: saved.id,
      before,
      after: { name: saved.name, paperId: saved.paperId, startAt: saved.startAt, endAt: saved.endAt },
      requestId,
    });
    return this.toView(saved);
  }

  /** 发布：生成并锁定试卷快照（PAPER-04），此后原题修改不影响本场考试 */
  async publish(id: string, operatorId: string, requestId: string | null): Promise<ExamView> {
    const exam = await this.findOrFail(id);
    if (exam.status !== ExamStatus.DRAFT) {
      throw new BizException(ErrorCode.CONFLICT, '仅草稿状态的考试可以发布', HttpStatus.CONFLICT);
    }
    const scopeCount = await this.scopes.count({ where: { examId: exam.id } });
    if (scopeCount === 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, '发布前必须配置参考范围');
    }
    const paper = await this.paperService.findOrFail(exam.paperId);
    if (paper.questionCount <= 0 || Number(paper.totalScore) <= 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, '试卷必须至少包含一道题目且总分大于 0');
    }

    const snapshot = await this.paperService.createSnapshot(paper, operatorId);
    exam.paperSnapshotId = snapshot.id;
    exam.needGrading = (await this.paperHasEssay(paper.id)) ? 1 : 0;
    exam.status = ExamStatus.PUBLISHED;
    exam.publishedAt = new Date();
    const saved = await this.exams.save(exam);

    await this.audit.record({
      operatorId,
      module: 'EXAM',
      action: 'PUBLISH',
      targetType: 'EXAM',
      targetId: saved.id,
      after: { paperSnapshotId: snapshot.id, version: snapshot.version, checksum: snapshot.checksum },
      requestId,
    });
    return this.toView(saved);
  }

  /** 关闭考试：状态置为已关闭，进行中的作答由调用方按已保存答案自动交卷 */
  async close(id: string, operatorId: string, requestId: string | null): Promise<ExamView> {
    const exam = await this.findOrFail(id);
    if (exam.status === ExamStatus.CLOSED) {
      return this.toView(exam);
    }
    const before = { status: exam.status };
    exam.status = ExamStatus.CLOSED;
    exam.closedAt = new Date();
    const saved = await this.exams.save(exam);
    await this.audit.record({
      operatorId,
      module: 'EXAM',
      action: 'UPDATE',
      targetType: 'EXAM',
      targetId: saved.id,
      before,
      after: { status: ExamStatus.CLOSED, closedAt: saved.closedAt },
      requestId,
    });
    return this.toView(saved);
  }

  async remove(id: string, operatorId: string, requestId: string | null): Promise<void> {
    const exam = await this.findOrFail(id);
    if (exam.status !== ExamStatus.DRAFT) {
      throw new BizException(ErrorCode.CONFLICT, '已发布的考试不能删除，请关闭考试', HttpStatus.CONFLICT);
    }
    const attempted = await this.attempts.count({ where: { examId: exam.id } });
    if (attempted > 0) {
      throw new BizException(ErrorCode.CONFLICT, '考试已有作答记录，不能删除', HttpStatus.CONFLICT);
    }
    await this.exams.manager.transaction(async (manager) => {
      await manager.getRepository(ExamScope).delete({ examId: exam.id });
      await manager.getRepository(Exam).delete(exam.id);
    });
    await this.audit.record({
      operatorId,
      module: 'EXAM',
      action: 'DELETE',
      targetType: 'EXAM',
      targetId: exam.id,
      before: { name: exam.name },
      requestId,
    });
  }

  async findOrFail(id: string): Promise<Exam> {
    const exam = await this.exams.findOne({ where: { id } });
    if (!exam) {
      throw new BizException(ErrorCode.NOT_FOUND, '考试不存在', HttpStatus.NOT_FOUND);
    }
    return exam;
  }

  /** 参考范围命中的员工ID清单，统计与人员范围校验复用 */
  async resolveScopeEmployeeIds(examId: string): Promise<string[]> {
    const scopes = await this.scopes.find({ where: { examId } });
    if (scopes.some((scope) => scope.scopeType === 1)) {
      const rows = await this.employees.find({ select: ['id'], where: { status: 1 } });
      return rows.map((row) => row.id);
    }

    const result = new Set<string>();
    const departmentIds: string[] = [];
    for (const scope of scopes) {
      if (scope.scopeType === 3) {
        result.add(scope.targetId);
      } else if (scope.scopeType === 2) {
        departmentIds.push(scope.targetId);
      }
    }
    if (departmentIds.length > 0) {
      const expanded = new Set<string>();
      const allDepartments = await this.departments.find({ select: ['id', 'parentId'] });
      const childrenMap = new Map<string, string[]>();
      for (const row of allDepartments) {
        const list = childrenMap.get(row.parentId) ?? [];
        list.push(row.id);
        childrenMap.set(row.parentId, list);
      }
      for (const scope of scopes.filter((item) => item.scopeType === 2)) {
        expanded.add(scope.targetId);
        if (scope.includeChildren === 1) {
          const queue = [...(childrenMap.get(scope.targetId) ?? [])];
          while (queue.length > 0) {
            const current = queue.shift() as string;
            expanded.add(current);
            queue.push(...(childrenMap.get(current) ?? []));
          }
        }
      }
      const employees = await this.employees.find({
        select: ['id'],
        where: { departmentId: In([...expanded]), status: 1 },
      });
      for (const employee of employees) {
        result.add(employee.id);
      }
    }
    return [...result];
  }

  async isEmployeeInScope(examId: string, employeeId: string): Promise<boolean> {
    const ids = await this.resolveScopeEmployeeIds(examId);
    return ids.includes(employeeId);
  }

  async assertEmployeeInScope(examId: string, employeeId: string): Promise<void> {
    const allowed = await this.isEmployeeInScope(examId, employeeId);
    if (!allowed) {
      throw new BizException(ErrorCode.FORBIDDEN, '你不在该考试的参考范围内', HttpStatus.FORBIDDEN);
    }
  }

  /** 服务端时间换算的展示状态 */
  computeDisplayStatus(exam: Exam, now = new Date()): ExamDisplayStatus {
    if (exam.status === ExamStatus.DRAFT) {
      return ExamDisplayStatus.DRAFT;
    }
    if (exam.status === ExamStatus.CLOSED) {
      return ExamDisplayStatus.CLOSED;
    }
    if (now.getTime() > exam.endAt.getTime()) {
      return ExamDisplayStatus.FINISHED;
    }
    if (now.getTime() >= exam.startAt.getTime()) {
      return ExamDisplayStatus.ONGOING;
    }
    return ExamDisplayStatus.PUBLISHED;
  }

  private normalizeWindow(startText: string, endText: string): { startAt: Date; endAt: Date } {
    const startAt = new Date(startText);
    const endAt = new Date(endText);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      throw new BizException(ErrorCode.PARAM_INVALID, '考试时间格式不正确');
    }
    if (endAt.getTime() <= startAt.getTime()) {
      throw new BizException(ErrorCode.PARAM_INVALID, '结束时间必须晚于开始时间');
    }
    return { startAt, endAt };
  }

  private async validateScopes(scopes: ExamScopeDto[]): Promise<Array<{ scopeType: number; targetId: string; includeChildren: number }>> {
    if (scopes.some((scope) => scope.scopeType === 1)) {
      return [{ scopeType: 1, targetId: '0', includeChildren: 1 }];
    }

    const result: Array<{ scopeType: number; targetId: string; includeChildren: number }> = [];
    const seen = new Set<string>();
    for (const scope of scopes) {
      if (!scope.targetId) {
        throw new BizException(ErrorCode.PARAM_INVALID, '指定部门或指定员工范围必须选择对象');
      }
      if (scope.scopeType === 2) {
        const department = await this.departments.findOne({ where: { id: scope.targetId } });
        if (!department) {
          throw new BizException(ErrorCode.PARAM_INVALID, '参考范围的部门不存在');
        }
      } else if (scope.scopeType === 3) {
        const employee = await this.employees.findOne({ where: { id: scope.targetId } });
        if (!employee) {
          throw new BizException(ErrorCode.PARAM_INVALID, '参考范围的员工不存在');
        }
      } else {
        throw new BizException(ErrorCode.PARAM_INVALID, '范围类型不合法');
      }
      const key = `${scope.scopeType}-${scope.targetId}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      result.push({
        scopeType: scope.scopeType,
        targetId: scope.targetId,
        includeChildren: scope.includeChildren ?? 1,
      });
    }
    if (result.length === 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, '至少配置一条参考范围');
    }
    return result;
  }

  private async replaceScopes(
    manager: EntityManager,
    examId: string,
    rows: Array<{ scopeType: number; targetId: string; includeChildren: number }>,
  ): Promise<void> {
    const repository = manager.getRepository(ExamScope);
    await repository.delete({ examId });
    if (rows.length > 0) {
      await repository.insert(rows.map((row) => ({ ...row, examId })));
    }
  }

  private async paperHasEssay(paperId: string): Promise<boolean> {
    const count = await this.paperQuestions
      .createQueryBuilder('pq')
      .innerJoin(Question, 'question', 'question.id = pq.questionId')
      .where('pq.paperId = :paperId', { paperId })
      .andWhere('question.type = :type', { type: QuestionType.ESSAY })
      .getCount();
    return count > 0;
  }

  private async toView(exam: Exam): Promise<ExamView> {
    const [paper, scopeRows, attemptCount, submittedCount] = await Promise.all([
      this.papers.findOne({ where: { id: exam.paperId } }),
      this.scopes.find({ where: { examId: exam.id } }),
      this.attempts.count({ where: { examId: exam.id } }),
      this.attempts
        .createQueryBuilder('attempt')
        .where('attempt.examId = :examId', { examId: exam.id })
        .andWhere('attempt.status != :inProgress', { inProgress: 1 })
        .getCount(),
    ]);

    const displayStatus = this.computeDisplayStatus(exam);
    return {
      id: exam.id,
      name: exam.name,
      description: exam.description,
      paperId: exam.paperId,
      paperName: paper?.name ?? null,
      questionCount: paper?.questionCount ?? 0,
      totalScore: paper?.totalScore ?? '0.00',
      needGrading: exam.needGrading === 1,
      startAt: exam.startAt,
      endAt: exam.endAt,
      durationMinutes: exam.durationMinutes,
      attemptLimit: exam.attemptLimit,
      passScore: exam.passScore,
      shuffleQuestion: exam.shuffleQuestion,
      shuffleOption: exam.shuffleOption,
      scoreVisibleStrategy: exam.scoreVisibleStrategy,
      analysisOpenType: exam.analysisOpenType,
      analysisOpenAt: exam.analysisOpenAt,
      status: exam.status,
      displayStatus,
      displayStatusText: EXAM_DISPLAY_STATUS_TEXT[displayStatus],
      publishedAt: exam.publishedAt,
      closedAt: exam.closedAt,
      scopes: await this.toScopeViews(scopeRows),
      attemptCount,
      submittedCount,
      createdAt: exam.createdAt,
    };
  }

  private async toScopeViews(rows: ExamScope[]): Promise<ExamScopeView[]> {
    if (rows.length === 0) {
      return [];
    }
    const departmentIds = rows.filter((row) => row.scopeType === 2).map((row) => row.targetId);
    const employeeIds = rows.filter((row) => row.scopeType === 3).map((row) => row.targetId);
    const [departments, employees] = await Promise.all([
      departmentIds.length > 0
        ? this.departments.find({ where: { id: In(departmentIds) }, select: ['id', 'name'] })
        : Promise.resolve([]),
      employeeIds.length > 0
        ? this.employees.find({ where: { id: In(employeeIds) }, select: ['id', 'name'] })
        : Promise.resolve([]),
    ]);
    const departmentMap = new Map(departments.map((row) => [row.id, row.name]));
    const employeeMap = new Map(employees.map((row) => [row.id, row.name]));

    return rows.map((row) => ({
      scopeType: row.scopeType,
      targetId: row.targetId,
      targetName:
        row.scopeType === 1 ? '全体员工' : row.scopeType === 2 ? departmentMap.get(row.targetId) ?? null : employeeMap.get(row.targetId) ?? null,
      includeChildren: row.includeChildren,
    }));
  }
}
