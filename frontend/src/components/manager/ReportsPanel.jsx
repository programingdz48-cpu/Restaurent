import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Flame,
  Receipt,
  TrendingUp,
  ShoppingBag,
  Calendar,
  Clock,
  X,
  Search,
  Package,
  DollarSign
} from 'lucide-react';

export const ReportsPanel = ({
  t,
  language,
  getLocalizedName,
  reports,
  reportPeriod,
  reportFilter = { period: 'all' },
  changeReportPeriod
}) => {
  const [productSearch, setProductSearch] = useState('');
  const [timePopoverOpen, setTimePopoverOpen] = useState(false);
  const [activeDetail, setActiveDetail] = useState(null);
  const [monthValue, setMonthValue] = useState(() => new Date().toISOString().slice(0, 7));
  const [dayValue, setDayValue] = useState(() => new Date().toISOString().slice(0, 10));
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const timePopoverRef = useRef(null);

  useEffect(() => {
    if (!timePopoverOpen) return;
    const handleClickOutside = (e) => {
      if (timePopoverRef.current && !timePopoverRef.current.contains(e.target)) {
        setTimePopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [timePopoverOpen]);

  const toggleDetail = (sectionId) => {
    setActiveDetail((prev) => (prev === sectionId ? null : sectionId));
  };

  const activeTimeLabel = useMemo(() => {
    if (reportFilter?.date) return reportFilter.date;
    if (reportFilter?.month) return reportFilter.month;
    if (reportFilter?.start_date || reportFilter?.end_date) {
      return `${reportFilter.start_date || '...'} → ${reportFilter.end_date || '...'}`;
    }
    if (reportPeriod === 'today') return t('period_today');
    if (reportPeriod === 'week') return t('period_week');
    if (reportPeriod === 'month') return t('period_month');
    return t('period_all');
  }, [reportFilter, reportPeriod, t]);

  const allProducts = useMemo(
    () => reports?.product_consumption || reports?.best_sellers || [],
    [reports]
  );
  const dailyRows = useMemo(() => reports?.daily_breakdown || [], [reports]);
  const ingredientRows = useMemo(() => reports?.ingredient_consumption || [], [reports]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return allProducts;
    return allProducts.filter(
      (p) =>
        (p.name_en && p.name_en.toLowerCase().includes(q)) ||
        (p.name_ar && p.name_ar.toLowerCase().includes(q)) ||
        (p.name_fr && p.name_fr.toLowerCase().includes(q))
    );
  }, [allProducts, productSearch]);

  const totalRevenue = Number(reports?.summary?.total_revenue || 0);
  const totalOrders = Number(reports?.summary?.total_orders || 0);
  const totalItemsSold = Number(
    reports?.summary?.total_items_sold ??
      allProducts.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
  );
  const totalIngredientCost = Number(reports?.summary?.total_ingredient_cost || 0);

  const isPresetActive = (id) =>
    !reportFilter?.date &&
    !reportFilter?.month &&
    !reportFilter?.start_date &&
    !reportFilter?.end_date &&
    reportPeriod === id;

  const handleExportCsv = async () => {
    const { exportReportsToExcel } = await import('../../utils/exportExcel');
    await exportReportsToExcel({
      t,
      language,
      getLocalizedName,
      reports,
      reportPeriod,
      allProducts,
      dailyRows,
      ingredientRows,
      totalOrders,
      totalRevenue,
      totalItemsSold,
      totalIngredientCost
    });
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      {/* COMPACT TIME + SUMMARY POPOVERS + EXPORT BAR */}
      <div className="order-1 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center gap-2" ref={timePopoverRef}>
            <button
              type="button"
              onClick={() => setTimePopoverOpen((prev) => !prev)}
              title={activeTimeLabel}
              aria-label={activeTimeLabel}
              className={`w-10 h-10 rounded-2xl flex items-center justify-center border transition-all shadow-xs cursor-pointer ${
                timePopoverOpen
                  ? 'bg-[#2A1B3D] text-white border-[#2A1B3D]'
                  : 'bg-white text-[#2A1B3D] border-gray-200 hover:bg-purple-50 hover:border-[#2A1B3D]'
              }`}
            >
              <Clock className="w-5 h-5" />
            </button>

            <span className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-[11px] sm:text-xs font-bold text-gray-700 shadow-2xs">
              {activeTimeLabel}
            </span>

            {timePopoverOpen && (
            <div className="absolute top-12 left-0 rtl:left-auto rtl:right-0 z-40 w-[calc(100vw-2rem)] sm:w-[380px] bg-white rounded-2xl border border-gray-200 shadow-2xl p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#2A1B3D]">
                  <Clock className="w-4 h-4" />
                  <span>{activeTimeLabel}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setTimePopoverOpen(false)}
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'today', label: t('period_today') },
                  { id: 'week', label: t('period_week') },
                  { id: 'month', label: t('period_month') },
                  { id: 'all', label: t('period_all') }
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      changeReportPeriod({ period: p.id });
                      setTimePopoverOpen(false);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      isPresetActive(p.id)
                        ? 'bg-[#2A1B3D] text-white border-[#2A1B3D] shadow-xs'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-gray-100">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1">
                    {t('select_month')}
                  </label>
                  <input
                    type="month"
                    value={monthValue}
                    onChange={(e) => {
                      const v = e.target.value;
                      setMonthValue(v);
                      if (v) {
                        changeReportPeriod({ month: v });
                        setTimePopoverOpen(false);
                      }
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-xl border text-xs font-bold focus:outline-none focus:border-[#2A1B3D] ${
                      reportFilter?.month
                        ? 'border-[#2A1B3D] bg-purple-50 text-[#2A1B3D]'
                        : 'border-gray-200 bg-gray-50'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1">
                    {t('select_day')}
                  </label>
                  <input
                    type="date"
                    value={dayValue}
                    onChange={(e) => {
                      const v = e.target.value;
                      setDayValue(v);
                      if (v) {
                        changeReportPeriod({ date: v });
                        setTimePopoverOpen(false);
                      }
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-xl border text-xs font-bold focus:outline-none focus:border-[#2A1B3D] ${
                      reportFilter?.date
                        ? 'border-[#2A1B3D] bg-purple-50 text-[#2A1B3D]'
                        : 'border-gray-200 bg-gray-50'
                    }`}
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-gray-100">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-500 mb-1">
                      {t('date_from')}
                    </label>
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold focus:outline-none focus:border-[#2A1B3D]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-500 mb-1">
                      {t('date_to')}
                    </label>
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold focus:outline-none focus:border-[#2A1B3D]"
                    />
                  </div>
                </div>
                {(fromDate || toDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      changeReportPeriod({ start_date: fromDate, end_date: toDate });
                      setTimePopoverOpen(false);
                    }}
                    className="w-full py-2 rounded-xl bg-[#2A1B3D] text-white text-xs font-bold hover:bg-[#3D2957] transition-all cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{t('confirm')}</span>
                  </button>
                )}
              </div>
            </div>
          )}
          </div>

          {/* DETAIL SECTION ICON SWITCHERS */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200">
            <button
              type="button"
              onClick={() => toggleDetail('products')}
              title={t('all_products_consumption')}
              aria-label={t('all_products_consumption')}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer relative ${
                activeDetail === 'products'
                  ? 'bg-[#2A1B3D] text-white shadow-xs'
                  : 'bg-white text-[#2A1B3D] hover:bg-purple-50'
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              {allProducts.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-500 text-white text-[9px] font-black flex items-center justify-center">
                  {allProducts.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => toggleDetail('daily')}
              title={t('daily_breakdown')}
              aria-label={t('daily_breakdown')}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                activeDetail === 'daily'
                  ? 'bg-[#2A1B3D] text-white shadow-xs'
                  : 'bg-white text-[#2A1B3D] hover:bg-purple-50'
              }`}
            >
              <Calendar className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => toggleDetail('ingredients')}
              title={t('ingredients_consumption_period')}
              aria-label={t('ingredients_consumption_period')}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                activeDetail === 'ingredients'
                  ? 'bg-[#2A1B3D] text-white shadow-xs'
                  : 'bg-white text-emerald-700 hover:bg-emerald-50'
              }`}
            >
              <Package className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => toggleDetail('best_sellers')}
              title={t('best_sellers')}
              aria-label={t('best_sellers')}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                activeDetail === 'best_sellers'
                  ? 'bg-[#2A1B3D] text-white shadow-xs'
                  : 'bg-white text-amber-600 hover:bg-amber-50'
              }`}
            >
              <Flame className="w-4 h-4" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          title={t('export_csv')}
          aria-label={t('export_csv')}
          className="w-10 h-10 rounded-2xl bg-white border border-gray-200 hover:border-emerald-500 hover:bg-emerald-50/40 p-1.5 flex items-center justify-center shadow-xs transition-all cursor-pointer"
        >
          <img src="/images/excel_icon.png" alt="Excel" className="w-full h-full object-contain" />
        </button>
      </div>

      {/* ORGANIZED KEY BUSINESS METRICS (ALWAYS VISIBLE) */}
      <div className="order-3 grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border-2 border-slate-100 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] sm:text-xs font-bold text-gray-400 block mb-0.5 truncate">{t('total_orders')}</span>
            <span className="text-lg sm:text-2xl font-black text-[#2A1B3D]">{totalOrders}</span>
          </div>
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#2A1B3D]/10 text-[#2A1B3D] flex items-center justify-center shrink-0">
            <Receipt className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border-2 border-emerald-100 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] sm:text-xs font-bold text-emerald-700 block mb-0.5 truncate">{t('total_revenue')}</span>
            <span className="text-lg sm:text-2xl font-black text-emerald-700">
              {totalRevenue.toFixed(0)} {t('currency')}
            </span>
          </div>
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border-2 border-amber-100 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] sm:text-xs font-bold text-amber-700 block mb-0.5 truncate">{t('total_items_sold')}</span>
            <span className="text-lg sm:text-2xl font-black text-amber-700">{totalItemsSold}</span>
          </div>
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-2xl border-2 border-rose-100 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] sm:text-xs font-bold text-rose-700 block mb-0.5 truncate">{t('total_ingredients_cost')}</span>
            <span className="text-lg sm:text-2xl font-black text-rose-700">
              {totalIngredientCost.toFixed(0)} {t('currency')}
            </span>
          </div>
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <DollarSign className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>
      </div>

      {/* ALL PRODUCTS CONSUMPTION TABLE (ON ICON CLICK) */}
      {activeDetail === 'products' && (
      <div className="order-2 bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-lg text-[#2A1B3D]">
                {t('all_products_consumption')} ({filteredProducts.length})
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder={t('product_name')}
                className="w-full pl-9 rtl:pl-3 rtl:pr-9 pr-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs font-semibold focus:outline-none focus:border-[#2A1B3D]"
              />
            </div>
            <button
              type="button"
              onClick={() => setActiveDetail(null)}
              className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <p className="text-center py-8 text-xs font-bold text-gray-400">{t('no_sales_in_period')}</p>
        ) : (
          <>
            <div className="sm:hidden space-y-2.5">
              {filteredProducts.map((dish, idx) => {
                const share =
                  totalRevenue > 0 ? ((Number(dish.revenue || 0) / totalRevenue) * 100).toFixed(1) : '0.0';
                return (
                  <div
                    key={dish.id || idx}
                    className="p-3 rounded-2xl bg-[#F8F9FA] border border-slate-200 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-xl bg-[#2A1B3D] text-white font-black text-xs flex items-center justify-center shrink-0">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-extrabold text-xs text-[#2A1B3D] leading-snug break-words">
                          {getLocalizedName(dish)}
                        </p>
                        <p className="text-[11px] font-bold text-gray-500 mt-0.5">
                          {Number(dish.revenue || 0).toFixed(0)} {t('currency')} • {share}%
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold text-[11px] whitespace-nowrap shrink-0">
                      {dish.quantity} {t('sold')}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="hidden sm:block overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-start text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3 text-start whitespace-nowrap">#</th>
                    <th className="p-3 text-start whitespace-nowrap">{t('product_name')}</th>
                    <th className="p-3 text-start whitespace-nowrap">{t('qty_sold')}</th>
                    <th className="p-3 text-start whitespace-nowrap">{t('revenue_col')}</th>
                    <th className="p-3 text-start whitespace-nowrap">{t('sales_share')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredProducts.map((dish, idx) => {
                    const share =
                      totalRevenue > 0 ? ((Number(dish.revenue || 0) / totalRevenue) * 100).toFixed(1) : '0.0';
                    return (
                      <tr key={dish.id || idx} className="hover:bg-slate-50/70">
                        <td className="p-3 font-black text-[#2A1B3D] whitespace-nowrap">#{idx + 1}</td>
                        <td className="p-3 font-bold text-[#2A1B3D]">{getLocalizedName(dish)}</td>
                        <td className="p-3 whitespace-nowrap">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold whitespace-nowrap">
                            {dish.quantity} {t('sold')}
                          </span>
                        </td>
                        <td className="p-3 font-extrabold text-gray-800 whitespace-nowrap">
                          {Number(dish.revenue || 0).toFixed(0)} {t('currency')}
                        </td>
                        <td className="p-3 font-bold text-gray-500 whitespace-nowrap">{share}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      )}

      {/* DAILY BREAKDOWN (ON ICON CLICK) */}
      {activeDetail === 'daily' && (
        <div className="order-2 bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-3 border-b pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-purple-50 text-[#2A1B3D] flex items-center justify-center">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-lg text-[#2A1B3D]">{t('daily_breakdown')}</h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveDetail(null)}
              className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {dailyRows.length === 0 ? (
            <p className="text-center py-8 text-xs font-bold text-gray-400">{t('no_sales_in_period')}</p>
          ) : (
            <>
              <div className="sm:hidden space-y-2 max-h-96 overflow-y-auto">
                {dailyRows.map((day) => (
                  <div
                    key={day.date}
                    className="p-3 rounded-2xl bg-[#F8F9FA] border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <p className="font-mono font-black text-xs text-[#2A1B3D]">{day.date}</p>
                      <p className="text-[11px] font-bold text-gray-500">
                        {day.orders_count} {t('orders_count_col')} • {day.items_sold} {t('items_sold_col')}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-black text-xs whitespace-nowrap">
                      {Number(day.revenue || 0).toFixed(0)} {t('currency')}
                    </span>
                  </div>
                ))}
              </div>

              <div className="hidden sm:block overflow-x-auto border border-slate-200 rounded-2xl max-h-96 overflow-y-auto">
                <table className="w-full text-start text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="p-3 text-start whitespace-nowrap">{t('date_col')}</th>
                      <th className="p-3 text-start whitespace-nowrap">{t('orders_count_col')}</th>
                      <th className="p-3 text-start whitespace-nowrap">{t('items_sold_col')}</th>
                      <th className="p-3 text-start whitespace-nowrap">{t('revenue_col')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {dailyRows.map((day) => (
                      <tr key={day.date} className="hover:bg-slate-50/70">
                        <td className="p-3 font-mono font-bold text-[#2A1B3D] whitespace-nowrap">{day.date}</td>
                        <td className="p-3 font-bold text-gray-700 whitespace-nowrap">{day.orders_count}</td>
                        <td className="p-3 font-bold text-amber-700 whitespace-nowrap">{day.items_sold}</td>
                        <td className="p-3 font-extrabold text-emerald-700 whitespace-nowrap">
                          {Number(day.revenue || 0).toFixed(0)} {t('currency')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* RAW INGREDIENTS CONSUMPTION (ON ICON CLICK) */}
      {activeDetail === 'ingredients' && (
        <div className="order-2 bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-3 border-b pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Package className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-lg text-[#2A1B3D]">{t('ingredients_consumption_period')}</h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveDetail(null)}
              className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {ingredientRows.length === 0 ? (
            <p className="text-center py-8 text-xs font-bold text-gray-400">{t('no_sales_in_period')}</p>
          ) : (
            <>
              <div className="sm:hidden space-y-2">
                {ingredientRows.map((ing) => (
                  <div
                    key={ing.id}
                    className="p-3 rounded-2xl bg-[#F8F9FA] border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-extrabold text-xs text-[#2A1B3D] truncate">
                        {getLocalizedName(ing)} ({ing.unit})
                      </p>
                      <p className="text-[11px] font-bold text-purple-700">
                        {ing.total_used} {ing.unit}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-black text-xs whitespace-nowrap shrink-0">
                      {Number(ing.total_cost || 0).toFixed(0)} {t('currency')}
                    </span>
                  </div>
                ))}
              </div>

              <div className="hidden sm:block overflow-x-auto border border-slate-200 rounded-2xl">
                <table className="w-full text-start text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3 text-start whitespace-nowrap">{t('ingredient_name')}</th>
                      <th className="p-3 text-start whitespace-nowrap">{t('used_from_orders')}</th>
                      <th className="p-3 text-start whitespace-nowrap">{t('used_manual_col')}</th>
                      <th className="p-3 text-start whitespace-nowrap">{t('total_used_col')}</th>
                      <th className="p-3 text-start whitespace-nowrap">{t('total_cost_col')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {ingredientRows.map((ing) => (
                      <tr key={ing.id} className="hover:bg-slate-50/70">
                        <td className="p-3 font-bold text-[#2A1B3D] whitespace-nowrap">
                          {getLocalizedName(ing)} ({ing.unit})
                        </td>
                        <td className="p-3 font-semibold text-gray-700 whitespace-nowrap">{ing.used_from_orders}</td>
                        <td className="p-3 font-semibold text-gray-500 whitespace-nowrap">{ing.used_manual}</td>
                        <td className="p-3 font-extrabold text-purple-700 whitespace-nowrap">
                          {ing.total_used} {ing.unit}
                        </td>
                        <td className="p-3 font-extrabold text-rose-700 whitespace-nowrap">
                          {Number(ing.total_cost || 0).toFixed(0)} {t('currency')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TOP BEST SELLERS CARDS (ON ICON CLICK) */}
      {activeDetail === 'best_sellers' && (
        <div className="order-2 bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-xs space-y-4 sm:space-y-6">
          <div className="flex items-center justify-between gap-3 border-b pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Flame className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-lg text-[#2A1B3D]">{t('best_sellers')}</h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveDetail(null)}
              className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!reports?.best_sellers?.length ? (
            <p className="text-center py-8 text-xs font-bold text-gray-400">{t('no_sales_in_period')}</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {reports.best_sellers.map((dish, idx) => (
                <div
                  key={dish.id || idx}
                  className="flex items-center justify-between p-4 rounded-2xl bg-[#F8F9FA] border border-gray-100 shadow-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#2A1B3D] text-white font-extrabold text-sm flex items-center justify-center shadow-xs shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <h4 className="font-bold text-sm text-[#2A1B3D] truncate">
                        {getLocalizedName(dish)}
                      </h4>
                      <span className="text-[11px] text-gray-400 font-semibold">
                        {t('rank_label')} #{idx + 1}
                        {typeof dish.revenue === 'number' &&
                          ` • ${dish.revenue.toFixed(0)} ${t('currency')}`}
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-xl shrink-0">
                    {dish.quantity} {t('sold')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
