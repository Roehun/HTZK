import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** 导出类型：1考试成绩 2题目统计 3公文阅读明细 4员工名单 */
export enum ExportTaskType {
  EXAM_SCORE = 1,
  QUESTION_STATISTICS = 2,
  DOCUMENT_READ = 3,
  EMPLOYEE_LIST = 4,
}

/** 导出状态：1排队中 2生成中 3已完成 4失败 5已过期 */
export enum ExportTaskStatus {
  QUEUED = 1,
  GENERATING = 2,
  COMPLETED = 3,
  FAILED = 4,
  EXPIRED = 5,
}

@Entity('export_task', { comment: '导出任务' })
@Index('idx_type_status', ['exportType', 'status', 'createdAt'])
@Index('idx_requested_by', ['requestedBy', 'createdAt'])
export class ExportTask {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'export_type', type: 'tinyint', unsigned: true, comment: '导出类型：1考试成绩 2题目统计 3公文阅读明细 4员工名单' })
  exportType: ExportTaskType;

  @Column({ type: 'json', nullable: true, comment: '导出筛选条件快照，保证结果可复现' })
  params: Record<string, unknown> | null;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1排队中 2生成中 3已完成 4失败 5已过期' })
  status: ExportTaskStatus;

  @Column({ name: 'file_key', type: 'varchar', length: 500, nullable: true, comment: '导出文件私有路径' })
  fileKey: string | null;

  @Column({ name: 'row_count', type: 'int', unsigned: true, nullable: true, comment: '导出数据行数' })
  rowCount: number | null;

  @Column({ name: 'fail_reason', type: 'varchar', length: 300, nullable: true, comment: '失败原因' })
  failReason: string | null;

  @Column({ name: 'requested_by', type: 'bigint', unsigned: true, comment: '发起人（管理员ID）' })
  requestedBy: string;

  @Column({ name: 'started_at', type: 'datetime', precision: 3, nullable: true, comment: '开始生成时间' })
  startedAt: Date | null;

  @Column({ name: 'finished_at', type: 'datetime', precision: 3, nullable: true, comment: '完成时间' })
  finishedAt: Date | null;

  @Column({ name: 'expired_at', type: 'datetime', precision: 3, nullable: true, comment: '下载链接失效时间' })
  expiredAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
