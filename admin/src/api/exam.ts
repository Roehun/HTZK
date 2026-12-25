import { cleanParams, PageResult, request } from './client';

export interface ExamScopeItem {
  scopeType: number;
  targetId: string | null;
  targetName?: string | null;
  includeChildren?: number;
}

export interface ExamItem {
  id: string;
  name: string;
  description: string | null;
  paperId: string;
  paperName: string;
  questionCount: number;
  totalScore: number | string;
  needGrading: number;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  attemptLimit: number;
  passScore: number | string;
  shuffleQuestion: number;
  shuffleOption: number;
  scoreVisibleStrategy: number;
  analysisOpenType: number;
  analysisOpenAt: string | null;
  status: number;
  displayStatus: number;
  displayStatusText: string;
  publishedAt: string | null;
  closedAt: string | null;
  scopes: ExamScopeItem[];
  attemptCount: number;
  submittedCount: number;
  createdAt: string;
}

export interface ExamQuery {
  page?: number;
  pageSize?: number;
  keyword?: string;
  status?: number;
}

export interface ExamScopePayload {
  scopeType: number;
  targetId?: string;
  includeChildren?: number;
}

export interface ExamPayload {
  name: string;
  description?: string;
  paperId: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  attemptLimit?: number;
  passScore: number;
  shuffleQuestion?: number;
  shuffleOption?: number;
  scoreVisibleStrategy?: number;
  analysisOpenType?: number;
  analysisOpenAt?: string;
  scopes: ExamScopePayload[];
}

export interface AttemptItem {
  attemptId: string;
  attemptNo: number;
  employeeId: string;
  employeeNo: string;
  employeeName: string;
  departmentName: string | null;
  status: number;
  statusText: string;
  objectiveScore: number | string;
  subjectiveScore: number | string;
  totalScore: number | string;
  isPass: number | null;
  startedAt: string | null;
  submittedAt: string | null;
  durationSeconds: number | null;
  autoSubmitted: number;
}

export interface ExamStatistics {
  examId: string;
  examName: string;
  totalScore: number | string;
  passScore: number | string;
  expectedCount: number;
  attemptedCount: number;
  notAttemptedCount: number;
  submittedCount: number;
  gradingPendingCount: number;
  passedCount: number;
  passRate: number | string;
  averageScore: number | string;
  maxScore: number | string;
  minScore: number | string;
  distribution: Array<{ label: string; count: number }>;
}

export interface OptionDistributionItem {
  optionKey: string;
  content: string;
  count: number;
  rate: number | string;
}

export interface QuestionStatisticsItem {
  questionId: string;
  type: number;
  stem: string;
  maxScore: number | string;
  answeredCount: number;
  correctCount: number;
  correctRate: number | string;
  averageScore: number | string;
  optionDistribution: OptionDistributionItem[];
}

export interface GradingProgress {
  examId: string;
  examName: string;
  totalTasks: number;
  graded: number;
  pending: number;
  unassigned: number;
  percent: number | string;
  attemptCount: number;
  gradingAttemptCount: number;
  questions: Array<{ questionId: string; total: number; graded: number; pending: number; unassigned: number }>;
}

export interface GradeRevisionItem {
  id: string;
  questionId: string;
  originalScore: number | string;
  revisedScore: number | string;
  reason: string;
  operatorAdminId: string;
  createdAt: string;
}

export interface GradingTaskItem {
  id: string;
  examId: string;
  examName: string;
  questionId: string;
  attemptId: string;
  status: number;
  statusText: string;
  graderAdminId: string | null;
  graderName: string | null;
  assignedAt: string | null;
  submittedAt: string | null;
  deadlineAt: string | null;
  overdue: boolean;
}

export interface GradingTaskQuery {
  page?: number;
  pageSize?: number;
  examId?: string;
  status?: number;
  mine?: boolean;
  questionId?: string;
}

export interface GraderItem {
  id: string;
  account: string;
  name: string;
  roles: string[];
}

export interface GradingQuestion {
  questionId: string;
  type: number;
  stem: string;
  score: number | string;
  blankCount: number;
  options: Array<{ optionKey: string; content: string }>;
  standardAnswer: string | string[] | null;
  analysis: string | null;
  rubrics: Array<{ id: string; content: string; score: number | string; sortNo?: number }>;
}

export interface GradingRecord {
  totalScore: number | string;
  rubricScores: Array<{ rubric_id?: string; rubricId?: string; score: number | string }> | null;
  comment: string | null;
  submittedAt: string | null;
}

export interface GradingDetail {
  taskId: string;
  examId: string;
  examName: string;
  attemptId: string;
  status: number;
  statusText: string;
  deadlineAt: string | null;
  question: GradingQuestion;
  answer: unknown;
  maxScore: number | string;
  currentScore: number | string;
  gradingStatus: number;
  record: GradingRecord | null;
}

export interface GradePayload {
  rubricScores?: Array<{ rubricId: string; score: number }>;
  totalScore: number;
  comment?: string;
  draft?: boolean;
}

export const examApi = {
  list: (query: ExamQuery) =>
    request<PageResult<ExamItem>>({ url: '/admin/exams', method: 'GET', params: cleanParams(query as Record<string, unknown>) }),
  detail: (id: string) => request<ExamItem>({ url: `/admin/exams/${id}`, method: 'GET' }),
  create: (data: ExamPayload) => request<ExamItem>({ url: '/admin/exams', method: 'POST', data }),
  update: (id: string, data: Partial<ExamPayload>) => request<ExamItem>({ url: `/admin/exams/${id}`, method: 'PATCH', data }),
  remove: (id: string) => request({ url: `/admin/exams/${id}`, method: 'DELETE' }),
  publish: (id: string) => request<ExamItem>({ url: `/admin/exams/${id}/publish`, method: 'POST' }),
  close: (id: string) => request<{ exam: ExamItem; autoSubmitted: number }>({ url: `/admin/exams/${id}/close`, method: 'POST' }),
  attempts: (id: string, params: { page?: number; pageSize?: number }) =>
    request<PageResult<AttemptItem>>({ url: `/admin/exams/${id}/attempts`, method: 'GET', params: cleanParams(params) }),
  statistics: (id: string) => request<ExamStatistics>({ url: `/admin/exams/${id}/statistics`, method: 'GET' }),
  questionStatistics: (id: string) =>
    request<QuestionStatisticsItem[]>({ url: `/admin/exams/${id}/question-statistics`, method: 'GET' }),
  gradingProgress: (id: string) => request<GradingProgress>({ url: `/admin/exams/${id}/grading-progress`, method: 'GET' }),
  publishScores: (id: string) => request<{ published: number }>({ url: `/admin/exams/${id}/publish-scores`, method: 'POST' }),
  autoSubmit: (id: string) => request<{ submitted: number }>({ url: `/admin/exams/${id}/auto-submit`, method: 'POST' }),
  reviseScore: (attemptId: string, data: { questionId: string; revisedScore: number; reason: string }) =>
    request<{ attemptId: string; questionId: string; originalScore: number | string; revisedScore: number | string }>({
      url: `/admin/exams/attempts/${attemptId}/revise-score`,
      method: 'POST',
      data,
    }),
  revisions: (attemptId: string) =>
    request<GradeRevisionItem[]>({ url: `/admin/exams/attempts/${attemptId}/revisions`, method: 'GET' }),
};

export const gradingApi = {
  list: (query: GradingTaskQuery) =>
    request<PageResult<GradingTaskItem>>({
      url: '/admin/grading-tasks',
      method: 'GET',
      params: cleanParams(query as Record<string, unknown>),
    }),
  graders: () => request<GraderItem[]>({ url: '/admin/grading-tasks/graders', method: 'GET' }),
  assign: (data: { taskIds: string[]; graderAdminId: string }) =>
    request<{ assigned: number }>({ url: '/admin/grading-tasks/assign', method: 'POST', data }),
  detail: (id: string) => request<GradingDetail>({ url: `/admin/grading-tasks/${id}`, method: 'GET' }),
  grade: (id: string, data: GradePayload) =>
    request<{ taskId: string; status: number; statusText: string; draft: boolean }>({
      url: `/admin/grading-tasks/${id}/grade`,
      method: 'POST',
      data,
    }),
};