import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** 授权范围类型：1全体员工 2指定部门 3指定员工 */
export enum DocumentScopeType {
  ALL = 1,
  DEPARTMENT = 2,
  EMPLOYEE = 3,
}

@Entity('document_grant', { comment: '公文可见范围' })
@Index('idx_document', ['documentId'])
@Index('idx_target', ['scopeType', 'targetId'])
export class DocumentGrant {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'document_id', type: 'bigint', unsigned: true, comment: '公文ID' })
  documentId: string;

  @Column({ name: 'scope_type', type: 'tinyint', unsigned: true, comment: '范围类型：1全体员工 2指定部门 3指定员工' })
  scopeType: DocumentScopeType;

  @Column({ name: 'target_id', type: 'bigint', unsigned: true, default: 0, comment: '部门ID或员工ID，全员时为0' })
  targetId: string;

  @Column({ name: 'include_children', type: 'tinyint', unsigned: true, default: 1, comment: '部门范围是否含下级：1含 0不含' })
  includeChildren: number;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
