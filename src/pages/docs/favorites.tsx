import { useCallback, useState } from 'react'
import { Input, Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api } from '../../services/api'
import { checkSession, goLogin } from '../../services/auth'
import type { DocItem } from '../../services/types'
import { formatDateTime } from '../../utils/format'
import './index.scss'

const PAGE_SIZE = 10

export default function FavoriteDocuments () {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [guest, setGuest] = useState(false)
  const [items, setItems] = useState<DocItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [keyword, setKeyword] = useState('')

  const fetchPage = useCallback(async (nextPage: number, searchKeyword: string, append: boolean) => {
    if (!append) {
      setLoading(true)
    }
    setError('')
    const ready = await checkSession()
    if (!ready) {
      setGuest(true)
      setLoading(false)
      return
    }
    setGuest(false)
    try {
      const result = await api.documents({
        page: nextPage,
        pageSize: PAGE_SIZE,
        favorited: 1,
        keyword: searchKeyword.trim() || undefined
      })
      setItems((prev) => (append ? [...prev, ...result.items] : result.items))
      setTotal(result.total)
      setPage(nextPage)
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useDidShow(() => {
    void fetchPage(1, keyword, false)
  })

  const openDetail = (doc: DocItem) => {
    void Taro.navigateTo({ url: `/pages/docs/detail?id=${doc.id}` })
  }

  const removeFavorite = async (doc: DocItem) => {
    try {
      await api.removeDocFavorite(doc.id)
      setItems((prev) => prev.filter((item) => item.id !== doc.id))
      setTotal((prev) => Math.max(0, prev - 1))
      Taro.showToast({ title: '已取消收藏', icon: 'none' })
    } catch (err) {
      Taro.showToast({ title: err instanceof Error ? err.message : '操作失败', icon: 'none' })
    }
  }

  const hasMore = items.length < total

  return (
    <View className='page'>
      <Text className='page-title'>我的公文</Text>
      <Text className='page-subtitle'>仅展示你收藏的公文，点击可直接预览</Text>

      {guest ? (
        <View className='section'>
          <View className='card'>
            <Text className='card-title'>登录后查看收藏公文</Text>
            <Text className='card-meta'>登录后可查看你在公文详情页收藏的内容</Text>
            <View className='btn' style={{ marginTop: '24rpx' }} onClick={goLogin}>登录 / 绑定员工</View>
          </View>
        </View>
      ) : (
        <>
      <View className='search-row'>
        <Input
          className='input search-input'
          value={keyword}
          onInput={(event) => setKeyword(event.detail.value)}
          placeholder='搜索标题、文号或关键词'
          confirmType='search'
          onConfirm={() => fetchPage(1, keyword, false)}
        />
        <View className='search-btn' onClick={() => fetchPage(1, keyword, false)}>搜索</View>
      </View>

      {loading ? (
        <View className='state'>
          <Text className='state-title'>正在加载</Text>
          <Text>请稍候…</Text>
        </View>
      ) : error ? (
        <View className='state'>
          <Text className='state-title'>加载失败</Text>
          <Text>{error}</Text>
          <View className='state-action' onClick={() => fetchPage(1, keyword, false)}>重新加载</View>
        </View>
      ) : items.length === 0 ? (
        <View className='state'>
          <Text className='state-title'>{keyword.trim() ? '没有找到匹配的收藏公文' : '暂无收藏公文'}</Text>
          <Text>{keyword.trim() ? '换个关键词试试' : '在公文列表点击“收藏”即可加入这里'}</Text>
        </View>
      ) : (
        <View>
          {items.map((doc) => (
            <View className='card' key={doc.id} onClick={() => openDetail(doc)}>
              <View className='card-row'>
                <Text className='card-title'>{doc.title}</Text>
                {doc.read ? <Text className='tag tag-muted'>已读</Text> : <Text className='tag tag-warn'>未读</Text>}
              </View>
              <Text className='card-meta'>
                {doc.docNo || '无文号'} · {doc.categoryName || '未分类'} · {formatDateTime(doc.publishAt)}
              </Text>
              {doc.summary ? <Text className='card-text'>{doc.summary}</Text> : null}
              <View className='doc-card-foot'>
                <Text
                  className='doc-fav-btn doc-fav-btn-active'
                  onClick={(event) => {
                    event.stopPropagation()
                    void removeFavorite(doc)
                  }}
                >
                  取消收藏
                </Text>
              </View>
            </View>
          ))}
          {hasMore ? (
            <View className='load-more' onClick={() => fetchPage(page + 1, keyword, true)}>
              加载更多（还有 {total - items.length} 篇）
            </View>
          ) : (
            <Text className='list-end'>已显示全部 {total} 篇收藏公文</Text>
          )}
        </View>
      )}
        </>
      )}
    </View>
  )
}