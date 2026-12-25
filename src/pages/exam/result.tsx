import { useCallback, useEffect, useState } from 'react'
import { Text, View } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { api } from '../../services/api'
import type { AttemptResult } from '../../services/types'
import { answerText, formatDateTime, formatDuration, questionTypeText } from '../../utils/format'
import './result.scss'

const JUDGE_OPTIONS = [
  { optionKey: 'true', content: '正确' },
  { optionKey: 'false', content: '错误' }
]

/** 判断题答案兼容 true/false、1/0、对/错、正确/错误 几种写法 */
function normalizeJudgeKey (value: unknown): string {
  const text = String(value ?? '').trim().toLowerCase()
  if (['true', '1', '对', '正确'].includes(text)) {
    return 'true'
  }
  if (['false', '0', '错', '错误'].includes(text)) {
    return 'false'
  }
  return text
}

export default function ExamResult () {
  const router = useRouter()
  const attemptId = router.params.id || ''
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [result, setResult] = useState<AttemptResult | null>(null)

  const load = useCallback(async () => {
    if (!attemptId) {
      setError('成绩记录缺失')
      setLoading(false)
      return
    }
    try {
      setResult(await api.attemptResult(attemptId))
      setLoading(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : '成绩加载失败')
      setLoading(false)
    }
  }, [attemptId])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) {
    return <View className='page'><View className='state'><Text>正在加载成绩…</Text></View></View>
  }

  if (error || !result) {
    return (
      <View className='page'>
        <View className='state'>
          <Text className='state-title'>成绩不可用</Text>
          <Text>{error}</Text>
          <View className='state-action' onClick={() => Taro.navigateBack()}>返回</View>
        </View>
      </View>
    )
  }

  const published = result.totalScore !== null

  return (
    <View className='page'>
      <View className='result-hero'>
        <Text className='result-exam'>{result.examName}</Text>
        <Text className='result-score'>{published ? result.totalScore : result.objectiveScore}</Text>
        <Text className='result-label'>
          {published
            ? `总分 / 及格 ${result.passScore}`
            : result.needGrading ? '客观题得分' : '客观题得分（总分待发布）'}
        </Text>
        <Text className='result-status'>
          {result.statusText}
          {result.isPass === 1 ? ' · 及格' : result.isPass === 0 ? ' · 不及格' : ''}
        </Text>
      </View>

      <View className='card'>
        <View className='result-row'>
          <Text className='result-key'>交卷时间</Text>
          <Text className='result-value'>{formatDateTime(result.submittedAt)}</Text>
        </View>
        <View className='result-row'>
          <Text className='result-key'>作答用时</Text>
          <Text className='result-value'>{formatDuration(result.durationSeconds)}</Text>
        </View>
        <View className='result-row'>
          <Text className='result-key'>客观题</Text>
          <Text className='result-value'>{result.objectiveScore}</Text>
        </View>
        {result.subjectiveScore !== null && (
          <View className='result-row'>
            <Text className='result-key'>主观题</Text>
            <Text className='result-value'>{result.subjectiveScore}</Text>
          </View>
        )}
      </View>

      {result.needGrading && (
        <View className='card'>
          <Text className='card-title'>阅卷进行中</Text>
          <Text className='card-text'>本场考试含问答题，阅卷完成后成绩才会发布，请稍后查看。</Text>
        </View>
      )}

      {!result.needGrading && (!published || !result.analysisVisible) && (
        <View className='card'>
          {!published && (
            <>
              <Text className='card-title'>成绩待发布</Text>
              <Text className='card-text'>客观题已自动判分（{result.objectiveScore} 分），总分与是否及格将在管理员发布成绩后显示。</Text>
            </>
          )}
          {!result.analysisVisible && (
            <Text className='card-text'>解析尚未开放，开放时间以考试通知为准。</Text>
          )}
        </View>
      )}

      <View className='section'>
        <View className='section-header'>
          <Text className='section-title'>答题详情</Text>
        </View>
        {result.questions.map((question, index) => (
          <View className='card' key={question.questionId}>
            <View className='card-row'>
              <Text className='tag'>{questionTypeText(question.type)}</Text>
              <Text className='card-meta'>{index + 1} / {result.questions.length} · {question.maxScore} 分</Text>
            </View>
            <Text className='card-text'>{question.stem}</Text>
            {question.type !== 5 && question.type !== 4 && (() => {
              const isJudge = question.type === 3
              const options = isJudge
                ? JUDGE_OPTIONS.map((option) => ({ ...option, isCorrect: null as number | null }))
                : question.options
              return (
                <View style={{ marginTop: '12rpx' }}>
                  {options.map((option) => {
                    const mine = isJudge
                      ? normalizeJudgeKey(question.myAnswer) === option.optionKey
                      : Array.isArray(question.myAnswer)
                        ? (question.myAnswer as string[]).includes(option.optionKey)
                        : question.myAnswer === option.optionKey
                    const correct = isJudge
                      ? question.standardAnswer !== null && normalizeJudgeKey(question.standardAnswer) === option.optionKey
                      : option.isCorrect === 1
                    return (
                      <Text
                        key={option.optionKey}
                        className={`result-option ${mine ? 'result-option-mine' : ''}`}
                      >
                        {isJudge ? option.content : `${option.optionKey}. ${option.content}`}
                        {correct ? ' ✓' : ''}
                      </Text>
                    )
                  })}
                </View>
              )
            })()}
            <View className='divider' />
            <Text className='card-meta'>我的答案：{answerText(question.myAnswer, question.type)}</Text>
            {question.standardAnswer !== null && (
              <Text className='card-meta'>标准答案：{answerText(question.standardAnswer, question.type)}</Text>
            )}
            {question.blankAnswers.length > 0 && (
              <Text className='card-meta'>
                可接受答案：{question.blankAnswers.map((blank) => `第${blank.blankIndex}空 ${blank.acceptableAnswers.join('/')}`).join('；')}
              </Text>
            )}
            {question.score !== null && (
              <Text className={`card-meta ${question.isCorrect === 1 ? 'answer-correct' : question.isCorrect === 0 ? 'answer-wrong' : ''}`}>
                得分：{question.score} / {question.maxScore}
                {question.gradingStatus === 1 ? '（待阅卷）' : ''}
              </Text>
            )}
            {question.analysis ? <Text className='card-text'>解析：{question.analysis}</Text> : null}
          </View>
        ))}
      </View>
    </View>
  )
}
