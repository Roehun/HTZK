import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** 导入类型：1员工 2题目 */
export enum ImportTaskType {
  EMPLOYEE = 1,
  QUESTION = 2,
}

/** 导入状态：1待处理 2校验中 3校验完成 4导入中 5成功 6部分失败 7失败 */
export enum ImportTaskStatus {
  PENDING = 1,
  VALIDATING = 2,
  VALIDATED = 3,
  IMPORTING = 4,
  SUCCESS = 5,
  PARTIAL_FAILED = 6,
  FAILED = 7,
}

@Entity('import_task', { comment: '批量导入任务' })
@Index('idx_type_status', ['taskType', 'status', 'createdAt'])
@Index('idx_created_by', ['createdBy'])
export class ImportTask {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'task_type', type: 'tinyint', unsigned: true, comment: '导入类型：1员工 2题目' })
  taskType: ImportTaskType;

  @Column({ name: 'file_name', type: 'varchar', length: 300, comment: '原始文件名' })
  fileName: string;

  @Column({ name: 'storage_key', type: 'varchar', length: 500, comment: '上传文件私有路径' })
  storageKey: string;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1待处理 2校验中 3校验完成 4导入中 5成功 6部分失败 7失败' })
  status: ImportTaskStatus;

  @Column({ name: 'total_rows', type: 'int', unsigned: true, default: 0, comment: '总行数' })
  totalRows: number;

  @Column({ name: 'success_rows', type: 'int', unsigned: true, default: 0, comment: '成功行数' })
  successRows: number;

  @Column({ name: 'failed_rows', type: 'int', unsigned: true, default: 0, comment: '失败行数' })
  failedRows: number;

  @Column({ name: 'error_file_key', type: 'varchar', length: 500, nullable: true, comment: '错误报告文件私有路径' })
  errorFileKey: string | null;

  @Column({ name: 'error_summary', type: 'json', nullable: true, comment: '错误摘要，按行记录行号与原因' })
  errorSummary: Record<string, unknown> | null;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, comment: '发起人（管理员ID）' })
  createdBy: string;

  @Column({ name: 'started_at', type: 'datetime', precision: 3, nullable: true, comment: '开始处理时间' })
  startedAt: Date | null;

  @Column({ name: 'finished_at', type: 'datetime', precision: 3, nullable: true, comment: '处理完成时间' })
  finishedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
