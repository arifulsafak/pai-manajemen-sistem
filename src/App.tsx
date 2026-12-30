import { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoadingState } from './components/StateViews';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AcademicYearProvider } from './context/AcademicYearContext';
import { useSyncQueue } from './hooks/useSyncQueue';
import { AppShell } from './layouts/AppShell';
import { LoginPage } from './pages/auth/LoginPage';
import { AccessGatePage } from './pages/auth/AccessGatePage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { AcademicYearsPage } from './pages/settings/AcademicYearsPage';
import { SchoolSettingsPage } from './pages/settings/SchoolSettingsPage';
import { UsersManagementPage } from './pages/settings/UsersManagementPage';
import { SyncQueuePage } from './pages/settings/SyncQueuePage';
import { AuditLogsPage } from './pages/settings/AuditLogsPage';
import { StudentsPage } from './pages/students/StudentsPage';
import { CurriculumPage } from './pages/curriculum/CurriculumPage';
import { PlanningPage } from './pages/planning/PlanningPage';
import { AttendancePage } from './pages/attendance/AttendancePage';
import { JournalsPage } from './pages/journals/JournalsPage';
import { AssessmentsPage } from './pages/assessments/AssessmentsPage';
import { GradebookPage } from './pages/gradebook/GradebookPage';
import { AttitudePage } from './pages/attitude/AttitudePage';
import { AnalysisPage } from './pages/assessments/AnalysisPage';
import { TahfidzPage } from './pages/tahfidz/TahfidzPage';
import { MutabaahPage } from './pages/mutabaah/MutabaahPage';
import { ParentPortalPage } from './pages/mutabaah/ParentPortalPage';
import { AdministrationPage } from './pages/administration/AdministrationPage';
import { ReportsPage } from './pages/reports/ReportsPage';
import { IntegratedReportReviewPage } from './pages/reports/IntegratedReportReviewPage';
import { StageRoadmapPage } from './pages/placeholders/StageRoadmapPage';
import type { AppRoute } from './types';

function AuthenticatedWorkspace() {
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [pendingTaskCount, setPendingTaskCount] = useState(0);
  const {
    items: queueItems,
    pendingCount,
    failedCount,
    conflictCount,
    isSyncing,
    enqueue,
    syncNow,
    resolveConflict,
    remove,
    clearSynced,
  } = useSyncQueue();

  function renderContent() {
    switch (route) {
      case 'dashboard':
        return (
          <DashboardPage
            onNavigate={setRoute}
            onPendingTaskCountChange={setPendingTaskCount}
            pendingSyncCount={pendingCount}
          />
        );
      case 'academic-years':
        return <AcademicYearsPage />;
      case 'students':
        return <StudentsPage />;
      case 'curriculum':
        return <CurriculumPage />;
      case 'planning':
        return <PlanningPage />;
      case 'attendance':
        return (
          <AttendancePage
            syncItems={queueItems}
            onEnqueueSync={enqueue}
            isSyncing={isSyncing}
            onSyncNow={syncNow}
          />
        );
      case 'journals':
        return <JournalsPage />;
      case 'assessments':
        return <AssessmentsPage />;
      case 'gradebook':
        return (
          <GradebookPage
            onNavigate={setRoute}
            syncItems={queueItems}
            isSyncing={isSyncing}
            onSyncNow={syncNow}
          />
        );
      case 'attitude':
        return (
          <AttitudePage
            syncItems={queueItems}
            onEnqueueSync={enqueue}
            isSyncing={isSyncing}
            onSyncNow={syncNow}
          />
        );
      case 'analysis':
        return <AnalysisPage />;
      case 'tahfidz':
        return (
          <TahfidzPage
            syncItems={queueItems}
            onEnqueueSync={enqueue}
            isSyncing={isSyncing}
            onSyncNow={syncNow}
          />
        );
      case 'mutabaah':
        return (
          <MutabaahPage
            syncItems={queueItems}
            onEnqueueSync={enqueue}
            isSyncing={isSyncing}
            onSyncNow={syncNow}
          />
        );
      case 'administration':
        return <AdministrationPage onNavigate={setRoute} />;
      case 'reports':
        return <ReportsPage />;
      case 'integrated-reports':
        return <IntegratedReportReviewPage />;
      case 'settings-school':
        return <SchoolSettingsPage />;
      case 'settings-users':
        return <UsersManagementPage />;
      case 'sync-queue':
        return (
          <SyncQueuePage
            items={queueItems}
            isSyncing={isSyncing}
            onSyncNow={syncNow}
            onResolveConflict={resolveConflict}
            onRemove={remove}
            onClearSynced={clearSynced}
          />
        );
      case 'audit-logs':
        return <AuditLogsPage />;
      default:
        return (
          <StageRoadmapPage route={route} onBack={() => setRoute('dashboard')} />
        );
    }
  }

  return (
    <AppShell
      activeRoute={route}
      onNavigate={setRoute}
      pendingSyncCount={pendingCount}
      failedSyncCount={failedCount + conflictCount}
      pendingTaskCount={pendingTaskCount}
    >
      {renderContent()}
    </AppShell>
  );
}

function AppRouter() {
  const { user, profile, familyAccount, authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f4f7f6] flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <LoadingState message="Memuat sesi PAI Management System..." />
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  if (!user.emailVerified) {
    return <AccessGatePage reason="unverified" />;
  }

  if (familyAccount && !profile?.isActive) {
    return <ParentPortalPage />;
  }

  if (!profile || !profile.isActive) {
    return <AccessGatePage reason="inactive" />;
  }

  return (
    <AcademicYearProvider>
      <AuthenticatedWorkspace />
    </AcademicYearProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
