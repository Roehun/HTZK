import { createHash } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { extname } from 'node:path';
import { HttpStatus, Injectable } from '@nestjs/common';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { resolveStorageKey } from '../../config/storage.config';
import { SystemConfigService } from '../system/system-config.service';

/** 首期支持的文件类型（DOC-03）：PDF、Office 文档与常见图片 */
const MIME_BY_EXTENSION: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
};

export interface StoredFileInfo {
  storageKey: string;
  originalName: string;
  mimeType: string;
  fileSize: string;
  checksum: string;
}

/** 公文导入仅允许 Word 与 PDF */
export const IMPORT_ALLOWED_EXTENSIONS = ['.doc', '.docx', '.pdf'];

/**
 * 兼容 multipart 文件名按 latin1 解码导致的中文乱码：
 * 仅当字符串不含非 latin1 字符、且按 utf8 还原后不出现替换符时采用还原结果。
 */
export function decodeUploadName(name: string | undefined): string {
  const raw = name ?? '';
  if (!raw) {
    return '';
  }
  // eslint-disable-next-line no-control-regex
  if (/[^\u0000-\u00ff]/.test(raw)) {
    return raw;
  }
  const decoded = Buffer.from(raw, 'latin1').toString('utf8');
  return decoded.includes('\ufffd') ? raw : decoded;
}

/** 公文文件落盘与读取：校验扩展名、大小并计算摘要，存储路径不对外暴露 */
@Injectable()
export class DocumentStoreService {
  constructor(private readonly systemConfig: SystemConfigService) {}

  async validateAndDescribe(
    file: Express.Multer.File | undefined,
    allowedExtensions?: string[],
  ): Promise<StoredFileInfo> {
    if (!file) {
      throw new BizException(ErrorCode.PARAM_INVALID, '请选择要上传的公文文件');
    }
    const originalName = decodeUploadName(file.originalname);
    const ext = extname(originalName).toLowerCase();
    if (allowedExtensions && !allowedExtensions.includes(ext)) {
      throw new BizException(ErrorCode.PARAM_INVALID, '仅支持导入 Word 与 PDF 文件（.doc/.docx/.pdf）');
    }
    const mimeType = MIME_BY_EXTENSION[ext];
    if (!mimeType) {
      throw new BizException(
        ErrorCode.PARAM_INVALID,
        allowedExtensions
          ? '仅支持导入 Word 与 PDF 文件（.doc/.docx/.pdf）'
          : '仅支持 PDF、Word、Excel、PPT 与常见图片格式（jpg/png/gif/webp/bmp）',
      );
    }
    const maxSizeMb = await this.systemConfig.getNumber('document_max_file_mb', 50);
    if (file.size > maxSizeMb * 1024 * 1024) {
      throw new BizException(ErrorCode.PARAM_INVALID, `文件大小不能超过 ${maxSizeMb}MB`);
    }
    const checksum = await this.sha256(file.path);
    return {
      storageKey: `documents/${file.filename}`,
      originalName: originalName.slice(0, 300),
      mimeType,
      fileSize: String(file.size),
      checksum,
    };
  }

  resolvePath(storageKey: string): string {
    const path = resolveStorageKey(storageKey);
    try {
      statSync(path);
    } catch {
      throw new BizException(ErrorCode.NOT_FOUND, '文件不存在或已被清理', HttpStatus.NOT_FOUND);
    }
    return path;
  }

  createReadStream(storageKey: string) {
    return createReadStream(this.resolvePath(storageKey));
  }

  private sha256(path: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = createHash('sha256');
      const stream = createReadStream(path);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  }
}
