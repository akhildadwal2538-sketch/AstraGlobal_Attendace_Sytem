import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import Layout from './components/layout/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import RawLogsPage from './pages/RawLogsPage';
import TeamPage from './pages/TeamPage';
import EditRequestsPage from './pages/EditRequestsPage';
import UploadPage from './pages/UploadPage';
import AuditPage from './pages/AuditPage';
import AdminPage from './pages/AdminPage';

function ProtectedRoute({ children, roles }: { children: React.ReactNode; roles?: string[] }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin h-8 w-8 border-4 border-brand-500 border-t-transparent rounded-full" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
                <Route index element={<DashboardPage />} />
                <Route path="logs" element={<RawLogsPage />} />
                <Route path="team" element={
                  <ProtectedRoute roles={['DIRECTOR', 'MANAGER', 'SUPERVISOR']}>
                    <TeamPage />
                  </ProtectedRoute>
                } />
                <Route path="edit-requests" element={<EditRequestsPage />} />
                <Route path="upload" element={
                  <ProtectedRoute roles={['DIRECTOR', 'MANAGER', 'SUPERVISOR']}>
                    <UploadPage />
                  </ProtectedRoute>
                } />
                <Route path="audit" element={
                  <ProtectedRoute roles={['DIRECTOR', 'MANAGER', 'SUPERVISOR']}>
                    <AuditPage />
                  </ProtectedRoute>
                } />
                <Route path="admin" element={
                  <ProtectedRoute roles={['DIRECTOR']}>
                    <AdminPage />
                  </ProtectedRoute>
                } />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
