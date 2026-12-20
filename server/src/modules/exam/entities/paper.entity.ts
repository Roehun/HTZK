import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('paper', { comment: '试卷' })
@Index('idx_status', ['status'])
export class Paper {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ type: 'varchar', length: 200, comment: '试卷名称' })
  name: string;

  @Column({ type: 'text', nullable: true, comment: '试卷说明' })
  description: string | null;

  @Column({ name: 'compose_type', type: 'tinyint', unsigned: true, comment: '组卷方式：1手工 2随机' })
  composeType: number;

  @Column({ name: 'enabled_types', type: 'json', comment: '启用的题型白名单，如 [1,2,3,4,5]' })
  enabledTypes: number[];

  @Column({ name: 'question_count', type: 'int', default: 0, comment: '题目数量' })
  questionCount: number;

  @Column({ name: 'total_score', type: 'decimal', precision: 8, scale: 2, default: 0, comment: '试卷总分' })
  totalScore: string;

  @Column({ name: 'multi_choice_strategy', type: 'tinyint', unsigned: true, default: 1, comment: '多选判分策略：1全对得分 2半分制' })
  multiChoiceStrategy: number;

  @Column({ name: 'blank_ignore_case', type: 'tinyint', unsigned: true, default: 1, comment: '填空默认忽略英文大小写：1是 0否' })
  blankIgnoreCase: number;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1草稿 2已发布 3停用' })
  status: number;

  @Column({ type: 'int', default: 1, comment: '试卷版本号，题目变更时递增' })
  version: number;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true, comment: '创建人（管理员ID）' })
  createdBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
