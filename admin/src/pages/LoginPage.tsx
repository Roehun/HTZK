import { useState } from 'react';
import { Button, Card, Form, Input, Typography, message } from 'antd';
import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { Navigate, useNavigate } from 'react-router-dom';
import { getToken } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface LoginForm {
  account: string;
  password: string;
}

export default function LoginPage() {
  const { admin, login } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  if (getToken() && admin) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleFinish = async (values: LoginForm) => {
    setSubmitting(true);
    try {
      const profile = await login(values.account.trim(), values.password);
      message.success(`欢迎回来，${profile.name}`);
      navigate('/dashboard', { replace: true });
    } catch {
      // 错误提示由请求封装统一处理
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #1677ff 0%, #69b1ff 100%)',
        padding: 16,
        flexDirection: 'column',
      }}
    >
      <Card style={{ width: 400, boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12)' }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <Typography.Title level={3} style={{ marginBottom: 4 }}>
            HTZK管理后台
          </Typography.Title>
          <Typography.Text type="secondary">请使用管理员账号登录</Typography.Text>
        </div>
        <Form<LoginForm> layout="vertical" size="large" onFinish={handleFinish} autoComplete="off">
          <Form.Item name="account" label="账号" rules={[{ required: true, message: '请输入账号' }]}>
            <Input prefix={<UserOutlined />} placeholder="请输入账号" allowClear />
          </Form.Item>
          <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" block loading={submitting}>
              登录
            </Button>
          </Form.Item>
        </Form>
      </Card>
      <div style={{ marginTop: 16, fontSize: 13, textAlign: 'center' }}>
        <a
          href="https://beian.miit.gov.cn"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: 'rgba(255, 255, 255, 0.85)' }}
        >
          蜀ICP备2025174660号-2
        </a>
      </div>
    </div>
  );
}