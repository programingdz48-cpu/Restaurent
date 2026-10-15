import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { 
  Boxes, 
  Plus, 
  Edit3, 
  Trash2, 
  X, 
  TrendingDown, 
  TrendingUp, 
  AlertTriangle, 
  DollarSign, 
  Search, 
  Utensils, 
  ArrowDownRight,
  Package,
  Layers,
  ChefHat,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const InventoryScreen = () => {
  const { 
    t, 
    language,
    dishes, 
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

  useEffect(() => {
    if (fetchInventoryData) fetchInventoryData();
  }, []);

  // Helper to format floating numbers to at most 2 decimal places without trailing floating-point noise
  const formatQty = (val) => {
    if (val === null || val === undefined || isNaN(val)) return '0';
    return Number(Number(val).toFixed(2)).toString();
  };

  const [activeTab, setActiveTab] = useState('stock'); // 'stock' | 'recipes'
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [ingModalOpen, setIngModalOpen] = useState(false);
  const [editingIng, setEditingIng] = useState(null);
  const [ingForm, setIngForm] = useState({
    name_ar: '', name_en: '', name_fr: '', stock: '', unit: 'kg', min_threshold: '10', purchase_price: ''
  });

  const [logModalOpen, setLogModalOpen] = useState(false);
  const [targetIng, setTargetIng] = useState(null);
  const [logActionType, setLogActionType] = useState('restock'); // 'restock' | 'usage'
  const [logQuantity, setLogQuantity] = useState('');

  // Recipe tab state
  const [selectedDishId, setSelectedDishId] = useState(dishes[0]?.id || null);
  const [dishRecipeData, setDishRecipeData] = useState(null);
  const [loadingRecipe, setLoadingRecipe] = useState(false);
  const [addRecipeIngId, setAddRecipeIngId] = useState('');
  const [addRecipeQty, setAddRecipeQty] = useState('');

  // Auto-sync selected dish when dishes load
  useEffect(() => {
    if (!selectedDishId && dishes.length > 0) {
      setSelectedDishId(dishes[0].id);
    }
  }, [dishes, selectedDishId]);

  // Load recipe when selected dish changes
  useEffect(() => {
    if (selectedDishId) {
      setLoadingRecipe(true);
      fetchDishRecipe(selectedDishId).then(data => {
        setDishRecipeData(data);
        setLoadingRecipe(false);
      });
    }
  }, [selectedDishId]);

  // Handle ingredient form submission
  const handleIngSave = (e) => {
    e.preventDefault();
    addOrUpdateIngredient({
      id: editingIng?.id,
      name_ar: ingForm.name_ar || ingForm.name_en || 'مادة جديدة',
      name_en: ingForm.name_en || ingForm.name_ar || 'New Ingredient',
      name_fr: ingForm.name_fr || ingForm.name_en || ingForm.name_ar || 'Nouvel Ingrédient',
      stock: Number(ingForm.stock || 0),
      unit: ingForm.unit || 'kg',
      min_threshold: Number(ingForm.min_threshold || 10),
      purchase_price: Number(ingForm.purchase_price || 0)
    });
    setIngModalOpen(false);
    setEditingIng(null);
  };

  // Handle Stock Action (Restock / Manual Usage)
  const handleLogSubmit = (e) => {
    e.preventDefault();
    if (!targetIng || !logQuantity || Number(logQuantity) <= 0) return;

    logIngredientAction(targetIng.id, logActionType, Number(logQuantity));
    setLogModalOpen(false);
    setTargetIng(null);
    setLogQuantity('');
  };

  // Handle Add Recipe Item to selected dish
  const handleAddRecipeItem = (e) => {
    e.preventDefault();
    if (!selectedDishId || !addRecipeIngId || !addRecipeQty || Number(addRecipeQty) <= 0) return;

    saveDishRecipeItem(selectedDishId, Number(addRecipeIngId), Number(addRecipeQty)).then(() => {
      fetchDishRecipe(selectedDishId).then(setDishRecipeData);
    });
    setAddRecipeIngId('');
    setAddRecipeQty('');
  };

  // Handle Remove Recipe Item from selected dish
  const handleRemoveRecipeItem = (ingId) => {
    if (!selectedDishId) return;
    deleteDishRecipeItem(selectedDishId, ingId).then(() => {
      fetchDishRecipe(selectedDishId).then(setDishRecipeData);
    });
  };

  // Filtered ingredients
  const filteredIngredients = ingredients.filter(ing => {
    const query = searchQuery.toLowerCase();
    return (
      (ing.name_ar && ing.name_ar.toLowerCase().includes(query)) ||
      (ing.name_en && ing.name_en.toLowerCase().includes(query)) ||
      (ing.name_fr && ing.name_fr.toLowerCase().includes(query))
    );
  });

  // Calculate Overall Daily Cost for Manager
  const totalDailyCost = dailySummary?.total_daily_cost || ingredients.reduce((sum, ing) => sum + (ing.cost_today || 0), 0);

  return (
    <div className="p-3 sm:p-6 space-y-5 sm:space-y-6">
      
      {/* Top Header Card */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-3xl border-2 border-slate-200 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-purple-50 text-[#2A1B3D] flex items-center justify-center border border-purple-200 shadow-xs">
            <Boxes className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-[#2A1B3D] tracking-tight">{t('inventory')}</h2>
            <p className="text-xs text-gray-500 font-medium leading-relaxed">
              تتبع أسعار الشراء للمواد، المتبقي بالمخزون، الاستهلاك اليومي والتكلفة الإجمالية (للمناجر فقط)
            </p>
          </div>
        </div>

        {/* Tab Selector Buttons */}
        <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
          <button
            onClick={() => setActiveTab('stock')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'stock' ? 'bg-[#2A1B3D] text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>{t('inventory_stock_tab')}</span>
          </button>
          <button
            onClick={() => setActiveTab('recipes')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'recipes' ? 'bg-[#2A1B3D] text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <ChefHat className="w-4 h-4" />
            <span>{t('recipes_tab')}</span>
          </button>
        </div>
      </div>

      {/* STATS SUMMARY BAR (END OF DAY COST & OVERVIEW FOR MANAGER) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Total Daily Inventory Cost Card */}
        <div className="bg-gradient-to-br from-[#2A1B3D] to-[#432A63] text-white p-5 rounded-3xl shadow-md space-y-2 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <DollarSign className="w-24 h-24" />
          </div>
          <p className="text-xs font-bold text-amber-300 tracking-wide uppercase">{t('total_daily_inventory_cost')}</p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black">{totalDailyCost.toFixed(2)}</span>
            <span className="text-xs font-extrabold text-amber-400">{t('currency')}</span>
          </div>
          <p className="text-[11px] text-gray-300 font-medium">تكلفة المواد الخام المستهلكة في مبيعات اليوم</p>
        </div>

        {/* Managed Ingredients Card */}
        <div className="bg-white p-5 rounded-3xl border-2 border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-500">{t('managed_ingredients')}</span>
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-black text-[#2A1B3D]">{ingredients.length}</span>
            <span className="text-xs font-bold text-gray-400 ms-1.5">مادة خام</span>
          </div>
        </div>

        {/* Items Used Today Card */}
        <div className="bg-white p-5 rounded-3xl border-2 border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-500">{t('ingredients_count')}</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
              <ArrowDownRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-black text-emerald-800">
              {dailySummary?.items_used_count || ingredients.filter(i => (i.used_today || 0) > 0).length}
            </span>
            <span className="text-xs font-bold text-gray-400 ms-1.5">مادة تم استخدامها اليوم</span>
          </div>
        </div>

        {/* Low Stock Warnings Card */}
        <div className="bg-white p-5 rounded-3xl border-2 border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-500">التنبيهات والمخزون المنخفض</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-2xl font-black text-amber-600">
              {ingredients.filter(i => i.is_low_stock || i.is_out_of_stock).length}
            </span>
            <span className="text-xs font-bold text-gray-500">مواد تحتاج التزويد</span>
          </div>
        </div>

      </div>

      {/* TAB 1: STOCK & DAILY CONSUMPTION */}
      {activeTab === 'stock' && (
        <div className="bg-white p-4 sm:p-6 rounded-3xl border-2 border-slate-200 shadow-xs space-y-4">
          
          {/* Header Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن مادة خام (بطاطا، طماطم...)..."
                className="w-full pl-9 rtl:pl-3 rtl:pr-9 pr-3 py-2.5 rounded-2xl border border-gray-200 bg-gray-50 text-xs font-semibold focus:outline-none focus:border-[#2A1B3D]"
              />
            </div>

            {/* Add New Ingredient Button */}
            <button
              onClick={() => {
                setEditingIng(null);
                setIngForm({ name_ar: '', name_en: '', name_fr: '', stock: '', unit: 'kg', min_threshold: '10', purchase_price: '' });
                setIngModalOpen(true);
              }}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#2A1B3D] text-white text-xs font-extrabold shadow-md hover:bg-[#3D2957] transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('add_ingredient')}</span>
            </button>
          </div>

          {/* INGREDIENTS TABLE */}
          <div className="overflow-x-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-left rtl:text-right text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3.5 whitespace-nowrap">{t('ingredient_name')}</th>
                  <th className="p-3.5 whitespace-nowrap">{t('purchase_price')}</th>
                  <th className="p-3.5 whitespace-nowrap">{t('stock_remaining')}</th>
                  <th className="p-3.5 whitespace-nowrap">{t('used_today')}</th>
                  <th className="p-3.5 whitespace-nowrap">{t('cost_today')}</th>
                  <th className="p-3.5 whitespace-nowrap">{t('status')}</th>
                  <th className="p-3.5 text-center whitespace-nowrap">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredIngredients.map((ing) => {
                  const ingName = language === 'ar' ? ing.name_ar : language === 'fr' ? ing.name_fr : ing.name_en;
                  const costToday = ing.cost_today || ((ing.used_today || 0) * (ing.purchase_price || 0));

                  return (
                    <tr key={ing.id} className="hover:bg-slate-50/70 transition-colors">
                      
                      {/* Name & Unit */}
                      <td className="p-3.5 font-extrabold text-[#2A1B3D] whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#2A1B3D]" />
                          <span>{ingName}</span>
                          <span className="text-[10px] font-mono px-2 py-0.5 bg-gray-100 border text-gray-600 rounded-md">
                            {ing.unit}
                          </span>
                        </div>
                      </td>

                      {/* Purchase Price */}
                      <td className="p-3.5 font-bold text-gray-700 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl font-black whitespace-nowrap">
                          {ing.purchase_price ? ing.purchase_price.toFixed(2) : '0.00'} {t('currency')} / {ing.unit}
                        </span>
                      </td>

                      {/* Stock Remaining */}
                      <td className="p-3.5 font-extrabold text-gray-900 whitespace-nowrap">
                        <span>{formatQty(ing.stock)} {ing.unit}</span>
                      </td>

                      {/* Used Today */}
                      <td className="p-3.5 font-extrabold text-blue-700 whitespace-nowrap">
                        <span>{formatQty(ing.used_today)} {ing.unit}</span>
                      </td>

                      {/* Cost Today (Used * Purchase Price) */}
                      <td className="p-3.5 font-black text-amber-700 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl whitespace-nowrap">
                          {costToday.toFixed(2)} {t('currency')}
                        </span>
                      </td>

                      {/* Status Badge */}
                      <td className="p-3.5 whitespace-nowrap">
                        {ing.is_out_of_stock ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200 whitespace-nowrap">
                            <AlertCircle className="w-3 h-3" />
                            <span>{t('out_of_stock')}</span>
                          </span>
                        ) : ing.is_low_stock ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap">
                            <AlertTriangle className="w-3 h-3" />
                            <span>{t('low_stock')}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{t('in_stock')}</span>
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Restock Button */}
                          <button
                            onClick={() => {
                              setTargetIng(ing);
                              setLogActionType('restock');
                              setLogQuantity('');
                              setLogModalOpen(true);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 font-extrabold text-[11px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            title={t('restock')}
                          >
                            <TrendingUp className="w-3.5 h-3.5" />
                            <span>{t('restock')}</span>
                          </button>

                          {/* Log Manual Usage Button */}
                          <button
                            onClick={() => {
                              setTargetIng(ing);
                              setLogActionType('usage');
                              setLogQuantity('');
                              setLogModalOpen(true);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 font-extrabold text-[11px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            title={t('log_usage')}
                          >
                            <TrendingDown className="w-3.5 h-3.5" />
                            <span>{t('log_usage')}</span>
                          </button>

                          {/* Edit */}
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

                          {/* Delete */}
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

        </div>
      )}

      {/* TAB 2: DISH RECIPES & INGREDIENT LINKAGE */}
      {activeTab === 'recipes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Left Column: Dish Selector */}
          <div className="bg-white p-5 rounded-3xl border-2 border-slate-200 shadow-xs space-y-3">
            <h3 className="font-black text-sm text-[#2A1B3D] flex items-center gap-2">
              <Utensils className="w-4 h-4 text-purple-700" />
              <span>اختر الطبق لربط مكوناته ووصفته</span>
            </h3>
            <p className="text-xs text-gray-500 font-medium leading-relaxed">
              عند اختيار طبق وإضافة مكوناته، سيقوم النظام بحساب التكلفة التقديرية للطبق وتخصيم المكونات تلقائياً عند بيعه!
            </p>

            <div className="space-y-2 mt-3 max-h-[500px] overflow-y-auto pr-1">
              {dishes.map((dish) => {
                const isSelected = selectedDishId === dish.id;
                const dishName = language === 'ar' ? dish.name_ar : language === 'fr' ? dish.name_fr : dish.name_en;

                return (
                  <button
                    key={dish.id}
                    onClick={() => setSelectedDishId(dish.id)}
                    className={`w-full flex items-center gap-3 p-3 rounded-2xl border-2 text-start transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#2A1B3D] bg-[#2A1B3D]/5 shadow-xs'
                        : 'border-slate-100 bg-slate-50 hover:bg-slate-100/70'
                    }`}
                  >
                    <img
                      src={dish.image_url}
                      alt=""
                      className="w-11 h-11 rounded-xl object-cover bg-gray-200 border"
                      onError={(e) => { e.target.onerror = null; e.target.src = '/images/beef_steak.png'; }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-extrabold text-xs text-[#2A1B3D] truncate">{dishName}</p>
                      <p className="text-[11px] font-black text-emerald-700">{dish.price.toFixed(2)} {t('currency')}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Selected Dish Recipe Details & Add Ingredient Form */}
          <div className="lg:col-span-2 bg-white p-5 sm:p-6 rounded-3xl border-2 border-slate-200 shadow-xs space-y-6">
            
            {dishRecipeData ? (
              <>
                {/* Header Card for Selected Dish */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-gradient-to-r from-slate-50 to-purple-50/50 border border-slate-200">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#2A1B3D] text-white flex items-center justify-center font-black">
                      <ChefHat className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-black text-base text-[#2A1B3D]">
                        {language === 'ar' ? dishRecipeData.dish_name_ar : dishRecipeData.dish_name_en}
                      </h3>
                      <p className="text-xs text-gray-500 font-bold">وصفة الطبق وحساب تكلفة المكونات للحصة الواحدة</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-end">
                      <p className="text-[10px] text-gray-500 font-bold">{t('sale_price')}</p>
                      <p className="text-sm font-black text-[#2A1B3D]">{dishRecipeData.dish_price.toFixed(2)} {t('currency')}</p>
                    </div>
                    <div className="text-end border-s border-gray-200 ps-3">
                      <p className="text-[10px] text-gray-500 font-bold">{t('estimated_cost_per_dish')}</p>
                      <p className="text-sm font-black text-amber-700">{dishRecipeData.estimated_cost.toFixed(2)} {t('currency')}</p>
                    </div>
                    <div className="text-end border-s border-gray-200 ps-3">
                      <p className="text-[10px] text-gray-500 font-bold">{t('profit_margin')}</p>
                      <p className="text-sm font-black text-emerald-700">{dishRecipeData.margin.toFixed(2)} {t('currency')}</p>
                    </div>
                  </div>
                </div>

                {/* Ingredients Included in Recipe */}
                <div className="space-y-3">
                  <h4 className="font-extrabold text-xs text-gray-700 uppercase tracking-wide">المكونات في الوصفة للحصة الواحدة</h4>
                  
                  {dishRecipeData.recipes && dishRecipeData.recipes.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {dishRecipeData.recipes.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs">
                          <div>
                            <p className="font-extrabold text-xs text-[#2A1B3D]">
                              {language === 'ar' ? item.name_ar : item.name_en}
                            </p>
                            <p className="text-[11px] text-gray-500 font-bold mt-0.5">
                              الكمية: <span className="text-blue-700 font-black">{item.quantity} {item.unit}</span>
                            </p>
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="text-end">
                              <p className="text-[10px] text-gray-400 font-bold">التكلفة</p>
                              <p className="text-xs font-black text-amber-700">{item.cost_per_serving?.toFixed(2)} {t('currency')}</p>
                            </div>
                            <button
                              onClick={() => handleRemoveRecipeItem(item.ingredient_id)}
                              className="p-1.5 rounded-xl hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                              title="حذف من الوصفة"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-6 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-300">
                      <p className="text-xs text-gray-500 font-bold">لا توجد مكونات مرتبطة بهدا الطبق بعد. أضف مكونات من النموذج أسفله!</p>
                    </div>
                  )}
                </div>

                {/* Add Ingredient to Dish Form */}
                <form onSubmit={handleAddRecipeItem} className="p-4 rounded-2xl bg-[#2A1B3D]/5 border border-[#2A1B3D]/20 space-y-3">
                  <h4 className="font-black text-xs text-[#2A1B3D]">{t('add_recipe_item')}</h4>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-gray-600 mb-1">المادة الخام</label>
                      <select
                        required
                        value={addRecipeIngId}
                        onChange={(e) => setAddRecipeIngId(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-gray-200 bg-white font-semibold text-xs focus:outline-none"
                      >
                        <option value="">-- اختر مادة من المخزون --</option>
                        {ingredients.map(ing => (
                          <option key={ing.id} value={ing.id}>
                            {language === 'ar' ? ing.name_ar : ing.name_en} ({ing.unit}) - {ing.purchase_price} دج/{ing.unit}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 mb-1">الكمية لكل وجبة</label>
                      <input
                        type="number"
                        step="0.001"
                        required
                        placeholder="مثال: 0.25 (كغ)"
                        value={addRecipeQty}
                        onChange={(e) => setAddRecipeQty(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-gray-200 bg-white font-semibold text-xs focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-[#2A1B3D] text-white text-xs font-black hover:bg-[#3D2957] transition-all cursor-pointer"
                  >
                    حفظ المكون في الوصفة
                  </button>
                </form>
              </>
            ) : (
              <div className="p-12 text-center text-gray-400 font-bold text-xs">
                يرجى اختيار طبق من القائمة لعرض وإدارة الوصفة.
              </div>
            )}

          </div>

        </div>
      )}

      {/* CREATE / EDIT INGREDIENT MODAL */}
      <AnimatePresence>
        {ingModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-black text-base text-[#2A1B3D]">
                  {editingIng ? t('edit_ingredient') : t('add_ingredient')}
                </h3>
                <button onClick={() => setIngModalOpen(false)} className="p-1 rounded-full hover:bg-gray-100 text-gray-400">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleIngSave} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">اسم المادة بالعربية (مثلا: بطاطا)</label>
                  <input
                    type="text"
                    required
                    value={ingForm.name_ar}
                    onChange={(e) => setIngForm({ ...ingForm, name_ar: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold focus:outline-none focus:border-[#2A1B3D]"
                    placeholder="مثال: بطاطا طازجة"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">اسم بالإنجليزي</label>
                    <input
                      type="text"
                      value={ingForm.name_en}
                      onChange={(e) => setIngForm({ ...ingForm, name_en: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold focus:outline-none"
                      placeholder="e.g. Potato"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">اسم بالفرنسي</label>
                    <input
                      type="text"
                      value={ingForm.name_fr}
                      onChange={(e) => setIngForm({ ...ingForm, name_fr: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold focus:outline-none"
                      placeholder="ex. Pomme de Terre"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">{t('purchase_price')} ({t('currency')})</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={ingForm.purchase_price}
                      onChange={(e) => setIngForm({ ...ingForm, purchase_price: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold"
                      placeholder="مثال: 70.00 دج"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">{t('unit')}</label>
                    <select
                      value={ingForm.unit}
                      onChange={(e) => setIngForm({ ...ingForm, unit: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold"
                    >
                      <option value="kg">كيلوغرام (kg)</option>
                      <option value="g">غرام (g)</option>
                      <option value="L">لتر (L)</option>
                      <option value="ml">مليلتر (ml)</option>
                      <option value="pcs">قطعة / وحدة (pcs)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">المخزون الحالي</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={ingForm.stock}
                      onChange={(e) => setIngForm({ ...ingForm, stock: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold"
                      placeholder="150"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">{t('min_threshold')}</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={ingForm.min_threshold}
                      onChange={(e) => setIngForm({ ...ingForm, min_threshold: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold"
                      placeholder="20"
                    />
                  </div>
                </div>

                <div className="flex gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setIngModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border font-bold text-gray-600 hover:bg-gray-50"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-xl bg-[#2A1B3D] text-white font-extrabold shadow-md hover:bg-[#3D2957]"
                  >
                    {t('confirm')}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* RESTOCK / MANUAL LOG USAGE MODAL */}
      <AnimatePresence>
        {logModalOpen && targetIng && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-black text-base text-[#2A1B3D]">
                  {logActionType === 'restock' ? 'تزويد المخزون (+)' : 'تسجيل استهلاك يدوي (-)'}
                </h3>
                <button onClick={() => setLogModalOpen(false)} className="p-1 rounded-full hover:bg-gray-100 text-gray-400">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700">
                <p>المادة: <span className="text-[#2A1B3D] font-black">{language === 'ar' ? targetIng.name_ar : targetIng.name_en}</span></p>
                <p>المتبقي الحالي: <span className="text-emerald-700 font-black">{formatQty(targetIng.stock)} {targetIng.unit}</span></p>
                <p>سعر الشراء: <span className="text-amber-700 font-black">{targetIng.purchase_price ? targetIng.purchase_price.toFixed(2) : '0.00'} دج/{targetIng.unit}</span></p>
              </div>

              <form onSubmit={handleLogSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    {logActionType === 'restock' ? `الكمية المشتراة المضافة (${targetIng.unit})` : `الكمية المستهلكة (${targetIng.unit})`}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    autoFocus
                    placeholder="مثال: 50"
                    value={logQuantity}
                    onChange={(e) => setLogQuantity(e.target.value)}
                    className="w-full p-3 rounded-xl border border-gray-200 font-bold bg-gray-50 text-sm focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setLogModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border font-bold text-gray-600 hover:bg-gray-50"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    className={`flex-1 py-2.5 rounded-xl text-white font-extrabold shadow-md ${
                      logActionType === 'restock' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {logActionType === 'restock' ? 'إضافة للمخزون' : 'خصم الاستهلاك'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
