import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('practice_progress', { comment: '顺序练习断点进度' })
@Index('uk_employee_category', ['employeeId', 'categoryId', 'paperId'], { unique: true })
export class PracticeProgress {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'employee_id', type: 'bigint', unsigned: true, comment: '员工ID' })
  employeeId: string;

  @Column({ name: 'category_id', type: 'bigint', unsigned: true, default: 0, comment: '分类ID，0表示全部题目' })
  categoryId: string;

  @Column({ name: 'paper_id', type: 'bigint', unsigned: true, default: 0, comment: '题库（试卷）ID，0表示按分类练习' })
  paperId: string;

  @Column({ name: 'last_question_id', type: 'bigint', unsigned: true, nullable: true, comment: '上次练到的题目ID' })
  lastQuestionId: string | null;

  @Column({ name: 'last_position', type: 'int', default: 0, comment: '已练到第几题（从1开始，0表示未开始）' })
  lastPosition: number;

  @Column({ name: 'completed_count', type: 'int', default: 0, comment: '累计已完成题目数' })
  completedCount: number;

  @Column({ name: 'last_practiced_at', type: 'datetime', precision: 3, nullable: true, comment: '最近练习时间' })
  lastPracticedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
