import { useEffect, useRef, useState } from 'react'
import { Input, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { api } from '../../services/api'
import './phone.scss'

export default function ChangePhone () {
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current)
      }
    }
  }, [])

  const startCountdown = (seconds: number) => {
    setCountdown(seconds)
    if (timerRef.current) {
      clearInterval(timerRef.current)
    }
    timerRef.current = setInterval(() => {
      setCountdown((value) => {
        if (value <= 1 && timerRef.current) {
          clearInterval(timerRef.current)
          timerRef.current = null
        }
        return value > 0 ? value - 1 : 0
      })
    }, 1000)
  }

  const sendCode = async () => {
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      Taro.showToast({ title: '请输入正确的手机号', icon: 'none' })
      return
    }
    try {
      const result = await api.sendPhoneCode(phone)
      startCountdown(result.expiresIn > 60 ? 60 : result.expiresIn)
      Taro.showToast({ title: '验证码已发送', icon: 'success' })
    } catch {
      // 请求层已提示，短信通道未接入时会提示暂不支持
    }
  }

  const submit = async () => {
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      Taro.showToast({ title: '请输入正确的手机号', icon: 'none' })
      return
    }
    if (!/^\d{6}$/.test(code)) {
      Taro.showToast({ title: '请输入 6 位验证码', icon: 'none' })
      return
    }
    setSubmitting(true)
    try {
      const result = await api.changePhone(phone, code)
      Taro.showModal({
        title: '变更成功',
        content: `新手机号：${result.phoneMasked}`,
        showCancel: false,
        success: () => {
          void Taro.navigateBack()
        }
      })
    } catch {
      // 请求层已提示
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <View className='page'>
      <Text className='page-title'>变更手机号</Text>
      <Text className='page-subtitle'>需通过短信验证码校验新号码，变更记录会留存备查</Text>

      <View className='section'>
        <View className='field'>
          <Text className='field-label'>新手机号</Text>
          <Input
            className='input'
            type='number'
            maxlength={11}
            value={phone}
            onInput={(event) => setPhone(event.detail.value)}
            placeholder='请输入 11 位手机号'
          />
        </View>
        <View className='field'>
          <Text className='field-label'>短信验证码</Text>
          <View className='code-row'>
            <Input
              className='input code-input'
              type='number'
              maxlength={6}
              value={code}
              onInput={(event) => setCode(event.detail.value)}
              placeholder='6 位验证码'
            />
            <View
              className={`code-btn ${countdown > 0 ? 'code-btn-disabled' : ''}`}
              onClick={countdown > 0 ? undefined : sendCode}
            >
              {countdown > 0 ? `${countdown}s` : '获取验证码'}
            </View>
          </View>
        </View>

        <View className={`btn ${submitting ? 'btn-disabled' : ''}`} onClick={submitting ? undefined : submit}>
          {submitting ? '提交中…' : '确认变更'}
        </View>
      </View>
    </View>
  )
}
