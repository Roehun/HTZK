import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** 阅卷评分记录：一个任务只产生一条最终记录 */
@Entity('grading_record', { comment: '阅卷评分记录' })
@Index('uk_task', ['gradingTaskId'], { unique: true })
@Index('idx_attempt', ['attemptId'])
@Index('idx_grader', ['graderAdminId'])
export class GradingRecord {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'grading_task_id', type: 'bigint', unsigned: true, comment: '阅卷任务ID' })
  gradingTaskId: string;

  @Column({ name: 'attempt_id', type: 'bigint', unsigned: true, comment: '作答记录ID' })
  attemptId: string;

  @Column({ name: 'question_id', type: 'bigint', unsigned: true, comment: '题目ID' })
  questionId: string;

  /** 如 [{"rubric_id":1,"score":3}] */
  @Column({ name: 'rubric_scores', type: 'json', nullable: true, comment: '各评分要点得分' })
  rubricScores: Array<{ rubric_id: string; score: number }> | null;

  @Column({ name: 'total_score', type: 'decimal', precision: 6, scale: 2, comment: '本题最终得分' })
  totalScore: string;

  @Column({ name: 'grading_comment', type: 'varchar', length: 1000, nullable: true, comment: '阅卷评语' })
  gradingComment: string | null;

  @Column({ name: 'grader_admin_id', type: 'bigint', unsigned: true, comment: '阅卷员ID' })
  graderAdminId: string;

  @Column({ name: 'submitted_at', type: 'datetime', precision: 3, comment: '提交时间' })
  submittedAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
