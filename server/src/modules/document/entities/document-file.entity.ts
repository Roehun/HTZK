import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** storage_key 为对象存储私有路径，任何员工端接口都不得直接下发 */
@Entity('document_file', { comment: '公文文件' })
@Index('idx_document_version', ['documentId', 'version'])
@Index('idx_document_current', ['documentId', 'isCurrent'])
export class DocumentFile {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'document_id', type: 'bigint', unsigned: true, comment: '公文ID' })
  documentId: string;

  @Column({ type: 'int', default: 1, comment: '文件版本号' })
  version: number;

  @Column({ name: 'storage_key', type: 'varchar', length: 500, comment: '对象存储私有路径，禁止对外暴露' })
  storageKey: string;

  @Column({ name: 'original_name', type: 'varchar', length: 300, comment: '原始文件名' })
  originalName: string;

  @Column({ name: 'mime_type', type: 'varchar', length: 120, comment: '实际文件类型，上传时校验' })
  mimeType: string;

  @Column({ name: 'file_size', type: 'bigint', unsigned: true, comment: '文件大小（字节）' })
  fileSize: string;

  @Column({ type: 'char', length: 64, nullable: true, comment: '文件SHA-256' })
  checksum: string | null;

  @Column({ name: 'page_count', type: 'int', unsigned: true, nullable: true, comment: '页数，可解析时写入' })
  pageCount: number | null;

  @Column({ name: 'is_current', type: 'tinyint', unsigned: true, default: 1, comment: '是否当前有效版本：1是 0否' })
  isCurrent: number;

  @Column({ name: 'uploaded_by', type: 'bigint', unsigned: true, nullable: true, comment: '上传人（管理员ID）' })
  uploadedBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
