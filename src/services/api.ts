import { apiBase, request, getToken } from './request'
import type {
  AttemptDetail,
  AttemptResult,
  DocCategory,
  DocDetail,
  DocItem,
  ExamIntro,
  ExamItem,
  FavoriteItem,
  MyResultItem,
  PageResult,
  PracticeAnswerResult,
  PracticeCategory,
  PracticePaperItem,
  PracticeProgressItem,
  PracticeSession,
  PreviewTicket,
  ProfileStats,
  EmployeeProfile,
  WrongQuestionItem
} from './types'

/** 员工端接口清单：页面只调用这里的方法，便于统一维护接口契约 */
export const api = {
  // ===== 认证 =====
  wechatLogin: (code: string) =>
    request<{ bound: boolean, token?: string, ticket?: string, expiresIn?: number, profile?: EmployeeProfile }>({
      url: '/employee/auth/wechat-login',
      method: 'POST',
      data: { code },
      skipAuth: true
    }),
  bindEmployee: (data: { ticket: string, employeeNo: string, name: string }) =>
    request<{ token: string, expiresIn: number, profile: EmployeeProfile }>({
      url: '/employee/auth/bind',
      method: 'POST',
      data,
      skipAuth: true
    }),
  profile: () => request<EmployeeProfile>({ url: '/employee/auth/me' }),

  // ===== 个人中心 =====
  myProfile: () => request<EmployeeProfile>({ url: '/employee/me' }),
  myStats: () => request<ProfileStats>({ url: '/employee/me/stats' }),

  // ===== 考试 =====
  myExams: (page = 1, pageSize = 20) =>
    request<PageResult<ExamItem>>({ url: `/employee/exams?page=${page}&pageSize=${pageSize}` }),
  examIntro: (examId: string) => request<ExamIntro>({ url: `/employee/exams/${examId}` }),
  enterExam: (examId: string) =>
    request<AttemptDetail>({ url: `/employee/exams/${examId}/attempts`, method: 'POST' }),
  myResults: (page = 1, pageSize = 20) =>
    request<PageResult<MyResultItem>>({ url: `/employee/attempts?page=${page}&pageSize=${pageSize}` }),
  attemptDetail: (attemptId: string) => request<AttemptDetail>({ url: `/employee/attempts/${attemptId}` }),
  saveAnswers: (attemptId: string, answers: Array<{ questionId: string, answer: unknown }>) =>
    request<{ savedAt: string, savedCount: number }>({
      url: `/employee/attempts/${attemptId}/answers`,
      method: 'PATCH',
      data: { answers },
      silent: true
    }),
  submitAttempt: (attemptId: string) =>
    request<{
      attemptId: string
      status: number
      statusText: string
      alreadySubmitted: boolean
      objectiveScore: string
      needGrading?: boolean
    }>({
      url: `/employee/attempts/${attemptId}/submit`,
      method: 'POST'
    }),
  attemptResult: (attemptId: string) => request<AttemptResult>({ url: `/employee/attempts/${attemptId}/result` }),

  // ===== 练习 =====
  practiceCategories: () =>
    request<{ totalQuestions: number, items: PracticeCategory[] }>({ url: '/employee/practice/categories' }),
  practicePapers: () => request<{ items: PracticePaperItem[] }>({ url: '/employee/practice/papers' }),
  practiceProgress: () => request<PracticeProgressItem[]>({ url: '/employee/practice/progress' }),
  createPractice: (data: { mode: number, categoryId?: string, paperId?: string, difficulty?: number, count?: number, includeChildren?: boolean }) =>
    request<PracticeSession>({ url: '/employee/practice/sessions', method: 'POST', data }),
  practiceSession: (sessionId: string) => request<PracticeSession>({ url: `/employee/practice/sessions/${sessionId}` }),
  answerPractice: (sessionId: string, questionId: string, answer: unknown) =>
    request<PracticeAnswerResult>({
      url: `/employee/practice/sessions/${sessionId}/answers`,
      method: 'PUT',
      data: { questionId, answer }
    }),
  submitPractice: (sessionId: string, answers: Array<{ questionId: string, answer: unknown }>) =>
    request<PracticeSession>({
      url: `/employee/practice/sessions/${sessionId}/submit`,
      method: 'POST',
      data: { answers }
    }),
  wrongQuestions: (page = 1, pageSize = 20) =>
    request<PageResult<WrongQuestionItem>>({ url: `/employee/wrong-questions?page=${page}&pageSize=${pageSize}` }),
  masterWrong: (questionId: string) =>
    request<{ questionId: string, mastered: boolean }>({
      url: `/employee/wrong-questions/${questionId}/master`,
      method: 'PATCH'
    }),
  favorites: (page = 1, pageSize = 20) =>
    request<PageResult<FavoriteItem>>({ url: `/employee/favorites?page=${page}&pageSize=${pageSize}` }),
  addFavorite: (questionId: string, source = 'PRACTICE') =>
    request<{ questionId: string, favorited: boolean }>({
      url: `/employee/favorites/${questionId}`,
      method: 'POST',
      data: { source }
    }),
  removeFavorite: (questionId: string) =>
    request<{ questionId: string, favorited: boolean }>({
      url: `/employee/favorites/${questionId}`,
      method: 'DELETE'
    }),

  // ===== 公文 =====
  docCategories: () => request<DocCategory[]>({ url: '/employee/documents/categories' }),
  documents: (params: { page?: number, pageSize?: number, keyword?: string, categoryId?: string, readStatus?: number, startDate?: string, endDate?: string, favorited?: number }) => {
    const parts = [
      `page=${params.page ?? 1}`,
      `pageSize=${params.pageSize ?? 20}`
    ]
    if (params.keyword) parts.push(`keyword=${encodeURIComponent(params.keyword)}`)
    if (params.categoryId) parts.push(`categoryId=${params.categoryId}`)
    if (params.readStatus !== undefined) parts.push(`readStatus=${params.readStatus}`)
    if (params.startDate) parts.push(`startDate=${encodeURIComponent(params.startDate)}`)
    if (params.endDate) parts.push(`endDate=${encodeURIComponent(params.endDate)}`)
    if (params.favorited !== undefined) parts.push(`favorited=${params.favorited}`)
    return request<PageResult<DocItem>>({ url: `/employee/documents?${parts.join('&')}` })
  },
  addDocFavorite: (documentId: string) =>
    request<{ documentId: string, favorited: boolean }>({
      url: `/employee/documents/${documentId}/favorite`,
      method: 'POST'
    }),
  removeDocFavorite: (documentId: string) =>
    request<{ documentId: string, favorited: boolean }>({
      url: `/employee/documents/${documentId}/favorite`,
      method: 'DELETE'
    }),
  documentDetail: (documentId: string) => request<DocDetail>({ url: `/employee/documents/${documentId}` }),
  previewTicket: (documentId: string, forDownload = false) =>
    request<PreviewTicket>({
      url: `/employee/documents/${documentId}/${forDownload ? 'download-ticket' : 'preview-ticket'}`,
      method: 'POST'
    }),
  logDocumentRead: (documentId: string, data: { result: number, documentFileId?: string, durationSeconds?: number, clientInfo?: string }) =>
    request<{ recorded: boolean }>({
      url: `/employee/documents/${documentId}/read-logs`,
      method: 'POST',
      data,
      silent: true
    }),

  /** 预览地址：短时效凭证直接拼在文件流接口后 */
  fileUrl: (token: string) => `${apiBase()}/files/documents/${token}`,

  hasToken: () => Boolean(getToken())
}

export type Api = typeof api
