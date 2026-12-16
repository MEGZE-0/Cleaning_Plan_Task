import { Suspense, lazy, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './hooks/AuthContext';
import { Loading } from './components/ui';
import { isAdministrator } from './utils/authorization';
import { AdminLayout } from './layouts/AdminLayout';
const LoginPage = lazy(async () => ({ default: (await import('./pages/LoginPage')).LoginPage }));
const OverviewPage = lazy(async () => ({ default: (await import('./pages/OverviewPage')).OverviewPage }));
const RoomsPage = lazy(async () => ({ default: (await import('./pages/RoomsPage')).RoomsPage }));
const StaffPage = lazy(async () => ({ default: (await import('./pages/StaffPage')).StaffPage }));
const ProofPage = lazy(async () => ({ default: (await import('./pages/ProofPage')).ProofPage }));
const OverduePage = lazy(async () => ({ default: (await import('./pages/OverduePage')).OverduePage }));
const AuditPage = lazy(async () => ({ default: (await import('./pages/AuditPage')).AuditPage }));
const SettingsPage = lazy(async () => ({ default: (await import('./pages/SettingsPage')).SettingsPage }));
function RequireAdmin({ children }: { children: ReactNode }) { const { profile, loading } = useAuth(); const location = useLocation(); if (loading) return <Loading label="Verifying administrator session…" />; if (!isAdministrator(profile)) return <Navigate to="/login" state={{ from: location }} replace />; return children; }
export function App() {
  const { configured } = useAuth();
  return <Suspense fallback={<Loading label="Loading Cleaning Plan Manager…" />}><Routes>
    <Route path="/login" element={<LoginPage configured={configured} />} />
    <Route path="/" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
      <Route index element={<OverviewPage />} />
      <Route path="rooms" element={<RoomsPage />} />
      <Route path="staff" element={<StaffPage />} />
      <Route path="proof" element={<ProofPage />} />
      <Route path="overdue" element={<OverduePage />} />
      <Route path="audit" element={<AuditPage />} />
      <Route path="settings" element={<SettingsPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Suspense>;
}
