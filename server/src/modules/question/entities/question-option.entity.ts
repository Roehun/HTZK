import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('question_option', { comment: '选择题选项' })
@Index('uk_question_key', ['questionId', 'optionKey'], { unique: true })
@Index('idx_question', ['questionId'])
export class QuestionOption {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'question_id', type: 'bigint', unsigned: true, comment: '题目ID' })
  questionId: string;

  @Column({ name: 'option_key', type: 'char', length: 1, comment: '选项标识：A/B/C/D' })
  optionKey: string;

  @Column({ type: 'varchar', length: 1000, comment: '选项内容' })
  content: string;

  @Column({ name: 'sort_no', type: 'int', default: 0, comment: '展示顺序' })
  sortNo: number;

  @Column({ name: 'is_correct', type: 'tinyint', unsigned: true, default: 0, comment: '是否正确答案：1是 0否' })
  isCorrect: number;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
