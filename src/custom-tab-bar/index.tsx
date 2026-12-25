import { Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useState } from 'react'
import './index.scss'

const TABS = [
  { path: 'pages/index/index', text: '首页', icon: 'home' },
  { path: 'pages/learning/index', text: '学习', icon: 'book' },
  { path: 'pages/docs/index', text: '公文', icon: 'doc' },
  { path: 'pages/profile/index', text: '我的', icon: 'user' }
]

/** 当前 tab 页路径：优先取页面栈顶，取不到再退回路由信息 */
function resolveRoute (): string {
  const pages = Taro.getCurrentPages()
  const top = pages[pages.length - 1] as unknown as { route?: string } | undefined
  const path = (top && top.route) || Taro.getCurrentInstance().router?.path || ''
  return path.replace(/^\//, '')
}

/**
 * 自定义 tabBar：原生 tabBar 不能改字号、不能加动效，
 * 这里用 CSS 画图标 + 状态切换动画，颜色仍只用三色体系。
 */
export default function CustomTabBar () {
  const [route] = useState(resolveRoute)
  const current = Math.max(0, TABS.findIndex((tab) => tab.path === route))

  const switchTo = (index: number) => {
    if (index === current) {
      return
    }
    void Taro.switchTab({ url: `/${TABS[index].path}` })
  }

  return (
    <View className='tabbar'>
      {TABS.map((tab, index) => (
        <View
          key={tab.path}
          className={`tabbar-item ${index === current ? 'tabbar-item-active' : ''}`}
          hoverClass='tabbar-item-hover'
          onClick={() => switchTo(index)}
        >
          <View className={`tabbar-icon icon-${tab.icon}`} />
          <Text className='tabbar-label'>{tab.text}</Text>
        </View>
      ))}
    </View>
  )
}
