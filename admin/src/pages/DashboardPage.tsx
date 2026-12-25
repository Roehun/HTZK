import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, Col, Empty, Row, Spin, Statistic, Typography } from 'antd';
import {
  AuditOutlined,
  BankOutlined,
  FileTextOutlined,
  ProfileOutlined,
  ReadOutlined,
  ReloadOutlined,
  ScheduleOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import type { EChartsCoreOption } from 'echarts/core';
import { useNavigate } from 'react-router-dom';
import { DashboardData, systemApi } from '../api/system';
import EChart from '../components/EChart';
import { useAuth } from '../context/AuthContext';
import { ATTEMPT_STATUS_LABELS, QUESTION_TYPE_LABELS, formatDateTime } from '../utils/dict';

interface StatCard {
  title: string;
  key: keyof DashboardData;
  icon: React.ReactNode;
  color: string;
  path?: string;
  roles?: string[];
}

const CARDS: StatCard[] = [
  { title: '在职员工', key: 'employeeCount', icon: <TeamOutlined />, color: '#1677ff', path: '/org/employees', roles: ['SYSTEM_ADMIN'] },
  { title: '部门数量', key: 'departmentCount', icon: <BankOutlined />, color: '#13c2c2', path: '/org/departments', roles: ['SYSTEM_ADMIN'] },
  { title: '启用题目', key: 'questionCount', icon: <ProfileOutlined />, color: '#722ed1', path: '/questions', roles: ['EXAM_ADMIN'] },
  { title: '试卷数量', key: 'paperCount', icon: <FileTextOutlined />, color: '#eb2f96', path: '/papers', roles: ['EXAM_ADMIN'] },
  { title: '进行中考试', key: 'ongoingExamCount', icon: <ScheduleOutlined />, color: '#fa8c16', path: '/exams', roles: ['EXAM_ADMIN'] },
  { title: '已发布公文', key: 'publishedDocumentCount', icon: <ReadOutlined />, color: '#52c41a', path: '/documents', roles: ['DOC_ADMIN'] },
  { title: '待阅卷任务', key: 'pendingGradingTaskCount', icon: <AuditOutlined />, color: '#f5222d', path: '/grading', roles: ['GRADER', 'EXAM_ADMIN'] },
  { title: '待阅卷作答', key: 'pendingGradingAttemptCount', icon: <AuditOutlined />, color: '#fa541c' },
  { title: '今日交卷', key: 'todaySubmissionCount', icon: <FileTextOutlined />, color: '#2f54eb' },
  { title: '今日公文阅读', key: 'todayDocumentReadCount', icon: <ReadOutlined />, color: '#08979c' },
];

const CHART_COLORS = ['#1677ff', '#13c2c2', '#722ed1', '#eb2f96', '#fa8c16', '#52c41a', '#f5222d', '#2f54eb'];

function renderEmpty() {
  return (
    <div style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无数据" />
    </div>
  );
}

export default function DashboardPage() {
  const { hasAnyRole } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await systemApi.dashboard();
      setData(result);
    } catch {
      // 错误已统一提示
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const trendOption = useMemo<EChartsCoreOption>(() => {
    const trend = data?.charts?.trend;
    return {
      color: ['#1677ff', '#52c41a'],
      tooltip: { trigger: 'axis' },
      legend: { data: ['交卷数', '公文阅读'], top: 0, right: 0 },
      grid: { left: 16, right: 16, top: 40, bottom: 8, containLabel: true },
      xAxis: { type: 'category', boundaryGap: false, data: trend?.labels ?? [], axisTick: { show: false } },
      yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { type: 'dashed' } } },
      series: [
        {
          name: '交卷数',
          type: 'line',
          smooth: true,
          symbolSize: 6,
          data: trend?.submissions ?? [],
          areaStyle: { opacity: 0.08 },
        },
        {
          name: '公文阅读',
          type: 'line',
          smooth: true,
          symbolSize: 6,
          data: trend?.documentReads ?? [],
          areaStyle: { opacity: 0.08 },
        },
      ],
    };
  }, [data]);

  const questionTypeData = useMemo(
    () =>
      (data?.charts?.questionTypes ?? [])
        .filter((item) => item.count > 0)
        .map((item) => ({ name: QUESTION_TYPE_LABELS[item.type] ?? String(item.type), value: item.count })),
    [data],
  );

  const questionTypeOption = useMemo<EChartsCoreOption>(
    () => ({
      color: CHART_COLORS,
      tooltip: { trigger: 'item', formatter: '{b}：{c} 题（{d}%）' },
      legend: { bottom: 0, icon: 'circle', itemWidth: 10, itemHeight: 10 },
      series: [
        {
          type: 'pie',
          radius: ['42%', '68%'],
          center: ['50%', '44%'],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
          label: { formatter: '{b}\n{c} 题' },
          data: questionTypeData,
        },
      ],
    }),
    [questionTypeData],
  );

  const departmentOption = useMemo<EChartsCoreOption>(() => {
    const list = [...(data?.charts?.departments ?? [])].reverse();
    return {
      color: ['#1677ff'],
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: '{b}：{c} 人' },
      grid: { left: 16, right: 40, top: 8, bottom: 8, containLabel: true },
      xAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { type: 'dashed' } } },
      yAxis: {
        type: 'category',
        data: list.map((item) => item.name),
        axisTick: { show: false },
        axisLine: { show: false },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 18,
          data: list.map((item) => item.count),
          itemStyle: { borderRadius: [0, 4, 4, 0] },
          label: { show: true, position: 'right' },
        },
      ],
    };
  }, [data]);

  const attemptStatusData = useMemo(
    () =>
      (data?.charts?.attemptStatuses ?? [])
        .filter((item) => item.count > 0)
        .map((item) => ({ name: ATTEMPT_STATUS_LABELS[item.status] ?? String(item.status), value: item.count })),
    [data],
  );

  const attemptStatusOption = useMemo<EChartsCoreOption>(
    () => ({
      color: ['#1677ff', '#fa8c16', '#722ed1', '#13c2c2', '#52c41a', '#8c8c8c'],
      tooltip: { trigger: 'item', formatter: '{b}：{c} 人次（{d}%）' },
      legend: { bottom: 0, icon: 'circle', itemWidth: 10, itemHeight: 10 },
      series: [
        {
          type: 'pie',
          radius: ['42%', '68%'],
          center: ['50%', '44%'],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
          label: { formatter: '{b}\n{c} 人次' },
          data: attemptStatusData,
        },
      ],
    }),
    [attemptStatusData],
  );

  return (
    <div>
      <div className="page-toolbar">
        <Typography.Title level={4} style={{ margin: 0 }}>
          工作台
        </Typography.Title>
        <div className="actions">
          {data && (
            <Typography.Text type="secondary">服务器时间：{formatDateTime(data.serverTime)}</Typography.Text>
          )}
          <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>
            刷新
          </Button>
        </div>
      </div>
      <Spin spinning={loading}>
        <Row gutter={[16, 16]}>
          {CARDS.map((card) => {
            const clickable = Boolean(card.path && (!card.roles || hasAnyRole(card.roles)));
            return (
              <Col key={String(card.key)} xs={24} sm={12} lg={8} xl={6} xxl={4}>
                <Card
                  hoverable={clickable}
                  onClick={() => {
                    if (clickable && card.path) {
                      navigate(card.path);
                    }
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 8,
                        background: `${card.color}14`,
                        color: card.color,
                        fontSize: 24,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {card.icon}
                    </div>
                    <Statistic title={card.title} value={Number(data?.[card.key] ?? 0)} />
                  </div>
                </Card>
              </Col>
            );
          })}
        </Row>

        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col xs={24} xl={16}>
            <Card title="近 7 天考试交卷与公文阅读" style={{ height: '100%' }}>
              <EChart option={trendOption} height={300} />
            </Card>
          </Col>
          <Col xs={24} xl={8}>
            <Card title="启用题目题型分布" style={{ height: '100%' }}>
              {questionTypeData.length > 0 ? <EChart option={questionTypeOption} height={300} /> : renderEmpty()}
            </Card>
          </Col>
          <Col xs={24} xl={12}>
            <Card title="各部门在职人数（前 8）">
              {(data?.charts?.departments?.length ?? 0) > 0 ? (
                <EChart option={departmentOption} height={300} />
              ) : (
                renderEmpty()
              )}
            </Card>
          </Col>
          <Col xs={24} xl={12}>
            <Card title="考试作答状态分布">
              {attemptStatusData.length > 0 ? (
                <EChart option={attemptStatusOption} height={300} />
              ) : (
                renderEmpty()
              )}
            </Card>
          </Col>
        </Row>
      </Spin>
    </div>
  );
}