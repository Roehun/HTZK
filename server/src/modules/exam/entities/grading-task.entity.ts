import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** 阅卷任务状态：1待分配 2待阅卷 3已阅卷 4已作废 */
export enum GradingTaskStatus {
  UNASSIGNED = 1,
  PENDING = 2,
  GRADED = 3,
  VOID = 4,
}

@Entity('grading_task', { comment: '阅卷任务' })
@Index('uk_exam_answer', ['examAnswerId'], { unique: true })
@Index('idx_grader_status', ['graderAdminId', 'status'])
@Index('idx_exam_status', ['examId', 'status'])
@Index('idx_attempt', ['attemptId'])
export class GradingTask {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'attempt_id', type: 'bigint', unsigned: true, comment: '作答记录ID' })
  attemptId: string;

  @Column({ name: 'exam_id', type: 'bigint', unsigned: true, comment: '考试ID，便于按考试统计进度' })
  examId: string;

  @Column({ name: 'question_id', type: 'bigint', unsigned: true, comment: '题目ID' })
  questionId: string;

  @Column({ name: 'exam_answer_id', type: 'bigint', unsigned: true, comment: '作答明细ID' })
  examAnswerId: string;

  @Column({ name: 'grader_admin_id', type: 'bigint', unsigned: true, nullable: true, comment: '阅卷员ID，未分配时为空' })
  graderAdminId: string | null;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1待分配 2待阅卷 3已阅卷 4已作废' })
  status: GradingTaskStatus;

  @Column({ name: 'deadline_at', type: 'datetime', precision: 3, nullable: true, comment: '阅卷截止时间' })
  deadlineAt: Date | null;

  @Column({ name: 'assigned_at', type: 'datetime', precision: 3, nullable: true, comment: '分配时间' })
  assignedAt: Date | null;

  @Column({ name: 'submitted_at', type: 'datetime', precision: 3, nullable: true, comment: '提交评分时间' })
  submittedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
