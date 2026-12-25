import { useState } from 'react'
import { Input, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { api } from '../../services/api'
import { clearBindTicket, getBindTicket, setToken } from '../../services/request'
import { signIn } from '../../services/auth'
import './index.scss'

export default function Bind () {
  const [ticket] = useState(getBindTicket())
  const [employeeNo, setEmployeeNo] = useState('')
  const [name, setName] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = async () => {
    if (!ticket) {
      Taro.showToast({ title: '绑定凭证已失效，请重新授权', icon: 'none' })
      return
    }
    if (!employeeNo.trim()) {
      Taro.showToast({ title: '请输入工号', icon: 'none' })
      return
    }
    if (!name.trim()) {
      Taro.showToast({ title: '请输入姓名', icon: 'none' })
      return
    }
    setSubmitting(true)
    try {
      const result = await api.bindEmployee({ ticket, employeeNo: employeeNo.trim(), name: name.trim() })
      setToken(result.token)
      clearBindTicket()
      Taro.showToast({ title: '绑定成功', icon: 'success' })
      void Taro.reLaunch({ url: '/pages/index/index' })
    } catch {
      // 请求层已提示
    } finally {
      setSubmitting(false)
    }
  }

  const relaunch = async () => {
    const ready = await signIn()
    if (ready) {
      void Taro.reLaunch({ url: '/pages/index/index' })
    }
  }

  return (
    <View className='page'>
      <View className='bind-hero'>
        <Text className='bind-title'>绑定员工身份</Text>
        <Text className='bind-subtitle'>首次使用需用工号与姓名完成绑定，绑定后可直接微信登录</Text>
      </View>

      {!ticket ? (
        <View className='state'>
          <Text className='state-title'>绑定凭证已失效</Text>
          <Text>请重新进行微信授权后绑定</Text>
          <View className='state-action' onClick={relaunch}>重新授权</View>
        </View>
      ) : (
        <View className='section'>
          <View className='field'>
            <Text className='field-label'>工号</Text>
            <Input
              className='input'
              value={employeeNo}
              onInput={(event) => setEmployeeNo(event.detail.value)}
              placeholder='请输入工号'
            />
          </View>
          <View className='field'>
            <Text className='field-label'>姓名</Text>
            <Input
              className='input'
              maxlength={64}
              value={name}
              onInput={(event) => setName(event.detail.value)}
              placeholder='请输入员工档案中的姓名'
            />
          </View>

          <View className={`btn ${submitting ? 'btn-disabled' : ''}`} onClick={submitting ? undefined : submit}>
            {submitting ? '绑定中…' : '确认绑定'}
          </View>
          <Text className='bind-tip'>工号与姓名需与员工档案一致，多次失败请联系管理员核对信息</Text>
        </View>
      )}
    </View>
  )
}
