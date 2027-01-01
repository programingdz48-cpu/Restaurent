import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/useApp';
import {
  ChefHat,
  Clock,
  CheckCircle2,
  Play,
  Flame,
  Check,
  Phone,
  MapPin,
  Utensils,
  Wine
} from 'lucide-react';

export const ChefKDSScreen = () => {
  const { t, language, orders, updateOrderStatus } = useApp();
  const [stationFilter, setStationFilter] = useState('all'); // 'all' | 'kitchen' | 'bar'
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'Served'),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    if (stationFilter === 'all') return activeOrders;
    return activeOrders.filter((order) =>
      (order.items || []).some((item) => (item.station || 'kitchen') === stationFilter)
    );
  }, [activeOrders, stationFilter]);

  const getElapsedMinutes = (createdAt) => {
    if (!createdAt) return 0;
    const parsed = new Date(createdAt).getTime();
    if (Number.isNaN(parsed)) return 0;
    return Math.max(0, Math.floor((now - parsed) / 60000));
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Preparing':
        return 'border-2 border-amber-400 bg-amber-50/50 text-amber-900 shadow-sm';
      case 'Ready':
        return 'border-2 border-emerald-400 bg-emerald-50/50 text-emerald-900 shadow-sm';
      default:
        return 'border-2 border-sky-400 bg-sky-50/50 text-sky-900 shadow-sm';
    }
  };

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border-2 border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#2A1B3D] text-white flex items-center justify-center shadow-md flex-shrink-0">
            <ChefHat className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black text-[#2A1B3D] tracking-tight">{t('kds_dashboard')}</h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200">
            <button
              onClick={() => setStationFilter('all')}
              className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer ${
                stationFilter === 'all' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('all_stations')}
            </button>
            <button
              onClick={() => setStationFilter('kitchen')}
              className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer flex items-center gap-1 ${
                stationFilter === 'kitchen' ? 'bg-amber-500 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Utensils className="w-3 h-3" />
              <span>{t('station_kitchen')}</span>
            </button>
            <button
              onClick={() => setStationFilter('bar')}
              className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer flex items-center gap-1 ${
                stationFilter === 'bar' ? 'bg-purple-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Wine className="w-3 h-3" />
              <span>{t('station_bar')}</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-black">
            <span className="px-2.5 py-1 rounded-xl bg-blue-100 text-blue-900 border border-blue-200">
              {orders.filter((o) => o.status === 'Pending').length} {t('pending')}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 border border-amber-200 flex items-center gap-1">
              <Flame className="w-3 h-3" />
              <span>{orders.filter((o) => o.status === 'Preparing').length} {t('preparing')}</span>
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-900 border border-emerald-200 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              <span>{orders.filter((o) => o.status === 'Ready').length} {t('ready')}</span>
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {filteredOrders.length === 0 ? (
          <div className="col-span-full text-center py-16 sm:py-20 bg-white rounded-3xl border-2 border-dashed border-slate-200 text-gray-400">
            <ChefHat className="w-12 h-12 mx-auto mb-3 opacity-30 text-[#2A1B3D]" />
            <h3 className="font-extrabold text-base text-gray-700">{t('kds_empty_title')}</h3>
            <p className="text-xs text-gray-400 mt-1">{t('kds_empty_subtitle')}</p>
          </div>
        ) : (
          filteredOrders.map((order) => {
            const statusClass = getStatusColor(order.status);
            const elapsedMins = getElapsedMinutes(order.created_at);

            return (
              <div
                key={order.id}
                className={`bg-white rounded-3xl ${statusClass} p-4 sm:p-5 flex flex-col justify-between space-y-4 transition-all duration-150 hover:shadow-md`}
              >
                <div>
                  <div className="flex items-center justify-between pb-3 border-b-2 border-slate-200/60">
                    <div>
                      <span className="font-black text-lg text-[#2A1B3D]">#{order.order_number}</span>
                      <span className="block text-xs font-bold text-gray-600">
                        {order.table_number
                          ? `${t('table_no')} #${order.table_number}`
                          : order.order_type === 'Take away'
                          ? t('take_away')
                          : order.order_type === 'Delivery'
                          ? t('delivery')
                          : t('dine_in')}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 text-xs font-black text-gray-700 bg-white px-2.5 py-1 rounded-xl border border-slate-200 shadow-xs">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <span>{elapsedMins} {t('minutes_ago')}</span>
                    </div>
                  </div>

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

                  <div className="mt-3 space-y-2.5">
                    {(order.items || []).map((item, idx) => {
                      const itemStation = item.station || 'kitchen';
                      const isBar = itemStation === 'bar';
                      const isDimmed = stationFilter !== 'all' && stationFilter !== itemStation;

                      return (
                        <div
                          key={item.id || idx}
                          className={`p-3 rounded-2xl bg-white/80 border transition-all ${
                            isDimmed ? 'opacity-40 border-slate-200' : 'border-slate-200 shadow-xs'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-sm text-[#2A1B3D]">
                              {item.quantity}x{' '}
                              {language === 'ar'
                                ? item.dish_name_ar
                                : language === 'fr'
                                ? item.dish_name_fr
                                : item.dish_name_en}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-black border flex-shrink-0 ${
                                isBar
                                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              {isBar ? t('station_bar') : t('station_kitchen')}
                            </span>
                          </div>

                          {Array.isArray(item.ingredients) && item.ingredients.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-2">
                              <span className="text-[10px] font-bold text-gray-400 block w-full">
                                {t('ingredients')}:
                              </span>
                              {item.ingredients.map((ing) => (
                                <span
                                  key={ing.ingredient_id}
                                  className="px-2 py-0.5 rounded-md bg-white border text-[10px] font-semibold text-gray-600"
                                >
                                  {language === 'ar'
                                    ? ing.name_ar
                                    : language === 'fr'
                                    ? ing.name_fr
                                    : ing.name_en}{' '}
                                  ({ing.quantity} {ing.unit})
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t-2 border-slate-200/60">
                  {order.status === 'Pending' && (
                    <button
                      onClick={() => updateOrderStatus(order.id, 'Preparing')}
                      className="w-full min-h-[48px] flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs sm:text-sm shadow-md transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>{t('start_preparing')}</span>
                    </button>
                  )}
                  {order.status === 'Preparing' && (
                    <button
                      onClick={() => updateOrderStatus(order.id, 'Ready')}
                      className="w-full min-h-[48px] flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm shadow-md transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>{t('mark_ready')}</span>
                    </button>
                  )}
                  {order.status === 'Ready' && (
                    <button
                      onClick={() => updateOrderStatus(order.id, 'Served')}
                      className="w-full min-h-[48px] flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-[#2A1B3D] text-white font-black text-xs sm:text-sm shadow-md transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>{t('mark_served')}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
