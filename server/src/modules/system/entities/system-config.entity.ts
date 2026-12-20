import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('system_config', { comment: '系统配置' })
@Index('uk_config_key', ['configKey'], { unique: true })
export class SystemConfig {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'config_key', type: 'varchar', length: 100, comment: '配置键' })
  configKey: string;

  @Column({ name: 'config_value', type: 'varchar', length: 2000, comment: '配置值，复杂结构用JSON字符串' })
  configValue: string;

  @Column({ type: 'varchar', length: 300, nullable: true, comment: '配置说明' })
  description: string | null;

  @Column({ name: 'updated_by', type: 'bigint', unsigned: true, nullable: true, comment: '最后修改人（管理员ID）' })
  updatedBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
