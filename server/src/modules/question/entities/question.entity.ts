import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** 题型：1单选 2多选 3判断 4填空 5问答 */
export enum QuestionType {
  SINGLE = 1,
  MULTIPLE = 2,
  JUDGE = 3,
  BLANK = 4,
  ESSAY = 5,
}

@Entity('question', { comment: '题目' })
@Index('idx_category_sort', ['categoryId', 'sortNo'])
@Index('idx_type_status', ['type', 'status'])
@Index('idx_difficulty', ['difficulty'])
@Index('idx_status', ['status'])
export class Question {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'category_id', type: 'bigint', unsigned: true, comment: '所属分类ID' })
  categoryId: string;

  @Column({ type: 'tinyint', unsigned: true, comment: '题型：1单选 2多选 3判断 4填空 5问答' })
  type: QuestionType;

  @Column({ type: 'text', comment: '题干' })
  stem: string;

  @Column({ type: 'tinyint', unsigned: true, default: 2, comment: '难度：1易 2中 3难' })
  difficulty: number;

  /**
   * 单选 "A"、多选 ["A","C"]、判断 "true"/"false"；填空与问答不使用。
   * 该字段不得出现在面向员工的查询结果中。
   */
  @Column({ name: 'standard_answer', type: 'json', nullable: true, comment: '标准答案' })
  standardAnswer: string | string[] | null;

  @Column({ type: 'text', nullable: true, comment: '答案解析，考试未开放时不得下发' })
  analysis: string | null;

  @Column({ name: 'blank_count', type: 'tinyint', unsigned: true, default: 0, comment: '填空题空数，非填空题为0' })
  blankCount: number;

  @Column({ name: 'score_suggest', type: 'decimal', precision: 6, scale: 2, nullable: true, comment: '建议分值，组卷时可覆盖' })
  scoreSuggest: string | null;

  @Column({ name: 'sort_no', type: 'int', default: 0, comment: '分类内顺序练习排序号' })
  sortNo: number;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1启用 0停用' })
  status: number;

  @Column({ type: 'varchar', length: 32, default: 'MANUAL', comment: '来源：MANUAL手工 IMPORT导入' })
  source: string;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true, comment: '创建人（管理员ID）' })
  createdBy: string | null;

  @Column({ name: 'updated_by', type: 'bigint', unsigned: true, nullable: true, comment: '最后修改人（管理员ID）' })
  updatedBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
