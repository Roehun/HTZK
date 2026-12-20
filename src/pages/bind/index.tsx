import { useState } from 'react'
import { Input, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { api } from '../../services/api'
import { ensureSession } from '../../services/auth'
import { clearBindTicket, getBindTicket, setToken } from '../../services/request'
import './index.scss'
import './index.scss'

export default function Bind () {
  const [ticket] = useState(getBindTicket())
  const [employeeNo, setEmployeeNo] = useState('')
  const [phone, setPhone] = useState('')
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
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      Taro.showToast({ title: '请输入正确的手机号', icon: 'none' })
      return
    }
    setSubmitting(true)
    try {
      const result = await api.bindEmployee({ ticket, employeeNo: employeeNo.trim(), phone })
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
    const ready = await ensureSession()
    if (ready) {
      void Taro.reLaunch({ url: '/pages/index/index' })
    }
  }

  return (
    <View className='page'>
      <View className='bind-hero'>
        <Text className='bind-title'>绑定员工身份</Text>
        <Text className='bind-subtitle'>首次使用需用工号与手机号完成绑定，绑定后可直接微信登录</Text>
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
            <Text className='field-label'>手机号</Text>
            <Input
              className='input'
              type='number'
              maxlength={11}
              value={phone}
              onInput={(event) => setPhone(event.detail.value)}
              placeholder='请输入员工档案中的手机号'
            />
          </View>

          <View className={`btn ${submitting ? 'btn-disabled' : ''}`} onClick={submitting ? undefined : submit}>
            {submitting ? '绑定中…' : '确认绑定'}
          </View>
          <Text className='bind-tip'>工号与手机号需与员工档案一致，多次失败请联系管理员核对信息</Text>
        </View>
      )}
    </View>
  )
}
