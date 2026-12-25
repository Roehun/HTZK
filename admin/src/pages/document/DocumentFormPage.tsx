import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Table,
  Tag,
  TreeSelect,
  Typography,
  Upload,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { UploadProps } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import {
  documentApi,
  DocumentCategoryItem,
  DocumentDetail,
  DocumentFileItem,
  DocumentGrantPayload,
  GrantOptionDepartment,
  GrantOptionEmployee,
} from '../../api/document';
import {
  DOCUMENT_STATUS_LABELS,
  documentStatusColor,
  formatDateTime,
  formatFileSize,
} from '../../utils/dict';

interface DeptOption {
  title: string;
  value: string;
  children?: DeptOption[];
}

interface GrantRow {
  scopeType: number;
  targetId?: string;
  includeChildren: number;
}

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

export default function DocumentFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [publishForm] = Form.useForm();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<DocumentDetail | null>(null);
  const [categories, setCategories] = useState<DocumentCategoryItem[]>([]);

  const [uploading, setUploading] = useState(false);

  const [grantDepts, setGrantDepts] = useState<GrantOptionDepartment[]>([]);
  const [grantEmployees, setGrantEmployees] = useState<GrantOptionEmployee[]>([]);
  const [employeeLoading, setEmployeeLoading] = useState(false);
  const [knownNames, setKnownNames] = useState<Record<string, string>>({});
  const [grants, setGrants] = useState<GrantRow[]>([]);
  const [savingGrants, setSavingGrants] = useState(false);

  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    const data = await documentApi.detail(id);
    setDetail(data);
    const names: Record<string, string> = {};
    data.grants.forEach((grant) => {
      if (grant.targetId && grant.targetName) {
        names[`${grant.scopeType}-${grant.targetId}`] = grant.targetName;
      }
    });
    setKnownNames(names);
    setGrants(
      data.grants.map((grant) => ({
        scopeType: grant.scopeType,
        targetId: grant.targetId ?? undefined,
        includeChildren: grant.includeChildren ?? 0,
      })),
    );
    form.setFieldsValue({
      categoryId: data.categoryId,
      title: data.title,
      docNo: data.docNo ?? '',
      issuer: data.issuer ?? '',
      publishDate: data.publishDate ? dayjs(data.publishDate) : undefined,
      keywords: data.keywords ?? '',
      summary: data.summary ?? '',
      allowDownload: data.allowDownload === 1,
      isTop: data.isTop === 1,
    });
  }, [id, form]);

  const fetchGrantOptions = useCallback(async (keyword?: string) => {
    try {
      const res = await documentApi.grantOptions(keyword);
      setGrantDepts(res.departments);
      setGrantEmployees(res.employees);
    } catch {
      // 已提示
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    documentApi
      .categoryList()
      .then((list) => setCategories(list))
      .catch(() => undefined);

    if (!id) {
      form.setFieldsValue({
        categoryId: undefined,
        title: '',
        docNo: '',
        issuer: '',
        publishDate: undefined,
        keywords: '',
        summary: '',
        allowDownload: false,
        isTop: false,
      });
      setGrants([]);
      setLoading(false);
      return;
    }

    Promise.all([loadDetail(), fetchGrantOptions()])
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [id, form, loadDetail, fetchGrantOptions]);

  const categoryOptions = useMemo(
    () =>
      categories
        .filter((item) => item.status === 1 || item.id === detail?.categoryId)
        .map((item) => ({ value: item.id, label: item.status === 1 ? item.name : `${item.name}（已停用）` })),
    [categories, detail],
  );

  const deptTreeData = useMemo(() => buildDeptTree(grantDepts), [grantDepts]);

  const employeeOptions = useMemo(() => {
    const map = new Map<string, string>();
    grantEmployees.forEach((emp) => {
      map.set(emp.id, `${emp.name}（${emp.employeeNo}）`);
    });
    Object.entries(knownNames).forEach(([key, name]) => {
      if (key.startsWith('3-')) {
        const empId = key.slice(2);
        if (!map.has(empId)) {
          map.set(empId, name);
        }
      }
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [grantEmployees, knownNames]);

  const searchEmployees = async (keyword: string) => {
    setEmployeeLoading(true);
    try {
      const res = await documentApi.grantOptions(keyword);
      setGrantEmployees(res.employees);
    } catch {
      // 已提示
    } finally {
      setEmployeeLoading(false);
    }
  };

  const buildPayload = async () => {
    const values = await form.validateFields();
    return {
      categoryId: values.categoryId as string,
      title: String(values.title).trim(),
      docNo: values.docNo?.trim() || undefined,
      issuer: values.issuer?.trim() || undefined,
      publishDate: values.publishDate ? (values.publishDate as Dayjs).format('YYYY-MM-DD') : undefined,
      keywords: values.keywords?.trim() || undefined,
      summary: values.summary?.trim() || undefined,
      allowDownload: values.allowDownload ? 1 : 0,
      isTop: values.isTop ? 1 : 0,
    };
  };

  const handleSaveBasic = async () => {
    let payload;
    try {
      payload = await buildPayload();
    } catch {
      return;
    }
    setSaving(true);
    try {
      if (isEdit && id) {
        await documentApi.update(id, payload);
        message.success('公文信息已保存');
        await loadDetail();
      } else {
        const created = await documentApi.create(payload);
        message.success('公文草稿已创建，请继续上传文件并配置可见范围');
        navigate(`/documents/${created.id}/edit`, { replace: true });
      }
    } catch {
      // 已提示
    } finally {
      setSaving(false);
    }
  };

  const uploadProps: UploadProps = {
    accept: '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.gif,.bmp,.webp',
    multiple: false,
    showUploadList: false,
    disabled: uploading || !id,
    customRequest: async (options) => {
      const file = options.file as File;
      if (!id) return;
      setUploading(true);
      try {
        await documentApi.uploadFile(id, file);
        message.success('文件上传成功');
        options.onSuccess?.({});
        await loadDetail();
      } catch (error) {
        options.onError?.(error as Error);
      } finally {
        setUploading(false);
      }
    },
  };

  const fileColumns: ColumnsType<DocumentFileItem> = [
    {
      title: '版本',
      dataIndex: 'version',
      width: 70,
      render: (v: number) => `v${v}`,
    },
    {
      title: '文件名',
      dataIndex: 'originalName',
      ellipsis: true,
      render: (v: string, record) => (
        <Space size={4}>
          <span>{v}</span>
          {record.isCurrent === 1 ? <Tag color="green">当前版本</Tag> : null}
        </Space>
      ),
    },
    { title: '文件类型', dataIndex: 'mimeType', width: 180, ellipsis: true },
    {
      title: '大小',
      dataIndex: 'fileSize',
      width: 100,
      render: (v: number | string) => formatFileSize(Number(v)),
    },
    {
      title: '上传时间',
      dataIndex: 'createdAt',
      width: 170,
      render: (v: string) => formatDateTime(v),
    },
  ];

  const updateGrant = (index: number, patch: Partial<GrantRow>) => {
    setGrants((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const handleSaveGrants = async () => {
    if (!id) return;
    if (grants.length === 0) {
      message.error('至少配置一条可见范围');
      return;
    }
    for (let i = 0; i < grants.length; i += 1) {
      const row = grants[i];
      if (row.scopeType !== 1 && !row.targetId) {
        message.error(`第 ${i + 1} 条可见范围未选择${row.scopeType === 2 ? '部门' : '员工'}`);
        return;
      }
    }
    const payload: DocumentGrantPayload[] = grants.map((row) => {
      if (row.scopeType === 1) {
        return { scopeType: 1 };
      }
      if (row.scopeType === 2) {
        return { scopeType: 2, targetId: row.targetId, includeChildren: row.includeChildren ? 1 : 0 };
      }
      return { scopeType: 3, targetId: row.targetId };
    });
    setSavingGrants(true);
    try {
      await documentApi.setGrants(id, payload);
      message.success('可见范围已保存');
      await loadDetail();
    } catch {
      // 已提示
    } finally {
      setSavingGrants(false);
    }
  };

  const openPublish = () => {
    publishForm.resetFields();
    if (detail?.expireAt) {
      publishForm.setFieldsValue({ expireAt: dayjs(detail.expireAt) });
    }
    setPublishOpen(true);
  };

  const handlePublish = async () => {
    if (!id) return;
    let values;
    try {
      values = await publishForm.validateFields();
    } catch {
      return;
    }
    const publishAt: Dayjs | undefined = values.publishAt;
    const expireAt: Dayjs | undefined = values.expireAt;
    setPublishing(true);
    try {
      await documentApi.publish(id, {
        publishAt: publishAt ? publishAt.toISOString() : undefined,
        expireAt: expireAt ? expireAt.toISOString() : undefined,
      });
      message.success('公文已发布');
      setPublishOpen(false);
      await loadDetail();
    } catch {
      // 已提示
    } finally {
      setPublishing(false);
    }
  };

  const handleUnpublish = async () => {
    if (!id) return;
    try {
      await documentApi.unpublish(id);
      message.success('公文已下架');
      await loadDetail();
    } catch {
      // 已提示
    }
  };

  if (loading) {
    return (
      <Card>
        <div style={{ textAlign: 'center', padding: 60 }}>
          <Spin size="large" />
        </div>
      </Card>
    );
  }

  return (
    <Card
      title={isEdit ? '编辑公文' : '新建公文'}
      extra={
        <Space>
          <Button onClick={() => navigate('/documents')}>返回列表</Button>
          <Button type="primary" loading={saving} onClick={handleSaveBasic}>
            {isEdit ? '保存修改' : '创建草稿'}
          </Button>
        </Space>
      }
    >
      {isEdit && detail ? (
        <Alert
          type={detail.status === 2 ? 'success' : 'info'}
          showIcon
          style={{ marginBottom: 16 }}
          message={
            <Space wrap>
              <span>当前状态：</span>
              <Tag color={documentStatusColor(detail.status)}>
                {detail.statusText || DOCUMENT_STATUS_LABELS[detail.status] || detail.status}
              </Tag>
              <span>发布时间：{formatDateTime(detail.publishAt)}</span>
              <span>失效时间：{formatDateTime(detail.expireAt)}</span>
              {detail.status === 2 ? (
                <Typography.Text type="warning">已发布公文修改内容或替换文件将影响员工端展示，请谨慎操作。</Typography.Text>
              ) : null}
            </Space>
          }
        />
      ) : null}

      <Card type="inner" title="基本信息" style={{ marginBottom: 16 }}>
        <Form form={form} layout="vertical" style={{ maxWidth: 960 }}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="categoryId" label="公文分类" rules={[{ required: true, message: '请选择公文分类' }]}>
                <Select placeholder="请选择分类" options={categoryOptions} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="title"
                label="公文标题"
                rules={[
                  { required: true, message: '请输入公文标题' },
                  { max: 300, message: '标题不能超过 300 个字符' },
                ]}
              >
                <Input placeholder="请输入公文标题" maxLength={300} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="docNo" label="文号" rules={[{ max: 100, message: '文号不能超过 100 个字符' }]}>
                <Input placeholder="如：行发〔2026〕1号" maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="issuer" label="发布单位" rules={[{ max: 200, message: '发布单位不能超过 200 个字符' }]}>
                <Input placeholder="请输入发布单位" maxLength={200} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="publishDate" label="成文日期">
                <DatePicker format="YYYY-MM-DD" style={{ width: '100%' }} placeholder="选择成文日期" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="keywords" label="关键词" rules={[{ max: 500, message: '关键词不能超过 500 个字符' }]}>
            <Input placeholder="多个关键词用逗号分隔" maxLength={500} />
          </Form.Item>
          <Form.Item name="summary" label="摘要" rules={[{ max: 2000, message: '摘要不能超过 2000 个字符' }]}>
            <Input.TextArea rows={3} maxLength={2000} showCount placeholder="请输入公文摘要" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                name="allowDownload"
                label="允许员工下载"
                valuePropName="checked"
                getValueFromEvent={(checked: boolean) => checked}
              >
                <Switch checkedChildren="允许" unCheckedChildren="禁止" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="isTop" label="是否置顶" valuePropName="checked">
                <Switch checkedChildren="置顶" unCheckedChildren="不置顶" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Card>

      {isEdit ? (
        <>
          <Card
            type="inner"
            title="公文文件"
            style={{ marginBottom: 16 }}
            extra={
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                支持 PDF / Word / Excel / PPT / 图片，大小与类型以服务端校验为准（默认不超过 50MB）
              </Typography.Text>
            }
          >
            <Upload.Dragger {...uploadProps} style={{ marginBottom: 16 }}>
              <p className="ant-upload-drag-icon">
                <InboxOutlined />
              </p>
              <p className="ant-upload-text">{uploading ? '正在上传...' : '点击或拖拽文件到此区域上传'}</p>
              <p className="ant-upload-hint">每次上传生成新版本并自动设为当前版本，历史版本保留记录。</p>
            </Upload.Dragger>
            <Table
              rowKey="id"
              size="small"
              columns={fileColumns}
              dataSource={detail?.files ?? []}
              pagination={false}
              locale={{ emptyText: '尚未上传公文文件，发布前请先上传' }}
            />
          </Card>

          <Card
            type="inner"
            title="可见范围"
            style={{ marginBottom: 16 }}
            extra={
              <Button type="primary" loading={savingGrants} onClick={handleSaveGrants}>
                保存可见范围
              </Button>
            }
          >
            {grants.length === 0 ? (
              <Alert type="warning" showIcon message="尚未配置可见范围，发布前至少需要一条可见范围。" style={{ marginBottom: 12 }} />
            ) : null}
            {grants.map((row, index) => (
              <Row key={index} gutter={12} align="middle" style={{ marginBottom: 8 }}>
                <Col span={5}>
                  <Select
                    style={{ width: '100%' }}
                    value={row.scopeType}
                    options={[
                      { value: 1, label: '全体员工' },
                      { value: 2, label: '指定部门' },
                      { value: 3, label: '指定员工' },
                    ]}
                    onChange={(value: number) =>
                      updateGrant(index, { scopeType: value, targetId: undefined, includeChildren: 0 })
                    }
                  />
                </Col>
                {row.scopeType === 2 ? (
                  <>
                    <Col span={9}>
                      <TreeSelect
                        allowClear
                        treeDefaultExpandAll
                        style={{ width: '100%' }}
                        placeholder="请选择部门"
                        value={row.targetId}
                        treeData={deptTreeData}
                        onChange={(value) => updateGrant(index, { targetId: value })}
                      />
                    </Col>
                    <Col span={6}>
                      <Space>
                        <Switch
                          checked={row.includeChildren === 1}
                          onChange={(checked) => updateGrant(index, { includeChildren: checked ? 1 : 0 })}
                        />
                        <span>包含下级部门</span>
                      </Space>
                    </Col>
                  </>
                ) : null}
                {row.scopeType === 3 ? (
                  <Col span={15}>
                    <Select
                      allowClear
                      showSearch
                      filterOption={false}
                      loading={employeeLoading}
                      style={{ width: '100%' }}
                      placeholder="输入姓名、工号或手机号搜索员工"
                      value={row.targetId}
                      options={employeeOptions}
                      onSearch={(value) => {
                        void searchEmployees(value);
                      }}
                      onChange={(value) => updateGrant(index, { targetId: value })}
                    />
                  </Col>
                ) : null}
                <Col flex="auto">
                  <Button type="link" danger onClick={() => setGrants((prev) => prev.filter((_, i) => i !== index))}>
                    删除
                  </Button>
                </Col>
              </Row>
            ))}
            <Button
              type="dashed"
              block
              onClick={() => setGrants((prev) => [...prev, { scopeType: 1, includeChildren: 0 }])}
            >
              + 添加可见范围
            </Button>
          </Card>

          <Card type="inner" title="发布管理">
            <Space wrap>
              {detail?.status !== 2 ? (
                <Button type="primary" onClick={openPublish}>
                  发布公文
                </Button>
              ) : (
                <Popconfirm title="下架后员工端将不再可见，确认下架？" onConfirm={handleUnpublish}>
                  <Button danger>下架公文</Button>
                </Popconfirm>
              )}
              <Typography.Text type="secondary">
                发布前请确认已上传公文文件并保存可见范围；支持设置定时发布与失效时间。
              </Typography.Text>
            </Space>
          </Card>
        </>
      ) : null}

      <Modal
        title="发布公文"
        open={publishOpen}
        confirmLoading={publishing}
        onCancel={() => setPublishOpen(false)}
        onOk={handlePublish}
        okText="确认发布"
        destroyOnClose
      >
        <Form form={publishForm} layout="vertical">
          <Form.Item name="publishAt" label="发布时间（选填）">
            <DatePicker showTime format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} placeholder="默认立即发布" />
          </Form.Item>
          <Form.Item
            name="expireAt"
            label="失效时间（选填）"
            dependencies={['publishAt']}
            rules={[
              ({ getFieldValue }) => ({
                validator(_, value: Dayjs | undefined) {
                  if (!value) return Promise.resolve();
                  const publishAt = (getFieldValue('publishAt') as Dayjs | undefined) ?? dayjs();
                  if (!value.isAfter(publishAt)) {
                    return Promise.reject(new Error('失效时间必须晚于发布时间'));
                  }
                  return Promise.resolve();
                },
              }),
            ]}
          >
            <DatePicker showTime format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} placeholder="到期后自动过期" />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}