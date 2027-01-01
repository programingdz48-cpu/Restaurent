import React, { useState, useEffect } from 'react';
import { useApp } from '../context/useApp';
import {
  ShoppingBag,
  ChefHat,
  Armchair,
  QrCode,
  Smartphone,
  Wifi,
  Radio,
  X,
  Copy,
  Check,
  SlidersHorizontal
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

export const Sidebar = ({ activeTab, setActiveTab, isOpen = true, onToggleSidebar }) => {
  const { t, currentRole, language, addToast, fetchServerInfo } = useApp();
  const [showQRModal, setShowQRModal] = useState(false);
  const [interfaces, setInterfaces] = useState([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let mounted = true;
    const activePort =
      window.location.port || (window.location.protocol === 'https:' ? '443' : '80');

    const normalizeInterfaceUrl = (rawUrl, ipFallback) => {
      try {
        const parsed = new URL(rawUrl || `http://${ipFallback || window.location.hostname}:${activePort}`);
        parsed.port = activePort === '80' || activePort === '443' ? '' : activePort;
        return parsed.toString().replace(/\/$/, '');
      } catch {
        return `http://${ipFallback || window.location.hostname}:${activePort}`;
      }
    };

    fetchServerInfo().then((data) => {
      if (!mounted || !data) return;
      if (data.interfaces && data.interfaces.length > 0) {
        const normalized = data.interfaces.map((iface) => ({
          ...iface,
          url: normalizeInterfaceUrl(iface.url, iface.ip)
        }));
        setInterfaces(normalized);
        setSelectedIdx((prev) => (prev < normalized.length ? prev : 0));
      } else if (data.frontend_url) {
        setInterfaces([
          {
            type: 'wifi',
            label_ar: 'شبكة الواي فاي (Wi-Fi)',
            label_en: 'Wi-Fi Network',
            label_fr: 'Réseau Wi-Fi',
            url: normalizeInterfaceUrl(data.frontend_url)
          }
        ]);
        setSelectedIdx(0);
      }
    });
    return () => {
      mounted = false;
    };
  }, [fetchServerInfo, showQRModal]);

  const activeInterface = interfaces[selectedIdx] ||
    interfaces[0] || {
      url: `http://${window.location.hostname}:${window.location.port || '5173'}`,
      label_ar: 'الشبكة المحلية',
      label_en: 'Local Network',
      label_fr: 'Réseau Local'
    };

  const handleCopy = async (url) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      addToast(t('link_copied'), 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      addToast(t('toast_error_generic'), 'error');
    }
  };

  const navItems = [
    { id: 'pos', label: t('orders'), icon: ShoppingBag, roles: ['Manager', 'Cashier'] },
    { id: 'tables', label: t('tables_management'), icon: Armchair, roles: ['Manager', 'Cashier'] },
    { id: 'kds', label: t('kds_dashboard'), icon: ChefHat, roles: ['Manager', 'Chef'] },
    { id: 'other', label: t('other'), icon: SlidersHorizontal, roles: ['Manager'] }
  ];

  const visibleNavItems = navItems.filter((item) => item.roles.includes(currentRole));

  const getInterfaceLabel = (item) => {
    if (language === 'ar') return item.label_ar || item.alias || item.ip;
    if (language === 'fr') return item.label_fr || item.alias || item.ip;
    return item.label_en || item.alias || item.ip;
  };

  return (
    <>
      {/* DESKTOP SIDEBAR */}
      {isOpen && (
        <aside className="hidden lg:flex w-64 bg-white border-e border-slate-200 flex-col justify-between p-4 h-screen sticky top-0 z-30 flex-shrink-0 shadow-xs overflow-y-auto">
          <div>
            <button
              type="button"
              onClick={onToggleSidebar}
              title={t('appName')}
              className="w-full flex items-center gap-3 px-2 py-4 mb-6 rounded-2xl hover:bg-slate-50 transition-colors text-start cursor-pointer"
            >
              <img
                src="/favicon.jpg"
                alt="Logo"
                className="w-10 h-10 rounded-2xl shadow-lg shadow-[#2A1B3D]/20 object-cover flex-shrink-0"
              />
              <div>
                <h1 className="font-extrabold text-xl text-[#2A1B3D] tracking-tight">{t('appName')}</h1>
              </div>
            </button>

            <nav className="space-y-1.5">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-2xl text-sm font-semibold transition-all duration-200 ${
                      isActive
                        ? 'bg-[#2A1B3D] text-white shadow-md shadow-[#2A1B3D]/15'
                        : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                    }`}
                  >
                    <Icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-white' : 'text-gray-400'}`} />
                    <span className="text-start truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="pt-4 border-t border-gray-100 mt-4">
            <button
              onClick={() => setShowQRModal(true)}
              className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl bg-gradient-to-r from-[#2A1B3D] to-[#442D63] text-white hover:opacity-95 transition-all shadow-md shadow-[#2A1B3D]/20 text-start group cursor-pointer"
            >
              <div className="p-2 bg-white/10 rounded-xl group-hover:scale-110 transition-transform">
                <QrCode className="w-5 h-5 text-amber-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold truncate">{t('mobile_access')}</p>
                <p className="text-[10px] text-amber-300 font-medium truncate">QR Code (Hotspot / Wi-Fi)</p>
              </div>
            </button>
          </div>
        </aside>
      )}

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t-2 border-slate-200 px-1.5 py-1.5 flex items-center justify-around gap-1 shadow-2xl">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex-1 min-w-0 flex flex-col items-center gap-0.5 px-1.5 py-1.5 rounded-2xl transition-all ${
                isActive ? 'bg-[#2A1B3D] text-white shadow-md' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-5 h-5 flex-shrink-0" />
              <span className="text-[10px] font-black tracking-tight leading-tight text-center truncate w-full">
                {item.label}
              </span>
            </button>
          );
        })}
        <button
          onClick={() => setShowQRModal(true)}
          className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-2xl text-amber-600 hover:bg-amber-50 transition-all flex-shrink-0"
        >
          <QrCode className="w-5 h-5" />
          <span className="text-[10px] font-black tracking-tight leading-tight">QR</span>
        </button>
      </nav>

      {/* DUAL QR CODE MODAL */}
      {showQRModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-gray-100 relative text-center">
            <button
              onClick={() => setShowQRModal(false)}
              className="absolute top-4 right-4 p-2 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="inline-flex p-3 rounded-2xl bg-amber-50 text-amber-600 mb-2">
              <Smartphone className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-1">{t('mobile_access')}</h3>
            <p className="text-xs text-gray-500 mb-4 leading-relaxed">{t('scan_qr_desc')}</p>

            {interfaces.length > 1 && (
              <div className="grid grid-cols-2 gap-2 p-1.5 bg-gray-100 rounded-2xl mb-4">
                {interfaces.map((iface, idx) => {
                  const isHotspot = iface.type === 'hotspot';
                  const isSelected = selectedIdx === idx;
                  const Icon = isHotspot ? Radio : Wifi;
                  return (
                    <button
                      key={idx}
                      onClick={() => setSelectedIdx(idx)}
                      className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#2A1B3D] text-white shadow-md scale-[1.02]'
                          : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/60'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 ${
                          isSelected ? (isHotspot ? 'text-amber-400' : 'text-emerald-400') : 'text-gray-400'
                        }`}
                      />
                      <span className="truncate">{isHotspot ? t('hotspot_tab') : t('wifi_tab')}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mb-3">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                  activeInterface.type === 'hotspot'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {activeInterface.type === 'hotspot' ? <Radio className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
                <span>{getInterfaceLabel(activeInterface)}</span>
              </span>
            </div>

            <div className="bg-gradient-to-b from-gray-50 to-gray-100 p-5 rounded-2xl border border-gray-200/80 inline-block shadow-inner mb-4">
              <QRCodeSVG
                value={activeInterface.url}
                size={190}
                level="M"
                includeMargin
                bgColor="#FFFFFF"
                fgColor="#2A1B3D"
              />
            </div>

            <p className="text-[11px] font-semibold text-gray-500 mb-3">
              {activeInterface.type === 'hotspot' ? t('hotspot_desc_detail') : t('wifi_desc_detail')}
            </p>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-2.5 flex items-center justify-between gap-2 text-xs font-mono text-slate-700 mb-4">
              <span className="truncate flex-1 font-bold text-slate-800">{activeInterface.url}</span>
              <button
                onClick={() => handleCopy(activeInterface.url)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#2A1B3D] text-white hover:bg-[#3d2859] transition-colors text-[11px] font-sans font-bold flex-shrink-0 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? t('link_copied') : t('copy_link')}</span>
              </button>
            </div>

            <button
              onClick={() => setShowQRModal(false)}
              className="w-full py-3 rounded-2xl bg-gray-100 text-gray-700 font-bold text-sm hover:bg-gray-200 transition-colors"
            >
              {t('close')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
