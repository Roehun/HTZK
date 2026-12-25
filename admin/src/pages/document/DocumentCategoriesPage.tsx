import { useCallback, useEffect, useState } from 'react';
import { Button, Card, Form, Input, InputNumber, message, Modal, Popconfirm, Space, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { documentApi, DocumentCategoryItem } from '../../api/document';

export default function DocumentCategoriesPage() {
  const [form] = Form.useForm();
  const [rows, setRows] = useState<DocumentCategoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DocumentCategoryItem | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const list = await documentApi.categoryList();
      setRows(list);
    } catch {
      // 已提示
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ sortNo: 0 });
    setModalOpen(true);
  };

  const openEdit = (record: DocumentCategoryItem) => {
    setEditing(record);
    form.setFieldsValue({ name: record.name, sortNo: record.sortNo });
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
        await documentApi.updateCategory(editing.id, { name: values.name.trim(), sortNo: Number(values.sortNo) });
        message.success('分类已更新');
      } else {
        await documentApi.createCategory({ name: values.name.trim(), sortNo: Number(values.sortNo) });
        message.success('分类已创建');
      }
      setModalOpen(false);
      void fetchList();
    } catch {
      // 已提示
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (record: DocumentCategoryItem, status: number) => {
    try {
      await documentApi.setCategoryStatus(record.id, status);
      message.success(status === 1 ? '分类已启用' : '分类已停用');
      void fetchList();
    } catch {
      // 已提示
    }
  };

  const handleDelete = async (record: DocumentCategoryItem) => {
    try {
      await documentApi.deleteCategory(record.id);
      message.success('分类已删除');
      void fetchList();
    } catch {
      // 已提示
    }
  };

  const columns: ColumnsType<DocumentCategoryItem> = [
    { title: '分类名称', dataIndex: 'name' },
    { title: '排序号', dataIndex: 'sortNo', width: 100 },
    {
      title: '公文数',
      dataIndex: 'documentCount',
      width: 100,
      render: (v: number | undefined) => v ?? 0,
    },
    {
      title: '已发布数',
      dataIndex: 'publishedCount',
      width: 110,
      render: (v: number | undefined) => v ?? 0,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (value: number) => <Tag color={value === 1 ? 'green' : 'default'}>{value === 1 ? '启用' : '停用'}</Tag>,
    },
    {
      title: '操作',
      key: 'action',
      width: 200,
      render: (_, record) => (
        <Space size={4}>
          <Button type="link" size="small" onClick={() => openEdit(record)}>
            编辑
          </Button>
          {record.status === 1 ? (
            <Popconfirm title="停用后新建公文将无法选择该分类，确认停用？" onConfirm={() => handleStatus(record, 0)}>
              <Button type="link" size="small" danger>
                停用
              </Button>
            </Popconfirm>
          ) : (
            <Popconfirm title="确认启用该分类？" onConfirm={() => handleStatus(record, 1)}>
              <Button type="link" size="small">
                启用
              </Button>
            </Popconfirm>
          )}
          <Popconfirm title="删除后不可恢复，确认删除该分类？分类下存在公文时将无法删除。" onConfirm={() => handleDelete(record)}>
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
      title="公文分类"
      extra={
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchList}>
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新建分类
          </Button>
        </Space>
      }
    >
      <Table rowKey="id" loading={loading} columns={columns} dataSource={rows} pagination={false} />

      <Modal
        title={editing ? '编辑分类' : '新建分类'}
        open={modalOpen}
        confirmLoading={saving}
        onCancel={() => setModalOpen(false)}
        onOk={handleSave}
        okText="保存"
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="name"
            label="分类名称"
            rules={[
              { required: true, message: '请输入分类名称' },
              { max: 100, message: '分类名称不能超过 100 个字符' },
            ]}
          >
            <Input placeholder="请输入分类名称" maxLength={100} />
          </Form.Item>
          <Form.Item name="sortNo" label="排序号" rules={[{ required: true, message: '请输入排序号' }]}>
            <InputNumber min={0} max={99999} precision={0} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}