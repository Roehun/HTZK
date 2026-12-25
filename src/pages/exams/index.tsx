import { useCallback, useEffect, useState } from 'react'
import { Input, Text, View } from '@tarojs/components'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { api } from '../../services/api'
import { checkSession, goLogin } from '../../services/auth'
import type { ExamItem, MyResultItem } from '../../services/types'
import { formatDateTime } from '../../utils/format'
import './index.scss'

const FETCH_PAGE_SIZE = 100
const FETCH_MAX_PAGES = 10
const VISIBLE_STEP = 10

type ExamFilter = 'all' | 'ongoing' | 'upcoming' | 'finished'

const EXAM_FILTERS: Array<{ value: ExamFilter, label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'ongoing', label: '进行中' },
  { value: 'upcoming', label: '未开始' },
  { value: 'finished', label: '已结束' }
]

const matchesExamFilter = (exam: ExamItem, filter: ExamFilter) => {
  if (filter === 'all') {
    return true
  }
  if (filter === 'ongoing') {
    return exam.displayStatus === 3
  }
  if (filter === 'upcoming') {
    return exam.displayStatus === 2
  }
  return exam.displayStatus === 4 || exam.displayStatus === 5
}

type ResultFilter = 'all' | 'pending' | 'graded' | 'published'

const RESULT_FILTERS: Array<{ value: ResultFilter, label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'pending', label: '待阅卷' },
  { value: 'graded', label: '待发布' },
  { value: 'published', label: '已发布' }
]

const matchesResultFilter = (item: MyResultItem, filter: ResultFilter) => {
  if (filter === 'all') {
    return true
  }
  if (filter === 'pending') {
    return item.needGrading
  }
  if (filter === 'graded') {
    return item.status === 4
  }
  return item.status === 5
}

/** 分页拉取全量列表（最多 10 页，避免异常死循环），供本地搜索、筛选与分批展示 */
async function loadAllPages<T> (
  fetchPage: (page: number, pageSize: number) => Promise<{ items: T[], total: number }>
): Promise<{ items: T[], total: number }> {
  const all: T[] = []
  let page = 1
  let total = 0
  while (page <= FETCH_MAX_PAGES) {
    const res = await fetchPage(page, FETCH_PAGE_SIZE)
    total = res.total
    if (res.items.length === 0) {
      break
    }
    all.push(...res.items)
    if (all.length >= total) {
      break
    }
    page += 1
  }
  return { items: all, total }
}

export default function Exams () {
  const router = useRouter()
  const tab = router.params.tab
  const view: 'all' | 'exams' | 'results' = tab === 'exams' ? 'exams' : tab === 'results' ? 'results' : 'all'
  const showExams = view !== 'results'
  const showResults = view !== 'exams'
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [guest, setGuest] = useState(false)
  const [exams, setExams] = useState<ExamItem[]>([])
  const [results, setResults] = useState<MyResultItem[]>([])
  const [resultsTotal, setResultsTotal] = useState(0)
  const [keyword, setKeyword] = useState('')
  const [filter, setFilter] = useState<ExamFilter>('all')
  const [visibleCount, setVisibleCount] = useState(VISIBLE_STEP)
  const [resultKeyword, setResultKeyword] = useState('')
  const [resultFilter, setResultFilter] = useState<ResultFilter>('all')
  const [resultVisibleCount, setResultVisibleCount] = useState(VISIBLE_STEP)

  useEffect(() => {
    void Taro.setNavigationBarTitle({ title: view === 'results' ? '我的成绩' : '我的考试' })
  }, [view])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const ready = await checkSession()
    if (!ready) {
      setGuest(true)
      setExams([])
      setResults([])
      setResultsTotal(0)
      setLoading(false)
      return
    }
    setGuest(false)
    try {
      const [examData, resultData] = await Promise.all([
        showExams
          ? loadAllPages((page, pageSize) => api.myExams(page, pageSize))
          : Promise.resolve({ items: [] as ExamItem[], total: 0 }),
        showResults
          ? loadAllPages((page, pageSize) => api.myResults(page, pageSize))
          : Promise.resolve({ items: [] as MyResultItem[], total: 0 })
      ])
      setExams(examData.items)
      setResults(resultData.items)
      setResultsTotal(resultData.total)
      setVisibleCount(VISIBLE_STEP)
      setResultVisibleCount(VISIBLE_STEP)
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [showExams, showResults])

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

  if (guest) {
    return (
      <View className='page'>
        <Text className='page-title'>{view === 'results' ? '我的成绩' : '我的考试'}</Text>
        <View className='state'>
          <Text className='state-title'>登录后查看考试与成绩</Text>
          <Text>登录后可查看授权范围内的考试安排与个人成绩</Text>
          <View className='state-action' onClick={goLogin}>去登录</View>
        </View>
      </View>
    )
  }

  if (loading) {
    return (
      <View className='page'>
        <View className='state'>
          <Text className='state-title'>正在加载</Text>
          <Text>请稍候…</Text>
        </View>
      </View>
    )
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

  const trimmedKeyword = keyword.trim()
  const normalizedKeyword = trimmedKeyword.toLowerCase()
  const keywordMatched = normalizedKeyword
    ? exams.filter((exam) => exam.name.toLowerCase().includes(normalizedKeyword))
    : exams
  const filterCounts: Record<ExamFilter, number> = {
    all: keywordMatched.length,
    ongoing: keywordMatched.filter((exam) => matchesExamFilter(exam, 'ongoing')).length,
    upcoming: keywordMatched.filter((exam) => matchesExamFilter(exam, 'upcoming')).length,
    finished: keywordMatched.filter((exam) => matchesExamFilter(exam, 'finished')).length
  }
  const filteredExams = keywordMatched.filter((exam) => matchesExamFilter(exam, filter))
  const visibleExams = filteredExams.slice(0, visibleCount)

  const trimmedResultKeyword = resultKeyword.trim()
  const normalizedResultKeyword = trimmedResultKeyword.toLowerCase()
  const resultKeywordMatched = normalizedResultKeyword
    ? results.filter((item) => item.examName.toLowerCase().includes(normalizedResultKeyword))
    : results
  const resultFilterCounts: Record<ResultFilter, number> = {
    all: resultKeywordMatched.length,
    pending: resultKeywordMatched.filter((item) => matchesResultFilter(item, 'pending')).length,
    graded: resultKeywordMatched.filter((item) => matchesResultFilter(item, 'graded')).length,
    published: resultKeywordMatched.filter((item) => matchesResultFilter(item, 'published')).length
  }
  const filteredResults = resultKeywordMatched.filter((item) => matchesResultFilter(item, resultFilter))
  const visibleResults = filteredResults.slice(0, resultVisibleCount)

  return (
    <View className='page'>
      <Text className='page-title'>{view === 'results' ? '我的成绩' : '我的考试'}</Text>
      <Text className='page-subtitle'>
        {view === 'results' ? '仅展示你的考试成绩与阅卷状态' : '仅展示你参考范围内的考试'}
      </Text>

      {showExams && exams.length > 0 && (
        <>
          <View className='exam-search'>
            <Input
              className='input exam-search-input'
              value={keyword}
              placeholder='搜索考试名称'
              confirmType='search'
              onInput={(event) => {
                setKeyword(event.detail.value)
                setVisibleCount(VISIBLE_STEP)
              }}
            />
            {keyword ? (
              <Text
                className='exam-search-clear'
                onClick={() => {
                  setKeyword('')
                  setVisibleCount(VISIBLE_STEP)
                }}
              >
                清除
              </Text>
            ) : null}
          </View>
          <View className='exam-filters'>
            {EXAM_FILTERS.map((item) => (
              <View
                key={item.value}
                className={`exam-filter ${filter === item.value ? 'exam-filter-active' : ''}`}
                onClick={() => {
                  setFilter(item.value)
                  setVisibleCount(VISIBLE_STEP)
                }}
              >
                <Text>{item.label} {filterCounts[item.value]}</Text>
              </View>
            ))}
          </View>
        </>
      )}

      {showExams && (
      <View className='section'>
        {exams.length === 0 ? (
          <View className='state'>
            <Text className='state-title'>暂无可参加的考试</Text>
            <Text>管理员发布考试后会在这里出现</Text>
          </View>
        ) : (
          <>
            <View className='section-header'>
              <Text className='section-title'>考试列表</Text>
              <Text className='tag tag-muted'>{filteredExams.length} / {exams.length}</Text>
            </View>
            {filteredExams.length === 0 ? (
              <View className='state'>
                <Text className='state-title'>没有符合条件的考试</Text>
                <Text>
                  {trimmedKeyword ? `没有找到名称包含“${trimmedKeyword}”的考试` : '当前筛选条件下暂无考试'}
                </Text>
              </View>
            ) : (
              <>
                {visibleExams.map((exam) => (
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
                ))}
                {filteredExams.length > visibleCount && (
                  <View
                    className='btn btn-ghost exam-load-more'
                    onClick={() => setVisibleCount((count) => count + VISIBLE_STEP)}
                  >
                    加载更多（还有 {filteredExams.length - visibleCount} 场）
                  </View>
                )}
              </>
            )}
          </>
        )}
      </View>
      )}

      {showResults && (
      <View className='section'>
        <View className='section-header'>
          <Text className='section-title'>成绩记录</Text>
          {resultsTotal > 0 && <Text className='tag tag-muted'>共 {resultsTotal} 条</Text>}
        </View>

        {results.length === 0 ? (
          <View className='card'><Text className='card-meta'>暂无成绩记录</Text></View>
        ) : (
          <>
            <View className='exam-search'>
              <Input
                className='input exam-search-input'
                value={resultKeyword}
                placeholder='搜索成绩对应的考试名称'
                confirmType='search'
                onInput={(event) => {
                  setResultKeyword(event.detail.value)
                  setResultVisibleCount(VISIBLE_STEP)
                }}
              />
              {resultKeyword ? (
                <Text
                  className='exam-search-clear'
                  onClick={() => {
                    setResultKeyword('')
                    setResultVisibleCount(VISIBLE_STEP)
                  }}
                >
                  清除
                </Text>
              ) : null}
            </View>
            <View className='exam-filters'>
              {RESULT_FILTERS.map((item) => (
                <View
                  key={item.value}
                  className={`exam-filter ${resultFilter === item.value ? 'exam-filter-active' : ''}`}
                  onClick={() => {
                    setResultFilter(item.value)
                    setResultVisibleCount(VISIBLE_STEP)
                  }}
                >
                  <Text>{item.label} {resultFilterCounts[item.value]}</Text>
                </View>
              ))}
            </View>

            {filteredResults.length === 0 ? (
              <View className='state'>
                <Text className='state-title'>没有符合条件的成绩记录</Text>
                <Text>
                  {trimmedResultKeyword ? `没有找到名称包含“${trimmedResultKeyword}”的考试记录` : '当前筛选条件下暂无成绩记录'}
                </Text>
              </View>
            ) : (
              <>
                {visibleResults.map((item) => (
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
                ))}
                {filteredResults.length > resultVisibleCount && (
                  <View
                    className='btn btn-ghost exam-load-more'
                    onClick={() => setResultVisibleCount((count) => count + VISIBLE_STEP)}
                  >
                    加载更多成绩（还有 {filteredResults.length - resultVisibleCount} 条）
                  </View>
                )}
              </>
            )}
          </>
        )}
      </View>
      )}
    </View>
  )
}