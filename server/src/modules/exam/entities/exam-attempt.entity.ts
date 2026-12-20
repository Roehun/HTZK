import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** 作答状态：1进行中 2待阅卷 3阅卷中 4已出分 5已发布 6已作废 */
export enum AttemptStatus {
  IN_PROGRESS = 1,
  PENDING_GRADING = 2,
  GRADING = 3,
  GRADED = 4,
  PUBLISHED = 5,
  VOID = 6,
}

/** 考试作答记录：交卷幂等由 uk_exam_employee_attempt 唯一索引保证 */
@Entity('exam_attempt', { comment: '考试作答记录' })
@Index('uk_exam_employee_attempt', ['examId', 'employeeId', 'attemptNo'], { unique: true })
@Index('idx_employee', ['employeeId', 'examId'])
@Index('idx_status', ['status'])
@Index('idx_published', ['examId', 'status'])
export class ExamAttempt {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'exam_id', type: 'bigint', unsigned: true, comment: '考试ID' })
  examId: string;

  @Column({ name: 'employee_id', type: 'bigint', unsigned: true, comment: '员工ID' })
  employeeId: string;

  @Column({ name: 'attempt_no', type: 'smallint', unsigned: true, default: 1, comment: '第几次作答，从1开始' })
  attemptNo: number;

  @Column({ name: 'content_snapshot', type: 'json', comment: '本次下发试卷快照：按抽取/乱序后的题目与选项顺序' })
  contentSnapshot: Record<string, unknown>;

  @Column({ name: 'started_at', type: 'datetime', precision: 3, comment: '开始作答时间' })
  startedAt: Date;

  @Column({ name: 'deadline_at', type: 'datetime', precision: 3, comment: '本次作答截止时间' })
  deadlineAt: Date;

  @Column({ name: 'submitted_at', type: 'datetime', precision: 3, nullable: true, comment: '交卷时间' })
  submittedAt: Date | null;

  @Column({ name: 'duration_seconds', type: 'int', unsigned: true, nullable: true, comment: '实际用时（秒）' })
  durationSeconds: number | null;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1进行中 2待阅卷 3阅卷中 4已出分 5已发布 6已作废' })
  status: AttemptStatus;

  @Column({ name: 'objective_score', type: 'decimal', precision: 8, scale: 2, default: 0, comment: '客观题与填空题得分' })
  objectiveScore: string;

  @Column({ name: 'subjective_score', type: 'decimal', precision: 8, scale: 2, nullable: true, comment: '主观题得分，阅卷完成后写入' })
  subjectiveScore: string | null;

  @Column({ name: 'total_score', type: 'decimal', precision: 8, scale: 2, nullable: true, comment: '总分，阅卷完成后计算' })
  totalScore: string | null;

  @Column({ name: 'is_pass', type: 'tinyint', unsigned: true, nullable: true, comment: '是否及格：1是 0否' })
  isPass: number | null;

  @Column({ name: 'auto_submitted', type: 'tinyint', unsigned: true, default: 0, comment: '是否到期自动交卷：1是 0否' })
  autoSubmitted: number;

  @Column({ name: 'graded_at', type: 'datetime', precision: 3, nullable: true, comment: '阅卷完成时间' })
  gradedAt: Date | null;

  @Column({ name: 'published_at', type: 'datetime', precision: 3, nullable: true, comment: '成绩发布时间' })
  publishedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
