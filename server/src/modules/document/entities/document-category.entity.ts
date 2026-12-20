import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('document_category', { comment: '公文分类' })
@Index('idx_sort', ['sortNo'])
export class DocumentCategory {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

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
