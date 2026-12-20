import { useCallback, useState } from 'react'
import { Input, ScrollView, Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api } from '../../services/api'
import type { DocCategory, DocItem } from '../../services/types'
import { formatDateTime } from '../../utils/format'
import './index.scss'
import './index.scss'

export default function Documents () {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [keyword, setKeyword] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [readStatus, setReadStatus] = useState<number | undefined>(undefined)
  const [categories, setCategories] = useState<DocCategory[]>([])
  const [items, setItems] = useState<DocItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)

  const load = useCallback(async (nextPage = 1, append = false) => {
    setLoading(true)
    setError('')
    try {
      const [categoryList, docPage] = await Promise.all([
        api.docCategories(),
        api.documents({
          page: nextPage,
          pageSize: 10,
          keyword: keyword || undefined,
          categoryId: categoryId || undefined,
          readStatus
        })
      ])
      setCategories(categoryList)
      setItems(append ? [...items, ...docPage.items] : docPage.items)
      setTotal(docPage.total)
      setPage(nextPage)
      setHasMore(nextPage * docPage.pageSize < docPage.total)
    } catch (err) {
      setError(err instanceof Error ? err.message : '公文加载失败')
    } finally {
      setLoading(false)
    }
  }, [keyword, categoryId, readStatus, items])

  useDidShow(() => {
    void load(1, false)
  })

  const openDetail = (doc: DocItem) => {
    void Taro.navigateTo({ url: `/pages/docs/detail?id=${doc.id}` })
  }

  return (
    <View className='page'>
      <Text className='page-title'>公文</Text>
      <Text className='page-subtitle'>仅展示你有权限查看的公文，点击可直接预览</Text>

      <View className='search-row'>
        <Input
          className='input search-input'
          value={keyword}
          onInput={(event) => setKeyword(event.detail.value)}
          placeholder='搜索标题、文号或关键词'
          confirmType='search'
          onConfirm={() => load(1, false)}
        />
        <View className='search-btn' onClick={() => load(1, false)}>搜索</View>
      </View>

      <ScrollView scrollX className='chip-scroll'>
        <View className='chip-row'>
          <View
            className={`chip ${categoryId === '' ? 'chip-active' : ''}`}
            onClick={() => {
              setCategoryId('')
              void load(1, false)
            }}
          >
            全部
          </View>
          {categories.map((category) => (
            <View
              key={category.id}
              className={`chip ${categoryId === category.id ? 'chip-active' : ''}`}
              onClick={() => {
                setCategoryId(category.id)
                void load(1, false)
              }}
            >
              {category.name}（{category.documentCount}）
            </View>
          ))}
        </View>
      </ScrollView>

      <View className='tabs'>
        <View
          className={`tab ${readStatus === undefined ? 'tab-active' : ''}`}
          onClick={() => {
            setReadStatus(undefined)
            void load(1, false)
          }}
        >
          全部
        </View>
        <View
          className={`tab ${readStatus === 0 ? 'tab-active' : ''}`}
          onClick={() => {
            setReadStatus(0)
            void load(1, false)
          }}
        >
          未读
        </View>
        <View
          className={`tab ${readStatus === 1 ? 'tab-active' : ''}`}
          onClick={() => {
            setReadStatus(1)
            void load(1, false)
          }}
        >
          已读
        </View>
      </View>

      {loading && items.length === 0 && <View className='state'><Text>正在加载公文…</Text></View>}

      {!loading && error && (
        <View className='state'>
          <Text className='state-title'>加载失败</Text>
          <Text>{error}</Text>
          <View className='state-action' onClick={() => load(1, false)}>重新加载</View>
        </View>
      )}

      {!error && items.length === 0 && !loading && (
        <View className='state'>
          <Text className='state-title'>暂无公文</Text>
          <Text>调整筛选条件或联系管理员发布公文</Text>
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
        </View>
      ))}

      {hasMore && (
        <View className='load-more' onClick={() => load(page + 1, true)}>
          {loading ? '加载中…' : `加载更多（共 ${total} 篇）`}
        </View>
      )}
    </View>
  )
}
