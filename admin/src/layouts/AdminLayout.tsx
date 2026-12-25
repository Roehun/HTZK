import React, { useMemo, useState } from 'react';
import { Avatar, Dropdown, Layout, Menu, Space, Tag, theme } from 'antd';
import type { MenuProps } from 'antd';
import {
  AuditOutlined,
  BankOutlined,
  DashboardOutlined,
  FileTextOutlined,
  LogoutOutlined,
  ProfileOutlined,
  ReadOutlined,
  ScheduleOutlined,
  SettingOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { roleLabel } from '../utils/dict';

const { Header, Sider, Content, Footer } = Layout;

interface MenuLeaf {
  key: string;
  label: string;
  roles?: string[];
}

interface MenuEntry {
  key: string;
  label: string;
  icon: React.ReactNode;
  roles?: string[];
  children?: MenuLeaf[];
}

const MENU_CONFIG: MenuEntry[] = [
  { key: '/dashboard', label: '工作台', icon: <DashboardOutlined /> },
  {
    key: 'org',
    label: '组织管理',
    icon: <BankOutlined />,
    roles: ['SYSTEM_ADMIN'],
    children: [
      { key: '/org/departments', label: '部门管理' },
      { key: '/org/employees', label: '员工管理' },
      { key: '/org/employee-import', label: '员工导入' },
    ],
  },
  {
    key: 'question',
    label: '题库管理',
    icon: <ProfileOutlined />,
    roles: ['EXAM_ADMIN'],
    children: [
      { key: '/questions/categories', label: '题目分类' },
      { key: '/questions', label: '题目管理' },
      { key: '/questions/import', label: '题目导入' },
    ],
  },
  { key: '/papers', label: '试卷管理', icon: <FileTextOutlined />, roles: ['EXAM_ADMIN'] },
  { key: '/exams', label: '考试管理', icon: <ScheduleOutlined />, roles: ['EXAM_ADMIN'] },
  { key: '/grading', label: '阅卷中心', icon: <AuditOutlined />, roles: ['GRADER', 'EXAM_ADMIN'] },
  {
    key: 'document',
    label: '公文管理',
    icon: <ReadOutlined />,
    roles: ['DOC_ADMIN'],
    children: [
      { key: '/documents/categories', label: '公文分类' },
      { key: '/documents', label: '公文管理' },
    ],
  },
  {
    key: 'system',
    label: '系统管理',
    icon: <SettingOutlined />,
    roles: ['SYSTEM_ADMIN'],
    children: [
      { key: '/system/admins', label: '管理员' },
      { key: '/system/roles', label: '角色管理' },
      { key: '/system/configs', label: '系统参数' },
      { key: '/system/audit-logs', label: '操作日志' },
      { key: '/system/login-logs', label: '登录日志' },
      { key: '/system/tasks', label: '导入导出任务' },
    ],
  },
];

export default function AdminLayout() {
  const { admin, hasAnyRole, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const { token } = theme.useToken();

  const menuItems = useMemo<MenuProps['items']>(() => {
    const items: NonNullable<MenuProps['items']> = [];
    for (const entry of MENU_CONFIG) {
      if (entry.roles && !hasAnyRole(entry.roles)) {
        continue;
      }
      if (entry.children) {
        const children = entry.children
          .filter((child) => !child.roles || hasAnyRole(child.roles))
          .map((child) => ({ key: child.key, label: child.label }));
        if (children.length === 0) {
          continue;
        }
        items.push({ key: entry.key, icon: entry.icon, label: entry.label, children });
      } else {
        items.push({ key: entry.key, icon: entry.icon, label: entry.label });
      }
    }
    return items;
  }, [hasAnyRole]);

  const selectedKey = useMemo(() => {
    const keys: string[] = [];
    for (const entry of MENU_CONFIG) {
      if (entry.children) {
        for (const child of entry.children) {
          keys.push(child.key);
        }
      } else {
        keys.push(entry.key);
      }
    }
    const pathname = location.pathname;
    const matched = keys
      .filter((key) => pathname === key || pathname.startsWith(`${key}/`))
      .sort((a, b) => b.length - a.length);
    return matched[0] ?? pathname;
  }, [location.pathname]);

  const defaultOpenKeys = useMemo(
    () => MENU_CONFIG.filter((entry) => entry.children).map((entry) => entry.key),
    [],
  );

  const userMenu: MenuProps = {
    items: [{ key: 'logout', icon: <LogoutOutlined />, label: '退出登录' }],
    onClick: ({ key }) => {
      if (key === 'logout') {
        logout();
        navigate('/login', { replace: true });
      }
    },
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider collapsible collapsed={collapsed} onCollapse={setCollapsed} width={220} theme="dark">
        <div
          style={{
            height: 56,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontSize: collapsed ? 14 : 16,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
          }}
        >
          {collapsed ? 'HTZK' : 'HTZK管理后台'}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedKey]}
          defaultOpenKeys={defaultOpenKeys}
          items={menuItems}
          onClick={({ key }) => {
            if (key.startsWith('/')) {
              navigate(key);
            }
          }}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            background: token.colorBgContainer,
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #f0f0f0',
            height: 56,
            lineHeight: '56px',
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 500, color: token.colorText }}>HTZK管理后台</div>
          <Dropdown menu={userMenu} placement="bottomRight">
            <Space style={{ cursor: 'pointer' }}>
              <Avatar size="small" icon={<UserOutlined />} style={{ backgroundColor: token.colorPrimary }} />
              <span style={{ fontWeight: 500 }}>{admin?.name ?? admin?.account ?? '-'}</span>
              {(admin?.roles ?? []).map((role) => (
                <Tag key={role} color="blue" style={{ marginInlineEnd: 0 }}>
                  {roleLabel(role)}
                </Tag>
              ))}
            </Space>
          </Dropdown>
        </Header>
        <Content style={{ padding: 16, overflow: 'auto' }}>
          <Outlet />
        </Content>
        <Footer style={{ textAlign: 'center', padding: '12px 16px', color: '#8c8c8c', background: 'transparent' }}>
          <a
            href="https://beian.miit.gov.cn"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'inherit' }}
          >
            蜀ICP备2025174660号-2
          </a>
        </Footer>
      </Layout>
    </Layout>
  );
}