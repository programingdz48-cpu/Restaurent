import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { 
  Grid2X2, 
  Clock, 
  CheckCircle, 
  Plus, 
  ArrowRightLeft, 
  Combine, 
  Split, 
  X, 
  Coffee, 
  Check 
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const TableFloorPlan = () => {
  const { 
    t, 
    language,
    tables, 
    orders, 
    dishes, 
    transferTable, 
    mergeTables, 
    splitTableBill,
    setActiveTableId 
  } = useApp();

  const [selectedTable, setSelectedTable] = useState(null);
  const [modalType, setModalType] = useState(null); // 'transfer', 'merge', 'split'
  const [targetTableId, setTargetTableId] = useState('');
  const [splitItems, setSplitItems] = useState({});

  const activeOrder = selectedTable ? orders.find(o => o.table_id === selectedTable.id && o.status !== 'Served') : null;

  const handleTransferSubmit = (e) => {
    e.preventDefault();
    if (selectedTable && targetTableId) {
      transferTable(selectedTable.id, Number(targetTableId));
      setModalType(null);
      setSelectedTable(null);
    }
  };

  const handleMergeSubmit = (e) => {
    e.preventDefault();
    if (selectedTable && targetTableId) {
      mergeTables(selectedTable.id, Number(targetTableId));
      setModalType(null);
      setSelectedTable(null);
    }
  };

  const handleSplitSubmit = (e) => {
    e.preventDefault();
    const itemsToSplit = Object.entries(splitItems)
      .map(([dish_id, quantity]) => ({ dish_id: Number(dish_id), quantity: Number(quantity) }))
      .filter(item => item.quantity > 0);

    if (selectedTable && itemsToSplit.length > 0) {
      splitTableBill(selectedTable.id, itemsToSplit);
      setModalType(null);
      setSelectedTable(null);
      setSplitItems({});
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Table List Header matching visual reference */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-gray-100 shadow-xs">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-extrabold text-[#2A1B3D]">1. {t('table_list')}</h2>
            <span className="px-3 py-1 rounded-full bg-gray-100 text-xs font-extrabold text-gray-700">
              Total 24 Table
            </span>
          </div>
          <p className="text-xs text-gray-400 font-medium mt-1">Live floor plan & active table sessions</p>
        </div>

        {/* Legend Pills */}
        <div className="flex items-center gap-3 text-xs font-bold">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#D1F2D9] text-[#1B6D36]">
            <Check className="w-3.5 h-3.5" />
            <span>{t('delivered')}</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FDE6D2] text-[#8A4210]">
            <Clock className="w-3.5 h-3.5" />
            <span>20 {t('minutes_ago')}</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 text-gray-500">
            <Plus className="w-3.5 h-3.5" />
            <span>{t('empty')}</span>
          </div>
        </div>
      </div>

      {/* Tables Grid Layout matching Reference Image Column 1 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {tables.map((table) => {
          const tbOrder = orders.find(o => o.table_id === table.id && o.status !== 'Served');
          const isOccupied = table.status === 'Occupied';
          const isServed = table.status === 'Served';

          return (
            <motion.div
              whileHover={{ scale: 1.02 }}
              key={table.id}
              onClick={() => setSelectedTable(table)}
              className={`relative bg-white rounded-2xl p-5 border min-h-[160px] flex flex-col justify-between cursor-pointer transition-all ${
                isOccupied 
                  ? 'border-amber-200/80 bg-amber-50/20 shadow-xs' 
                  : isServed
                  ? 'border-emerald-200/80 bg-emerald-50/20 shadow-xs'
                  : 'border-gray-100 hover:border-gray-300 shadow-xs'
              }`}
            >
              {/* Header Status Badge */}
              <div className="flex items-center justify-between">
                {isOccupied && (
                  <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#FDE6D2] text-[#8A4210]">
                    <Clock className="w-3 h-3" />
                    20mins
                  </span>
                )}
                {isServed && (
                  <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#D1F2D9] text-[#1B6D36] ml-auto rtl:mr-auto rtl:ml-0">
                    <Check className="w-3 h-3" />
                    {t('delivered')}
                  </span>
                )}
                {!isOccupied && !isServed && (
                  <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-100 text-gray-500 ml-auto rtl:mr-auto rtl:ml-0">
                    <Clock className="w-3 h-3 text-gray-400" />
                    {t('empty')}
                  </span>
                )}
              </div>

              {/* Icon Center */}
              <div className="my-auto text-center py-4">
                {isOccupied ? (
                  <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 flex items-center justify-center text-amber-800">
                    <Coffee className="w-6 h-6" />
                  </div>
                ) : isServed ? (
                  <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 flex items-center justify-center text-emerald-800">
                    <CheckCircle className="w-6 h-6" />
                  </div>
                ) : (
                  <div className="w-12 h-12 mx-auto rounded-full bg-gray-100 flex items-center justify-center text-gray-400">
                    <Plus className="w-6 h-6" />
                  </div>
                )}
              </div>

              {/* Table Number Footer */}
              <div className="flex items-center justify-between pt-2 border-t border-gray-100/60">
                <span className="font-extrabold text-sm text-[#2A1B3D]">
                  {t('table_no')} ({table.number})
                </span>
                <span className="text-xs text-gray-400 font-medium">
                  {table.seats} seats
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* TABLE ACTIONS DRAWER / MODAL */}
      <AnimatePresence>
        {selectedTable && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-6"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b pb-4">
                <div>
                  <h3 className="text-lg font-extrabold text-[#2A1B3D]">
                    {t('table_no')} ({selectedTable.number})
                  </h3>
                  <span className="text-xs font-semibold text-gray-400">
                    Status: <strong className="text-[#2A1B3D]">{selectedTable.status}</strong>
                  </span>
                </div>
                <button
                  onClick={() => { setSelectedTable(null); setModalType(null); }}
                  className="p-2 rounded-full hover:bg-gray-100 text-gray-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Options */}
              {!modalType ? (
                <div className="space-y-3">
                  <button
                    onClick={() => { setActiveTableId(selectedTable.id); setSelectedTable(null); }}
                    className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-[#2A1B3D] text-white font-bold text-xs shadow-md"
                  >
                    <span>Open POS Order for Table #{selectedTable.number}</span>
                    <Plus className="w-4 h-4" />
                  </button>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => setModalType('transfer')}
                      className="p-3 rounded-2xl border border-gray-200 bg-gray-50 hover:bg-gray-100 flex flex-col items-center gap-1.5 text-xs font-bold text-gray-700"
                    >
                      <ArrowRightLeft className="w-5 h-5 text-indigo-600" />
                      <span>{t('transfer_table')}</span>
                    </button>
                    <button
                      onClick={() => setModalType('merge')}
                      className="p-3 rounded-2xl border border-gray-200 bg-gray-50 hover:bg-gray-100 flex flex-col items-center gap-1.5 text-xs font-bold text-gray-700"
                    >
                      <Combine className="w-5 h-5 text-amber-600" />
                      <span>{t('merge_tables')}</span>
                    </button>
                    <button
                      onClick={() => setModalType('split')}
                      className="p-3 rounded-2xl border border-gray-200 bg-gray-50 hover:bg-gray-100 flex flex-col items-center gap-1.5 text-xs font-bold text-gray-700"
                    >
                      <Split className="w-5 h-5 text-emerald-600" />
                      <span>{t('split_bill')}</span>
                    </button>
                  </div>
                </div>
              ) : modalType === 'transfer' ? (
                /* TRANSFER FORM */
                <form onSubmit={handleTransferSubmit} className="space-y-4">
                  <h4 className="font-extrabold text-sm text-[#2A1B3D]">{t('transfer_table')}</h4>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 mb-1">{t('target_table')}</label>
                    <select
                      value={targetTableId}
                      onChange={(e) => setTargetTableId(e.target.value)}
                      required
                      className="w-full p-3 rounded-xl border border-gray-200 text-xs font-bold bg-gray-50"
                    >
                      <option value="">-- {t('select_table')} --</option>
                      {tables.filter(t => t.id !== selectedTable.id && t.status === 'Empty').map(t => (
                        <option key={t.id} value={t.id}>{t('table_no')} ({t.number}) - Empty</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setModalType(null)}
                      className="flex-1 py-2.5 rounded-xl border text-xs font-bold text-gray-600"
                    >
                      {t('cancel')}
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 rounded-xl bg-[#2A1B3D] text-white text-xs font-bold"
                    >
                      {t('confirm')}
                    </button>
                  </div>
                </form>
              ) : modalType === 'merge' ? (
                /* MERGE FORM */
                <form onSubmit={handleMergeSubmit} className="space-y-4">
                  <h4 className="font-extrabold text-sm text-[#2A1B3D]">{t('merge_tables')}</h4>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 mb-1">Target Table to Merge Into</label>
                    <select
                      value={targetTableId}
                      onChange={(e) => setTargetTableId(e.target.value)}
                      required
                      className="w-full p-3 rounded-xl border border-gray-200 text-xs font-bold bg-gray-50"
                    >
                      <option value="">-- {t('select_table')} --</option>
                      {tables.filter(t => t.id !== selectedTable.id && t.current_order_id).map(t => (
                        <option key={t.id} value={t.id}>{t('table_no')} ({t.number}) - Active Order</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setModalType(null)}
                      className="flex-1 py-2.5 rounded-xl border text-xs font-bold text-gray-600"
                    >
                      {t('cancel')}
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 rounded-xl bg-[#2A1B3D] text-white text-xs font-bold"
                    >
                      {t('confirm')}
                    </button>
                  </div>
                </form>
              ) : (
                /* SPLIT BILL FORM */
                <form onSubmit={handleSplitSubmit} className="space-y-4">
                  <h4 className="font-extrabold text-sm text-[#2A1B3D]">{t('split_bill')}</h4>
                  <p className="text-xs text-gray-500">{t('split_items_msg')}</p>
                  
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {activeOrder?.items.map(item => (
                      <div key={item.dish_id} className="flex items-center justify-between p-2 rounded-xl bg-gray-50 text-xs">
                        <span className="font-bold text-gray-800">{item.dish_name_en} (Max: {item.quantity})</span>
                        <input
                          type="number"
                          min="0"
                          max={item.quantity}
                          value={splitItems[item.dish_id] || 0}
                          onChange={(e) => setSplitItems({ ...splitItems, [item.dish_id]: e.target.value })}
                          className="w-16 p-1 border rounded-lg text-center font-bold"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setModalType(null)}
                      className="flex-1 py-2.5 rounded-xl border text-xs font-bold text-gray-600"
                    >
                      {t('cancel')}
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 rounded-xl bg-[#2A1B3D] text-white text-xs font-bold"
                    >
                      {t('split_btn')}
                    </button>
                  </div>
                </form>
              )}

            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
