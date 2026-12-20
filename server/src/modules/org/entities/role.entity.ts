import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('role', { comment: '后台角色' })
@Index('uk_code', ['code'], { unique: true })
export class Role {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ type: 'varchar', length: 32, comment: '角色编码：SYSTEM_ADMIN EXAM_ADMIN DOC_ADMIN GRADER' })
  code: string;

  @Column({ type: 'varchar', length: 64, comment: '角色名称' })
  name: string;

  @Column({ type: 'varchar', length: 200, nullable: true, comment: '说明' })
  remark: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
