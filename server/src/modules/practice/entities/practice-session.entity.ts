import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** 练习模式：1顺序练习 2随机练习 */
export enum PracticeMode {
  SEQUENTIAL = 1,
  RANDOM = 2,
}

/** 练习状态：1进行中 2已提交 3已放弃 */
export enum PracticeStatus {
  IN_PROGRESS = 1,
  SUBMITTED = 2,
  ABANDONED = 3,
}

@Entity('practice_session', { comment: '练习记录' })
@Index('idx_employee_time', ['employeeId', 'createdAt'])
@Index('idx_mode', ['mode'])
export class PracticeSession {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'employee_id', type: 'bigint', unsigned: true, comment: '员工ID' })
  employeeId: string;

  @Column({ type: 'tinyint', unsigned: true, comment: '练习模式：1顺序练习 2随机练习' })
  mode: PracticeMode;

  @Column({ name: 'category_id', type: 'bigint', unsigned: true, nullable: true, comment: '练习范围分类，为空表示全部' })
  categoryId: string | null;

  @Column({ name: 'paper_id', type: 'bigint', unsigned: true, nullable: true, comment: '练习范围题库（试卷）ID，为空表示按分类或全部题目' })
  paperId: string | null;

  @Column({ type: 'tinyint', unsigned: true, nullable: true, comment: '难度筛选，为空表示不限' })
  difficulty: number | null;

  /** 顺序练习按分类内排序号生成，随机练习每次进入重新抽题 */
  @Column({ name: 'question_ids', type: 'json', comment: '本次练习题目ID有序数组' })
  questionIds: string[];

  @Column({ name: 'question_count', type: 'int', default: 0, comment: '题目数量' })
  questionCount: number;

  @Column({ name: 'correct_count', type: 'int', default: 0, comment: '答对数量' })
  correctCount: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, nullable: true, comment: '本次得分' })
  score: string | null;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1进行中 2已提交 3已放弃' })
  status: PracticeStatus;

  @Column({ name: 'submitted_at', type: 'datetime', precision: 3, nullable: true, comment: '提交时间' })
  submittedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
