import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import ProtectedRoute from './routes/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';

// Auth pages
import LoginPage           from './pages/auth/LoginPage';
import RegisterPage        from './pages/auth/RegisterPage';
import PendingApprovalPage from './pages/auth/PendingApprovalPage';

// App pages
import DashboardPage    from './pages/dashboard/DashboardPage';
import ProfilePage      from './pages/profile/ProfilePage';
import UsersPage        from './pages/users/UsersPage';
import LCPage           from './pages/lc/LCPage';
import BGPage           from './pages/bg/BGPage';
import ExportBillsPage  from './pages/export/ExportBillsPage';
import CompliancePage   from './pages/compliance/CompliancePage';
import CorporatePage    from './pages/corporate/CorporatePage';
import AnalyticsPage    from './pages/analytics/AnalyticsPage';
import NotificationsPage from './pages/notifications/NotificationsPage';
import AuditLogsPage    from './pages/audit/AuditLogsPage';
import ReportsPage      from './pages/reports/ReportsPage';
import NotFoundPage     from './pages/NotFoundPage';

export default function App() {
  const { isAuthenticated } = useAuth();

  return (
    <Routes>
      {/* Public routes */}
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />}
      />
      <Route
        path="/register"
        element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <RegisterPage />}
      />
      <Route path="/pending-approval" element={<PendingApprovalPage />} />

      {/* Protected routes (require auth) */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard"     element={<DashboardPage />} />
          <Route path="/profile"       element={<ProfilePage />} />
          <Route path="/lc"            element={<LCPage />} />
          <Route path="/guarantees"    element={<BGPage />} />
          <Route path="/export-bills"  element={<ExportBillsPage />} />
          <Route path="/compliance"    element={<CompliancePage />} />
          <Route path="/corporate"     element={<CorporatePage />} />
          <Route path="/analytics"     element={<AnalyticsPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/reports"       element={<ReportsPage />} />

          {/* Admin-only routes */}
          <Route element={<ProtectedRoute requiredRole="ADMIN" />}>
            <Route path="/users"      element={<UsersPage />} />
            <Route path="/audit-logs" element={<AuditLogsPage />} />
          </Route>
        </Route>
      </Route>

      {/* Redirects */}
      <Route path="/" element={<Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
