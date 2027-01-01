import React, { useState, useEffect } from 'react';
import {
  Printer,
  RefreshCw,
  Wine,
  Utensils,
  Network,
  Save,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  Cloud
} from 'lucide-react';
import { motion } from 'framer-motion';

export const PrinterSettingsPanel = ({
  t,
  language,
  categories,
  dishes,
  settings,
  saveSettings,
  testKitchenPrinter,
  syncFirebaseNow,
  updateCategory
}) => {
  const [printerIp, setPrinterIp] = useState(settings?.kitchen_printer_ip || '192.168.123.100');
  const [printerPort, setPrinterPort] = useState(settings?.kitchen_printer_port || '9100');
  const [printerEnabled, setPrinterEnabled] = useState(settings?.kitchen_printer_enabled !== 'false');
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const [fbEnabled, setFbEnabled] = useState(settings?.firebase_sync_enabled === 'true');
  const [fbUrl, setFbUrl] = useState(settings?.firebase_db_url || '');
  const [fbToken, setFbToken] = useState(settings?.firebase_auth_token || '');
  const [fbBranch, setFbBranch] = useState(settings?.firebase_branch_id || 'main');
  const [isSavingFb, setIsSavingFb] = useState(false);
  const [isSyncingFb, setIsSyncingFb] = useState(false);
  const [fbResult, setFbResult] = useState(null);

  useEffect(() => {
    if (settings) {
      if (settings.kitchen_printer_ip) setPrinterIp(settings.kitchen_printer_ip);
      if (settings.kitchen_printer_port) setPrinterPort(settings.kitchen_printer_port);
      if (settings.kitchen_printer_enabled !== undefined) {
        setPrinterEnabled(settings.kitchen_printer_enabled !== 'false');
      }
      if (settings.firebase_sync_enabled !== undefined) {
        setFbEnabled(settings.firebase_sync_enabled === 'true');
      }
      if (settings.firebase_db_url !== undefined) setFbUrl(settings.firebase_db_url || '');
      if (settings.firebase_auth_token !== undefined) setFbToken(settings.firebase_auth_token || '');
      if (settings.firebase_branch_id !== undefined) setFbBranch(settings.firebase_branch_id || 'main');
    }
  }, [settings]);

  const handleSavePrinterSettings = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    await saveSettings({
      kitchen_printer_ip: printerIp.trim(),
      kitchen_printer_port: printerPort.trim(),
      kitchen_printer_enabled: printerEnabled ? 'true' : 'false'
    });
    setIsSaving(false);
  };

  const handleTestKitchenPrinter = async () => {
    setIsTesting(true);
    setTestResult(null);
    const res = await testKitchenPrinter(printerIp.trim(), printerPort.trim());
    setTestResult(res);
    setIsTesting(false);
  };

  const handleToggleCategoryStation = async (cat, newStation) => {
    await updateCategory(cat.id, {
      name_en: cat.name_en,
      name_ar: cat.name_ar,
      name_fr: cat.name_fr,
      station: newStation
    });
  };

  const handleSaveFirebaseSettings = async (e) => {
    e.preventDefault();
    setIsSavingFb(true);
    setFbResult(null);
    const res = await saveSettings({
      firebase_sync_enabled: fbEnabled ? 'true' : 'false',
      firebase_db_url: fbUrl.trim(),
      firebase_auth_token: fbToken.trim(),
      firebase_branch_id: fbBranch.trim() || 'main'
    });
    if (!res?.success) {
      setFbResult({ success: false, message: t('toast_error_generic') });
    }
    setIsSavingFb(false);
  };

  const handleSyncFirebaseNow = async () => {
    if (!syncFirebaseNow) return;
    setIsSyncingFb(true);
    setFbResult(null);
    const res = await syncFirebaseNow({
      db_url: fbUrl.trim(),
      auth_token: fbToken.trim(),
      branch_id: fbBranch.trim() || 'main'
    });
    setFbResult(res);
    setIsSyncingFb(false);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* KITCHEN LAN PRINTER */}
        <div className="lg:col-span-7 bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-md shadow-amber-500/20">
                <Printer className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-base sm:text-lg text-[#2A1B3D]">
                  {t('kitchen_printer')}
                </h3>
                <p className="text-xs text-gray-500 font-medium">
                  ESC/POS Network Socket (Direct RAW TCP)
                </p>
              </div>
            </div>

            <span
              className={`px-3 py-1 rounded-xl text-xs font-black border ${
                printerEnabled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
            >
              {printerEnabled ? t('available') : t('unavailable')}
            </span>
          </div>

          <form onSubmit={handleSavePrinterSettings} className="space-y-4">
            <div>
              <label className="text-xs font-black text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Network className="w-4 h-4 text-amber-600" />
                <span>{t('printer_ip')}</span>
              </label>
              <input
                type="text"
                required
                value={printerIp}
                onChange={(e) => setPrinterIp(e.target.value)}
                placeholder="192.168.123.100"
                className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-slate-200 font-mono font-bold text-sm text-[#2A1B3D] bg-slate-50 focus:bg-white focus:border-[#2A1B3D] focus:outline-none transition-all"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  {t('printer_port')}
                </label>
                <input
                  type="text"
                  required
                  value={printerPort}
                  onChange={(e) => setPrinterPort(e.target.value)}
                  placeholder="9100"
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-slate-200 font-mono font-bold text-sm text-[#2A1B3D] bg-slate-50 focus:bg-white focus:border-[#2A1B3D] focus:outline-none transition-all"
                />
              </div>

              <div className="flex flex-col justify-end">
                <label className="flex items-center gap-2.5 p-2.5 rounded-2xl border-2 border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer select-none transition-all">
                  <input
                    type="checkbox"
                    checked={printerEnabled}
                    onChange={(e) => setPrinterEnabled(e.target.checked)}
                    className="w-4 h-4 rounded accent-amber-600 cursor-pointer"
                  />
                  <span className="text-xs font-extrabold text-slate-800">
                    {t('enable_kitchen_printer')}
                  </span>
                </label>
              </div>
            </div>

            {testResult && (
              <motion.div
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                className={`p-3.5 rounded-2xl border text-xs font-bold flex items-start gap-2.5 ${
                  testResult.success
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                {testResult.success ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                )}
                <span className="font-medium text-[11px]">{testResult.message}</span>
              </motion.div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleTestKitchenPrinter}
                disabled={isTesting}
                className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs shadow-md shadow-amber-500/20 transition-all cursor-pointer disabled:opacity-50"
              >
                {isTesting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                <span>{isTesting ? t('testing') : t('test_print')}</span>
              </button>

              <button
                type="submit"
                disabled={isSaving}
                className="flex items-center justify-center gap-2 py-3 px-6 rounded-2xl bg-[#2A1B3D] hover:bg-[#3D2957] text-white font-black text-xs shadow-md shadow-[#2A1B3D]/20 transition-all cursor-pointer disabled:opacity-50"
              >
                {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{t('save_settings')}</span>
              </button>
            </div>
          </form>
        </div>

        {/* CASHIER USB PRINTER CARD */}
        <div className="lg:col-span-5 bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
              <div className="w-11 h-11 rounded-2xl bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-600/20">
                <Wine className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-base sm:text-lg text-[#2A1B3D]">
                  {t('cashier_printer')}
                </h3>
                <p className="text-xs text-gray-500 font-medium">Direct Local Thermal USB Driver</p>
              </div>
            </div>

            <div className="space-y-3 mt-4 text-xs font-semibold text-slate-600 leading-relaxed">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-[11px] text-slate-700">{t('station_desc')}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* FIREBASE CLOUD SYNC PANEL */}
      <div className="bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20">
              <Cloud className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-black text-base sm:text-lg text-[#2A1B3D]">
                {t('firebase_sync')}
              </h3>
              <p className="text-xs text-gray-500 font-medium">{t('firebase_sync_desc')}</p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-xl text-xs font-black border ${
              fbEnabled
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-100 text-slate-500 border-slate-200'
            }`}
          >
            {fbEnabled ? t('available') : t('unavailable')}
          </span>
        </div>

        <form onSubmit={handleSaveFirebaseSettings} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-black text-slate-700 mb-1.5">
                {t('firebase_db_url')}
              </label>
              <input
                type="url"
                value={fbUrl}
                onChange={(e) => setFbUrl(e.target.value)}
                placeholder="https://your-project-default-rtdb.firebaseio.com"
                className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-slate-200 font-mono text-xs sm:text-sm text-[#2A1B3D] bg-slate-50 focus:bg-white focus:border-[#2A1B3D] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-black text-slate-700 mb-1.5">
                {t('firebase_branch_id')}
              </label>
              <input
                type="text"
                value={fbBranch}
                onChange={(e) => setFbBranch(e.target.value)}
                placeholder="main"
                className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-slate-200 font-mono text-xs sm:text-sm text-[#2A1B3D] bg-slate-50 focus:bg-white focus:border-[#2A1B3D] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs font-black text-slate-700 mb-1.5">
                {t('firebase_auth_token')}
              </label>
              <input
                type="password"
                value={fbToken}
                onChange={(e) => setFbToken(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-slate-200 font-mono text-xs sm:text-sm text-[#2A1B3D] bg-slate-50 focus:bg-white focus:border-[#2A1B3D] focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-2xl border-2 border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={fbEnabled}
                onChange={(e) => setFbEnabled(e.target.checked)}
                className="w-4 h-4 rounded accent-emerald-600 cursor-pointer"
              />
              <span className="text-xs font-extrabold text-slate-800">
                {t('enable_firebase_sync')}
              </span>
            </label>
          </div>

          {fbResult && (
            <div
              className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
                fbResult.success
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              {fbResult.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>
                {fbResult.message}
                {fbResult.synced_at ? ` (${new Date(fbResult.synced_at).toLocaleTimeString()})` : ''}
              </span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleSyncFirebaseNow}
              disabled={isSyncingFb}
              className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md shadow-emerald-600/20 transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncingFb ? 'animate-spin' : ''}`} />
              <span>{isSyncingFb ? t('syncing') : t('sync_now')}</span>
            </button>

            <button
              type="submit"
              disabled={isSavingFb}
              className="flex items-center justify-center gap-2 py-3 px-6 rounded-2xl bg-[#2A1B3D] hover:bg-[#3D2957] text-white font-black text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{t('save_settings')}</span>
            </button>
          </div>
        </form>
      </div>

      {/* STATIONS ROUTING TABLE */}
      <div className="bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#2A1B3D] text-white flex items-center justify-center shadow-md">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-base sm:text-lg text-[#2A1B3D]">
                {t('station_routing')}
              </h3>
              <p className="text-xs text-gray-500 font-medium">{t('station_desc')}</p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-[#F8F9FA] text-gray-500 font-bold border-b">
              <tr>
                <th className="p-3.5 text-start">{t('category')}</th>
                <th className="p-3.5 text-start">{t('items_count')}</th>
                <th className="p-3.5 text-start">{t('station')}</th>
                <th className="p-3.5 text-center">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {categories.map((cat) => {
                const currentStation = cat.station || 'kitchen';
                const dishCount = dishes.filter((d) => d.category_id === cat.id).length;
                const catName =
                  language === 'ar' ? cat.name_ar : language === 'fr' ? cat.name_fr : cat.name_en;

                return (
                  <tr key={cat.id} className="hover:bg-slate-50/70 transition-all">
                    <td className="p-3.5">
                      <span className="font-black text-sm text-[#2A1B3D] block">{catName}</span>
                      <span className="text-[11px] text-gray-400 font-medium">
                        {cat.name_en} • {cat.name_fr}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-200 font-black text-slate-700 text-xs">
                        {dishCount}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border font-black text-xs ${
                          currentStation === 'bar'
                            ? 'bg-purple-100 text-purple-800 border-purple-300'
                            : 'bg-amber-100 text-amber-800 border-amber-300'
                        }`}
                      >
                        {currentStation === 'bar' ? (
                          <Wine className="w-3.5 h-3.5" />
                        ) : (
                          <Utensils className="w-3.5 h-3.5" />
                        )}
                        <span>{currentStation === 'bar' ? t('station_bar') : t('station_kitchen')}</span>
                      </span>
                    </td>
                    <td className="p-3.5 text-center">
                      <div className="inline-flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-300 gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleCategoryStation(cat, 'kitchen')}
                          className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer flex items-center gap-1 ${
                            currentStation === 'kitchen'
                              ? 'bg-amber-500 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Utensils className="w-3 h-3" />
                          <span>{t('station_kitchen')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleCategoryStation(cat, 'bar')}
                          className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer flex items-center gap-1 ${
                            currentStation === 'bar'
                              ? 'bg-purple-600 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Wine className="w-3 h-3" />
                          <span>{t('station_bar')}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
