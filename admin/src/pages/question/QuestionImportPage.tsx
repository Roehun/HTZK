import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Space,
  Steps,
  Table,
  Typography,
  Upload,
  message,
} from 'antd';
import { DownloadOutlined, InboxOutlined, ReloadOutlined } from '@ant-design/icons';
import type { UploadFile } from 'antd/es/upload/interface';
import { useNavigate } from 'react-router-dom';
import { downloadFile } from '../../api/client';
import {
  ImportErrorRow,
  QuestionImportConfirm,
  QuestionImportPreview,
  questionApi,
} from '../../api/question';
import { useAuth } from '../../context/AuthContext';
import { IMPORT_STATUS_LABELS } from '../../utils/dict';

export default function QuestionImportPage() {
  const navigate = useNavigate();
  const { isSuperAdmin } = useAuth();
  const [current, setCurrent] = useState(0);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<QuestionImportPreview | null>(null);
  const [result, setResult] = useState<QuestionImportConfirm | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const handlePreview = async () => {
    if (!selectedFile) {
      message.warning('请先选择要导入的 Excel 文件');
      return;
    }
    setPreviewing(true);
    try {
      const data = await questionApi.importPreview(selectedFile);
      setPreview(data);
      setCurrent(1);
    } catch {
      // 错误已统一提示
    } finally {
      setPreviewing(false);
    }
  };

  const handleConfirm = async () => {
    if (!preview) {
      return;
    }
    setConfirming(true);
    try {
      const data = await questionApi.importConfirm(preview.taskId);
      setResult(data);
      setCurrent(2);
      message.success('导入请求已处理');
    } catch {
      // 错误已统一提示
    } finally {
      setConfirming(false);
    }
  };

  const handleReset = () => {
    setCurrent(0);
    setFileList([]);
    setSelectedFile(null);
    setPreview(null);
    setResult(null);
  };

  const errorColumns = [
    { title: '行号', dataIndex: 'row', key: 'row', width: 90 },
    {
      title: '错误原因',
      key: 'reason',
      render: (_: unknown, record: ImportErrorRow) => record.reason ?? record.error ?? record.field ?? '-',
    },
  ];

  const isAsync = Boolean(result && (result.async || result.status === 4));

  return (
    <div>
      <div className="page-toolbar">
        <Typography.Title level={4} style={{ margin: 0 }}>
          题目批量导入
        </Typography.Title>
        <div className="actions">
          <Button onClick={() => navigate('/questions')}>返回题目列表</Button>
          {isSuperAdmin && <Button onClick={() => navigate('/system/tasks')}>查看导入记录</Button>}
        </div>
      </div>
      <Card>
        <Steps
          current={current}
          style={{ marginBottom: 24 }}
          items={[{ title: '下载模板并上传' }, { title: '预览校验' }, { title: '确认导入' }]}
        />

        {current === 0 && (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Alert
              type="info"
              showIcon
              message="导入说明"
              description="请先下载题目导入模板，按模板填写后上传 .xlsx 或 .xls 文件（建议不超过 5MB）。系统会先逐行校验，确认后才会正式导入；导入结果可在导入任务中查看。"
            />
            <div>
              <Button
                icon={<DownloadOutlined />}
                onClick={() => void downloadFile('/admin/questions/import/template', undefined, 'question-import-template.xlsx')}
              >
                下载题目导入模板
              </Button>
            </div>
            <Upload.Dragger
              accept=".xlsx,.xls"
              maxCount={1}
              fileList={fileList}
              beforeUpload={(file) => {
                setSelectedFile(file);
                setFileList([file]);
                return false;
              }}
              onRemove={() => {
                setSelectedFile(null);
                setFileList([]);
              }}
            >
              <p className="ant-upload-drag-icon">
                <InboxOutlined />
              </p>
              <p className="ant-upload-text">点击或拖拽 Excel 文件到此区域</p>
              <p className="ant-upload-hint">支持 .xlsx / .xls 格式，单次仅上传一个文件</p>
            </Upload.Dragger>
            <Button type="primary" onClick={() => void handlePreview()} loading={previewing} disabled={!selectedFile}>
              上传并预校验
            </Button>
          </Space>
        )}

        {current === 1 && preview && (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Alert
              type={preview.failedRows > 0 ? 'warning' : 'success'}
              showIcon
              message={`预校验完成：共 ${preview.totalRows} 行，可导入 ${preview.validRows} 行，异常 ${preview.failedRows} 行`}
              description={preview.failedRows > 0 ? '存在异常数据，确认导入时将跳过异常行，仅导入校验通过的数据。' : undefined}
            />
            {preview.errors && preview.errors.length > 0 && (
              <Table<ImportErrorRow>
                rowKey={(record) => `${record.row}-${record.reason ?? record.error ?? ''}`}
                size="small"
                columns={errorColumns}
                dataSource={preview.errors}
                pagination={{ pageSize: 10, showTotal: (count) => `共 ${count} 条异常` }}
                locale={{ emptyText: '无异常数据' }}
              />
            )}
            <Space>
              <Button icon={<ReloadOutlined />} onClick={handleReset}>
                重新选择文件
              </Button>
              <Button type="primary" onClick={() => void handleConfirm()} loading={confirming} disabled={preview.validRows === 0}>
                确认导入（{preview.validRows} 行）
              </Button>
            </Space>
          </Space>
        )}

        {current === 2 && result && (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            {isAsync ? (
              <Alert
                type="info"
                showIcon
                message="导入任务已进入后台队列"
                description="题目数量较多，系统正在后台导入，请稍后前往导入任务列表查看最终结果。"
              />
            ) : (
              <Alert
                type={(result.failed ?? 0) > 0 ? 'warning' : 'success'}
                showIcon
                message="导入完成"
                description={`成功导入 ${result.imported ?? 0} 条，失败 ${result.failed ?? 0} 条${
                  result.status !== undefined ? `，任务状态：${IMPORT_STATUS_LABELS[result.status] ?? result.status}` : ''
                }`}
              />
            )}
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="任务 ID">{preview?.taskId ?? result.taskId ?? '-'}</Descriptions.Item>
              <Descriptions.Item label="文件名">{selectedFile?.name ?? '-'}</Descriptions.Item>
              <Descriptions.Item label="成功导入">{result.imported ?? 0}</Descriptions.Item>
              <Descriptions.Item label="失败数量">{result.failed ?? 0}</Descriptions.Item>
            </Descriptions>
            {result.errors && result.errors.length > 0 && (
              <Table<ImportErrorRow>
                rowKey={(record) => `${record.row}-${record.reason ?? record.error ?? ''}`}
                size="small"
                columns={errorColumns}
                dataSource={result.errors}
                pagination={{ pageSize: 10, showTotal: (count) => `共 ${count} 条异常` }}
              />
            )}
            <Space>
              <Button type="primary" onClick={handleReset}>
                继续导入
              </Button>
              <Button onClick={() => navigate('/questions')}>前往题目列表</Button>
              {isSuperAdmin && <Button onClick={() => navigate('/system/tasks')}>查看导入记录</Button>}
            </Space>
          </Space>
        )}
      </Card>
    </div>
  );
}