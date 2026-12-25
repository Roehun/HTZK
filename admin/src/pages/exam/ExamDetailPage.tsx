import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Progress,
  Row,
  Select,
  Space,
  Spin,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DownloadOutlined, ReloadOutlined } from '@ant-design/icons';
import {
  AttemptItem,
  examApi,
  ExamItem,
  ExamStatistics,
  GradeRevisionItem,
  GradingProgress,
  QuestionStatisticsItem,
} from '../../api/exam';
import { downloadFile } from '../../api/client';
import {
  ATTEMPT_STATUS_LABELS,
  examStatusColor,
  formatDateTime,
  formatDuration,
  QUESTION_TYPE_LABELS,
  SCOPE_TYPE_LABELS,
} from '../../utils/dict';

export default function ExamDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [reviseForm] = Form.useForm();

  const [detail, setDetail] = useState<ExamItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [actionLoading, setActionLoading] = useState(false);

  const [attempts, setAttempts] = useState<AttemptItem[]>([]);
  const [attemptsTotal, setAttemptsTotal] = useState(0);
  const [attemptsPage, setAttemptsPage] = useState(1);
  const [attemptsPageSize, setAttemptsPageSize] = useState(10);
  const [attemptsLoading, setAttemptsLoading] = useState(false);

  const [statistics, setStatistics] = useState<ExamStatistics | null>(null);
  const [questionStats, setQuestionStats] = useState<QuestionStatisticsItem[]>([]);
  const [progress, setProgress] = useState<GradingProgress | null>(null);
  const [tabLoading, setTabLoading] = useState(false);

  const [reviseTarget, setReviseTarget] = useState<AttemptItem | null>(null);
  const [revising, setRevising] = useState(false);
  const [revisionTarget, setRevisionTarget] = useState<AttemptItem | null>(null);
  const [revisions, setRevisions] = useState<GradeRevisionItem[]>([]);
  const [revisionsLoading, setRevisionsLoading] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await examApi.detail(id);
      setDetail(data);
    } catch {
      // 已提示
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const loadAttempts = useCallback(
    async (page: number, pageSize: number) => {
      if (!id) return;
      setAttemptsLoading(true);
      try {
        const res = await examApi.attempts(id, { page, pageSize });
        setAttempts(res.items);
        setAttemptsTotal(res.total);
      } catch {
        // 已提示
      } finally {
        setAttemptsLoading(false);
      }
    },
    [id],
  );

  const loadQuestionStats = useCallback(async () => {
    if (!id) return;
    try {
      const res = await examApi.questionStatistics(id);
      setQuestionStats(res);
    } catch {
      // 已提示
    }
  }, [id]);

  useEffect(() => {
    if (!id || loading) return;
    if (activeTab === 'attempts') {
      void loadAttempts(attemptsPage, attemptsPageSize);
    } else if (activeTab === 'statistics') {
      setTabLoading(true);
      examApi
        .statistics(id)
        .then((res) => setStatistics(res))
        .catch(() => undefined)
        .finally(() => setTabLoading(false));
    } else if (activeTab === 'questions') {
      setTabLoading(true);
      loadQuestionStats().finally(() => setTabLoading(false));
    } else if (activeTab === 'progress') {
      setTabLoading(true);
      examApi
        .gradingProgress(id)
        .then((res) => setProgress(res))
        .catch(() => undefined)
        .finally(() => setTabLoading(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, id, loading, attemptsPage, attemptsPageSize]);

  const questionOptions = useMemo(
    () =>
      questionStats.map((item, index) => ({
        value: item.questionId,
        label: `第${index + 1}题【${QUESTION_TYPE_LABELS[item.type] ?? item.type}】${item.stem.slice(0, 40)}${
          item.stem.length > 40 ? '...' : ''
        }`,
      })),
    [questionStats],
  );

  const handlePublish = async () => {
    if (!id) return;
    try {
      await examApi.publish(id);
      message.success('考试已发布');
      void loadDetail();
    } catch {
      // 已提示
    }
  };

  const handleClose = async () => {
    if (!id) return;
    try {
      const res = await examApi.close(id);
      message.success(`考试已关闭，自动交卷 ${res.autoSubmitted ?? 0} 人次`);
      void loadDetail();
    } catch {
      // 已提示
    }
  };

  const handlePublishScores = async () => {
    if (!id) return;
    setActionLoading(true);
    try {
      const res = await examApi.publishScores(id);
      message.success(`成绩发布成功，共发布 ${res.published ?? 0} 条`);
      void loadDetail();
    } catch {
      // 已提示
    } finally {
      setActionLoading(false);
    }
  };

  const handleAutoSubmit = async () => {
    if (!id) return;
    setActionLoading(true);
    try {
      const res = await examApi.autoSubmit(id);
      message.success(`已触发自动交卷，共 ${res.submitted ?? 0} 人次`);
      void loadDetail();
    } catch {
      // 已提示
    } finally {
      setActionLoading(false);
    }
  };

  const handleExport = () => {
    if (!id) return;
    void downloadFile(`/admin/exams/${id}/export-scores`, undefined, `exam-${id}-scores.xlsx`);
  };

  const openRevise = (record: AttemptItem) => {
    setReviseTarget(record);
    reviseForm.resetFields();
    if (questionStats.length === 0) {
      void loadQuestionStats();
    }
  };

  const submitRevise = async () => {
    if (!reviseTarget) return;
    let values;
    try {
      values = await reviseForm.validateFields();
    } catch {
      return;
    }
    setRevising(true);
    try {
      await examApi.reviseScore(reviseTarget.attemptId, {
        questionId: values.questionId,
        revisedScore: Number(values.revisedScore),
        reason: values.reason?.trim(),
      });
      message.success('改分成功');
      setReviseTarget(null);
      void loadAttempts(attemptsPage, attemptsPageSize);
      if (activeTab === 'statistics' && id) {
        examApi.statistics(id).then(setStatistics).catch(() => undefined);
      }
    } catch {
      // 已提示
    } finally {
      setRevising(false);
    }
  };

  const openRevisions = async (record: AttemptItem) => {
    setRevisionTarget(record);
    setRevisions([]);
    setRevisionsLoading(true);
    try {
      const res = await examApi.revisions(record.attemptId);
      setRevisions(res);
    } catch {
      // 已提示
    } finally {
      setRevisionsLoading(false);
    }
  };

  const attemptColumns: ColumnsType<AttemptItem> = [
    { title: '序号', dataIndex: 'attemptNo', width: 70 },
    {
      title: '考生',
      key: 'employee',
      width: 160,
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <span>
            {record.employeeName}（{record.employeeNo}）
          </span>
          <span style={{ color: '#999', fontSize: 12 }}>{record.departmentName ?? '-'}</span>
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'statusText',
      width: 100,
      render: (value: string, record) => (
        <Space direction="vertical" size={0}>
          <Tag>{value || ATTEMPT_STATUS_LABELS[record.status] || record.status}</Tag>
          {record.autoSubmitted === 1 ? <Tag color="orange">自动交卷</Tag> : null}
        </Space>
      ),
    },
    { title: '客观分', dataIndex: 'objectiveScore', width: 90, render: (v: number | string) => Number(v) },
    { title: '主观分', dataIndex: 'subjectiveScore', width: 90, render: (v: number | string) => Number(v) },
    { title: '总分', dataIndex: 'totalScore', width: 90, render: (v: number | string) => Number(v) },
    {
      title: '是否及格',
      dataIndex: 'isPass',
      width: 90,
      render: (v: number | null) =>
        v === 1 ? <Tag color="green">及格</Tag> : v === 0 ? <Tag color="red">不及格</Tag> : '-',
    },
    { title: '开始时间', dataIndex: 'startedAt', width: 170, render: (v: string | null) => formatDateTime(v) },
    { title: '交卷时间', dataIndex: 'submittedAt', width: 170, render: (v: string | null) => formatDateTime(v) },
    {
      title: '用时',
      dataIndex: 'durationSeconds',
      width: 110,
      render: (v: number | null) => formatDuration(v),
    },
    {
      title: '操作',
      key: 'action',
      width: 160,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4}>
          <Button type="link" size="small" onClick={() => openRevise(record)}>
            改分
          </Button>
          <Button type="link" size="small" onClick={() => openRevisions(record)}>
            改分记录
          </Button>
        </Space>
      ),
    },
  ];

  const questionColumns: ColumnsType<QuestionStatisticsItem> = [
    { title: '序号', key: 'index', width: 60, render: (_, __, index) => index + 1 },
    {
      title: '题型',
      dataIndex: 'type',
      width: 85,
      render: (v: number) => <Tag>{QUESTION_TYPE_LABELS[v] ?? v}</Tag>,
    },
    { title: '题干', dataIndex: 'stem', ellipsis: true },
    { title: '满分', dataIndex: 'maxScore', width: 70, render: (v: number | string) => Number(v) },
    { title: '作答人数', dataIndex: 'answeredCount', width: 90 },
    { title: '答对人数', dataIndex: 'correctCount', width: 90 },
    {
      title: '正确率',
      dataIndex: 'correctRate',
      width: 90,
      render: (v: number | string) => `${Number(v)}%`,
    },
    {
      title: '平均分',
      dataIndex: 'averageScore',
      width: 80,
      render: (v: number | string) => Number(v),
    },
    {
      title: '选项分布',
      key: 'dist',
      width: 260,
      render: (_, record) =>
        record.optionDistribution?.length ? (
          <Space direction="vertical" size={2} style={{ width: '100%' }}>
            {record.optionDistribution.map((opt) => (
              <div key={opt.optionKey} style={{ fontSize: 12 }}>
                <span style={{ display: 'inline-block', width: 90, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {opt.optionKey}. {opt.content}
                </span>
                <span style={{ marginLeft: 4 }}>
                  {opt.count} 人（{Number(opt.rate)}%）
                </span>
              </div>
            ))}
          </Space>
        ) : (
          '-'
        ),
    },
  ];

  if (loading) {
    return (
      <Card>
        <div style={{ textAlign: 'center', padding: 60 }}>
          <Spin size="large" />
        </div>
      </Card>
    );
  }

  if (!detail) {
    return (
      <Card>
        <Typography.Text type="secondary">考试不存在或已被删除</Typography.Text>
        <div style={{ marginTop: 16 }}>
          <Button onClick={() => navigate('/exams')}>返回列表</Button>
        </div>
      </Card>
    );
  }

  const overviewTab = (
    <>
      <Descriptions bordered column={3} size="small" style={{ marginBottom: 16 }}>
        <Descriptions.Item label="考试名称">{detail.name}</Descriptions.Item>
        <Descriptions.Item label="状态">
          <Tag color={examStatusColor(detail.displayStatusText)}>{detail.displayStatusText}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="使用试卷">{detail.paperName}</Descriptions.Item>
        <Descriptions.Item label="题数/总分">
          {detail.questionCount} 题 / {Number(detail.totalScore)} 分
        </Descriptions.Item>
        <Descriptions.Item label="及格分">{Number(detail.passScore)} 分</Descriptions.Item>
        <Descriptions.Item label="考试时长">{detail.durationMinutes} 分钟</Descriptions.Item>
        <Descriptions.Item label="开考时间">{formatDateTime(detail.startAt)}</Descriptions.Item>
        <Descriptions.Item label="结束时间">{formatDateTime(detail.endAt)}</Descriptions.Item>
        <Descriptions.Item label="允许作答次数">{detail.attemptLimit} 次</Descriptions.Item>
        <Descriptions.Item label="题目乱序">{detail.shuffleQuestion === 1 ? '开启' : '关闭'}</Descriptions.Item>
        <Descriptions.Item label="选项乱序">{detail.shuffleOption === 1 ? '开启' : '关闭'}</Descriptions.Item>
        <Descriptions.Item label="成绩展示策略">
          {detail.scoreVisibleStrategy === 2 ? '发布后显示总分' : '交卷显示客观分'}
        </Descriptions.Item>
        <Descriptions.Item label="解析开放方式">
          {detail.analysisOpenType === 1
            ? '考试结束后'
            : detail.analysisOpenType === 2
              ? '成绩发布后'
              : `指定时间 ${formatDateTime(detail.analysisOpenAt)}`}
        </Descriptions.Item>
        <Descriptions.Item label="作答/交卷">
          {detail.attemptCount} / {detail.submittedCount}
        </Descriptions.Item>
        <Descriptions.Item label="发布时间">{formatDateTime(detail.publishedAt)}</Descriptions.Item>
        <Descriptions.Item label="考试说明" span={3}>
          {detail.description || '-'}
        </Descriptions.Item>
        <Descriptions.Item label="参考人员范围" span={3}>
          {detail.scopes?.length ? (
            <Space wrap>
              {detail.scopes.map((scope, index) => (
                <Tag key={index} color="blue">
                  {scope.scopeType === 1
                    ? SCOPE_TYPE_LABELS[1]
                    : `${SCOPE_TYPE_LABELS[scope.scopeType] ?? scope.scopeType}：${scope.targetName ?? scope.targetId}${
                        scope.scopeType === 2 && scope.includeChildren === 1 ? '（含下级）' : ''
                      }`}
                </Tag>
              ))}
            </Space>
          ) : (
            '-'
          )}
        </Descriptions.Item>
      </Descriptions>

      <Space wrap>
        {detail.status === 1 ? (
          <>
            <Button onClick={() => navigate(`/exams/${detail.id}/edit`)}>编辑考试</Button>
            <Popconfirm title="发布后将生成试卷快照且不可再修改，确认发布？" onConfirm={handlePublish}>
              <Button type="primary">发布考试</Button>
            </Popconfirm>
            <Popconfirm title="确认删除该考试？" onConfirm={async () => {
              try {
                await examApi.remove(detail.id);
                message.success('删除成功');
                navigate('/exams');
              } catch {
                // 已提示
              }
            }}>
              <Button danger>删除考试</Button>
            </Popconfirm>
          </>
        ) : null}
        {detail.status === 2 ? (
          <Popconfirm title="关闭考试后，进行中的作答将按已保存答案自动交卷，确认关闭？" onConfirm={handleClose}>
            <Button danger>关闭考试</Button>
          </Popconfirm>
        ) : null}
        {detail.status !== 1 ? (
          <>
            <Popconfirm title="确认发布本场考试的成绩？存在待阅卷任务时将无法发布。" onConfirm={handlePublishScores}>
              <Button type="primary" loading={actionLoading}>
                发布成绩
              </Button>
            </Popconfirm>
            <Popconfirm title="将为所有已过期但仍在作答的记录触发自动交卷，确认继续？" onConfirm={handleAutoSubmit}>
              <Button loading={actionLoading}>触发自动交卷</Button>
            </Popconfirm>
          </>
        ) : null}
        <Button icon={<DownloadOutlined />} onClick={handleExport}>
          导出成绩
        </Button>
      </Space>
      {detail.status === 1 ? (
        <div style={{ color: '#999', fontSize: 12, marginTop: 8 }}>
          草稿状态发布后即可查看作答记录、统计、阅卷进度并发布成绩。
        </div>
      ) : null}
    </>
  );

  const attemptsTab = (
    <>
      <div className="page-toolbar" style={{ marginBottom: 12 }}>
        <Button icon={<ReloadOutlined />} onClick={() => loadAttempts(attemptsPage, attemptsPageSize)}>
          刷新
        </Button>
      </div>
      <Table
        rowKey="attemptId"
        size="small"
        loading={attemptsLoading}
        columns={attemptColumns}
        dataSource={attempts}
        scroll={{ x: 1400 }}
        pagination={{
          current: attemptsPage,
          pageSize: attemptsPageSize,
          total: attemptsTotal,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条`,
          onChange: (nextPage, nextSize) => {
            setAttemptsPage(nextPage);
            setAttemptsPageSize(nextSize);
          },
        }}
      />
    </>
  );

  const statisticsTab = tabLoading ? (
    <div style={{ textAlign: 'center', padding: 60 }}>
      <Spin />
    </div>
  ) : statistics ? (
    <>
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={4}>
          <Card size="small">
            <Statistic title="应考人数" value={statistics.expectedCount} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="实考人数" value={statistics.attemptedCount} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="未考人数" value={statistics.notAttemptedCount} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="已交卷" value={statistics.submittedCount} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="待阅卷" value={statistics.gradingPendingCount} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="及格人数" value={statistics.passedCount} />
          </Card>
        </Col>
      </Row>
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card size="small">
            <Statistic title="及格率" value={Number(statistics.passRate)} suffix="%" precision={2} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="平均分" value={Number(statistics.averageScore)} precision={2} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="最高分" value={Number(statistics.maxScore)} precision={2} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="最低分" value={Number(statistics.minScore)} precision={2} />
          </Card>
        </Col>
      </Row>
      <Card size="small" title="分数分布">
        {statistics.distribution?.length ? (
          statistics.distribution.map((item) => {
            const totalCount = statistics.distribution.reduce((sum, d) => sum + d.count, 0);
            const percent = totalCount > 0 ? Math.round((item.count / totalCount) * 100) : 0;
            return (
              <div key={item.label} style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ width: 140 }}>{item.label}</span>
                <Progress percent={percent} style={{ flex: 1, margin: '0 12px' }} />
                <span style={{ width: 80, textAlign: 'right' }}>{item.count} 人</span>
              </div>
            );
          })
        ) : (
          <Typography.Text type="secondary">暂无分数分布数据</Typography.Text>
        )}
      </Card>
    </>
  ) : (
    <Typography.Text type="secondary">暂无统计数据</Typography.Text>
  );

  const questionsTab = (
    <Table
      rowKey="questionId"
      size="small"
      loading={tabLoading}
      columns={questionColumns}
      dataSource={questionStats}
      pagination={false}
      locale={{ emptyText: '暂无题目统计数据' }}
    />
  );

  const progressTab = tabLoading ? (
    <div style={{ textAlign: 'center', padding: 60 }}>
      <Spin />
    </div>
  ) : progress ? (
    <>
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={4}>
          <Card size="small">
            <Statistic title="阅卷任务总数" value={progress.totalTasks} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="已阅卷" value={progress.graded} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="待阅卷" value={progress.pending} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="待分配" value={progress.unassigned} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="待阅卷作答" value={progress.gradingAttemptCount} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="完成进度" value={Number(progress.percent)} suffix="%" precision={2} />
          </Card>
        </Col>
      </Row>
      <div style={{ marginBottom: 16 }}>
        <Progress percent={Number(progress.percent)} />
      </div>
      <div className="page-toolbar" style={{ marginBottom: 12 }}>
        <Button type="primary" onClick={() => navigate(`/grading?examId=${detail.id}`)}>
          前往阅卷中心处理
        </Button>
      </div>
      <Table
        rowKey="questionId"
        size="small"
        dataSource={progress.questions ?? []}
        pagination={false}
        locale={{ emptyText: '暂无阅卷任务' }}
        columns={[
          {
            title: '题目ID',
            dataIndex: 'questionId',
            width: 120,
            render: (v: string) => {
              const matched = questionStats.find((q) => q.questionId === v);
              return matched ? `第${questionStats.indexOf(matched) + 1}题` : v;
            },
          },
          { title: '任务总数', dataIndex: 'total', width: 100 },
          { title: '已阅卷', dataIndex: 'graded', width: 100 },
          { title: '待阅卷', dataIndex: 'pending', width: 100 },
          { title: '待分配', dataIndex: 'unassigned', width: 100 },
        ]}
      />
    </>
  ) : (
    <Typography.Text type="secondary">暂无阅卷进度数据</Typography.Text>
  );

  return (
    <Card
      title={
        <Space>
          <span>{detail.name}</span>
          <Tag color={examStatusColor(detail.displayStatusText)}>{detail.displayStatusText}</Tag>
        </Space>
      }
      extra={
        <Space wrap>
          <Button onClick={() => navigate('/exams')}>返回列表</Button>
          {detail.status === 1 ? (
            <Button onClick={() => navigate(`/exams/${detail.id}/edit`)}>编辑</Button>
          ) : null}
          {detail.status !== 1 ? (
            <>
              <Button type="primary" loading={actionLoading} onClick={handlePublishScores}>
                发布成绩
              </Button>
              <Button icon={<DownloadOutlined />} onClick={handleExport}>
                导出成绩
              </Button>
            </>
          ) : null}
        </Space>
      }
    >
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'overview', label: '概览与操作', children: overviewTab },
          { key: 'attempts', label: '作答记录', children: attemptsTab },
          { key: 'statistics', label: '考试统计', children: statisticsTab },
          { key: 'questions', label: '题目统计', children: questionsTab },
          { key: 'progress', label: '阅卷进度', children: progressTab },
        ]}
      />

      <Modal
        title={`改分 - ${reviseTarget?.employeeName ?? ''}`}
        open={Boolean(reviseTarget)}
        confirmLoading={revising}
        onCancel={() => setReviseTarget(null)}
        onOk={submitRevise}
        okText="确认改分"
        destroyOnClose
      >
        <Form form={reviseForm} layout="vertical">
          <Form.Item name="questionId" label="题目" rules={[{ required: true, message: '请选择要改分的题目' }]}>
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="请选择题目"
              options={questionOptions}
            />
          </Form.Item>
          <Form.Item
            name="revisedScore"
            label="修改后分数"
            rules={[{ required: true, message: '请输入修改后分数' }]}
          >
            <InputNumber min={0} max={1000} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="reason"
            label="改分原因"
            rules={[
              { required: true, message: '请填写改分原因' },
              { max: 500, message: '原因不能超过 500 个字符' },
            ]}
          >
            <Input.TextArea rows={3} maxLength={500} showCount placeholder="请说明改分原因，将记录到改分日志" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`改分记录 - ${revisionTarget?.employeeName ?? ''}`}
        open={Boolean(revisionTarget)}
        footer={null}
        width={760}
        onCancel={() => setRevisionTarget(null)}
        destroyOnClose
      >
        <Table
          rowKey="id"
          size="small"
          loading={revisionsLoading}
          dataSource={revisions}
          pagination={false}
          locale={{ emptyText: '暂无改分记录' }}
          columns={[
            {
              title: '题目',
              dataIndex: 'questionId',
              render: (v: string) => {
                const idx = questionStats.findIndex((q) => q.questionId === v);
                return idx >= 0 ? `第${idx + 1}题` : v;
              },
            },
            { title: '原分数', dataIndex: 'originalScore', render: (v: number | string) => Number(v) },
            { title: '新分数', dataIndex: 'revisedScore', render: (v: number | string) => Number(v) },
            { title: '改分原因', dataIndex: 'reason' },
            { title: '操作人ID', dataIndex: 'operatorAdminId' },
            { title: '改分时间', dataIndex: 'createdAt', render: (v: string) => formatDateTime(v) },
          ]}
        />
      </Modal>
    </Card>
  );
}