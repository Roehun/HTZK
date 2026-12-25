import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Space,
  Table,
  Tag,
  TreeSelect,
  Typography,
  message,
} from 'antd';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { DepartmentNode, orgApi } from '../../api/org';
import { statusTagColor } from '../../utils/dict';

interface DeptForm {
  name: string;
  code?: string;
  parentId?: string;
  sortNo?: number;
}

function toTreeSelectData(nodes: DepartmentNode[]): Array<{ value: string; title: string; children?: ReturnType<typeof toTreeSelectData> }> {
  return nodes.map((node) => ({
    value: node.id,
    title: node.name,
    children: node.children && node.children.length > 0 ? toTreeSelectData(node.children) : undefined,
  }));
}

export default function DepartmentsPage() {
  const [tree, setTree] = useState<DepartmentNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DepartmentNode | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<DeptForm>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await orgApi.departmentTree();
      setTree(Array.isArray(data) ? data : []);
    } catch {
      // 错误已统一提示
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const treeSelectData = useMemo(() => toTreeSelectData(tree), [tree]);

  const openCreate = (parent?: DepartmentNode) => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ parentId: parent?.id, sortNo: 0 });
    setModalOpen(true);
  };

  const openEdit = (record: DepartmentNode) => {
    setEditing(record);
    form.resetFields();
    form.setFieldsValue({
      name: record.name,
      code: record.code ?? undefined,
      parentId: record.parentId || undefined,
      sortNo: record.sortNo,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      if (editing) {
        await orgApi.updateDepartment(editing.id, {
          name: values.name.trim(),
          code: values.code?.trim(),
          parentId: values.parentId,
          sortNo: values.sortNo,
        });
        message.success('部门已更新');
      } else {
        await orgApi.createDepartment({
          name: values.name.trim(),
          code: values.code?.trim(),
          parentId: values.parentId,
          sortNo: values.sortNo,
        });
        message.success('部门已创建');
      }
      setModalOpen(false);
      await load();
    } catch {
      // 错误已统一提示
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (record: DepartmentNode) => {
    try {
      await orgApi.setDepartmentStatus(record.id, record.status === 1 ? 0 : 1);
      message.success(record.status === 1 ? '部门已停用' : '部门已启用');
      await load();
    } catch {
      // 错误已统一提示
    }
  };

  const columns: ColumnsType<DepartmentNode> = [
    { title: '部门名称', dataIndex: 'name', key: 'name', width: 260 },
    { title: '编码', dataIndex: 'code', key: 'code', width: 160, render: (value) => value || '-' },
    { title: '排序', dataIndex: 'sortNo', key: 'sortNo', width: 90 },
    {
      title: '在职 / 总人数',
      key: 'employeeCount',
      width: 140,
      render: (_, record) => `${record.activeEmployeeCount ?? '-'} / ${record.employeeCount ?? '-'}`,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: number) => <Tag color={statusTagColor(status)}>{status === 1 ? '启用' : '停用'}</Tag>,
    },
    {
      title: '操作',
      key: 'actions',
      width: 240,
      render: (_, record) => (
        <Space size={0} wrap>
          <Button type="link" size="small" onClick={() => openCreate(record)}>
            新增下级
          </Button>
          <Button type="link" size="small" onClick={() => openEdit(record)}>
            编辑
          </Button>
          <Popconfirm
            title={record.status === 1 ? '确认停用该部门？' : '确认启用该部门？'}
            onConfirm={() => handleToggleStatus(record)}
          >
            <Button type="link" size="small" danger={record.status === 1}>
              {record.status === 1 ? '停用' : '启用'}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div className="page-toolbar">
        <Typography.Title level={4} style={{ margin: 0 }}>
          部门管理
        </Typography.Title>
        <div className="actions">
          <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate()}>
            新增根部门
          </Button>
        </div>
      </div>
      <Card>
        <Table<DepartmentNode>
          key={tree.length}
          rowKey="id"
          columns={columns}
          dataSource={tree}
          loading={loading}
          pagination={false}
          defaultExpandAllRows
          locale={{ emptyText: '暂无部门数据' }}
        />
      </Card>

      <Modal
        title={editing ? '编辑部门' : '新增部门'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => void handleSave()}
        confirmLoading={saving}
        destroyOnClose
      >
        <Form<DeptForm> form={form} layout="vertical" preserve={false}>
          <Form.Item name="name" label="部门名称" rules={[{ required: true, message: '请输入部门名称' }, { max: 64, message: '最多 64 个字符' }]}>
            <Input placeholder="请输入部门名称" />
          </Form.Item>
          <Form.Item name="code" label="部门编码" rules={[{ max: 64, message: '最多 64 个字符' }]}>
            <Input placeholder="选填，例如 HR" />
          </Form.Item>
          <Form.Item name="parentId" label="上级部门">
            <TreeSelect treeData={treeSelectData} allowClear placeholder="不选择则为根部门" treeDefaultExpandAll />
          </Form.Item>
          <Form.Item name="sortNo" label="排序">
            <InputNumber min={0} max={9999} style={{ width: '100%' }} placeholder="数值越小越靠前" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}