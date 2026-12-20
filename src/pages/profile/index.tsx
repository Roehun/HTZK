import { useCallback, useState } from 'react'
import { Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api } from '../../services/api'
import { clearToken } from '../../services/request'
import type { EmployeeProfile, ProfileStats } from '../../services/types'

export default function Profile () {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [profile, setProfile] = useState<EmployeeProfile | null>(null)
  const [stats, setStats] = useState<ProfileStats | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [me, myStats] = await Promise.all([api.myProfile(), api.myStats()])
      setProfile(me)
      setStats(myStats)
    } catch (err) {
      setError(err instanceof Error ? err.message : '个人信息加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useDidShow(() => {
    void load()
  })

  const logout = () => {
    Taro.showModal({
      title: '退出登录',
      content: '退出后需要重新授权微信并绑定工号，确认退出？',
      success: (result) => {
        if (!result.confirm) {
          return
        }
        clearToken()
        void Taro.reLaunch({ url: '/pages/index/index' })
      }
    })
  }

  if (loading) {
    return <View className='page'><View className='state'><Text>正在加载个人信息…</Text></View></View>
  }

  if (error || !profile) {
    return (
      <View className='page'>
        <View className='state'>
          <Text className='state-title'>加载失败</Text>
          <Text>{error}</Text>
          <View className='state-action' onClick={load}>重新加载</View>
        </View>
      </View>
    )
  }

  return (
    <View className='page'>
      <View className='hero-card'>
        <Text className='hero-title'>{profile.name}</Text>
        <Text className='hero-subtitle'>{profile.employeeNo} · {profile.departmentName || '未分配部门'}</Text>
        <Text className='hero-subtitle'>{profile.position || '未填写岗位'}</Text>
      </View>

      <View className='section'>
        <View className='card'>
          <View className='stat-grid'>
            <View className='stat-item'>
              <Text className='stat-value'>{stats?.examAttemptCount ?? 0}</Text>
              <Text className='stat-label'>考试次数</Text>
            </View>
            <View className='stat-item'>
              <Text className='stat-value'>{stats?.averageScore ?? '-'}</Text>
              <Text className='stat-label'>平均分</Text>
            </View>
            <View className='stat-item'>
              <Text className='stat-value'>{stats?.passedCount ?? 0}</Text>
              <Text className='stat-label'>及格次数</Text>
            </View>
            <View className='stat-item'>
              <Text className='stat-value'>{stats?.pendingGradingCount ?? 0}</Text>
              <Text className='stat-label'>待阅卷</Text>
            </View>
            <View className='stat-item'>
              <Text className='stat-value'>{stats?.wrongQuestionCount ?? 0}</Text>
              <Text className='stat-label'>错题</Text>
            </View>
            <View className='stat-item'>
              <Text className='stat-value'>{stats?.readDocumentCount ?? 0}</Text>
              <Text className='stat-label'>已读公文</Text>
            </View>
          </View>
        </View>
      </View>

      <View className='section'>
        <View className='card' onClick={() => Taro.navigateTo({ url: '/pages/profile/phone' })}>
          <View className='card-row'>
            <Text className='card-title'>手机号</Text>
            <Text className='card-meta'>{profile.phoneMasked || profile.phone} ›</Text>
          </View>
          <Text className='card-meta'>手机号用于接收验证码，变更需短信验证</Text>
        </View>
        <View className='card' onClick={() => Taro.navigateTo({ url: '/pages/book/index' })}>
          <View className='card-row'>
            <Text className='card-title'>学习簿</Text>
            <Text className='card-meta'>错题 {stats?.wrongQuestionCount ?? 0} · 收藏 {stats?.favoriteCount ?? 0} ›</Text>
          </View>
        </View>
        <View className='card' onClick={() => Taro.navigateTo({ url: '/pages/exams/index' })}>
          <View className='card-row'>
            <Text className='card-title'>我的考试</Text>
            <Text className='card-meta'>查看成绩与记录 ›</Text>
          </View>
        </View>
      </View>

      <View className='section'>
        <Text className='card-meta'>资料来源于 {profile.dataSource === 'IMPORT' ? '组织导入' : '后台维护'}，如需修改请联系管理员</Text>
        <View className='btn btn-ghost' style={{ marginTop: '24rpx' }} onClick={logout}>
          退出登录
        </View>
      </View>
    </View>
  )
}
