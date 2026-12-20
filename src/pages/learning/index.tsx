import { useCallback, useState } from 'react'
import { Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api } from '../../services/api'
import { ensureSession } from '../../services/auth'
import type { PracticeCategory, PracticeProgressItem } from '../../services/types'
import { formatDateTime } from '../../utils/format'
import './index.scss'

export default function Learning () {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [totalQuestions, setTotalQuestions] = useState(0)
  const [categories, setCategories] = useState<PracticeCategory[]>([])
  const [progress, setProgress] = useState<PracticeProgressItem[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const ready = await ensureSession()
    if (!ready) {
      setLoading(false)
      return
    }
    try {
      const [categoryResult, progressResult] = await Promise.all([
        api.practiceCategories(),
        api.practiceProgress()
      ])
      setTotalQuestions(categoryResult.totalQuestions)
      setCategories(categoryResult.items)
      setProgress(progressResult)
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useDidShow(() => {
    void load()
  })

  const startPractice = async (mode: number, categoryId?: string) => {
    try {
      Taro.showLoading({ title: '准备题目…' })
      const session = await api.createPractice({ mode, categoryId, count: mode === 2 ? 10 : undefined })
      Taro.hideLoading()
      void Taro.navigateTo({ url: `/pages/practice/index?sessionId=${session.sessionId}` })
    } catch (err) {
      Taro.hideLoading()
      Taro.showToast({ title: err instanceof Error ? err.message : '无法开始练习', icon: 'none' })
    }
  }

  if (loading) {
    return <View className='page'><View className='state'><Text>正在加载题库…</Text></View></View>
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
      <Text className='page-title'>学习</Text>
      <Text className='page-subtitle'>可练习题目共 {totalQuestions} 道，问答题仅在考试中出现</Text>

      <View className='section'>
        <View className='quick-grid'>
          <View className='quick-item' onClick={() => startPractice(1)}>
            <Text className='quick-title'>顺序练习</Text>
            <Text className='quick-desc'>全部题目按排序出题</Text>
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

      {progress.length > 0 && (
        <View className='section'>
          <View className='section-header'>
            <Text className='section-title'>继续练习</Text>
          </View>
          {progress.map((item) => (
            <View className='card' key={item.categoryId}>
              <View className='card-row'>
                <Text className='card-title'>{item.categoryName || '全部题目'}</Text>
                <Text className='tag'>第 {item.lastPosition} 题</Text>
              </View>
              <Text className='card-meta'>最近练习 {formatDateTime(item.lastPracticedAt)}</Text>
              <View
                className='btn btn-ghost'
                style={{ marginTop: '20rpx' }}
                onClick={() => startPractice(1, item.categoryId === '0' ? undefined : item.categoryId)}
              >
                继续练习
              </View>
            </View>
          ))}
        </View>
      )}

      <View className='section'>
        <View className='section-header'>
          <Text className='section-title'>题库分类</Text>
        </View>
        {categories.length === 0 ? (
          <View className='card'><Text className='card-meta'>题库暂未配置分类</Text></View>
        ) : (
          categories.map((category) => (
            <View className='card' key={category.id}>
              <View className='card-row'>
                <Text className='card-title'>{category.name}</Text>
                <Text className='tag tag-muted'>{category.questionCount} 题</Text>
              </View>
              <View className='category-actions'>
                <Text className='category-action' onClick={() => startPractice(1, category.id)}>顺序练习</Text>
                <Text className='category-action' onClick={() => startPractice(2, category.id)}>随机练习</Text>
              </View>
            </View>
          ))
        )}
      </View>
    </View>
  )
}
