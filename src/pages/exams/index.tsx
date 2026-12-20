import { useCallback, useState } from 'react'
import { Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api } from '../../services/api'
import type { ExamItem, MyResultItem } from '../../services/types'
import { formatDateTime } from '../../utils/format'
import './index.scss'

export default function Exams () {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exams, setExams] = useState<ExamItem[]>([])
  const [results, setResults] = useState<MyResultItem[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [examPage, resultPage] = await Promise.all([api.myExams(1, 50), api.myResults(1, 20)])
      setExams(examPage.items)
      setResults(resultPage.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useDidShow(() => {
    void load()
  })

  const openExam = (exam: ExamItem) => {
    if (exam.attemptStatus === 1 && exam.attemptId) {
      void Taro.navigateTo({ url: `/pages/exam/attempt?id=${exam.attemptId}` })
      return
    }
    void Taro.navigateTo({ url: `/pages/exam/detail?id=${exam.id}` })
  }

  if (loading) {
    return <View className='page'><View className='state'><Text>正在加载考试…</Text></View></View>
  }

  if (error) {
    return (
      <View className='page'>
        <View className='state'>
          <Text className='state-title'>加载失败</Text>
          <Text>{error}</Text>
          <View className='state-action' onClick={load}>重新加载</View>
        </View>
      </View>
    )
  }

  return (
    <View className='page'>
      <Text className='page-title'>我的考试</Text>
      <Text className='page-subtitle'>仅展示你参考范围内的考试</Text>

      <View className='section'>
        {exams.length === 0 ? (
          <View className='state'>
            <Text className='state-title'>暂无可参加的考试</Text>
            <Text>管理员发布考试后会在这里出现</Text>
          </View>
        ) : (
          exams.map((exam) => (
            <View className='card' key={exam.id}>
              <View className='card-row'>
                <Text className='card-title'>{exam.name}</Text>
                <Text className={exam.canEnter ? 'tag' : 'tag tag-muted'}>{exam.displayStatusText}</Text>
              </View>
              <Text className='card-meta'>
                时间 {formatDateTime(exam.startAt)} ~ {formatDateTime(exam.endAt)}
              </Text>
              <Text className='card-meta'>
                时长 {exam.durationMinutes} 分钟 · 总分 {exam.totalScore} · 及格 {exam.passScore} · 剩余 {exam.remainingAttempts} 次
              </Text>
              {exam.attemptStatusText ? (
                <Text className='card-meta'>我的状态：{exam.attemptStatusText}{exam.totalScoreOfAttempt ? ` · 得分 ${exam.totalScoreOfAttempt}` : ''}</Text>
              ) : null}
              <View className='exam-actions'>
                {exam.attemptStatus === 1 && exam.attemptId ? (
                  <View className='btn' onClick={() => Taro.navigateTo({ url: `/pages/exam/attempt?id=${exam.attemptId}` })}>
                    继续作答
                  </View>
                ) : exam.canEnter ? (
                  <View className='btn' onClick={() => openExam(exam)}>去考试</View>
                ) : exam.attemptId && exam.attemptStatus && exam.attemptStatus >= 4 ? (
                  <View
                    className='btn btn-ghost'
                    onClick={() => Taro.navigateTo({ url: `/pages/exam/result?id=${exam.attemptId}` })}
                  >
                    查看成绩
                  </View>
                ) : (
                  <View className='btn btn-disabled'>不可参加</View>
                )}
              </View>
            </View>
          ))
        )}
      </View>

      <View className='section'>
        <View className='section-header'>
          <Text className='section-title'>成绩记录</Text>
        </View>
        {results.length === 0 ? (
          <View className='card'><Text className='card-meta'>暂无成绩记录</Text></View>
        ) : (
          results.map((item) => (
            <View
              className='card'
              key={item.attemptId}
              onClick={() => Taro.navigateTo({ url: `/pages/exam/result?id=${item.attemptId}` })}
            >
              <View className='card-row'>
                <Text className='card-title'>{item.examName}</Text>
                <Text className='tag tag-muted'>{item.statusText}</Text>
              </View>
              <Text className='card-meta'>提交时间 {formatDateTime(item.submittedAt)}</Text>
              <Text className='card-meta'>
                {item.totalScore !== null ? `总分 ${item.totalScore}` : `客观题 ${item.objectiveScore}`}
                {item.isPass !== null ? ` · ${item.isPass === 1 ? '及格' : '不及格'}` : ''}
              </Text>
            </View>
          ))
        )}
      </View>
    </View>
  )
}
