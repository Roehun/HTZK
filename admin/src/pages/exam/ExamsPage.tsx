import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Form, Input, message, Popconfirm, Select, Space, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { examApi, ExamItem } from '../../api/exam';
import { examStatusColor, formatDateTime, EXAM_STATUS_OPTIONS } from '../../utils/dict';

export default function ExamsPage() {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [rows, setRows] = useState<ExamItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);

  const fetchList = useCallback(
    async (nextPage = page, nextSize = pageSize, useForm = true) => {
      setLoading(true);
      try {
        const values = useForm ? form.getFieldsValue() : {};
        const res = await examApi.list({
          page: nextPage,
          pageSize: nextSize,
          keyword: values.keyword?.trim() || undefined,
          status: values.status,
        });
        setRows(res.items);
        setTotal(res.total);
      } catch {
        // 已提示
      } finally {
        setLoading(false);
      }
    },
    [form, page, pageSize],
  );

  useEffect(() => {
    void fetchList(page, pageSize, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize]);

  const handlePublish = async (record: ExamItem) => {
    try {
      await examApi.publish(record.id);
      message.success('考试已发布');
      void fetchList(page, pageSize, false);
    } catch {
      // 已提示
    }
  };

  const handleClose = async (record: ExamItem) => {
    try {
      const res = await examApi.close(record.id);
      message.success(`考试已关闭，自动交卷 ${res.autoSubmitted ?? 0} 人次`);
      void fetchList(page, pageSize, false);
    } catch {
      // 已提示
    }
  };

  const handleDelete = async (record: ExamItem) => {
    try {
      await examApi.remove(record.id);
      message.success('删除成功');
      if (rows.length === 1 && page > 1) {
        setPage(page - 1);
      } else {
        void fetchList(page, pageSize, false);
      }
    } catch {
      // 已提示
    }
  };

  const columns: ColumnsType<ExamItem> = [
    {
      title: '考试名称',
      dataIndex: 'name',
      width: 220,
      render: (value: string, record) => (
        <Space direction="vertical" size={0}>
          <span style={{ fontWeight: 500 }}>{value}</span>
          <span style={{ color: '#999', fontSize: 12 }}>使用试卷：{record.paperName}</span>
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'displayStatusText',
      width: 100,
      render: (value: string) => <Tag color={examStatusColor(value)}>{value}</Tag>,
    },
    {
      title: '题数/总分',
      key: 'score',
      width: 120,
      render: (_, record) => `${record.questionCount} 题 / ${Number(record.totalScore)} 分`,
    },
    {
      title: '开考时间',
      dataIndex: 'startAt',
      width: 170,
      render: (value: string) => formatDateTime(value),
    },
    {
      title: '结束时间',
      dataIndex: 'endAt',
      width: 170,
      render: (value: string) => formatDateTime(value),
    },
    {
      title: '时长/次数',
      key: 'duration',
      width: 120,
      render: (_, record) => `${record.durationMinutes} 分钟 / ${record.attemptLimit} 次`,
    },
    {
      title: '及格分',
      dataIndex: 'passScore',
      width: 80,
      render: (value: number | string) => Number(value),
    },
    {
      title: '作答/交卷',
      key: 'attempt',
      width: 100,
      render: (_, record) => `${record.attemptCount} / ${record.submittedCount}`,
    },
    {
      title: '操作',
      key: 'action',
      width: 260,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4} wrap>
          <Button type="link" size="small" onClick={() => navigate(`/exams/${record.id}`)}>
            详情/统计
          </Button>
          {record.status === 1 ? (
            <>
              <Button type="link" size="small" onClick={() => navigate(`/exams/${record.id}/edit`)}>
                编辑
              </Button>
              <Popconfirm title="发布后将生成试卷快照且不可再修改，确认发布？" onConfirm={() => handlePublish(record)}>
                <Button type="link" size="small">
                  发布
                </Button>
              </Popconfirm>
              <Popconfirm title="确认删除该考试？" onConfirm={() => handleDelete(record)}>
                <Button type="link" size="small" danger>
                  删除
                </Button>
              </Popconfirm>
            </>
          ) : null}
          {record.status === 2 ? (
            <Popconfirm title="关闭考试后，进行中的作答将按已保存答案自动交卷，确认关闭？" onConfirm={() => handleClose(record)}>
              <Button type="link" size="small" danger>
                关闭
              </Button>
            </Popconfirm>
          ) : null}
        </Space>
      ),
    },
  ];

  return (
    <Card
      title="考试管理"
      extra={
        <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/exams/new')}>
          创建考试
        </Button>
      }
    >
      <Form form={form} layout="inline" className="filters">
        <Form.Item name="keyword" label="考试名称">
          <Input placeholder="请输入考试名称关键词" allowClear style={{ width: 200 }} onPressEnter={() => {
            setPage(1);
            void fetchList(1, pageSize, true);
          }} />
        </Form.Item>
        <Form.Item name="status" label="状态">
          <Select placeholder="全部" allowClear style={{ width: 130 }} options={EXAM_STATUS_OPTIONS} />
        </Form.Item>
        <Form.Item>
          <Space>
            <Button
              type="primary"
              onClick={() => {
                setPage(1);
                void fetchList(1, pageSize, true);
              }}
            >
              查询
            </Button>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => {
                form.resetFields();
                setPage(1);
                void fetchList(1, pageSize, false);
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
        scroll={{ x: 1400 }}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条`,
          onChange: (nextPage, nextSize) => {
            setPage(nextPage);
            setPageSize(nextSize);
          },
        }}
      />
    </Card>
  );
}