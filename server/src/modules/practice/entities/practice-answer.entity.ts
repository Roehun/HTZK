import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('practice_answer', { comment: '练习作答明细' })
@Index('idx_session', ['sessionId'])
@Index('idx_employee_question', ['employeeId', 'questionId', 'createdAt'])
export class PracticeAnswer {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'session_id', type: 'bigint', unsigned: true, comment: '练习记录ID' })
  sessionId: string;

  /** 冗余员工ID，错题连对次数按 (employee_id, question_id) 累计 */
  @Column({ name: 'employee_id', type: 'bigint', unsigned: true, comment: '员工ID' })
  employeeId: string;

  @Column({ name: 'question_id', type: 'bigint', unsigned: true, comment: '题目ID' })
  questionId: string;

  @Column({ type: 'json', nullable: true, comment: '员工答案' })
  answer: unknown;

  @Column({ name: 'is_correct', type: 'tinyint', unsigned: true, default: 0, comment: '是否正确：1对 0错' })
  isCorrect: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0, comment: '本题得分' })
  score: string;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
