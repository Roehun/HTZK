import { mkdirSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

/** 私有文件根目录，默认位于 server/storage，可通过 UPLOAD_DIR 覆盖 */
export function uploadRoot(): string {
  const root = resolve(process.env.UPLOAD_DIR ?? 'storage');
  mkdirSync(root, { recursive: true });
  return root;
}

/** 导入文件目录，返回绝对路径 */
export function importUploadDir(): string {
  const dir = join(uploadRoot(), 'imports');
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** 导出文件目录 */
export function exportUploadDir(): string {
  const dir = join(uploadRoot(), 'exports');
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** 公文与附件目录 */
export function documentUploadDir(): string {
  const dir = join(uploadRoot(), 'documents');
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** storage_key 统一保存相对路径，读取时再拼接根目录，避免绝对路径入库 */
export function resolveStorageKey(storageKey: string): string {
  return join(uploadRoot(), storageKey);
}

export function isExcelFile(fileName: string): boolean {
  const ext = extname(fileName).toLowerCase();
  return ext === '.xlsx' || ext === '.xls';
}
