import dayjs from 'dayjs';

export const ROLE_LABELS: Record<string, string> = {
  SYSTEM_ADMIN: '系统管理员',
  EXAM_ADMIN: '考试管理员',
  DOC_ADMIN: '公文管理员',
  GRADER: '阅卷员',
};

export function roleLabel(code: string): string {
  return ROLE_LABELS[code] ?? code;
}

export function formatDateTime(value?: string | Date | null): string {
  if (!value) {
    return '-';
  }
  const d = dayjs(value);
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : String(value);
}

export function formatDate(value?: string | Date | null): string {
  if (!value) {
    return '-';
  }
  const d = dayjs(value);
  return d.isValid() ? d.format('YYYY-MM-DD') : String(value);
}

export function formatFileSize(value?: string | number | null): string {
  const size = Number(value ?? 0);
  if (!Number.isFinite(size) || size <= 0) {
    return '0 B';
  }
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${(size / 1024 / 1024).toFixed(2)} MB`;
}

export function formatDuration(seconds?: number | null): string {
  if (seconds === undefined || seconds === null) {
    return '-';
  }
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}小时${m}分${s}秒`;
  }
  if (m > 0) {
    return `${m}分${s}秒`;
  }
  return `${s}秒`;
}

export function toJsonText(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '-';
  }
  if (typeof value === 'string') {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function formatAnswer(answer: unknown): string {
  if (answer === null || answer === undefined || answer === '') {
    return '未作答';
  }
  if (Array.isArray(answer)) {
    return answer.map((item) => String(item)).join('、');
  }
  if (typeof answer === 'object') {
    return JSON.stringify(answer);
  }
  return String(answer);
}

/** 题型 */
export const QUESTION_TYPE_OPTIONS = [
  { value: 1, label: '单选题' },
  { value: 2, label: '多选题' },
  { value: 3, label: '判断题' },
  { value: 4, label: '填空题' },
  { value: 5, label: '问答题' },
];

export const QUESTION_TYPE_LABELS: Record<number, string> = {
  1: '单选题',
  2: '多选题',
  3: '判断题',
  4: '填空题',
  5: '问答题',
};

export const DIFFICULTY_OPTIONS = [
  { value: 1, label: '易' },
  { value: 2, label: '中' },
  { value: 3, label: '难' },
];

export const DIFFICULTY_LABELS: Record<number, string> = { 1: '易', 2: '中', 3: '难' };

export const ENABLE_STATUS_OPTIONS = [
  { value: 1, label: '启用' },
  { value: 0, label: '停用' },
];

export const ENABLE_STATUS_LABELS: Record<number, string> = { 1: '启用', 0: '停用' };

export const PAPER_STATUS_LABELS: Record<number, string> = { 1: '草稿', 2: '已发布', 3: '停用' };

export const PAPER_STATUS_OPTIONS = [
  { value: 1, label: '草稿' },
  { value: 2, label: '已发布' },
  { value: 3, label: '停用' },
];

export const EXAM_STATUS_LABELS: Record<number, string> = { 1: '草稿', 2: '已发布', 3: '已结束', 4: '已关闭' };

export const EXAM_STATUS_OPTIONS = [
  { value: 1, label: '草稿' },
  { value: 2, label: '已发布' },
  { value: 3, label: '已结束' },
  { value: 4, label: '已关闭' },
];

export function examStatusColor(displayStatusText?: string): string {
  switch (displayStatusText) {
    case '已发布':
      return 'blue';
    case '进行中':
      return 'green';
    case '已结束':
      return 'orange';
    case '已关闭':
      return 'red';
    default:
      return 'default';
  }
}

export const ATTEMPT_STATUS_LABELS: Record<number, string> = {
  1: '进行中',
  2: '待阅卷',
  3: '阅卷中',
  4: '已出分',
  5: '已发布',
  6: '已作废',
};

export const GRADING_TASK_STATUS_LABELS: Record<number, string> = {
  1: '待分配',
  2: '待阅卷',
  3: '已阅卷',
  4: '已作废',
};

export const GRADING_TASK_STATUS_OPTIONS = [
  { value: 1, label: '待分配' },
  { value: 2, label: '待阅卷' },
  { value: 3, label: '已阅卷' },
  { value: 4, label: '已作废' },
];

export function gradingTaskStatusColor(status: number): string {
  switch (status) {
    case 1:
      return 'orange';
    case 2:
      return 'blue';
    case 3:
      return 'green';
    case 4:
      return 'default';
    default:
      return 'default';
  }
}

export const DOCUMENT_STATUS_LABELS: Record<number, string> = {
  1: '草稿',
  2: '已发布',
  3: '已下架',
  4: '已过期',
};

export const DOCUMENT_STATUS_OPTIONS = [
  { value: 1, label: '草稿' },
  { value: 2, label: '已发布' },
  { value: 3, label: '已下架' },
  { value: 4, label: '已过期' },
];

export function documentStatusColor(status: number): string {
  switch (status) {
    case 2:
      return 'green';
    case 1:
      return 'default';
    case 3:
      return 'orange';
    case 4:
      return 'red';
    default:
      return 'default';
  }
}

export const SCOPE_TYPE_OPTIONS = [
  { value: 1, label: '全体员工' },
  { value: 2, label: '指定部门' },
  { value: 3, label: '指定员工' },
];

export const SCOPE_TYPE_LABELS: Record<number, string> = { 1: '全体员工', 2: '指定部门', 3: '指定员工' };

export const ANALYSE_OPEN_TYPE_OPTIONS = [
  { value: 1, label: '考试结束后' },
  { value: 2, label: '成绩发布后' },
  { value: 3, label: '指定时间' },
];

export const IMPORT_TYPE_OPTIONS = [
  { value: 1, label: '员工导入' },
  { value: 2, label: '题目导入' },
];

export const IMPORT_TYPE_LABELS: Record<number, string> = { 1: '员工导入', 2: '题目导入' };

export const IMPORT_STATUS_LABELS: Record<number, string> = {
  1: '待处理',
  2: '校验中',
  3: '已校验',
  4: '导入中',
  5: '成功',
  6: '部分失败',
  7: '失败',
};

export const IMPORT_STATUS_OPTIONS = Object.entries(IMPORT_STATUS_LABELS).map(([value, label]) => ({
  value: Number(value),
  label,
}));

export const EXPORT_TYPE_OPTIONS = [
  { value: 1, label: '考试成绩' },
  { value: 2, label: '题目统计' },
  { value: 3, label: '公文阅读' },
  { value: 4, label: '员工列表' },
];

export const EXPORT_TYPE_LABELS: Record<number, string> = {
  1: '考试成绩',
  2: '题目统计',
  3: '公文阅读',
  4: '员工列表',
};

export const EXPORT_STATUS_LABELS: Record<number, string> = {
  1: '排队中',
  2: '生成中',
  3: '已完成',
  4: '失败',
  5: '已过期',
};

export const DATA_SOURCE_LABELS: Record<string, string> = {
  MANUAL: '手工录入',
  IMPORT: '批量导入',
  WECHAT: '员工自助',
  SYNC: '同步',
};

export function statusTagColor(status: number): string {
  return status === 1 ? 'green' : 'default';
}