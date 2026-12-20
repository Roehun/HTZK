import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** 错题来源：1练习 2考试 */
export enum WrongQuestionSource {
  PRACTICE = 1,
  EXAM = 2,
}

/** 错题本状态：1在错题本中 0已移出（连续答对达阈值或手动标记已掌握） */
export enum WrongQuestionStatus {
  ACTIVE = 1,
  REMOVED = 0,
}

@Entity('wrong_question', { comment: '错题本' })
@Index('uk_employee_question', ['employeeId', 'questionId'], { unique: true })
@Index('idx_employee_status', ['employeeId', 'status', 'lastWrongAt'])
export class WrongQuestion {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'employee_id', type: 'bigint', unsigned: true, comment: '员工ID' })
  employeeId: string;

  @Column({ name: 'question_id', type: 'bigint', unsigned: true, comment: '题目ID' })
  questionId: string;

  @Column({ name: 'wrong_count', type: 'int', unsigned: true, default: 1, comment: '累计答错次数' })
  wrongCount: number;

  @Column({
    name: 'consecutive_correct_count',
    type: 'int',
    unsigned: true,
    default: 0,
    comment: '连续答对次数，答错一次清零',
  })
  consecutiveCorrectCount: number;

  @Column({ name: 'last_wrong_at', type: 'datetime', precision: 3, comment: '最近答错时间' })
  lastWrongAt: Date;

  @Column({ name: 'last_correct_at', type: 'datetime', precision: 3, nullable: true, comment: '最近答对时间' })
  lastCorrectAt: Date | null;

  @Column({ type: 'tinyint', unsigned: true, default: 0, comment: '是否已掌握：1是 0否' })
  mastered: number;

  @Column({ name: 'mastered_at', type: 'datetime', precision: 3, nullable: true, comment: '标记已掌握时间' })
  masteredAt: Date | null;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '最近错误来源：1练习 2考试' })
  source: WrongQuestionSource;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1在错题本中 0已移出' })
  status: WrongQuestionStatus;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
