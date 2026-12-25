import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Input, message, Space, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ReloadOutlined, SaveOutlined } from '@ant-design/icons';
import { SystemConfigItem, systemApi } from '../../api/system';
import { formatDateTime } from '../../utils/dict';

export default function ConfigsPage() {
  const [rows, setRows] = useState<SystemConfigItem[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const list = await systemApi.configList();
      setRows(list);
      const next: Record<string, string> = {};
      for (const item of list) {
        next[item.configKey] = item.configValue ?? '';
      }
      setDraft(next);
    } catch {
      // 已提示
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const changedItems = useMemo(
    () =>
      rows
        .filter((item) => (draft[item.configKey] ?? '') !== (item.configValue ?? ''))
        .map((item) => ({ configKey: item.configKey, configValue: draft[item.configKey] ?? '' })),
    [rows, draft],
  );

  const handleSave = async () => {
    if (changedItems.length === 0) {
      message.info('没有需要保存的修改');
      return;
    }
    setSaving(true);
    try {
      const res = await systemApi.updateConfigs(changedItems);
      message.success(`已更新 ${res.updated?.length ?? changedItems.length} 项系统参数`);
      await fetchList();
    } catch {
      // 已提示
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnsType<SystemConfigItem> = [
    {
      title: '参数键',
      dataIndex: 'configKey',
      width: 240,
      render: (value: string) => <Tag>{value}</Tag>,
    },
    {
      title: '说明',
      dataIndex: 'description',
      width: 260,
      render: (value: string | null) => value || '-',
    },
    {
      title: '参数值',
      dataIndex: 'configValue',
      width: 360,
      render: (_: unknown, record) => (
        <Input.TextArea
          value={draft[record.configKey] ?? ''}
          autoSize={{ minRows: 1, maxRows: 4 }}
          maxLength={2000}
          onChange={(e) => setDraft((prev) => ({ ...prev, [record.configKey]: e.target.value }))}
        />
      ),
    },
    {
      title: '最近修改',
      dataIndex: 'updatedAt',
      width: 170,
      render: (value?: string | null) => formatDateTime(value),
    },
  ];

  return (
    <Card
      title="系统参数"
      extra={
        <Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => void fetchList()}
            disabled={saving}
          >
            刷新
          </Button>
          <Button
            type="primary"
            icon={<SaveOutlined />}
            loading={saving}
            disabled={changedItems.length === 0}
            onClick={() => void handleSave()}
          >
            保存修改{changedItems.length > 0 ? `（${changedItems.length}）` : ''}
          </Button>
        </Space>
      }
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="修改参数值后点击“保存修改”，仅提交发生变化的参数项。部分参数修改后可能需要刷新页面或重新登录后生效。"
      />
      <Table
        rowKey="configKey"
        loading={loading}
        columns={columns}
        dataSource={rows}
        pagination={false}
        scroll={{ x: 1030 }}
      />
    </Card>
  );
}