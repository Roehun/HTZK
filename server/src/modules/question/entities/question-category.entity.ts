import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('question_category', { comment: '题库分类' })
@Index('idx_parent_sort', ['parentId', 'sortNo'])
export class QuestionCategory {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'parent_id', type: 'bigint', unsigned: true, default: 0, comment: '上级分类ID，0为根' })
  parentId: string;

  @Column({ type: 'varchar', length: 100, comment: '分类名称' })
  name: string;

  @Column({ name: 'sort_no', type: 'int', default: 0, comment: '排序号' })
  sortNo: number;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1启用 0停用' })
  status: number;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
