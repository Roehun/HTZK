import { useCallback, useState } from 'react'
import { Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api } from '../../services/api'
import { checkSession, goLogin } from '../../services/auth'
import type { FavoriteItem, WrongQuestionItem } from '../../services/types'
import { formatDateTime, questionTypeText } from '../../utils/format'
import './index.scss'

export default function Book () {
  const [tab, setTab] = useState<'wrong' | 'favorite'>('wrong')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [guest, setGuest] = useState(false)
  const [wrongList, setWrongList] = useState<WrongQuestionItem[]>([])
  const [favoriteList, setFavoriteList] = useState<FavoriteItem[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const ready = await checkSession()
    if (!ready) {
      setGuest(true)
      setWrongList([])
      setFavoriteList([])
      setLoading(false)
      return
    }
    setGuest(false)
    try {
      const [wrong, favorite] = await Promise.all([api.wrongQuestions(1, 50), api.favorites(1, 50)])
      setWrongList(wrong.items)
      setFavoriteList(favorite.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useDidShow(() => {
    void load()
  })

  const master = async (questionId: string) => {
    try {
      await api.masterWrong(questionId)
      Taro.showToast({ title: '已标记掌握', icon: 'success' })
      void load()
    } catch {
      // 请求层已提示
    }
  }

  const removeFavorite = async (questionId: string) => {
    try {
      await api.removeFavorite(questionId)
      Taro.showToast({ title: '已取消收藏', icon: 'success' })
      void load()
    } catch {
      // 请求层已提示
    }
  }

  if (guest) {
    return (
      <View className='page'>
        <Text className='page-title'>学习簿</Text>
        <Text className='page-subtitle'>错题与收藏相互独立，同一题可同时出现在两个分类</Text>
        <View className='section'>
          <View className='card'>
            <Text className='card-title'>登录后查看学习簿</Text>
            <Text className='card-meta'>登录后可查看练习中收录的错题和你收藏的题目</Text>
            <View className='btn' style={{ marginTop: '24rpx' }} onClick={goLogin}>登录 / 绑定员工</View>
          </View>
        </View>
      </View>
    )
  }

  return (
    <View className='page'>
      <Text className='page-title'>学习簿</Text>
      <Text className='page-subtitle'>错题与收藏相互独立，同一题可同时出现在两个分类</Text>

      <View className='section'>
        <View className='tabs'>
          <View className={`tab ${tab === 'wrong' ? 'tab-active' : ''}`} onClick={() => setTab('wrong')}>
            错题本（{wrongList.length}）
          </View>
          <View className={`tab ${tab === 'favorite' ? 'tab-active' : ''}`} onClick={() => setTab('favorite')}>
            收藏（{favoriteList.length}）
          </View>
        </View>

        {loading && (
          <View className='state'>
            <Text className='state-title'>正在加载</Text>
            <Text>请稍候…</Text>
          </View>
        )}

        {!loading && error && (
          <View className='state'>
            <Text className='state-title'>加载失败</Text>
            <Text>{error}</Text>
            <View className='state-action' onClick={load}>重新加载</View>
          </View>
        )}

        {!loading && !error && tab === 'wrong' && (
          wrongList.length === 0 ? (
            <View className='state'>
              <Text className='state-title'>暂无错题</Text>
              <Text>练习中答错的题目会自动进入错题本</Text>
            </View>
          ) : (
            wrongList.map((item) => (
              <View className='card' key={item.questionId}>
                <View className='card-row'>
                  <Text className='tag'>{item.typeText || questionTypeText(item.type)}</Text>
                  <Text className='card-meta'>答错 {item.wrongCount} 次</Text>
                </View>
                <Text className='card-text'>{item.stem}</Text>
                <Text className='card-meta'>最近答错 {formatDateTime(item.lastWrongAt)}</Text>
                <View className='book-actions'>
                  <Text className='book-action' onClick={() => master(item.questionId)}>标记已掌握</Text>
                  <Text
                    className='book-action'
                    onClick={() => api.addFavorite(item.questionId, 'PRACTICE').then(() => Taro.showToast({ title: '已收藏', icon: 'success' }))}
                  >
                    收藏
                  </Text>
                </View>
              </View>
            ))
          )
        )}

        {!loading && !error && tab === 'favorite' && (
          favoriteList.length === 0 ? (
            <View className='state'>
              <Text className='state-title'>暂无收藏</Text>
              <Text>在练习页点击「收藏」即可加入学习簿</Text>
            </View>
          ) : (
            favoriteList.map((item) => (
              <View className='card' key={item.questionId}>
                <View className='card-row'>
                  <Text className='tag'>{item.typeText || questionTypeText(item.type)}</Text>
                  <Text className='card-meta'>收藏于 {formatDateTime(item.createdAt)}</Text>
                </View>
                <Text className='card-text'>{item.stem}</Text>
                <View className='book-actions'>
                  <Text className='book-action' onClick={() => removeFavorite(item.questionId)}>取消收藏</Text>
                </View>
              </View>
            ))
          )
        )}
      </View>
    </View>
  )
}
