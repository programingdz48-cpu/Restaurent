import React from 'react';
import { useApp } from '../context/useApp';
import { Search, ShoppingCart, LogOut } from 'lucide-react';

export const Header = ({ sidebarOpen = true, onToggleSidebar }) => {
  const { 
    t, 
    language, 
    changeLanguage, 
    currentRole,
    currentUser,
    searchQuery,
    setSearchQuery,
    cartItemCount,
    logout
  } = useApp();

  return (
    <header className="bg-white border-b border-gray-100 px-3 sm:px-6 py-2.5 sm:py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 md:gap-4 sticky top-0 z-20 shadow-xs">
      {/* Header Actions & Profile (Top row on mobile, right side on desktop) */}
      <div className="flex items-center justify-between md:justify-end gap-2 sm:gap-4 md:order-2">
        {/* Language Switcher */}
        <div className="flex items-center bg-[#F8F9FA] p-1 rounded-2xl border border-gray-200/60 flex-shrink-0">
          <button
            onClick={() => changeLanguage('en')}
            className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-bold rounded-xl transition-all cursor-pointer ${
              language === 'en' ? 'bg-white text-[#2A1B3D] shadow-xs' : 'text-gray-400 hover:text-gray-700'
            }`}
          >
            EN
          </button>
          <button
            onClick={() => changeLanguage('ar')}
            className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-bold rounded-xl transition-all cursor-pointer ${
              language === 'ar' ? 'bg-white text-[#2A1B3D] shadow-xs' : 'text-gray-400 hover:text-gray-700'
            }`}
          >
            عربي
          </button>
          <button
            onClick={() => changeLanguage('fr')}
            className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-bold rounded-xl transition-all cursor-pointer ${
              language === 'fr' ? 'bg-white text-[#2A1B3D] shadow-xs' : 'text-gray-400 hover:text-gray-700'
            }`}
          >
            FR
          </button>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {/* Cart Badge */}
          {cartItemCount > 0 && (
            <div className="relative flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#2A1B3D]/5 border border-[#2A1B3D]/10 flex-shrink-0">
              <ShoppingCart className="w-4 h-4 text-[#2A1B3D]" />
              <span className="absolute -top-1.5 -right-1.5 rtl:-left-1.5 rtl:right-auto w-5 h-5 rounded-full bg-[#2A1B3D] text-white text-[10px] font-extrabold flex items-center justify-center shadow-md">
                {cartItemCount > 99 ? '99+' : cartItemCount}
              </span>
            </div>
          )}

          {/* User Profile */}
          <div className="flex items-center gap-2 ps-2 border-s border-gray-100 min-w-0">
            <div className="text-end min-w-0">
              <h4 className="text-[11px] sm:text-xs font-extrabold text-gray-900 leading-tight truncate max-w-[110px] sm:max-w-none">
                {currentUser?.name}
              </h4>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[#2A1B3D]/10 text-[#2A1B3D] inline-block whitespace-nowrap max-w-[95px] sm:max-w-none truncate">
                {t(currentRole?.toLowerCase())}
              </span>
            </div>
          </div>

          {/* Logout Button */}
          <button
            onClick={logout}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 border border-red-100 text-xs font-bold transition-all active:scale-95 flex-shrink-0 cursor-pointer"
            title={t('logout')}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('logout')}</span>
          </button>
        </div>
      </div>

      {/* Search Input (Full width on mobile row 2, left side on desktop) */}
      <div className="flex items-center gap-3 w-full md:flex-1 md:max-w-md md:order-1">
        {!sidebarOpen && (
          <button
            type="button"
            onClick={onToggleSidebar}
            title={t('appName')}
            aria-label={t('appName')}
            className="hidden lg:flex items-center justify-center w-10 h-10 rounded-2xl bg-white border border-gray-200 shadow-sm hover:shadow-md hover:border-[#2A1B3D]/40 transition-all flex-shrink-0 cursor-pointer overflow-hidden"
          >
            <img
              src="/favicon.jpg"
              alt={t('appName')}
              className="w-full h-full object-cover"
            />
          </button>
        )}
        <div className="relative w-full">
          <Search className="w-4 h-4 absolute top-3 left-3.5 text-gray-400 rtl:right-3.5 rtl:left-auto" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('search_food')}
            className="w-full bg-[#F8F9FA] text-xs sm:text-sm text-gray-800 placeholder-gray-400 pl-10 pr-4 py-2 sm:py-2.5 rtl:pr-10 rtl:pl-4 rounded-2xl border border-gray-200/60 focus:outline-none focus:border-[#2A1B3D] focus:ring-2 focus:ring-[#2A1B3D]/10 transition-all"
          />
        </div>
      </div>
    </header>
  );
};
