import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Input,
  InputNumber,
  message,
  Row,
  Space,
  Spin,
  Statistic,
  Tag,
  Typography,
} from 'antd';
import { gradingApi, GradingDetail } from '../../api/exam';
import {
  formatAnswer,
  formatDateTime,
  GRADING_TASK_STATUS_LABELS,
  gradingTaskStatusColor,
  QUESTION_TYPE_LABELS,
} from '../../utils/dict';

export default function GradingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [detail, setDetail] = useState<GradingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [rubricScores, setRubricScores] = useState<Record<string, number>>({});
  const [totalScore, setTotalScore] = useState<number | null>(null);
  const [comment, setComment] = useState('');

  const applyRecord = useCallback((data: GradingDetail) => {
    const nextRubric: Record<string, number> = {};
    if (data.question.rubrics?.length) {
      data.question.rubrics.forEach((rubric) => {
        nextRubric[rubric.id] = 0;
      });
      (data.record?.rubricScores ?? []).forEach((item) => {
        const key = item.rubric_id ?? item.rubricId;
        if (key) {
          nextRubric[key] = Number(item.score ?? 0);
        }
      });
    }
    setRubricScores(nextRubric);
    setTotalScore(data.record ? Number(data.record.totalScore) : null);
    setComment(data.record?.comment ?? '');
  }, []);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await gradingApi.detail(id);
      setDetail(data);
      applyRecord(data);
    } catch {
      // 已提示
    } finally {
      setLoading(false);
    }
  }, [id, applyRecord]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const hasRubrics = Boolean(detail?.question.rubrics?.length);

  const rubricTotal = useMemo(() => {
    if (!detail?.question.rubrics?.length) return 0;
    return (
      Math.round(
        detail.question.rubrics.reduce((sum, rubric) => sum + Number(rubricScores[rubric.id] ?? 0), 0) * 100,
      ) / 100
    );
  }, [detail, rubricScores]);

  const effectiveTotal = hasRubrics ? rubricTotal : totalScore;

  const locked = detail ? detail.status !== 2 && detail.status !== 1 : true;
  const maxScore = detail ? Number(detail.maxScore) : 0;

  const handleGrade = async (draft: boolean) => {
    if (!detail) return;
    let score = effectiveTotal;
    if (score === null || score === undefined || Number.isNaN(Number(score))) {
      message.error('请填写评分分数');
      return;
    }
    score = Number(score);
    if (score < 0) {
      message.error('评分不能为负数');
      return;
    }
    if (score > maxScore + 0.001) {
      message.error(`评分不能超过本题满分 ${maxScore} 分`);
      return;
    }
    if (hasRubrics) {
      for (const rubric of detail.question.rubrics) {
        const value = Number(rubricScores[rubric.id] ?? 0);
        if (value > Number(rubric.score) + 0.001) {
          message.error(`要点“${rubric.content}”得分不能超过 ${Number(rubric.score)} 分`);
          return;
        }
      }
    }
    setSubmitting(true);
    try {
      await gradingApi.grade(detail.taskId, {
        rubricScores: hasRubrics
          ? detail.question.rubrics.map((rubric) => ({
              rubricId: rubric.id,
              score: Number(rubricScores[rubric.id] ?? 0),
            }))
          : undefined,
        totalScore: score,
        comment: comment.trim() || undefined,
        draft,
      });
      message.success(draft ? '评分已暂存' : '评分已提交');
      if (!draft) {
        navigate('/grading');
      } else {
        void loadDetail();
      }
    } catch {
      // 已提示
    } finally {
      setSubmitting(false);
    }
  };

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
        <Typography.Text type="secondary">阅卷任务不存在或无权访问</Typography.Text>
        <div style={{ marginTop: 16 }}>
          <Button onClick={() => navigate('/grading')}>返回阅卷中心</Button>
        </div>
      </Card>
    );
  }

  const question = detail.question;

  return (
    <Card
      title={
        <Space>
          <span>匿名阅卷</span>
          <Tag color={gradingTaskStatusColor(detail.status)}>
            {detail.statusText || GRADING_TASK_STATUS_LABELS[detail.status] || detail.status}
          </Tag>
        </Space>
      }
      extra={
        <Space wrap>
          <Button onClick={() => navigate('/grading')}>返回列表</Button>
          {!locked ? (
            <>
              <Button loading={submitting} onClick={() => handleGrade(true)}>
                暂存
              </Button>
              <Button type="primary" loading={submitting} onClick={() => handleGrade(false)}>
                提交评分
              </Button>
            </>
          ) : null}
        </Space>
      }
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="匿名评分：已隐藏考生姓名、工号、部门等身份信息，请仅依据作答内容客观评分。"
      />

      {locked ? (
        <Alert
          type={detail.status === 3 ? 'success' : 'warning'}
          showIcon
          style={{ marginBottom: 16 }}
          message={
            detail.status === 3
              ? '该任务已提交评分，当前仅可查看。如需调整分数，请联系考务管理员在考试作答记录中执行改分。'
              : '该任务当前状态不可评分。'
          }
        />
      ) : null}

      <Descriptions bordered size="small" column={4} style={{ marginBottom: 16 }}>
        <Descriptions.Item label="考试名称" span={2}>
          {detail.examName}
        </Descriptions.Item>
        <Descriptions.Item label="本题满分">{maxScore} 分</Descriptions.Item>
        <Descriptions.Item label="截止时间">
          {detail.deadlineAt ? (
            <span style={{ color: detail.deadlineAt && new Date(detail.deadlineAt).getTime() < Date.now() ? '#cf1322' : undefined }}>
              {formatDateTime(detail.deadlineAt)}
            </span>
          ) : (
            '-'
          )}
        </Descriptions.Item>
      </Descriptions>

      <Row gutter={16}>
        <Col span={14}>
          <Card
            size="small"
            title={
              <Space>
                <Tag>{QUESTION_TYPE_LABELS[question.type] ?? question.type}</Tag>
                <span>题目内容</span>
              </Space>
            }
            style={{ marginBottom: 16 }}
          >
            <Typography.Paragraph style={{ whiteSpace: 'pre-wrap', fontSize: 15 }}>
              {question.stem}
            </Typography.Paragraph>
            {question.options?.length ? (
              <div style={{ marginTop: 12 }}>
                {question.options.map((option) => (
                  <div key={option.optionKey} style={{ padding: '4px 0' }}>
                    <Tag>{option.optionKey}</Tag>
                    <span>{option.content}</span>
                  </div>
                ))}
              </div>
            ) : null}
            <Divider style={{ margin: '12px 0' }} />
            <div style={{ marginBottom: 8 }}>
              <Typography.Text strong>参考答案：</Typography.Text>
              <span style={{ whiteSpace: 'pre-wrap' }}>{formatAnswer(question.standardAnswer)}</span>
            </div>
            {question.analysis ? (
              <div>
                <Typography.Text strong>题目解析：</Typography.Text>
                <span style={{ whiteSpace: 'pre-wrap' }}>{question.analysis}</span>
              </div>
            ) : null}
          </Card>

          <Card size="small" title="考生作答（匿名）">
            <div
              style={{
                whiteSpace: 'pre-wrap',
                minHeight: 120,
                padding: 12,
                background: '#fafafa',
                border: '1px solid #f0f0f0',
                borderRadius: 6,
                fontSize: 15,
                lineHeight: 1.8,
              }}
            >
              {formatAnswer(detail.answer)}
            </div>
          </Card>
        </Col>

        <Col span={10}>
          <Card size="small" title="评分">
            {hasRubrics ? (
              <>
                <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
                  请按评分要点给分，总得分将自动按要点合计计算。
                </Typography.Paragraph>
                {question.rubrics.map((rubric) => (
                  <div
                    key={rubric.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '8px 0',
                      borderBottom: '1px dashed #f0f0f0',
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div>{rubric.content}</div>
                      <div style={{ color: '#999', fontSize: 12 }}>要点满分 {Number(rubric.score)} 分</div>
                    </div>
                    <InputNumber
                      min={0}
                      max={Number(rubric.score)}
                      disabled={locked}
                      value={rubricScores[rubric.id] ?? 0}
                      onChange={(value) =>
                        setRubricScores((prev) => ({ ...prev, [rubric.id]: Number(value ?? 0) }))
                      }
                      style={{ width: 100 }}
                      addonAfter="分"
                    />
                  </div>
                ))}
              </>
            ) : (
              <div style={{ marginBottom: 16 }}>
                <div style={{ marginBottom: 8 }}>本题得分（满分 {maxScore} 分）</div>
                <InputNumber
                  min={0}
                  max={maxScore}
                  disabled={locked}
                  value={totalScore ?? undefined}
                  onChange={(value) => setTotalScore(value === null ? null : Number(value))}
                  style={{ width: '100%' }}
                  addonAfter="分"
                  placeholder="请输入得分"
                />
              </div>
            )}

            <div style={{ margin: '16px 0' }}>
              <Statistic
                title="当前总得分"
                value={effectiveTotal ?? 0}
                suffix={`/ ${maxScore} 分`}
                valueStyle={{ color: '#1677ff', fontSize: 22 }}
              />
            </div>

            <div style={{ marginBottom: 8 }}>评语（选填）</div>
            <Input.TextArea
              rows={4}
              maxLength={1000}
              showCount
              disabled={locked}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="可填写评分说明或给考生的建议"
            />
          </Card>
        </Col>
      </Row>
    </Card>
  );
}