import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { QuestionType } from '../../question/entities/question.entity';

/** 作答明细 */
@Entity('exam_answer', { comment: '作答明细' })
@Index('uk_attempt_question', ['attemptId', 'questionId'], { unique: true })
@Index('idx_grading_status', ['gradingStatus'])
@Index('idx_question', ['questionId'])
export class ExamAnswer {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'attempt_id', type: 'bigint', unsigned: true, comment: '作答记录ID' })
  attemptId: string;

  @Column({ name: 'question_id', type: 'bigint', unsigned: true, comment: '题目ID' })
  questionId: string;

  @Column({ name: 'question_type', type: 'tinyint', unsigned: true, comment: '题型冗余，避免统计时回查题目' })
  questionType: QuestionType;

  /** 选项（字符串或数组）/ 填空多值 / 问答文本 */
  @Column({ type: 'json', nullable: true, comment: '员工答案' })
  answer: unknown;

  @Column({ name: 'max_score', type: 'decimal', precision: 6, scale: 2, comment: '本题满分' })
  maxScore: string;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0, comment: '本题得分' })
  score: string;

  @Column({ name: 'is_correct', type: 'tinyint', unsigned: true, nullable: true, comment: '是否正确：1对 0错，主观题为空' })
  isCorrect: number | null;

  @Column({ name: 'grading_status', type: 'tinyint', unsigned: true, default: 0, comment: '阅卷状态：0无需阅卷 1待阅卷 2已阅卷' })
  gradingStatus: number;

  @Column({ name: 'answered_at', type: 'datetime', precision: 3, nullable: true, comment: '最近作答时间' })
  answeredAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
