import { useCallback, useState } from 'react'
import { Input, Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api } from '../../services/api'
import { checkSession, goLogin } from '../../services/auth'
import type { PracticeCategory, PracticeProgressItem } from '../../services/types'
import { formatDateTime } from '../../utils/format'
import { useAppShare } from '../../hooks/useAppShare'
import './index.scss'

export default function Learning () {
  useAppShare()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [guest, setGuest] = useState(false)
  const [categories, setCategories] = useState<PracticeCategory[]>([])
  const [progress, setProgress] = useState<PracticeProgressItem[]>([])
  const [keyword, setKeyword] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const ready = await checkSession()
    if (!ready) {
      setGuest(true)
      setCategories([])
      setProgress([])
      setLoading(false)
      return
    }
    setGuest(false)
    try {
      const [categoryResult, progressResult] = await Promise.all([
        api.practiceCategories(),
        api.practiceProgress()
      ])
      setCategories(categoryResult.items.filter((item) => item.questionCount > 0))
      // 已点击“完成练习”的进度会将 lastPosition 重置为 0，不再显示在“继续练习”中
      setProgress(progressResult.filter((item) => item.lastPosition > 0))
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useDidShow(() => {
    void load()
  })

  const openCategory = (categoryId: string) => {
    void Taro.navigateTo({ url: `/pages/learning/bank?categoryId=${categoryId}` })
  }

  const continuePractice = async (item: PracticeProgressItem) => {
    try {
      Taro.showLoading({ title: '准备题目…' })
      const session = await api.createPractice({
        mode: 1,
        paperId: item.paperId ?? undefined,
        categoryId: item.paperId ? undefined : item.categoryId === '0' ? undefined : item.categoryId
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
        <Text className='page-title'>学习</Text>
        <Text className='page-subtitle'>选择题库开始练习，问答题仅在考试中出现</Text>
        <View className='section'>
          <View className='card'>
            <Text className='card-title'>题库练习</Text>
            <Text className='card-meta'>登录后可选择题库进行顺序练习或随机练习；顺序练习自动保存进度，支持断点续练</Text>
          </View>
          <View className='card'>
            <Text className='card-title'>学习簿</Text>
            <Text className='card-meta'>答错的题目自动收录到错题本，连续答对可自动移出；收藏的题目可随时复习</Text>
          </View>
        </View>
        <View className='btn' onClick={goLogin}>登录后开始学习</View>
      </View>
    )
  }

  if (error) {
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

  const trimmedKeyword = keyword.trim()
  const normalizedKeyword = trimmedKeyword.toLowerCase()
  const filteredCategories = normalizedKeyword
    ? categories.filter((item) => item.name.toLowerCase().includes(normalizedKeyword))
    : categories

  return (
    <View className='page tab-page'>
      <Text className='page-title'>学习</Text>
      <Text className='page-subtitle'>选择题库开始练习，问答题仅在考试中出现</Text>

      <View className='section'>
        <View className='card' onClick={() => Taro.navigateTo({ url: '/pages/book/index' })}>
          <View className='card-row'>
            <Text className='card-title'>学习簿</Text>
            <Text className='card-meta'>错题与收藏 ›</Text>
          </View>
          <Text className='card-meta'>练习中答错的题目会自动收入错题本</Text>
        </View>
      </View>

      {progress.length > 0 && (
        <View className='section'>
          <View className='section-header'>
            <Text className='section-title'>继续练习</Text>
          </View>
          {progress.map((item) => (
            <View className='card' key={`${item.paperId ?? 'c'}-${item.categoryId}`}>
              <View className='card-row'>
                <Text className='card-title'>{item.categoryName || '全部题目'}</Text>
                <Text className='tag'>第 {item.lastPosition} 题</Text>
              </View>
              <Text className='card-meta'>最近练习 {formatDateTime(item.lastPracticedAt)}</Text>
              <View
                className='btn btn-ghost'
                style={{ marginTop: '20rpx' }}
                onClick={() => continuePractice(item)}
              >
                继续练习
              </View>
            </View>
          ))}
        </View>
      )}

      <View className='section'>
        <View className='section-header'>
          <Text className='section-title'>题库</Text>
          {categories.length > 0 && (
            <Text className='tag tag-muted'>{filteredCategories.length} / {categories.length}</Text>
          )}
        </View>
        {categories.length > 0 && (
          <View className='learning-search'>
            <Input
              className='input learning-search-input'
              value={keyword}
              placeholder='搜索题库名称'
              confirmType='search'
              onInput={(event) => setKeyword(event.detail.value)}
            />
            {keyword ? (
              <Text className='learning-search-clear' onClick={() => setKeyword('')}>清除</Text>
            ) : null}
          </View>
        )}
        {categories.length === 0 ? (
          <View className='card'><Text className='card-meta'>暂未导入题库，请联系管理员在后台上传题目</Text></View>
        ) : filteredCategories.length === 0 ? (
          <View className='card'><Text className='card-meta'>没有找到名称包含“{trimmedKeyword}”的题库，换个关键词试试</Text></View>
        ) : (
          filteredCategories.map((category) => (
            <View className='card' key={category.id} onClick={() => openCategory(category.id)}>
              <View className='card-row'>
                <Text className='card-title'>{category.name}</Text>
                <Text className='tag tag-muted'>{category.questionCount} 题</Text>
              </View>
              <Text className='card-meta'>顺序练习 · 随机练习</Text>
            </View>
          ))
        )}
      </View>
    </View>
  )
}
