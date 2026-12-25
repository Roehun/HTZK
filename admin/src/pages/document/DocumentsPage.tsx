import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Drawer,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PlusOutlined, ReloadOutlined, UploadOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import {
  documentApi,
  DocumentCategoryItem,
  DocumentItem,
  DocumentReadDetailItem,
  DocumentReadStatistics,
} from '../../api/document';
import DocumentImportModal from './DocumentImportModal';
import {
  DOCUMENT_STATUS_LABELS,
  DOCUMENT_STATUS_OPTIONS,
  documentStatusColor,
  formatDateTime,
  formatDuration,
} from '../../utils/dict';

export default function DocumentsPage() {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [publishForm] = Form.useForm();

  const [rows, setRows] = useState<DocumentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState<DocumentCategoryItem[]>([]);

  const [publishTarget, setPublishTarget] = useState<DocumentItem | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const [statsOpen, setStatsOpen] = useState(false);
  const [statsDoc, setStatsDoc] = useState<DocumentItem | null>(null);
  const [stats, setStats] = useState<DocumentReadStatistics | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsPage, setStatsPage] = useState(1);
  const [statsPageSize, setStatsPageSize] = useState(10);

  const fetchList = useCallback(
    async (nextPage: number, nextSize: number, query?: Record<string, unknown>) => {
      setLoading(true);
      try {
        const values = query ?? form.getFieldsValue();
        const res = await documentApi.list({
          page: nextPage,
          pageSize: nextSize,
          keyword: values.keyword?.trim() || undefined,
          categoryId: values.categoryId,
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
    [form],
  );

  const fetchStats = useCallback(async (docId: string, nextPage: number, nextSize: number) => {
    setStatsLoading(true);
    try {
      const res = await documentApi.readStatistics(docId, { page: nextPage, pageSize: nextSize });
      setStats(res);
    } catch {
      // 已提示
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchList(1, pageSize, {});
    documentApi
      .categoryList()
      .then((list) => setCategories(list))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const categoryOptions = useMemo(
    () => categories.map((item) => ({ value: item.id, label: item.name })),
    [categories],
  );

  const openPublish = (record: DocumentItem) => {
    setPublishTarget(record);
    publishForm.resetFields();
    if (record.expireAt) {
      publishForm.setFieldsValue({ expireAt: dayjs(record.expireAt) });
    }
  };

  const handlePublish = async () => {
    if (!publishTarget) return;
    let values;
    try {
      values = await publishForm.validateFields();
    } catch {
      return;
    }
    const publishAt: Dayjs | undefined = values.publishAt;
    const expireAt: Dayjs | undefined = values.expireAt;
    setPublishing(true);
    try {
      await documentApi.publish(publishTarget.id, {
        publishAt: publishAt ? publishAt.toISOString() : undefined,
        expireAt: expireAt ? expireAt.toISOString() : undefined,
      });
      message.success('公文已发布');
      setPublishTarget(null);
      void fetchList(page, pageSize);
    } catch {
      // 已提示
    } finally {
      setPublishing(false);
    }
  };

  const handleUnpublish = async (record: DocumentItem) => {
    try {
      await documentApi.unpublish(record.id);
      message.success('公文已下架');
      void fetchList(page, pageSize);
    } catch {
      // 已提示
    }
  };

  const handleDelete = async (record: DocumentItem) => {
    try {
      await documentApi.remove(record.id);
      message.success('公文已删除');
      if (rows.length === 1 && page > 1) {
        setPage(page - 1);
      } else {
        void fetchList(page, pageSize);
      }
    } catch {
      // 已提示
    }
  };

  const openStats = (record: DocumentItem) => {
    setStatsDoc(record);
    setStats(null);
    setStatsPage(1);
    setStatsPageSize(10);
    setStatsOpen(true);
    void fetchStats(record.id, 1, 10);
  };

  const columns: ColumnsType<DocumentItem> = [
    {
      title: '公文标题',
      dataIndex: 'title',
      width: 260,
      render: (value: string, record) => (
        <Space direction="vertical" size={0}>
          <Space size={4} wrap>
            {record.isTop === 1 ? <Tag color="red">置顶</Tag> : null}
            <span style={{ fontWeight: 500 }}>{value}</span>
          </Space>
          <span style={{ color: '#999', fontSize: 12 }}>
            {record.docNo ? `文号：${record.docNo}` : '暂无文号'}
            {record.issuer ? ` · ${record.issuer}` : ''}
          </span>
        </Space>
      ),
    },
    { title: '分类', dataIndex: 'categoryName', width: 130 },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (value: number) => (
        <Tag color={documentStatusColor(value)}>{DOCUMENT_STATUS_LABELS[value] ?? value}</Tag>
      ),
    },
    {
      title: '允许下载',
      dataIndex: 'allowDownload',
      width: 90,
      render: (value: number) => (value === 1 ? <Tag color="green">允许</Tag> : <Tag>禁止</Tag>),
    },
    {
      title: '阅读次数',
      dataIndex: 'readCount',
      width: 90,
      render: (value: number | undefined) => value ?? 0,
    },
    { title: '发布时间', dataIndex: 'publishAt', width: 170, render: (v: string | null) => formatDateTime(v) },
    { title: '失效时间', dataIndex: 'expireAt', width: 170, render: (v: string | null) => formatDateTime(v) },
    {
      title: '操作',
      key: 'action',
      width: 290,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4} wrap>
          <Button type="link" size="small" onClick={() => navigate(`/documents/${record.id}/edit`)}>
            编辑
          </Button>
          {record.status !== 2 ? (
            <Button type="link" size="small" onClick={() => openPublish(record)}>
              发布
            </Button>
          ) : (
            <Popconfirm title="下架后员工端将不再可见，确认下架？" onConfirm={() => handleUnpublish(record)}>
              <Button type="link" size="small" danger>
                下架
              </Button>
            </Popconfirm>
          )}
          <Button type="link" size="small" onClick={() => openStats(record)}>
            阅读统计
          </Button>
          {record.status !== 2 ? (
            <Popconfirm title="删除后不可恢复，确认删除该公文？" onConfirm={() => handleDelete(record)}>
              <Button type="link" size="small" danger>
                删除
              </Button>
            </Popconfirm>
          ) : null}
        </Space>
      ),
    },
  ];

  const detailColumns: ColumnsType<DocumentReadDetailItem> = [
    {
      title: '员工',
      key: 'employee',
      width: 160,
      render: (_, record) => `${record.employeeName}（${record.employeeNo}）`,
    },
    { title: '部门', dataIndex: 'departmentName', width: 140, render: (v: string | null) => v || '-' },
    {
      title: '结果',
      dataIndex: 'result',
      width: 80,
      render: (v: number) => (v === 1 ? <Tag color="green">成功</Tag> : <Tag color="red">失败</Tag>),
    },
    { title: '打开时间', dataIndex: 'openedAt', width: 170, render: (v: string) => formatDateTime(v) },
    { title: '停留时长', dataIndex: 'durationSeconds', width: 100, render: (v: number | null) => formatDuration(v) },
    { title: '客户端', dataIndex: 'clientInfo', ellipsis: true, render: (v: string | null) => v || '-' },
  ];

  return (
    <Card
      title="公文管理"
      extra={
        <Space>
          <Button onClick={() => navigate('/documents/categories')}>公文分类</Button>
          <Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)}>
            导入公文
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/documents/new')}>
            新建公文
          </Button>
        </Space>
      }
    >
      <Form form={form} layout="inline" className="filters">
        <Form.Item name="keyword" label="关键词">
          <Input
            placeholder="标题/文号/关键词"
            allowClear
            style={{ width: 200 }}
            onPressEnter={() => {
              setPage(1);
              void fetchList(1, pageSize);
            }}
          />
        </Form.Item>
        <Form.Item name="categoryId" label="分类">
          <Select allowClear placeholder="全部分类" style={{ width: 160 }} options={categoryOptions} />
        </Form.Item>
        <Form.Item name="status" label="状态">
          <Select allowClear placeholder="全部" style={{ width: 130 }} options={DOCUMENT_STATUS_OPTIONS} />
        </Form.Item>
        <Form.Item>
          <Space>
            <Button
              type="primary"
              onClick={() => {
                setPage(1);
                void fetchList(1, pageSize);
              }}
            >
              查询
            </Button>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => {
                form.resetFields();
                setPage(1);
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
        scroll={{ x: 1300 }}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条`,
          onChange: (nextPage, nextSize) => {
            setPage(nextPage);
            setPageSize(nextSize);
            void fetchList(nextPage, nextSize);
          },
        }}
      />

      <DocumentImportModal
        open={importOpen}
        categories={categories}
        onCancel={() => setImportOpen(false)}
        onSuccess={() => {
          setPage(1);
          void fetchList(1, pageSize);
        }}
      />

      <Modal
        title={`发布公文${publishTarget ? ` - ${publishTarget.title}` : ''}`}
        open={Boolean(publishTarget)}
        confirmLoading={publishing}
        onCancel={() => setPublishTarget(null)}
        onOk={handlePublish}
        okText="确认发布"
        destroyOnClose
      >
        <Typography.Paragraph type="secondary">
          发布前请确认已上传公文文件并配置可见范围。不填写发布时间时默认立即发布。
        </Typography.Paragraph>
        <Form form={publishForm} layout="vertical">
          <Form.Item name="publishAt" label="发布时间（选填）">
            <DatePicker showTime format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} placeholder="默认立即发布" />
          </Form.Item>
          <Form.Item
            name="expireAt"
            label="失效时间（选填）"
            dependencies={['publishAt']}
            rules={[
              ({ getFieldValue }) => ({
                validator(_, value: Dayjs | undefined) {
                  if (!value) return Promise.resolve();
                  const publishAt = (getFieldValue('publishAt') as Dayjs | undefined) ?? dayjs();
                  if (!value.isAfter(publishAt)) {
                    return Promise.reject(new Error('失效时间必须晚于发布时间'));
                  }
                  return Promise.resolve();
                },
              }),
            ]}
          >
            <DatePicker showTime format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} placeholder="到期后自动下架/过期" />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        title={`阅读统计${statsDoc ? ` - ${statsDoc.title}` : ''}`}
        width={960}
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        destroyOnClose
      >
        {stats ? (
          <>
            <Row gutter={16} style={{ marginBottom: 16 }}>
              <Col span={6}>
                <Card size="small">
                  <Statistic title="授权人数" value={stats.authorizedCount} />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic title="已读人数" value={stats.readEmployeeCount} />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic title="未读人数" value={stats.unreadEmployeeCount} />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic title="打开次数" value={stats.totalOpenCount} />
                </Card>
              </Col>
            </Row>
            <Descriptions size="small" bordered column={2} style={{ marginBottom: 16 }}>
              <Descriptions.Item label="公文标题">{stats.title}</Descriptions.Item>
              <Descriptions.Item label="公文ID">{stats.documentId}</Descriptions.Item>
            </Descriptions>
            <Table
              rowKey="id"
              size="small"
              loading={statsLoading}
              columns={detailColumns}
              dataSource={stats.details?.items ?? []}
              scroll={{ x: 800 }}
              pagination={{
                current: statsPage,
                pageSize: statsPageSize,
                total: stats.details?.total ?? 0,
                showSizeChanger: true,
                showTotal: (t) => `共 ${t} 条`,
                onChange: (nextPage, nextSize) => {
                  setStatsPage(nextPage);
                  setStatsPageSize(nextSize);
                  if (statsDoc) void fetchStats(statsDoc.id, nextPage, nextSize);
                },
              }}
            />
          </>
        ) : (
          <div style={{ textAlign: 'center', padding: 40, color: '#999' }}>加载中...</div>
        )}
      </Drawer>
    </Card>
  );
}