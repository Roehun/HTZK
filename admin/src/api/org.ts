import { cleanParams, PageResult, request, uploadFile } from './client';

export interface DepartmentNode {
  id: string;
  parentId: string;
  name: string;
  code: string;
  sortNo: number;
  status: number;
  employeeCount: number;
  activeEmployeeCount: number;
  children: DepartmentNode[];
}

export interface DepartmentPayload {
  name: string;
  code?: string;
  parentId?: string;
  sortNo?: number;
}

export interface EmployeeItem {
  id: string;
  employeeNo: string;
  name: string;
  phone: string;
  departmentId: string;
  departmentName: string | null;
  position: string | null;
  status: number;
  dataSource: string;
  syncedAt: string | null;
  remark: string | null;
  createdAt: string;
}

export interface EmployeeQuery {
  page?: number;
  pageSize?: number;
  keyword?: string;
  departmentId?: string;
  includeChildren?: boolean;
  status?: number;
  dataSource?: string;
}

export interface EmployeePayload {
  employeeNo: string;
  name: string;
  phone?: string;
  departmentId: string;
  position?: string;
  remark?: string;
  status?: number;
}

export interface ImportErrorRow {
  row: number;
  reason?: string;
  error?: string;
  field?: string;
}

export interface ImportPreviewResult {
  taskId: string;
  totalRows: number;
  validRows: number;
  failedRows: number;
  errorTotal?: number;
  errors: ImportErrorRow[];
}

export interface ImportConfirmResult {
  taskId: string;
  imported?: number;
  failed?: number;
  status?: number;
  errors?: ImportErrorRow[];
  async?: boolean;
  totalRows?: number;
}

export const orgApi = {
  departmentTree: () => request<DepartmentNode[]>({ url: '/admin/departments/tree', method: 'GET' }),
  createDepartment: (data: DepartmentPayload) => request({ url: '/admin/departments', method: 'POST', data }),
  updateDepartment: (id: string, data: Partial<DepartmentPayload>) =>
    request({ url: `/admin/departments/${id}`, method: 'PATCH', data }),
  setDepartmentStatus: (id: string, status: number) =>
    request({ url: `/admin/departments/${id}/status`, method: 'PATCH', data: { status } }),

  employeeList: (query: EmployeeQuery) =>
    request<PageResult<EmployeeItem>>({ url: '/admin/employees', method: 'GET', params: cleanParams(query as Record<string, unknown>) }),
  employeeDetail: (id: string) => request<EmployeeItem>({ url: `/admin/employees/${id}`, method: 'GET' }),
  createEmployee: (data: EmployeePayload) => request({ url: '/admin/employees', method: 'POST', data }),
  updateEmployee: (id: string, data: Partial<EmployeePayload>) =>
    request({ url: `/admin/employees/${id}`, method: 'PATCH', data }),
  setEmployeeStatus: (id: string, status: number) =>
    request({ url: `/admin/employees/${id}/status`, method: 'PATCH', data: { status } }),

  employeeImportPreview: (file: File) => uploadFile<ImportPreviewResult>('/admin/employees/import/preview', file, 'file'),
  employeeImportConfirm: (taskId: string) =>
    request<ImportConfirmResult>({ url: `/admin/employees/import/${taskId}/confirm`, method: 'POST' }),
};