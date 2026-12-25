import { cleanParams, PageResult, request } from './client';

export interface PaperItem {
  id: string;
  name: string;
  description: string | null;
  composeType: number;
  enabledTypes: number[];
  questionCount: number;
  totalScore: number | string;
  multiChoiceStrategy: number;
  blankIgnoreCase: number;
  status: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaperQuestionItem {
  questionId: string;
  type: number;
  stem: string;
  score: number | string;
  sortNo: number;
  status?: number;
  difficulty?: number;
}

export interface PaperDetail extends PaperItem {
  questions: PaperQuestionItem[];
}

export interface PaperQuery {
  page?: number;
  pageSize?: number;
  keyword?: string;
  status?: number;
}

export interface PaperBasePayload {
  name: string;
  description?: string;
  enabledTypes: number[];
  multiChoiceStrategy?: 1 | 2;
  blankIgnoreCase?: 0 | 1;
}

export interface PaperQuestionPayload {
  questionId: string;
  score: number;
}

export interface RandomRulePayload {
  categoryId?: string;
  type?: number;
  difficulty?: number;
  count: number;
  score: number;
}

export interface RandomPreviewResult {
  questions: PaperQuestionItem[];
  totalScore: number | string;
}

export const paperApi = {
  list: (query: PaperQuery) =>
    request<PageResult<PaperItem>>({ url: '/admin/papers', method: 'GET', params: cleanParams(query as Record<string, unknown>) }),
  detail: (id: string) => request<PaperDetail>({ url: `/admin/papers/${id}`, method: 'GET' }),
  createManual: (data: PaperBasePayload & { questions: PaperQuestionPayload[] }) =>
    request<PaperDetail>({ url: '/admin/papers', method: 'POST', data }),
  createRandom: (data: PaperBasePayload & { rules: RandomRulePayload[] }) =>
    request<PaperDetail>({ url: '/admin/papers/random', method: 'POST', data }),
  previewRandom: (data: PaperBasePayload & { rules: RandomRulePayload[] }) =>
    request<RandomPreviewResult>({ url: '/admin/papers/random/preview', method: 'POST', data }),
  update: (id: string, data: Partial<PaperBasePayload> & { questions?: PaperQuestionPayload[] }) =>
    request<PaperDetail>({ url: `/admin/papers/${id}`, method: 'PATCH', data }),
  setStatus: (id: string, status: number) =>
    request({ url: `/admin/papers/${id}/status`, method: 'PATCH', data: { status } }),
  remove: (id: string) => request({ url: `/admin/papers/${id}`, method: 'DELETE' }),
};