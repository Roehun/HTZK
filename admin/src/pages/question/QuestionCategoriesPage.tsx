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
import { QuestionCategoryNode, questionApi } from '../../api/question';
import { statusTagColor } from '../../utils/dict';

interface CategoryForm {
  name: string;
  parentId?: string;
  sortNo?: number;
}

function toTreeSelectData(
  nodes: QuestionCategoryNode[],
): Array<{ value: string; title: string; children?: ReturnType<typeof toTreeSelectData> }> {
  return nodes.map((node) => ({
    value: node.id,
    title: node.name,
    children: node.children && node.children.length > 0 ? toTreeSelectData(node.children) : undefined,
  }));
}

export default function QuestionCategoriesPage() {
  const [tree, setTree] = useState<QuestionCategoryNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<QuestionCategoryNode | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<CategoryForm>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await questionApi.categoryTree();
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

  const openCreate = (parent?: QuestionCategoryNode) => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ parentId: parent?.id, sortNo: 0 });
    setModalOpen(true);
  };

  const openEdit = (record: QuestionCategoryNode) => {
    setEditing(record);
    form.resetFields();
    form.setFieldsValue({
      name: record.name,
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
        await questionApi.updateCategory(editing.id, {
          name: values.name.trim(),
          parentId: values.parentId,
          sortNo: values.sortNo,
        });
        message.success('分类已更新');
      } else {
        await questionApi.createCategory({
          name: values.name.trim(),
          parentId: values.parentId,
          sortNo: values.sortNo,
        });
        message.success('分类已创建');
      }
      setModalOpen(false);
      await load();
    } catch {
      // 错误已统一提示
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (record: QuestionCategoryNode) => {
    try {
      await questionApi.setCategoryStatus(record.id, record.status === 1 ? 0 : 1);
      message.success(record.status === 1 ? '分类已停用' : '分类已启用');
      await load();
    } catch {
      // 错误已统一提示
    }
  };

  const handleDelete = async (record: QuestionCategoryNode) => {
    try {
      await questionApi.deleteCategory(record.id);
      message.success('分类已删除');
      await load();
    } catch {
      // 错误已统一提示
    }
  };

  const columns: ColumnsType<QuestionCategoryNode> = [
    { title: '分类名称', dataIndex: 'name', key: 'name', width: 300 },
    { title: '排序', dataIndex: 'sortNo', key: 'sortNo', width: 100 },
    {
      title: '启用题目 / 总题目',
      key: 'questionCount',
      width: 170,
      render: (_, record) => `${record.enabledQuestionCount ?? '-'} / ${record.questionCount ?? '-'}`,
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
      width: 280,
      render: (_, record) => (
        <Space size={0} wrap>
          <Button type="link" size="small" onClick={() => openCreate(record)}>
            新增下级
          </Button>
          <Button type="link" size="small" onClick={() => openEdit(record)}>
            编辑
          </Button>
          <Popconfirm
            title={record.status === 1 ? '确认停用该分类？' : '确认启用该分类？'}
            onConfirm={() => handleToggleStatus(record)}
          >
            <Button type="link" size="small" danger={record.status === 1}>
              {record.status === 1 ? '停用' : '启用'}
            </Button>
          </Popconfirm>
          <Popconfirm title="确认删除该分类？存在子分类或题目时无法删除。" onConfirm={() => handleDelete(record)}>
            <Button type="link" size="small" danger>
              删除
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
          题目分类
        </Typography.Title>
        <div className="actions">
          <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate()}>
            新增根分类
          </Button>
        </div>
      </div>
      <Card>
        <Table<QuestionCategoryNode>
          key={tree.length}
          rowKey="id"
          columns={columns}
          dataSource={tree}
          loading={loading}
          pagination={false}
          defaultExpandAllRows
          locale={{ emptyText: '暂无分类数据' }}
        />
      </Card>

      <Modal
        title={editing ? '编辑分类' : '新增分类'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => void handleSave()}
        confirmLoading={saving}
        destroyOnClose
      >
        <Form<CategoryForm> form={form} layout="vertical" preserve={false}>
          <Form.Item
            name="name"
            label="分类名称"
            rules={[{ required: true, message: '请输入分类名称' }, { max: 64, message: '最多 64 个字符' }]}
          >
            <Input placeholder="请输入分类名称" />
          </Form.Item>
          <Form.Item name="parentId" label="上级分类">
            <TreeSelect treeData={treeSelectData} allowClear placeholder="不选择则为根分类" treeDefaultExpandAll />
          </Form.Item>
          <Form.Item name="sortNo" label="排序">
            <InputNumber min={0} max={9999} style={{ width: '100%' }} placeholder="数值越小越靠前" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}