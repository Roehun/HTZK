import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('phone_change_log', { comment: '员工手机号变更记录' })
@Index('idx_employee_time', ['employeeId', 'createdAt'])
export class PhoneChangeLog {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'employee_id', type: 'bigint', unsigned: true, comment: '员工ID' })
  employeeId: string;

  @Column({ name: 'old_phone_masked', type: 'varchar', length: 20, nullable: true, comment: '原手机号脱敏值，如 138****8000' })
  oldPhoneMasked: string | null;

  @Column({ name: 'new_phone', type: 'varchar', length: 20, comment: '新手机号' })
  newPhone: string;

  @Column({ name: 'verify_result', type: 'tinyint', unsigned: true, comment: '验证结果：1成功 0失败' })
  verifyResult: number;

  @Column({ type: 'varchar', length: 32, default: 'MINIAPP', comment: '变更来源：MINIAPP ADMIN' })
  source: string;

  @Column({ type: 'varchar', length: 45, nullable: true, comment: '请求IP' })
  ip: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
