import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Drawer,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Radio,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  TreeSelect,
  Typography,
  message,
} from 'antd';
import { PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { useNavigate } from 'react-router-dom';
import {
  QuestionCategoryNode,
  QuestionItem,
  QuestionPayload,
  questionApi,
} from '../../api/question';
import {
  DIFFICULTY_LABELS,
  DIFFICULTY_OPTIONS,
  ENABLE_STATUS_OPTIONS,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_OPTIONS,
  formatDateTime,
  statusTagColor,
} from '../../utils/dict';

interface OptionForm {
  content?: string;
}

interface BlankForm {
  acceptableAnswers?: string[];
  caseSensitive?: boolean;
}

interface RubricForm {
  content?: string;
  score?: number;
}

interface QuestionFormValues {
  categoryId: string;
  type: number;
  difficulty: number;
  stem: string;
  analysis?: string;
  scoreSuggest?: number;
  sortNo?: number;
  status?: number;
  options?: OptionForm[];
  standardSingle?: string;
  standardMulti?: string[];
  standardJudge?: string;
  blankAnswers?: BlankForm[];
  standardEssay?: string;
  rubrics?: RubricForm[];
}

function toTreeSelectData(
  nodes: QuestionCategoryNode[],
  disabledSelf?: string,
): Array<{ value: string; title: string; disabled?: boolean; children?: ReturnType<typeof toTreeSelectData> }> {
  return nodes.map((node) => ({
    value: node.id,
    title: `${node.name}${node.status === 1 ? '' : '（已停用）'}`,
    disabled: node.id === disabledSelf,
    children:
      node.children && node.children.length > 0 ? toTreeSelectData(node.children, disabledSelf) : undefined,
  }));
}

function letter(index: number): string {
  return String.fromCharCode(65 + index);
}

export default function QuestionsPage() {
  const navigate = useNavigate();
  const [tree, setTree] = useState<QuestionCategoryNode[]>([]);
  const [items, setItems] = useState<QuestionItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<{
    categoryId?: string;
    includeChildren?: boolean;
    type?: number;
    difficulty?: number;
    status?: number;
    keyword?: string;
  }>({});
  const [keywordInput, setKeywordInput] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<QuestionItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<QuestionFormValues>();
  const typeWatch = Form.useWatch('type', form);
  const optionsWatch = Form.useWatch('options', form) as OptionForm[] | undefined;
  const rubricsWatch = Form.useWatch('rubrics', form) as RubricForm[] | undefined;
  const scoreSuggestWatch = Form.useWatch('scoreSuggest', form) as number | undefined;

  const loadTree = useCallback(async () => {
    try {
      const data = await questionApi.categoryTree();
      setTree(Array.isArray(data) ? data : []);
    } catch {
      // 错误已统一提示
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await questionApi.list({ page, pageSize, ...filters });
      setItems(result.items ?? []);
      setTotal(result.total ?? 0);
    } catch {
      // 错误已统一提示
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, filters]);

  useEffect(() => {
    void loadTree();
  }, [loadTree]);

  useEffect(() => {
    void load();
  }, [load]);

  const filterTreeData = useMemo(() => toTreeSelectData(tree), [tree]);
  const formTreeData = useMemo(() => toTreeSelectData(tree, editing?.categoryId), [tree, editing]);

  const optionKeys = useMemo(() => (optionsWatch ?? []).map((_, index) => letter(index)), [optionsWatch]);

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
    form.setFieldsValue({
      type: 1,
      difficulty: 2,
      scoreSuggest: 5,
      sortNo: 0,
      status: 1,
      options: [{ content: '' }, { content: '' }, { content: '' }, { content: '' }],
      standardSingle: 'A',
      standardMulti: [],
      standardJudge: 'true',
      blankAnswers: [{ acceptableAnswers: [], caseSensitive: false }],
      rubrics: [],
    });
    setDrawerOpen(true);
  };

  const openEdit = (record: QuestionItem) => {
    setEditing(record);
    form.resetFields();
    const correctKeys = (record.options ?? [])
      .map((option, index) => (option.isCorrect === 1 ? option.optionKey || letter(index) : null))
      .filter((key): key is string => Boolean(key));
    const values: Partial<QuestionFormValues> = {
      categoryId: record.categoryId,
      type: record.type,
      difficulty: record.difficulty,
      stem: record.stem,
      analysis: record.analysis ?? undefined,
      scoreSuggest: record.scoreSuggest ?? undefined,
      sortNo: record.sortNo,
      status: record.status,
    };
    if (record.type === 1 || record.type === 2) {
      values.options = (record.options ?? []).map((option) => ({ content: option.content }));
      if (record.type === 1) {
        values.standardSingle = correctKeys[0] ?? 'A';
      } else {
        values.standardMulti = correctKeys;
      }
    } else if (record.type === 3) {
      const answer = typeof record.standardAnswer === 'string' ? record.standardAnswer.toLowerCase() : 'true';
      values.standardJudge = answer === 'false' || answer === '错' || answer === '错误' ? 'false' : 'true';
    } else if (record.type === 4) {
      values.blankAnswers = [...(record.blankAnswers ?? [])]
        .sort((a, b) => a.blankIndex - b.blankIndex)
        .map((blank) => ({
          acceptableAnswers: blank.acceptableAnswers ?? [],
          caseSensitive: blank.caseSensitive === 1,
        }));
    } else if (record.type === 5) {
      values.standardEssay = typeof record.standardAnswer === 'string' ? record.standardAnswer : undefined;
      values.rubrics = (record.rubrics ?? []).map((rubric) => ({ content: rubric.content, score: Number(rubric.score) }));
    }
    form.setFieldsValue(values as QuestionFormValues);
    setDrawerOpen(true);
  };

  const buildPayload = (values: QuestionFormValues): QuestionPayload | null => {
    const base: QuestionPayload = {
      categoryId: values.categoryId,
      type: values.type,
      stem: values.stem.trim(),
      difficulty: values.difficulty,
      analysis: values.analysis?.trim() || undefined,
      scoreSuggest: values.scoreSuggest,
      sortNo: values.sortNo ?? 0,
      status: editing ? editing.status : 1,
    };
    if (values.type === 1) {
      const options = values.options ?? [];
      const correctKey = values.standardSingle;
      if (!correctKey || !optionKeys.includes(correctKey)) {
        message.warning('请选择有效的单选题正确答案');
        return null;
      }
      return {
        ...base,
        options: options.map((option, index) => ({
          optionKey: letter(index),
          content: (option.content ?? '').trim(),
          isCorrect: letter(index) === correctKey ? 1 : 0,
        })),
        standardAnswer: correctKey,
      };
    }
    if (values.type === 2) {
      const options = values.options ?? [];
      const correctKeys = (values.standardMulti ?? []).filter((key) => optionKeys.includes(key));
      if (correctKeys.length < 2) {
        message.warning('多选题至少需要选择 2 个正确答案');
        return null;
      }
      return {
        ...base,
        options: options.map((option, index) => ({
          optionKey: letter(index),
          content: (option.content ?? '').trim(),
          isCorrect: correctKeys.includes(letter(index)) ? 1 : 0,
        })),
        standardAnswer: correctKeys,
      };
    }
    if (values.type === 3) {
      return { ...base, standardAnswer: values.standardJudge === 'false' ? 'false' : 'true' };
    }
    if (values.type === 4) {
      const blanks = values.blankAnswers ?? [];
      if (blanks.length === 0) {
        message.warning('填空题至少需要配置 1 个空');
        return null;
      }
      const blankAnswers = blanks.map((blank, index) => ({
        blankIndex: index + 1,
        acceptableAnswers: (blank.acceptableAnswers ?? []).map((item) => item.trim()).filter(Boolean),
        caseSensitive: blank.caseSensitive ? 1 : 0,
      }));
      if (blankAnswers.some((blank) => blank.acceptableAnswers.length === 0)) {
        message.warning('每个填空都需要配置至少一个可接受答案');
        return null;
      }
      return { ...base, blankAnswers };
    }
    if (values.type === 5) {
      const standardAnswer = values.standardEssay?.trim() ?? '';
      const rubrics = (values.rubrics ?? [])
        .filter((rubric) => (rubric.content ?? '').trim() || Number(rubric.score ?? 0) > 0)
        .map((rubric, index) => ({
          content: (rubric.content ?? '').trim(),
          score: Number(rubric.score ?? 0),
          sortNo: index + 1,
        }));
      if (rubrics.some((rubric) => !rubric.content)) {
        message.warning('评分要点内容不能为空');
        return null;
      }
      if (!standardAnswer && rubrics.length === 0) {
        message.warning('问答题需要填写参考答案或配置评分要点');
        return null;
      }
      const rubricTotal = rubrics.reduce((sum, rubric) => sum + rubric.score, 0);
      if (values.scoreSuggest !== undefined && values.scoreSuggest !== null && rubricTotal > values.scoreSuggest) {
        message.warning(`评分要点合计 ${rubricTotal} 分超过建议分值 ${values.scoreSuggest} 分`);
        return null;
      }
      return {
        ...base,
        standardAnswer: standardAnswer || undefined,
        rubrics: rubrics.length > 0 ? rubrics : undefined,
      };
    }
    return null;
  };

  const handleSave = async () => {
    const values = await form.validateFields();
    const payload = buildPayload(values);
    if (!payload) {
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await questionApi.update(editing.id, payload);
        message.success('题目已更新');
      } else {
        await questionApi.create(payload);
        message.success('题目已创建');
      }
      setDrawerOpen(false);
      await loadTree();
      await load();
    } catch {
      // 错误已统一提示
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (record: QuestionItem) => {
    try {
      await questionApi.setStatus(record.id, record.status === 1 ? 0 : 1);
      message.success(record.status === 1 ? '题目已停用' : '题目已启用');
      await load();
    } catch {
      // 错误已统一提示
    }
  };

  const handleDelete = async (record: QuestionItem) => {
    try {
      await questionApi.remove(record.id);
      message.success('题目已删除');
      await load();
    } catch {
      // 错误已统一提示
    }
  };

  const columns: ColumnsType<QuestionItem> = [
    {
      title: '题干',
      dataIndex: 'stem',
      key: 'stem',
      width: 340,
      render: (value: string) => (
        <Typography.Text ellipsis={{ tooltip: value }} style={{ maxWidth: 320 }}>
          {value}
        </Typography.Text>
      ),
    },
    { title: '分类', dataIndex: 'categoryName', key: 'categoryName', width: 150 },
    {
      title: '题型',
      dataIndex: 'type',
      key: 'type',
      width: 100,
      render: (value: number) => QUESTION_TYPE_LABELS[value] ?? value,
    },
    {
      title: '难度',
      dataIndex: 'difficulty',
      key: 'difficulty',
      width: 80,
      render: (value: number) => (
        <Tag color={value === 1 ? 'green' : value === 2 ? 'orange' : 'red'}>{DIFFICULTY_LABELS[value] ?? value}</Tag>
      ),
    },
    {
      title: '建议分值',
      dataIndex: 'scoreSuggest',
      key: 'scoreSuggest',
      width: 100,
      render: (value: number | null) => value ?? '-',
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (status: number) => <Tag color={statusTagColor(status)}>{status === 1 ? '启用' : '停用'}</Tag>,
    },
    { title: '更新时间', dataIndex: 'updatedAt', key: 'updatedAt', width: 170, render: (value) => formatDateTime(value) },
    {
      title: '操作',
      key: 'actions',
      width: 170,
      fixed: 'right',
      render: (_, record) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => openEdit(record)}>
            编辑
          </Button>
          <Popconfirm
            title={record.status === 1 ? '确认停用该题目？' : '确认启用该题目？'}
            onConfirm={() => handleToggleStatus(record)}
          >
            <Button type="link" size="small" danger={record.status === 1}>
              {record.status === 1 ? '停用' : '启用'}
            </Button>
          </Popconfirm>
          <Popconfirm title="确认删除该题目？已被试卷引用的题目无法删除，可改为停用。" onConfirm={() => handleDelete(record)}>
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const rubricTotal = (rubricsWatch ?? []).reduce((sum, rubric) => sum + Number(rubric?.score ?? 0), 0);

  return (
    <div>
      <div className="page-toolbar">
        <Typography.Title level={4} style={{ margin: 0 }}>
          题目管理
        </Typography.Title>
        <div className="actions">
          <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>
            刷新
          </Button>
          <Button onClick={() => navigate('/questions/import')}>批量导入</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新建题目
          </Button>
        </div>
      </div>
      <Card>
        <div className="page-toolbar">
          <div className="filters">
            <TreeSelect
              treeData={filterTreeData}
              placeholder="题目分类"
              allowClear
              showSearch
              treeNodeFilterProp="title"
              treeDefaultExpandAll
              style={{ width: 190 }}
              value={filters.categoryId}
              onChange={(value) => {
                setPage(1);
                setFilters((prev) => ({ ...prev, categoryId: value }));
              }}
            />
            <Checkbox
              checked={Boolean(filters.includeChildren)}
              onChange={(e) => {
                setPage(1);
                setFilters((prev) => ({ ...prev, includeChildren: e.target.checked || undefined }));
              }}
            >
              包含下级
            </Checkbox>
            <Select
              placeholder="题型"
              allowClear
              style={{ width: 120 }}
              options={QUESTION_TYPE_OPTIONS}
              value={filters.type}
              onChange={(value) => {
                setPage(1);
                setFilters((prev) => ({ ...prev, type: value }));
              }}
            />
            <Select
              placeholder="难度"
              allowClear
              style={{ width: 100 }}
              options={DIFFICULTY_OPTIONS}
              value={filters.difficulty}
              onChange={(value) => {
                setPage(1);
                setFilters((prev) => ({ ...prev, difficulty: value }));
              }}
            />
            <Select
              placeholder="状态"
              allowClear
              style={{ width: 110 }}
              options={ENABLE_STATUS_OPTIONS}
              value={filters.status}
              onChange={(value) => {
                setPage(1);
                setFilters((prev) => ({ ...prev, status: value }));
              }}
            />
            <Input
              placeholder="题干关键词"
              value={keywordInput}
              allowClear
              style={{ width: 190 }}
              onChange={(e) => setKeywordInput(e.target.value)}
              onPressEnter={handleSearch}
            />
            <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>
              查询
            </Button>
            <Button onClick={handleReset}>重置</Button>
          </div>
        </div>
        <Table<QuestionItem>
          rowKey="id"
          columns={columns}
          dataSource={items}
          loading={loading}
          scroll={{ x: 1250 }}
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
          locale={{ emptyText: '暂无题目数据' }}
        />
      </Card>

      <Drawer
        title={editing ? '编辑题目' : '新建题目'}
        width={760}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        destroyOnClose
        extra={
          <Space>
            <Button onClick={() => setDrawerOpen(false)}>取消</Button>
            <Button type="primary" onClick={() => void handleSave()} loading={saving}>
              保存
            </Button>
          </Space>
        }
      >
        <Form<QuestionFormValues> form={form} layout="vertical" preserve={false}>
          <Form.Item name="categoryId" label="题目分类" rules={[{ required: true, message: '请选择题目分类' }]}>
            <TreeSelect treeData={formTreeData} placeholder="请选择分类" treeDefaultExpandAll showSearch treeNodeFilterProp="title" />
          </Form.Item>
          <Space size="large" wrap>
            <Form.Item name="type" label="题型" rules={[{ required: true, message: '请选择题型' }]} style={{ width: 180 }}>
              <Select options={QUESTION_TYPE_OPTIONS} />
            </Form.Item>
            <Form.Item name="difficulty" label="难度" rules={[{ required: true, message: '请选择难度' }]} style={{ width: 140 }}>
              <Select options={DIFFICULTY_OPTIONS} />
            </Form.Item>
            <Form.Item name="scoreSuggest" label="建议分值" style={{ width: 140 }}>
              <InputNumber min={0} max={1000} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="sortNo" label="排序" style={{ width: 120 }}>
              <InputNumber min={0} max={99999} style={{ width: '100%' }} />
            </Form.Item>
          </Space>
          <Form.Item name="stem" label="题干" rules={[{ required: true, message: '请输入题干' }, { max: 5000, message: '最多 5000 个字符' }]}>
            <Input.TextArea rows={4} placeholder="请输入题干内容" />
          </Form.Item>

          {(typeWatch === 1 || typeWatch === 2) && (
            <>
              <Form.List
                name="options"
                rules={[
                  {
                    validator: async (_, value) => {
                      if (!Array.isArray(value) || value.length < 2) {
                        throw new Error('选择题至少需要 2 个选项');
                      }
                    },
                  },
                ]}
              >
                {(fields, { add, remove }, { errors }) => (
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ fontWeight: 500, marginBottom: 8 }}>选项设置</div>
                    {fields.map((field, index) => (
                      <Space key={field.key} align="baseline" style={{ display: 'flex', marginBottom: 8 }}>
                        <span style={{ width: 64, display: 'inline-block' }}>选项 {letter(index)}</span>
                        <Form.Item
                          name={[field.name, 'content']}
                          rules={[{ required: true, message: '请输入选项内容' }]}
                          style={{ marginBottom: 0, width: 480 }}
                        >
                          <Input placeholder={`请输入选项 ${letter(index)} 内容`} />
                        </Form.Item>
                        {fields.length > 2 && (
                          <Button type="link" danger onClick={() => remove(field.name)}>
                            删除
                          </Button>
                        )}
                      </Space>
                    ))}
                    {fields.length < 10 && (
                      <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ content: '' })}>
                        添加选项
                      </Button>
                    )}
                    <Form.ErrorList errors={errors} />
                  </div>
                )}
              </Form.List>
              {typeWatch === 1 && (
                <Form.Item
                  name="standardSingle"
                  label="正确答案（单选）"
                  rules={[
                    { required: true, message: '请选择正确答案' },
                    {
                      validator: async (_, value) => {
                        if (value && !optionKeys.includes(value)) {
                          throw new Error('所选正确答案对应的选项已被删除，请重新选择');
                        }
                      },
                    },
                  ]}
                >
                  <Radio.Group options={optionKeys.map((key) => ({ label: `选项 ${key}`, value: key }))} />
                </Form.Item>
              )}
              {typeWatch === 2 && (
                <Form.Item
                  name="standardMulti"
                  label="正确答案（多选，至少 2 项）"
                  rules={[
                    {
                      validator: async (_, value) => {
                        if (!Array.isArray(value) || value.length < 2) {
                          throw new Error('多选题至少选择 2 个正确答案');
                        }
                        if (value.some((key: string) => !optionKeys.includes(key))) {
                          throw new Error('所选正确答案中存在已删除的选项，请重新选择');
                        }
                      },
                    },
                  ]}
                >
                  <Checkbox.Group
                    options={optionKeys.map((key) => ({ label: `选项 ${key}`, value: key }))}
                  />
                </Form.Item>
              )}
            </>
          )}

          {typeWatch === 3 && (
            <Form.Item name="standardJudge" label="正确答案（判断）" rules={[{ required: true, message: '请选择正确答案' }]}>
              <Radio.Group
                options={[
                  { label: '正确', value: 'true' },
                  { label: '错误', value: 'false' },
                ]}
              />
            </Form.Item>
          )}

          {typeWatch === 4 && (
            <Form.List name="blankAnswers" initialValue={[{ acceptableAnswers: [], caseSensitive: false }]}>
              {(fields, { add, remove }, { errors }) => (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontWeight: 500, marginBottom: 8 }}>填空答案设置（按空顺序从第 1 空开始）</div>
                  {fields.map((field, index) => (
                    <Space key={field.key} align="baseline" style={{ display: 'flex', marginBottom: 8 }} wrap>
                      <span style={{ width: 80, display: 'inline-block' }}>第 {index + 1} 空</span>
                      <Form.Item
                        name={[field.name, 'acceptableAnswers']}
                        rules={[
                          { required: true, message: '请配置可接受答案' },
                          {
                            validator: async (_, value) => {
                              if (!Array.isArray(value) || value.filter((item: string) => item.trim()).length === 0) {
                                throw new Error('请至少填写一个可接受答案');
                              }
                            },
                          },
                        ]}
                        style={{ marginBottom: 0, width: 400 }}
                      >
                        <Select
                          mode="tags"
                          open={false}
                          tokenSeparators={[',', '，']}
                          placeholder="输入答案后按回车，可添加多个"
                        />
                      </Form.Item>
                      <Form.Item name={[field.name, 'caseSensitive']} valuePropName="checked" style={{ marginBottom: 0 }}>
                        <Switch checkedChildren="区分大小写" unCheckedChildren="忽略大小写" />
                      </Form.Item>
                      {fields.length > 1 && (
                        <Button type="link" danger onClick={() => remove(field.name)}>
                          删除
                        </Button>
                      )}
                    </Space>
                  ))}
                  {fields.length < 20 && (
                    <Button
                      type="dashed"
                      icon={<PlusOutlined />}
                      onClick={() => add({ acceptableAnswers: [], caseSensitive: false })}
                    >
                      添加填空
                    </Button>
                  )}
                  <Form.ErrorList errors={errors} />
                </div>
              )}
            </Form.List>
          )}

          {typeWatch === 5 && (
            <>
              <Form.Item name="standardEssay" label="参考答案" rules={[{ max: 5000, message: '最多 5000 个字符' }]}>
                <Input.TextArea rows={3} placeholder="请输入参考答案（与评分要点至少填写一项）" />
              </Form.Item>
              <Form.List name="rubrics">
                {(fields, { add, remove }) => (
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ fontWeight: 500, marginBottom: 8 }}>
                      评分要点
                      {rubricTotal > 0 && (
                        <Typography.Text type="secondary" style={{ marginLeft: 12 }}>
                          要点合计：{rubricTotal} 分
                          {scoreSuggestWatch !== undefined && scoreSuggestWatch !== null
                            ? ` / 建议分值 ${scoreSuggestWatch} 分`
                            : ''}
                        </Typography.Text>
                      )}
                    </div>
                    {fields.map((field, index) => (
                      <Space key={field.key} align="baseline" style={{ display: 'flex', marginBottom: 8 }}>
                        <Form.Item
                          name={[field.name, 'content']}
                          rules={[{ required: true, message: '请输入评分要点' }]}
                          style={{ marginBottom: 0, width: 480 }}
                        >
                          <Input placeholder={`评分要点 ${index + 1}`} />
                        </Form.Item>
                        <Form.Item
                          name={[field.name, 'score']}
                          rules={[{ required: true, message: '请输入分值' }]}
                          style={{ marginBottom: 0, width: 120 }}
                        >
                          <InputNumber min={0} max={1000} placeholder="分值" addonAfter="分" style={{ width: '100%' }} />
                        </Form.Item>
                        <Button type="link" danger onClick={() => remove(field.name)}>
                          删除
                        </Button>
                      </Space>
                    ))}
                    <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ content: '', score: 0 })}>
                      添加评分要点
                    </Button>
                  </div>
                )}
              </Form.List>
            </>
          )}

          <Form.Item name="analysis" label="答案解析" rules={[{ max: 5000, message: '最多 5000 个字符' }]}>
            <Input.TextArea rows={3} placeholder="选填，用于考试后展示的题目解析" />
          </Form.Item>
        </Form>
      </Drawer>
    </div>
  );
}