import Taro from '@tarojs/taro'
import { api } from './api'
import {
  ApiError,
  clearBindTicket,
  clearToken,
  getToken,
  setBindTicket,
  setToken
} from './request'

/** 会话检测最长等待时间，超时按未登录处理，避免页面一直停在加载态 */
const SESSION_TIMEOUT_MS = 8000

/** 给会话流程加超时兜底：无论接口是否卡住，都保证有结果返回 */
function withTimeout (task: Promise<boolean>): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false
    const finish = (value: boolean) => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => finish(false), SESSION_TIMEOUT_MS)
    task.then(finish).catch(() => finish(false))
  })
}

/**
 * 静默检查登录态：只校验本地已有令牌是否有效，绝不自动拉起微信登录。
 * 未登录时返回 false，由页面展示游客可浏览的内容与登录入口。
 */
export async function checkSession (): Promise<boolean> {
  if (!getToken()) {
    return false
  }
  return withTimeout((async () => {
    try {
      await api.profile()
      return true
    } catch (error) {
      // 仅令牌失效时清理登录态；网络抖动保留令牌，下次进入再校验
      if (error instanceof ApiError && error.code === 40101) {
        clearToken()
      }
      return false
    }
  })())
}

/** 主动退出：清理令牌与绑定凭证，退出后回到游客状态 */
export function signOut (): void {
  clearToken()
  clearBindTicket()
}

/**
 * 用户在登录页主动点击登录后调用：仅用微信登录凭证识别身份，
 * 不获取手机号、头像、昵称；未绑定员工时携带凭证跳转绑定页。
 */
export async function signIn (): Promise<boolean> {
  clearToken()
  return withTimeout(wechatLogin())
}

async function wechatLogin (): Promise<boolean> {
  try {
    const login = await Taro.login()
    if (!login.code) {
      throw new Error('微信登录失败')
    }
    const result = await api.wechatLogin(login.code)
    if (result.bound && result.token) {
      setToken(result.token)
      clearBindTicket()
      return true
    }
    if (result.ticket) {
      setBindTicket(result.ticket)
      Taro.reLaunch({ url: '/pages/bind/index' })
    }
    return false
  } catch (error) {
    const message = error instanceof Error ? error.message : '登录失败，请稍后重试'
    Taro.showToast({ title: message, icon: 'none' })
    return false
  }
}

/** 进入登录页：只在用户主动点击登录入口时调用 */
export function goLogin (): void {
  void Taro.navigateTo({ url: '/pages/login/index' })
}

/** 游客点击需身份的功能时给出可选登录提示，用户可取消并继续浏览 */
export function promptLogin (content: string): void {
  Taro.showModal({
    title: '需要登录',
    content,
    confirmText: '去登录',
    cancelText: '暂不登录',
    success: (result) => {
      if (result.confirm) {
        goLogin()
      }
    }
  })
}