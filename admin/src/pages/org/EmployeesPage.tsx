import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  TreeSelect,
  Typography,
  message,
} from 'antd';
import { PlusOutlined, ReloadOutlined, SearchOutlined, UploadOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { useNavigate } from 'react-router-dom';
import { DepartmentNode, EmployeeItem, orgApi } from '../../api/org';
import { DATA_SOURCE_LABELS, ENABLE_STATUS_OPTIONS, formatDateTime, statusTagColor } from '../../utils/dict';

interface EmployeeForm {
  employeeNo: string;
  name: string;
  phone?: string;
  departmentId: string;
  position?: string;
  remark?: string;
  status?: number;
}

function toTreeSelectData(nodes: DepartmentNode[]): Array<{ value: string; title: string; children?: ReturnType<typeof toTreeSelectData> }> {
  return nodes.map((node) => ({
    value: node.id,
    title: `${node.name}${node.status === 1 ? '' : '（已停用）'}`,
    children: node.children && node.children.length > 0 ? toTreeSelectData(node.children) : undefined,
  }));
}

export default function EmployeesPage() {
  const navigate = useNavigate();
  const [deptTree, setDeptTree] = useState<DepartmentNode[]>([]);
  const [items, setItems] = useState<EmployeeItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<{ keyword?: string; departmentId?: string; includeChildren?: boolean; status?: number }>({});
  const [keywordInput, setKeywordInput] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<EmployeeForm>();

  const loadDeptTree = useCallback(async () => {
    try {
      const data = await orgApi.departmentTree();
      setDeptTree(Array.isArray(data) ? data : []);
    } catch {
      // 错误已统一提示
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await orgApi.employeeList({ page, pageSize, ...filters });
      setItems(result.items ?? []);
      setTotal(result.total ?? 0);
    } catch {
      // 错误已统一提示
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, filters]);

  useEffect(() => {
    void loadDeptTree();
  }, [loadDeptTree]);

  useEffect(() => {
    void load();
  }, [load]);

  const deptSelectData = useMemo(() => toTreeSelectData(deptTree), [deptTree]);

  const handleSearch = () => {
    setPage(1);
    setFilters((prev) => ({ ...prev, keyword: keywordInput.trim() || undefined }));
  };

  const handleReset = () => {
    setKeywordInput('');
    setPage(1);
    setFilters({});
  };

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openEdit = (record: EmployeeItem) => {
    setEditing(record);
    form.resetFields();
    form.setFieldsValue({
      employeeNo: record.employeeNo,
      name: record.name,
      phone: record.phone || undefined,
      departmentId: record.departmentId,
      position: record.position ?? undefined,
      remark: record.remark ?? undefined,
      status: record.status,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      if (editing) {
        await orgApi.updateEmployee(editing.id, {
          name: values.name.trim(),
          phone: values.phone?.trim() ?? '',
          departmentId: values.departmentId,
          position: values.position?.trim(),
          remark: values.remark?.trim(),
          status: values.status,
        });
        message.success('员工信息已更新');
      } else {
        await orgApi.createEmployee({
          employeeNo: values.employeeNo.trim(),
          name: values.name.trim(),
          phone: values.phone?.trim() ?? '',
          departmentId: values.departmentId,
          position: values.position?.trim(),
          remark: values.remark?.trim(),
        });
        message.success('员工已创建');
      }
      setModalOpen(false);
      await load();
    } catch {
      // 错误已统一提示
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (record: EmployeeItem) => {
    try {
      await orgApi.setEmployeeStatus(record.id, record.status === 1 ? 0 : 1);
      message.success(record.status === 1 ? '员工已停用' : '员工已启用');
      await load();
    } catch {
      // 错误已统一提示
    }
  };

  const columns: ColumnsType<EmployeeItem> = [
    { title: '工号', dataIndex: 'employeeNo', key: 'employeeNo', width: 120 },
    { title: '姓名', dataIndex: 'name', key: 'name', width: 110 },
    { title: '手机号', dataIndex: 'phone', key: 'phone', width: 130, render: (value: string) => value || '-' },
    { title: '部门', dataIndex: 'departmentName', key: 'departmentName', width: 160, render: (value) => value || '-' },
    { title: '岗位', dataIndex: 'position', key: 'position', width: 130, render: (value) => value || '-' },
    {
      title: '来源',
      dataIndex: 'dataSource',
      key: 'dataSource',
      width: 100,
      render: (value: string) => DATA_SOURCE_LABELS[value] ?? value ?? '-',
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (status: number) => <Tag color={statusTagColor(status)}>{status === 1 ? '启用' : '停用'}</Tag>,
    },
    { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: 170, render: (value) => formatDateTime(value) },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      fixed: 'right',
      render: (_, record) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => openEdit(record)}>
            编辑
          </Button>
          <Popconfirm
            title={record.status === 1 ? '确认停用该员工？停用后无法登录小程序' : '确认启用该员工？'}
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
          员工管理
        </Typography.Title>
        <div className="actions">
          <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>
            刷新
          </Button>
          <Button icon={<UploadOutlined />} onClick={() => navigate('/org/employee-import')}>
            批量导入
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新增员工
          </Button>
        </div>
      </div>
      <Card>
        <div className="page-toolbar">
          <div className="filters">
            <Input
              placeholder="工号 / 姓名 / 手机号"
              value={keywordInput}
              allowClear
              style={{ width: 200 }}
              onChange={(e) => setKeywordInput(e.target.value)}
              onPressEnter={handleSearch}
            />
            <TreeSelect
              treeData={deptSelectData}
              placeholder="选择部门"
              allowClear
              treeDefaultExpandAll
              style={{ width: 200 }}
              value={filters.departmentId}
              onChange={(value) => {
                setPage(1);
                setFilters((prev) => ({ ...prev, departmentId: value }));
              }}
            />
            <Checkbox
              checked={Boolean(filters.includeChildren)}
              onChange={(e) => {
                setPage(1);
                setFilters((prev) => ({ ...prev, includeChildren: e.target.checked || undefined }));
              }}
            >
              包含下级部门
            </Checkbox>
            <Select
              placeholder="状态"
              allowClear
              style={{ width: 120 }}
              options={ENABLE_STATUS_OPTIONS}
              value={filters.status}
              onChange={(value) => {
                setPage(1);
                setFilters((prev) => ({ ...prev, status: value }));
              }}
            />
            <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>
              查询
            </Button>
            <Button onClick={handleReset}>重置</Button>
          </div>
        </div>
        <Table<EmployeeItem>
          rowKey="id"
          columns={columns}
          dataSource={items}
          loading={loading}
          scroll={{ x: 1150 }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            showTotal: (count) => `共 ${count} 条`,
            onChange: (nextPage, nextPageSize) => {
              setPage(nextPageSize !== pageSize ? 1 : nextPage);
              setPageSize(nextPageSize);
            },
          }}
          locale={{ emptyText: '暂无员工数据' }}
        />
      </Card>

      <Modal
        title={editing ? '编辑员工' : '新增员工'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => void handleSave()}
        confirmLoading={saving}
        destroyOnClose
        width={560}
      >
        <Form<EmployeeForm> form={form} layout="vertical" preserve={false}>
          <Form.Item
            name="employeeNo"
            label="工号"
            rules={[{ required: true, message: '请输入工号' }, { max: 64, message: '最多 64 个字符' }]}
          >
            <Input placeholder="请输入工号" disabled={Boolean(editing)} />
          </Form.Item>
          <Form.Item name="name" label="姓名" rules={[{ required: true, message: '请输入姓名' }, { max: 64, message: '最多 64 个字符' }]}>
            <Input placeholder="请输入姓名" />
          </Form.Item>
          <Form.Item
            name="phone"
            label="手机号"
            rules={[
              {
                validator: (_, value: string | undefined) => {
                  if (!value || /^1[3-9]\d{9}$/.test(value)) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error('请输入正确的 11 位手机号'));
                },
              },
            ]}
          >
            <Input placeholder="选填，如无手机号可留空" />
          </Form.Item>
          <Form.Item name="departmentId" label="所属部门" rules={[{ required: true, message: '请选择所属部门' }]}>
            <TreeSelect treeData={deptSelectData} placeholder="请选择部门" treeDefaultExpandAll showSearch treeNodeFilterProp="title" />
          </Form.Item>
          <Form.Item name="position" label="岗位" rules={[{ max: 64, message: '最多 64 个字符' }]}>
            <Input placeholder="选填" />
          </Form.Item>
          {editing && (
            <Form.Item name="status" label="状态">
              <Select options={ENABLE_STATUS_OPTIONS} />
            </Form.Item>
          )}
          <Form.Item name="remark" label="备注" rules={[{ max: 255, message: '最多 255 个字符' }]}>
            <Input.TextArea rows={2} placeholder="选填" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}