import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { 
  Plus, 
  Edit3, 
  Trash2, 
  X,
  Flame,
  Upload,
  FolderPlus,
  AlertTriangle,
  Printer,
  Wifi,
  Check,
  RefreshCw,
  Wine,
  Utensils,
  Layers,
  Settings as SettingsIcon,
  HelpCircle,
  Network,
  Save,
  CheckCircle2,
  Sliders,
  ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const ManagerDashboard = ({ defaultTab = 'overview' }) => {
  const { 
    t, 
    language,
    reports, 
    dishes, 
    categories, 
    addCategory,
    addOrUpdateDish, 
    deleteDish,
    settings,
    saveSettings,
    testKitchenPrinter,
    updateCategory
  } = useApp();

  const [activeTab, setActiveTab] = useState(defaultTab);
  
  // Sync internal tab when sidebar selection changes
  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  // Settings State for Kitchen Printer
  const [printerIp, setPrinterIp] = useState(settings?.kitchen_printer_ip || '192.168.123.100');
  const [printerPort, setPrinterPort] = useState(settings?.kitchen_printer_port || '9100');
  const [printerEnabled, setPrinterEnabled] = useState(settings?.kitchen_printer_enabled !== 'false');
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // Sync when settings are loaded from backend
  useEffect(() => {
    if (settings) {
      if (settings.kitchen_printer_ip) setPrinterIp(settings.kitchen_printer_ip);
      if (settings.kitchen_printer_port) setPrinterPort(settings.kitchen_printer_port);
      if (settings.kitchen_printer_enabled !== undefined) {
        setPrinterEnabled(settings.kitchen_printer_enabled !== 'false');
      }
    }
  }, [settings]);

  // Modals state
  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingDishId, setDeletingDishId] = useState(null);

  const [editingDish, setEditingDish] = useState(null);
  const [dishForm, setDishForm] = useState({
    name_en: '', name_ar: '', name_fr: '', price: '', category_id: 1, image_url: '', station: ''
  });

  const [categoryForm, setCategoryForm] = useState({
    name_en: '', name_ar: '', name_fr: '', station: 'kitchen'
  });

  const [imagePreview, setImagePreview] = useState(null);

  // File Upload Reader Handler
  const handleImageFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
        setDishForm(prev => ({ ...prev, image_url: reader.result }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCategorySave = (e) => {
    e.preventDefault();
    addCategory({
      name_en: categoryForm.name_en || categoryForm.name_ar || 'New Category',
      name_ar: categoryForm.name_ar || categoryForm.name_en || 'قائمة جديدة',
      name_fr: categoryForm.name_fr || categoryForm.name_en || 'Nouvelle Catégorie',
      station: categoryForm.station || 'kitchen'
    });
    setCategoryModalOpen(false);
    setCategoryForm({ name_en: '', name_ar: '', name_fr: '', station: 'kitchen' });
  };

  const handleDishSave = (e) => {
    e.preventDefault();
    addOrUpdateDish({
      ...dishForm,
      id: editingDish?.id,
      name_en: dishForm.name_en || dishForm.name_ar || 'New Dish',
      name_ar: dishForm.name_ar || dishForm.name_en || 'طبق جديد',
      name_fr: dishForm.name_fr || dishForm.name_en || 'Nouveau Plat',
      price: Number(dishForm.price || 0),
      category_id: Number(dishForm.category_id || categories[0]?.id || 1),
      image_url: dishForm.image_url || '/images/beef_steak.png',
      station: dishForm.station || null,
      is_available: true
    });
    setDishModalOpen(false);
    setEditingDish(null);
    setImagePreview(null);
  };

  const handleDeleteRequest = (dishId) => {
    setDeletingDishId(dishId);
    setDeleteConfirmOpen(true);
  };

  const handleDeleteConfirm = () => {
    if (deletingDishId) {
      deleteDish(deletingDishId);
    }
    setDeleteConfirmOpen(false);
    setDeletingDishId(null);
  };

  const handleSavePrinterSettings = async (e) => {
    if (e) e.preventDefault();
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

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
      
      {/* Top Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border-2 border-slate-200 shadow-sm">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-[#2A1B3D] tracking-tight">
            {activeTab === 'settings' 
              ? (t('printer_settings') || 'إعدادات الطابعات وتوزيع الطلبات') 
              : `${t('menu')} & ${t('analytics')}`}
          </h2>
          <p className="text-xs text-gray-500 font-medium">
            {activeTab === 'settings'
              ? (language === 'ar' 
                  ? 'ضبط عنوان IP لطابعة المطبخ (RJ45) وفصل وجبات الطهي عن طلبات البار والمشروبات' 
                  : 'Manage Kitchen LAN printer IP (192.168.123.100) and Kitchen vs Bar station routing')
              : 'Manage restaurant dishes, categories, and best-selling dish reports'}
          </p>
        </div>

        {/* Tab Navigation Buttons */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'overview' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {t('analytics')}
          </button>
          <button
            onClick={() => setActiveTab('menu')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'menu' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {t('menu')}
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'settings' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <SettingsIcon className="w-3.5 h-3.5" />
            <span>{t('printer_settings') || 'الطابعات'}</span>
          </button>
        </div>
      </div>

      {/* FINANCIAL REPORTS TAB - BEST SELLING DISHES ONLY */}
      {activeTab === 'overview' && (
        <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-2 border-slate-200 shadow-sm space-y-6">
          <div className="flex items-center gap-3 border-b-2 border-slate-100 pb-4">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-base sm:text-lg text-[#2A1B3D]">{t('best_sellers')}</h3>
              <p className="text-xs text-gray-500 font-medium">Most ordered dishes in the restaurant</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {reports?.best_sellers?.map((dish, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border-2 border-slate-200 shadow-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[#2A1B3D] text-white font-black text-sm flex items-center justify-center shadow-xs">
                    #{idx + 1}
                  </span>
                  <div>
                    <h4 className="font-black text-sm text-[#2A1B3D]">
                      {language === 'ar' ? dish.name_ar : dish.name_en}
                    </h4>
                    <span className="text-[11px] text-gray-500 font-bold">Rank #{idx + 1} Best Seller</span>
                  </div>
                </div>
                <span className="text-xs font-black text-emerald-800 bg-emerald-100 border border-emerald-300 px-3 py-1 rounded-xl">
                  {dish.quantity} Sold
                </span>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* MENU CRUD TAB */}
      {activeTab === 'menu' && (
        <div className="bg-white rounded-2xl sm:rounded-3xl border-2 border-slate-200 p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b">
            <h3 className="font-extrabold text-lg text-[#2A1B3D]">{t('menu')}</h3>
            
            {/* Action Buttons for Adding Categories & Dishes */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setCategoryForm({ name_en: '', name_ar: '', name_fr: '', station: 'kitchen' });
                  setCategoryModalOpen(true);
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-100 text-gray-800 border border-gray-200 font-extrabold text-xs hover:bg-gray-200 transition-all cursor-pointer"
              >
                <FolderPlus className="w-4 h-4 text-[#2A1B3D]" />
                <span>{t('add_category')}</span>
              </button>

              <button
                onClick={() => {
                  setEditingDish(null);
                  setDishForm({ 
                    name_en: '', 
                    name_ar: '', 
                    name_fr: '', 
                    price: '', 
                    category_id: categories[0]?.id || 1, 
                    image_url: '',
                    station: '' 
                  });
                  setImagePreview(null);
                  setDishModalOpen(true);
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2A1B3D] text-white font-extrabold text-xs shadow-md hover:bg-[#3D2957] transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t('add_dish')}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left rtl:text-right text-xs">
              <thead className="bg-[#F8F9FA] text-gray-500 font-bold border-b">
                <tr>
                  <th className="p-3">{t('dish_name')}</th>
                  <th className="p-3">{t('category')}</th>
                  <th className="p-3">{t('station') || 'الجهة'}</th>
                  <th className="p-3">{t('price')}</th>
                  <th className="p-3">{t('status')}</th>
                  <th className="p-3">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {dishes.map((dish) => {
                  const cat = categories.find(c => c.id === dish.category_id);
                  const catName = cat ? (language === 'ar' ? cat.name_ar : language === 'fr' ? cat.name_fr : cat.name_en) : `Category #${dish.category_id}`;
                  const dishName = language === 'ar' ? dish.name_ar : language === 'fr' ? dish.name_fr : dish.name_en;
                  const effectiveStation = dish.station || (cat?.station || 'kitchen');

                  return (
                    <tr key={dish.id} className="hover:bg-gray-50/50">
                      <td className="p-3 flex items-center gap-3 font-bold text-[#2A1B3D]">
                        <img
                          src={dish.image_url}
                          alt=""
                          className="w-10 h-10 rounded-lg object-cover bg-gray-100"
                          onError={(e) => { e.target.onerror = null; e.target.src = '/images/beef_steak.png'; }}
                        />
                        <span>{dishName}</span>
                      </td>
                      <td className="p-3 font-semibold text-gray-600">{catName}</td>
                      <td className="p-3">
                        <span className={`px-2.5 py-1 rounded-xl text-[10px] font-black inline-flex items-center gap-1 border ${
                          effectiveStation === 'bar'
                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}>
                          {effectiveStation === 'bar' ? '🍸 البار' : '🍳 المطبخ'}
                        </span>
                      </td>
                      <td className="p-3 font-extrabold text-[#2A1B3D]">{dish.price.toFixed(2)} {t('currency')}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          dish.is_available ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {dish.is_available ? t('available') : t('unavailable')}
                        </span>
                      </td>
                      <td className="p-3 flex items-center gap-2">
                        <button
                          onClick={() => {
                            setEditingDish(dish);
                            setDishForm({
                              ...dish,
                              station: dish.station || ''
                            });
                            setImagePreview(dish.image_url);
                            setDishModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg border text-gray-600 hover:bg-gray-100 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteRequest(dish.id)}
                          className="p-1.5 rounded-lg border text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PRINTERS & STATIONS SETTINGS TAB */}
      {activeTab === 'settings' && (
        <div className="space-y-6">

          {/* TOP DUAL CARDS: KITCHEN LAN PRINTER VS CASHIER USB PRINTER */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

            {/* CARD 1: KITCHEN LAN PRINTER (RJ45 / TCP Socket 9100) */}
            <div className="lg:col-span-7 bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
              
              {/* Header with Network Badge */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-md shadow-amber-500/20">
                    <Printer className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-black text-base sm:text-lg text-[#2A1B3D]">
                      {t('kitchen_printer') || 'طابعة المطبخ (LAN / RJ45)'}
                    </h3>
                    <p className="text-xs text-gray-500 font-medium">
                      ESC/POS Network Socket (Direct RAW TCP)
                    </p>
                  </div>
                </div>

                <span className={`px-3 py-1 rounded-xl text-xs font-black border ${
                  printerEnabled 
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                    : 'bg-slate-100 text-slate-500 border-slate-200'
                }`}>
                  {printerEnabled ? '🟢 مفعلة' : '⚪ متوقفة'}
                </span>
              </div>

              {/* Form Settings */}
              <form onSubmit={handleSavePrinterSettings} className="space-y-4">
                
                {/* IP Address Field */}
                <div>
                  <label className="block text-xs font-black text-slate-700 mb-1.5 flex items-center gap-1.5">
                    <Network className="w-4 h-4 text-amber-600" />
                    <span>{t('printer_ip') || 'عنوان الآي بي الخاص بالطابعة (IP)'}</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={printerIp}
                      onChange={(e) => setPrinterIp(e.target.value)}
                      placeholder="192.168.123.100"
                      className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-slate-200 font-mono font-bold text-sm text-[#2A1B3D] bg-slate-50 focus:bg-white focus:border-[#2A1B3D] focus:outline-none transition-all"
                    />
                    <span className="absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                      LAN RJ45
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1 font-medium">
                    {language === 'ar' 
                      ? 'الآي بي الافتراضي لطابعة المطبخ هو 192.168.123.100. يمكنك تغييره هنا في أي وقت وحفظه.' 
                      : 'Default IP is 192.168.123.100. You can change it anytime to match your network router.'}
                  </p>
                </div>

                {/* Port & Auto-Print Toggle */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-black text-slate-700 mb-1.5">
                      {t('printer_port') || 'المنفذ (Port)'}
                    </label>
                    <input
                      type="text"
                      required
                      value={printerPort}
                      onChange={(e) => setPrinterPort(e.target.value)}
                      placeholder="9100"
                      className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-slate-200 font-mono font-bold text-sm text-[#2A1B3D] bg-slate-50 focus:bg-white focus:border-[#2A1B3D] focus:outline-none transition-all"
                    />
                    <span className="text-[10px] text-gray-400 font-medium">المنفذ الحراري الافتراضي: 9100</span>
                  </div>

                  <div className="flex flex-col justify-center">
                    <label className="text-xs font-black text-slate-700 mb-1.5">
                      حالة الطباعة التلقائية
                    </label>
                    <label className="flex items-center gap-2.5 p-2 rounded-2xl border-2 border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer select-none transition-all">
                      <input
                        type="checkbox"
                        checked={printerEnabled}
                        onChange={(e) => setPrinterEnabled(e.target.checked)}
                        className="w-4 h-4 rounded text-amber-600 focus:ring-0 cursor-pointer"
                      />
                      <span className="text-xs font-extrabold text-slate-800">
                        {t('enable_kitchen_printer') || 'تفعيل الطباعة في المطبخ'}
                      </span>
                    </label>
                  </div>
                </div>

                {/* Test Result Alert Banner */}
                {testResult && (
                  <motion.div
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-3.5 rounded-2xl border text-xs font-bold leading-relaxed flex items-start gap-2.5 ${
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
                    <div>
                      <span className="font-extrabold block">
                        {testResult.success 
                          ? '✅ نجحت تجربة الاتصال بالطابعة!' 
                          : '❌ تعذر الاتصال بطابعة المطبخ!'}
                      </span>
                      <span className="font-medium text-[11px]">
                        {testResult.message}
                      </span>
                    </div>
                  </motion.div>
                )}

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleTestKitchenPrinter}
                    disabled={isTesting}
                    className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs shadow-md shadow-amber-500/20 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isTesting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Printer className="w-4 h-4" />
                    )}
                    <span>{isTesting ? (t('testing') || 'جارٍ الاختبار...') : (t('test_print') || 'تجربة طباعة تذكرة تجريبية')}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={isSaving}
                    className="flex items-center justify-center gap-2 py-3 px-6 rounded-2xl bg-[#2A1B3D] hover:bg-[#3D2957] text-white font-black text-xs shadow-md shadow-[#2A1B3D]/20 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSaving ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    <span>{isSaving ? 'جارٍ الحفظ...' : (t('save_settings') || 'حفظ الإعدادات')}</span>
                  </button>
                </div>
              </form>

            </div>

            {/* CARD 2: CASHIER & BAR USB PRINTER EXPLANATION */}
            <div className="lg:col-span-5 bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                  <div className="w-11 h-11 rounded-2xl bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-600/20">
                    <Wine className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-black text-base sm:text-lg text-[#2A1B3D]">
                      {t('cashier_printer') || 'طابعة الكاشير والبار (USB)'}
                    </h3>
                    <p className="text-xs text-gray-500 font-medium">
                      Direct Local Thermal USB Driver
                    </p>
                  </div>
                </div>

                <div className="space-y-3 mt-4 text-xs font-semibold text-slate-600 leading-relaxed">
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="font-black text-slate-800 block text-xs">
                      🔌 طريقة التوصيل:
                    </span>
                    <p className="text-[11px] text-slate-600 font-medium">
                      موصولة مباشرة بحاسوب الكاشير عبر كابل USB الحراري.
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-purple-50 border border-purple-200 space-y-1">
                    <span className="font-black text-purple-900 block text-xs">
                      🧾 ماذا تطبع هذه الطابعة؟
                    </span>
                    <p className="text-[11px] text-purple-800 font-medium">
                      1. الفاتورة الشاملة لحساب الزبون (إيصال الحساب).<br/>
                      2. تذكرة المشروبات والفواكه (البار مان) المحضرة عند الكاشير.
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 space-y-1">
                    <span className="font-black text-amber-900 block text-xs">
                      ⚡ التحكم بالطباعة:
                    </span>
                    <p className="text-[11px] text-amber-800 font-medium">
                      تطبع تلقائياً فور تأكيد الطلب، أو يدوياً عبر زر "طباعة الفاتورة" من شاشة الـ POS.
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-100 border border-slate-200 text-center">
                <span className="text-[11px] font-black text-slate-600">
                  ⚡ سرعة فائقة: الطباعة تعمل في الخلفية دون أي بطء في الشاشة.
                </span>
              </div>
            </div>

          </div>

          {/* CARD 3: STATIONS ROUTING TABLE (KITCHEN VS BAR) */}
          <div className="bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#2A1B3D] text-white flex items-center justify-center shadow-md">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base sm:text-lg text-[#2A1B3D]">
                    {t('station_routing') || 'توزيع الأقسام (المطبخ 👨‍🍳 مقابل البار 🍸)'}
                  </h3>
                  <p className="text-xs text-gray-500 font-medium">
                    {t('station_desc') || 'فصل وجبات المطبخ لتطبع على طابعة المطبخ (192.168.123.100)، والمشروبات للبار.'}
                  </p>
                </div>
              </div>

              <span className="text-xs font-extrabold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200 self-start sm:self-auto">
                {categories.length} تصنيفات نشطة
              </span>
            </div>

            {/* Explanatory Banner */}
            <div className="p-3 rounded-2xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-900 flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-blue-600 flex-shrink-0" />
              <span>
                {language === 'ar'
                  ? 'بضغطة زر واحدة يمكنك تحويل أي تصنيف بين المطبخ والبار. الطلبات تُفرز آلياً عند خروج التذاكر.'
                  : 'Toggle any category between Kitchen and Bar. Tickets are split and dispatched automatically upon ordering.'}
              </span>
            </div>

            {/* Categories Table with Station Switches */}
            <div className="overflow-x-auto">
              <table className="w-full text-left rtl:text-right text-xs">
                <thead className="bg-[#F8F9FA] text-gray-500 font-bold border-b">
                  <tr>
                    <th className="p-3.5">التصنيف (Category)</th>
                    <th className="p-3.5">عدد الأطباق</th>
                    <th className="p-3.5">الوجهة والطباعة</th>
                    <th className="p-3.5 text-center">التبديل الفوري</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {categories.map((cat) => {
                    const currentStation = cat.station || 'kitchen';
                    const dishCount = dishes.filter(d => d.category_id === cat.id).length;
                    const catName = language === 'ar' ? cat.name_ar : language === 'fr' ? cat.name_fr : cat.name_en;

                    return (
                      <tr key={cat.id} className="hover:bg-slate-50/70 transition-all">
                        <td className="p-3.5">
                          <span className="font-black text-sm text-[#2A1B3D] block">
                            {catName}
                          </span>
                          <span className="text-[11px] text-gray-400 font-medium">
                            {cat.name_en} • {cat.name_fr}
                          </span>
                        </td>
                        <td className="p-3.5">
                          <span className="px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-200 font-black text-slate-700 text-xs">
                            {dishCount} أطباق
                          </span>
                        </td>
                        <td className="p-3.5">
                          {currentStation === 'bar' ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-purple-100 text-purple-800 border border-purple-300 font-black text-xs">
                              <Wine className="w-3.5 h-3.5 text-purple-600" />
                              <span>البار والمشروبات 🍸 (طابعة الكاشير)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-100 text-amber-800 border border-amber-300 font-black text-xs">
                              <Utensils className="w-3.5 h-3.5 text-amber-600" />
                              <span>المطبخ 👨‍🍳 (طابعة LAN {printerIp})</span>
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-center">
                          {/* Segmented Switcher */}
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
                              <span>{t('station_kitchen') || 'المطبخ'}</span>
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
                              <span>{t('station_bar') || 'البار'}</span>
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
      )}

      {/* ADD NEW CATEGORY MODAL (3 Languages + Station) */}
      <AnimatePresence>
        {categoryModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-extrabold text-base text-[#2A1B3D]">
                  {t('add_category')}
                </h3>
                <button onClick={() => setCategoryModalOpen(false)} className="text-gray-400 hover:text-gray-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCategorySave} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('category_name_ar')}</label>
                  <input
                    type="text"
                    required
                    value={categoryForm.name_ar}
                    onChange={(e) => setCategoryForm({ ...categoryForm, name_ar: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                    placeholder="مثال: مشروبات وبار"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('category_name_en')}</label>
                  <input
                    type="text"
                    required
                    value={categoryForm.name_en}
                    onChange={(e) => setCategoryForm({ ...categoryForm, name_en: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                    placeholder="e.g. Drinks & Bar"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('category_name_fr')}</label>
                  <input
                    type="text"
                    required
                    value={categoryForm.name_fr}
                    onChange={(e) => setCategoryForm({ ...categoryForm, name_fr: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                    placeholder="e.g. Boissons"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">الوجهة (Station)</label>
                  <select
                    value={categoryForm.station}
                    onChange={(e) => setCategoryForm({ ...categoryForm, station: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50"
                  >
                    <option value="kitchen">🍳 طابعة المطبخ (Kitchen)</option>
                    <option value="bar">🍸 البار والكاشير (Bar / Drinks)</option>
                  </select>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCategoryModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border text-xs font-bold text-gray-600 cursor-pointer"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-xl bg-[#2A1B3D] text-white text-xs font-extrabold shadow-md hover:bg-[#3D2957] cursor-pointer"
                  >
                    {t('confirm')}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ADD / EDIT DISH MODAL (With Station Option) */}
      <AnimatePresence>
        {dishModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-extrabold text-base text-[#2A1B3D]">
                  {editingDish ? t('edit_dish') : t('add_dish')}
                </h3>
                <button onClick={() => setDishModalOpen(false)} className="text-gray-400 hover:text-gray-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleDishSave} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('dish_name_ar')}</label>
                  <input
                    type="text"
                    required
                    value={dishForm.name_ar}
                    onChange={(e) => setDishForm({ ...dishForm, name_ar: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                    placeholder="مثال: عصير برتقال طبيعي"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('dish_name_en')}</label>
                  <input
                    type="text"
                    required
                    value={dishForm.name_en}
                    onChange={(e) => setDishForm({ ...dishForm, name_en: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                    placeholder="e.g. Fresh Orange Juice"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('dish_name_fr')}</label>
                  <input
                    type="text"
                    required
                    value={dishForm.name_fr}
                    onChange={(e) => setDishForm({ ...dishForm, name_fr: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                    placeholder="ex. Jus d'Orange Frais"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-gray-600 mb-1">{t('price')} ({t('currency')})</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={dishForm.price}
                      onChange={(e) => setDishForm({ ...dishForm, price: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50"
                      placeholder="12.00"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-600 mb-1">{t('category')}</label>
                    <select
                      value={dishForm.category_id}
                      onChange={(e) => setDishForm({ ...dishForm, category_id: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50"
                    >
                      {categories.map(c => (
                        <option key={c.id} value={c.id}>{language === 'ar' ? c.name_ar : c.name_en}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">الوجهة والطباعة (Station)</label>
                  <select
                    value={dishForm.station || ''}
                    onChange={(e) => setDishForm({ ...dishForm, station: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50"
                  >
                    <option value="">🔄 افتراضي (حسب القسم المختار)</option>
                    <option value="kitchen">🍳 طابعة المطبخ (Kitchen LAN)</option>
                    <option value="bar">🍸 البار والمشروبات (Bar / Cashier)</option>
                  </select>
                </div>

                {/* Dish Image File Upload Button */}
                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('upload_image')}</label>
                  <div className="flex items-center gap-3">
                    <label className="flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-gray-300 bg-gray-50 hover:bg-gray-100 cursor-pointer transition-all">
                      <Upload className="w-4 h-4 text-[#2A1B3D]" />
                      <span className="font-extrabold text-xs text-[#2A1B3D]">{t('choose_file')}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageFileChange}
                        className="hidden"
                      />
                    </label>

                    {(imagePreview || dishForm.image_url) && (
                      <img
                        src={imagePreview || dishForm.image_url}
                        alt="Preview"
                        className="w-12 h-12 rounded-xl object-cover border"
                        onError={(e) => { e.target.onerror = null; e.target.src = '/images/beef_steak.png'; }}
                      />
                    )}
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDishModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border text-xs font-bold text-gray-600 cursor-pointer"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-xl bg-[#2A1B3D] text-white text-xs font-extrabold shadow-md hover:bg-[#3D2957] cursor-pointer"
                  >
                    {t('confirm')}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CONFIRM DELETE MODAL */}
      <AnimatePresence>
        {deleteConfirmOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-base text-[#2A1B3D]">{t('confirm_delete_title')}</h3>
              </div>
              
              <p className="text-xs text-gray-600 font-medium leading-relaxed">
                {t('confirm_delete_msg')}
              </p>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => { setDeleteConfirmOpen(false); setDeletingDishId(null); }}
                  className="flex-1 py-2.5 rounded-xl border text-xs font-bold text-gray-600 hover:bg-gray-50 cursor-pointer"
                >
                  {t('cancel')}
                </button>
                <button
                  onClick={handleDeleteConfirm}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold shadow-md hover:bg-rose-700 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('delete')}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
