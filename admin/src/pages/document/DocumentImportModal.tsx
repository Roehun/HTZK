import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Form,
  message,
  Modal,
  Radio,
  Select,
  Space,
  Switch,
  TreeSelect,
  Typography,
  Upload,
} from 'antd';
import type { UploadFile, UploadProps } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import {
  documentApi,
  DocumentCategoryItem,
  DocumentImportResult,
  GrantOptionDepartment,
} from '../../api/document';

interface DeptOption {
  title: string;
  value: string;
  children?: DeptOption[];
}

interface Props {
  open: boolean;
  categories: DocumentCategoryItem[];
  onCancel: () => void;
  onSuccess: () => void;
}

const ALLOWED_EXTENSIONS = ['.doc', '.docx', '.pdf'];
const MAX_FILES = 30;
const MAX_SIZE_MB = 50;

function buildDeptTree(departments: GrantOptionDepartment[]): DeptOption[] {
  const nodes = new Map<string, DeptOption & { parentId: string | null }>();
  departments.forEach((dept) => {
    nodes.set(dept.id, { title: dept.name, value: dept.id, parentId: dept.parentId });
  });
  const roots: DeptOption[] = [];
  nodes.forEach((node) => {
    if (node.parentId && nodes.has(node.parentId)) {
      const parent = nodes.get(node.parentId)!;
      parent.children = parent.children ?? [];
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  });
  return roots;
}

export default function DocumentImportModal({ open, categories, onCancel, onSuccess }: Props) {
  const [form] = Form.useForm();
  const [departments, setDepartments] = useState<GrantOptionDepartment[]>([]);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<DocumentImportResult | null>(null);
  const scopeType = Form.useWatch('scopeType', form);

  useEffect(() => {
    if (!open) {
      return;
    }
    setResult(null);
    setFileList([]);
    form.resetFields();
    form.setFieldsValue({
      scopeType: 1,
      includeChildren: true,
      publish: true,
      allowDownload: false,
    });
    documentApi
      .grantOptions()
      .then((res) => setDepartments(res.departments))
      .catch(() => undefined);
  }, [open, form]);

  const categoryOptions = useMemo(
    () =>
      categories
        .filter((item) => item.status === 1)
        .map((item) => ({ value: item.id, label: item.name })),
    [categories],
  );

  const deptTreeData = useMemo(() => buildDeptTree(departments), [departments]);

  const beforeUpload: UploadProps['beforeUpload'] = (file) => {
    const ext = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`;
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      message.error(`${file.name} 仅支持 Word 或 PDF 文件`);
      return Upload.LIST_IGNORE;
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      message.error(`${file.name} 超过 ${MAX_SIZE_MB}MB 限制`);
      return Upload.LIST_IGNORE;
    }
    return false;
  };

  const handleUploadChange: UploadProps['onChange'] = ({ fileList: next }) => {
    if (next.length > MAX_FILES) {
      message.warning(`单次最多导入 ${MAX_FILES} 个文件`);
      setFileList(next.slice(0, MAX_FILES));
      return;
    }
    setFileList(next);
  };

  const handleSubmit = async () => {
    let values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (fileList.length === 0) {
      message.warning('请选择要导入的 Word 或 PDF 文件');
      return;
    }

    const formData = new FormData();
    formData.append('categoryId', values.categoryId);
    formData.append('publish', values.publish ? '1' : '0');
    formData.append('allowDownload', values.allowDownload ? '1' : '0');
    formData.append('scopeType', String(values.scopeType));
    if (values.scopeType === 2) {
      formData.append('targetId', values.targetId);
      formData.append('includeChildren', values.includeChildren ? '1' : '0');
    }
    fileList.forEach((item) => {
      const raw = (item.originFileObj as File | undefined) ?? null;
      if (raw) {
        formData.append('files', raw, raw.name);
      }
    });

    setSubmitting(true);
    try {
      const res = await documentApi.importDocuments(formData);
      setResult(res);
      if (res.successCount > 0) {
        onSuccess();
      }
      if (res.failedCount === 0) {
        message.success(`成功导入 ${res.successCount} 篇公文`);
        onCancel();
        return;
      }
      const failedNames = new Set(res.items.filter((item) => !item.success).map((item) => item.fileName));
      setFileList((prev) => prev.filter((item) => failedNames.has(item.name)));
      if (res.successCount > 0) {
        message.warning(`成功 ${res.successCount} 篇，失败 ${res.failedCount} 篇`);
      } else {
        message.error('导入失败，请查看失败原因');
      }
    } catch {
      // 已提示
    } finally {
      setSubmitting(false);
    }
  };

  const failedItems = result ? result.items.filter((item) => !item.success) : [];

  return (
    <Modal
      title="导入公文"
      open={open}
      width={680}
      confirmLoading={submitting}
      onCancel={onCancel}
      onOk={handleSubmit}
      okText={result && result.successCount > 0 && result.failedCount > 0 ? '重新导入失败文件' : '开始导入'}
      cancelText="关闭"
      destroyOnClose
    >
      <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
        支持批量导入 Word（.doc/.docx）与 PDF 文件，公文标题默认取文件名（去掉扩展名），单个文件不超过{' '}
        {MAX_SIZE_MB}MB，单次最多 {MAX_FILES} 个。导入后可在列表中编辑标题、文号等信息。
      </Typography.Paragraph>

      <Form form={form} layout="vertical">
        <Form.Item
          name="categoryId"
          label="公文分类"
          rules={[{ required: true, message: '请选择公文分类' }]}
        >
          <Select
            showSearch
            optionFilterProp="label"
            placeholder="请选择分类"
            options={categoryOptions}
          />
        </Form.Item>

        <Form.Item name="scopeType" label="可见范围" rules={[{ required: true }]}>
          <Radio.Group
            onChange={(event) => {
              if (event.target.value === 1) {
                form.setFieldValue('targetId', undefined);
              }
            }}
          >
            <Radio value={1}>全体员工</Radio>
            <Radio value={2}>指定部门</Radio>
          </Radio.Group>
        </Form.Item>

        {scopeType === 2 ? (
          <Space align="start" style={{ width: '100%' }} size={16}>
            <Form.Item
              name="targetId"
              label="可见部门"
              rules={[{ required: true, message: '请选择可见部门' }]}
              style={{ minWidth: 280 }}
            >
              <TreeSelect
                showSearch
                treeNodeFilterProp="title"
                placeholder="请选择部门"
                treeDefaultExpandAll
                treeData={deptTreeData}
              />
            </Form.Item>
            <Form.Item name="includeChildren" label="包含下级部门" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Space>
        ) : null}

        <Space size={32} wrap>
          <Form.Item name="publish" label="导入后立即发布" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item name="allowDownload" label="允许员工下载原文件" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Space>

        <Form.Item label="选择文件" required>
          <Upload.Dragger
            multiple
            accept=".doc,.docx,.pdf"
            fileList={fileList}
            beforeUpload={beforeUpload}
            onChange={handleUploadChange}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">点击或拖拽 Word / PDF 文件到此处</p>
            <p className="ant-upload-hint">支持 .doc、.docx、.pdf，可一次选择多个文件</p>
          </Upload.Dragger>
        </Form.Item>
      </Form>

      {result ? (
        <Alert
          type={result.failedCount > 0 ? 'warning' : 'success'}
          showIcon
          message={`共 ${result.total} 个文件，成功 ${result.successCount} 个，失败 ${result.failedCount} 个`}
          description={
            failedItems.length > 0 ? (
              <div>
                {failedItems.map((item, index) => (
                  <div key={`${item.fileName}-${index}`}>
                    {item.fileName}：{item.message || '导入失败'}
                  </div>
                ))}
                <Typography.Text type="secondary">
                  已成功的公文已生成，失败文件修正后可重新导入。
                </Typography.Text>
              </div>
            ) : undefined
          }
        />
      ) : null}
    </Modal>
  );
}