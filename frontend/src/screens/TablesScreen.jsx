import React, { useState } from 'react';
import { useApp } from '../context/useApp';
import {
  Armchair,
  Plus,
  Trash2,
  Users,
  CheckCircle2,
  Flame,
  Utensils,
  X,
  Check
} from 'lucide-react';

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
  const [filterStatus, setFilterStatus] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [tableNumberInput, setTableNumberInput] = useState('');
  const [capacityInput, setCapacityInput] = useState('4');

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!tableNumberInput) return;

    const res = await addTable({
      table_number: parseInt(tableNumberInput, 10),
      capacity: parseInt(capacityInput, 10) || 4
    });

    if (res.success) {
      setTableNumberInput('');
      setCapacityInput('4');
      setModalOpen(false);
    }
  };

  const filteredTables = tables.filter((tb) => filterStatus === 'All' || tb.status === filterStatus);

  const availableCount = tables.filter((tb) => tb.status === 'Available').length;
  const occupiedCount = tables.filter((tb) => tb.status === 'Occupied').length;
  const servedCount = tables.filter((tb) => tb.status === 'Served').length;

  const getCardTheme = (status) => {
    switch (status) {
      case 'Occupied':
        return 'border-2 border-orange-500 bg-orange-200/85 shadow-md';
      case 'Served':
        return 'border-2 border-blue-500 bg-blue-200/85 shadow-md';
      default:
        return 'border-2 border-emerald-500 bg-emerald-200/85 shadow-md';
    }
  };

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-5">
      {/* KPI BAR */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="bg-white p-2.5 sm:p-4 rounded-2xl border-2 border-slate-100 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] sm:text-xs font-black text-emerald-700 block mb-0.5 truncate">
              {t('status_available')}
            </span>
            <span className="text-xl sm:text-3xl font-black text-emerald-600">{availableCount}</span>
          </div>
          <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-emerald-500 text-white flex items-center justify-center flex-shrink-0">
            <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>

        <div className="bg-white p-2.5 sm:p-4 rounded-2xl border-2 border-slate-100 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] sm:text-xs font-black text-orange-700 block mb-0.5 truncate">
              {t('status_occupied')}
            </span>
            <span className="text-xl sm:text-3xl font-black text-orange-600">{occupiedCount}</span>
          </div>
          <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-orange-500 text-white flex items-center justify-center flex-shrink-0">
            <Flame className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>

        <div className="bg-white p-2.5 sm:p-4 rounded-2xl border-2 border-slate-100 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] sm:text-xs font-black text-blue-700 block mb-0.5 truncate">
              {t('status_served')}
            </span>
            <span className="text-xl sm:text-3xl font-black text-blue-600">{servedCount}</span>
          </div>
          <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-blue-500 text-white flex items-center justify-center flex-shrink-0">
            <Utensils className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>
      </div>

      {/* FILTER TABS + COMPACT CHAIR ICON & ADD TABLE */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-200 pb-3">
        <div className="flex items-center gap-2 overflow-x-auto">
          <span
            title={t('tables_management')}
            aria-label={t('tables_management')}
            className="w-10 h-10 rounded-2xl bg-[#2A1B3D] text-white flex items-center justify-center shadow-sm flex-shrink-0"
          >
            <Armchair className="w-5 h-5" />
          </span>
          {[
            { id: 'All', label: t('all'), count: tables.length, color: 'bg-[#2A1B3D] text-white' },
            { id: 'Available', label: t('status_available'), count: availableCount, color: 'bg-emerald-600 text-white' },
            { id: 'Occupied', label: t('status_occupied'), count: occupiedCount, color: 'bg-orange-500 text-white' },
            { id: 'Served', label: t('status_served'), count: servedCount, color: 'bg-blue-600 text-white' }
          ].map((tab) => (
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
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-black ${
                filterStatus === tab.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {isManager && (
          <button
            onClick={() => setModalOpen(true)}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#2A1B3D] to-[#3D2957] hover:from-[#3D2957] hover:to-[#4a3368] text-white text-xs font-black shadow-md transition-all active:scale-[0.98] cursor-pointer flex-shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{t('add_new_table')}</span>
          </button>
        )}
      </div>

      {/* TABLES GRID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {filteredTables.map((tbl) => {
          const cardTheme = getCardTheme(tbl.status);
          const currentOrder = tbl.current_order;

          return (
            <div
              key={tbl.id}
              className={`rounded-3xl ${cardTheme} p-5 flex flex-col justify-between space-y-4 transition-all duration-200 hover:shadow-xl`}
            >
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-black/10">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-[#2A1B3D] text-white flex items-center justify-center font-black text-sm shadow-md">
                      {tbl.table_number}
                    </div>
                    <div className="flex items-center gap-1 text-xs font-bold text-slate-700" title={t('table_capacity')}>
                      <Users className="w-3.5 h-3.5" />
                      <span>{tbl.capacity}</span>
                    </div>
                  </div>

                  {isManager && (
                    <button
                      onClick={() => deleteTable(tbl.id)}
                      className="p-2 rounded-xl bg-white/70 text-rose-600 hover:bg-rose-100 hover:text-rose-700 transition-all cursor-pointer"
                      title={t('delete_table')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {currentOrder && (
                  <div className="mt-3.5 p-3.5 rounded-2xl bg-white border-2 border-slate-200/90 shadow-xs space-y-2">
                    <div className="flex items-center justify-between text-xs font-black text-[#2A1B3D]">
                      <span className="flex items-center gap-1">
                        <Utensils className="w-3.5 h-3.5 text-amber-600" />
                        <span>#{currentOrder.order_number}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {currentOrder.total_amount?.toFixed(0)} {t('currency')}
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-gray-500 truncate">
                      {currentOrder.items
                        ?.map(
                          (i) =>
                            `${i.quantity}x ${
                              language === 'ar'
                                ? i.dish_name_ar
                                : language === 'fr'
                                ? i.dish_name_fr
                                : i.dish_name_en
                            }`
                        )
                        .join(', ')}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-black/10 flex items-center justify-center gap-3">
                <button
                  onClick={() => updateTableStatus(tbl.id, 'Served')}
                  title={t('mark_table_served')}
                  aria-label={t('mark_table_served')}
                  className="w-11 h-11 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                >
                  <Utensils className="w-5 h-5" />
                </button>

                <button
                  onClick={() => updateTableStatus(tbl.id, 'Available')}
                  title={t('mark_table_clean')}
                  aria-label={t('mark_table_clean')}
                  className="w-11 h-11 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                >
                  <Check className="w-5 h-5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* ADD TABLE MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 w-full max-w-md border-2 border-slate-300 shadow-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b-2 border-slate-100">
                <h3 className="font-black text-lg text-[#2A1B3D]">{t('add_new_table')}</h3>
                <button
                  onClick={() => setModalOpen(false)}
                  className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">{t('table_number')} *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={tableNumberInput}
                    onChange={(e) => setTableNumberInput(e.target.value)}
                    className="w-full p-3 rounded-2xl border border-gray-200 font-bold bg-gray-50 text-sm focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">{t('table_capacity')}</label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="20"
                    value={capacityInput}
                    onChange={(e) => setCapacityInput(e.target.value)}
                    className="w-full p-3 rounded-2xl border border-gray-200 font-bold bg-gray-50 text-sm focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="flex-1 py-3 rounded-2xl border border-gray-200 font-bold text-gray-600 hover:bg-gray-100"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 rounded-2xl bg-[#2A1B3D] hover:bg-[#3D2957] text-white font-black shadow-md"
                  >
                    {t('confirm')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
    </div>
  );
};
