import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/useApp';
import { ReportsPanel } from '../components/manager/ReportsPanel';
import { MenuManagementPanel } from '../components/manager/MenuManagementPanel';
import { UsersManagementPanel } from '../components/manager/UsersManagementPanel';
import { PrinterSettingsPanel } from '../components/manager/PrinterSettingsPanel';
import { InventoryScreen } from './InventoryScreen';

export const ManagerDashboard = ({ defaultTab = 'overview' }) => {
  const {
    t,
    language,
    reports,
    reportPeriod,
    reportFilter,
    changeReportPeriod,
    dishes,
    categories,
    users,
    currentUser,
    settings,
    addCategory,
    updateCategory,
    uploadDishImage,
    addOrUpdateDish,
    deleteDish,
    addOrUpdateUser,
    deleteUser,
    saveSettings,
    testKitchenPrinter,
    syncFirebaseNow,
    addToast
  } = useApp();

  const [activeTab, setActiveTab] = useState(defaultTab);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  const getLocalizedName = useCallback(
    (item) => (language === 'ar' ? item.name_ar : language === 'fr' ? item.name_fr : item.name_en),
    [language]
  );

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 sm:p-5 rounded-2xl border border-gray-100 shadow-xs">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-[#2A1B3D]">{t('other')}</h2>
          <p className="text-[11px] sm:text-xs text-gray-400 font-medium">{t('manager_subtitle')}</p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#F8F9FA] p-1 rounded-2xl border border-gray-200/60 overflow-x-auto">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex-shrink-0 ${
              activeTab === 'overview' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            {t('analytics')}
          </button>
          <button
            onClick={() => setActiveTab('inventory')}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex-shrink-0 ${
              activeTab === 'inventory' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            {t('inventory')}
          </button>
          <button
            onClick={() => setActiveTab('menu')}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex-shrink-0 ${
              activeTab === 'menu' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            {t('menu')}
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex-shrink-0 ${
              activeTab === 'users' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            {t('users')}
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex-shrink-0 ${
              activeTab === 'settings' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            {t('printer_settings')}
          </button>
        </div>
      </div>

      {activeTab === 'overview' && (
        <ReportsPanel
          t={t}
          language={language}
          getLocalizedName={getLocalizedName}
          reports={reports}
          reportPeriod={reportPeriod}
          reportFilter={reportFilter}
          changeReportPeriod={changeReportPeriod}
        />
      )}

      {activeTab === 'inventory' && <InventoryScreen />}

      {activeTab === 'menu' && (
        <MenuManagementPanel
          t={t}
          getLocalizedName={getLocalizedName}
          dishes={dishes}
          categories={categories}
          addCategory={addCategory}
          uploadDishImage={uploadDishImage}
          addOrUpdateDish={addOrUpdateDish}
          deleteDish={deleteDish}
          addToast={addToast}
        />
      )}

      {activeTab === 'users' && (
        <UsersManagementPanel
          t={t}
          users={users}
          currentUser={currentUser}
          addOrUpdateUser={addOrUpdateUser}
          deleteUser={deleteUser}
        />
      )}

      {activeTab === 'settings' && (
        <PrinterSettingsPanel
          t={t}
          language={language}
          categories={categories}
          dishes={dishes}
          settings={settings}
          saveSettings={saveSettings}
          testKitchenPrinter={testKitchenPrinter}
          syncFirebaseNow={syncFirebaseNow}
          updateCategory={updateCategory}
        />
      )}
    </div>
  );
};
