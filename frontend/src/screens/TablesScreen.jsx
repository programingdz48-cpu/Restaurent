import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { 
  LayoutGrid, 
  Plus, 
  Trash2, 
  Users, 
  CheckCircle2, 
  Flame, 
  Sparkles, 
  Clock, 
  Utensils, 
  AlertCircle,
  X,
  Check
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const TablesScreen = () => {
  const { 
    t, 
    language, 
    currentRole, 
    tables, 
    addTable, 
    updateTableStatus, 
    deleteTable 
  } = useApp();

  const isManager = currentRole === 'Manager';
  const [filterStatus, setFilterStatus] = useState('All'); // 'All', 'Available', 'Occupied', 'Served', 'Cleaning'
  
  // Add Table Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [tableNumberInput, setTableNumberInput] = useState('');
  const [capacityInput, setCapacityInput] = useState('4');

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!tableNumberInput) return;

    const res = await addTable({
      table_number: parseInt(tableNumberInput),
      capacity: parseInt(capacityInput) || 4
    });

    if (res.success) {
      setTableNumberInput('');
      setCapacityInput('4');
      setModalOpen(false);
    }
  };

  const filteredTables = tables.filter(t => {
    if (filterStatus === 'All') return true;
    return t.status === filterStatus;
  });

  // Calculate KPI Counts
  const availableCount = tables.filter(t => t.status === 'Available').length;
  const occupiedCount = tables.filter(t => t.status === 'Occupied').length;
  const servedCount = tables.filter(t => t.status === 'Served').length;
  const cleaningCount = tables.filter(t => t.status === 'Cleaning').length;

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Occupied':
        return {
          label: t('status_occupied'),
          badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
          cardBorder: 'border-3 border-amber-400 shadow-md bg-amber-50/20',
          icon: Flame
        };
      case 'Served':
        return {
          label: t('status_served'),
          badgeClass: 'bg-blue-100 text-blue-900 border-blue-300',
          cardBorder: 'border-3 border-blue-400 shadow-md bg-blue-50/20',
          icon: CheckCircle2
        };
      case 'Cleaning':
        return {
          label: t('status_cleaning'),
          badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
          cardBorder: 'border-3 border-rose-400 shadow-md bg-rose-50/20',
          icon: Sparkles
        };
      default:
        return {
          label: t('status_available'),
          badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
          cardBorder: 'border-3 border-slate-300 shadow-sm bg-white hover:border-[#2A1B3D]',
          icon: CheckCircle2
        };
    }
  };

  return (
    <div className="p-3 sm:p-6 space-y-5 sm:space-y-6">
      
      {/* HEADER CARD */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-br from-white to-purple-50/40 p-5 rounded-3xl border-2 border-purple-100 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#2A1B3D] to-[#3D2957] text-white flex items-center justify-center shadow-md">
            <LayoutGrid className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-[#2A1B3D] tracking-tight">{t('tables_management')}</h2>
            <p className="text-xs text-purple-400 font-medium leading-relaxed">
              تتبع الطاولات، توصيل الطلبيات (Served)، وتنظيف الطاولات وإرجاعها جاهزة للزبائن الجدد
            </p>
          </div>
        </div>

        {/* Manager Only: Add Table Button */}
        {isManager ? (
          <button
            onClick={() => setModalOpen(true)}
            className="flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-[#2A1B3D] to-[#3D2957] hover:from-[#3D2957] hover:to-[#4a3368] text-white text-xs sm:text-sm font-black shadow-lg transition-all active:scale-[0.98] cursor-pointer flex-shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{t('add_new_table')}</span>
          </button>
        ) : (
          <span className="text-xs font-bold text-gray-400 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200">
            {t('manager_only_table_control')}
          </span>
        )}
      </div>

      {/* KPI OVERVIEW BAR */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        
        {/* Available */}
        <div className="bg-white p-4 rounded-2xl border-2 border-slate-100 shadow-sm flex items-center justify-between overflow-hidden relative">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-400 to-emerald-500 rounded-t-2xl" />
          <div>
            <span className="text-xs font-black text-emerald-700 block mb-1 uppercase tracking-wider">{t('status_available')}</span>
            <span className="text-3xl font-black text-emerald-600">{availableCount}</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white flex items-center justify-center shadow-md">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* Occupied */}
        <div className="bg-white p-4 rounded-2xl border-2 border-slate-100 shadow-sm flex items-center justify-between overflow-hidden relative">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 to-amber-500 rounded-t-2xl" />
          <div>
            <span className="text-xs font-black text-amber-700 block mb-1 uppercase tracking-wider">{t('status_occupied')}</span>
            <span className="text-3xl font-black text-amber-600">{occupiedCount}</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center shadow-md">
            <Flame className="w-6 h-6" />
          </div>
        </div>

        {/* Served */}
        <div className="bg-white p-4 rounded-2xl border-2 border-slate-100 shadow-sm flex items-center justify-between overflow-hidden relative">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-400 to-blue-500 rounded-t-2xl" />
          <div>
            <span className="text-xs font-black text-blue-700 block mb-1 uppercase tracking-wider">{t('status_served')}</span>
            <span className="text-3xl font-black text-blue-600">{servedCount}</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-400 to-blue-600 text-white flex items-center justify-center shadow-md">
            <Utensils className="w-6 h-6" />
          </div>
        </div>

        {/* Needs Cleaning */}
        <div className="bg-white p-4 rounded-2xl border-2 border-slate-100 shadow-sm flex items-center justify-between overflow-hidden relative">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-400 to-rose-500 rounded-t-2xl" />
          <div>
            <span className="text-xs font-black text-rose-700 block mb-1 uppercase tracking-wider">{t('status_cleaning')}</span>
            <span className="text-3xl font-black text-rose-600">{cleaningCount}</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-400 to-rose-600 text-white flex items-center justify-center shadow-md">
            <Sparkles className="w-6 h-6" />
          </div>
        </div>

      </div>

      {/* FILTER TABS */}
      <div className="flex items-center gap-2 border-b-2 border-slate-200 pb-3 overflow-x-auto">
        {[
          { id: 'All', label: t('all'), count: tables.length, color: 'bg-[#2A1B3D] text-white' },
          { id: 'Available', label: t('status_available'), count: availableCount, color: 'bg-emerald-600 text-white' },
          { id: 'Occupied', label: t('status_occupied'), count: occupiedCount, color: 'bg-amber-500 text-white' },
          { id: 'Served', label: t('status_served'), count: servedCount, color: 'bg-blue-600 text-white' },
          { id: 'Cleaning', label: t('status_cleaning'), count: cleaningCount, color: 'bg-rose-600 text-white' },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setFilterStatus(tab.id)}
            className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all border-2 flex items-center gap-2 cursor-pointer flex-shrink-0 ${
              filterStatus === tab.id
                ? `${tab.color} border-transparent shadow-sm`
                : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-300'
            }`}
          >
            <span>{tab.label}</span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-black ${
              filterStatus === tab.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
            }`}>
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* TABLES GRID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {filteredTables.length === 0 ? (
          <div className="col-span-full py-20 text-center bg-gradient-to-b from-white to-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4">
              <LayoutGrid className="w-8 h-8 opacity-40 text-[#2A1B3D]" />
            </div>
            <h4 className="font-extrabold text-lg text-slate-600">لا توجد طاولات في هذه الفئة حالياً</h4>
            <p className="text-xs text-slate-400 mt-1.5">تستطيع تغيير الحالة أو إضافة طاولات جديدة من خلال الزر العلوي.</p>
          </div>
        ) : (
          filteredTables.map(tbl => {
            const badgeInfo = getStatusBadge(tbl.status);
            const StatusIcon = badgeInfo.icon;
            const currentOrder = tbl.current_order;

            return (
              <motion.div
                key={tbl.id}
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className={`rounded-3xl ${badgeInfo.cardBorder} p-5 flex flex-col justify-between space-y-4 transition-all duration-200 hover:shadow-xl hover:-translate-y-0.5`}
              >
                <div>
                  {/* CARD HEADER: TABLE NUMBER & SEATS */}
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200/60">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#2A1B3D] to-[#3D2957] text-white flex items-center justify-center font-black text-sm shadow-md">
                        #{tbl.table_number}
                      </div>
                      <div>
                        <h3 className="font-black text-base text-[#2A1B3D]">
                          {t('table_number')} #{tbl.table_number}
                        </h3>
                        <div className="flex items-center gap-1 text-xs font-semibold text-gray-400">
                          <Users className="w-3 h-3" />
                          <span>{tbl.capacity} {t('table_capacity')}</span>
                        </div>
                      </div>
                    </div>

                    {/* Manager Only Delete Button */}
                    {isManager && (
                      <button
                        onClick={() => {
                          if (window.confirm(`هل أنت تأكد من حذف الطاولة #${tbl.table_number}؟`)) {
                            deleteTable(tbl.id);
                          }
                        }}
                        className="p-2 rounded-xl text-rose-500 hover:bg-rose-100 hover:text-rose-700 transition-all cursor-pointer"
                        title={t('delete_table')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* STATUS BADGE */}
                  <div className="mt-3 flex items-center justify-between">
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-extrabold border ${badgeInfo.badgeClass}`}>
                      <StatusIcon className="w-4 h-4 flex-shrink-0" />
                      <span>{badgeInfo.label}</span>
                    </span>
                  </div>

                  {/* ACTIVE ORDER DETAILS (IF OCCUPIED OR SERVED) */}
                  {currentOrder ? (
                    <div className="mt-3.5 p-3.5 rounded-2xl bg-white border-2 border-slate-200/90 shadow-xs space-y-2">
                      <div className="flex items-center justify-between text-xs font-black text-[#2A1B3D]">
                        <span className="flex items-center gap-1">
                          <Utensils className="w-3.5 h-3.5 text-amber-600" />
                          <span>الطلب #{currentOrder.order_number}</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {currentOrder.total_amount?.toFixed(2)} {t('currency')}
                        </span>
                      </div>
                      
                      <div className="text-[11px] font-bold text-gray-500 truncate">
                        {currentOrder.items?.map(i => `${i.quantity}x ${language === 'ar' ? i.dish_name_ar : i.dish_name_en}`).join(', ')}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3.5 p-3 rounded-2xl bg-slate-50/80 border border-dashed border-slate-200 text-center text-xs font-bold text-gray-400">
                      لا يوجد طلب نشط حالياً على هذه الطاولة
                    </div>
                  )}
                </div>

                {/* CARD FOOTER ACTION BUTTONS */}
                <div className="pt-3 border-t-2 border-slate-200/80 flex flex-col gap-2">
                  
                  {/* Button 1: Served / Food Delivered */}
                  <button
                    onClick={() => updateTableStatus(tbl.id, 'Served')}
                    className={`w-full py-2.5 px-3 rounded-2xl font-black text-xs sm:text-sm shadow-sm transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer ${
                      tbl.status === 'Served'
                        ? 'bg-blue-700 text-white shadow-md'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                      <Check className="w-3.5 h-3.5 text-white" />
                    </div>
                    <span className="text-center leading-tight whitespace-pre-line font-black">
                      {t('mark_table_served')}
                    </span>
                  </button>

                  {/* Button 2: Mark Clean & Ready */}
                  <button
                    onClick={() => updateTableStatus(tbl.id, 'Available')}
                    className={`w-full py-2.5 px-3 rounded-2xl font-black text-xs sm:text-sm shadow-sm transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer ${
                      tbl.status === 'Available'
                        ? 'bg-emerald-700 text-white shadow-md'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                      <Sparkles className="w-3.5 h-3.5 text-white" />
                    </div>
                    <span className="text-center leading-tight whitespace-pre-line font-black">
                      {t('mark_table_clean')}
                    </span>
                  </button>

                </div>

              </motion.div>
            );
          })
        )}
      </div>

      {/* ADD TABLE MODAL (MANAGER ONLY) */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl p-6 w-full max-w-md border-2 border-slate-300 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b-2 border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-[#2A1B3D] text-white flex items-center justify-center">
                    <LayoutGrid className="w-5 h-5" />
                  </div>
                  <h3 className="font-black text-lg text-[#2A1B3D]">{t('add_new_table')}</h3>
                </div>
                <button
                  onClick={() => setModalOpen(false)}
                  className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    رقم الطاولة (Table Number) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="مثال: 9"
                    value={tableNumberInput}
                    onChange={(e) => setTableNumberInput(e.target.value)}
                    className="w-full p-3 rounded-2xl border border-gray-200 font-bold bg-gray-50 text-sm focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    عدد المقاعد والسعة (Capacity Seats)
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="20"
                    placeholder="مثال: 4"
                    value={capacityInput}
                    onChange={(e) => setCapacityInput(e.target.value)}
                    className="w-full p-3 rounded-2xl border border-gray-200 font-bold bg-gray-50 text-sm focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="flex-1 py-3 rounded-2xl border border-gray-200 font-bold text-gray-600 hover:bg-gray-100 text-xs"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 rounded-2xl bg-[#2A1B3D] hover:bg-[#3D2957] text-white font-black text-xs shadow-md"
                  >
                    إضافة الطاولة الآن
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
