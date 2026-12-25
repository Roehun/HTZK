import { useShareAppMessage, useShareTimeline } from '@tarojs/taro'

const SHARE_TITLE = 'HTZK 学习考试平台'
const SHARE_PATH = '/pages/index/index'

/** 为页面开启微信「转发给朋友」与「分享到朋友圈」，统一分享到首页 */
export function useAppShare () {
  useShareAppMessage(() => ({
    title: SHARE_TITLE,
    path: SHARE_PATH
  }))
  useShareTimeline(() => ({
    title: SHARE_TITLE
  }))
}
