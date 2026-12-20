import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('admin_user', { comment: '后台管理员' })
@Index('uk_account', ['account'], { unique: true })
@Index('idx_status', ['status'])
export class AdminUser {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ type: 'varchar', length: 64, comment: '登录账号' })
  account: string;

  /** bcrypt / argon2 哈希，禁止存明文；接口层永远不返回该字段 */
  @Column({ name: 'password_hash', type: 'varchar', length: 255, select: false, comment: '密码哈希' })
  passwordHash: string;

  @Column({ type: 'varchar', length: 64, comment: '姓名' })
  name: string;

  @Column({ type: 'varchar', length: 20, nullable: true, comment: '手机号' })
  phone: string | null;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1启用 0停用' })
  status: number;

  @Column({ name: 'must_change_password', type: 'tinyint', unsigned: true, default: 1, comment: '是否需强制修改初始密码：1是 0否' })
  mustChangePassword: number;

  @Column({ name: 'last_login_at', type: 'datetime', precision: 3, nullable: true, comment: '最后登录时间' })
  lastLoginAt: Date | null;

  @Column({ name: 'last_login_ip', type: 'varchar', length: 45, nullable: true, comment: '最后登录IP' })
  lastLoginIp: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
