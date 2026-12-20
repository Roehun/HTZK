import { CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

/** 管理员与角色关联：复合主键，一人可多角色，权限取并集 */
@Entity('admin_user_role', { comment: '管理员与角色关联' })
@Index('idx_role', ['roleId'])
export class AdminUserRole {
  @PrimaryColumn({ name: 'admin_user_id', type: 'bigint', unsigned: true, comment: '管理员ID' })
  adminUserId: string;

  @PrimaryColumn({ name: 'role_id', type: 'bigint', unsigned: true, comment: '角色ID' })
  roleId: string;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
