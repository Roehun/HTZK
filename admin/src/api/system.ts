import { cleanParams, PageResult, request } from './client';

export interface DashboardCharts {
  trend: {
    labels: string[];
    submissions: number[];
    documentReads: number[];
  };
  questionTypes: Array<{ type: number; count: number }>;
  departments: Array<{ name: string; count: number }>;
  attemptStatuses: Array<{ status: number; count: number }>;
}

export interface DashboardData {
  employeeCount: number;
  departmentCount: number;
  questionCount: number;
  paperCount: number;
  ongoingExamCount: number;
  publishedDocumentCount: number;
  pendingGradingTaskCount: number;
  pendingGradingAttemptCount: number;
  todaySubmissionCount: number;
  todayDocumentReadCount: number;
  serverTime: string;
  charts: DashboardCharts;
}

export interface AdminItem {
  id: string;
  account: string;
  name: string;
  phone: string | null;
  status: number;
  mustChangePassword: number;
  roles: string[];
  lastLoginAt: string | null;
  createdAt: string;
}

export interface RoleItem {
  id: string;
  code: string;
  name: string;
  remark: string | null;
}

export interface SystemConfigItem {
  configKey: string;
  configValue: string;
  description: string | null;
  updatedAt?: string | null;
}

export interface AuditLogItem {
  id: string;
  operatorType: number;
  operatorId: string | null;
  module: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  beforeData: unknown;
  afterData: unknown;
  result: number;
  requestId: string | null;
  ip: string | null;
  createdAt: string;
}

export interface LoginLogItem {
  id: string;
  adminUserId: string | null;
  account: string;
  result: number;
  failReason: string | null;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface ImportTaskItem {
  id: string;
  taskType: number;
  taskTypeText: string;
  fileName: string;
  status: number;
  totalRows: number;
  successRows: number;
  failedRows: number;
  errorTotal: number;
  createdAt: string;
  finishedAt: string | null;
}

export interface ImportTaskDetail extends ImportTaskItem {
  errorSummary: {
    errorTotal?: number;
    validRows?: number;
    errors?: Array<{ row: number; reason?: string; error?: string; field?: string }>;
  } | null;
  startedAt: string | null;
}

export interface ExportTaskItem {
  id: string;
  exportType: number;
  status: number;
  rowCount: number;
  params: unknown;
  downloadable: boolean;
  createdAt: string;
  finishedAt: string | null;
}

export interface LogQuery {
  page?: number;
  pageSize?: number;
  module?: string;
  action?: string;
  result?: number;
  keyword?: string;
  startAt?: string;
  endAt?: string;
}

export interface ImportTaskQuery {
  page?: number;
  pageSize?: number;
  taskType?: number;
  status?: number;
}

export interface ExportTaskQuery {
  page?: number;
  pageSize?: number;
  exportType?: number;
}

export const systemApi = {
  dashboard: () => request<DashboardData>({ url: '/admin/dashboard', method: 'GET' }),

  adminList: (query: { page?: number; pageSize?: number; keyword?: string; status?: number }) =>
    request<PageResult<AdminItem>>({ url: '/admin/admins', method: 'GET', params: cleanParams(query) }),
  createAdmin: (data: { account: string; password: string; name: string; phone?: string; roles: string[] }) =>
    request({ url: '/admin/admins', method: 'POST', data }),
  updateAdmin: (id: string, data: { name?: string; phone?: string; roles?: string[] }) =>
    request({ url: `/admin/admins/${id}`, method: 'PATCH', data }),
  setAdminStatus: (id: string, status: number) =>
    request({ url: `/admin/admins/${id}/status`, method: 'PATCH', data: { status } }),
  resetAdminPassword: (id: string, password: string) =>
    request({ url: `/admin/admins/${id}/reset-password`, method: 'POST', data: { password } }),

  roleList: () => request<RoleItem[]>({ url: '/admin/roles', method: 'GET' }),

  configList: () => request<SystemConfigItem[]>({ url: '/admin/system-configs', method: 'GET' }),
  updateConfigs: (items: Array<{ configKey: string; configValue: string }>) =>
    request<{ updated: string[] }>({ url: '/admin/system-configs', method: 'PATCH', data: { items } }),

  auditLogs: (query: LogQuery) =>
    request<PageResult<AuditLogItem>>({ url: '/admin/audit-logs', method: 'GET', params: cleanParams(query as Record<string, unknown>) }),
  loginLogs: (query: LogQuery) =>
    request<PageResult<LoginLogItem>>({ url: '/admin/login-logs', method: 'GET', params: cleanParams(query as Record<string, unknown>) }),

  importTasks: (query: ImportTaskQuery) =>
    request<PageResult<ImportTaskItem>>({
      url: '/admin/import-tasks',
      method: 'GET',
      params: cleanParams(query as Record<string, unknown>),
    }),
  importTaskDetail: (id: string) => request<ImportTaskDetail>({ url: `/admin/import-tasks/${id}`, method: 'GET' }),
  exportTasks: (query: ExportTaskQuery) =>
    request<PageResult<ExportTaskItem>>({
      url: '/admin/export-tasks',
      method: 'GET',
      params: cleanParams(query as Record<string, unknown>),
    }),
};