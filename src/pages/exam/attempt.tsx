import { useCallback, useEffect, useRef, useState } from 'react'
import { Input, Text, Textarea, View } from '@tarojs/components'
import type { ITouchEvent } from '@tarojs/components'
import Taro, { useDidHide, useRouter } from '@tarojs/taro'
import { api } from '../../services/api'
import type { AttemptDetail, AttemptQuestion } from '../../services/types'
import { countdownText, questionTypeText } from '../../utils/format'
import './attempt.scss'

const JUDGE_OPTIONS = [
  { optionKey: 'true', content: '正确' },
  { optionKey: 'false', content: '错误' }
]

export default function ExamAttempt () {
  const router = useRouter()
  const attemptId = router.params.id || ''
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState<AttemptDetail | null>(null)
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, unknown>>({})
  const [remaining, setRemaining] = useState(0)
  const [showSheet, setShowSheet] = useState(false)
  const [savedTip, setSavedTip] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const dirtyRef = useRef<Record<string, unknown>>({})
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const submittedRef = useRef(false)
  const offsetRef = useRef(0)
  const deadlineRef = useRef(0)
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  const flush = useCallback(async (id: string) => {
    const pending = dirtyRef.current
    const items = Object.keys(pending).map((questionId) => ({ questionId, answer: pending[questionId] }))
    if (items.length === 0) {
      return
    }
    dirtyRef.current = {}
    try {
      await api.saveAnswers(id, items)
      setSavedTip(`已保存 ${new Date().toLocaleTimeString()}`)
    } catch {
      // 保存失败时保留数据，等待下次编辑重试
      items.forEach((item) => {
        dirtyRef.current[item.questionId] = item.answer
      })
      setSavedTip('自动保存失败，请检查网络')
    }
  }, [])

  const scheduleSave = useCallback((id: string, questionId: string, value: unknown) => {
    dirtyRef.current[questionId] = value
    if (timerRef.current) {
      clearTimeout(timerRef.current)
    }
    timerRef.current = setTimeout(() => {
      void flush(id)
    }, 1200)
  }, [flush])

  const submit = useCallback(async (auto: boolean) => {
    if (!attempt || submittedRef.current) {
      return
    }
    submittedRef.current = true
    setSubmitting(true)
    if (timerRef.current) {
      clearTimeout(timerRef.current)
    }
    try {
      if (Object.keys(dirtyRef.current).length > 0) {
        await flush(attempt.attemptId)
      }
      const result = await api.submitAttempt(attempt.attemptId)
      Taro.showModal({
        title: auto ? '时间到，已自动交卷' : '交卷成功',
        content: result.needGrading ? '本场含问答题，阅卷完成后可查看总分' : `客观题得分 ${result.objectiveScore}`,
        showCancel: false,
        success: () => {
          void Taro.redirectTo({ url: `/pages/exam/result?id=${attempt.attemptId}` })
        }
      })
    } catch (err) {
      submittedRef.current = false
      Taro.showToast({ title: err instanceof Error ? err.message : '交卷失败，请重试', icon: 'none' })
    } finally {
      setSubmitting(false)
    }
  }, [attempt, flush])

  const load = useCallback(async () => {
    if (!attemptId) {
      setError('作答记录缺失')
      setLoading(false)
      return
    }
    try {
      const detail = await api.attemptDetail(attemptId)
      if (detail.submitted) {
        void Taro.redirectTo({ url: `/pages/exam/result?id=${attemptId}` })
        return
      }
      const saved: Record<string, unknown> = {}
      detail.answers.forEach((item) => {
        saved[item.questionId] = item.answer
      })
      setAttempt(detail)
      setAnswers(saved)
      offsetRef.current = new Date(detail.serverTime).getTime() - Date.now()
      deadlineRef.current = new Date(detail.deadlineAt).getTime()
      setRemaining(deadlineRef.current - (Date.now() + offsetRef.current))
      setLoading(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : '作答记录加载失败')
      setLoading(false)
    }
  }, [attemptId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const ticker = setInterval(() => {
      if (!deadlineRef.current) {
        return
      }
      const left = deadlineRef.current - (Date.now() + offsetRef.current)
      setRemaining(left)
      if (left <= 0 && attempt && !submittedRef.current) {
        void submit(true)
      }
    }, 1000)
    return () => clearInterval(ticker)
  }, [attempt, submit])

  useDidHide(() => {
    if (attempt && !submittedRef.current) {
      void flush(attempt.attemptId)
    }
  })

  const question: AttemptQuestion | undefined = attempt?.questions[index]

  const setAnswer = (value: unknown) => {
    if (!attempt || !question || submittedRef.current) {
      return
    }
    setAnswers((prev) => ({ ...prev, [question.questionId]: value }))
    scheduleSave(attempt.attemptId, question.questionId, value)
  }

  const chooseOption = (optionKey: string) => {
    if (!question) {
      return
    }
    if (question.type === 2) {
      const current = Array.isArray(answers[question.questionId]) ? [...(answers[question.questionId] as string[])] : []
      const next = current.includes(optionKey) ? current.filter((item) => item !== optionKey) : [...current, optionKey]
      setAnswer(next)
      return
    }
    setAnswer(optionKey)
  }

  const updateBlank = (blankIndex: number, value: string) => {
    if (!question) {
      return
    }
    const current = Array.isArray(answers[question.questionId]) ? [...(answers[question.questionId] as string[])] : []
    current[blankIndex] = value
    setAnswer(current.map((item) => String(item ?? '')))
  }

  const updateEssay = (value: string) => {
    setAnswer(value)
  }

  const isAnswered = (item: AttemptQuestion): boolean => {
    const value = answers[item.questionId]
    if (value === null || value === undefined) {
      return false
    }
    if (Array.isArray(value)) {
      return value.some((entry) => String(entry ?? '').trim() !== '')
    }
    return String(value).trim() !== ''
  }

  const answeredCount = attempt ? attempt.questions.filter(isAnswered).length : 0

  const goTo = useCallback((target: number) => {
    if (!attempt) {
      return
    }
    if (target < 0) {
      Taro.showToast({ title: '已经是第一题', icon: 'none' })
      return
    }
    if (target >= attempt.questions.length) {
      Taro.showToast({ title: '已经是最后一题，可点击交卷', icon: 'none' })
      return
    }
    setIndex(target)
    setShowSheet(false)
    void Taro.pageScrollTo({ scrollTop: 0, duration: 0 })
  }, [attempt])

  const handleTouchStart = (event: ITouchEvent) => {
    const touch = event.touches[0]
    if (!touch) {
      return
    }
    touchStart.current = { x: touch.clientX, y: touch.clientY }
  }

  const handleTouchEnd = (event: ITouchEvent) => {
    const start = touchStart.current
    touchStart.current = null
    if (!start || !question) {
      return
    }
    const touch = event.changedTouches[0]
    if (!touch) {
      return
    }
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) {
      return
    }
    if (dx < 0) {
      goTo(index + 1)
    } else {
      goTo(index - 1)
    }
  }

  if (loading) {
    return <View className='page'><View className='state'><Text>正在加载试卷…</Text></View></View>
  }

  if (error || !attempt || !question) {
    return (
      <View className='page'>
        <View className='state'>
          <Text className='state-title'>无法继续作答</Text>
          <Text>{error || '试卷内容为空'}</Text>
          <View className='state-action' onClick={() => Taro.navigateBack()}>返回</View>
        </View>
      </View>
    )
  }

  const options = question.type === 3 ? JUDGE_OPTIONS : question.options
  const blankValue = Array.isArray(answers[question.questionId]) ? (answers[question.questionId] as string[]) : []
  const multipleSelected = Array.isArray(answers[question.questionId]) ? (answers[question.questionId] as string[]) : []

  return (
    <View className='page'>
      <View className='attempt-header'>
        <Text className='attempt-title'>{attempt.examName}</Text>
        <Text className='countdown'>剩余 {countdownText(remaining)}</Text>
      </View>
      <View className='attempt-progress'>
        <Text className='card-meta'>已答 {answeredCount} / {attempt.questionCount}</Text>
        <Text className='card-meta'>{savedTip || '答案自动保存'}</Text>
      </View>

      <View
        className='attempt-body'
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <View className='card'>
          <View className='card-row'>
            <Text className='tag'>{questionTypeText(question.type)}</Text>
            <Text className='card-meta'>{index + 1} / {attempt.questionCount} · {question.score} 分</Text>
          </View>
          <Text className='question-stem'>{question.stem}</Text>
          <Text className='attempt-swipe-tip'>左右滑动切换题目</Text>
        </View>

        <View className='section'>
          {(question.type === 1 || question.type === 2 || question.type === 3) &&
            options.map((option) => {
              const selected = question.type === 2
                ? multipleSelected.includes(option.optionKey)
                : answers[question.questionId] === option.optionKey
              return (
                <View
                  key={option.optionKey}
                  className={`option ${selected ? 'option-active' : ''}`}
                  onClick={() => chooseOption(option.optionKey)}
                >
                  <Text className='option-key'>{question.type === 3 ? (option.optionKey === 'true' ? '对' : '错') : option.optionKey}</Text>
                  <Text className='option-text'>{option.content}</Text>
                </View>
              )
            })}

          {question.type === 4 &&
            Array.from({ length: question.blankCount }).map((_, blankIndex) => (
              <View className='field' key={`blank-${blankIndex}`}>
                <Text className='field-label'>第 {blankIndex + 1} 空</Text>
                <Input
                  className='input'
                  value={blankValue[blankIndex] ?? ''}
                  onInput={(event) => updateBlank(blankIndex, event.detail.value)}
                  onTouchStart={(event) => event.stopPropagation()}
                  onTouchEnd={(event) => event.stopPropagation()}
                  placeholder='请输入答案'
                />
              </View>
            ))}

          {question.type === 5 && (
            <View className='field'>
              <Text className='field-label'>作答内容</Text>
              <Textarea
                className='essay-input'
                value={typeof answers[question.questionId] === 'string' ? String(answers[question.questionId]) : ''}
                onInput={(event) => updateEssay(event.detail.value)}
                onTouchStart={(event) => event.stopPropagation()}
                onTouchEnd={(event) => event.stopPropagation()}
                placeholder='请在此输入答案'
                maxlength={5000}
              />
            </View>
          )}
        </View>
      </View>

      {showSheet && (
        <View className='card'>
          <Text className='card-title'>答题卡</Text>
          <View className='sheet' style={{ marginTop: '16rpx' }}>
            {attempt.questions.map((item, itemIndex) => (
              <View
                key={item.questionId}
                className={`sheet-item ${isAnswered(item) ? 'sheet-answered' : ''} ${itemIndex === index ? 'sheet-current' : ''}`}
                onClick={() => goTo(itemIndex)}
              >
                {itemIndex + 1}
              </View>
            ))}
          </View>
        </View>
      )}

      <View className='footer-spacer' />
      <View className='footer-bar'>
        <View className='btn btn-ghost footer-btn' onClick={() => setShowSheet((value) => !value)}>
          {showSheet ? '收起' : '答题卡'}
        </View>
        <View
          className={`btn footer-btn ${submitting ? 'btn-disabled' : ''}`}
          style={{ marginLeft: '16rpx' }}
          onClick={() => {
            if (submitting) {
              return
            }
            Taro.showModal({
              title: '确认交卷',
              content: `已答 ${answeredCount} / ${attempt.questionCount} 题，交卷后不可修改`,
              success: (result) => {
                if (result.confirm) {
                  void submit(false)
                }
              }
            })
          }}
        >
          {submitting ? '交卷中…' : '交卷'}
        </View>
      </View>
    </View>
  )
}
