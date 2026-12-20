import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** 公文状态：1草稿 2已发布 3已下架 4已失效 */
export enum DocumentStatus {
  DRAFT = 1,
  PUBLISHED = 2,
  UNPUBLISHED = 3,
  EXPIRED = 4,
}

/**
 * 公文可见性同时满足：已发布、处于有效期、员工账号有效、命中 document_grant 授权范围。
 * 列表、详情、搜索、预览、下载必须复用同一套鉴权规则。
 */
@Entity('document', { comment: '公文' })
@Index('idx_category_status', ['categoryId', 'status', 'publishAt'])
@Index('idx_status_publish', ['status', 'publishAt'])
@Index('idx_doc_no', ['docNo'])
@Index('idx_created_by', ['createdBy'])
export class Document {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'category_id', type: 'bigint', unsigned: true, comment: '分类ID' })
  categoryId: string;

  @Column({ type: 'varchar', length: 300, comment: '公文标题' })
  title: string;

  @Column({ name: 'doc_no', type: 'varchar', length: 100, nullable: true, comment: '文号' })
  docNo: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true, comment: '发布单位' })
  issuer: string | null;

  @Column({ name: 'publish_date', type: 'date', nullable: true, comment: '成文日期' })
  publishDate: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true, comment: '关键词，逗号分隔，用于搜索' })
  keywords: string | null;

  @Column({ type: 'text', nullable: true, comment: '摘要' })
  summary: string | null;

  @Column({ name: 'current_file_id', type: 'bigint', unsigned: true, nullable: true, comment: '当前有效文件ID' })
  currentFileId: string | null;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1草稿 2已发布 3已下架 4已失效' })
  status: DocumentStatus;

  @Column({ name: 'publish_at', type: 'datetime', precision: 3, nullable: true, comment: '计划或实际发布时间' })
  publishAt: Date | null;

  @Column({ name: 'expire_at', type: 'datetime', precision: 3, nullable: true, comment: '失效时间，为空表示长期有效' })
  expireAt: Date | null;

  @Column({ name: 'allow_download', type: 'tinyint', unsigned: true, default: 0, comment: '是否允许下载：1允许 0仅预览' })
  allowDownload: number;

  @Column({ name: 'is_top', type: 'tinyint', unsigned: true, default: 0, comment: '是否置顶：1是 0否' })
  isTop: number;

  @Column({ name: 'read_count', type: 'int', unsigned: true, default: 0, comment: '累计打开次数，统计用' })
  readCount: number;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true, comment: '创建人（管理员ID）' })
  createdBy: string | null;

  @Column({ name: 'published_by', type: 'bigint', unsigned: true, nullable: true, comment: '发布人（管理员ID）' })
  publishedBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
