import { useCallback, useEffect, useState } from 'react'
import { Text, View } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { api } from '../../services/api'
import type { ExamIntro } from '../../services/types'
import { formatDateTime } from '../../utils/format'
import './detail.scss'

export default function ExamDetail () {
  const router = useRouter()
  const examId = router.params.id || ''
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exam, setExam] = useState<ExamIntro | null>(null)
  const [entering, setEntering] = useState(false)

  const load = useCallback(async () => {
    if (!examId) {
      setError('考试参数缺失')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      setExam(await api.examIntro(examId))
    } catch (err) {
      setError(err instanceof Error ? err.message : '考试信息加载失败')
    } finally {
      setLoading(false)
    }
  }, [examId])

  useEffect(() => {
    void load()
  }, [load])

  const enter = async () => {
    if (!exam) {
      return
    }
    if (exam.ongoingAttemptId) {
      void Taro.redirectTo({ url: `/pages/exam/attempt?id=${exam.ongoingAttemptId}` })
      return
    }
    Taro.showModal({
      title: '确认开始考试',
      content: `考试时长 ${exam.durationMinutes} 分钟，开始后倒计时不可暂停，确认进入？`,
      success: async (result) => {
        if (!result.confirm) {
          return
        }
        setEntering(true)
        try {
          const attempt = await api.enterExam(exam.id)
          void Taro.redirectTo({ url: `/pages/exam/attempt?id=${attempt.attemptId}` })
        } catch (err) {
          Taro.showToast({ title: err instanceof Error ? err.message : '进入考试失败', icon: 'none' })
        } finally {
          setEntering(false)
        }
      }
    })
  }

  if (loading) {
    return <View className='page'><View className='state'><Text>正在加载考试信息…</Text></View></View>
  }

  if (error || !exam) {
    return (
      <View className='page'>
        <View className='state'>
          <Text className='state-title'>无法参加考试</Text>
          <Text>{error}</Text>
          <View className='state-action' onClick={load}>重新加载</View>
        </View>
      </View>
    )
  }

  return (
    <View className='page'>
      <View className='card'>
        <Text className='card-title'>{exam.name}</Text>
        {exam.description ? <Text className='card-text'>{exam.description}</Text> : null}
      </View>

      <View className='card'>
        <View className='detail-row'>
          <Text className='detail-label'>题量</Text>
          <Text className='detail-value'>{exam.questionCount} 题</Text>
        </View>
        <View className='detail-row'>
          <Text className='detail-label'>总分</Text>
          <Text className='detail-value'>{exam.totalScore} 分</Text>
        </View>
        <View className='detail-row'>
          <Text className='detail-label'>及格分</Text>
          <Text className='detail-value'>{exam.passScore} 分</Text>
        </View>
        <View className='detail-row'>
          <Text className='detail-label'>考试时长</Text>
          <Text className='detail-value'>{exam.durationMinutes} 分钟</Text>
        </View>
        <View className='detail-row'>
          <Text className='detail-label'>考试时间</Text>
          <Text className='detail-value'>{formatDateTime(exam.startAt)} ~ {formatDateTime(exam.endAt)}</Text>
        </View>
        <View className='detail-row'>
          <Text className='detail-label'>剩余次数</Text>
          <Text className='detail-value'>{exam.remainingAttempts} / {exam.attemptLimit}</Text>
        </View>
        {exam.needGrading ? (
          <Text className='card-meta'>本场考试含问答题，交卷后需等待阅卷完成才能查看总分</Text>
        ) : null}
      </View>

      <View className='card'>
        <Text className='card-title'>考试须知</Text>
        <Text className='card-text'>1. 进入考试后开始计时，倒计时结束将自动交卷。</Text>
        <Text className='card-text'>2. 答案自动保存到服务端，断网恢复后可继续作答。</Text>
        <Text className='card-text'>3. 交卷后不可修改答案，如需重考需仍有剩余次数。</Text>
      </View>

      <View
        className={`btn ${entering ? 'btn-disabled' : ''}`}
        onClick={entering ? undefined : enter}
      >
        {entering ? '正在进入…' : exam.ongoingAttemptId ? '继续作答' : '开始考试'}
      </View>
    </View>
  )
}
