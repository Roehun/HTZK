import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { SystemConfig } from './entities/system-config.entity';

/** 系统参数默认值：未写入数据库时按此口径运行（PRD 第 17 节默认开发口径） */
export const SYSTEM_CONFIG_DEFAULTS: Record<string, { value: string; description: string }> = {
  wrong_remove_correct_count: {
    value: '2',
    description: '错题连续答对多少次自动移出错题本，0 表示不自动移出',
  },
  document_max_file_mb: {
    value: '50',
    description: '公文单个文件大小上限（MB）',
  },
  document_allow_download_default: {
    value: '0',
    description: '新建公文默认是否允许下载：1允许 0仅预览',
  },
  exam_import_max_rows: {
    value: '500',
    description: '题目导入超过该行数转后台异步任务',
  },
};

/** 系统参数读取入口：配置与代码分离，缺省时回落到默认值 */
@Injectable()
export class SystemConfigService {
  constructor(@InjectRepository(SystemConfig) private readonly configs: Repository<SystemConfig>) {}

  async get(key: string): Promise<string> {
    const row = await this.configs.findOne({ where: { configKey: key } });
    return row?.configValue ?? SYSTEM_CONFIG_DEFAULTS[key]?.value ?? '';
  }

  async getNumber(key: string, fallback = 0): Promise<number> {
    const value = Number(await this.get(key));
    return Number.isFinite(value) ? value : fallback;
  }

  async list(): Promise<Array<{ configKey: string; configValue: string; description: string | null; updatedAt: Date | null }>> {
    const rows = await this.configs.find({ order: { configKey: 'ASC' } });
    const map = new Map(rows.map((row) => [row.configKey, row]));
    const keys = [...new Set([...Object.keys(SYSTEM_CONFIG_DEFAULTS), ...rows.map((row) => row.configKey)])];
    return keys.map((key) => {
      const row = map.get(key);
      return {
        configKey: key,
        configValue: row?.configValue ?? SYSTEM_CONFIG_DEFAULTS[key]?.value ?? '',
        description: row?.description ?? SYSTEM_CONFIG_DEFAULTS[key]?.description ?? null,
        updatedAt: row?.updatedAt ?? null,
      };
    });
  }

  /** 批量写入配置，返回实际更新的键 */
  async setMany(entries: Array<{ configKey: string; configValue: string }>, operatorId: string): Promise<string[]> {
    if (entries.length === 0) {
      return [];
    }
    const keys = entries.map((entry) => entry.configKey);
    const existing = await this.configs.find({ where: { configKey: In(keys) } });
    const map = new Map(existing.map((row) => [row.configKey, row]));

    for (const entry of entries) {
      const description = SYSTEM_CONFIG_DEFAULTS[entry.configKey]?.description ?? null;
      const row = map.get(entry.configKey);
      if (row) {
        row.configValue = entry.configValue;
        row.description = row.description ?? description;
        row.updatedBy = operatorId;
        await this.configs.save(row);
      } else {
        await this.configs.insert({
          configKey: entry.configKey,
          configValue: entry.configValue,
          description,
          updatedBy: operatorId,
        });
      }
    }
    return keys;
  }
}
