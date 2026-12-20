import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** 试卷快照：发布后固定题目、选项、答案与分值，原题修改不影响历史考试 */
@Entity('paper_snapshot', { comment: '试卷快照' })
@Index('uk_paper_version', ['paperId', 'version'], { unique: true })
export class PaperSnapshot {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'paper_id', type: 'bigint', unsigned: true, comment: '试卷ID' })
  paperId: string;

  @Column({ type: 'int', comment: '快照对应的试卷版本' })
  version: number;

  @Column({ type: 'json', comment: '完整快照：题目、选项、答案、填空答案、评分要点、分值、顺序' })
  content: Record<string, unknown>;

  @Column({ name: 'question_count', type: 'int', default: 0, comment: '题目数量' })
  questionCount: number;

  @Column({ name: 'total_score', type: 'decimal', precision: 8, scale: 2, default: 0, comment: '总分' })
  totalScore: string;

  @Column({ type: 'char', length: 64, comment: '内容SHA-256，用于校验快照未被篡改' })
  checksum: string;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true, comment: '创建人' })
  createdBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
