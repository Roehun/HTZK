import { createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as XLSX from 'xlsx';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { round2 } from '../../common/utils/score.util';
import { exportUploadDir } from '../../config/storage.config';
import { AuditService } from '../system/audit.service';
import { AuditOperatorType } from '../system/entities/audit-log.entity';
import { ExportTask, ExportTaskStatus, ExportTaskType } from '../system/entities/export-task.entity';
import { Department } from '../org/entities/department.entity';
import { Employee } from '../org/entities/employee.entity';
import { QuestionType } from '../question/entities/question.entity';
import { AttemptService, SnapshotContent } from './attempt.service';
import { AttemptStatus, ExamAttempt } from './entities/exam-attempt.entity';
import { ExamAnswer } from './entities/exam-answer.entity';
import { GradeRevision } from './entities/grade-revision.entity';
import { GradingRecord } from './entities/grading-record.entity';
import { GradingTask } from './entities/grading-task.entity';
import { PaperSnapshot } from './entities/paper-snapshot.entity';
import { ExamService } from './exam.service';

export interface ExamStatistics {
  examId: string;
  examName: string;
  totalScore: string;
  passScore: string;
  expectedCount: number;
  attemptedCount: number;
  notAttemptedCount: number;
  submittedCount: number;
  gradingPendingCount: number;
  passedCount: number;
  passRate: number;
  averageScore: number | null;
  maxScore: number | null;
  minScore: number | null;
  distribution: Array<{ label: string; count: number }>;
}

export interface QuestionStatistics {
  questionId: string;
  type: QuestionType;
  stem: string;
  maxScore: string;
  answeredCount: number;
  correctCount: number;
  correctRate: number;
  averageScore: number;
  optionDistribution: Array<{ optionKey: string; content: string; count: number; rate: number }>;
}

/** 考试统计与成绩导出（EXAM-10 ~ EXAM-12 / GRADE-08） */
@Injectable()
export class ExamStatisticsService {
  constructor(
    @InjectRepository(ExamAttempt) private readonly attempts: Repository<ExamAttempt>,
    @InjectRepository(ExamAnswer) private readonly answers: Repository<ExamAnswer>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(GradingTask) private readonly gradingTasks: Repository<GradingTask>,
    @InjectRepository(GradingRecord) private readonly gradingRecords: Repository<GradingRecord>,
    @InjectRepository(GradeRevision) private readonly revisions: Repository<GradeRevision>,
    @InjectRepository(ExportTask) private readonly exportTasks: Repository<ExportTask>,
    @InjectRepository(PaperSnapshot) private readonly snapshots: Repository<PaperSnapshot>,
    private readonly examService: ExamService,
    private readonly attemptService: AttemptService,
    private readonly audit: AuditService,
  ) {}

  async examStatistics(examId: string): Promise<ExamStatistics> {
    const exam = await this.examService.findOrFail(examId);
    await this.attemptService.autoSubmitExpired();
    const expectedIds = await this.examService.resolveScopeEmployeeIds(exam.id);
    const attempts = await this.attempts.find({
      where: { examId: exam.id },
      order: { attemptNo: 'ASC' },
    });
    const active = attempts.filter((attempt) => attempt.status !== AttemptStatus.VOID);

    // 同一员工多次作答默认取最高分（PRD 补考与成绩默认口径）
    const bestByEmployee = new Map<string, ExamAttempt>();
    for (const attempt of active) {
      if (attempt.totalScore === null) {
        continue;
      }
      const current = bestByEmployee.get(attempt.employeeId);
      if (!current || Number(attempt.totalScore) > Number(current.totalScore ?? 0)) {
        bestByEmployee.set(attempt.employeeId, attempt);
      }
    }

    const scored = [...bestByEmployee.values()];
    const totalScores = scored.map((attempt) => Number(attempt.totalScore));
    const published = scored.filter((attempt) => attempt.status === AttemptStatus.PUBLISHED);
    const publishedScores = published.map((attempt) => Number(attempt.totalScore));
    const passed = published.filter((attempt) => attempt.isPass === 1).length;
    const content = await this.loadSnapshotContent(exam.paperSnapshotId);

    const distribution = [
      { label: '90-100', min: 90, max: 100 },
      { label: '80-89', min: 80, max: 89.99 },
      { label: '70-79', min: 70, max: 79.99 },
      { label: '60-69', min: 60, max: 69.99 },
      { label: '60 分以下', min: 0, max: 59.99 },
    ].map((bucket) => ({
      label: bucket.label,
      count: publishedScores.filter((score) => score >= bucket.min && score <= bucket.max).length,
    }));

    return {
      examId: exam.id,
      examName: exam.name,
      totalScore: content?.totalScore ?? '0.00',
      passScore: exam.passScore,
      expectedCount: expectedIds.length,
      attemptedCount: new Set(active.map((attempt) => attempt.employeeId)).size,
      notAttemptedCount: Math.max(expectedIds.length - new Set(active.map((attempt) => attempt.employeeId)).size, 0),
      submittedCount: active.filter((attempt) => attempt.status !== AttemptStatus.IN_PROGRESS).length,
      gradingPendingCount: active.filter(
        (attempt) => attempt.status === AttemptStatus.PENDING_GRADING || attempt.status === AttemptStatus.GRADING,
      ).length,
      passedCount: passed,
      passRate: published.length === 0 ? 0 : round2((passed / published.length) * 100),
      averageScore: publishedScores.length === 0
        ? null
        : round2(publishedScores.reduce((total, score) => total + score, 0) / publishedScores.length),
      maxScore: totalScores.length === 0 ? null : Math.max(...totalScores),
      minScore: totalScores.length === 0 ? null : Math.min(...totalScores),
      distribution,
    };
  }

  async questionStatistics(examId: string): Promise<QuestionStatistics[]> {
    const exam = await this.examService.findOrFail(examId);
    const content = await this.loadSnapshotContent(exam.paperSnapshotId);
    if (!content) {
      throw new BizException(ErrorCode.CONFLICT, '试卷快照缺失，无法统计', HttpStatus.CONFLICT);
    }
    const attempts = await this.attempts.find({ where: { examId: exam.id }, select: ['id'] });
    const answers = attempts.length > 0
      ? await this.answers.find({ where: { attemptId: In(attempts.map((attempt) => attempt.id)) } })
      : [];

    return content.questions.map((question) => {
      const rows = answers.filter((answer) => answer.questionId === question.questionId);
      const answered = rows.filter((item) => item.answer !== null && item.answer !== undefined);
      const correct = rows.filter((item) => item.isCorrect === 1);
      const averageScore = rows.length === 0
        ? 0
        : round2(rows.reduce((total, item) => total + Number(item.score), 0) / rows.length);
      const optionDistribution = question.options.map((option) => {
        const count = answered.filter((item) => {
          const value = item.answer;
          if (Array.isArray(value)) {
            return value.map((entry) => String(entry).toUpperCase()).includes(option.optionKey);
          }
          return String(value ?? '').toUpperCase() === option.optionKey;
        }).length;
        return {
          optionKey: option.optionKey,
          content: option.content,
          count,
          rate: answered.length === 0 ? 0 : round2((count / answered.length) * 100),
        };
      });

      return {
        questionId: question.questionId,
        type: question.type,
        stem: question.stem,
        maxScore: question.score,
        answeredCount: answered.length,
        correctCount: correct.length,
        correctRate: answered.length === 0 ? 0 : round2((correct.length / answered.length) * 100),
        averageScore,
        optionDistribution,
      };
    });
  }

  /** 成绩导出：字段与页面统计口径一致，导出行为写入审计与导出任务 */
  async exportScores(examId: string, operatorId: string, requestId: string | null) {
    const exam = await this.examService.findOrFail(examId);
    const attempts = await this.attempts.find({
      where: { examId: exam.id },
      order: { employeeId: 'ASC', attemptNo: 'ASC' },
    });
    const employeeIds = [...new Set(attempts.map((attempt) => attempt.employeeId))];
    const employees = employeeIds.length > 0
      ? await this.employees.find({ where: { id: In(employeeIds) } })
      : [];
    const departments = await this.departments.find({ select: ['id', 'name'] });
    const employeeMap = new Map(employees.map((employee) => [employee.id, employee]));
    const departmentMap = new Map(departments.map((department) => [department.id, department.name]));

    const rows: Array<Array<string | number>> = [
      ['工号', '姓名', '部门', '作答次数', '分数', '是否及格', '主观题阅卷状态', '开始时间', '提交时间', '用时（秒）', '是否自动交卷'],
    ];
    for (const attempt of attempts) {
      const employee = employeeMap.get(attempt.employeeId);
      rows.push([
        employee?.employeeNo ?? '',
        employee?.name ?? '',
        employee ? departmentMap.get(employee.departmentId) ?? '' : '',
        attempt.attemptNo,
        attempt.totalScore === null ? '' : Number(attempt.totalScore),
        attempt.isPass === null ? '' : attempt.isPass === 1 ? '及格' : '不及格',
        this.gradingStatusText(attempt.status),
        formatDate(attempt.startedAt),
        attempt.submittedAt ? formatDate(attempt.submittedAt) : '',
        attempt.durationSeconds ?? '',
        attempt.autoSubmitted === 1 ? '是' : '否',
      ]);
    }

    const buffer = this.toWorkbookBuffer(rows, '考试成绩');
    const fileKey = `exports/${exam.id}-${randomUUID()}.xlsx`;
    await this.writeFile(join(exportUploadDir(), fileKey.replace('exports/', '')), buffer);

    await this.exportTasks.insert({
      exportType: ExportTaskType.EXAM_SCORE,
      params: { examId: exam.id },
      status: ExportTaskStatus.COMPLETED,
      fileKey,
      rowCount: attempts.length,
      failReason: null,
      requestedBy: operatorId,
      startedAt: new Date(),
      finishedAt: new Date(),
      expiredAt: null,
    });

    await this.audit.record({
      operatorId,
      operatorType: AuditOperatorType.ADMIN,
      module: 'EXAM',
      action: 'EXPORT',
      targetType: 'EXAM',
      targetId: exam.id,
      after: { rows: attempts.length, fileKey },
      requestId,
    });

    return { fileKey, rowCount: attempts.length, buffer };
  }

  /** 导出任务下载可复用：按 fileKey 读回内容 */
  async writeFile(path: string, buffer: Buffer): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const stream = createWriteStream(path);
      stream.on('finish', () => resolve());
      stream.on('error', reject);
      stream.end(buffer);
    });
  }

  private toWorkbookBuffer(rows: Array<Array<string | number>>, sheetName: string): Buffer {
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    worksheet['!cols'] = rows[0].map(() => ({ wch: 18 }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  private gradingStatusText(status: AttemptStatus): string {
    switch (status) {
      case AttemptStatus.PENDING_GRADING:
        return '待阅卷';
      case AttemptStatus.GRADING:
        return '阅卷中';
      case AttemptStatus.GRADED:
        return '已出分未发布';
      case AttemptStatus.PUBLISHED:
        return '已发布';
      case AttemptStatus.IN_PROGRESS:
        return '未交卷';
      default:
        return '已作废';
    }
  }

  private async loadSnapshotContent(snapshotId: string): Promise<SnapshotContent | null> {    if (!snapshotId || snapshotId === '0') {
      return null;
    }
    const row = await this.snapshots.findOne({ where: { id: snapshotId } });
    if (!row) {
      return null;
    }
    return row.content as unknown as SnapshotContent;
  }
}

/** 导出时间统一按 Asia/Shanghai 展示，避免与数据库 UTC 混淆 */
function formatDate(value: Date | null): string {
  if (!value) {
    return '';
  }
  return new Date(value.getTime() + 8 * 60 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);
}
