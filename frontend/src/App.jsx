import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AppProvider } from './context/AppContext';
import { useApp } from './context/useApp';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { Toast } from './components/Toast';
import { Loader2 } from 'lucide-react';

const LoginScreen = lazy(() =>
  import('./screens/LoginScreen').then((m) => ({ default: m.LoginScreen }))
);
const POSScreen = lazy(() =>
  import('./screens/POSScreen').then((m) => ({ default: m.POSScreen }))
);
const TablesScreen = lazy(() =>
  import('./screens/TablesScreen').then((m) => ({ default: m.TablesScreen }))
);
const ChefKDSScreen = lazy(() =>
  import('./screens/ChefKDSScreen').then((m) => ({ default: m.ChefKDSScreen }))
);
const ManagerDashboard = lazy(() =>
  import('./screens/ManagerDashboard').then((m) => ({ default: m.ManagerDashboard }))
);
const CloudDashboardScreen = lazy(() =>
  import('./screens/CloudDashboardScreen').then((m) => ({ default: m.CloudDashboardScreen }))
);

const LoadingSpinner = () => {
  const { t } = useApp();
  return (
    <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <img
          src="/favicon.jpg"
          alt="Logo"
          className="w-14 h-14 rounded-2xl shadow-lg shadow-[#2A1B3D]/20 animate-pulse"
        />
        <div className="flex items-center gap-2">
          <Loader2 className="w-5 h-5 text-[#2A1B3D] animate-spin" />
          <span className="text-sm font-bold text-gray-600">{t('loading')}</span>
        </div>
      </div>
    </div>
  );
};

const ScreenFallback = () => (
  <div className="flex items-center justify-center py-24">
    <Loader2 className="w-6 h-6 text-[#2A1B3D] animate-spin" />
  </div>
);

const MainLayout = () => {
  const { currentRole, loading, toasts, removeToast } = useApp();
  const [activeTab, setActiveTab] = useState(() => (currentRole === 'Chef' ? 'kds' : 'pos'));
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    setActiveTab((prev) => {
      if (currentRole === 'Chef') return 'kds';
      if (currentRole === 'Cashier' && prev !== 'pos' && prev !== 'tables') return 'pos';
      return prev;
    });
  }, [currentRole]);

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-row">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
      />

      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0 h-screen overflow-hidden">
        <Header
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        />

        <main className="flex-1 overflow-y-auto">
          <Suspense fallback={<ScreenFallback />}>
            {activeTab === 'pos' && <POSScreen />}
            {activeTab === 'tables' && <TablesScreen />}
            {activeTab === 'kds' && <ChefKDSScreen />}
            {activeTab === 'other' && <ManagerDashboard defaultTab="overview" />}
          </Suspense>
        </main>
      </div>

      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  );
};

const AppRoot = () => {
  const { isAuthenticated, authLoading, cloudMode, toasts, removeToast } = useApp();

  if (cloudMode) {
    return (
      <>
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center bg-[#F8F9FA]">
              <div className="w-10 h-10 border-3 border-[#2A1B3D]/20 border-t-[#2A1B3D] rounded-full animate-spin" />
            </div>
          }
        >
          <CloudDashboardScreen />
        </Suspense>
        <Toast toasts={toasts} removeToast={removeToast} />
      </>
    );
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#0f0d1a' }}>
        <div className="w-10 h-10 border-3 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#0f0d1a' }}>
              <div className="w-10 h-10 border-3 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
            </div>
          }
        >
          <LoginScreen />
        </Suspense>
        <Toast toasts={toasts} removeToast={removeToast} />
      </>
    );
  }

  return <MainLayout />;
};

export default function App() {
  return (
    <AppProvider>
      <AppRoot />
    </AppProvider>
  );
}
