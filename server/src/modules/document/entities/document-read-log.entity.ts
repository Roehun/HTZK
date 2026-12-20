import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** 打开结果：1成功 0失败 */
export enum DocumentReadResult {
  SUCCESS = 1,
  FAILED = 0,
}

@Entity('document_read_log', { comment: '公文阅读记录' })
@Index('idx_document_time', ['documentId', 'openedAt'])
@Index('idx_employee_document', ['employeeId', 'documentId'])
@Index('idx_result', ['result'])
export class DocumentReadLog {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'document_id', type: 'bigint', unsigned: true, comment: '公文ID' })
  documentId: string;

  @Column({ name: 'document_file_id', type: 'bigint', unsigned: true, nullable: true, comment: '打开的文件版本ID' })
  documentFileId: string | null;

  @Column({ name: 'employee_id', type: 'bigint', unsigned: true, comment: '员工ID' })
  employeeId: string;

  @Column({ type: 'tinyint', unsigned: true, comment: '打开结果：1成功 0失败' })
  result: DocumentReadResult;

  @Column({ name: 'duration_seconds', type: 'int', unsigned: true, nullable: true, comment: '停留时长（秒）' })
  durationSeconds: number | null;

  @Column({ name: 'client_info', type: 'varchar', length: 200, nullable: true, comment: '客户端信息，用于排查预览失败' })
  clientInfo: string | null;

  @CreateDateColumn({ name: 'opened_at', type: 'datetime', precision: 3 })
  openedAt: Date;
}
