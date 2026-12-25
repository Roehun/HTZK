import Taro from '@tarojs/taro'

/** 后端地址：统一使用线上 HTTPS 域名（需在小程序后台配置为 request 合法域名） */
const API_BASE = 'https://api.htzkuser.top/api'

const TOKEN_KEY = 'htzk_token'
const BIND_TICKET_KEY = 'htzk_bind_ticket'

export interface ApiEnvelope<T> {
  code: number
  message: string
  data: T | null
  requestId: string
}

export class ApiError extends Error {
  readonly code: number

  constructor (code: number, message: string) {
    super(message)
    this.code = code
  }
}

export function getToken (): string {
  return Taro.getStorageSync(TOKEN_KEY) || ''
}

export function setToken (token: string): void {
  Taro.setStorageSync(TOKEN_KEY, token)
}

export function clearToken (): void {
  Taro.removeStorageSync(TOKEN_KEY)
}

export function getBindTicket (): string {
  return Taro.getStorageSync(BIND_TICKET_KEY) || ''
}

export function setBindTicket (ticket: string): void {
  Taro.setStorageSync(BIND_TICKET_KEY, ticket)
}

export function clearBindTicket (): void {
  Taro.removeStorageSync(BIND_TICKET_KEY)
}

interface RequestOptions {
  url: string
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  data?: unknown
  /** 是否静默处理错误提示，默认 false */
  silent?: boolean
  /** 是否跳过自动登录态校验，默认 false */
  skipAuth?: boolean
}

/**
 * 统一请求封装：自动附加登录令牌，解包 { code, message, data }，
 * 令牌失效时清理本地状态并跳转绑定页。
 */
export async function request<T> (options: RequestOptions): Promise<T> {
  const token = getToken()
  const header: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token && !options.skipAuth) {
    header.Authorization = `Bearer ${token}`
  }

  let response: { statusCode: number, data: ApiEnvelope<T> }
  try {
    response = await Taro.request<ApiEnvelope<T>>({
      url: `${API_BASE}${options.url}`,
      method: options.method || 'GET',
      data: options.data as Taro.request.Option['data'],
      header,
      timeout: 20000
    })
  } catch (error) {
    if (!options.silent) {
      Taro.showToast({ title: '网络异常，请稍后重试', icon: 'none' })
    }
    throw new ApiError(-1, '网络异常，请稍后重试')
  }

  const status = response.statusCode
  const body = response.data
  if (status === 401 || (body && body.code === 40101) || (body && body.code === 40102) || (body && body.code === 40103)) {
    clearToken()
    if (!options.silent) {
      Taro.showToast({ title: '登录已过期，请重新进入', icon: 'none' })
    }
    throw new ApiError(40101, '登录已过期，请重新进入')
  }
  if (status >= 400 || !body || body.code !== 0) {
    const message = (body && body.message) || '请求失败，请稍后重试'
    if (!options.silent) {
      Taro.showToast({ title: message, icon: 'none' })
    }
    throw new ApiError(body ? body.code : status, message)
  }

  return body.data as T
}

export function apiBase (): string {
  return API_BASE
}
