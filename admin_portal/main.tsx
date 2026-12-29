import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../frontend/src/lib/auth';
import { ThemeProvider } from '../frontend/src/lib/theme';
import { AdminDashboard } from '../frontend/src/pages/admin/AdminDashboard';
import { AdminLoginPage } from '../frontend/src/pages/admin/AdminLoginPage';
import '../frontend/src/index.css';

function AdminPortalApp() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<AdminDashboard />} />
            <Route path="/login" element={<AdminLoginPage />} />
            {/* Back-compat aliases if opened with /admin prefix */}
            <Route path="/admin" element={<Navigate to="/" replace />} />
            <Route path="/admin/login" element={<Navigate to="/login" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AdminPortalApp />
  </StrictMode>
);
