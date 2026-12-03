import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { ProjectsPage } from './pages/ProjectsPage.jsx';
import { ConnectProjectPage } from './pages/ConnectProjectPage.jsx';
import { TaskBoardPage } from './pages/TaskBoardPage.jsx';
import { RunsPage } from './pages/RunsPage.jsx';
import { RunDetailPage } from './pages/RunDetailPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { AnalyticsPage } from './pages/AnalyticsPage.jsx';
import { AdminPage } from './pages/AdminPage.jsx';

function ProtectedRoute({ children, adminOnly = false }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D1117] flex items-center justify-center text-sm text-slate-400">
        Loading AutoDev...
      </div>
    );
  }
  if (!user) return <Navigate to="/" replace />;
  if (adminOnly && user.role !== 'ADMIN') return <Navigate to="/app" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route
            path="/app"
            element={
              <ProtectedRoute>
                <ProjectsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/app/projects/new"
            element={
              <ProtectedRoute>
                <ConnectProjectPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/app/projects/:id/tasks"
            element={
              <ProtectedRoute>
                <TaskBoardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/app/projects/:id/runs"
            element={
              <ProtectedRoute>
                <RunsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/app/runs/:runId"
            element={
              <ProtectedRoute>
                <RunDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/app/projects/:id/settings"
            element={
              <ProtectedRoute>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/app/projects/:id/analytics"
            element={
              <ProtectedRoute>
                <AnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute adminOnly>
                <AdminPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
