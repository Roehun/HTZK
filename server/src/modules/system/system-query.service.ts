import { statSync } from 'node:fs';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { resolveStorageKey } from '../../config/storage.config';
import { AttemptStatus, ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { ExamStatus, Exam } from '../exam/entities/exam.entity';
import { GradingTask, GradingTaskStatus } from '../exam/entities/grading-task.entity';
import { Paper } from '../exam/entities/paper.entity';
import { Department } from '../org/entities/department.entity';
import { Employee } from '../org/entities/employee.entity';
import { DocumentStatus, Document } from '../document/entities/document.entity';
import { DocumentReadLog } from '../document/entities/document-read-log.entity';
import { Question } from '../question/entities/question.entity';
import { AdminLoginLog } from './entities/admin-login-log.entity';
import { AuditLog } from './entities/audit-log.entity';
import { ExportTask } from './entities/export-task.entity';
import { ImportTask } from './entities/import-task.entity';
import { QueryExportTaskDto, QueryImportTaskDto, QueryLogDto } from './dto/query.dto';

/** 系统查询（PRD 6.2 / 12）：操作日志、登录日志、导入导出任务与工作台数据 */
@Injectable()
export class SystemQueryService {
  constructor(
    @InjectRepository(AuditLog) private readonly auditLogs: Repository<AuditLog>,
    @InjectRepository(AdminLoginLog) private readonly loginLogs: Repository<AdminLoginLog>,
    @InjectRepository(ImportTask) private readonly importTasks: Repository<ImportTask>,
    @InjectRepository(ExportTask) private readonly exportTasks: Repository<ExportTask>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(Question) private readonly questions: Repository<Question>,
    @InjectRepository(Paper) private readonly papers: Repository<Paper>,
    @InjectRepository(Exam) private readonly exams: Repository<Exam>,
    @InjectRepository(GradingTask) private readonly gradingTasks: Repository<GradingTask>,
    @InjectRepository(ExamAttempt) private readonly attempts: Repository<ExamAttempt>,
    @InjectRepository(Document) private readonly documents: Repository<Document>,
    @InjectRepository(DocumentReadLog) private readonly readLogs: Repository<DocumentReadLog>,
  ) {}

  async auditLogList(query: QueryLogDto) {
    const qb = this.auditLogs.createQueryBuilder('log');
    if (query.module) {
      qb.andWhere('log.module = :module', { module: query.module });
    }
    if (query.action) {
      qb.andWhere('log.action = :action', { action: query.action });
    }
    if (query.result !== undefined) {
      qb.andWhere('log.result = :result', { result: query.result });
    }
    if (query.keyword) {
      qb.andWhere('(log.targetType LIKE :keyword OR log.requestId LIKE :keyword)', { keyword: `%${query.keyword}%` });
    }
    this.applyTimeRange(qb, 'log.createdAt', query.startAt, query.endAt);
    qb.orderBy('log.createdAt', 'DESC').addOrderBy('log.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    return {
      items: rows.map((row) => ({
        id: row.id,
        operatorType: row.operatorType,
        operatorId: row.operatorId,
        module: row.module,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        beforeData: row.beforeData,
        afterData: row.afterData,
        result: row.result,
        requestId: row.requestId,
        ip: row.ip,
        createdAt: row.createdAt,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async loginLogList(query: QueryLogDto) {
    const qb = this.loginLogs.createQueryBuilder('log');
    if (query.keyword) {
      qb.andWhere('log.account LIKE :keyword', { keyword: `%${query.keyword}%` });
    }
    if (query.result !== undefined) {
      qb.andWhere('log.result = :result', { result: query.result });
    }
    this.applyTimeRange(qb, 'log.createdAt', query.startAt, query.endAt);
    qb.orderBy('log.createdAt', 'DESC').addOrderBy('log.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    return {
      items: rows.map((row) => ({
        id: row.id,
        adminUserId: row.adminUserId,
        account: row.account,
        result: row.result,
        failReason: row.failReason,
        ip: row.ip,
        userAgent: row.userAgent,
        createdAt: row.createdAt,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async importTaskList(query: QueryImportTaskDto) {
    const qb = this.importTasks.createQueryBuilder('task');
    if (query.taskType !== undefined) {
      qb.andWhere('task.taskType = :taskType', { taskType: query.taskType });
    }
    if (query.status !== undefined) {
      qb.andWhere('task.status = :status', { status: query.status });
    }
    qb.orderBy('task.createdAt', 'DESC').addOrderBy('task.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    return {
      items: rows.map((row) => ({
        id: row.id,
        taskType: row.taskType,
        taskTypeText: row.taskType === 1 ? '员工导入' : '题目导入',
        fileName: row.fileName,
        status: row.status,
        totalRows: row.totalRows,
        successRows: row.successRows,
        failedRows: row.failedRows,
        errorTotal: (row.errorSummary as { errorTotal?: number } | null)?.errorTotal ?? row.failedRows,
        createdAt: row.createdAt,
        finishedAt: row.finishedAt,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async importTaskDetail(id: string) {
    const task = await this.importTasks.findOne({ where: { id } });
    if (!task) {
      throw new BizException(ErrorCode.NOT_FOUND, '导入任务不存在', HttpStatus.NOT_FOUND);
    }
    return {
      id: task.id,
      taskType: task.taskType,
      fileName: task.fileName,
      status: task.status,
      totalRows: task.totalRows,
      successRows: task.successRows,
      failedRows: task.failedRows,
      errorSummary: task.errorSummary,
      startedAt: task.startedAt,
      finishedAt: task.finishedAt,
      createdAt: task.createdAt,
    };
  }

  async exportTaskList(query: QueryExportTaskDto) {
    const qb = this.exportTasks.createQueryBuilder('task');
    if (query.exportType !== undefined) {
      qb.andWhere('task.exportType = :exportType', { exportType: query.exportType });
    }
    qb.orderBy('task.createdAt', 'DESC').addOrderBy('task.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    return {
      items: rows.map((row) => ({
        id: row.id,
        exportType: row.exportType,
        status: row.status,
        rowCount: row.rowCount,
        params: row.params,
        downloadable: row.status === 3 && Boolean(row.fileKey),
        createdAt: row.createdAt,
        finishedAt: row.finishedAt,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** 导出文件下载：校验文件存在后返回绝对路径，由控制器流式返回 */
  async resolveExportFile(id: string): Promise<{ path: string; fileName: string }> {
    const task = await this.exportTasks.findOne({ where: { id } });
    if (!task || task.status !== 3 || !task.fileKey) {
      throw new BizException(ErrorCode.NOT_FOUND, '导出文件不存在或尚未生成完成', HttpStatus.NOT_FOUND);
    }
    const path = resolveStorageKey(task.fileKey);
    try {
      statSync(path);
    } catch {
      throw new BizException(ErrorCode.NOT_FOUND, '导出文件已过期或被清理，请重新导出', HttpStatus.NOT_FOUND);
    }
    return { path, fileName: task.fileKey.split('/').pop() ?? 'export.xlsx' };
  }

  /** 工作台：核心数据与待处理事项（管理后台首页） */
  async dashboard() {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayMs = 24 * 60 * 60 * 1000;
    const shanghaiOffsetMs = 8 * 60 * 60 * 1000;
    const shiftedNow = new Date(now.getTime() + shanghaiOffsetMs);
    const todayStartUtc = Date.UTC(shiftedNow.getUTCFullYear(), shiftedNow.getUTCMonth(), shiftedNow.getUTCDate());
    const trendStart = new Date(todayStartUtc - 6 * dayMs - shanghaiOffsetMs);
    const trendDays: string[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      trendDays.push(new Date(todayStartUtc - i * dayMs).toISOString().slice(0, 10));
    }

    const [
      activeEmployees,
      departmentCount,
      enabledQuestions,
      paperCount,
      ongoingExams,
      publishedDocuments,
      pendingGrading,
      todaySubmissions,
      todayReads,
      unreviewedAttempts,
      submissionTrendRows,
      readTrendRows,
      questionTypeRows,
      departmentRows,
      attemptStatusRows,
    ] = await Promise.all([
      this.employees.count({ where: { status: 1 } }),
      this.departments.count(),
      this.questions.count({ where: { status: 1 } }),
      this.papers.count(),
      this.exams.count({
        where: { status: ExamStatus.PUBLISHED, startAt: LessThanOrEqual(now), endAt: MoreThanOrEqual(now) },
      }),
      this.documents.count({ where: { status: DocumentStatus.PUBLISHED } }),
      this.gradingTasks.count({ where: { status: In([GradingTaskStatus.UNASSIGNED, GradingTaskStatus.PENDING]) } }),
      this.attempts.count({ where: { submittedAt: Between(startOfDay, now) } }),
      this.readLogs.count({ where: { openedAt: Between(startOfDay, now) } }),
      this.attempts.count({
        where: { status: In([AttemptStatus.PENDING_GRADING, AttemptStatus.GRADING]) },
      }),
      this.attempts
        .createQueryBuilder('a')
        .select("DATE_FORMAT(DATE_ADD(a.submittedAt, INTERVAL 8 HOUR), '%Y-%m-%d')", 'day')
        .addSelect('COUNT(*)', 'total')
        .where('a.submittedAt >= :trendStart', { trendStart })
        .andWhere('a.submittedAt <= :now', { now })
        .andWhere('a.status <> :voidStatus', { voidStatus: AttemptStatus.VOID })
        .groupBy('day')
        .getRawMany<{ day: string; total: string }>(),
      this.readLogs
        .createQueryBuilder('r')
        .select("DATE_FORMAT(DATE_ADD(r.openedAt, INTERVAL 8 HOUR), '%Y-%m-%d')", 'day')
        .addSelect('COUNT(*)', 'total')
        .where('r.openedAt >= :trendStart', { trendStart })
        .andWhere('r.openedAt <= :now', { now })
        .groupBy('day')
        .getRawMany<{ day: string; total: string }>(),
      this.questions
        .createQueryBuilder('q')
        .select('q.type', 'type')
        .addSelect('COUNT(*)', 'total')
        .where('q.status = 1')
        .groupBy('q.type')
        .getRawMany<{ type: number; total: string }>(),
      this.employees
        .createQueryBuilder('e')
        .innerJoin(Department, 'd', 'd.id = e.department_id')
        .select('d.name', 'name')
        .addSelect('COUNT(*)', 'total')
        .where('e.status = 1')
        .groupBy('d.id')
        .addGroupBy('d.name')
        .orderBy('total', 'DESC')
        .limit(8)
        .getRawMany<{ name: string; total: string }>(),
      this.attempts
        .createQueryBuilder('a')
        .select('a.status', 'status')
        .addSelect('COUNT(*)', 'total')
        .where('a.status <> :voidStatus', { voidStatus: AttemptStatus.VOID })
        .groupBy('a.status')
        .getRawMany<{ status: number; total: string }>(),
    ]);

    const submissionMap = new Map(submissionTrendRows.map((row) => [row.day, Number(row.total)]));
    const readMap = new Map(readTrendRows.map((row) => [row.day, Number(row.total)]));

    return {
      employeeCount: activeEmployees,
      departmentCount,
      questionCount: enabledQuestions,
      paperCount,
      ongoingExamCount: ongoingExams,
      publishedDocumentCount: publishedDocuments,
      pendingGradingTaskCount: pendingGrading,
      pendingGradingAttemptCount: unreviewedAttempts,
      todaySubmissionCount: todaySubmissions,
      todayDocumentReadCount: todayReads,
      serverTime: now,
      charts: {
        trend: {
          labels: trendDays.map((day) => day.slice(5)),
          submissions: trendDays.map((day) => submissionMap.get(day) ?? 0),
          documentReads: trendDays.map((day) => readMap.get(day) ?? 0),
        },
        questionTypes: questionTypeRows.map((row) => ({
          type: Number(row.type),
          count: Number(row.total),
        })),
        departments: departmentRows.map((row) => ({
          name: row.name,
          count: Number(row.total),
        })),
        attemptStatuses: attemptStatusRows.map((row) => ({
          status: Number(row.status),
          count: Number(row.total),
        })),
      },
    };
  }

  private applyTimeRange(
    qb: { andWhere: (sql: string, params?: Record<string, unknown>) => unknown },
    column: string,
    startAt?: string,
    endAt?: string,
  ): void {
    if (startAt) {
      qb.andWhere(`${column} >= :startAt`, { startAt: new Date(startAt) });
    }
    if (endAt) {
      qb.andWhere(`${column} <= :endAt`, { endAt: new Date(endAt) });
    }
  }
}
