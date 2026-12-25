import { useCallback, useEffect, useState } from 'react'
import { Text, View } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { api } from '../../services/api'
import type { DocDetail } from '../../services/types'
import { fileSizeText, formatDateTime } from '../../utils/format'
import './detail.scss'

const IMAGE_MIME = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp']
const DOC_EXTENSIONS = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'pdf'] as const
type OpenDocFileType = (typeof DOC_EXTENSIONS)[number]
const FILE_TYPE_BY_MIME: Record<string, OpenDocFileType> = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
}

/** 下载后的临时文件可能没有扩展名，需显式告知微信按哪种文档类型打开 */
function resolveOpenFileType (fileName?: string, mimeType?: string): OpenDocFileType | undefined {
  const ext = fileName?.split('.').pop()?.toLowerCase()
  if (ext && (DOC_EXTENSIONS as readonly string[]).includes(ext)) {
    return ext as OpenDocFileType
  }
  return mimeType ? FILE_TYPE_BY_MIME[mimeType] : undefined
}

export default function DocumentDetail () {
  const router = useRouter()
  const documentId = router.params.id || ''
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState<DocDetail | null>(null)
  const [opening, setOpening] = useState(false)

  const load = useCallback(async () => {
    if (!documentId) {
      setError('公文参数缺失')
      setLoading(false)
      return
    }
    try {
      setDetail(await api.documentDetail(documentId))
      setLoading(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : '公文加载失败')
      setLoading(false)
    }
  }, [documentId])

  useEffect(() => {
    void load()
  }, [load])

  /** 预览与下载共用：先换取短时效凭证，再交给小程序原生预览组件 */
  const openFile = async (forDownload: boolean) => {
    if (!detail || opening) {
      return
    }
    setOpening(true)
    Taro.showLoading({ title: '正在打开…' })
    try {
      const ticket = await api.previewTicket(detail.id, forDownload)
      const url = api.fileUrl(ticket.token)
      if (IMAGE_MIME.includes(ticket.mimeType) && !forDownload) {
        await Taro.previewImage({ urls: [url] })
      } else {
        const download = await Taro.downloadFile({ url })
        if (download.statusCode !== 200) {
          throw new Error('文件下载失败')
        }
        const fileType = resolveOpenFileType(
          ticket.fileName || detail.file?.fileName,
          ticket.mimeType || detail.file?.mimeType,
        )
        await Taro.openDocument({
          filePath: download.tempFilePath,
          showMenu: forDownload,
          ...(fileType ? { fileType } : {}),
        })
      }
      await api.logDocumentRead(detail.id, { result: 1, clientInfo: 'miniapp' })
      Taro.hideLoading()
    } catch (err) {
      await api.logDocumentRead(detail.id, { result: 0, clientInfo: 'miniapp' })
      Taro.hideLoading()
      Taro.showToast({ title: err instanceof Error ? err.message : '文件打开失败', icon: 'none' })
    } finally {
      setOpening(false)
    }
  }

  if (loading) {
    return <View className='page'><View className='state'><Text>正在加载公文…</Text></View></View>
  }

  if (error || !detail) {
    return (
      <View className='page'>
        <View className='state'>
          <Text className='state-title'>无法查看</Text>
          <Text>{error}</Text>
          <View className='state-action' onClick={() => Taro.navigateBack()}>返回</View>
        </View>
      </View>
    )
  }

  return (
    <View className='page'>
      <Text className='doc-title'>{detail.title}</Text>
      <Text className='doc-meta'>
        {detail.docNo || '无文号'} · {detail.issuer || '未标注发布单位'}
      </Text>
      <Text className='doc-meta'>
        {detail.categoryName || '未分类'} · 成文日期 {detail.publishDate || '-'} · 发布 {formatDateTime(detail.publishAt)}
      </Text>

      {detail.summary ? (
        <View className='card' style={{ marginTop: '24rpx' }}>
          <Text className='card-title'>摘要</Text>
          <Text className='card-text'>{detail.summary}</Text>
        </View>
      ) : null}

      <View className='card'>
        <Text className='card-title'>附件</Text>
        {detail.file ? (
          <View>
            <Text className='card-meta'>{detail.file.fileName} · {fileSizeText(detail.file.fileSize)}</Text>
            <Text className='card-meta'>{detail.allowDownload === 1 ? '支持在线预览与下载' : '仅支持在线预览'}</Text>
          </View>
        ) : (
          <Text className='card-meta'>管理员尚未上传附件</Text>
        )}
      </View>

      {detail.canPreview && (
        <View>
          <View className={`btn ${opening ? 'btn-disabled' : ''}`} onClick={() => openFile(false)}>
            {opening ? '正在打开…' : '在线预览'}
          </View>
          {detail.allowDownload === 1 && (
            <View
              className='btn btn-ghost'
              style={{ marginTop: '16rpx' }}
              onClick={() => openFile(true)}
            >
              下载文件
            </View>
          )}
        </View>
      )}

      {detail.keywords ? <Text className='doc-keywords'>关键词：{detail.keywords}</Text> : null}
    </View>
  )
}
