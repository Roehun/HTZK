import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('favorite_question', { comment: '题目收藏' })
@Index('uk_employee_question', ['employeeId', 'questionId'], { unique: true })
@Index('idx_employee_time', ['employeeId', 'createdAt'])
export class FavoriteQuestion {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'employee_id', type: 'bigint', unsigned: true, comment: '员工ID' })
  employeeId: string;

  @Column({ name: 'question_id', type: 'bigint', unsigned: true, comment: '题目ID' })
  questionId: string;

  @Column({ type: 'varchar', length: 32, default: 'PRACTICE', comment: '收藏来源：PRACTICE练习 RESULT结果页' })
  source: string;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
