import { useCallback, useEffect, useState } from 'react';
import { Button, Card, DatePicker, Form, Input, Select, Space, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ReloadOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { LoginLogItem, systemApi } from '../../api/system';
import { formatDateTime } from '../../utils/dict';

interface FilterValues {
  keyword?: string;
  result?: number;
  range?: [Dayjs, Dayjs] | null;
}

export default function LoginLogsPage() {
  const [filterForm] = Form.useForm<FilterValues>();
  const [rows, setRows] = useState<LoginLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);

  const fetchList = useCallback(
    async (nextPage = page, nextSize = pageSize, useForm = true) => {
      setLoading(true);
      try {
        const values = useForm ? filterForm.getFieldsValue() : {};
        const range = values.range;
        const res = await systemApi.loginLogs({
          page: nextPage,
          pageSize: nextSize,
          keyword: values.keyword?.trim() || undefined,
          result: values.result,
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

  const columns: ColumnsType<LoginLogItem> = [
    { title: '时间', dataIndex: 'createdAt', width: 170, render: (v: string) => formatDateTime(v) },
    { title: '登录账号', dataIndex: 'account', width: 150 },
    {
      title: '结果',
      dataIndex: 'result',
      width: 90,
      render: (v: number) => (v === 1 ? <Tag color="green">成功</Tag> : <Tag color="red">失败</Tag>),
    },
    { title: '失败原因', dataIndex: 'failReason', width: 220, render: (v: string | null) => v || '-' },
    { title: 'IP', dataIndex: 'ip', width: 140, render: (v: string | null) => v || '-' },
    {
      title: 'User-Agent',
      dataIndex: 'userAgent',
      ellipsis: true,
      render: (v: string | null) => v || '-',
    },
  ];

  return (
    <Card title="登录日志">
      <Form form={filterForm} layout="inline" className="filters">
        <Form.Item name="keyword" label="登录账号">
          <Input placeholder="账号关键词" allowClear style={{ width: 170 }} />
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
        scroll={{ x: 1000 }}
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