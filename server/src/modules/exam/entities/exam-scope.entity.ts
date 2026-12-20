import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** 考试参考范围：1全体员工 2指定部门 3指定员工 */
@Entity('exam_scope', { comment: '考试参考范围' })
@Index('idx_exam', ['examId'])
@Index('idx_target', ['scopeType', 'targetId'])
export class ExamScope {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'exam_id', type: 'bigint', unsigned: true, comment: '考试ID' })
  examId: string;

  @Column({ name: 'scope_type', type: 'tinyint', unsigned: true, comment: '范围类型：1全体员工 2指定部门 3指定员工' })
  scopeType: number;

  @Column({ name: 'target_id', type: 'bigint', unsigned: true, default: 0, comment: '部门ID或员工ID，全员时为0' })
  targetId: string;

  @Column({ name: 'include_children', type: 'tinyint', unsigned: true, default: 1, comment: '部门范围是否含下级：1含 0不含' })
  includeChildren: number;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
