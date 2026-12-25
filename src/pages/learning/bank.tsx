import { useCallback, useState } from 'react'
import { Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api } from '../../services/api'
import { checkSession, goLogin } from '../../services/auth'
import type { PracticeProgressItem } from '../../services/types'

interface BankInfo {
  name: string
  questionCount: number
  subtitle: string
  description?: string | null
}

/** 题库详情：支持按分类题库和已发布试卷两种入口，顺序练习断点续练 */
export default function LearningBank () {
  const params = Taro.getCurrentInstance().router?.params
  const paperId = params?.id ?? ''
  const categoryId = params?.categoryId ?? ''
  const isCategory = Boolean(categoryId) && !paperId

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [guest, setGuest] = useState(false)
  const [bank, setBank] = useState<BankInfo | null>(null)
  const [progress, setProgress] = useState<PracticeProgressItem | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const ready = await checkSession()
    if (!ready) {
      setGuest(true)
      setBank(null)
      setProgress(null)
      setLoading(false)
      return
    }
    setGuest(false)
    try {
      if (isCategory) {
        const [categoryResult, progressResult] = await Promise.all([
          api.practiceCategories(),
          api.practiceProgress()
        ])
        const current = categoryResult.items.find((item) => item.id === categoryId)
        if (!current || current.questionCount === 0) {
          setError('题库不存在或暂无题目')
        } else {
          setBank({
            name: current.name,
            questionCount: current.questionCount,
            subtitle: `共 ${current.questionCount} 题 · 按分类练习`
          })
          setProgress(
            progressResult.find((item) => item.categoryId === categoryId && !item.paperId && item.lastPosition > 0) ?? null
          )
        }
      } else {
        const [paperResult, progressResult] = await Promise.all([
          api.practicePapers(),
          api.practiceProgress()
        ])
        const current = paperResult.items.find((item) => item.id === paperId)
        if (!current) {
          setError('题库不存在或已下架')
        } else {
          setBank({
            name: current.name,
            questionCount: current.questionCount,
            subtitle: `共 ${current.questionCount} 题 · 总分 ${current.totalScore} 分`,
            description: current.description
          })
          setProgress(progressResult.find((item) => item.paperId === paperId && item.lastPosition > 0) ?? null)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [categoryId, isCategory, paperId])

  useDidShow(() => {
    void load()
  })

  const startPractice = async (mode: number) => {
    try {
      Taro.showLoading({ title: '准备题目…' })
      const session = await api.createPractice({
        mode,
        ...(isCategory ? { categoryId } : { paperId }),
        count: mode === 2 ? 10 : undefined
      })
      Taro.hideLoading()
      void Taro.navigateTo({ url: `/pages/practice/index?sessionId=${session.sessionId}` })
    } catch (err) {
      Taro.hideLoading()
      Taro.showToast({ title: err instanceof Error ? err.message : '无法开始练习', icon: 'none' })
    }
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

  if (guest) {
    return (
      <View className='page'>
        <View className='state'>
          <Text className='state-title'>登录后查看题库</Text>
          <Text>登录后可查看该题库的题目并开始顺序或随机练习</Text>
          <View className='state-action' onClick={goLogin}>去登录</View>
        </View>
      </View>
    )
  }

  if (error || !bank) {
    return (
      <View className='page'>
        <View className='state'>
          <Text className='state-title'>{error || '题库不存在或已下架'}</Text>
          <View className='state-action' onClick={load}>重新加载</View>
        </View>
      </View>
    )
  }

  return (
    <View className='page'>
      <View className='hero-card'>
        <Text className='hero-title'>{bank.name}</Text>
        <Text className='hero-subtitle'>{bank.subtitle}</Text>
        {bank.description && <Text className='hero-subtitle'>{bank.description}</Text>}
      </View>

      {progress && (
        <View className='section'>
          <View className='card'>
            <View className='card-row'>
              <Text className='card-title'>上次练到第 {progress.lastPosition} 题</Text>
              <Text className='tag'>顺序练习</Text>
            </View>
            <View className='btn' style={{ marginTop: '20rpx' }} onClick={() => startPractice(1)}>
              继续练习
            </View>
          </View>
        </View>
      )}

      <View className='section'>
        <View className='quick-grid'>
          <View className='quick-item' onClick={() => startPractice(1)}>
            <Text className='quick-title'>顺序练习</Text>
            <Text className='quick-desc'>按题库顺序逐题作答</Text>
          </View>
          <View className='quick-item' onClick={() => startPractice(2)}>
            <Text className='quick-title'>随机练习</Text>
            <Text className='quick-desc'>随机抽取 10 道题</Text>
          </View>
          <View className='quick-item' onClick={() => Taro.navigateTo({ url: '/pages/book/index' })}>
            <Text className='quick-title'>学习簿</Text>
            <Text className='quick-desc'>错题本与收藏</Text>
          </View>
          <View className='quick-item' onClick={() => Taro.navigateTo({ url: '/pages/exams/index' })}>
            <Text className='quick-title'>我的考试</Text>
            <Text className='quick-desc'>待参加与成绩记录</Text>
          </View>
        </View>
      </View>

      <View className='section'>
        <View className='card'>
          <Text className='card-meta'>练习答错会自动收入学习簿错题本；问答题不参与练习，仅在考试中出现。</Text>
        </View>
      </View>
    </View>
  )
}