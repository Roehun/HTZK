import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Radio,
  Row,
  Segmented,
  Select,
  Space,
  Spin,
  Statistic,
  Switch,
  Table,
  Tag,
  TreeSelect,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import {
  paperApi,
  PaperQuestionItem,
  PaperQuestionPayload,
  RandomRulePayload,
} from '../../api/paper';
import { questionApi, QuestionCategoryNode, QuestionItem } from '../../api/question';
import {
  DIFFICULTY_LABELS,
  DIFFICULTY_OPTIONS,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_OPTIONS,
} from '../../utils/dict';

interface SelectedQuestion {
  questionId: string;
  type: number;
  stem: string;
  score: number;
}

interface CategoryOption {
  title: string;
  value: string;
  children?: CategoryOption[];
}

function toCategoryOptions(nodes: QuestionCategoryNode[]): CategoryOption[] {
  return nodes.map((node) => ({
    title: node.name,
    value: node.id,
    children: node.children?.length ? toCategoryOptions(node.children) : undefined,
  }));
}

function flattenCategories(nodes: QuestionCategoryNode[], depth = 0): Array<{ id: string; name: string }> {
  const result: Array<{ id: string; name: string }> = [];
  for (const node of nodes) {
    result.push({ id: node.id, name: `${'　'.repeat(depth)}${node.name}` });
    if (node.children?.length) {
      result.push(...flattenCategories(node.children, depth + 1));
    }
  }
  return result;
}

export default function PaperFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const [form] = Form.useForm();
  const [pickerForm] = Form.useForm();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [mode, setMode] = useState<'manual' | 'random'>('manual');
  const [editComposeType, setEditComposeType] = useState<number>(0);

  const [categories, setCategories] = useState<QuestionCategoryNode[]>([]);
  const [selected, setSelected] = useState<SelectedQuestion[]>([]);
  const [rules, setRules] = useState<RandomRulePayload[]>([]);
  const [previewList, setPreviewList] = useState<PaperQuestionItem[]>([]);
  const [previewTotal, setPreviewTotal] = useState<number>(0);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerRows, setPickerRows] = useState<QuestionItem[]>([]);
  const [pickerTotal, setPickerTotal] = useState(0);
  const [pickerPage, setPickerPage] = useState(1);
  const [pickerPageSize, setPickerPageSize] = useState(10);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerSelectedKeys, setPickerSelectedKeys] = useState<string[]>([]);

  const enabledTypes = Form.useWatch('enabledTypes', form) as number[] | undefined;

  useEffect(() => {
    setLoading(true);
    questionApi
      .categoryTree()
      .then((tree) => setCategories(tree))
      .catch(() => undefined);

    if (!id) {
      form.setFieldsValue({
        name: '',
        description: '',
        enabledTypes: [1, 2, 3, 4, 5],
        multiChoiceStrategy: 1,
        blankIgnoreCase: 1,
      });
      setSelected([]);
      setRules([{ count: 5, score: 2 }]);
      setMode('manual');
      setLoading(false);
      return;
    }

    paperApi
      .detail(id)
      .then((detail) => {
        setEditComposeType(detail.composeType);
        setMode(detail.composeType === 2 ? 'random' : 'manual');
        form.setFieldsValue({
          name: detail.name,
          description: detail.description ?? '',
          enabledTypes: detail.enabledTypes,
          multiChoiceStrategy: detail.multiChoiceStrategy,
          blankIgnoreCase: detail.blankIgnoreCase,
        });
        if (detail.composeType === 1) {
          setSelected(
            (detail.questions ?? []).map((q) => ({
              questionId: q.questionId,
              type: q.type,
              stem: q.stem,
              score: Number(q.score ?? 0),
            })),
          );
        }
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [id, form]);

  const totalCount = useMemo(() => selected.length, [selected]);
  const totalScore = useMemo(
    () => Math.round(selected.reduce((sum, q) => sum + Number(q.score || 0), 0) * 100) / 100,
    [selected],
  );

  const randomCount = useMemo(() => rules.reduce((sum, r) => sum + Number(r.count || 0), 0), [rules]);
  const randomScore = useMemo(
    () => Math.round(rules.reduce((sum, r) => sum + Number(r.count || 0) * Number(r.score || 0), 0) * 100) / 100,
    [rules],
  );

  const categoryOptions = useMemo(() => toCategoryOptions(categories), [categories]);
  const flatCategories = useMemo(
    () => flattenCategories(categories).map((item) => ({ value: item.id, label: item.name })),
    [categories],
  );

  const fetchPicker = useCallback(
    async (nextPage: number, nextSize: number) => {
      setPickerLoading(true);
      try {
        const values = pickerForm.getFieldsValue();
        const res = await questionApi.list({
          page: nextPage,
          pageSize: nextSize,
          categoryId: values.categoryId,
          type: values.type,
          difficulty: values.difficulty,
          keyword: values.keyword?.trim() || undefined,
          status: 1,
          includeChildren: true,
        });
        setPickerRows(res.items);
        setPickerTotal(res.total);
      } catch {
        // 已提示
      } finally {
        setPickerLoading(false);
      }
    },
    [pickerForm],
  );

  useEffect(() => {
    if (!pickerOpen) return;
    void fetchPicker(pickerPage, pickerPageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickerOpen, pickerPage, pickerPageSize]);

  const openPicker = () => {
    pickerForm.resetFields();
    setPickerPage(1);
    setPickerSelectedKeys([]);
    setPickerOpen(true);
  };

  const handlePickerSearch = () => {
    setPickerPage(1);
    void fetchPicker(1, pickerPageSize);
  };

  const handlePickerReset = () => {
    pickerForm.resetFields();
    setPickerPage(1);
    pickerLoadingSet();
  };

  const pickerLoadingSet = () => {
    setPickerLoading(true);
    questionApi
      .list({ page: 1, pageSize: pickerPageSize, status: 1, includeChildren: true })
      .then((res) => {
        setPickerRows(res.items);
        setPickerTotal(res.total);
        setPickerPage(1);
      })
      .catch(() => undefined)
      .finally(() => setPickerLoading(false));
  };

  const confirmPicker = () => {
    const existing = new Set(selected.map((q) => q.questionId));
    const toAdd = pickerRows
      .filter((row) => pickerSelectedKeys.includes(row.id) && !existing.has(row.id))
      .map((row) => ({
        questionId: row.id,
        type: row.type,
        stem: row.stem,
        score: Number(row.scoreSuggest ?? 5),
      }));
    if (toAdd.length === 0 && pickerSelectedKeys.length === 0) {
      message.warning('请先选择题目');
      return;
    }
    setSelected((prev) => [...prev, ...toAdd]);
    setPickerOpen(false);
  };

  const updateSelectedScore = (questionId: string, score: number | null) => {
    setSelected((prev) =>
      prev.map((q) => (q.questionId === questionId ? { ...q, score: score ?? 0 } : q)),
    );
  };

  const moveSelected = (index: number, offset: number) => {
    const target = index + offset;
    if (target < 0 || target >= selected.length) return;
    setSelected((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const updateRule = (index: number, patch: Partial<RandomRulePayload>) => {
    setRules((prev) => prev.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)));
  };

  const buildBase = async () => {
    const values = await form.validateFields();
    return {
      name: String(values.name).trim(),
      description: values.description?.trim() || undefined,
      enabledTypes: values.enabledTypes as number[],
      multiChoiceStrategy: values.multiChoiceStrategy as 1 | 2,
      blankIgnoreCase: (values.blankIgnoreCase ? 1 : 0) as 0 | 1,
    };
  };

  const validateRules = (): boolean => {
    if (rules.length === 0) {
      message.error('至少需要一条抽题规则');
      return false;
    }
    for (let i = 0; i < rules.length; i += 1) {
      const rule = rules[i];
      const rowNo = i + 1;
      if (!rule.count || rule.count < 1 || rule.count > 500) {
        message.error(`第 ${rowNo} 条规则抽题数量需在 1-500 之间`);
        return false;
      }
      if (rule.score === undefined || rule.score === null || Number.isNaN(rule.score) || rule.score < 0) {
        message.error(`第 ${rowNo} 条规则的单题分值不能为空且不能小于 0`);
        return false;
      }
    }
    return true;
  };

  const handlePreview = async () => {
    try {
      const base = await buildBase();
      if (!validateRules()) return;
      setPreviewing(true);
      const result = await paperApi.previewRandom({ ...base, rules });
      setPreviewList(result.questions);
      setPreviewTotal(Number(result.totalScore ?? 0));
      message.success(`预览成功，共抽取 ${result.questions.length} 道题`);
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) {
        return;
      }
    } finally {
      setPreviewing(false);
    }
  };

  const handleSubmit = async () => {
    let base;
    try {
      base = await buildBase();
    } catch {
      return;
    }

    const effectiveMode = isEdit && editComposeType === 2 ? 'random' : mode;

    if (effectiveMode === 'manual') {
      if (selected.length === 0) {
        message.error('请至少添加一道题目');
        return;
      }
      if (selected.some((q) => q.score < 0 || Number.isNaN(q.score))) {
        message.error('题目分值不能小于 0');
        return;
      }
      if (totalScore <= 0) {
        message.error('试卷总分必须大于 0');
        return;
      }
      const questions: PaperQuestionPayload[] = selected.map((q) => ({
        questionId: q.questionId,
        score: q.score,
      }));
      setSaving(true);
      try {
        if (isEdit && id) {
          await paperApi.update(id, { ...base, questions });
          message.success('试卷已更新');
          const detail = await paperApi.detail(id);
          setSelected(
            (detail.questions ?? []).map((q) => ({
              questionId: q.questionId,
              type: q.type,
              stem: q.stem,
              score: Number(q.score ?? 0),
            })),
          );
        } else {
          await paperApi.createManual({ ...base, questions });
          message.success('试卷创建成功');
          navigate('/papers');
        }
      } catch {
        // 已提示
      } finally {
        setSaving(false);
      }
      return;
    }

    // 随机组卷
    if (!isEdit) {
      if (!validateRules()) return;
    }
    setSaving(true);
    try {
      if (isEdit && id) {
        await paperApi.update(id, base);
        message.success('试卷基础信息已更新');
      } else {
        await paperApi.createRandom({ ...base, rules });
        message.success('随机试卷生成成功');
        navigate('/papers');
      }
    } catch {
      // 已提示
    } finally {
      setSaving(false);
    }
  };

  const manualColumns: ColumnsType<SelectedQuestion> = [
    {
      title: '序号',
      key: 'index',
      width: 60,
      render: (_, __, index) => index + 1,
    },
    {
      title: '题型',
      dataIndex: 'type',
      width: 90,
      render: (value: number) => <Tag>{QUESTION_TYPE_LABELS[value] ?? value}</Tag>,
    },
    {
      title: '题干',
      dataIndex: 'stem',
      ellipsis: true,
    },
    {
      title: '分值',
      dataIndex: 'score',
      width: 130,
      render: (value: number, record) => (
        <InputNumber
          min={0}
          max={1000}
          value={value}
          onChange={(val) => updateSelectedScore(record.questionId, val)}
          style={{ width: 100 }}
        />
      ),
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      render: (_, record, index) => (
        <Space size={0}>
          <Button
            type="text"
            size="small"
            icon={<ArrowUpOutlined />}
            disabled={index === 0}
            onClick={() => moveSelected(index, -1)}
          />
          <Button
            type="text"
            size="small"
            icon={<ArrowDownOutlined />}
            disabled={index === selected.length - 1}
            onClick={() => moveSelected(index, 1)}
          />
          <Button
            type="text"
            size="small"
            danger
            icon={<DeleteOutlined />}
            onClick={() => setSelected((prev) => prev.filter((q) => q.questionId !== record.questionId))}
          />
        </Space>
      ),
    },
  ];

  const pickerColumns: ColumnsType<QuestionItem> = [
    { title: '题型', dataIndex: 'type', width: 80, render: (v: number) => QUESTION_TYPE_LABELS[v] ?? v },
    { title: '题干', dataIndex: 'stem', ellipsis: true },
    {
      title: '难度',
      dataIndex: 'difficulty',
      width: 70,
      render: (v: number) => DIFFICULTY_LABELS[v] ?? v,
    },
    { title: '分类', dataIndex: 'categoryName', width: 130, ellipsis: true },
    {
      title: '建议分值',
      dataIndex: 'scoreSuggest',
      width: 90,
      render: (v: number | null) => (v === null || v === undefined ? '-' : v),
    },
  ];

  const ruleColumns: ColumnsType<RandomRulePayload> = [
    {
      title: '题目分类',
      dataIndex: 'categoryId',
      width: 220,
      render: (value: string | undefined, _, index) => (
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="搜索分类，留空为全部"
          style={{ width: '100%' }}
          value={value}
          options={flatCategories}
          onChange={(val) => updateRule(index, { categoryId: val })}
        />
      ),
    },
    {
      title: '题型',
      dataIndex: 'type',
      width: 120,
      render: (value: number | undefined, _, index) => (
        <Select
          allowClear
          placeholder="全部题型"
          style={{ width: '100%' }}
          value={value}
          options={QUESTION_TYPE_OPTIONS}
          onChange={(val) => updateRule(index, { type: val })}
        />
      ),
    },
    {
      title: '难度',
      dataIndex: 'difficulty',
      width: 110,
      render: (value: number | undefined, _, index) => (
        <Select
          allowClear
          placeholder="全部难度"
          style={{ width: '100%' }}
          value={value}
          options={DIFFICULTY_OPTIONS}
          onChange={(val) => updateRule(index, { difficulty: val })}
        />
      ),
    },
    {
      title: '抽题数量',
      dataIndex: 'count',
      width: 140,
      render: (value: number, _, index) => (
        <InputNumber
          min={1}
          max={500}
          precision={0}
          value={value}
          style={{ width: 110 }}
          onChange={(val) => updateRule(index, { count: Number(val ?? 1) })}
        />
      ),
    },
    {
      title: '每题分值',
      dataIndex: 'score',
      width: 140,
      render: (value: number, _, index) => (
        <InputNumber
          min={0}
          max={1000}
          value={value}
          style={{ width: 110 }}
          onChange={(val) => updateRule(index, { score: Number(val ?? 0) })}
        />
      ),
    },
    {
      title: '小计',
      key: 'subtotal',
      width: 110,
      render: (_, rule) => `${Number(rule.count || 0) * Number(rule.score || 0)} 分`,
    },
    {
      title: '操作',
      key: 'action',
      width: 80,
      render: (_, __, index) => (
        <Button
          type="link"
          danger
          size="small"
          icon={<DeleteOutlined />}
          onClick={() => setRules((prev) => prev.filter((_, i) => i !== index))}
        >
          删除
        </Button>
      ),
    },
  ];

  const previewColumns: ColumnsType<PaperQuestionItem> = [
    { title: '序号', dataIndex: 'sortNo', width: 70 },
    {
      title: '题型',
      dataIndex: 'type',
      width: 90,
      render: (v: number) => QUESTION_TYPE_LABELS[v] ?? v,
    },
    { title: '题干', dataIndex: 'stem', ellipsis: true },
    { title: '分值', dataIndex: 'score', width: 80, render: (v: number | string) => `${Number(v)} 分` },
  ];

  if (loading) {
    return (
      <Card>
        <div style={{ textAlign: 'center', padding: 60 }}>
          <Spin size="large" />
        </div>
      </Card>
    );
  }

  const isRandomEdit = isEdit && editComposeType === 2;
  const effectiveMode = isRandomEdit ? 'random' : mode;

  return (
    <Card
      title={isEdit ? '编辑试卷' : '新建试卷'}
      extra={
        <Space>
          <Button onClick={() => navigate('/papers')}>返回列表</Button>
          <Button type="primary" loading={saving} onClick={handleSubmit}>
            {isEdit ? '保存修改' : effectiveMode === 'random' ? '生成试卷' : '保存试卷'}
          </Button>
        </Space>
      }
    >
      {isRandomEdit ? (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="随机组卷试卷仅支持修改基础信息（名称、说明、启用题型与判分策略），抽题规则与题目在生成时已固定。"
        />
      ) : null}

      <Form form={form} layout="vertical" style={{ maxWidth: 960 }}>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item
              name="name"
              label="试卷名称"
              rules={[
                { required: true, message: '请输入试卷名称' },
                { max: 200, message: '试卷名称不能超过 200 个字符' },
              ]}
            >
              <Input placeholder="请输入试卷名称" maxLength={200} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="enabledTypes"
              label="启用题型"
              rules={[{ required: true, message: '至少启用一种题型' }]}
            >
              <Checkbox.Group options={QUESTION_TYPE_OPTIONS} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="description" label="试卷说明" rules={[{ max: 2000, message: '说明不能超过 2000 个字符' }]}>
          <Input.TextArea rows={2} placeholder="选填，用于说明试卷用途与范围" maxLength={2000} showCount />
        </Form.Item>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="multiChoiceStrategy" label="多选题判分策略">
              <Radio.Group>
                <Radio value={1}>全对得分（漏选、错选不得分）</Radio>
                <Radio value={2}>半分制（部分正确按比例得分）</Radio>
              </Radio.Group>
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="blankIgnoreCase" label="填空题是否忽略大小写" valuePropName="checked" getValueFromEvent={(checked: boolean) => (checked ? 1 : 0)} getValueProps={(value: number) => ({ checked: value === 1 })}>
              <Switch checkedChildren="忽略" unCheckedChildren="区分" />
            </Form.Item>
          </Col>
        </Row>
      </Form>

      {!isRandomEdit ? (
        <div style={{ marginBottom: 16 }}>
          <Segmented
            value={mode}
            onChange={(val) => {
              setMode(val as 'manual' | 'random');
              setPreviewList([]);
            }}
            options={[
              { label: '手工组卷', value: 'manual' },
              { label: '随机组卷', value: 'random' },
            ]}
          />
        </div>
      ) : null}

      {effectiveMode === 'manual' ? (
        <Card
          type="inner"
          title="试卷题目"
          extra={
            <Button type="primary" icon={<PlusOutlined />} onClick={openPicker}>
              添加题目
            </Button>
          }
        >
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={8}>
              <Statistic title="当前题数" value={totalCount} suffix="题" />
            </Col>
            <Col span={8}>
              <Statistic title="当前总分" value={totalScore} suffix="分" precision={2} />
            </Col>
            <Col span={8} style={{ display: 'flex', alignItems: 'center' }}>
              {totalCount > 0 ? (
                <Typography.Text type="secondary">
                  平均每题 {totalCount > 0 ? (totalScore / totalCount).toFixed(2) : 0} 分
                </Typography.Text>
              ) : (
                <Typography.Text type="secondary">请点击右上角“添加题目”从题库选题</Typography.Text>
              )}
            </Col>
          </Row>
          <Table
            rowKey="questionId"
            columns={manualColumns}
            dataSource={selected}
            pagination={false}
            locale={{ emptyText: '尚未添加题目' }}
            size="small"
          />
        </Card>
      ) : (
        <Card
          type="inner"
          title="随机抽题规则"
          extra={
            <Space>
              <Button
                icon={<PlusOutlined />}
                disabled={isRandomEdit}
                onClick={() => setRules((prev) => [...prev, { count: 1, score: 2 }])}
              >
                添加规则
              </Button>
              <Button loading={previewing} disabled={isRandomEdit} onClick={handlePreview}>
                预览抽题
              </Button>
            </Space>
          }
        >
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={8}>
              <Statistic title="预计题数" value={randomCount} suffix="题" />
            </Col>
            <Col span={8}>
              <Statistic title="预计总分" value={randomScore} suffix="分" precision={2} />
            </Col>
            <Col span={8} style={{ display: 'flex', alignItems: 'center' }}>
              <Typography.Text type="secondary">
                随机组卷将从已启用题目中按规则抽取，数量不足时无法生成。
              </Typography.Text>
            </Col>
          </Row>
          <Table
            rowKey={(_, index) => String(index)}
            columns={ruleColumns}
            dataSource={rules}
            pagination={false}
            size="small"
            locale={{ emptyText: '尚未配置抽题规则' }}
          />

          {previewList.length > 0 ? (
            <div style={{ marginTop: 16 }}>
              <Typography.Title level={5}>
                抽题预览（共 {previewList.length} 题，总分 {previewTotal} 分）
              </Typography.Title>
              <Table
                rowKey="questionId"
                columns={previewColumns}
                dataSource={previewList}
                size="small"
                pagination={{ pageSize: 10, showTotal: (t) => `共 ${t} 条` }}
              />
            </div>
          ) : null}
        </Card>
      )}

      <Modal
        title={`选择题目（已选 ${pickerSelectedKeys.length} 题，已加入 ${selected.length} 题）`}
        open={pickerOpen}
        width={960}
        onCancel={() => setPickerOpen(false)}
        onOk={confirmPicker}
        okText="加入试卷"
        destroyOnClose
      >
        <Form form={pickerForm} layout="inline" className="filters" style={{ marginBottom: 12 }}>
          <Form.Item name="categoryId" label="分类">
            <TreeSelect
              allowClear
              showSearch
              treeNodeFilterProp="title"
              treeDefaultExpandAll
              placeholder="搜索或选择分类"
              treeData={categoryOptions}
              style={{ width: 200 }}
            />
          </Form.Item>
          <Form.Item name="type" label="题型">
            <Select allowClear placeholder="全部" style={{ width: 110 }} options={QUESTION_TYPE_OPTIONS} />
          </Form.Item>
          <Form.Item name="difficulty" label="难度">
            <Select allowClear placeholder="全部" style={{ width: 90 }} options={DIFFICULTY_OPTIONS} />
          </Form.Item>
          <Form.Item name="keyword" label="关键词">
            <Input placeholder="题干关键词" allowClear style={{ width: 150 }} onPressEnter={handlePickerSearch} />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" icon={<SearchOutlined />} onClick={handlePickerSearch}>
                查询
              </Button>
              <Button onClick={handlePickerReset}>重置</Button>
            </Space>
          </Form.Item>
        </Form>

        <Table
          rowKey="id"
          size="small"
          loading={pickerLoading}
          columns={pickerColumns}
          dataSource={pickerRows}
          rowSelection={{
            selectedRowKeys: pickerSelectedKeys,
            onChange: (keys) => setPickerSelectedKeys(keys as string[]),
            getCheckboxProps: (record) => {
              const allowed = !enabledTypes?.length || enabledTypes.includes(record.type);
              return {
                disabled: !allowed,
              };
            },
          }}
          pagination={{
            current: pickerPage,
            pageSize: pickerPageSize,
            total: pickerTotal,
            showSizeChanger: true,
            showTotal: (t) => `共 ${t} 条`,
            onChange: (nextPage, nextSize) => {
              setPickerPage(nextPage);
              setPickerPageSize(nextSize);
            },
          }}
        />
      </Modal>
    </Card>
  );
}