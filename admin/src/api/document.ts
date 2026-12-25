import { cleanParams, PageResult, request, uploadFile } from './client';

export interface DocumentCategoryItem {
  id: string;
  name: string;
  sortNo: number;
  status: number;
  documentCount?: number;
  publishedCount?: number;
}

export interface DocumentFileItem {
  id: string;
  version: number;
  originalName: string;
  mimeType: string;
  fileSize: number | string;
  checksum?: string;
  isCurrent: number;
  createdAt: string;
}

export interface DocumentGrantItem {
  scopeType: number;
  scopeTypeText?: string;
  targetId: string | null;
  targetName?: string | null;
  includeChildren?: number;
}

export interface DocumentItem {
  id: string;
  categoryId: string;
  categoryName: string;
  title: string;
  docNo: string | null;
  issuer: string | null;
  publishDate: string | null;
  keywords: string | null;
  summary: string | null;
  status: number;
  statusText: string;
  allowDownload: number;
  isTop: number;
  publishAt: string | null;
  expireAt: string | null;
  readCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentItem {
  files: DocumentFileItem[];
  grants: DocumentGrantItem[];
}

export interface DocumentQuery {
  page?: number;
  pageSize?: number;
  keyword?: string;
  categoryId?: string;
  status?: number;
}

export interface DocumentCategoryPayload {
  name: string;
  sortNo?: number;
}

export interface DocumentPayload {
  categoryId: string;
  title: string;
  docNo?: string;
  issuer?: string;
  publishDate?: string;
  keywords?: string;
  summary?: string;
  allowDownload?: number;
  isTop?: number;
  publishAt?: string;
  expireAt?: string;
}

export interface DocumentGrantPayload {
  scopeType: number;
  targetId?: string;
  includeChildren?: number;
}

export interface DocumentReadDetailItem {
  id: string;
  employeeId: string;
  employeeNo: string;
  employeeName: string;
  departmentName: string | null;
  result: number;
  openedAt: string;
  durationSeconds: number | null;
  clientInfo: string | null;
}

export interface GrantOptionDepartment {
  id: string;
  parentId: string | null;
  name: string;
  status: number;
}

export interface GrantOptionEmployee {
  id: string;
  employeeNo: string;
  name: string;
  departmentId: string | null;
}

export interface DocumentGrantOptions {
  departments: GrantOptionDepartment[];
  employees: GrantOptionEmployee[];
}

export interface DocumentUploadResult {
  fileId: string;
  version: number;
  originalName: string;
  mimeType: string;
}

export interface DocumentImportItem {
  fileName: string;
  success: boolean;
  documentId?: string;
  title?: string;
  status?: number;
  statusText?: string;
  message?: string;
}

export interface DocumentImportResult {
  total: number;
  successCount: number;
  failedCount: number;
  items: DocumentImportItem[];
}

export interface DocumentReadStatistics {
  documentId: string;
  title: string;
  authorizedCount: number;
  readEmployeeCount: number;
  unreadEmployeeCount: number;
  totalOpenCount: number;
  details: PageResult<DocumentReadDetailItem>;
}

export const documentApi = {
  categoryList: () => request<DocumentCategoryItem[]>({ url: '/admin/document-categories', method: 'GET' }),
  createCategory: (data: DocumentCategoryPayload) =>
    request<DocumentCategoryItem>({ url: '/admin/document-categories', method: 'POST', data }),
  updateCategory: (id: string, data: Partial<DocumentCategoryPayload>) =>
    request({ url: `/admin/document-categories/${id}`, method: 'PATCH', data }),
  setCategoryStatus: (id: string, status: number) =>
    request({ url: `/admin/document-categories/${id}/status`, method: 'PATCH', data: { status } }),
  deleteCategory: (id: string) => request({ url: `/admin/document-categories/${id}`, method: 'DELETE' }),

  list: (query: DocumentQuery) =>
    request<PageResult<DocumentItem>>({
      url: '/admin/documents',
      method: 'GET',
      params: cleanParams(query as Record<string, unknown>),
    }),
  detail: (id: string) => request<DocumentDetail>({ url: `/admin/documents/${id}`, method: 'GET' }),
  create: (data: DocumentPayload) => request<DocumentDetail>({ url: '/admin/documents', method: 'POST', data }),
  update: (id: string, data: Partial<DocumentPayload>) =>
    request<DocumentDetail>({ url: `/admin/documents/${id}`, method: 'PATCH', data }),
  remove: (id: string) => request({ url: `/admin/documents/${id}`, method: 'DELETE' }),
  importDocuments: (data: FormData) =>
    request<DocumentImportResult>({ url: '/admin/documents/import', method: 'POST', data, timeout: 300000 }),

  grantOptions: (keyword?: string) =>
    request<DocumentGrantOptions>({
      url: '/admin/documents/grant-options',
      method: 'GET',
      params: cleanParams({ keyword }),
    }),

  uploadFile: (id: string, file: File) =>
    uploadFile<DocumentUploadResult>(`/admin/documents/${id}/files`, file, 'file'),
  setGrants: (id: string, grants: DocumentGrantPayload[]) =>
    request({ url: `/admin/documents/${id}/grants`, method: 'PUT', data: { grants } }),
  publish: (id: string, data: { publishAt?: string; expireAt?: string }) =>
    request<DocumentDetail>({ url: `/admin/documents/${id}/publish`, method: 'POST', data }),
  unpublish: (id: string) => request<DocumentDetail>({ url: `/admin/documents/${id}/unpublish`, method: 'POST' }),
  readStatistics: (id: string, params: { page?: number; pageSize?: number }) =>
    request<DocumentReadStatistics>({
      url: `/admin/documents/${id}/read-statistics`,
      method: 'GET',
      params: cleanParams(params),
    }),
};