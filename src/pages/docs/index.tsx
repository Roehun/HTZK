import { useCallback, useState } from 'react'
import { Input, ScrollView, Text, View } from '@tarojs/components'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { api } from '../../services/api'
import { checkSession, goLogin } from '../../services/auth'
import type { DocCategory, DocItem } from '../../services/types'
import { formatDateTime } from '../../utils/format'
import { useAppShare } from '../../hooks/useAppShare'
import './index.scss'

interface DocFilter {
  keyword: string
  categoryId: string
  readStatus: number | undefined
  rangeKey: string
}

const TIME_RANGES = [
  { key: 'all', label: '全部时间', days: 0 },
  { key: '7', label: '近7天', days: 7 },
  { key: '30', label: '近30天', days: 30 },
  { key: '90', label: '近90天', days: 90 }
]

export default function Documents () {
  useAppShare()
  const router = useRouter()
  const favoriteMode = router.params.favorite === '1'
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [guest, setGuest] = useState(false)
  const [filter, setFilter] = useState<DocFilter>({
    keyword: '',
    categoryId: '',
    readStatus: undefined,
    rangeKey: 'all'
  })
  const [categories, setCategories] = useState<DocCategory[]>([])
  const [items, setItems] = useState<DocItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)

  const fetchPage = useCallback(async (current: DocFilter, nextPage = 1, append = false) => {
    setLoading(true)
    setError('')
    const ready = await checkSession()
    if (!ready) {
      setGuest(true)
      setCategories([])
      setItems([])
      setTotal(0)
      setHasMore(false)
      setLoading(false)
      return
    }
    setGuest(false)
    try {
      const range = TIME_RANGES.find((item) => item.key === current.rangeKey)
      const startDate = range && range.days > 0
        ? new Date(Date.now() - range.days * 24 * 60 * 60 * 1000).toISOString()
        : undefined
      const [categoryList, docPage] = await Promise.all([
        api.docCategories(),
        api.documents({
          page: nextPage,
          pageSize: 10,
          keyword: current.keyword || undefined,
          categoryId: current.categoryId || undefined,
          readStatus: current.readStatus,
          startDate,
          favorited: favoriteMode ? 1 : undefined
        })
      ])
      setCategories(categoryList)
      setItems((prev) => (append ? [...prev, ...docPage.items] : docPage.items))
      setTotal(docPage.total)
      setPage(nextPage)
      setHasMore(nextPage * docPage.pageSize < docPage.total)
    } catch (err) {
      setError(err instanceof Error ? err.message : '公文加载失败')
    } finally {
      setLoading(false)
    }
  }, [favoriteMode])

  const applyFilter = (patch: Partial<DocFilter>) => {
    const next = { ...filter, ...patch }
    setFilter(next)
    void fetchPage(next, 1, false)
  }

  useDidShow(() => {
    void fetchPage(filter, 1, false)
  })

  const openDetail = (doc: DocItem) => {
    void Taro.navigateTo({ url: `/pages/docs/detail?id=${doc.id}` })
  }

  const toggleFavorite = async (doc: DocItem) => {
    try {
      if (doc.favorited) {
        await api.removeDocFavorite(doc.id)
      } else {
        await api.addDocFavorite(doc.id)
      }
      setItems((prev) => {
        if (favoriteMode) {
          return prev.filter((item) => item.id !== doc.id)
        }
        return prev.map((item) => (item.id === doc.id ? { ...item, favorited: !item.favorited } : item))
      })
      if (favoriteMode) {
        setTotal((prev) => Math.max(0, prev - 1))
      }
      Taro.showToast({ title: doc.favorited ? '已取消收藏' : '已收藏', icon: 'none' })
    } catch (err) {
      Taro.showToast({ title: err instanceof Error ? err.message : '操作失败', icon: 'none' })
    }
  }

  if (guest) {
    return (
      <View className='page tab-page'>
        <Text className='page-title'>{favoriteMode ? '我的公文' : '公文'}</Text>
        <Text className='page-subtitle'>
          {favoriteMode ? '仅展示你收藏的公文' : '仅展示你有权限查看的公文'}
        </Text>
        <View className='section'>
          <View className='card'>
            <Text className='card-title'>{favoriteMode ? '登录后查看收藏公文' : '登录后查看公文'}</Text>
            <Text className='card-meta'>
              {favoriteMode
                ? '登录后可查看你在公文详情页收藏的内容'
                : '登录后可查看授权范围内的公文，支持按标题、文号、关键词搜索和在线预览'}
            </Text>
            <View className='btn' style={{ marginTop: '24rpx' }} onClick={goLogin}>登录 / 绑定员工</View>
          </View>
        </View>
      </View>
    )
  }

  return (
    <View className='page tab-page'>
      <Text className='page-title'>{favoriteMode ? '我的公文' : '公文'}</Text>
      <Text className='page-subtitle'>
        {favoriteMode ? '仅展示你收藏的公文，点击可直接预览' : '仅展示你有权限查看的公文，点击可直接预览'}
      </Text>

      {!favoriteMode && (
        <View className='search-row'>
          <Input
            className='input search-input'
            value={filter.keyword}
            onInput={(event) => setFilter({ ...filter, keyword: event.detail.value })}
            placeholder='搜索标题、文号或关键词'
            confirmType='search'
            onConfirm={() => applyFilter({})}
          />
          <View className='search-btn' onClick={() => applyFilter({})}>搜索</View>
        </View>
      )}

      {!favoriteMode && categories.length > 0 && (
        <ScrollView scrollX className='chip-scroll'>
          <View className='chip-row'>
            <Text className='chip-label'>分类</Text>
            <View
              className={`chip ${filter.categoryId === '' ? 'chip-active' : ''}`}
              onClick={() => applyFilter({ categoryId: '' })}
            >
              全部
            </View>
            {categories.map((category) => (
              <View
                key={category.id}
                className={`chip ${filter.categoryId === category.id ? 'chip-active' : ''}`}
                onClick={() => applyFilter({ categoryId: category.id })}
              >
                {category.name}（{category.documentCount}）
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      {!favoriteMode && (
        <ScrollView scrollX className='chip-scroll'>
          <View className='chip-row'>
            <Text className='chip-label'>时间</Text>
            {TIME_RANGES.map((range) => (
              <View
                key={range.key}
                className={`chip ${filter.rangeKey === range.key ? 'chip-active' : ''}`}
                onClick={() => applyFilter({ rangeKey: range.key })}
              >
                {range.label}
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      {!favoriteMode && (
        <View className='tabs'>
          <View
            className={`tab ${filter.readStatus === undefined ? 'tab-active' : ''}`}
            onClick={() => applyFilter({ readStatus: undefined })}
          >
            全部
          </View>
          <View
            className={`tab ${filter.readStatus === 0 ? 'tab-active' : ''}`}
            onClick={() => applyFilter({ readStatus: 0 })}
          >
            未读
          </View>
          <View
            className={`tab ${filter.readStatus === 1 ? 'tab-active' : ''}`}
            onClick={() => applyFilter({ readStatus: 1 })}
          >
            已读
          </View>
        </View>
      )}

      {loading && items.length === 0 && (
        <View className='state'>
          <Text className='state-title'>正在加载</Text>
          <Text>请稍候…</Text>
        </View>
      )}

      {!loading && error && (
        <View className='state'>
          <Text className='state-title'>加载失败</Text>
          <Text>{error}</Text>
          <View className='state-action' onClick={() => fetchPage(filter, 1, false)}>重新加载</View>
        </View>
      )}

      {!error && items.length === 0 && !loading && (
        <View className='state'>
          <Text className='state-title'>{favoriteMode ? '暂无收藏公文' : '暂无公文'}</Text>
          <Text>{favoriteMode ? '在公文列表点击“收藏”即可加入这里' : '调整筛选条件或联系管理员发布公文'}</Text>
        </View>
      )}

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
              className={`doc-fav-btn ${doc.favorited ? 'doc-fav-btn-active' : ''}`}
              onClick={(event) => {
                event.stopPropagation()
                void toggleFavorite(doc)
              }}
            >
              {doc.favorited ? '取消收藏' : '收藏'}
            </Text>
          </View>
        </View>
      ))}

      {hasMore && (
        <View className='load-more' onClick={() => fetchPage(filter, page + 1, true)}>
          {loading ? '加载中…' : `加载更多（共 ${total} 篇）`}
        </View>
      )}
    </View>
  )
}