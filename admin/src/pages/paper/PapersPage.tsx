import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  Card,
  Form,
  Input,
  message,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { paperApi, PaperItem } from '../../api/paper';
import {
  formatDateTime,
  PAPER_STATUS_LABELS,
  PAPER_STATUS_OPTIONS,
  QUESTION_TYPE_LABELS,
} from '../../utils/dict';

function paperStatusColor(status: number): string {
  if (status === 2) return 'green';
  if (status === 3) return 'orange';
  return 'default';
}

export default function PapersPage() {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [rows, setRows] = useState<PaperItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);

  const fetchList = useCallback(async (nextPage = page, nextSize = pageSize) => {
    setLoading(true);
    try {
      const values = form.getFieldsValue();
      const res = await paperApi.list({
        page: nextPage,
        pageSize: nextSize,
        keyword: values.keyword?.trim() || undefined,
        status: values.status,
      });
      setRows(res.items);
      setTotal(res.total);
    } catch {
      // 错误提示已在请求层统一处理
    } finally {
      setLoading(false);
    }
  }, [form, page, pageSize]);

  useEffect(() => {
    void fetchList(page, pageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize]);

  const handleSearch = () => {
    setPage(1);
    void fetchList(1, pageSize);
  };

  const handleReset = () => {
    form.resetFields();
    setPage(1);
    setLoading(true);
    paperApi
      .list({ page: 1, pageSize })
      .then((res) => {
        setRows(res.items);
        setTotal(res.total);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  };

  const handleStatus = async (record: PaperItem, status: number) => {
    try {
      await paperApi.setStatus(record.id, status);
      message.success(status === 2 ? '试卷已发布' : status === 3 ? '试卷已停用' : '已恢复为草稿');
      void fetchList(page, pageSize);
    } catch {
      // 已提示
    }
  };

  const handleDelete = async (record: PaperItem) => {
    try {
      await paperApi.remove(record.id);
      message.success('删除成功');
      if (rows.length === 1 && page > 1) {
        setPage(page - 1);
      } else {
        void fetchList(page, pageSize);
      }
    } catch {
      // 已提示
    }
  };

  const columns: ColumnsType<PaperItem> = [
    {
      title: '试卷名称',
      dataIndex: 'name',
      width: 240,
      render: (value: string, record) => (
        <Space direction="vertical" size={0}>
          <span style={{ fontWeight: 500 }}>{value}</span>
          {record.description ? (
            <span style={{ color: '#999', fontSize: 12 }}>{record.description}</span>
          ) : null}
        </Space>
      ),
    },
    {
      title: '组卷方式',
      dataIndex: 'composeType',
      width: 100,
      render: (value: number) => (
        <Tag color={value === 1 ? 'blue' : 'purple'}>{value === 1 ? '手工组卷' : '随机组卷'}</Tag>
      ),
    },
    {
      title: '启用题型',
      dataIndex: 'enabledTypes',
      width: 220,
      render: (types: number[]) => (
        <Space size={[0, 4]} wrap>
          {(types ?? []).map((type) => (
            <Tag key={type}>{QUESTION_TYPE_LABELS[type] ?? type}</Tag>
          ))}
        </Space>
      ),
    },
    { title: '题数', dataIndex: 'questionCount', width: 80 },
    {
      title: '总分',
      dataIndex: 'totalScore',
      width: 90,
      render: (value: number | string) => `${Number(value ?? 0)} 分`,
    },
    {
      title: '多选判分',
      dataIndex: 'multiChoiceStrategy',
      width: 110,
      render: (value: number) => (value === 2 ? '半分制' : '全对得分'),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (value: number) => (
        <Tag color={paperStatusColor(value)}>{PAPER_STATUS_LABELS[value] ?? value}</Tag>
      ),
    },
    { title: '版本', dataIndex: 'version', width: 70, render: (v: number) => `v${v}` },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      width: 170,
      render: (value: string) => formatDateTime(value),
    },
    {
      title: '操作',
      key: 'action',
      width: 250,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4} wrap>
          <Button type="link" size="small" onClick={() => navigate(`/papers/${record.id}/edit`)}>
            编辑
          </Button>
          {record.status !== 2 ? (
            <Popconfirm title="确认发布该试卷？" onConfirm={() => handleStatus(record, 2)}>
              <Button type="link" size="small">
                发布
              </Button>
            </Popconfirm>
          ) : null}
          {record.status !== 3 ? (
            <Popconfirm title="确认停用该试卷？" onConfirm={() => handleStatus(record, 3)}>
              <Button type="link" size="small" danger>
                停用
              </Button>
            </Popconfirm>
          ) : null}
          <Popconfirm title="删除后不可恢复，确认删除该试卷？" onConfirm={() => handleDelete(record)}>
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card
      title="试卷管理"
      extra={
        <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/papers/new')}>
          新建试卷
        </Button>
      }
    >
      <Form form={form} layout="inline" className="filters">
        <Form.Item name="keyword" label="试卷名称">
          <Input placeholder="请输入试卷名称关键词" allowClear style={{ width: 200 }} onPressEnter={handleSearch} />
        </Form.Item>
        <Form.Item name="status" label="状态">
          <Select placeholder="全部" allowClear style={{ width: 130 }} options={PAPER_STATUS_OPTIONS} />
        </Form.Item>
        <Form.Item>
          <Space>
            <Button type="primary" onClick={handleSearch}>
              查询
            </Button>
            <Button icon={<ReloadOutlined />} onClick={handleReset}>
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