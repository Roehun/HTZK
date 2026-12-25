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
  InputNumber,
  message,
  Radio,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  TreeSelect,
} from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import { examApi, ExamPayload, ExamScopePayload } from '../../api/exam';
import { orgApi, DepartmentNode, EmployeeItem } from '../../api/org';
import { paperApi, PaperItem } from '../../api/paper';
import { ANALYSE_OPEN_TYPE_OPTIONS, SCOPE_TYPE_OPTIONS } from '../../utils/dict';

interface DeptOption {
  title: string;
  value: string;
  children?: DeptOption[];
}

function toDeptOptions(nodes: DepartmentNode[]): DeptOption[] {
  return nodes.map((node) => ({
    title: node.name,
    value: node.id,
    children: node.children?.length ? toDeptOptions(node.children) : undefined,
  }));
}

interface ScopeFormValue {
  scopeType: number;
  targetId?: string;
  includeChildren?: number;
}

export default function ExamFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [form] = Form.useForm();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [papers, setPapers] = useState<PaperItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentNode[]>([]);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [knownNames, setKnownNames] = useState<Record<string, string>>({});
  const [employeeLoading, setEmployeeLoading] = useState(false);

  const scopes = Form.useWatch('scopes', form) as ScopeFormValue[] | undefined;
  const paperId = Form.useWatch('paperId', form) as string | undefined;
  const analysisOpenType = Form.useWatch('analysisOpenType', form) as number | undefined;

  const selectedPaper = useMemo(
    () => papers.find((paper) => paper.id === paperId),
    [papers, paperId],
  );

  const fetchEmployees = useCallback(async (keyword?: string) => {
    setEmployeeLoading(true);
    try {
      const res = await orgApi.employeeList({ page: 1, pageSize: 50, keyword: keyword?.trim() || undefined, status: 1 });
      setEmployees(res.items);
    } catch {
      // 已提示
    } finally {
      setEmployeeLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      paperApi.list({ page: 1, pageSize: 100 }),
      orgApi.departmentTree(),
    ])
      .then(([paperRes, deptTree]) => {
        setPapers(paperRes.items.filter((paper) => paper.status !== 3));
        setDepartments(deptTree);
      })
      .catch(() => undefined);

    void fetchEmployees();

    if (!id) {
      form.setFieldsValue({
        name: '',
        description: '',
        paperId: undefined,
        startAt: undefined,
        endAt: undefined,
        durationMinutes: 60,
        attemptLimit: 1,
        passScore: 60,
        shuffleQuestion: 1,
        shuffleOption: 0,
        scoreVisibleStrategy: 1,
        analysisOpenType: 1,
        analysisOpenAt: undefined,
        scopes: [{ scopeType: 1, includeChildren: 0 }],
      });
      setLoading(false);
      return;
    }

    examApi
      .detail(id)
      .then((exam) => {
        const names: Record<string, string> = {};
        exam.scopes.forEach((scope) => {
          if (scope.targetId) {
            names[`${scope.scopeType}-${scope.targetId}`] = scope.targetName ?? scope.targetId;
          }
        });
        setKnownNames(names);
        form.setFieldsValue({
          name: exam.name,
          description: exam.description ?? '',
          paperId: exam.paperId,
          startAt: exam.startAt ? dayjs(exam.startAt) : undefined,
          endAt: exam.endAt ? dayjs(exam.endAt) : undefined,
          durationMinutes: exam.durationMinutes,
          attemptLimit: exam.attemptLimit,
          passScore: Number(exam.passScore),
          shuffleQuestion: exam.shuffleQuestion === 1,
          shuffleOption: exam.shuffleOption === 1,
          scoreVisibleStrategy: exam.scoreVisibleStrategy,
          analysisOpenType: exam.analysisOpenType,
          analysisOpenAt: exam.analysisOpenAt ? dayjs(exam.analysisOpenAt) : undefined,
          scopes: exam.scopes.length
            ? exam.scopes.map((scope) => ({
                scopeType: scope.scopeType,
                targetId: scope.targetId ?? undefined,
                includeChildren: scope.includeChildren === 1 ? 1 : 0,
              }))
            : [{ scopeType: 1, includeChildren: 0 }],
        });
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [id, form, fetchEmployees]);

  const deptOptions = useMemo(() => toDeptOptions(departments), [departments]);

  const employeeOptions = useMemo(() => {
    const map = new Map<string, string>();
    employees.forEach((emp) => {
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
  }, [employees, knownNames]);

  const handlePaperChange = (value: string) => {
    const paper = papers.find((item) => item.id === value);
    if (paper && !isEdit) {
      const total = Number(paper.totalScore ?? 0);
      form.setFieldsValue({ passScore: Math.round(total * 60) / 100 });
    }
  };

  const handleSubmit = async () => {
    let values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    const start: Dayjs = values.startAt;
    const end: Dayjs = values.endAt;
    const payload: ExamPayload = {
      name: String(values.name).trim(),
      description: values.description?.trim() || undefined,
      paperId: values.paperId,
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      durationMinutes: Number(values.durationMinutes),
      attemptLimit: Number(values.attemptLimit),
      passScore: Number(values.passScore),
      shuffleQuestion: values.shuffleQuestion ? 1 : 0,
      shuffleOption: values.shuffleOption ? 1 : 0,
      scoreVisibleStrategy: Number(values.scoreVisibleStrategy),
      analysisOpenType: Number(values.analysisOpenType),
      analysisOpenAt:
        Number(values.analysisOpenType) === 3 && values.analysisOpenAt
          ? (values.analysisOpenAt as Dayjs).toISOString()
          : undefined,
      scopes: (values.scopes as ScopeFormValue[]).map((scope): ExamScopePayload => {
        if (scope.scopeType === 1) {
          return { scopeType: 1 };
        }
        if (scope.scopeType === 2) {
          return { scopeType: 2, targetId: scope.targetId, includeChildren: scope.includeChildren ? 1 : 0 };
        }
        return { scopeType: 3, targetId: scope.targetId };
      }),
    };

    setSaving(true);
    try {
      if (isEdit && id) {
        await examApi.update(id, payload);
        message.success('考试信息已更新');
        navigate(`/exams/${id}`);
      } else {
        const created = await examApi.create(payload);
        message.success('考试创建成功（草稿）');
        navigate(`/exams/${created.id}`);
      }
    } catch {
      // 已提示
    } finally {
      setSaving(false);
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
      title={isEdit ? '编辑考试' : '创建考试'}
      extra={
        <Space>
          <Button onClick={() => navigate('/exams')}>返回列表</Button>
          <Button type="primary" loading={saving} onClick={handleSubmit}>
            {isEdit ? '保存修改' : '创建考试'}
          </Button>
        </Space>
      }
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="考试创建后为草稿状态，仅草稿状态可编辑与删除；发布后系统将锁定试卷快照。"
      />
      <Form form={form} layout="vertical" style={{ maxWidth: 1000 }}>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item
              name="name"
              label="考试名称"
              rules={[
                { required: true, message: '请输入考试名称' },
                { max: 200, message: '考试名称不能超过 200 个字符' },
              ]}
            >
              <Input placeholder="请输入考试名称" maxLength={200} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="paperId" label="使用试卷" rules={[{ required: true, message: '请选择试卷' }]}>
              <Select
                placeholder="请选择已创建的试卷"
                showSearch
                optionFilterProp="label"
                onChange={handlePaperChange}
                options={papers.map((paper) => ({
                  value: paper.id,
                  label: `${paper.name}（${paper.questionCount}题 / ${Number(paper.totalScore)}分 / ${
                    paper.composeType === 1 ? '手工' : '随机'
                  }）`,
                }))}
              />
            </Form.Item>
          </Col>
        </Row>

        {selectedPaper ? (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message={`已选试卷：${selectedPaper.name}，共 ${selectedPaper.questionCount} 题，总分 ${Number(
              selectedPaper.totalScore,
            )} 分，及格分不能超过试卷总分。`}
          />
        ) : null}

        <Form.Item name="description" label="考试说明" rules={[{ max: 2000, message: '说明不能超过 2000 个字符' }]}>
          <Input.TextArea rows={2} maxLength={2000} showCount placeholder="选填，考生开考前可见" />
        </Form.Item>

        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="startAt" label="开考时间" rules={[{ required: true, message: '请选择开考时间' }]}>
              <DatePicker showTime format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} placeholder="选择开考时间" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="endAt"
              label="结束时间"
              dependencies={['startAt']}
              rules={[
                { required: true, message: '请选择结束时间' },
                ({ getFieldValue }) => ({
                  validator(_, value: Dayjs | undefined) {
                    const start = getFieldValue('startAt') as Dayjs | undefined;
                    if (!value || !start || !value.isBefore(start)) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error('结束时间必须晚于开考时间'));
                  },
                }),
              ]}
            >
              <DatePicker showTime format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} placeholder="选择结束时间" />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col span={8}>
            <Form.Item
              name="durationMinutes"
              label="考试时长（分钟）"
              rules={[{ required: true, message: '请输入考试时长' }]}
            >
              <InputNumber min={1} max={1440} precision={0} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item
              name="attemptLimit"
              label="允许作答次数"
              rules={[{ required: true, message: '请输入允许作答次数' }]}
            >
              <InputNumber min={1} max={20} precision={0} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item
              name="passScore"
              label="及格分"
              rules={[
                { required: true, message: '请输入及格分' },
                {
                  validator(_, value: number | undefined) {
                    if (value === undefined || value === null) return Promise.resolve();
                    if (value < 0) return Promise.reject(new Error('及格分不能为负数'));
                    const total = selectedPaper ? Number(selectedPaper.totalScore) : undefined;
                    if (total !== undefined && value > total) {
                      return Promise.reject(new Error(`及格分不能大于试卷总分 ${total}`));
                    }
                    return Promise.resolve();
                  },
                },
              ]}
            >
              <InputNumber min={0} max={10000} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col span={8}>
            <Form.Item name="shuffleQuestion" label="题目乱序" valuePropName="checked">
              <Switch checkedChildren="开启" unCheckedChildren="关闭" />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="shuffleOption" label="选项乱序" valuePropName="checked">
              <Switch checkedChildren="开启" unCheckedChildren="关闭" />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="scoreVisibleStrategy" label="成绩展示策略">
              <Radio.Group>
                <Radio value={1}>交卷显示客观分</Radio>
                <Radio value={2}>发布后显示总分</Radio>
              </Radio.Group>
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="analysisOpenType" label="解析开放方式">
              <Select options={ANALYSE_OPEN_TYPE_OPTIONS} />
            </Form.Item>
          </Col>
          {analysisOpenType === 3 ? (
            <Col span={12}>
              <Form.Item
                name="analysisOpenAt"
                label="解析开放时间"
                rules={[{ required: true, message: '解析开放方式为指定时间时必须填写开放时间' }]}
              >
                <DatePicker showTime format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} placeholder="选择开放时间" />
              </Form.Item>
            </Col>
          ) : null}
        </Row>

        <Card type="inner" title="参考人员范围" style={{ marginBottom: 16 }}>
          <Form.List
            name="scopes"
            rules={[
              {
                validator: async (_, value) => {
                  if (!value || value.length === 0) {
                    return Promise.reject(new Error('至少配置一条参考范围'));
                  }
                  return Promise.resolve();
                },
              },
            ]}
          >
            {(fields, { add, remove }, { errors }) => (
              <>
                {fields.map((field) => {
                  const scopeType = scopes?.[field.name]?.scopeType;
                  return (
                    <Row key={field.key} gutter={12} align="top" style={{ marginBottom: 4 }}>
                      <Col span={5}>
                        <Form.Item
                          name={[field.name, 'scopeType']}
                          rules={[{ required: true, message: '请选择范围类型' }]}
                        >
                          <Select
                            options={SCOPE_TYPE_OPTIONS}
                            onChange={(value: number) => {
                              const current = (form.getFieldValue(['scopes', field.name]) ?? {}) as ScopeFormValue;
                              form.setFieldValue(['scopes', field.name], {
                                scopeType: value,
                                targetId: undefined,
                                includeChildren: current.includeChildren ?? 0,
                              });
                            }}
                          />
                        </Form.Item>
                      </Col>
                      {scopeType === 2 ? (
                        <>
                          <Col span={9}>
                            <Form.Item
                              name={[field.name, 'targetId']}
                              rules={[{ required: true, message: '请选择部门' }]}
                            >
                              <TreeSelect
                                allowClear
                                treeDefaultExpandAll
                                placeholder="请选择部门"
                                treeData={deptOptions}
                              />
                            </Form.Item>
                          </Col>
                          <Col span={6}>
                            <Form.Item
                              name={[field.name, 'includeChildren']}
                              label="包含下级部门"
                              valuePropName="checked"
                              getValueFromEvent={(checked: boolean) => (checked ? 1 : 0)}
                              getValueProps={(value: number) => ({ checked: value === 1 })}
                              style={{ marginBottom: 0 }}
                            >
                              <Switch />
                            </Form.Item>
                          </Col>
                        </>
                      ) : null}
                      {scopeType === 3 ? (
                        <Col span={15}>
                          <Form.Item
                            name={[field.name, 'targetId']}
                            rules={[{ required: true, message: '请选择员工' }]}
                          >
                            <Select
                              allowClear
                              showSearch
                              filterOption={false}
                              loading={employeeLoading}
                              placeholder="输入姓名、工号或手机号搜索员工"
                              onSearch={(value) => {
                                void fetchEmployees(value);
                              }}
                              options={employeeOptions}
                            />
                          </Form.Item>
                        </Col>
                      ) : null}
                      <Col flex="auto" style={{ paddingTop: 4 }}>
                        <Button danger type="link" onClick={() => remove(field.name)}>
                          删除
                        </Button>
                      </Col>
                    </Row>
                  );
                })}
                <Button type="dashed" onClick={() => add({ scopeType: 1, includeChildren: 0 })} block>
                  + 添加参考范围
                </Button>
                <Form.ErrorList errors={errors} />
              </>
            )}
          </Form.List>
          <div style={{ color: '#999', fontSize: 12, marginTop: 8 }}>
            范围类型说明：全体员工表示所有在职员工；指定部门可选择是否包含下级部门；指定员工仅限所选员工本人。
          </div>
        </Card>
      </Form>
    </Card>
  );
}