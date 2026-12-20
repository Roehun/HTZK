import Taro from '@tarojs/taro'
import { api } from './api'
import { clearBindTicket, clearToken, getToken, setBindTicket, setToken } from './request'

/**
 * 会话初始化：有本地令牌时直接进入业务页；
 * 否则走微信授权登录，未绑定员工时跳转绑定页（PRD 7.1）。
 */
export async function ensureSession (): Promise<boolean> {
  if (getToken()) {
    try {
      await api.profile()
      return true
    } catch (error) {
      clearToken()
    }
  }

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

/** 页面级守卫：未登录时尝试拉起登录流程 */
export async function requireSession (): Promise<boolean> {
  if (getToken()) {
    return true
  }
  return ensureSession()
}
