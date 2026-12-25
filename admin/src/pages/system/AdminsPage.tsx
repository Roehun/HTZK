import { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { AdminItem, RoleItem, systemApi } from '../../api/system';
import { ENABLE_STATUS_OPTIONS, formatDateTime, roleLabel } from '../../utils/dict';

interface AdminFormValues {
  account: string;
  password?: string;
  name: string;
  phone?: string;
  roles: string[];
}

export default function AdminsPage() {
  const [filterForm] = Form.useForm();
  const [form] = Form.useForm<AdminFormValues>();
  const [resetForm] = Form.useForm<{ password: string }>();

  const [rows, setRows] = useState<AdminItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [roles, setRoles] = useState<RoleItem[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetTarget, setResetTarget] = useState<AdminItem | null>(null);
  const [resetting, setResetting] = useState(false);

  const fetchList = useCallback(async (nextPage = page, nextSize = pageSize, useForm = true) => {
    setLoading(true);
    try {
      const values = useForm ? filterForm.getFieldsValue() : {};
      const res = await systemApi.adminList({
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
  }, [filterForm, page, pageSize]);

  useEffect(() => {
    void fetchList(page, pageSize, false);
    systemApi
      .roleList()
      .then((list) => setRoles(list))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize]);

  const roleOptions = roles.map((role) => ({
    value: role.code,
    label: role.name || roleLabel(role.code),
  }));

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ roles: ['EXAM_ADMIN'] });
    setModalOpen(true);
  };

  const openEdit = (record: AdminItem) => {
    setEditing(record);
    form.resetFields();
    form.setFieldsValue({
      account: record.account,
      name: record.name,
      phone: record.phone ?? '',
      roles: record.roles ?? [],
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    let values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await systemApi.updateAdmin(editing.id, {
          name: values.name.trim(),
          phone: values.phone?.trim() || undefined,
          roles: values.roles,
        });
        message.success('管理员信息已更新');
      } else {
        await systemApi.createAdmin({
          account: values.account.trim(),
          password: values.password ?? '',
          name: values.name.trim(),
          phone: values.phone?.trim() || undefined,
          roles: values.roles,
        });
        message.success('管理员创建成功');
      }
      setModalOpen(false);
      void fetchList(page, pageSize, false);
    } catch {
      // 已提示
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (record: AdminItem, status: number) => {
    try {
      await systemApi.setAdminStatus(record.id, status);
      message.success(status === 1 ? '账号已启用' : '账号已停用');
      void fetchList(page, pageSize, false);
    } catch {
      // 已提示
    }
  };

  const openReset = (record: AdminItem) => {
    setResetTarget(record);
    resetForm.resetFields();
  };

  const handleReset = async () => {
    if (!resetTarget) return;
    let values;
    try {
      values = await resetForm.validateFields();
    } catch {
      return;
    }
    setResetting(true);
    try {
      await systemApi.resetAdminPassword(resetTarget.id, values.password);
      message.success('密码已重置，下次登录需修改密码');
      setResetTarget(null);
      void fetchList(page, pageSize, false);
    } catch {
      // 已提示
    } finally {
      setResetting(false);
    }
  };

  const columns: ColumnsType<AdminItem> = [
    { title: '登录账号', dataIndex: 'account', width: 140 },
    { title: '姓名', dataIndex: 'name', width: 120 },
    {
      title: '角色',
      dataIndex: 'roles',
      width: 260,
      render: (value: string[]) => (
        <Space size={[0, 4]} wrap>
          {(value ?? []).map((code) => (
            <Tag key={code} color="blue">
              {roleLabel(code)}
            </Tag>
          ))}
        </Space>
      ),
    },
    { title: '手机号', dataIndex: 'phone', width: 130, render: (v: string | null) => v || '-' },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (value: number) => (value === 1 ? <Tag color="green">启用</Tag> : <Tag>停用</Tag>),
    },
    {
      title: '需修改密码',
      dataIndex: 'mustChangePassword',
      width: 100,
      render: (value: number) => (value === 1 ? <Tag color="orange">是</Tag> : <Tag>否</Tag>),
    },
    {
      title: '最近登录',
      dataIndex: 'lastLoginAt',
      width: 170,
      render: (v: string | null) => formatDateTime(v),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 170,
      render: (v: string) => formatDateTime(v),
    },
    {
      title: '操作',
      key: 'action',
      width: 220,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4} wrap>
          <Button type="link" size="small" onClick={() => openEdit(record)}>
            编辑
          </Button>
          <Button type="link" size="small" onClick={() => openReset(record)}>
            重置密码
          </Button>
          {record.status === 1 ? (
            <Popconfirm title="停用后该管理员将无法登录后台，确认停用？" onConfirm={() => handleStatus(record, 0)}>
              <Button type="link" size="small" danger>
                停用
              </Button>
            </Popconfirm>
          ) : (
            <Popconfirm title="确认启用该管理员账号？" onConfirm={() => handleStatus(record, 1)}>
              <Button type="link" size="small">
                启用
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <Card
      title="管理员管理"
      extra={
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          新增管理员
        </Button>
      }
    >
      <Form form={filterForm} layout="inline" className="filters">
        <Form.Item name="keyword" label="关键词">
          <Input
            placeholder="账号或姓名"
            allowClear
            style={{ width: 180 }}
            onPressEnter={() => {
              setPage(1);
              void fetchList(1, pageSize, true);
            }}
          />
        </Form.Item>
        <Form.Item name="status" label="状态">
          <Select allowClear placeholder="全部" style={{ width: 120 }} options={ENABLE_STATUS_OPTIONS} />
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
        scroll={{ x: 1350 }}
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
        title={editing ? '编辑管理员' : '新增管理员'}
        open={modalOpen}
        confirmLoading={saving}
        onCancel={() => setModalOpen(false)}
        onOk={handleSave}
        okText="保存"
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="account"
            label="登录账号"
            rules={
              editing
                ? []
                : [
                    { required: true, message: '请输入登录账号' },
                    { min: 3, max: 64, message: '登录账号长度需在 3-64 个字符之间' },
                    {
                      pattern: /^[A-Za-z0-9_.-]+$/,
                      message: '登录账号只能包含字母、数字、下划线、点和中划线',
                    },
                  ]
            }
          >
            <Input placeholder="请输入登录账号" maxLength={64} disabled={Boolean(editing)} />
          </Form.Item>
          {!editing ? (
            <Form.Item
              name="password"
              label="初始密码"
              rules={[
                { required: true, message: '请输入初始密码' },
                { min: 8, max: 64, message: '密码长度需在 8-64 个字符之间' },
              ]}
            >
              <Input.Password placeholder="8-64 位，建议包含大小写字母、数字与符号" maxLength={64} />
            </Form.Item>
          ) : null}
          <Form.Item
            name="name"
            label="姓名"
            rules={[
              { required: true, message: '请输入姓名' },
              { max: 64, message: '姓名不能超过 64 个字符' },
            ]}
          >
            <Input placeholder="请输入姓名" maxLength={64} />
          </Form.Item>
          <Form.Item
            name="phone"
            label="手机号"
            rules={[{ pattern: /^1[3-9]\d{9}$/, message: '手机号格式不正确' }]}
          >
            <Input placeholder="选填，11 位手机号" maxLength={11} />
          </Form.Item>
          <Form.Item
            name="roles"
            label="角色"
            rules={[{ required: true, message: '请至少选择一个角色' }]}
          >
            <Select
              mode="multiple"
              placeholder="请选择角色"
              options={roleOptions}
              optionFilterProp="label"
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`重置密码${resetTarget ? ` - ${resetTarget.name}（${resetTarget.account}）` : ''}`}
        open={Boolean(resetTarget)}
        confirmLoading={resetting}
        onCancel={() => setResetTarget(null)}
        onOk={handleReset}
        okText="确认重置"
        destroyOnClose
      >
        <Form form={resetForm} layout="vertical">
          <Form.Item
            name="password"
            label="新密码"
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 8, max: 64, message: '密码长度需在 8-64 个字符之间' },
            ]}
          >
            <Input.Password placeholder="8-64 位新密码" maxLength={64} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}