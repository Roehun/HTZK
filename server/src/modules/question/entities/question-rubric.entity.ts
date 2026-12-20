import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** 问答题评分要点（Q-08） */
@Entity('question_rubric', { comment: '问答题评分要点' })
@Index('idx_question_sort', ['questionId', 'sortNo'])
export class QuestionRubric {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'question_id', type: 'bigint', unsigned: true, comment: '题目ID（type=5）' })
  questionId: string;

  @Column({ type: 'varchar', length: 500, comment: '评分要点描述' })
  content: string;

  @Column({ type: 'decimal', precision: 6, scale: 2, comment: '该要点分值' })
  score: string;

  @Column({ name: 'sort_no', type: 'int', default: 0, comment: '排序号' })
  sortNo: number;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
