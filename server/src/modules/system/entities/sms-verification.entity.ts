import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** 验证码使用场景 */
export enum SmsScene {
  PHONE_CHANGE = 'PHONE_CHANGE',
  BIND = 'BIND',
}

/** 验证码只允许以哈希形式保存，明文不得写库、写日志或返回前端 */
@Entity('sms_verification', { comment: '短信验证码' })
@Index('idx_phone_scene', ['phone', 'scene', 'createdAt'])
@Index('idx_expires', ['expiresAt'])
export class SmsVerification {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ type: 'varchar', length: 20, comment: '接收手机号' })
  phone: string;

  @Column({ name: 'code_hash', type: 'varchar', length: 64, comment: '验证码哈希' })
  codeHash: string;

  @Column({ type: 'varchar', length: 32, comment: '使用场景：PHONE_CHANGE BIND' })
  scene: SmsScene;

  @Column({ name: 'expires_at', type: 'datetime', precision: 3, comment: '过期时间' })
  expiresAt: Date;

  @Column({ name: 'used_at', type: 'datetime', precision: 3, nullable: true, comment: '使用时间，非空即已失效' })
  usedAt: Date | null;

  @Column({ name: 'attempt_count', type: 'tinyint', unsigned: true, default: 0, comment: '验证失败次数' })
  attemptCount: number;

  @Column({ type: 'varchar', length: 45, nullable: true, comment: '请求IP' })
  ip: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
