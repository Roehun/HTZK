import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** 试卷题目关联：同一题不得重复入卷 */
@Entity('paper_question', { comment: '试卷题目关联' })
@Index('uk_paper_question', ['paperId', 'questionId'], { unique: true })
@Index('idx_paper_sort', ['paperId', 'sortNo'])
export class PaperQuestion {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'paper_id', type: 'bigint', unsigned: true, comment: '试卷ID' })
  paperId: string;

  @Column({ name: 'question_id', type: 'bigint', unsigned: true, comment: '题目ID' })
  questionId: string;

  @Column({ type: 'decimal', precision: 6, scale: 2, comment: '本卷中该题分值' })
  score: string;

  @Column({ name: 'sort_no', type: 'int', default: 0, comment: '题目顺序' })
  sortNo: number;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
