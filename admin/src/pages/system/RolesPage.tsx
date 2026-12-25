import { useEffect, useState } from 'react';
import { Button, Card, Space, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ReloadOutlined } from '@ant-design/icons';
import { RoleItem, systemApi } from '../../api/system';
import { roleLabel } from '../../utils/dict';

export default function RolesPage() {
  const [rows, setRows] = useState<RoleItem[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchList = async () => {
    setLoading(true);
    try {
      const list = await systemApi.roleList();
      setRows(list);
    } catch {
      // 已提示
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchList();
  }, []);

  const columns: ColumnsType<RoleItem> = [
    {
      title: '角色名称',
      dataIndex: 'name',
      width: 180,
      render: (value: string, record) => value || roleLabel(record.code),
    },
    {
      title: '角色编码',
      dataIndex: 'code',
      width: 200,
      render: (value: string) => <Tag color="blue">{value}</Tag>,
    },
    {
      title: '说明',
      dataIndex: 'remark',
      render: (value: string | null) => value || '-',
    },
  ];

  return (
    <Card
      title="角色列表"
      extra={
        <Space>
          <Button icon={<ReloadOutlined />} onClick={() => void fetchList()}>
            刷新
          </Button>
        </Space>
      }
    >
      <Table rowKey="id" loading={loading} columns={columns} dataSource={rows} pagination={false} />
    </Card>
  );
}