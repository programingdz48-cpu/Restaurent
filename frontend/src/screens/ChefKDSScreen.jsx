import React from 'react';
import { useApp } from '../context/AppContext';
import { ChefHat, Clock, CheckCircle2, Play, Flame, Check, Phone, MapPin } from 'lucide-react';
import { motion } from 'framer-motion';

export const ChefKDSScreen = () => {
  const { t, language, orders, updateOrderStatus } = useApp();

  // Filter non-served orders
  const activeOrders = orders.filter(o => o.status !== 'Served');

  const getStatusColor = (status) => {
    switch (status) {
      case 'Preparing': return 'border-2 border-amber-400 bg-amber-50/50 text-amber-900 shadow-sm';
      case 'Ready': return 'border-2 border-emerald-400 bg-emerald-50/50 text-emerald-900 shadow-sm';
      default: return 'border-2 border-sky-400 bg-sky-50/50 text-sky-900 shadow-sm';
    }
  };

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border-2 border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#2A1B3D] text-white flex items-center justify-center shadow-md flex-shrink-0">
            <ChefHat className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black text-[#2A1B3D] tracking-tight">{t('kds_dashboard')}</h2>
            <p className="text-xs text-gray-500 font-medium">Real-time order tickets & recipe ingredients</p>
          </div>
        </div>

        {/* Responsive Pill Badges */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-black">
          <span className="px-3 py-1.5 rounded-xl bg-blue-100 text-blue-900 border border-blue-200">
            {orders.filter(o => o.status === 'Pending').length} {t('pending')}
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 border border-amber-200 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5" />
            <span>{orders.filter(o => o.status === 'Preparing').length} {t('preparing')}</span>
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-900 border border-emerald-200 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{orders.filter(o => o.status === 'Ready').length} {t('ready')}</span>
          </span>
        </div>
      </div>

      {/* Orders Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {activeOrders.length === 0 ? (
          <div className="col-span-full text-center py-16 sm:py-20 bg-white rounded-3xl border-2 border-dashed border-slate-200 text-gray-400">
            <ChefHat className="w-12 h-12 mx-auto mb-3 opacity-30 text-[#2A1B3D]" />
            <h3 className="font-extrabold text-base text-gray-700">All Kitchen Orders Cleared!</h3>
            <p className="text-xs text-gray-400 mt-1">New incoming orders will appear here automatically.</p>
          </div>
        ) : (
          activeOrders.map((order) => {
            const statusClass = getStatusColor(order.status);
            return (
              <motion.div
                key={order.id}
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className={`bg-white rounded-3xl ${statusClass} p-4 sm:p-5 flex flex-col justify-between space-y-4`}
              >
                {/* Ticket Header */}
                <div>
                  <div className="flex items-center justify-between pb-3 border-b-2 border-slate-200/60">
                    <div>
                      <span className="font-black text-lg text-[#2A1B3D]">
                        #{order.order_number}
                      </span>
                      <span className="block text-xs font-bold text-gray-600">
                        {order.table_number ? `${t('table_no')} #${order.table_number}` : order.order_type}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 text-xs font-black text-gray-700 bg-white px-2.5 py-1 rounded-xl border border-slate-200 shadow-xs">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <span>{order.status}</span>
                    </div>
                  </div>

                  {/* DELIVERY CONTACT & ADDRESS INFO BANNER */}
                  {order.order_type === 'Delivery' && (order.phone || order.address) && (
                    <div className="mt-2 p-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 space-y-0.5">
                      {order.phone && (
                        <div className="flex items-center gap-1 font-extrabold text-amber-950">
                          <Phone className="w-3 h-3 text-amber-700 flex-shrink-0" />
                          <span>{order.phone}</span>
                        </div>
                      )}
                      {order.address && (
                        <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-800">
                          <MapPin className="w-3 h-3 text-amber-600 flex-shrink-0" />
                          <span className="truncate">{order.address}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Recipe Ingredients list for Chef */}
                  <div className="mt-3 space-y-2.5">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="p-3 rounded-2xl bg-white/80 border border-slate-200 shadow-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-sm text-[#2A1B3D]">
                            {item.quantity}x {language === 'ar' ? item.dish_name_ar : language === 'fr' ? item.dish_name_fr : item.dish_name_en}
                          </span>
                        </div>

                        {/* Recipe Ingredients Pill Chips */}
                        <div className="flex flex-wrap gap-1 mt-2">
                          <span className="text-[10px] font-bold text-gray-400 block w-full">{t('ingredients')}:</span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border text-[10px] font-bold text-slate-700">Fresh Oregano</span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border text-[10px] font-bold text-slate-700">Jalapeno</span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border text-[10px] font-bold text-slate-700">Beef Steak</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Status Toggle Action Buttons */}
                <div className="pt-3 border-t-2 border-slate-200/60">
                  {order.status === 'Pending' && (
                    <button
                      onClick={() => updateOrderStatus(order.id, 'Preparing')}
                      className="w-full min-h-[50px] flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs sm:text-sm shadow-md transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                        <Play className="w-3.5 h-3.5 text-white fill-white" />
                      </div>
                      <span className="text-center leading-tight whitespace-pre-line font-black">Start Preparing</span>
                    </button>
                  )}
                  {order.status === 'Preparing' && (
                    <button
                      onClick={() => updateOrderStatus(order.id, 'Ready')}
                      className="w-full min-h-[50px] flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm shadow-md transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                        <Check className="w-3.5 h-3.5 text-white" />
                      </div>
                      <span className="text-center leading-tight whitespace-pre-line font-black">{t('ready')}</span>
                    </button>
                  )}
                  {order.status === 'Ready' && (
                    <button
                      onClick={() => updateOrderStatus(order.id, 'Served')}
                      className="w-full min-h-[50px] flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-[#2A1B3D] text-white font-black text-xs sm:text-sm shadow-md transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                        <Check className="w-3.5 h-3.5 text-white" />
                      </div>
                      <span className="text-center leading-tight whitespace-pre-line font-black">{t('mark_served')}</span>
                    </button>
                  )}
                </div>

              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
};
