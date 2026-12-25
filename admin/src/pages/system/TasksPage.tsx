import { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  message,
  Modal,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DownloadOutlined, ReloadOutlined } from '@ant-design/icons';
import {
  ExportTaskItem,
  ImportTaskDetail,
  ImportTaskItem,
  systemApi,
} from '../../api/system';
import { downloadFile, PageResult } from '../../api/client';
import {
  EXPORT_TYPE_LABELS,
  EXPORT_TYPE_OPTIONS,
  EXPORT_STATUS_LABELS,
  formatDateTime,
  IMPORT_STATUS_LABELS,
  IMPORT_STATUS_OPTIONS,
  IMPORT_TYPE_LABELS,
  IMPORT_TYPE_OPTIONS,
} from '../../utils/dict';

interface ImportFilterValues {
  taskType?: number;
  status?: number;
}

function ImportTasksTab() {
  const [filterForm] = Form.useForm<ImportFilterValues>();
  const [rows, setRows] = useState<ImportTaskItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<ImportTaskDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchList = useCallback(
    async (nextPage = page, nextSize = pageSize, useForm = true) => {
      setLoading(true);
      try {
        const values = useForm ? filterForm.getFieldsValue() : {};
        const res = await systemApi.importTasks({
          page: nextPage,
          pageSize: nextSize,
          taskType: values.taskType,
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
    [filterForm, page, pageSize],
  );

  useEffect(() => {
    void fetchList(page, pageSize, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize]);

  const openDetail = async (record: ImportTaskItem) => {
    setDetailLoading(true);
    try {
      const res = await systemApi.importTaskDetail(record.id);
      setDetail(res);
    } catch {
      // 已提示
    } finally {
      setDetailLoading(false);
    }
  };

  const columns: ColumnsType<ImportTaskItem> = [
    { title: '任务 ID', dataIndex: 'id', width: 180, ellipsis: true },
    {
      title: '导入类型',
      dataIndex: 'taskType',
      width: 110,
      render: (v: number, record) => record.taskTypeText || IMPORT_TYPE_LABELS[v] || v,
    },
    { title: '文件名', dataIndex: 'fileName', width: 220, ellipsis: true },
    {
      title: '状态',
      dataIndex: 'status',
      width: 110,
      render: (v: number) => (
        <Tag color={v === 5 ? 'green' : v === 6 ? 'orange' : v === 7 ? 'red' : 'blue'}>
          {IMPORT_STATUS_LABELS[v] ?? v}
        </Tag>
      ),
    },
    { title: '总行数', dataIndex: 'totalRows', width: 90 },
    { title: '成功', dataIndex: 'successRows', width: 80 },
    { title: '失败', dataIndex: 'failedRows', width: 80 },
    { title: '创建时间', dataIndex: 'createdAt', width: 170, render: (v: string) => formatDateTime(v) },
    { title: '完成时间', dataIndex: 'finishedAt', width: 170, render: (v: string | null) => formatDateTime(v) },
    {
      title: '操作',
      key: 'action',
      width: 90,
      fixed: 'right',
      render: (_, record) => (
        <Button type="link" size="small" onClick={() => void openDetail(record)}>
          详情
        </Button>
      ),
    },
  ];

  const errorList = detail?.errorSummary?.errors ?? [];

  return (
    <>
      <Form form={filterForm} layout="inline" className="filters">
        <Form.Item name="taskType" label="导入类型">
          <Select allowClear placeholder="全部" style={{ width: 140 }} options={IMPORT_TYPE_OPTIONS} />
        </Form.Item>
        <Form.Item name="status" label="状态">
          <Select allowClear placeholder="全部" style={{ width: 140 }} options={IMPORT_STATUS_OPTIONS} />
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
                filterForm.resetFields();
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
          },
        }}
      />

      <Modal
        title="导入任务详情"
        open={Boolean(detail) || detailLoading}
        loading={detailLoading}
        onCancel={() => setDetail(null)}
        footer={
          <Button type="primary" onClick={() => setDetail(null)}>
            关闭
          </Button>
        }
        width={760}
      >
        {detail ? (
          <>
            <Descriptions column={2} size="small" bordered>
              <Descriptions.Item label="任务 ID" span={2}>
                {detail.id}
              </Descriptions.Item>
              <Descriptions.Item label="导入类型">
                {IMPORT_TYPE_LABELS[detail.taskType] ?? detail.taskType}
              </Descriptions.Item>
              <Descriptions.Item label="状态">
                {IMPORT_STATUS_LABELS[detail.status] ?? detail.status}
              </Descriptions.Item>
              <Descriptions.Item label="文件名" span={2}>
                {detail.fileName || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="总行数">{detail.totalRows}</Descriptions.Item>
              <Descriptions.Item label="成功行数">{detail.successRows}</Descriptions.Item>
              <Descriptions.Item label="失败行数">{detail.failedRows}</Descriptions.Item>
              <Descriptions.Item label="错误总数">
                {detail.errorSummary?.errorTotal ?? detail.errorTotal ?? 0}
              </Descriptions.Item>
              <Descriptions.Item label="开始时间">{formatDateTime(detail.startedAt)}</Descriptions.Item>
              <Descriptions.Item label="完成时间">{formatDateTime(detail.finishedAt)}</Descriptions.Item>
            </Descriptions>
            <div style={{ marginTop: 16 }}>
              <strong>错误明细{errorList.length > 0 ? `（${errorList.length} 条）` : ''}</strong>
              <Table
                style={{ marginTop: 8 }}
                rowKey={(_, index) => String(index)}
                size="small"
                dataSource={errorList}
                pagination={errorList.length > 10 ? { pageSize: 10 } : false}
                columns={[
                  { title: '行号', dataIndex: 'row', width: 90 },
                  { title: '字段', dataIndex: 'field', width: 140, render: (v?: string) => v || '-' },
                  {
                    title: '原因',
                    key: 'reason',
                    render: (_: unknown, record) => record.reason || record.error || '-',
                  },
                ]}
              />
            </div>
          </>
        ) : null}
      </Modal>
    </>
  );
}

interface ExportFilterValues {
  exportType?: number;
}

function ExportTasksTab() {
  const [filterForm] = Form.useForm<ExportFilterValues>();
  const [rows, setRows] = useState<ExportTaskItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const fetchList = useCallback(
    async (nextPage = page, nextSize = pageSize, useForm = true) => {
      setLoading(true);
      try {
        const values = useForm ? filterForm.getFieldsValue() : {};
        const res: PageResult<ExportTaskItem> = await systemApi.exportTasks({
          page: nextPage,
          pageSize: nextSize,
          exportType: values.exportType,
        });
        setRows(res.items);
        setTotal(res.total);
      } catch {
        // 已提示
      } finally {
        setLoading(false);
      }
    },
    [filterForm, page, pageSize],
  );

  useEffect(() => {
    void fetchList(page, pageSize, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize]);

  const handleDownload = async (record: ExportTaskItem) => {
    setDownloadingId(record.id);
    try {
      await downloadFile(
        `/admin/export-tasks/${record.id}/download`,
        undefined,
        `export-${EXPORT_TYPE_LABELS[record.exportType] ?? record.exportType}-${record.id}.xlsx`,
      );
    } catch {
      message.error('下载失败');
    } finally {
      setDownloadingId(null);
    }
  };

  const columns: ColumnsType<ExportTaskItem> = [
    { title: '任务 ID', dataIndex: 'id', width: 180, ellipsis: true },
    {
      title: '导出类型',
      dataIndex: 'exportType',
      width: 130,
      render: (v: number) => EXPORT_TYPE_LABELS[v] ?? v,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 110,
      render: (v: number) => (
        <Tag color={v === 3 ? 'green' : v === 4 || v === 5 ? 'red' : 'blue'}>
          {EXPORT_STATUS_LABELS[v] ?? v}
        </Tag>
      ),
    },
    { title: '数据行数', dataIndex: 'rowCount', width: 100 },
    { title: '创建时间', dataIndex: 'createdAt', width: 170, render: (v: string) => formatDateTime(v) },
    { title: '完成时间', dataIndex: 'finishedAt', width: 170, render: (v: string | null) => formatDateTime(v) },
    {
      title: '操作',
      key: 'action',
      width: 110,
      fixed: 'right',
      render: (_, record) =>
        record.downloadable ? (
          <Button
            type="link"
            size="small"
            icon={<DownloadOutlined />}
            loading={downloadingId === record.id}
            onClick={() => void handleDownload(record)}
          >
            下载
          </Button>
        ) : (
          <span style={{ color: '#999' }}>暂不可下载</span>
        ),
    },
  ];

  return (
    <>
      <Form form={filterForm} layout="inline" className="filters">
        <Form.Item name="exportType" label="导出类型">
          <Select allowClear placeholder="全部" style={{ width: 160 }} options={EXPORT_TYPE_OPTIONS} />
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
                filterForm.resetFields();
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
        scroll={{ x: 1100 }}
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
    </>
  );
}

export default function TasksPage() {
  return (
    <Card title="导入导出任务">
      <Tabs
        defaultActiveKey="import"
        items={[
          { key: 'import', label: '导入任务', children: <ImportTasksTab /> },
          { key: 'export', label: '导出任务', children: <ExportTasksTab /> },
        ]}
      />
    </Card>
  );
}