import { useState } from 'react'
import { Button, Text, View } from '@tarojs/components'
import './index.scss'

const technologies = [
  { name: 'Taro 4', description: '跨端开发框架' },
  { name: 'React', description: '组件化界面开发' },
  { name: 'TypeScript', description: '可靠的类型支持' }
]

export default function Index () {
  const [showStack, setShowStack] = useState(false)

  return (
    <View className='home'>
      <View className='background-orb background-orb-one' />
      <View className='background-orb background-orb-two' />

      <View className='topbar'>
        <View className='brand'>
          <View className='brand-mark'>
            <Text className='brand-letter'>H</Text>
          </View>
          <Text className='brand-name'>HTZK</Text>
        </View>
        <View className='status'>
          <View className='status-dot' />
          <Text className='status-text'>项目已就绪</Text>
        </View>
      </View>

      <View className='hero'>
        <Text className='eyebrow'>WECHAT MINI PROGRAM</Text>
        <View className='headline'>
          <Text className='headline-line'>让想法，</Text>
          <Text className='headline-line headline-accent'>从这里发生。</Text>
        </View>
        <Text className='intro'>
          一个轻量、清晰的微信小程序起点。基础配置已完成，接下来专注于你的创意。
        </Text>
      </View>

      <View className='project-card'>
        <View className='card-orbit card-orbit-one' />
        <View className='card-orbit card-orbit-two' />
        <Text className='card-kicker'>PROJECT / 001</Text>
        <Text className='card-title'>HTZK</Text>
        <Text className='card-subtitle'>微信小程序</Text>
        <View className='card-footer'>
          <Text className='card-footer-text'>TARO 4</Text>
          <View className='card-ready'>
            <View className='card-ready-dot' />
            <Text className='card-footer-text'>READY TO BUILD</Text>
          </View>
        </View>
      </View>

      {showStack && (
        <View className='tech-panel'>
          <Text className='tech-panel-title'>项目技术栈</Text>
          {technologies.map((technology, index) => (
            <View className='tech-item' key={technology.name}>
              <Text className='tech-index'>0{index + 1}</Text>
              <View className='tech-content'>
                <Text className='tech-name'>{technology.name}</Text>
                <Text className='tech-description'>{technology.description}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <Button
        className='stack-button'
        hoverClass='stack-button-pressed'
        onClick={() => setShowStack(value => !value)}
      >
        {showStack ? '收起技术栈' : '查看技术栈'}
      </Button>
      <Text className='footnote'>基础项目 · 可自由扩展</Text>
    </View>
  )
}
