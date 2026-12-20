/** 分数统一保留两位小数，避免浮点误差写入 decimal 列后出现 0.30000000000000004 */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** 转成写入 decimal(8,2) 的字符串 */
export function toScore(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '0.00';
  }
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return '0.00';
  }
  return round2(num).toFixed(2);
}

/** 累加若干分数（接受字符串小数） */
export function sumScores(values: Array<number | string | null | undefined>): number {
  return round2(values.reduce<number>((total, item) => {
    if (item === null || item === undefined || item === '') {
      return total;
    }
    const num = typeof item === 'number' ? item : Number(item);
    return Number.isFinite(num) ? total + num : total;
  }, 0));
}

/** 是否合法分值：正数且不超过两位小数 */
export function isValidScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && Math.round(value * 100) === value * 100;
}
