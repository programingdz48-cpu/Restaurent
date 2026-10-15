import React, { useState, useEffect, useMemo, useRef, memo } from 'react';
import { useApp } from '../context/AppContext';
import { 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  Volume2, 
  VolumeX, 
  Flame,
  Check,
  Timer,
  ShoppingBag,
  Phone,
  MapPin,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

// Isolated timer component that only updates the badge text without re-rendering the whole card or screen
const LiveOrderTimer = memo(({ createdAt, t, badgeClass }) => {
  const [elapsed, setElapsed] = useState(() => {
    if (!createdAt) return 0;
    let s = String(createdAt);
    if (!s.endsWith('Z') && !s.includes('+') && !s.includes('-')) s += 'Z';
    const time = new Date(s).getTime();
    return isNaN(time) ? 0 : Math.max(0, Math.floor((Date.now() - time) / 1000));
  });

  useEffect(() => {
    const timer = setInterval(() => {
      if (!createdAt) return;
      let s = String(createdAt);
      if (!s.endsWith('Z') && !s.includes('+') && !s.includes('-')) s += 'Z';
      const time = new Date(s).getTime();
      if (!isNaN(time)) {
        setElapsed(Math.max(0, Math.floor((Date.now() - time) / 1000)));
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [createdAt]);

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

// Memoized individual order card for instant render performance
const OrderTrackerCard = memo(({ 
  order, 
  t, 
  language, 
  isDelayed, 
  elapsedMins, 
  targetPrepMinutes, 
  onUpdateStatus 
}) => {
  let dateStr = String(order.created_at || '');
  if (dateStr && !dateStr.endsWith('Z') && !dateStr.includes('+') && !dateStr.includes('-')) {
    dateStr += 'Z';
  }
  const startTimeStr = order.created_at && !isNaN(new Date(dateStr).getTime())
    ? new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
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
        {/* CARD HEADER: ORDER NUMBER & STATUS */}
        <div className="flex items-center justify-between pb-3 border-b-2 border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-black text-xl text-[#2A1B3D]">
                #{order.order_number}
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-300 text-slate-800 text-xs font-black">
                {order.table_number ? `${t('table_no')} #${order.table_number}` : order.order_type}
              </span>
            </div>
            <span className="text-xs font-bold text-slate-400 block mt-1">
              {t('started_at')}: <strong className="text-slate-700 font-extrabold">{startTimeStr}</strong>
            </span>
          </div>

          {/* LIVE TIMER BADGE */}
          <LiveOrderTimer createdAt={order.created_at} t={t} badgeClass={badgeTheme} />
        </div>

        {/* DELIVERY CONTACT & ADDRESS INFO BANNER */}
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

        {/* CHEF DELAYED ALERT BANNER */}
        {isDelayed && (
          <div className="mt-3 p-3.5 rounded-2xl bg-rose-600 text-white flex items-center justify-between shadow-md shadow-rose-600/25">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-6 h-6 flex-shrink-0" />
              <div>
                <span className="font-black text-sm block">{t('chef_delayed')}</span>
                <span className="text-xs font-semibold text-rose-100">
                  تأخر بـ +{Math.max(1, elapsedMins - targetPrepMinutes)} دقيقة عن الوقت المحدد ({targetPrepMinutes} د)
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ORDER ITEMS LIST */}
        <div className="mt-4 space-y-2">
          <span className="text-xs font-black text-slate-400 uppercase tracking-wider block">{t('order_items')}:</span>
          <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
            {order.items && order.items.map((item, itemIdx) => (
              <div key={itemIdx} className="flex items-center justify-between text-xs font-bold p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-900 font-black truncate">
                  {item.quantity}x {language === 'ar' ? item.dish_name_ar : language === 'fr' ? item.dish_name_fr : item.dish_name_en}
                </span>
                <span className="text-slate-700 font-black text-xs flex-shrink-0 bg-white px-2 py-0.5 rounded-lg border border-slate-200">
                  {(item.price * item.quantity).toFixed(2)} {t('currency')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* FOOTER ACTION BUTTONS */}
      <div className="pt-3 border-t-2 border-slate-100 flex items-center gap-2">
        {order.status !== 'Ready' && (
          <button
            onClick={() => onUpdateStatus(order.id, 'Ready')}
            className="flex-1 min-h-[48px] flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm shadow-sm transition-all active:scale-[0.98] cursor-pointer"
          >
            <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
              <Check className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="text-center leading-tight whitespace-pre-line font-black">
              {t('ready')}
            </span>
          </button>
        )}

        <button
          onClick={() => onUpdateStatus(order.id, 'Served')}
          className="flex-1 min-h-[48px] flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-[#2A1B3D] hover:bg-[#3D2957] text-white font-black text-xs sm:text-sm shadow-sm transition-all active:scale-[0.98] cursor-pointer"
        >
          <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
            <Check className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="text-center leading-tight whitespace-pre-line font-black">
            {t('mark_served')}
          </span>
        </button>
      </div>
    </div>
  );
});

export const OrderTrackerScreen = () => {
  const { t, language, orders, updateOrderStatus } = useApp();

  // Settings: Target prep time in minutes (default 15 mins)
  const [targetPrepMinutes, setTargetPrepMinutes] = useState(() => {
    const saved = localStorage.getItem('restoflow_target_prep_mins');
    return saved ? Number(saved) : 15;
  });

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [filterStatus, setFilterStatus] = useState('All'); // 'All', 'Preparing', 'Ready', 'Delayed'
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 24;

  // Global low-frequency tick every 10 seconds (for delays and sound chime, not every 2s)
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => {
      setTick(t => t + 1);
    }, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleSetTargetMins = (mins) => {
    setTargetPrepMinutes(mins);
    localStorage.setItem('restoflow_target_prep_mins', String(mins));
  };

  // Helper to calculate elapsed time from created_at
  const getElapsedSeconds = (createdAt) => {
    if (!createdAt) return 0;
    let dateStr = String(createdAt);
    if (!dateStr.endsWith('Z') && !dateStr.includes('+') && !dateStr.includes('-')) {
      dateStr += 'Z';
    }
    const createdTime = new Date(dateStr).getTime();
    if (isNaN(createdTime)) return 0;
    return Math.max(0, Math.floor((Date.now() - createdTime) / 1000));
  };

  // Filter active (non-served) orders
  const activeOrders = useMemo(() => {
    return orders.filter(o => o.status !== 'Served');
  }, [orders]);

  // Determine if order is delayed beyond targetPrepMinutes
  const isOrderDelayed = (order) => {
    if (order.status === 'Served' || order.status === 'Ready') return false;
    const elapsedSecs = getElapsedSeconds(order.created_at);
    return elapsedSecs > targetPrepMinutes * 60;
  };

  const delayedOrders = useMemo(() => {
    return activeOrders.filter(isOrderDelayed);
  }, [activeOrders, targetPrepMinutes, tick]);

  // Safe audio chime with auto-close to prevent browser AudioContext memory leak
  const lastSoundRef = useRef(0);
  useEffect(() => {
    if (!soundEnabled || delayedOrders.length === 0) return;
    const nowTs = Date.now();
    // Play chime at most once every 30 seconds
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

        // Crucial: cleanly close the audio context after playback to avoid browser memory leaks
        setTimeout(() => {
          audioCtx.close().catch(() => {});
        }, 700);
      }
    } catch (e) {}
  }, [delayedOrders.length, soundEnabled, tick]);

  // Filter orders by tab selection
  const filteredOrders = useMemo(() => {
    return activeOrders.filter(o => {
      if (filterStatus === 'Delayed') return isOrderDelayed(o);
      if (filterStatus === 'All') return true;
      return o.status === filterStatus;
    });
  }, [activeOrders, filterStatus, targetPrepMinutes, tick]);

  // Reset to page 1 if filter changes or out of bounds
  useEffect(() => {
    setCurrentPage(1);
  }, [filterStatus]);

  const totalPages = Math.ceil(filteredOrders.length / ITEMS_PER_PAGE) || 1;
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredOrders.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredOrders, currentPage]);

  return (
    <div className="space-y-6">
      
      {/* HIGH CONTRAST COMPACT TARGET PREPARATION TIME CONTROL PANEL */}
      <div className="bg-white rounded-2xl sm:rounded-3xl border-2 border-slate-300 p-3 sm:p-5 shadow-xs space-y-3">
        
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          
          {/* Header & Title */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#2A1B3D] text-white flex items-center justify-center shadow-md flex-shrink-0">
              <Timer className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-[#2A1B3D] tracking-tight">
                  {t('target_prep_time')}
                </h2>
                <span className="px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black">
                  {targetPrepMinutes} {t('minutes')}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs font-bold text-gray-500 hidden sm:block">
                {t('target_prep_desc')}
              </p>
            </div>
          </div>

          {/* Time Selector Controls (Compact Row) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {[10, 15, 20, 25, 30].map(mins => (
              <button
                key={mins}
                onClick={() => handleSetTargetMins(mins)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all border-2 flex-shrink-0 cursor-pointer ${
                  targetPrepMinutes === mins
                    ? 'bg-[#2A1B3D] text-white border-[#2A1B3D] shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {mins} {t('minutes')}
              </button>
            ))}

            {/* Audio Alert Toggle */}
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black border-2 transition-all flex-shrink-0 cursor-pointer ${
                soundEnabled
                  ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                  : 'bg-slate-100 text-slate-400 border-slate-300'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 animate-pulse" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden sm:inline">{t('sound_alerts')}</span>
            </button>
          </div>

        </div>

      </div>

      {/* KPI METRICS BAR */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        
        {/* Active Orders */}
        <div className="bg-white p-4 rounded-2xl border-2 border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-black text-slate-500 block mb-1 uppercase tracking-wider">{t('active_orders_count')}</span>
            <span className="text-3xl font-black text-[#2A1B3D]">{activeOrders.length}</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-purple-50 text-[#2A1B3D] flex items-center justify-center border border-purple-200">
            <ShoppingBag className="w-6 h-6" />
          </div>
        </div>

        {/* Preparing */}
        <div className="bg-white p-4 rounded-2xl border-2 border-amber-300 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-black text-amber-700 block mb-1 uppercase tracking-wider">{t('preparing')}</span>
            <span className="text-3xl font-black text-amber-600">
              {activeOrders.filter(o => o.status === 'Preparing').length}
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center border border-amber-300">
            <Flame className="w-6 h-6" />
          </div>
        </div>

        {/* Ready */}
        <div className="bg-white p-4 rounded-2xl border-2 border-emerald-300 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-black text-emerald-700 block mb-1 uppercase tracking-wider">{t('ready')}</span>
            <span className="text-3xl font-black text-emerald-600">
              {activeOrders.filter(o => o.status === 'Ready').length}
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center border border-emerald-300">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* Delayed / Chef Late Card */}
        <div className={`p-4 rounded-2xl border-2 shadow-sm flex items-center justify-between transition-all ${
          delayedOrders.length > 0 
            ? 'bg-rose-500 text-white border-rose-600 shadow-lg shadow-rose-500/25 animate-pulse' 
            : 'bg-white border-slate-200 text-slate-700'
        }`}>
          <div>
            <span className={`text-xs font-black block mb-1 uppercase tracking-wider ${delayedOrders.length > 0 ? 'text-rose-100' : 'text-rose-600'}`}>
              {t('delayed_orders_count')}
            </span>
            <span className="text-3xl font-black">{delayedOrders.length}</span>
          </div>
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold ${
            delayedOrders.length > 0 ? 'bg-white text-rose-600' : 'bg-rose-100 text-rose-600 border border-rose-300'
          }`}>
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>

      </div>

      {/* FILTER TABS */}
      <div className="flex items-center gap-2 border-b-2 border-slate-200 pb-3 overflow-x-auto">
        <button
          onClick={() => setFilterStatus('All')}
          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all border-2 flex items-center gap-2 cursor-pointer ${
            filterStatus === 'All'
              ? 'bg-[#2A1B3D] text-white border-[#2A1B3D] shadow-sm'
              : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-300'
          }`}
        >
          <span>{t('all')}</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-black ${
            filterStatus === 'All' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
          }`}>
            {activeOrders.length}
          </span>
        </button>

        <button
          onClick={() => setFilterStatus('Preparing')}
          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all border-2 flex items-center gap-2 cursor-pointer ${
            filterStatus === 'Preparing'
              ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
              : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-300'
          }`}
        >
          <span>{t('preparing')}</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-black ${
            filterStatus === 'Preparing' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
          }`}>
            {activeOrders.filter(o => o.status === 'Preparing').length}
          </span>
        </button>

        <button
          onClick={() => setFilterStatus('Ready')}
          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all border-2 flex items-center gap-2 cursor-pointer ${
            filterStatus === 'Ready'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
              : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-300'
          }`}
        >
          <span>{t('ready')}</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-black ${
            filterStatus === 'Ready' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
          }`}>
            {activeOrders.filter(o => o.status === 'Ready').length}
          </span>
        </button>

        <button
          onClick={() => setFilterStatus('Delayed')}
          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all border-2 flex items-center gap-2 cursor-pointer ${
            filterStatus === 'Delayed'
              ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
              : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border-rose-300'
          }`}
        >
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{t('chef_delayed')}</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-black ${
            filterStatus === 'Delayed' ? 'bg-white/20 text-white' : 'bg-rose-200 text-rose-900'
          }`}>
            {delayedOrders.length}
          </span>
        </button>
      </div>

      {/* ORDERS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredOrders.length === 0 ? (
          <div className="col-span-full py-20 text-center bg-white rounded-3xl border-2 border-dashed border-slate-300 text-slate-400">
            <Clock className="w-14 h-14 mx-auto mb-3 opacity-30 text-[#2A1B3D]" />
            <h4 className="font-extrabold text-lg text-slate-700">لا توجد طلبات في هذه القائمة حالياً</h4>
            <p className="text-xs text-slate-400 mt-1">الطلبات النشطة ستظهر هنا مباشرة مع عداد التوقيت التلقائي.</p>
          </div>
        ) : (
          paginatedOrders.map((order) => {
            const elapsedSecs = getElapsedSeconds(order.created_at);
            const elapsedMins = Math.floor(elapsedSecs / 60);
            const isDelayed = isOrderDelayed(order);

            return (
              <OrderTrackerCard
                key={order.id}
                order={order}
                t={t}
                language={language}
                isDelayed={isDelayed}
                elapsedMins={elapsedMins}
                targetPrepMinutes={targetPrepMinutes}
                onUpdateStatus={updateOrderStatus}
              />
            );
          })
        )}
      </div>

      {/* PAGINATION BAR (If > ITEMS_PER_PAGE orders) */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between bg-white px-4 py-3 rounded-2xl border-2 border-slate-200 shadow-xs">
          <div className="text-xs font-bold text-slate-500">
            عرض {((currentPage - 1) * ITEMS_PER_PAGE) + 1} إلى {Math.min(currentPage * ITEMS_PER_PAGE, filteredOrders.length)} من أصل {filteredOrders.length} طلبية نشطة
          </div>
          
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-2 rounded-xl border border-slate-200 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
            >
              <ChevronRight className="w-4 h-4 rtl:rotate-0 rotate-180" />
            </button>
            
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
              <button
                key={page}
                onClick={() => setCurrentPage(page)}
                className={`w-8 h-8 rounded-xl text-xs font-black transition-all ${
                  currentPage === page
                    ? 'bg-[#2A1B3D] text-white shadow-xs'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {page}
              </button>
            ))}

            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-2 rounded-xl border border-slate-200 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
            >
              <ChevronLeft className="w-4 h-4 rtl:rotate-0 rotate-180" />
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
