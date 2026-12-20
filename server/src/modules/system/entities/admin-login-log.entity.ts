import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('admin_login_log', { comment: '管理员登录日志' })
@Index('idx_account_time', ['account', 'createdAt'])
@Index('idx_result', ['result'])
export class AdminLoginLog {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'admin_user_id', type: 'bigint', unsigned: true, nullable: true, comment: '管理员ID，账号不存在时为空' })
  adminUserId: string | null;

  @Column({ type: 'varchar', length: 64, comment: '登录账号' })
  account: string;

  @Column({ type: 'tinyint', unsigned: true, comment: '结果：1成功 0失败' })
  result: number;

  @Column({ name: 'fail_reason', type: 'varchar', length: 100, nullable: true, comment: '失败原因' })
  failReason: string | null;

  @Column({ type: 'varchar', length: 45, nullable: true, comment: '请求IP' })
  ip: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 300, nullable: true, comment: '客户端标识' })
  userAgent: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
