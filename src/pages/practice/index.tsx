import { useCallback, useEffect, useRef, useState } from 'react'
import { Input, ScrollView, Text, View } from '@tarojs/components'
import type { ITouchEvent } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { api } from '../../services/api'
import type { PracticeAnswerResult, PracticeSession } from '../../services/types'
import { answerText, questionTypeText } from '../../utils/format'
import './index.scss'

const JUDGE_OPTIONS = [
  { optionKey: 'true', content: '正确' },
  { optionKey: 'false', content: '错误' }
]

type SheetState = 'unanswered' | 'answered' | 'right' | 'wrong'

export default function Practice () {
  const router = useRouter()
  const sessionId = router.params.sessionId || ''
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [session, setSession] = useState<PracticeSession | null>(null)
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, unknown>>({})
  const [results, setResults] = useState<Record<string, PracticeAnswerResult>>({})
  const [blankInputs, setBlankInputs] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [sheetVisible, setSheetVisible] = useState(false)
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  const load = useCallback(async () => {
    if (!sessionId) {
      setError('练习记录缺失，请返回重新开始')
      setLoading(false)
      return
    }
    try {
      const detail = await api.practiceSession(sessionId)
      setSession(detail)
      const saved: Record<string, unknown> = {}
      detail.answers.forEach((item) => {
        saved[item.questionId] = item.answer
      })
      setAnswers(saved)
      setIndex(detail.startPosition ?? 0)
      setLoading(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : '练习加载失败')
      setLoading(false)
    }
  }, [sessionId])

  useEffect(() => {
    void load()
  }, [load])

  const question = session?.questions[index]

  useEffect(() => {
    const current = session?.questions[index]
    if (!current || current.type !== 4) {
      setBlankInputs([])
      return
    }
    const saved = answers[current.questionId]
    setBlankInputs(Array.isArray(saved) ? saved.map((item) => String(item)) : [])
  }, [index, session, answers])

  const currentAnswer = question ? answers[question.questionId] : undefined
  const currentResult = question ? results[question.questionId] : undefined

  const getAnswerState = useCallback((questionId: string): SheetState => {
    const result = results[questionId]
    if (result) {
      return result.isCorrect ? 'right' : 'wrong'
    }
    const value = answers[questionId]
    const answered = Array.isArray(value)
      ? value.length > 0 && value.every((item) => String(item ?? '').trim() !== '')
      : value !== undefined && value !== null && String(value).trim() !== ''
    return answered ? 'answered' : 'unanswered'
  }, [answers, results])

  const goTo = useCallback((target: number) => {
    if (!session) {
      return
    }
    if (target < 0) {
      Taro.showToast({ title: '已经是第一题', icon: 'none' })
      return
    }
    if (target >= session.questions.length) {
      Taro.showToast({ title: '已经是最后一题，可点击完成练习', icon: 'none' })
      return
    }
    setIndex(target)
    setSheetVisible(false)
    void Taro.pageScrollTo({ scrollTop: 0, duration: 0 })
  }, [session])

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

  const submitAnswer = useCallback(async (value: unknown) => {
    if (!question || !session) {
      return
    }
    setAnswers((prev) => ({ ...prev, [question.questionId]: value }))
    try {
      const result = await api.answerPractice(session.sessionId, question.questionId, value)
      setResults((prev) => ({ ...prev, [question.questionId]: result }))
    } catch (err) {
      Taro.showToast({ title: err instanceof Error ? err.message : '提交失败', icon: 'none' })
    }
  }, [question, session])

  const chooseOption = (optionKey: string) => {
    if (!question || currentResult) {
      return
    }
    if (question.type === 2) {
      const list = Array.isArray(currentAnswer) ? [...(currentAnswer as string[])] : []
      const next = list.includes(optionKey) ? list.filter((item) => item !== optionKey) : [...list, optionKey]
      setAnswers((prev) => ({ ...prev, [question.questionId]: next }))
      return
    }
    void submitAnswer(optionKey)
  }

  const submitMultiple = () => {
    if (!question) {
      return
    }
    const value = answers[question.questionId]
    if (!Array.isArray(value) || value.length === 0) {
      Taro.showToast({ title: '请至少选择一个选项', icon: 'none' })
      return
    }
    void submitAnswer(value)
  }

  const submitBlank = () => {
    if (!question) {
      return
    }
    if (blankInputs.some((item) => !item.trim())) {
      Taro.showToast({ title: '请填写全部空格', icon: 'none' })
      return
    }
    void submitAnswer(blankInputs)
  }

  const favorite = async () => {
    if (!question) {
      return
    }
    try {
      await api.addFavorite(question.questionId, 'PRACTICE')
      Taro.showToast({ title: '已加入收藏', icon: 'success' })
    } catch {
      // 请求层已提示
    }
  }

  const finish = async () => {
    if (!session) {
      return
    }
    const unanswered = session.questions.filter((item) => getAnswerState(item.questionId) === 'unanswered').length
    const confirmSubmit = () => {
      setSubmitting(true)
      const payload = session.questions
        .filter((item) => answers[item.questionId] !== undefined)
        .map((item) => ({ questionId: item.questionId, answer: answers[item.questionId] }))
      api.submitPractice(session.sessionId, payload)
        .then((summary) => {
          const total = summary.totalCount ?? summary.questionCount
          const correct = summary.correctCount ?? 0
          Taro.showModal({
            title: '练习完成',
            content: `共 ${total} 题，答对 ${correct} 题，得分 ${summary.score ?? '0.00'}`,
            showCancel: false,
            success: () => {
              void Taro.navigateBack()
            }
          })
        })
        .catch((err) => {
          Taro.showToast({ title: err instanceof Error ? err.message : '提交失败', icon: 'none' })
        })
        .finally(() => {
          setSubmitting(false)
        })
    }
    if (unanswered > 0) {
      Taro.showModal({
        title: '还有未答题目',
        content: `还有 ${unanswered} 题未作答，确定要完成练习吗？`,
        confirmText: '确定交卷',
        cancelText: '继续作答',
        success: (res) => {
          if (res.confirm) {
            confirmSubmit()
          }
        }
      })
      return
    }
    confirmSubmit()
  }

  if (loading) {
    return <View className='page'><View className='state'><Text>正在准备题目…</Text></View></View>
  }

  if (error || !session || !question) {
    return (
      <View className='page'>
        <View className='state'>
          <Text className='state-title'>{error || '本次练习暂无题目'}</Text>
          <View className='state-action' onClick={() => Taro.navigateBack()}>返回</View>
        </View>
      </View>
    )
  }

  const options = question.type === 3 ? JUDGE_OPTIONS : question.options
  const answeredCount = session.questions.filter((item) => getAnswerState(item.questionId) !== 'unanswered').length
  const rightCount = session.questions.filter((item) => getAnswerState(item.questionId) === 'right').length
  const wrongCount = session.questions.filter((item) => getAnswerState(item.questionId) === 'wrong').length
  const sheetGrid = (
    <View className='sheet-grid'>
      {session.questions.map((item, itemIndex) => {
        const state = getAnswerState(item.questionId)
        const current = itemIndex === index
        return (
          <View
            key={item.questionId}
            className={`sheet-item sheet-item-${state} ${current ? 'sheet-item-current' : ''}`}
            onClick={() => goTo(itemIndex)}
          >
            <Text>{itemIndex + 1}</Text>
          </View>
        )
      })}
    </View>
  )

  return (
    <View className='page'>
      <View
        className='practice-body'
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <View className='card'>
          <View className='card-row'>
            <Text className='tag'>{questionTypeText(question.type)}</Text>
            <Text className='card-meta'>
              {index + 1} / {session.questionCount} · 已答 {answeredCount}
            </Text>
          </View>
          <Text className='question-stem'>{question.stem}</Text>
          <Text className='practice-swipe-tip'>左右滑动切换题目</Text>
        </View>

        <View className='section'>
          {(question.type === 1 || question.type === 2 || question.type === 3) &&
            options.map((option) => {
              const selected = question.type === 2
                ? Array.isArray(currentAnswer) && (currentAnswer as string[]).includes(option.optionKey)
                : currentAnswer === option.optionKey
              const correctKey = currentResult
                ? Array.isArray(currentResult.standardAnswer)
                  ? (currentResult.standardAnswer as string[]).includes(option.optionKey)
                  : currentResult.standardAnswer === option.optionKey
                : false
              return (
                <View
                  key={option.optionKey}
                  className={`option ${selected ? 'option-active' : ''}`}
                  onClick={() => chooseOption(option.optionKey)}
                >
                  <Text className='option-key'>{question.type === 3 ? (option.optionKey === 'true' ? '√' : '×') : option.optionKey}</Text>
                  <Text className='option-text'>{option.content}</Text>
                  {currentResult && correctKey ? <Text className='answer-correct'>正确答案</Text> : null}
                </View>
              )
            })}

          {question.type === 4 && (
            <View>
              {Array.from({ length: question.blankCount }).map((_, blankIndex) => (
                <View className='field' key={`blank-${blankIndex}`}>
                  <Text className='field-label'>第 {blankIndex + 1} 空</Text>
                  <Input
                    className='input'
                    disabled={Boolean(currentResult)}
                    onInput={(event) => {
                      const next = [...blankInputs]
                      next[blankIndex] = event.detail.value
                      setBlankInputs(next)
                    }}
                    onTouchStart={(event) => event.stopPropagation()}
                    onTouchEnd={(event) => event.stopPropagation()}
                    placeholder='请输入答案'
                    value={blankInputs[blankIndex] ?? ''}
                  />
                </View>
              ))}
            </View>
          )}

          {question.type === 2 && !currentResult && (
            <View className='btn' onClick={submitMultiple}>提交本题</View>
          )}
          {question.type === 4 && !currentResult && (
            <View className='btn' onClick={submitBlank}>提交本题</View>
          )}
        </View>

        {currentResult && (
          <View className='answer-box'>
            <Text className={currentResult.isCorrect ? 'answer-correct' : 'answer-wrong'}>
              {currentResult.isCorrect ? '回答正确' : '回答错误'} · 得分 {currentResult.score}/{currentResult.maxScore}
            </Text>
            <View className='divider' />
            <Text>标准答案：{answerText(currentResult.standardAnswer, question.type)}</Text>
            {currentResult.analysis ? <Text className='card-text'>解析：{currentResult.analysis}</Text> : null}
          </View>
        )}
      </View>

      <View className='footer-spacer' />
      <View className='footer-bar'>
        <View className='btn btn-ghost footer-btn' onClick={favorite}>收藏</View>
        <View
          className='btn btn-ghost footer-btn'
          style={{ marginLeft: '16rpx' }}
          onClick={() => setSheetVisible(true)}
        >
          答题卡
        </View>
        <View
          className={`btn footer-btn ${submitting ? 'btn-disabled' : ''}`}
          style={{ marginLeft: '16rpx' }}
          onClick={submitting ? undefined : finish}
        >
          {submitting ? '提交中…' : '完成练习'}
        </View>
      </View>

      {sheetVisible && (
        <>
          <View className='sheet-mask' onClick={() => setSheetVisible(false)} />
          <View className='sheet-panel'>
            <View className='sheet-header'>
              <Text className='sheet-title'>答题卡</Text>
              <Text className='sheet-close' onClick={() => setSheetVisible(false)}>关闭</Text>
            </View>
            <Text className='sheet-summary'>
              已答 {answeredCount} / {session.questionCount} · 对 {rightCount} · 错 {wrongCount} · 未答 {session.questionCount - answeredCount}
            </Text>
            {session.questions.length > 25 ? (
              <ScrollView scrollY className='sheet-scroll'>{sheetGrid}</ScrollView>
            ) : sheetGrid}
            <View className='sheet-legend'>
              <View className='sheet-legend-item'>
                <View className='sheet-dot sheet-item-current' />
                <Text>当前题</Text>
              </View>
              <View className='sheet-legend-item'>
                <View className='sheet-dot sheet-item-right' />
                <Text>答对</Text>
              </View>
              <View className='sheet-legend-item'>
                <View className='sheet-dot sheet-item-wrong' />
                <Text>答错</Text>
              </View>
              <View className='sheet-legend-item'>
                <View className='sheet-dot sheet-item-answered' />
                <Text>已作答待提交</Text>
              </View>
              <View className='sheet-legend-item'>
                <View className='sheet-dot sheet-item-unanswered' />
                <Text>未答</Text>
              </View>
            </View>
          </View>
        </>
      )}
    </View>
  )
}