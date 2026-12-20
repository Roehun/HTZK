const TYPE_TEXT: Record<number, string> = {
  1: '单选题',
  2: '多选题',
  3: '判断题',
  4: '填空题',
  5: '问答题'
}

export function questionTypeText (type: number | null | undefined): string {
  if (!type) {
    return '未知题型'
  }
  return TYPE_TEXT[type] || '未知题型'
}

/** 后端返回 ISO 时间，统一按 Asia/Shanghai 展示 */
export function formatDateTime (value: string | null | undefined): string {
  if (!value) {
    return '-'
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return '-'
  }
  const pad = (input: number) => String(input).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function formatDuration (seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds < 0) {
    return '-'
  }
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (minutes <= 0) {
    return `${rest} 秒`
  }
  return `${minutes} 分 ${rest} 秒`
}

export function countdownText (milliseconds: number): string {
  if (milliseconds <= 0) {
    return '00:00'
  }
  const total = Math.floor(milliseconds / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const pad = (input: number) => String(input).padStart(2, '0')
  return hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`
}

/** 答案解析展示：多选数组用顿号连接，判断题转中文 */
export function answerText (value: unknown, type?: number): string {
  if (value === null || value === undefined || value === '') {
    return '未作答'
  }
  if (Array.isArray(value)) {
    return value.length === 0 ? '未作答' : value.map((item) => String(item)).join('、')
  }
  if (type === 3) {
    const text = String(value).toLowerCase()
    if (text === 'true' || text === '1') {
      return '正确'
    }
    if (text === 'false' || text === '0') {
      return '错误'
    }
  }
  return String(value)
}

export function difficultyText (difficulty: number | null | undefined): string {
  if (difficulty === 1) {
    return '简单'
  }
  if (difficulty === 3) {
    return '困难'
  }
  return '中等'
}

export function fileSizeText (size: string | number | null | undefined): string {
  const value = Number(size ?? 0)
  if (!Number.isFinite(value) || value <= 0) {
    return '-'
  }
  if (value < 1024 * 1024) {
    return `${Math.round(value / 1024)} KB`
  }
  return `${(value / 1024 / 1024).toFixed(1)} MB`
}
