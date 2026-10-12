import React from 'react';
import { useApp } from '../context/AppContext';
import { Search, ShoppingCart, LogOut } from 'lucide-react';

export const Header = () => {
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
    <header className="bg-white border-b-2 border-slate-200 px-3 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between sticky top-0 z-40 shadow-xs gap-2">
      
      {/* Mobile Brand Logo & Search Input */}
      <div className="flex items-center gap-2 flex-1 max-w-md">
        
        {/* Mobile Brand Logo (Visible on < lg) */}
        <div className="lg:hidden flex items-center gap-2 flex-shrink-0">
          <img src="/favicon.jpg" alt="Logo" className="w-8 h-8 rounded-xl shadow-sm object-cover" />
        </div>

        {/* Responsive Search Input */}
        <div className="relative w-full">
          <Search className="w-4 h-4 absolute top-2.5 left-3 text-gray-400 rtl:right-3 rtl:left-auto sm:top-3.5 sm:left-3.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('search_food')}
            className="w-full bg-[#F8F9FA] text-xs sm:text-sm text-gray-800 placeholder-gray-400 pl-8 pr-2 py-2 sm:pl-10 sm:pr-4 sm:py-2.5 rtl:pr-8 rtl:pl-2 rtl:sm:pr-10 rtl:sm:pl-4 rounded-xl sm:rounded-2xl border border-gray-200 focus:outline-none focus:border-[#2A1B3D] transition-all"
          />
        </div>
      </div>

      {/* Header Actions & Profile */}
      <div className="flex items-center gap-2 sm:gap-4 flex-shrink-0">

        {/* Cart Badge */}
        {cartItemCount > 0 && (
          <div className="relative flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#2A1B3D]/5 border border-[#2A1B3D]/10">
            <ShoppingCart className="w-4 h-4 text-[#2A1B3D]" />
            <span className="absolute -top-1.5 -right-1.5 rtl:-left-1.5 rtl:right-auto w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full bg-[#2A1B3D] text-white text-[9px] sm:text-[10px] font-extrabold flex items-center justify-center shadow-md">
              {cartItemCount > 99 ? '99+' : cartItemCount}
            </span>
          </div>
        )}

        {/* Language Switcher */}
        <div className="flex items-center bg-[#F8F9FA] p-0.5 sm:p-1 rounded-xl sm:rounded-2xl border border-gray-200">
          <button
            onClick={() => changeLanguage('en')}
            className={`px-1.5 sm:px-2.5 py-0.5 sm:py-1 text-[11px] sm:text-xs font-bold rounded-lg sm:rounded-xl transition-all ${
              language === 'en' ? 'bg-white text-[#2A1B3D] shadow-xs' : 'text-gray-400 hover:text-gray-700'
            }`}
          >
            EN
          </button>
          <button
            onClick={() => changeLanguage('ar')}
            className={`px-1.5 sm:px-2.5 py-0.5 sm:py-1 text-[11px] sm:text-xs font-bold rounded-lg sm:rounded-xl transition-all ${
              language === 'ar' ? 'bg-white text-[#2A1B3D] shadow-xs' : 'text-gray-400 hover:text-gray-700'
            }`}
          >
            عربي
          </button>
          <button
            onClick={() => changeLanguage('fr')}
            className={`px-1.5 sm:px-2.5 py-0.5 sm:py-1 text-[11px] sm:text-xs font-bold rounded-lg sm:rounded-xl transition-all ${
              language === 'fr' ? 'bg-white text-[#2A1B3D] shadow-xs' : 'text-gray-400 hover:text-gray-700'
            }`}
          >
            FR
          </button>
        </div>

        {/* User Profile */}
        <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-gray-100 rtl:border-l-0 rtl:border-r rtl:pr-2">
          <div className="text-right rtl:text-left">
            <h4 className="text-xs font-extrabold text-gray-900 leading-tight">{currentUser?.name}</h4>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[#2A1B3D]/10 text-[#2A1B3D]">
              {t(currentRole?.toLowerCase())}
            </span>
          </div>
        </div>

        {/* Logout Button */}
        <button
          onClick={logout}
          className="flex items-center gap-1 p-2 sm:px-3 sm:py-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 border border-red-100 text-xs font-bold transition-all"
          title={t('logout')}
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden md:inline">{t('logout')}</span>
        </button>
      </div>
    </header>
  );
};
