import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** 考试状态：1草稿 2已发布 3已结束 4已关闭 */
export enum ExamStatus {
  DRAFT = 1,
  PUBLISHED = 2,
  FINISHED = 3,
  CLOSED = 4,
}

@Entity('exam', { comment: '正式考试' })
@Index('idx_status_time', ['status', 'startAt'])
@Index('idx_paper', ['paperId'])
export class Exam {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ type: 'varchar', length: 200, comment: '考试名称' })
  name: string;

  @Column({ type: 'text', nullable: true, comment: '考试说明' })
  description: string | null;

  @Column({ name: 'paper_id', type: 'bigint', unsigned: true, comment: '试卷ID' })
  paperId: string;

  @Column({ name: 'paper_snapshot_id', type: 'bigint', unsigned: true, comment: '发布时锁定的试卷快照ID' })
  paperSnapshotId: string;

  @Column({ name: 'start_at', type: 'datetime', precision: 3, comment: '开考时间' })
  startAt: Date;

  @Column({ name: 'end_at', type: 'datetime', precision: 3, comment: '结束时间' })
  endAt: Date;

  @Column({ name: 'duration_minutes', type: 'int', comment: '考试时长（分钟）' })
  durationMinutes: number;

  @Column({ name: 'attempt_limit', type: 'smallint', unsigned: true, default: 1, comment: '允许作答次数' })
  attemptLimit: number;

  @Column({ name: 'pass_score', type: 'decimal', precision: 8, scale: 2, comment: '及格分' })
  passScore: string;

  @Column({ name: 'shuffle_question', type: 'tinyint', unsigned: true, default: 0, comment: '题目乱序：1是 0否' })
  shuffleQuestion: number;

  @Column({ name: 'shuffle_option', type: 'tinyint', unsigned: true, default: 0, comment: '选项乱序：1是 0否' })
  shuffleOption: number;

  @Column({ name: 'score_visible_strategy', type: 'tinyint', unsigned: true, default: 1, comment: '成绩展示策略：1交卷显示客观分 2发布后显示总分' })
  scoreVisibleStrategy: number;

  @Column({ name: 'analysis_open_type', type: 'tinyint', unsigned: true, default: 1, comment: '解析开放方式：1考试结束后 2成绩发布后 3指定时间' })
  analysisOpenType: number;

  @Column({ name: 'analysis_open_at', type: 'datetime', precision: 3, nullable: true, comment: '指定开放解析时间' })
  analysisOpenAt: Date | null;

  @Column({ name: 'need_grading', type: 'tinyint', unsigned: true, default: 0, comment: '是否含主观题，需人工阅卷：1是 0否' })
  needGrading: number;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1草稿 2已发布 3已结束 4已关闭' })
  status: ExamStatus;

  @Column({ name: 'published_at', type: 'datetime', precision: 3, nullable: true, comment: '发布时间' })
  publishedAt: Date | null;

  @Column({ name: 'closed_at', type: 'datetime', precision: 3, nullable: true, comment: '强制关闭时间' })
  closedAt: Date | null;

  @Column({ name: 'created_by', type: 'bigint', unsigned: true, nullable: true, comment: '创建人' })
  createdBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
