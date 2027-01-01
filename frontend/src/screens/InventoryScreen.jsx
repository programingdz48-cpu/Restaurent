import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useApp } from '../context/useApp';
import { PaginationBar } from '../components/PaginationBar';
import { RecipesPanel } from '../components/inventory/RecipesPanel';
import { IngredientFormModal, IngredientLogModal } from '../components/inventory/IngredientModals';
import {
  Boxes,
  Plus,
  Edit3,
  Trash2,
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  DollarSign,
  Search,
  ArrowDownRight,
  Package,
  ChefHat,
  CheckCircle2,
  AlertCircle,
  Clock,
  X
} from 'lucide-react';

const ITEMS_PER_PAGE = 15;

export const InventoryScreen = () => {
  const {
    t,
    language,
    dishes,
    categories,
    ingredients,
    dailySummary,
    fetchInventoryData,
    addOrUpdateIngredient,
    deleteIngredient,
    logIngredientAction,
    fetchDishRecipe,
    saveDishRecipeItem,
    deleteDishRecipeItem
  } = useApp();

  const [invFilter, setInvFilter] = useState({ period: 'today' });
  const [invMonth, setInvMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [timePopoverOpen, setTimePopoverOpen] = useState(false);
  const timePopoverRef = useRef(null);

  useEffect(() => {
    if (!timePopoverOpen) return undefined;
    const handleClickOutside = (event) => {
      if (timePopoverRef.current && !timePopoverRef.current.contains(event.target)) {
        setTimePopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [timePopoverOpen]);

  const activeTimeLabel = useMemo(() => {
    if (invFilter.month) return invFilter.month;
    const labels = {
      today: t('period_today'),
      week: t('period_week'),
      month: t('period_month'),
      all: t('period_all')
    };
    return labels[invFilter.period] || t('period_today');
  }, [invFilter, t]);

  useEffect(() => {
    fetchInventoryData(invFilter);
  }, [fetchInventoryData, invFilter]);

  const handleExportInventoryCsv = async () => {
    const { exportInventoryToExcel } = await import('../utils/exportExcel');
    await exportInventoryToExcel({
      t,
      language,
      rows: dailySummary?.ingredients || ingredients,
      periodTag: invFilter.month || invFilter.period || 'today'
    });
  };

  const formatQty = (val) => {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return '0';
    return Number(Number(val).toFixed(2)).toString();
  };

  const [activeTab, setActiveTab] = useState('stock');
  const [showStockDetails, setShowStockDetails] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [ingModalOpen, setIngModalOpen] = useState(false);
  const [editingIng, setEditingIng] = useState(null);
  const [ingForm, setIngForm] = useState({
    name_ar: '',
    name_en: '',
    name_fr: '',
    stock: '',
    unit: 'kg',
    min_threshold: '10',
    purchase_price: ''
  });

  const [logModalOpen, setLogModalOpen] = useState(false);
  const [targetIng, setTargetIng] = useState(null);
  const [logActionType, setLogActionType] = useState('restock');
  const [logQuantity, setLogQuantity] = useState('');

  const [selectedDishId, setSelectedDishId] = useState(() => dishes[0]?.id || null);
  const [dishRecipeData, setDishRecipeData] = useState(null);
  const [addRecipeIngId, setAddRecipeIngId] = useState('');
  const [addRecipeQty, setAddRecipeQty] = useState('');

  useEffect(() => {
    if (!selectedDishId && dishes.length > 0) {
      setSelectedDishId(dishes[0].id);
    }
  }, [dishes, selectedDishId]);

  useEffect(() => {
    let active = true;
    if (selectedDishId) {
      fetchDishRecipe(selectedDishId).then((data) => {
        if (active) setDishRecipeData(data);
      });
    }
    return () => {
      active = false;
    };
  }, [selectedDishId, fetchDishRecipe]);

  const handleIngSave = async (e) => {
    e.preventDefault();
    const ok = await addOrUpdateIngredient({
      id: editingIng?.id,
      name_ar: ingForm.name_ar || ingForm.name_en || 'مادة جديدة',
      name_en: ingForm.name_en || ingForm.name_ar || 'New Ingredient',
      name_fr: ingForm.name_fr || ingForm.name_en || ingForm.name_ar || 'Nouvel Ingrédient',
      stock: Number(ingForm.stock || 0),
      unit: ingForm.unit || 'kg',
      min_threshold: Number(ingForm.min_threshold || 10),
      purchase_price: Number(ingForm.purchase_price || 0)
    });
    if (ok) {
      setIngModalOpen(false);
      setEditingIng(null);
    }
  };

  const handleLogSubmit = async (e) => {
    e.preventDefault();
    if (!targetIng || !logQuantity || Number(logQuantity) <= 0) return;

    const ok = await logIngredientAction(targetIng.id, logActionType, Number(logQuantity));
    if (ok) {
      setLogModalOpen(false);
      setTargetIng(null);
      setLogQuantity('');
    }
  };

  const handleAddRecipeItem = async (e) => {
    e.preventDefault();
    if (!selectedDishId || !addRecipeIngId || !addRecipeQty || Number(addRecipeQty) <= 0) return;

    const ok = await saveDishRecipeItem(selectedDishId, Number(addRecipeIngId), Number(addRecipeQty));
    if (ok) {
      const updated = await fetchDishRecipe(selectedDishId);
      setDishRecipeData(updated);
      setAddRecipeIngId('');
      setAddRecipeQty('');
    }
  };

  const handleRemoveRecipeItem = async (ingId) => {
    if (!selectedDishId) return;
    const ok = await deleteDishRecipeItem(selectedDishId, ingId);
    if (ok) {
      const updated = await fetchDishRecipe(selectedDishId);
      setDishRecipeData(updated);
    }
  };

  const filteredIngredients = useMemo(() => {
    const query = searchQuery.toLowerCase();
    return ingredients.filter(
      (ing) =>
        (ing.name_ar && ing.name_ar.toLowerCase().includes(query)) ||
        (ing.name_en && ing.name_en.toLowerCase().includes(query)) ||
        (ing.name_fr && ing.name_fr.toLowerCase().includes(query))
    );
  }, [ingredients, searchQuery]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredIngredients.length / ITEMS_PER_PAGE));
  const paginatedIngredients = useMemo(() => {
    const start = (page - 1) * ITEMS_PER_PAGE;
    return filteredIngredients.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredIngredients, page]);

  const totalDailyCost =
    dailySummary?.total_daily_cost ??
    ingredients.reduce((sum, ing) => sum + (ing.cost_today || 0), 0);

  const summaryMap = useMemo(() => {
    const map = new Map();
    for (const row of dailySummary?.ingredients || []) {
      map.set(row.id, row);
    }
    return map;
  }, [dailySummary]);

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div className="order-1 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-3.5 sm:p-5 rounded-3xl border-2 border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-purple-50 text-[#2A1B3D] flex items-center justify-center border border-purple-200 shadow-xs flex-shrink-0">
            <Boxes className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black text-[#2A1B3D] tracking-tight">{t('inventory')}</h2>
            <p className="text-[11px] sm:text-xs text-gray-500 font-medium">{t('total_daily_inventory_cost')}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200">
          <button
            onClick={() => setActiveTab('stock')}
            className={`flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'stock' ? 'bg-[#2A1B3D] text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Package className="w-4 h-4 flex-shrink-0" />
            <span className="truncate">{t('inventory_stock_tab')}</span>
          </button>
          <button
            onClick={() => setActiveTab('recipes')}
            className={`flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'recipes' ? 'bg-[#2A1B3D] text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <ChefHat className="w-4 h-4 flex-shrink-0" />
            <span className="truncate">{t('recipes_tab')}</span>
          </button>
        </div>
      </div>

      {/* INVENTORY PERIOD FILTER BAR */}
      <div className="order-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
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

            <span className="px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-xs font-bold text-gray-700 shadow-2xs">
              {activeTimeLabel}
            </span>

            {timePopoverOpen && (
              <div className="absolute top-12 left-0 rtl:left-auto rtl:right-0 z-40 w-[calc(100vw-2rem)] sm:w-[330px] bg-white rounded-2xl border border-gray-200 shadow-2xl p-4 space-y-3">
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
                        setInvFilter({ period: p.id });
                        setTimePopoverOpen(false);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        !invFilter.month && invFilter.period === p.id
                          ? 'bg-[#2A1B3D] text-white border-[#2A1B3D] shadow-xs'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="pt-2 border-t border-gray-100">
                  <label className="block text-[11px] font-bold text-gray-500 mb-1">
                    {t('select_month')}
                  </label>
                  <input
                    type="month"
                    value={invMonth}
                    onChange={(e) => {
                      const v = e.target.value;
                      setInvMonth(v);
                      if (v) {
                        setInvFilter({ month: v });
                        setTimePopoverOpen(false);
                      }
                    }}
                    className={`w-full px-3 py-2 rounded-xl border text-xs font-bold focus:outline-none focus:border-[#2A1B3D] ${
                      invFilter.month
                        ? 'border-[#2A1B3D] bg-purple-50 text-[#2A1B3D]'
                        : 'border-gray-200 bg-gray-50'
                    }`}
                  />
                </div>
              </div>
            )}
          </div>

          {activeTab === 'stock' && (
            <button
              type="button"
              onClick={() => setShowStockDetails((prev) => !prev)}
              title={t('inventory_stock_tab')}
              aria-label={t('inventory_stock_tab')}
              className={`w-10 h-10 rounded-2xl flex items-center justify-center relative border transition-all shadow-xs cursor-pointer ${
                showStockDetails
                  ? 'bg-[#2A1B3D] text-white border-[#2A1B3D]'
                  : 'bg-white text-[#2A1B3D] border-gray-200 hover:bg-purple-50 hover:border-[#2A1B3D]'
              }`}
            >
              <Package className="w-5 h-5" />
              <span
                className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center shadow-xs ${
                  showStockDetails ? 'bg-amber-400 text-[#2A1B3D]' : 'bg-[#2A1B3D] text-white'
                }`}
              >
                {ingredients.length}
              </span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleExportInventoryCsv}
          title={t('export_csv')}
          aria-label={t('export_csv')}
          className="w-10 h-10 rounded-2xl bg-white border border-gray-200 hover:border-emerald-500 hover:bg-emerald-50/40 p-1.5 flex items-center justify-center shadow-xs transition-all cursor-pointer"
        >
          <img src="/images/excel_icon.png" alt="Excel" className="w-full h-full object-contain" />
        </button>
      </div>

      {/* STATS SUMMARY */}
      <div className="order-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
        <div className="col-span-2 sm:col-span-1 bg-gradient-to-br from-[#2A1B3D] to-[#432A63] text-white p-4 sm:p-5 rounded-3xl shadow-md space-y-1.5 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <DollarSign className="w-20 h-20 sm:w-24 sm:h-24" />
          </div>
          <p className="text-[11px] sm:text-xs font-bold text-amber-300 tracking-wide uppercase">
            {t('inventory_period_cost')}
          </p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black">{Number(totalDailyCost).toFixed(0)}</span>
            <span className="text-xs font-extrabold text-amber-400">{t('currency')}</span>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-3xl border-2 border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold text-gray-500">{t('ingredients_count')}</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0">
              <ArrowDownRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1.5 sm:mt-2">
            <span className="text-xl sm:text-2xl font-black text-emerald-800">
              {dailySummary?.items_used_count ?? ingredients.filter((i) => (i.used_today || 0) > 0).length}
            </span>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-3xl border-2 border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold text-gray-500">{t('low_stock')}</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1.5 sm:mt-2">
            <span className="text-xl sm:text-2xl font-black text-amber-600">
              {ingredients.filter((i) => i.is_low_stock || i.is_out_of_stock).length}
            </span>
          </div>
        </div>
      </div>

      {activeTab === 'stock' && showStockDetails && (
        <div className="order-3 bg-white p-4 sm:p-6 rounded-3xl border-2 border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('ingredient_name')}
                className="w-full pl-9 rtl:pl-3 rtl:pr-9 pr-3 py-2.5 rounded-2xl border border-gray-200 bg-gray-50 text-xs font-semibold focus:outline-none focus:border-[#2A1B3D]"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setEditingIng(null);
                  setIngForm({
                    name_ar: '',
                    name_en: '',
                    name_fr: '',
                    stock: '',
                    unit: 'kg',
                    min_threshold: '10',
                    purchase_price: ''
                  });
                  setIngModalOpen(true);
                }}
                className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#2A1B3D] text-white text-xs font-extrabold shadow-md hover:bg-[#3D2957] transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t('add_ingredient')}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowStockDetails(false)}
                className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile Ingredient Cards */}
          <div className="md:hidden space-y-2.5">
            {paginatedIngredients.map((ing) => {
              const ingName =
                language === 'ar' ? ing.name_ar : language === 'fr' ? ing.name_fr : ing.name_en;
              const periodRow = summaryMap.get(ing.id);
              const usedInPeriod = periodRow?.used_today ?? ing.used_today ?? 0;
              const costToday =
                periodRow?.cost_today ?? usedInPeriod * (ing.purchase_price || 0);

              return (
                <div key={ing.id} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#2A1B3D] flex-shrink-0" />
                      <span className="font-extrabold text-sm text-[#2A1B3D] truncate">{ingName}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 bg-white border text-gray-600 rounded-md flex-shrink-0">
                        {ing.unit}
                      </span>
                    </div>
                    {ing.is_out_of_stock ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200 flex-shrink-0">
                        <AlertCircle className="w-3 h-3" />
                        <span>{t('out_of_stock')}</span>
                      </span>
                    ) : ing.is_low_stock ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-200 flex-shrink-0">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{t('low_stock')}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 flex-shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <span className="text-[10px] text-gray-400 block">{t('purchase_price')}</span>
                      <span className="font-black text-emerald-700">
                        {(ing.purchase_price || 0).toFixed(0)} {t('currency')} / {ing.unit}
                      </span>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <span className="text-[10px] text-gray-400 block">{t('stock_remaining')}</span>
                      <span className="font-black text-gray-900">
                        {formatQty(ing.stock)} {ing.unit}
                      </span>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <span className="text-[10px] text-gray-400 block">{t('consumed_in_period')}</span>
                      <span className="font-black text-blue-700">
                        {formatQty(usedInPeriod)} {ing.unit}
                      </span>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-slate-200">
                      <span className="text-[10px] text-gray-400 block">{t('total_cost_col')}</span>
                      <span className="font-black text-amber-700">
                        {Number(costToday).toFixed(0)} {t('currency')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      onClick={() => {
                        setTargetIng(ing);
                        setLogActionType('restock');
                        setLogQuantity('');
                        setLogModalOpen(true);
                      }}
                      className="flex-1 py-1.5 px-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>{t('restock')}</span>
                    </button>
                    <button
                      onClick={() => {
                        setTargetIng(ing);
                        setLogActionType('usage');
                        setLogQuantity('');
                        setLogModalOpen(true);
                      }}
                      className="flex-1 py-1.5 px-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 font-extrabold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <TrendingDown className="w-3.5 h-3.5" />
                      <span>{t('log_usage')}</span>
                    </button>
                    <button
                      onClick={() => {
                        setEditingIng(ing);
                        setIngForm(ing);
                        setIngModalOpen(true);
                      }}
                      className="p-1.5 rounded-xl bg-white border border-gray-200 text-gray-600 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deleteIngredient(ing.id)}
                      className="p-1.5 rounded-xl bg-white border border-rose-200 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-start text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3.5 text-start whitespace-nowrap">{t('ingredient_name')}</th>
                  <th className="p-3.5 text-start whitespace-nowrap">{t('purchase_price')}</th>
                  <th className="p-3.5 text-start whitespace-nowrap">{t('stock_remaining')}</th>
                  <th className="p-3.5 text-start whitespace-nowrap">{t('consumed_in_period')}</th>
                  <th className="p-3.5 text-start whitespace-nowrap">{t('total_cost_col')}</th>
                  <th className="p-3.5 text-start whitespace-nowrap">{t('status')}</th>
                  <th className="p-3.5 text-center whitespace-nowrap">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {paginatedIngredients.map((ing) => {
                  const ingName =
                    language === 'ar' ? ing.name_ar : language === 'fr' ? ing.name_fr : ing.name_en;
                  const periodRow = summaryMap.get(ing.id);
                  const usedInPeriod = periodRow?.used_today ?? ing.used_today ?? 0;
                  const costToday =
                    periodRow?.cost_today ?? usedInPeriod * (ing.purchase_price || 0);

                  return (
                    <tr key={ing.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="p-3.5 font-extrabold text-[#2A1B3D] whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#2A1B3D]" />
                          <span>{ingName}</span>
                          <span className="text-[10px] font-mono px-2 py-0.5 bg-gray-100 border text-gray-600 rounded-md">
                            {ing.unit}
                          </span>
                        </div>
                      </td>
                      <td className="p-3.5 font-bold text-gray-700 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl font-black">
                          {(ing.purchase_price || 0).toFixed(0)} {t('currency')} / {ing.unit}
                        </span>
                      </td>
                      <td className="p-3.5 font-extrabold text-gray-900 whitespace-nowrap">
                        {formatQty(ing.stock)} {ing.unit}
                      </td>
                      <td className="p-3.5 font-extrabold text-blue-700 whitespace-nowrap">
                        {formatQty(usedInPeriod)} {ing.unit}
                      </td>
                      <td className="p-3.5 font-black text-amber-700 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl">
                          {Number(costToday).toFixed(0)} {t('currency')}
                        </span>
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        {ing.is_out_of_stock ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                            <AlertCircle className="w-3 h-3" />
                            <span>{t('out_of_stock')}</span>
                          </span>
                        ) : ing.is_low_stock ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-200">
                            <AlertTriangle className="w-3 h-3" />
                            <span>{t('low_stock')}</span>
                          </span>
                        ) : (
                          <span
                            title={t('in_stock')}
                            aria-label={t('in_stock')}
                            className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => {
                              setTargetIng(ing);
                              setLogActionType('restock');
                              setLogQuantity('');
                              setLogModalOpen(true);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 font-extrabold text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <TrendingUp className="w-3.5 h-3.5" />
                            <span>{t('restock')}</span>
                          </button>

                          <button
                            onClick={() => {
                              setTargetIng(ing);
                              setLogActionType('usage');
                              setLogQuantity('');
                              setLogModalOpen(true);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 font-extrabold text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <TrendingDown className="w-3.5 h-3.5" />
                            <span>{t('log_usage')}</span>
                          </button>

                          <button
                            onClick={() => {
                              setEditingIng(ing);
                              setIngForm(ing);
                              setIngModalOpen(true);
                            }}
                            className="p-1.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-100 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => deleteIngredient(ing.id)}
                            className="p-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <PaginationBar page={page} totalPages={totalPages} onPageChange={setPage} t={t} />
        </div>
      )}

      {activeTab === 'recipes' && (
        <div className="order-3">
          <RecipesPanel
            t={t}
            language={language}
            dishes={dishes}
            categories={categories}
            ingredients={ingredients}
            selectedDishId={selectedDishId}
            setSelectedDishId={setSelectedDishId}
            dishRecipeData={dishRecipeData}
            addRecipeIngId={addRecipeIngId}
            setAddRecipeIngId={setAddRecipeIngId}
            addRecipeQty={addRecipeQty}
            setAddRecipeQty={setAddRecipeQty}
            onAddRecipeItem={handleAddRecipeItem}
            onRemoveRecipeItem={handleRemoveRecipeItem}
          />
        </div>
      )}

      <IngredientFormModal
        open={ingModalOpen}
        editingIng={editingIng}
        ingForm={ingForm}
        setIngForm={setIngForm}
        onClose={() => setIngModalOpen(false)}
        onSubmit={handleIngSave}
        t={t}
      />

      <IngredientLogModal
        open={logModalOpen}
        targetIng={targetIng}
        logActionType={logActionType}
        logQuantity={logQuantity}
        setLogQuantity={setLogQuantity}
        onClose={() => setLogModalOpen(false)}
        onSubmit={handleLogSubmit}
        language={language}
        formatQty={formatQty}
        t={t}
      />
    </div>
  );
};
