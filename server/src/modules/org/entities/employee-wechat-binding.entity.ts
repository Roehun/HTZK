import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('employee_wechat_binding', { comment: '员工微信绑定关系' })
@Index('uk_active_employee', ['activeEmployeeId'], { unique: true })
@Index('uk_active_open_id', ['activeOpenId'], { unique: true })
@Index('idx_employee', ['employeeId'])
export class EmployeeWechatBinding {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'employee_id', type: 'bigint', unsigned: true, comment: '员工ID' })
  employeeId: string;

  @Column({ name: 'open_id', type: 'varchar', length: 64, comment: '微信 openid' })
  openId: string;

  @Column({ name: 'union_id', type: 'varchar', length: 64, nullable: true, comment: '微信 unionid' })
  unionId: string | null;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1有效 0已解绑' })
  status: number;

  @CreateDateColumn({ name: 'bound_at', type: 'datetime', precision: 3 })
  boundAt: Date;

  @Column({ name: 'unbound_at', type: 'datetime', precision: 3, nullable: true, comment: '解绑时间' })
  unboundAt: Date | null;

  @Column({ name: 'unbind_reason', type: 'varchar', length: 200, nullable: true, comment: '解绑原因' })
  unbindReason: string | null;

  /**
   * STORED 生成列：仅 status=1 的记录参与唯一约束，
   * 员工解绑后可重新绑定，历史记录保留。
   */
  @Column({
    name: 'active_employee_id',
    type: 'bigint',
    unsigned: true,
    nullable: true,
    insert: false,
    update: false,
    asExpression: 'CASE WHEN status = 1 THEN employee_id ELSE NULL END',
    generatedType: 'STORED',
  })
  activeEmployeeId: string | null;

  @Column({
    name: 'active_open_id',
    type: 'varchar',
    length: 64,
    nullable: true,
    insert: false,
    update: false,
    asExpression: 'CASE WHEN status = 1 THEN open_id ELSE NULL END',
    generatedType: 'STORED',
  })
  activeOpenId: string | null;
}
