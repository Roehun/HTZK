import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog, AuditOperatorType } from './entities/audit-log.entity';

export interface AuditEntry {
  operatorId: string;
  /** 默认管理员，员工端操作与系统任务需显式传入 */
  operatorType?: AuditOperatorType;
  module: 'ORG' | 'QUESTION' | 'EXAM' | 'GRADING' | 'DOCUMENT' | 'SYSTEM';
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'PUBLISH' | 'UNPUBLISH' | 'GRADE' | 'REVISE' | 'GRANT' | 'EXPORT' | 'IMPORT';
  targetType: string;
  targetId: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  requestId?: string | null;
  result?: number;
}

/** 审计日志写入入口：只追加，业务侧不得提供修改/删除能力 */
@Injectable()
export class AuditService {
  constructor(@InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>) {}

  async record(entry: AuditEntry): Promise<void> {
    await this.logs.save(
      this.logs.create({
        operatorType: entry.operatorType ?? AuditOperatorType.ADMIN,
        operatorId: entry.operatorId,
        module: entry.module,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        beforeData: entry.before ?? null,
        afterData: entry.after ?? null,
        result: entry.result ?? 1,
        requestId: entry.requestId ?? null,
      }),
    );
  }
}
