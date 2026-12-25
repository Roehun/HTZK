/** 接口返回结构：与 server 端 View 保持一致，页面只消费这里定义的类型 */
export interface PageResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface EmployeeProfile {
  id: string
  employeeNo: string
  name: string
  phone: string
  phoneMasked?: string
  departmentId: string
  departmentName: string | null
  position: string | null
  dataSource: string
  syncedAt: string | null
}

export interface ProfileStats {
  examAttemptCount: number
  publishedCount: number
  passedCount: number
  averageScore: number | null
  pendingGradingCount: number
  readDocumentCount: number
  wrongQuestionCount: number
  favoriteCount: number
}

export interface ExamItem {
  id: string
  name: string
  description: string | null
  questionCount: number
  totalScore: string
  passScore: string
  durationMinutes: number
  attemptLimit: number
  startAt: string
  endAt: string
  needGrading: boolean
  displayStatus: number
  displayStatusText: string
  remainingAttempts: number
  attemptId: string | null
  attemptStatus: number | null
  attemptStatusText: string | null
  totalScoreOfAttempt: string | null
  isPass: number | null
  canEnter: boolean
}

export interface ExamIntro {
  id: string
  name: string
  description: string | null
  durationMinutes: number
  attemptLimit: number
  remainingAttempts: number
  questionCount: number
  totalScore: string
  passScore: string
  startAt: string
  endAt: string
  serverTime: string
  needGrading: boolean
  ongoingAttemptId: string | null
  deadlineAt: string | null
}

export interface AttemptQuestion {
  questionId: string
  type: number
  score: string
  sortNo: number
  stem: string
  blankCount: number
  options: Array<{ optionKey: string, content: string }>
}

export interface AttemptDetail {
  attemptId: string
  examId: string
  examName: string
  attemptNo: number
  status: number
  statusText: string
  startedAt: string
  deadlineAt: string
  serverTime: string
  durationMinutes: number
  questionCount: number
  totalScore: string
  questions: AttemptQuestion[]
  answers: Array<{ questionId: string, answer: unknown }>
  submitted: boolean
}

export interface AttemptResult {
  attemptId: string
  examId: string
  examName: string
  status: number
  statusText: string
  submittedAt: string | null
  durationSeconds: number | null
  objectiveScore: string
  subjectiveScore: string | null
  totalScore: string | null
  passScore: string
  isPass: number | null
  needGrading: boolean
  analysisVisible: boolean
  questions: Array<{
    questionId: string
    type: number
    stem: string
    sortNo: number
    maxScore: string
    myAnswer: unknown
    score: string | null
    isCorrect: number | null
    gradingStatus: number
    standardAnswer: string | string[] | null
    analysis: string | null
    options: Array<{ optionKey: string, content: string, isCorrect: number | null }>
    blankAnswers: Array<{ blankIndex: number, acceptableAnswers: string[], score: string }>
    rubrics: Array<{ id: string, content: string, score: string, sortNo: number }>
  }>
}

export interface MyResultItem {
  attemptId: string
  examId: string
  examName: string
  attemptNo: number
  status: number
  statusText: string
  submittedAt: string | null
  durationSeconds: number | null
  objectiveScore: string
  totalScore: string | null
  passScore: string | null
  isPass: number | null
  needGrading: boolean
}

export interface PracticeCategory {
  id: string
  parentId: string
  name: string
  questionCount: number
}

/** 题库（后端发布的试卷），练习按题库进行 */
export interface PracticePaperItem {
  id: string
  name: string
  description: string | null
  questionCount: number
  totalScore: string
  updatedAt: string
}

export interface PracticeQuestion {
  questionId: string
  type: number
  stem: string
  difficulty: number
  maxScore: string
  options: Array<{ optionKey: string, content: string }>
  blankCount: number
  sortNo: number
}

export interface PracticeSession {
  sessionId: string
  mode: number
  modeText: string
  categoryId: string | null
  status: number
  statusText: string
  questionCount: number
  correctCount: number
  score: string | null
  submittedAt: string | null
  questions: PracticeQuestion[]
  answers: Array<{ questionId: string, answer: unknown, isCorrect: boolean, score: string }>
  startPosition?: number
  totalCount?: number
  totalScore?: string
  accuracy?: number
}

export interface PracticeAnswerResult {
  questionId: string
  isCorrect: boolean
  score: string
  maxScore: string
  standardAnswer: string | string[] | null
  analysis: string | null
  options: Array<{ optionKey: string, content: string, isCorrect: number }>
  blankAnswers: Array<{ blankIndex: number, acceptableAnswers: string[], score: string }>
}

export interface WrongQuestionItem {
  questionId: string
  type: number | null
  typeText: string
  stem: string
  difficulty: number | null
  wrongCount: number
  consecutiveCorrectCount: number
  lastWrongAt: string
  source: number
}

export interface FavoriteItem {
  questionId: string
  type: number | null
  typeText: string
  stem: string
  difficulty: number | null
  status: number
  source: string
  createdAt: string
}

export interface PracticeProgressItem {
  categoryId: string
  paperId: string | null
  categoryName: string | null
  lastQuestionId: string | null
  lastPosition: number
  completedCount: number
  lastPracticedAt: string | null
}

export interface DocCategory {
  id: string
  name: string
  documentCount: number
}

export interface DocItem {
  id: string
  title: string
  docNo: string | null
  issuer: string | null
  publishDate: string | null
  categoryId: string
  categoryName: string | null
  summary: string | null
  isTop: number
  allowDownload: number
  publishAt: string | null
  read: boolean
  favorited: boolean
}

export interface DocDetail {
  id: string
  title: string
  docNo: string | null
  issuer: string | null
  publishDate: string | null
  keywords: string | null
  summary: string | null
  categoryId: string
  categoryName: string | null
  publishAt: string | null
  expireAt: string | null
  allowDownload: number
  favorited: boolean
  file: { fileName: string, mimeType: string, fileSize: string } | null
  canPreview: boolean
}

export interface PreviewTicket {
  token: string
  expiresIn: number
  fileName: string
  mimeType: string
  fileSize: string
  allowDownload: boolean
  url: string
}

export interface HomeSummary {
  exams: ExamItem[]
  documents: DocItem[]
  pendingGradingCount: number
}
