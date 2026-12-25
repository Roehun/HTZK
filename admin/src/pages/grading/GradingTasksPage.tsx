import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  message,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  Tag,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ReloadOutlined, UserSwitchOutlined } from '@ant-design/icons';
import { examApi, ExamItem, GraderItem, GradingTaskItem, gradingApi } from '../../api/exam';
import { useAuth } from '../../context/AuthContext';
import {
  formatDateTime,
  GRADING_TASK_STATUS_LABELS,
  GRADING_TASK_STATUS_OPTIONS,
  gradingTaskStatusColor,
} from '../../utils/dict';

export default function GradingTasksPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { admin, hasAnyRole } = useAuth();
  const canManage = hasAnyRole(['EXAM_ADMIN']);
  const [form] = Form.useForm();

  const [rows, setRows] = useState<GradingTaskItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [exams, setExams] = useState<ExamItem[]>([]);

  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [assignOpen, setAssignOpen] = useState(false);
  const [graders, setGraders] = useState<GraderItem[]>([]);
  const [gradersLoading, setGradersLoading] = useState(false);
  const [graderId, setGraderId] = useState<string | undefined>(undefined);
  const [assigning, setAssigning] = useState(false);

  const initialExamId = searchParams.get('examId') ?? undefined;

  const fetchList = useCallback(
    async (nextPage: number, nextSize: number, query?: Record<string, unknown>) => {
      setLoading(true);
      try {
        const values = query ?? form.getFieldsValue();
        const res = await gradingApi.list({
          page: nextPage,
          pageSize: nextSize,
          examId: values.examId?.toString().trim() || undefined,
          status: values.status,
          mine: values.mine ?? undefined,
        });
        setRows(res.items);
        setTotal(res.total);
      } catch {
        // 已提示
      } finally {
        setLoading(false);
      }
    },
    [form],
  );

  useEffect(() => {
    form.setFieldsValue({ examId: initialExamId, status: undefined, mine: false });
    void fetchList(1, pageSize, { examId: initialExamId });
    if (canManage) {
      examApi
        .list({ page: 1, pageSize: 100 })
        .then((res) => setExams(res.items))
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const examOptions = useMemo(
    () => exams.map((exam) => ({ value: exam.id, label: exam.name })),
    [exams],
  );

  const openAssign = async () => {
    if (selectedKeys.length === 0) {
      message.warning('请先勾选需要分配的阅卷任务');
      return;
    }
    setGraderId(undefined);
    setAssignOpen(true);
    setGradersLoading(true);
    try {
      const list = await gradingApi.graders();
      setGraders(list);
    } catch {
      // 已提示
    } finally {
      setGradersLoading(false);
    }
  };

  const confirmAssign = async () => {
    if (!graderId) {
      message.warning('请选择阅卷员');
      return;
    }
    setAssigning(true);
    try {
      const res = await gradingApi.assign({ taskIds: selectedKeys, graderAdminId: graderId });
      message.success(`分配成功，共 ${res.assigned ?? selectedKeys.length} 条任务`);
      setAssignOpen(false);
      setSelectedKeys([]);
      void fetchList(page, pageSize);
    } catch {
      // 已提示
    } finally {
      setAssigning(false);
    }
  };

  const columns: ColumnsType<GradingTaskItem> = [
    {
      title: '考试名称',
      dataIndex: 'examName',
      width: 200,
      ellipsis: true,
      render: (value: string, record) => (
        <Space direction="vertical" size={0}>
          <span style={{ fontWeight: 500 }}>{value}</span>
          <span style={{ color: '#999', fontSize: 12 }}>作答ID：{record.attemptId}</span>
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'statusText',
      width: 150,
      render: (value: string, record) => (
        <Space size={4} wrap>
          <Tag color={gradingTaskStatusColor(record.status)}>
            {value || GRADING_TASK_STATUS_LABELS[record.status] || record.status}
          </Tag>
          {record.overdue ? <Tag color="red">已超时</Tag> : null}
        </Space>
      ),
    },
    {
      title: '阅卷员',
      dataIndex: 'graderName',
      width: 130,
      render: (value: string | null) => value || <Tag>未分配</Tag>,
    },
    { title: '分配时间', dataIndex: 'assignedAt', width: 170, render: (v: string | null) => formatDateTime(v) },
    { title: '截止时间', dataIndex: 'deadlineAt', width: 170, render: (v: string | null) => formatDateTime(v) },
    { title: '提交时间', dataIndex: 'submittedAt', width: 170, render: (v: string | null) => formatDateTime(v) },
    {
      title: '操作',
      key: 'action',
      width: 110,
      fixed: 'right',
      render: (_, record) => (
        <Button type="link" size="small" onClick={() => navigate(`/grading/${record.id}`)}>
          {record.status === 3 ? '查看评分' : '去阅卷'}
        </Button>
      ),
    },
  ];

  const search = () => {
    setPage(1);
    setSelectedKeys([]);
    void fetchList(1, pageSize);
  };

  return (
    <Card
      title="阅卷中心"
      extra={
        canManage ? (
          <Button type="primary" icon={<UserSwitchOutlined />} disabled={selectedKeys.length === 0} onClick={openAssign}>
            批量分配阅卷员{selectedKeys.length > 0 ? `（${selectedKeys.length}）` : ''}
          </Button>
        ) : null
      }
    >
      {!canManage ? (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={`当前登录账号：${admin?.name ?? ''}，仅展示分配给本人的阅卷任务，评分过程对考生信息匿名。`}
        />
      ) : null}

      <Form form={form} layout="inline" className="filters">
        <Form.Item name="examId" label="考试">
          {canManage ? (
            <Select allowClear showSearch optionFilterProp="label" placeholder="全部考试" style={{ width: 220 }} options={examOptions} />
          ) : (
            <Input allowClear placeholder="考试ID（选填）" style={{ width: 180 }} onPressEnter={search} />
          )}
        </Form.Item>
        <Form.Item name="status" label="状态">
          <Select allowClear placeholder="全部" style={{ width: 130 }} options={GRADING_TASK_STATUS_OPTIONS} />
        </Form.Item>
        <Form.Item name="mine" label="只看我的" valuePropName="checked">
          <Switch />
        </Form.Item>
        <Form.Item>
          <Space>
            <Button type="primary" onClick={search}>
              查询
            </Button>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => {
                form.setFieldsValue({ examId: undefined, status: undefined, mine: false });
                setPage(1);
                setSelectedKeys([]);
                void fetchList(1, pageSize, {});
              }}
            >
              重置
            </Button>
          </Space>
        </Form.Item>
      </Form>

      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={rows}
        scroll={{ x: 1200 }}
        rowSelection={
          canManage
            ? {
                selectedRowKeys: selectedKeys,
                onChange: (keys) => setSelectedKeys(keys as string[]),
                getCheckboxProps: (record) => ({
                  disabled: record.status === 3 || record.status === 4,
                }),
              }
            : undefined
        }
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条`,
          onChange: (nextPage, nextSize) => {
            setPage(nextPage);
            setPageSize(nextSize);
            setSelectedKeys([]);
            void fetchList(nextPage, nextSize);
          },
        }}
      />

      <Modal
        title={`批量分配阅卷员（已选 ${selectedKeys.length} 条任务）`}
        open={assignOpen}
        confirmLoading={assigning}
        onCancel={() => setAssignOpen(false)}
        onOk={confirmAssign}
        okText="确认分配"
        destroyOnClose
      >
        <div style={{ marginBottom: 8, color: '#666' }}>请选择阅卷员，已阅卷或已作废的任务不会被分配。</div>
        <Select
          showSearch
          optionFilterProp="label"
          loading={gradersLoading}
          value={graderId}
          onChange={setGraderId}
          placeholder="请选择阅卷员"
          style={{ width: '100%' }}
          options={graders.map((grader) => ({
            value: grader.id,
            label: `${grader.name}（${grader.account}）`,
          }))}
        />
        {!gradersLoading && graders.length === 0 ? (
          <div style={{ marginTop: 8, color: '#999' }}>暂无可分配的阅卷员（需具备阅卷员、考务管理员或系统管理员角色且账号启用）</div>
        ) : null}
      </Modal>
    </Card>
  );
}