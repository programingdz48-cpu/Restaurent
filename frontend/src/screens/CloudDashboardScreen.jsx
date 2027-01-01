import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/useApp';
import {
  Cloud,
  RefreshCw,
  ArrowLeft,
  Receipt,
  TrendingUp,
  ShoppingBag,
  DollarSign,
  Flame,
  Calendar,
  Package,
  Armchair,
  Clock,
  AlertTriangle
} from 'lucide-react';

export const CloudDashboardScreen = () => {
  const { t, language, changeLanguage, firebaseConfig, exitCloudMode } = useApp();
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [periodTab, setPeriodTab] = useState('today'); // 'today' | 'month' | 'all'
  const [detailTab, setDetailTab] = useState('products'); // 'products' | 'daily' | 'ingredients' | 'best_sellers' | 'tables' | 'orders'

  const getLocalizedName = (item) =>
    language === 'ar' ? item?.name_ar || item?.name_en : language === 'fr' ? item?.name_fr || item?.name_en : item?.name_en;

  const fetchSnapshot = useCallback(async () => {
    const rawBase = String(firebaseConfig?.dbUrl || '').trim().replace(/\/+$/, '');
    if (!rawBase) {
      setError(t('firebase_url_required'));
      setLoading(false);
      return;
    }
    const cleanBase = rawBase.endsWith('.json') ? rawBase.slice(0, -5).replace(/\/+$/, '') : rawBase;
    const branchId = String(firebaseConfig?.branchId || 'main')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '') || 'main';
    const token = String(firebaseConfig?.authToken || '').trim();
    const url = `${cleanBase}/restoflow/${branchId}/snapshot.json${
      token ? `?auth=${encodeURIComponent(token)}` : ''
    }`;

    setLoading(true);
    setError('');
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      if (!data || typeof data !== 'object') {
        setError(t('cloud_no_data'));
        setSnapshot(null);
      } else {
        setSnapshot(data);
      }
    } catch (err) {
      setError(err.message || t('toast_error_generic'));
    } finally {
      setLoading(false);
    }
  }, [firebaseConfig, t]);

  useEffect(() => {
    fetchSnapshot();
    const timer = setInterval(fetchSnapshot, 30000);
    return () => clearInterval(timer);
  }, [fetchSnapshot]);

  const activeReport =
    periodTab === 'today'
      ? snapshot?.reports_today
      : periodTab === 'month'
        ? snapshot?.reports_month
        : snapshot?.reports_all;

  const summary = activeReport?.summary || {};
  const inventory = snapshot?.inventory || {};
  const tables = Array.isArray(snapshot?.tables) ? snapshot.tables : [];
  const activeOrders = Array.isArray(snapshot?.active_orders) ? snapshot.active_orders : [];
  const productRows = Array.isArray(activeReport?.product_consumption) ? activeReport.product_consumption : [];
  const bestSellers = Array.isArray(activeReport?.best_sellers) ? activeReport.best_sellers : [];
  const dailyRows = Array.isArray(activeReport?.daily_breakdown) ? activeReport.daily_breakdown : [];
  const ingredientRows = Array.isArray(activeReport?.ingredient_consumption) ? activeReport.ingredient_consumption : [];

  const updatedLabel = snapshot?.updated_at
    ? new Date(snapshot.updated_at).toLocaleString()
    : '--';

  return (
    <div className="min-h-screen bg-[#F8F9FA] pb-10">
      <header className="bg-white border-b border-gray-200 px-3 sm:px-6 py-3 sticky top-0 z-20 shadow-xs">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={exitCloudMode}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#2A1B3D] cursor-pointer"
              title={t('back')}
            >
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            </button>
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-black text-sm sm:text-base text-[#2A1B3D] leading-tight">
                RestoFlow {t('cloud_mode')}
              </h1>
              <p className="text-[11px] font-semibold text-gray-400">
                {t('last_synced')}: {updatedLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-[#F8F9FA] p-1 rounded-xl border border-gray-200">
              {['en', 'ar', 'fr'].map((lng) => (
                <button
                  key={lng}
                  type="button"
                  onClick={() => changeLanguage(lng)}
                  className={`px-2 py-1 text-[11px] font-bold rounded-lg cursor-pointer ${
                    language === lng ? 'bg-white text-[#2A1B3D] shadow-xs' : 'text-gray-400'
                  }`}
                >
                  {lng === 'ar' ? 'عربي' : lng.toUpperCase()}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={fetchSnapshot}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#2A1B3D] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{t('refresh')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-3 sm:p-6 space-y-4">
        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Period Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 bg-white p-1 rounded-2xl border border-gray-200 shadow-2xs">
            {[
              { id: 'today', label: t('period_today') },
              { id: 'month', label: t('period_month') },
              { id: 'all', label: t('period_all') }
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodTab(p.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                  periodTab === p.id ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-600'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 bg-white p-1 rounded-2xl border border-gray-200 shadow-2xs overflow-x-auto">
            {[
              { id: 'products', icon: ShoppingBag, title: t('all_products_consumption') },
              { id: 'daily', icon: Calendar, title: t('daily_breakdown') },
              { id: 'ingredients', icon: Package, title: t('ingredients_consumption_period') },
              { id: 'best_sellers', icon: Flame, title: t('best_sellers') },
              { id: 'tables', icon: Armchair, title: t('tables_management') },
              { id: 'orders', icon: Clock, title: t('orders') }
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDetailTab(tab.id)}
                  title={tab.title}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer transition-all ${
                    detailTab === tab.id ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Always-Visible 4 Key Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          <div className="bg-white p-3.5 sm:p-5 rounded-2xl border-2 border-slate-100 shadow-xs flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold text-gray-400 block">{t('total_orders')}</span>
              <span className="text-lg sm:text-2xl font-black text-[#2A1B3D]">{summary.total_orders || 0}</span>
            </div>
            <div className="w-9 h-9 rounded-xl bg-[#2A1B3D]/10 text-[#2A1B3D] flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white p-3.5 sm:p-5 rounded-2xl border-2 border-emerald-100 shadow-xs flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold text-emerald-700 block">{t('total_revenue')}</span>
              <span className="text-lg sm:text-2xl font-black text-emerald-700">
                {Number(summary.total_revenue || 0).toFixed(0)} {t('currency')}
              </span>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white p-3.5 sm:p-5 rounded-2xl border-2 border-amber-100 shadow-xs flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold text-amber-700 block">{t('total_items_sold')}</span>
              <span className="text-lg sm:text-2xl font-black text-amber-700">{summary.total_items_sold || 0}</span>
            </div>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white p-3.5 sm:p-5 rounded-2xl border-2 border-rose-100 shadow-xs flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold text-rose-700 block">{t('total_ingredients_cost')}</span>
              <span className="text-lg sm:text-2xl font-black text-rose-700">
                {Number(summary.total_ingredient_cost || 0).toFixed(0)} {t('currency')}
              </span>
            </div>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Selected Detail Section */}
        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-gray-200 shadow-xs space-y-3">
          {detailTab === 'products' && (
            <>
              <h3 className="font-extrabold text-sm sm:text-base text-[#2A1B3D]">
                {t('all_products_consumption')} ({productRows.length})
              </h3>
              {productRows.length === 0 ? (
                <p className="text-center py-6 text-xs font-bold text-gray-400">{t('no_sales_in_period')}</p>
              ) : (
                <div className="space-y-2">
                  {productRows.map((dish, idx) => (
                    <div
                      key={dish.id || idx}
                      className="p-3 rounded-2xl bg-[#F8F9FA] border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-xl bg-[#2A1B3D] text-white font-black text-xs flex items-center justify-center shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-extrabold text-xs text-[#2A1B3D] truncate">{getLocalizedName(dish)}</p>
                          <p className="text-[11px] font-bold text-gray-500">
                            {Number(dish.revenue || 0).toFixed(0)} {t('currency')}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold text-xs whitespace-nowrap">
                        {dish.quantity} {t('sold')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {detailTab === 'daily' && (
            <>
              <h3 className="font-extrabold text-sm sm:text-base text-[#2A1B3D]">{t('daily_breakdown')}</h3>
              {dailyRows.length === 0 ? (
                <p className="text-center py-6 text-xs font-bold text-gray-400">{t('no_sales_in_period')}</p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {dailyRows.map((day) => (
                    <div
                      key={day.date}
                      className="p-3 rounded-2xl bg-[#F8F9FA] border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-mono font-black text-xs text-[#2A1B3D]">{day.date}</p>
                        <p className="text-[11px] font-bold text-gray-500">
                          {day.orders_count} {t('orders_count_col')} • {day.items_sold} {t('items_sold_col')}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-black text-xs">
                        {Number(day.revenue || 0).toFixed(0)} {t('currency')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {detailTab === 'ingredients' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-extrabold text-sm sm:text-base text-[#2A1B3D]">
                  {t('ingredients_consumption_period')}
                </h3>
                <span className="text-xs font-black text-amber-700">
                  {t('low_stock')}: {inventory.low_stock_count || 0}
                </span>
              </div>
              {ingredientRows.length === 0 ? (
                <p className="text-center py-6 text-xs font-bold text-gray-400">{t('no_sales_in_period')}</p>
              ) : (
                <div className="space-y-2">
                  {ingredientRows.map((ing) => (
                    <div
                      key={ing.id}
                      className="p-3 rounded-2xl bg-[#F8F9FA] border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-extrabold text-xs text-[#2A1B3D]">
                          {getLocalizedName(ing)} ({ing.unit})
                        </p>
                        <p className="text-[11px] font-bold text-purple-700">
                          {ing.total_used} {ing.unit}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-black text-xs">
                        {Number(ing.total_cost || 0).toFixed(0)} {t('currency')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {detailTab === 'best_sellers' && (
            <>
              <h3 className="font-extrabold text-sm sm:text-base text-[#2A1B3D]">{t('best_sellers')}</h3>
              {bestSellers.length === 0 ? (
                <p className="text-center py-6 text-xs font-bold text-gray-400">{t('no_sales_in_period')}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {bestSellers.map((dish, idx) => (
                    <div
                      key={dish.id || idx}
                      className="p-3 rounded-2xl bg-[#F8F9FA] border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-xl bg-[#2A1B3D] text-white font-black text-xs flex items-center justify-center shrink-0">
                          #{idx + 1}
                        </span>
                        <span className="font-bold text-xs text-[#2A1B3D] truncate">{getLocalizedName(dish)}</span>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold text-xs whitespace-nowrap">
                        {dish.quantity} {t('sold')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {detailTab === 'tables' && (
            <>
              <h3 className="font-extrabold text-sm sm:text-base text-[#2A1B3D]">
                {t('tables_management')} ({tables.length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {tables.map((tbl) => (
                  <div
                    key={tbl.id}
                    className={`p-3 rounded-2xl border-2 flex items-center justify-between ${
                      tbl.status === 'Occupied'
                        ? 'bg-orange-100 border-orange-400'
                        : tbl.status === 'Served'
                          ? 'bg-blue-100 border-blue-400'
                          : 'bg-emerald-100 border-emerald-400'
                    }`}
                  >
                    <span className="w-8 h-8 rounded-xl bg-[#2A1B3D] text-white font-black text-xs flex items-center justify-center">
                      {tbl.table_number}
                    </span>
                    <span className="text-[11px] font-black text-slate-800">{tbl.status}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          {detailTab === 'orders' && (
            <>
              <h3 className="font-extrabold text-sm sm:text-base text-[#2A1B3D]">
                {t('orders')} ({activeOrders.length})
              </h3>
              {activeOrders.length === 0 ? (
                <p className="text-center py-6 text-xs font-bold text-gray-400">{t('kds_empty_title')}</p>
              ) : (
                <div className="space-y-2">
                  {activeOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-3 rounded-2xl bg-[#F8F9FA] border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-black text-xs text-[#2A1B3D]">
                          #{ord.order_number} • {ord.table_number ? `${t('table_no')} #${ord.table_number}` : ord.order_type}
                        </p>
                        <p className="text-[11px] font-bold text-gray-500">
                          {ord.status} • {ord.items_count} {t('items_count')}
                        </p>
                      </div>
                      <span className="font-black text-xs text-emerald-700">
                        {Number(ord.total_amount || 0).toFixed(0)} {t('currency')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
};
