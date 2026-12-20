import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('department', { comment: '部门' })
@Index('uk_code', ['code'], { unique: true })
@Index('idx_parent_sort', ['parentId', 'sortNo'])
export class Department {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'parent_id', type: 'bigint', unsigned: true, default: 0, comment: '上级部门ID，0为根部门' })
  parentId: string;

  @Column({ type: 'varchar', length: 100, comment: '部门名称' })
  name: string;

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '部门编码，可对接外部系统' })
  code: string | null;

  @Column({ name: 'sort_no', type: 'int', default: 0, comment: '同级排序号' })
  sortNo: number;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1启用 0停用' })
  status: number;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
