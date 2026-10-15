import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { Toast } from './components/Toast';
import { LoginScreen } from './screens/LoginScreen';
import { POSScreen } from './screens/POSScreen';
import { ChefKDSScreen } from './screens/ChefKDSScreen';
import { ManagerDashboard } from './screens/ManagerDashboard';
import { InventoryScreen } from './screens/InventoryScreen';
import { TablesScreen } from './screens/TablesScreen';
import { Loader2 } from 'lucide-react';

const LoadingSpinner = () => {
  const { t } = useApp();
  return (
    <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <img src="/favicon.jpg" alt="Logo" className="w-14 h-14 rounded-2xl shadow-lg shadow-[#2A1B3D]/20 animate-pulse" />
        <div className="flex items-center gap-2">
          <Loader2 className="w-5 h-5 text-[#2A1B3D] animate-spin" />
          <span className="text-sm font-bold text-gray-600">{t('loading')}</span>
        </div>
      </div>
    </div>
  );
};

const MainLayout = () => {
  const { currentRole, loading, toasts, removeToast } = useApp();
  
  // Default tab based on role
  const getDefaultTab = () => {
    if (currentRole === 'Chef') return 'kds';
    if (currentRole === 'Cashier') return 'pos';
    return 'pos'; // Manager default
  };

  const [activeTab, setActiveTab] = useState(getDefaultTab());

  // When role changes, auto-redirect to appropriate default screen
  React.useEffect(() => {
    if (currentRole === 'Chef') {
      setActiveTab('kds');
    } else if (currentRole === 'Cashier' && !['pos'].includes(activeTab)) {
      setActiveTab('pos');
    }
  }, [currentRole]);

  // Show loading spinner on first load
  if (loading) {
    return <LoadingSpinner />;
  }

  // Determine which ManagerDashboard tab to show based on sidebar selection
  const getManagerDefaultTab = () => {
    if (activeTab === 'analytics') return 'overview';
    if (activeTab === 'menu') return 'menu';
    if (activeTab === 'settings') return 'settings';
    return 'overview';
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-row">
      {/* Left Sidebar */}
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Main Screen Container */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0 h-screen overflow-hidden">
        <Header />

        <main className="flex-1 overflow-y-auto">
          {activeTab === 'pos' && <POSScreen />}
          {activeTab === 'tables' && <TablesScreen />}
          {activeTab === 'kds' && <ChefKDSScreen />}
          {activeTab === 'inventory' && <InventoryScreen />}
          {(activeTab === 'menu' || activeTab === 'analytics' || activeTab === 'settings') && (
            <ManagerDashboard defaultTab={getManagerDefaultTab()} />
          )}
        </main>
      </div>

      {/* Toast Notifications */}
      <Toast toasts={toasts} removeToast={removeToast} />
    </div>
  );
};

const AppRoot = () => {
  const { isAuthenticated, authLoading, toasts, removeToast } = useApp();

  // Show a brief loading while checking stored session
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
        <LoginScreen />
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
