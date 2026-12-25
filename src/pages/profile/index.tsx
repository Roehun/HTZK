import { useCallback, useState } from 'react'
import { Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api } from '../../services/api'
import { checkSession, goLogin, signOut } from '../../services/auth'
import type { EmployeeProfile, ProfileStats } from '../../services/types'
import { formatDateTime } from '../../utils/format'
import { useAppShare } from '../../hooks/useAppShare'

export default function Profile () {
  useAppShare()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [guest, setGuest] = useState(false)
  const [profile, setProfile] = useState<EmployeeProfile | null>(null)
  const [stats, setStats] = useState<ProfileStats | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const ready = await checkSession()
    if (!ready) {
      setGuest(true)
      setProfile(null)
      setStats(null)
      setLoading(false)
      return
    }
    setGuest(false)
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
      content: '退出后将以游客身份浏览，重新登录需再次验证微信并绑定工号，确认退出？',
      success: (result) => {
        if (!result.confirm) {
          return
        }
        signOut()
        void Taro.reLaunch({ url: '/pages/index/index' })
      }
    })
  }

  if (loading) {
    return (
      <View className='page tab-page'>
        <View className='state'>
          <Text className='state-title'>正在加载</Text>
          <Text>请稍候…</Text>
        </View>
      </View>
    )
  }

  if (guest) {
    return (
      <View className='page tab-page'>
        <View className='hero-card'>
          <Text className='hero-title'>HTZK 学习平台</Text>
          <Text className='hero-subtitle'>当前未登录，可先浏览了解功能</Text>
        </View>

        <View className='section'>
          <View className='card'>
            <Text className='card-title'>员工登录</Text>
            <Text className='card-meta'>登录后可查看个人信息、学习与阅读统计、我的考试和收藏公文</Text>
            <View className='btn' style={{ marginTop: '24rpx' }} onClick={goLogin}>登录 / 绑定员工身份</View>
          </View>
        </View>
      </View>
    )
  }

  if (error || !profile) {
    return (
      <View className='page tab-page'>
        <View className='state'>
          <Text className='state-title'>加载失败</Text>
          <Text>{error}</Text>
          <View className='state-action' onClick={load}>重新加载</View>
        </View>
      </View>
    )
  }

  return (
    <View className='page tab-page'>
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
        <View className='card' onClick={() => Taro.navigateTo({ url: '/pages/book/index' })}>
          <View className='card-row'>
            <Text className='card-title'>学习簿</Text>
            <Text className='card-meta'>错题 {stats?.wrongQuestionCount ?? 0} · 收藏 {stats?.favoriteCount ?? 0} ›</Text>
          </View>
        </View>
        <View className='card' onClick={() => Taro.navigateTo({ url: '/pages/docs/favorites' })}>
          <View className='card-row'>
            <Text className='card-title'>我的公文</Text>
            <Text className='card-meta'>查看收藏的公文 ›</Text>
          </View>
        </View>
        <View className='card' onClick={() => Taro.navigateTo({ url: '/pages/exams/index?tab=results' })}>
          <View className='card-row'>
            <Text className='card-title'>我的成绩</Text>
            <Text className='card-meta'>查看成绩记录 ›</Text>
          </View>
        </View>
      </View>

      <View className='section'>
        <Text className='card-meta'>
          资料来源于 {profile.dataSource === 'IMPORT' ? '组织导入' : '后台维护'}
          {profile.syncedAt ? ` · 最后同步 ${formatDateTime(profile.syncedAt)}` : ''}
        </Text>
        <Text className='card-meta'>姓名、工号与部门不可自行修改，如需修改请联系管理员</Text>
        <View className='btn btn-ghost' style={{ marginTop: '24rpx' }} onClick={logout}>
          退出登录
        </View>
      </View>
    </View>
  )
}
