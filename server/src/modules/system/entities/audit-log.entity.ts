import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** 操作人类型：1管理员 2员工 3系统任务 */
export enum AuditOperatorType {
  ADMIN = 1,
  EMPLOYEE = 2,
  SYSTEM = 3,
}

/** 审计日志只追加，不提供业务修改入口 */
@Entity('audit_log', { comment: '操作审计日志' })
@Index('idx_operator_time', ['operatorType', 'operatorId', 'createdAt'])
@Index('idx_target', ['targetType', 'targetId'])
@Index('idx_module_action', ['module', 'action', 'createdAt'])
@Index('idx_created', ['createdAt'])
export class AuditLog {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'operator_type', type: 'tinyint', unsigned: true, comment: '操作人类型：1管理员 2员工 3系统任务' })
  operatorType: AuditOperatorType;

  @Column({ name: 'operator_id', type: 'bigint', unsigned: true, default: 0, comment: '操作人ID，系统任务为0' })
  operatorId: string;

  @Column({ type: 'varchar', length: 32, comment: '模块：QUESTION EXAM GRADING DOCUMENT ORG SYSTEM' })
  module: string;

  @Column({ type: 'varchar', length: 64, comment: '动作：CREATE UPDATE DELETE PUBLISH UNPUBLISH GRADE REVISE GRANT EXPORT' })
  action: string;

  @Column({ name: 'target_type', type: 'varchar', length: 32, nullable: true, comment: '对象类型' })
  targetType: string | null;

  @Column({ name: 'target_id', type: 'bigint', unsigned: true, nullable: true, comment: '对象ID' })
  targetId: string | null;

  @Column({ name: 'before_data', type: 'json', nullable: true, comment: '变更前关键字段快照' })
  beforeData: Record<string, unknown> | null;

  @Column({ name: 'after_data', type: 'json', nullable: true, comment: '变更后关键字段快照' })
  afterData: Record<string, unknown> | null;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '结果：1成功 0失败' })
  result: number;

  @Column({ name: 'request_id', type: 'varchar', length: 64, nullable: true, comment: '请求链路标识，便于与日志关联' })
  requestId: string | null;

  @Column({ type: 'varchar', length: 45, nullable: true, comment: '请求IP' })
  ip: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 300, nullable: true, comment: '客户端标识' })
  userAgent: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
