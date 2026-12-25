import { useState } from 'react'
import { Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { checkSession, signIn } from '../../services/auth'
import './index.scss'

export default function Login () {
  const [submitting, setSubmitting] = useState(false)

  const leave = () => {
    const pages = Taro.getCurrentPages()
    if (pages.length > 1) {
      void Taro.navigateBack()
    } else {
      void Taro.switchTab({ url: '/pages/index/index' })
    }
  }

  useDidShow(() => {
    // 已登录用户直接返回，避免重复登录
    void checkSession().then((ready) => {
      if (ready) {
        leave()
      }
    })
  })

  const handleLogin = async () => {
    if (submitting) {
      return
    }
    setSubmitting(true)
    const ok = await signIn()
    setSubmitting(false)
    if (ok) {
      Taro.showToast({ title: '登录成功', icon: 'success' })
      leave()
    }
  }

  return (
    <View className='page login-page'>
      <View className='login-brand'>
        <View className='login-logo'>
          <Text className='login-logo-text'>HT</Text>
        </View>
        <Text className='login-title'>HTZK 学习平台</Text>
        <Text className='login-slogan'>题库练习 · 在线考试 · 公文阅读</Text>
      </View>

      <View className='card login-card'>
        <Text className='login-card-title'>员工登录</Text>
        <Text className='login-card-desc'>登录后可同步学习进度、参加考试并查看你有权限的公文。未登录时也可以先浏览页面了解功能。</Text>
        <View className={`btn login-btn ${submitting ? 'btn-disabled' : ''}`} onClick={handleLogin}>
          {submitting ? '登录中…' : '微信登录'}
        </View>
        <View className='btn btn-ghost login-skip' onClick={leave}>暂不登录，先逛逛</View>
        <Text className='login-card-note'>登录仅用于识别微信身份并绑定员工工号，不会获取你的手机号、头像或昵称</Text>
      </View>

      <Text className='login-footer'>仅限内部员工使用</Text>
    </View>
  )
}