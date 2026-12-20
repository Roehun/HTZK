import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** 成绩改分留痕：记录改分前后值与原因，只增不改 */
@Entity('grade_revision', { comment: '成绩改分留痕' })
@Index('idx_attempt', ['attemptId'])
@Index('idx_record', ['gradingRecordId'])
export class GradeRevision {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'grading_record_id', type: 'bigint', unsigned: true, comment: '阅卷记录ID' })
  gradingRecordId: string;

  @Column({ name: 'attempt_id', type: 'bigint', unsigned: true, comment: '作答记录ID' })
  attemptId: string;

  @Column({ name: 'question_id', type: 'bigint', unsigned: true, comment: '题目ID' })
  questionId: string;

  @Column({ name: 'original_score', type: 'decimal', precision: 6, scale: 2, comment: '改分前分数' })
  originalScore: string;

  @Column({ name: 'revised_score', type: 'decimal', precision: 6, scale: 2, comment: '改分后分数' })
  revisedScore: string;

  @Column({ type: 'varchar', length: 500, comment: '改分原因，必填' })
  reason: string;

  @Column({ name: 'operator_admin_id', type: 'bigint', unsigned: true, comment: '操作人（考试管理员或系统管理员）' })
  operatorAdminId: string;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
