import { cleanParams, PageResult, request, uploadFile } from './client';
import { ImportConfirmResult, ImportErrorRow, ImportPreviewResult } from './org';

export interface QuestionCategoryNode {
  id: string;
  parentId: string;
  name: string;
  sortNo: number;
  status: number;
  questionCount: number;
  enabledQuestionCount: number;
  children: QuestionCategoryNode[];
}

export interface QuestionCategoryPayload {
  name: string;
  parentId?: string;
  sortNo?: number;
}

export interface QuestionOption {
  optionKey: string;
  content: string;
  isCorrect: number;
  sortNo?: number;
}

export interface QuestionBlankAnswer {
  blankIndex: number;
  acceptableAnswers: string[];
  score?: number;
  caseSensitive?: number;
}

export interface QuestionRubric {
  id?: string;
  content: string;
  score: number;
  sortNo: number;
}

export interface QuestionItem {
  id: string;
  categoryId: string;
  categoryName: string;
  type: number;
  stem: string;
  difficulty: number;
  standardAnswer: string | string[] | null;
  analysis: string | null;
  blankCount: number;
  scoreSuggest: number | null;
  sortNo: number;
  status: number;
  source: string;
  options: QuestionOption[];
  blankAnswers: QuestionBlankAnswer[];
  rubrics: QuestionRubric[];
  createdAt: string;
  updatedAt: string;
}

export interface QuestionQuery {
  page?: number;
  pageSize?: number;
  categoryId?: string;
  type?: number;
  difficulty?: number;
  status?: number;
  keyword?: string;
  includeChildren?: boolean;
}

export interface QuestionPayload {
  categoryId: string;
  type: number;
  stem: string;
  difficulty: number;
  standardAnswer?: string | string[] | null;
  analysis?: string;
  options?: Array<{ optionKey: string; content: string; isCorrect: number }>;
  blankAnswers?: Array<{ blankIndex: number; acceptableAnswers: string[]; caseSensitive: number }>;
  rubrics?: Array<{ content: string; score: number; sortNo: number }>;
  scoreSuggest?: number;
  sortNo?: number;
  status?: number;
}

export type QuestionImportPreview = ImportPreviewResult;
export type QuestionImportConfirm = ImportConfirmResult;
export type { ImportErrorRow };

export const questionApi = {
  categoryTree: () => request<QuestionCategoryNode[]>({ url: '/admin/question-categories/tree', method: 'GET' }),
  createCategory: (data: QuestionCategoryPayload) => request({ url: '/admin/question-categories', method: 'POST', data }),
  updateCategory: (id: string, data: Partial<QuestionCategoryPayload>) =>
    request({ url: `/admin/question-categories/${id}`, method: 'PATCH', data }),
  setCategoryStatus: (id: string, status: number) =>
    request({ url: `/admin/question-categories/${id}/status`, method: 'PATCH', data: { status } }),
  deleteCategory: (id: string) => request({ url: `/admin/question-categories/${id}`, method: 'DELETE' }),

  list: (query: QuestionQuery) =>
    request<PageResult<QuestionItem>>({ url: '/admin/questions', method: 'GET', params: cleanParams(query as Record<string, unknown>) }),
  detail: (id: string) => request<QuestionItem>({ url: `/admin/questions/${id}`, method: 'GET' }),
  create: (data: QuestionPayload) => request({ url: '/admin/questions', method: 'POST', data }),
  update: (id: string, data: Partial<QuestionPayload>) => request({ url: `/admin/questions/${id}`, method: 'PATCH', data }),
  setStatus: (id: string, status: number) =>
    request({ url: `/admin/questions/${id}/status`, method: 'PATCH', data: { status } }),
  remove: (id: string) => request({ url: `/admin/questions/${id}`, method: 'DELETE' }),

  importPreview: (file: File) => uploadFile<QuestionImportPreview>('/admin/questions/import/preview', file, 'file'),
  importConfirm: (taskId: string) =>
    request<QuestionImportConfirm>({ url: `/admin/questions/import/${taskId}/confirm`, method: 'POST' }),
};