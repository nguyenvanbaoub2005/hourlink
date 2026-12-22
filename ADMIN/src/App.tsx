import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';

import { useAuthStore } from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';
import AdminLayout from '@/components/layout/AdminLayout';
import AdminErrorBoundary from '@/components/common/AdminErrorBoundary';

const LoginPage = lazy(() => import('@/pages/login/LoginPage'));
const DashboardPage = lazy(() => import('@/pages/dashboard/DashboardPage'));
const UsersPage = lazy(() => import('@/pages/users/UsersPage'));
const UserDetailPage = lazy(() => import('@/pages/users/UserDetailPage'));
const SkillsPage = lazy(() => import('@/pages/skills/SkillsPage'));
const ReportsPage = lazy(() => import('@/pages/reports/ReportsPage'));
const WalletPage = lazy(() => import('@/pages/wallet/WalletPage'));
const AppointmentsPage = lazy(() => import('@/pages/appointments/AppointmentsPage'));
const AssignmentsPage = lazy(() => import('@/pages/assignments/AssignmentsPage'));
const CommunityPage = lazy(() => import('@/pages/community/CommunityPage'));
const AuditLogsPage = lazy(() => import('@/pages/audit/AuditLogsPage'));
const BroadcastsPage = lazy(() => import('@/pages/broadcasts/BroadcastsPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function AppRoutes() {
  const loadStoredAuth = useAuthStore((s) => s.loadStoredAuth);
  const initTheme = useThemeStore((s) => s.initTheme);

  // Khôi phục phiên đăng nhập & giao diện sáng/tối từ localStorage khi app khởi động
  useEffect(() => {
    initTheme();
    loadStoredAuth();
  }, [initTheme, loadStoredAuth]);

  return <Suspense fallback={
    <div className="flex min-h-screen items-center justify-center bg-surface-2 text-sm font-medium text-text-muted">
      <span className="mr-3 inline-block h-6 w-6 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
      Đang tải trang quản trị...
    </div>
  }>
    <Routes>
      {/* Public route */}
      <Route path="/login" element={<LoginPage />} />

      {/* Protected routes — AdminLayout kiểm tra auth */}
      <Route element={<AdminLayout />}>
        <Route path="/"             element={<DashboardPage />} />
        <Route path="/users"        element={<UsersPage />} />
        <Route path="/users/:id"    element={<UserDetailPage />} />
        <Route path="/skills"       element={<SkillsPage />} />
        <Route path="/reports"      element={<ReportsPage />} />
        <Route path="/wallet"       element={<WalletPage />} />
        <Route path="/appointments" element={<AppointmentsPage />} />
        <Route path="/assignments"  element={<AssignmentsPage />} />
        <Route path="/community"    element={<CommunityPage />} />
        <Route path="/audit-logs"   element={<AuditLogsPage />} />
        <Route path="/broadcasts"   element={<BroadcastsPage />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </Suspense>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AdminErrorBoundary>
          <AppRoutes />
        </AdminErrorBoundary>
        <Toaster 
          position="top-right" 
          toastOptions={{
            duration: 4000,
            style: {
              background: 'var(--surface)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
            },
          }} 
          containerStyle={{ top: 80, right: 20 }}
        />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
