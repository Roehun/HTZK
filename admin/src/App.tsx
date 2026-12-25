import { ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom';
import { Button, Result, Spin } from 'antd';
import { getToken } from './api/client';
import { AuthProvider, useAuth } from './context/AuthContext';
import AdminLayout from './layouts/AdminLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import DepartmentsPage from './pages/org/DepartmentsPage';
import EmployeesPage from './pages/org/EmployeesPage';
import EmployeeImportPage from './pages/org/EmployeeImportPage';
import QuestionCategoriesPage from './pages/question/QuestionCategoriesPage';
import QuestionsPage from './pages/question/QuestionsPage';
import QuestionImportPage from './pages/question/QuestionImportPage';
import PapersPage from './pages/paper/PapersPage';
import PaperFormPage from './pages/paper/PaperFormPage';
import ExamsPage from './pages/exam/ExamsPage';
import ExamFormPage from './pages/exam/ExamFormPage';
import ExamDetailPage from './pages/exam/ExamDetailPage';
import GradingTasksPage from './pages/grading/GradingTasksPage';
import GradingDetailPage from './pages/grading/GradingDetailPage';
import DocumentCategoriesPage from './pages/document/DocumentCategoriesPage';
import DocumentsPage from './pages/document/DocumentsPage';
import DocumentFormPage from './pages/document/DocumentFormPage';
import AdminsPage from './pages/system/AdminsPage';
import RolesPage from './pages/system/RolesPage';
import ConfigsPage from './pages/system/ConfigsPage';
import AuditLogsPage from './pages/system/AuditLogsPage';
import LoginLogsPage from './pages/system/LoginLogsPage';
import TasksPage from './pages/system/TasksPage';

function RequireAuth() {
  const { admin, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size="large" />
      </div>
    );
  }
  if (!getToken() || !admin) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}

function Forbidden() {
  const navigate = useNavigate();
  return (
    <Result
      status="403"
      title="无权访问"
      subTitle="您当前的角色没有访问该页面的权限"
      extra={
        <Button type="primary" onClick={() => navigate('/dashboard')}>
          返回工作台
        </Button>
      }
    />
  );
}

function RoleRoute({ roles, children }: { roles: string[]; children: ReactNode }) {
  const { hasAnyRole } = useAuth();
  if (!hasAnyRole(roles)) {
    return <Forbidden />;
  }
  return <>{children}</>;
}

function NotFound() {
  const navigate = useNavigate();
  return (
    <Result
      status="404"
      title="页面不存在"
      subTitle="您访问的页面不存在或已被移除"
      extra={
        <Button type="primary" onClick={() => navigate('/dashboard')}>
          返回工作台
        </Button>
      }
    />
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RequireAuth />}>
            <Route element={<AdminLayout />}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<DashboardPage />} />

              <Route
                path="org/departments"
                element={
                  <RoleRoute roles={['SYSTEM_ADMIN']}>
                    <DepartmentsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="org/employees"
                element={
                  <RoleRoute roles={['SYSTEM_ADMIN']}>
                    <EmployeesPage />
                  </RoleRoute>
                }
              />
              <Route
                path="org/employee-import"
                element={
                  <RoleRoute roles={['SYSTEM_ADMIN']}>
                    <EmployeeImportPage />
                  </RoleRoute>
                }
              />

              <Route
                path="questions/categories"
                element={
                  <RoleRoute roles={['EXAM_ADMIN']}>
                    <QuestionCategoriesPage />
                  </RoleRoute>
                }
              />
              <Route
                path="questions"
                element={
                  <RoleRoute roles={['EXAM_ADMIN']}>
                    <QuestionsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="questions/import"
                element={
                  <RoleRoute roles={['EXAM_ADMIN']}>
                    <QuestionImportPage />
                  </RoleRoute>
                }
              />

              <Route
                path="papers"
                element={
                  <RoleRoute roles={['EXAM_ADMIN']}>
                    <PapersPage />
                  </RoleRoute>
                }
              />
              <Route
                path="papers/new"
                element={
                  <RoleRoute roles={['EXAM_ADMIN']}>
                    <PaperFormPage />
                  </RoleRoute>
                }
              />
              <Route
                path="papers/:id/edit"
                element={
                  <RoleRoute roles={['EXAM_ADMIN']}>
                    <PaperFormPage />
                  </RoleRoute>
                }
              />

              <Route
                path="exams"
                element={
                  <RoleRoute roles={['EXAM_ADMIN']}>
                    <ExamsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="exams/new"
                element={
                  <RoleRoute roles={['EXAM_ADMIN']}>
                    <ExamFormPage />
                  </RoleRoute>
                }
              />
              <Route
                path="exams/:id/edit"
                element={
                  <RoleRoute roles={['EXAM_ADMIN']}>
                    <ExamFormPage />
                  </RoleRoute>
                }
              />
              <Route
                path="exams/:id"
                element={
                  <RoleRoute roles={['EXAM_ADMIN']}>
                    <ExamDetailPage />
                  </RoleRoute>
                }
              />

              <Route
                path="grading"
                element={
                  <RoleRoute roles={['GRADER', 'EXAM_ADMIN']}>
                    <GradingTasksPage />
                  </RoleRoute>
                }
              />
              <Route
                path="grading/:id"
                element={
                  <RoleRoute roles={['GRADER', 'EXAM_ADMIN']}>
                    <GradingDetailPage />
                  </RoleRoute>
                }
              />

              <Route
                path="documents/categories"
                element={
                  <RoleRoute roles={['DOC_ADMIN']}>
                    <DocumentCategoriesPage />
                  </RoleRoute>
                }
              />
              <Route
                path="documents"
                element={
                  <RoleRoute roles={['DOC_ADMIN']}>
                    <DocumentsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="documents/new"
                element={
                  <RoleRoute roles={['DOC_ADMIN']}>
                    <DocumentFormPage />
                  </RoleRoute>
                }
              />
              <Route
                path="documents/:id/edit"
                element={
                  <RoleRoute roles={['DOC_ADMIN']}>
                    <DocumentFormPage />
                  </RoleRoute>
                }
              />

              <Route
                path="system/admins"
                element={
                  <RoleRoute roles={['SYSTEM_ADMIN']}>
                    <AdminsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="system/roles"
                element={
                  <RoleRoute roles={['SYSTEM_ADMIN']}>
                    <RolesPage />
                  </RoleRoute>
                }
              />
              <Route
                path="system/configs"
                element={
                  <RoleRoute roles={['SYSTEM_ADMIN']}>
                    <ConfigsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="system/audit-logs"
                element={
                  <RoleRoute roles={['SYSTEM_ADMIN']}>
                    <AuditLogsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="system/login-logs"
                element={
                  <RoleRoute roles={['SYSTEM_ADMIN']}>
                    <LoginLogsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="system/tasks"
                element={
                  <RoleRoute roles={['SYSTEM_ADMIN']}>
                    <TasksPage />
                  </RoleRoute>
                }
              />

              <Route path="*" element={<NotFound />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}