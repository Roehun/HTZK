import { useCallback, useEffect, useState } from 'react';
import { Button, Card, DatePicker, Form, Input, Modal, Select, Space, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ReloadOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { AuditLogItem, systemApi } from '../../api/system';
import { formatDateTime, toJsonText } from '../../utils/dict';

interface FilterValues {
  module?: string;
  action?: string;
  result?: number;
  keyword?: string;
  range?: [Dayjs, Dayjs] | null;
}

export default function AuditLogsPage() {
  const [filterForm] = Form.useForm<FilterValues>();
  const [rows, setRows] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<AuditLogItem | null>(null);

  const fetchList = useCallback(
    async (nextPage = page, nextSize = pageSize, useForm = true) => {
      setLoading(true);
      try {
        const values = useForm ? filterForm.getFieldsValue() : {};
        const range = values.range;
        const res = await systemApi.auditLogs({
          page: nextPage,
          pageSize: nextSize,
          module: values.module?.trim() || undefined,
          action: values.action?.trim() || undefined,
          result: values.result,
          keyword: values.keyword?.trim() || undefined,
          startAt: range?.[0] ? range[0].toISOString() : undefined,
          endAt: range?.[1] ? range[1].toISOString() : undefined,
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

  const columns: ColumnsType<AuditLogItem> = [
    { title: '时间', dataIndex: 'createdAt', width: 170, render: (v: string) => formatDateTime(v) },
    {
      title: '操作人类型',
      dataIndex: 'operatorType',
      width: 100,
      render: (v: number) => (v === 1 ? '管理员' : `类型 ${v}`),
    },
    { title: '模块', dataIndex: 'module', width: 130 },
    { title: '动作', dataIndex: 'action', width: 130 },
    {
      title: '操作对象',
      dataIndex: 'targetType',
      width: 180,
      render: (v: string | null, record) => (v ? `${v}${record.targetId ? ` #${record.targetId}` : ''}` : '-'),
    },
    {
      title: '结果',
      dataIndex: 'result',
      width: 90,
      render: (v: number) => (v === 1 ? <Tag color="green">成功</Tag> : <Tag color="red">失败</Tag>),
    },
    { title: 'IP', dataIndex: 'ip', width: 130, render: (v: string | null) => v || '-' },
    { title: '请求 ID', dataIndex: 'requestId', width: 180, render: (v: string | null) => v || '-' },
    {
      title: '操作',
      key: 'action',
      width: 90,
      fixed: 'right',
      render: (_, record) => (
        <Button type="link" size="small" onClick={() => setDetail(record)}>
          详情
        </Button>
      ),
    },
  ];

  return (
    <Card title="操作日志">
      <Form form={filterForm} layout="inline" className="filters">
        <Form.Item name="module" label="模块">
          <Input placeholder="如 EXAM" allowClear style={{ width: 140 }} />
        </Form.Item>
        <Form.Item name="action" label="动作">
          <Input placeholder="如 CREATE" allowClear style={{ width: 140 }} />
        </Form.Item>
        <Form.Item name="result" label="结果">
          <Select
            allowClear
            placeholder="全部"
            style={{ width: 110 }}
            options={[
              { value: 1, label: '成功' },
              { value: 0, label: '失败' },
            ]}
          />
        </Form.Item>
        <Form.Item name="keyword" label="关键词">
          <Input placeholder="对象类型或请求ID" allowClear style={{ width: 170 }} />
        </Form.Item>
        <Form.Item name="range" label="时间范围">
          <DatePicker.RangePicker showTime style={{ width: 360 }} />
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
        title="操作日志详情"
        open={Boolean(detail)}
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
            <p>
              <strong>时间：</strong>
              {formatDateTime(detail.createdAt)}　<strong>模块：</strong>
              {detail.module}　<strong>动作：</strong>
              {detail.action}　<strong>结果：</strong>
              {detail.result === 1 ? '成功' : '失败'}
            </p>
            <p>
              <strong>对象：</strong>
              {detail.targetType || '-'}
              {detail.targetId ? ` #${detail.targetId}` : ''}　<strong>IP：</strong>
              {detail.ip || '-'}　<strong>请求 ID：</strong>
              {detail.requestId || '-'}
            </p>
            <div style={{ marginTop: 12 }}>
              <strong>变更前数据</strong>
              <pre className="json-block">{toJsonText(detail.beforeData)}</pre>
            </div>
            <div style={{ marginTop: 12 }}>
              <strong>变更后数据</strong>
              <pre className="json-block">{toJsonText(detail.afterData)}</pre>
            </div>
          </>
        ) : null}
      </Modal>
    </Card>
  );
}