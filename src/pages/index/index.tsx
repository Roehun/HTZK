import { useCallback, useState } from 'react'
import { Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api } from '../../services/api'
import { ensureSession } from '../../services/auth'
import type { DocItem, ExamItem, ProfileStats } from '../../services/types'
import { formatDateTime } from '../../utils/format'
import './index.scss'

export default function Index () {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [stats, setStats] = useState<ProfileStats | null>(null)
  const [exams, setExams] = useState<ExamItem[]>([])
  const [documents, setDocuments] = useState<DocItem[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const ready = await ensureSession()
    if (!ready) {
      setLoading(false)
      return
    }
    try {
      const [profile, myStats, examPage, docPage] = await Promise.all([
        api.profile(),
        api.myStats(),
        api.myExams(1, 5),
        api.documents({ page: 1, pageSize: 3 })
      ])
      setName(profile.name)
      setStats(myStats)
      setExams(examPage.items.filter((item) => item.canEnter || item.attemptStatus === 1).slice(0, 3))
      setDocuments(docPage.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useDidShow(() => {
    void load()
  })

  const goTab = (url: string) => {
    void Taro.switchTab({ url })
  }

  const openExam = (exam: ExamItem) => {
    void Taro.navigateTo({ url: `/pages/exam/detail?id=${exam.id}` })
  }

  if (loading) {
    return (
      <View className='page'>
        <View className='state'>
          <Text className='state-title'>正在加载</Text>
          <Text>请稍候…</Text>
        </View>
      </View>
    )
  }

  if (error) {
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
        <Text className='hero-title'>{name ? `${name}，你好` : 'HTZK 学习平台'}</Text>
        <Text className='hero-subtitle'>练习、考试与公文，一处集中查看</Text>
        <View className='hero-stats'>
          <View className='hero-stat'>
            <Text className='hero-stat-value'>{stats?.pendingGradingCount ?? 0}</Text>
            <Text className='hero-stat-label'>待阅卷考试</Text>
          </View>
          <View className='hero-stat'>
            <Text className='hero-stat-value'>{stats?.wrongQuestionCount ?? 0}</Text>
            <Text className='hero-stat-label'>错题待复习</Text>
          </View>
          <View className='hero-stat'>
            <Text className='hero-stat-value'>{stats?.readDocumentCount ?? 0}</Text>
            <Text className='hero-stat-label'>已读公文</Text>
          </View>
        </View>
      </View>

      <View className='section'>
        <View className='section-header'>
          <Text className='section-title'>待参加考试</Text>
          <Text className='section-more' onClick={() => goTab('/pages/exams/index')}>全部考试</Text>
        </View>
        {exams.length === 0 ? (
          <View className='card'>
            <Text className='card-meta'>当前没有待参加的考试</Text>
          </View>
        ) : (
          exams.map((exam) => (
            <View className='card' key={exam.id} onClick={() => openExam(exam)}>
              <View className='card-row'>
                <Text className='card-title'>{exam.name}</Text>
                <Text className={exam.canEnter ? 'tag' : 'tag tag-muted'}>{exam.displayStatusText}</Text>
              </View>
              <Text className='card-meta'>
                截止 {formatDateTime(exam.endAt)} · 时长 {exam.durationMinutes} 分钟 · 剩余 {exam.remainingAttempts} 次
              </Text>
            </View>
          ))
        )}
      </View>

      <View className='section'>
        <View className='section-header'>
          <Text className='section-title'>快捷入口</Text>
        </View>
        <View className='quick-grid'>
          <View className='quick-item' onClick={() => goTab('/pages/learning/index')}>
            <Text className='quick-title'>顺序练习</Text>
            <Text className='quick-desc'>按排序继续上次进度</Text>
          </View>
          <View className='quick-item' onClick={() => goTab('/pages/learning/index')}>
            <Text className='quick-title'>随机练习</Text>
            <Text className='quick-desc'>按分类随机抽题</Text>
          </View>
          <View className='quick-item' onClick={() => Taro.navigateTo({ url: '/pages/book/index' })}>
            <Text className='quick-title'>学习簿</Text>
            <Text className='quick-desc'>错题与收藏</Text>
          </View>
          <View className='quick-item' onClick={() => goTab('/pages/exams/index')}>
            <Text className='quick-title'>我的考试</Text>
            <Text className='quick-desc'>成绩与记录</Text>
          </View>
        </View>
      </View>

      <View className='section'>
        <View className='section-header'>
          <Text className='section-title'>最新公文</Text>
          <Text className='section-more' onClick={() => goTab('/pages/docs/index')}>全部公文</Text>
        </View>
        {documents.length === 0 ? (
          <View className='card'>
            <Text className='card-meta'>暂无可查看的公文</Text>
          </View>
        ) : (
          documents.map((doc) => (
            <View
              className='card'
              key={doc.id}
              onClick={() => Taro.navigateTo({ url: `/pages/docs/detail?id=${doc.id}` })}
            >
              <View className='card-row'>
                <Text className='card-title'>{doc.title}</Text>
                {doc.read ? <Text className='tag tag-muted'>已读</Text> : <Text className='tag tag-warn'>未读</Text>}
              </View>
              <Text className='card-meta'>
                {doc.docNo || '无文号'} · {formatDateTime(doc.publishAt)}
              </Text>
            </View>
          ))
        )}
      </View>
    </View>
  )
}
