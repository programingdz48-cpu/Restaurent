import React, { useState, useEffect, useMemo, useRef, useCallback, memo } from 'react';
import { useApp } from '../context/useApp';
import { PaginationBar } from '../components/PaginationBar';
import {
  Clock,
  AlertTriangle,
  CheckCircle2,
  Volume2,
  VolumeX,
  Flame,
  Check,
  Timer,
  X,
  ShoppingBag,
  Phone,
  MapPin
} from 'lucide-react';

const ITEMS_PER_PAGE = 24;

const parseCreatedMs = (createdAt) => {
  if (!createdAt) return NaN;
  let s = String(createdAt);
  if (!s.endsWith('Z') && !s.includes('+') && !s.includes('-', 10)) {
    s += 'Z';
  }
  return new Date(s).getTime();
};

const LiveOrderTimer = memo(({ createdAt, nowMs, t, badgeClass }) => {
  const ms = parseCreatedMs(createdAt);
  const elapsed = Number.isNaN(ms) ? 0 : Math.max(0, Math.floor((nowMs - ms) / 1000));

  const mins = Math.floor(elapsed / 60);
  const secs = elapsed % 60;
  const timeFormatted = `${mins} ${t('minutes')} ${secs < 10 ? '0' : ''}${secs}s`;

  return (
    <div className={`px-3 py-1.5 rounded-2xl flex items-center gap-1.5 text-xs font-black shadow-sm ${badgeClass}`}>
      <Clock className="w-4 h-4 flex-shrink-0" />
      <span>{timeFormatted}</span>
    </div>
  );
});

const OrderTrackerCard = memo(({
  order,
  nowMs,
  t,
  language,
  isDelayed,
  elapsedMins,
  targetPrepMinutes,
  onUpdateStatus
}) => {
  const ms = parseCreatedMs(order.created_at);
  const startTimeStr = !Number.isNaN(ms)
    ? new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '--:--';

  let borderTheme = 'border-2 border-[#2A1B3D]/80 shadow-sm bg-white hover:border-[#2A1B3D]';
  let badgeTheme = 'bg-[#2A1B3D] text-white';

  if (isDelayed) {
    borderTheme = 'border-2 border-rose-600 shadow-md ring-4 ring-rose-500/15 bg-rose-50/20';
    badgeTheme = 'bg-rose-600 text-white animate-pulse';
  } else if (order.status === 'Ready') {
    borderTheme = 'border-2 border-emerald-500 shadow-sm bg-emerald-50/15';
    badgeTheme = 'bg-emerald-600 text-white';
  }

  return (
    <div className={`bg-white rounded-3xl ${borderTheme} p-5 shadow-xs hover:shadow-md transition-all duration-150 flex flex-col justify-between space-y-4`}>
      <div>
        <div className="flex items-center justify-between pb-3 border-b-2 border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-black text-xl text-[#2A1B3D]">#{order.order_number}</span>
              <span className="px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-300 text-slate-800 text-xs font-black">
                {order.table_number ? `${t('table_no')} #${order.table_number}` : order.order_type}
              </span>
            </div>
            <span className="text-xs font-bold text-slate-400 block mt-1">
              {t('started_at')}: <strong className="text-slate-700 font-extrabold">{startTimeStr}</strong>
            </span>
          </div>

          <LiveOrderTimer createdAt={order.created_at} nowMs={nowMs} t={t} badgeClass={badgeTheme} />
        </div>

        {order.order_type === 'Delivery' && (order.phone || order.address) && (
          <div className="mt-2.5 p-2.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 space-y-1">
            {order.phone && (
              <div className="flex items-center gap-1.5 font-extrabold text-amber-950">
                <Phone className="w-3.5 h-3.5 text-amber-700 flex-shrink-0" />
                <span>{order.phone}</span>
              </div>
            )}
            {order.address && (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                <MapPin className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                <span className="truncate">{order.address}</span>
              </div>
            )}
          </div>
        )}

        {isDelayed && (
          <div className="mt-3 p-3.5 rounded-2xl bg-rose-600 text-white flex items-center justify-between shadow-md shadow-rose-600/25">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-6 h-6 flex-shrink-0" />
              <div>
                <span className="font-black text-sm block">{t('chef_delayed')}</span>
                <span className="text-xs font-semibold text-rose-100">
                  +{Math.max(1, elapsedMins - targetPrepMinutes)} {t('minutes')} ({targetPrepMinutes} {t('minutes')})
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 space-y-2">
          <span className="text-xs font-black text-slate-400 uppercase tracking-wider block">
            {t('order_items')}:
          </span>
          <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
            {order.items?.map((item, itemIdx) => (
              <div
                key={item.id || itemIdx}
                className="flex items-center justify-between text-xs font-bold p-2.5 rounded-xl bg-slate-50 border border-slate-200"
              >
                <span className="text-slate-900 font-black truncate">
                  {item.quantity}x{' '}
                  {language === 'ar'
                    ? item.dish_name_ar
                    : language === 'fr'
                    ? item.dish_name_fr
                    : item.dish_name_en}
                </span>
                <span className="text-slate-700 font-black text-xs flex-shrink-0 bg-white px-2 py-0.5 rounded-lg border border-slate-200">
                  {(item.price * item.quantity).toFixed(0)} {t('currency')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="pt-3 border-t-2 border-slate-100 flex items-center gap-2">
        {order.status !== 'Ready' && (
          <button
            onClick={() => onUpdateStatus(order.id, 'Ready')}
            className="flex-1 min-h-[48px] flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm shadow-sm transition-all active:scale-[0.98] cursor-pointer"
          >
            <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
              <Check className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="text-center leading-tight font-black">{t('ready')}</span>
          </button>
        )}

        <button
          onClick={() => onUpdateStatus(order.id, 'Served')}
          className="flex-1 min-h-[48px] flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-[#2A1B3D] hover:bg-[#3D2957] text-white font-black text-xs sm:text-sm shadow-sm transition-all active:scale-[0.98] cursor-pointer"
        >
          <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
            <Check className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="text-center leading-tight font-black">{t('mark_served')}</span>
        </button>
      </div>
    </div>
  );
});

export const OrderTrackerScreen = () => {
  const { t, language, orders, updateOrderStatus } = useApp();

  const [targetPrepMinutes, setTargetPrepMinutes] = useState(() => {
    const saved = localStorage.getItem('restoflow_target_prep_mins');
    return saved ? Number(saved) : 15;
  });

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [prepPopoverOpen, setPrepPopoverOpen] = useState(false);
  const [filterStatus, setFilterStatus] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const prepPopoverRef = useRef(null);

  useEffect(() => {
    if (!prepPopoverOpen) return;
    const handleClickOutside = (e) => {
      if (prepPopoverRef.current && !prepPopoverRef.current.contains(e.target)) {
        setPrepPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [prepPopoverOpen]);

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  const handleSetTargetMins = (mins) => {
    setTargetPrepMinutes(mins);
    localStorage.setItem('restoflow_target_prep_mins', String(mins));
  };

  const getElapsedSeconds = useCallback(
    (createdAt) => {
      const ms = parseCreatedMs(createdAt);
      return Number.isNaN(ms) ? 0 : Math.max(0, Math.floor((nowMs - ms) / 1000));
    },
    [nowMs]
  );

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'Served'),
    [orders]
  );

  const isOrderDelayed = useCallback(
    (order) => {
      if (order.status === 'Served' || order.status === 'Ready') return false;
      return getElapsedSeconds(order.created_at) > targetPrepMinutes * 60;
    },
    [getElapsedSeconds, targetPrepMinutes]
  );

  const delayedOrders = useMemo(
    () => activeOrders.filter(isOrderDelayed),
    [activeOrders, isOrderDelayed]
  );

  const lastSoundRef = useRef(0);
  useEffect(() => {
    if (!soundEnabled || delayedOrders.length === 0) return;
    const nowTs = Date.now();
    if (nowTs - lastSoundRef.current < 30000) return;
    lastSoundRef.current = nowTs;

    try {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtxClass) return;
      const audioCtx = new AudioCtxClass();
      if (audioCtx.state === 'running' || audioCtx.state === 'suspended') {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.5);
        setTimeout(() => {
          audioCtx.close().catch(() => {});
        }, 700);
      }
    } catch {
      // Ignore audio restrictions
    }
  }, [delayedOrders.length, soundEnabled, nowMs]);

  const filteredOrders = useMemo(() => {
    return activeOrders.filter((o) => {
      if (filterStatus === 'Delayed') return isOrderDelayed(o);
      if (filterStatus === 'All') return true;
      return o.status === filterStatus;
    });
  }, [activeOrders, filterStatus, isOrderDelayed]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / ITEMS_PER_PAGE));
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredOrders.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredOrders, currentPage]);

  return (
    <div className="space-y-5">
      {/* COMPACT TARGET PREP TIME + SOUND ALERT ICONS */}
      <div className="flex items-center gap-2.5">
        <div className="relative" ref={prepPopoverRef}>
          <button
            type="button"
            onClick={() => setPrepPopoverOpen((prev) => !prev)}
            title={`${t('target_prep_time')}: ${targetPrepMinutes} ${t('minutes')}`}
            aria-label={t('target_prep_time')}
            className={`w-10 h-10 rounded-2xl flex items-center justify-center border transition-all shadow-xs cursor-pointer relative ${
              prepPopoverOpen
                ? 'bg-[#2A1B3D] text-white border-[#2A1B3D]'
                : 'bg-white text-[#2A1B3D] border-slate-200 hover:bg-purple-50 hover:border-[#2A1B3D]'
            }`}
          >
            <Timer className="w-5 h-5 text-amber-500" />
            <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.2 rounded-full bg-[#2A1B3D] text-white text-[9px] font-black shadow-xs">
              {targetPrepMinutes}
            </span>
          </button>

          {prepPopoverOpen && (
            <div className="absolute top-12 left-0 rtl:left-auto rtl:right-0 z-40 w-[300px] sm:w-[360px] bg-white rounded-2xl border border-slate-200 shadow-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#2A1B3D] text-white flex items-center justify-center flex-shrink-0">
                    <Timer className="w-4 h-4 text-amber-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xs sm:text-sm font-black text-[#2A1B3D]">
                        {t('target_prep_time')}
                      </h2>
                      <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-black">
                        {targetPrepMinutes} {t('minutes')}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-gray-500 mt-0.5">
                      {t('target_prep_desc')}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPrepPopoverOpen(false)}
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[10, 15, 20, 25, 30].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      handleSetTargetMins(mins);
                      setPrepPopoverOpen(false);
                    }}
                    className={`flex-1 min-w-[54px] px-2.5 py-2 rounded-xl text-xs font-black transition-all border cursor-pointer ${
                      targetPrepMinutes === mins
                        ? 'bg-[#2A1B3D] text-white border-[#2A1B3D] shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {mins} {t('minutes')}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setSoundEnabled(!soundEnabled)}
          title={t('sound_alerts')}
          aria-label={t('sound_alerts')}
          className={`w-10 h-10 rounded-2xl flex items-center justify-center border transition-all shadow-xs cursor-pointer ${
            soundEnabled
              ? 'bg-amber-500 text-white border-amber-500'
              : 'bg-white text-slate-400 border-slate-200 hover:bg-slate-50'
          }`}
        >
          {soundEnabled ? <Volume2 className="w-5 h-5 animate-pulse" /> : <VolumeX className="w-5 h-5" />}
        </button>
      </div>

      {/* KPI METRICS BAR */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border-2 border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-black text-slate-500 block mb-1 uppercase tracking-wider">
              {t('active_orders_count')}
            </span>
            <span className="text-3xl font-black text-[#2A1B3D]">{activeOrders.length}</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-purple-50 text-[#2A1B3D] flex items-center justify-center border border-purple-200">
            <ShoppingBag className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border-2 border-amber-300 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-black text-amber-700 block mb-1 uppercase tracking-wider">
              {t('preparing')}
            </span>
            <span className="text-3xl font-black text-amber-600">
              {activeOrders.filter((o) => o.status === 'Preparing').length}
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center border border-amber-300">
            <Flame className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border-2 border-emerald-300 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-black text-emerald-700 block mb-1 uppercase tracking-wider">
              {t('ready')}
            </span>
            <span className="text-3xl font-black text-emerald-600">
              {activeOrders.filter((o) => o.status === 'Ready').length}
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center border border-emerald-300">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div
          className={`p-4 rounded-2xl border-2 shadow-sm flex items-center justify-between transition-all ${
            delayedOrders.length > 0
              ? 'bg-rose-500 text-white border-rose-600 shadow-lg shadow-rose-500/25 animate-pulse'
              : 'bg-white border-slate-200 text-slate-700'
          }`}
        >
          <div>
            <span
              className={`text-xs font-black block mb-1 uppercase tracking-wider ${
                delayedOrders.length > 0 ? 'text-rose-100' : 'text-rose-600'
              }`}
            >
              {t('delayed_orders_count')}
            </span>
            <span className="text-3xl font-black">{delayedOrders.length}</span>
          </div>
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold ${
              delayedOrders.length > 0
                ? 'bg-white text-rose-600'
                : 'bg-rose-100 text-rose-600 border border-rose-300'
            }`}
          >
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* FILTER TABS */}
      <div className="flex items-center gap-2 border-b-2 border-slate-200 pb-3 overflow-x-auto">
        {[
          { id: 'All', label: t('all'), count: activeOrders.length, activeCls: 'bg-[#2A1B3D] text-white border-[#2A1B3D]' },
          { id: 'Preparing', label: t('preparing'), count: activeOrders.filter((o) => o.status === 'Preparing').length, activeCls: 'bg-amber-500 text-white border-amber-500' },
          { id: 'Ready', label: t('ready'), count: activeOrders.filter((o) => o.status === 'Ready').length, activeCls: 'bg-emerald-600 text-white border-emerald-600' },
          { id: 'Delayed', label: t('chef_delayed'), count: delayedOrders.length, activeCls: 'bg-rose-600 text-white border-rose-600' }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilterStatus(tab.id)}
            className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all border-2 flex items-center gap-2 cursor-pointer flex-shrink-0 ${
              filterStatus === tab.id
                ? `${tab.activeCls} shadow-sm`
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

      {/* ORDERS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredOrders.length === 0 ? (
          <div className="col-span-full py-20 text-center bg-white rounded-3xl border-2 border-dashed border-slate-300 text-slate-400">
            <Clock className="w-14 h-14 mx-auto mb-3 opacity-30 text-[#2A1B3D]" />
            <h4 className="font-extrabold text-lg text-slate-700">{t('kds_empty_title')}</h4>
            <p className="text-xs text-slate-400 mt-1">{t('kds_empty_subtitle')}</p>
          </div>
        ) : (
          paginatedOrders.map((order) => {
            const elapsedMins = Math.floor(getElapsedSeconds(order.created_at) / 60);
            return (
              <OrderTrackerCard
                key={order.id}
                order={order}
                nowMs={nowMs}
                t={t}
                language={language}
                isDelayed={isOrderDelayed(order)}
                elapsedMins={elapsedMins}
                targetPrepMinutes={targetPrepMinutes}
                onUpdateStatus={updateOrderStatus}
              />
            );
          })
        )}
      </div>

      <PaginationBar page={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} t={t} />
    </div>
  );
};
