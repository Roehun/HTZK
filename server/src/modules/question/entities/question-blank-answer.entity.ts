import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** 填空题逐空答案，按空独立判分（Q-07） */
@Entity('question_blank_answer', { comment: '填空题逐空答案' })
@Index('uk_question_blank', ['questionId', 'blankIndex'], { unique: true })
export class QuestionBlankAnswer {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'question_id', type: 'bigint', unsigned: true, comment: '题目ID（type=4）' })
  questionId: string;

  @Column({ name: 'blank_index', type: 'tinyint', unsigned: true, comment: '第几空，从1开始' })
  blankIndex: number;

  /** 如 ["法定代表人","法人代表"]，任一匹配即得分 */
  @Column({ name: 'acceptable_answers', type: 'json', comment: '该空可接受的答案数组' })
  acceptableAnswers: string[];

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0, comment: '该空分值，各空之和应等于题目分值' })
  score: string;

  @Column({ name: 'case_sensitive', type: 'tinyint', unsigned: true, default: 0, comment: '英文是否区分大小写：1区分 0不区分' })
  caseSensitive: number;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
