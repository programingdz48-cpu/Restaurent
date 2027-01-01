import React, { useState } from 'react';
import { useApp } from '../context/useApp';
import { Eye, EyeOff, LogIn, User, Lock, ChefHat, Wifi, Cloud, Server } from 'lucide-react';

export const LoginScreen = () => {
  const {
    login,
    t,
    language,
    changeLanguage,
    serverOrigin,
    updateServerOrigin,
    firebaseConfig,
    enterCloudMode
  } = useApp();
  const [mode, setMode] = useState('local'); // 'local' | 'cloud'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showServerBox, setShowServerBox] = useState(false);
  const [serverInput, setServerInput] = useState(() => serverOrigin || 'http://192.168.137.1:5000');
  const [fbUrl, setFbUrl] = useState(() => firebaseConfig?.dbUrl || '');
  const [fbToken, setFbToken] = useState(() => firebaseConfig?.authToken || '');
  const [fbBranch, setFbBranch] = useState(() => firebaseConfig?.branchId || 'main');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [shake, setShake] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      let activeOrigin = '';
      if (showServerBox || serverOrigin) {
        activeOrigin = updateServerOrigin(serverInput);
      }
      const result = await login(username, password, activeOrigin || undefined);
      if (!result.success) {
        setError(result.rateLimited ? t('login_rate_limited') : t('login_error'));
        setShake(true);
        setTimeout(() => setShake(false), 600);
      }
    } catch {
      setError(t('login_error'));
      setShake(true);
      setTimeout(() => setShake(false), 600);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCloud = (e) => {
    e.preventDefault();
    setError('');
    if (!fbUrl.trim()) {
      setError(t('firebase_url_required'));
      return;
    }
    enterCloudMode({ dbUrl: fbUrl.trim(), authToken: fbToken.trim(), branchId: fbBranch.trim() || 'main' });
  };

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: '#0f0d1a' }}>
      {/* Left Side - Restaurant Image */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden">
        {/* Background Image */}
        <img
          src="/login_bg.avif"
          alt="Restaurant"
          className="absolute inset-0 w-full h-full object-cover"
          style={{ objectPosition: 'calc(50% - 10px) center' }}
        />
        {/* Dark Overlay with Gradient */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/30 via-black/20 to-[#0f0d1a]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0f0d1a] via-transparent to-transparent" />
        
        {/* Logo overlay on image */}
        <div className="absolute top-8 left-8 flex items-center gap-3 z-10">
          <img src="/favicon.jpg" alt="Logo" className="w-10 h-10 rounded-xl" />
          <span className="text-white font-extrabold text-xl tracking-tight">RestoFlow</span>
        </div>

        {/* Bottom text on image */}
        <div className="absolute bottom-12 left-8 right-8 z-10">
          <h2 className="text-white text-3xl font-extrabold leading-tight mb-2">
            {t('login_hero_title_1')}
            <br />
            <span className="text-emerald-400">{t('login_hero_title_2')}</span>
          </h2>
          <p className="text-gray-300 text-sm font-medium max-w-sm">
            {t('login_hero_subtitle')}
          </p>
        </div>
      </div>

      {/* Right Side - Login Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-12 relative">
        {/* Language switcher in top-right */}
        <div className="absolute top-6 right-6 flex items-center bg-white/5 backdrop-blur-sm p-1 rounded-2xl border border-white/10">
          <button
            onClick={() => changeLanguage('en')}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all ${
              language === 'en' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'text-gray-400 hover:text-white'
            }`}
          >
            EN
          </button>
          <button
            onClick={() => changeLanguage('ar')}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all ${
              language === 'ar' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'text-gray-400 hover:text-white'
            }`}
          >
            عربي
          </button>
          <button
            onClick={() => changeLanguage('fr')}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all ${
              language === 'fr' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'text-gray-400 hover:text-white'
            }`}
          >
            FR
          </button>
        </div>

        {/* Mobile logo (shown only on small screens) */}
        <div className="lg:hidden absolute top-6 left-6 flex items-center gap-2">
          <img src="/favicon.jpg" alt="Logo" className="w-8 h-8 rounded-xl" />
          <span className="text-white font-bold text-lg">RestoFlow</span>
        </div>

        {/* Login Form Card */}
        <div className="w-full max-w-md">
          {/* Welcome Text */}
          <div className="mb-6 text-center mt-10 lg:mt-0">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 mx-auto mb-4 flex items-center justify-center shadow-xl shadow-emerald-500/20">
              <ChefHat className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white mb-2 tracking-tight">
              {t('login_welcome')}
            </h1>
            <p className="text-gray-400 text-xs sm:text-sm font-medium">
              {t('login_subtitle')}
            </p>
          </div>

          {/* Mode Toggle: Inside Restaurant (Local LAN/Hotspot) vs Remote Cloud (Firebase) */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-white/5 border border-white/10 mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('local');
                setError('');
              }}
              className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'local'
                  ? 'bg-emerald-500 text-white shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Wifi className="w-3.5 h-3.5" />
              <span>{t('local_mode')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('cloud');
                setError('');
              }}
              className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'cloud'
                  ? 'bg-emerald-500 text-white shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>{t('cloud_mode')}</span>
            </button>
          </div>

          {mode === 'cloud' ? (
            <form onSubmit={handleOpenCloud} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                  {t('firebase_db_url')}
                </label>
                <input
                  type="url"
                  required
                  value={fbUrl}
                  onChange={(e) => setFbUrl(e.target.value)}
                  placeholder="https://your-project-default-rtdb.firebaseio.com"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder-gray-500 px-4 py-3 rounded-2xl text-xs font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                    {t('firebase_branch_id')}
                  </label>
                  <input
                    type="text"
                    value={fbBranch}
                    onChange={(e) => setFbBranch(e.target.value)}
                    placeholder="main"
                    className="w-full bg-white/5 border border-white/10 text-white placeholder-gray-500 px-3.5 py-2.5 rounded-2xl text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                    {t('firebase_auth_token')}
                  </label>
                  <input
                    type="password"
                    value={fbToken}
                    onChange={(e) => setFbToken(e.target.value)}
                    placeholder="••••••"
                    className="w-full bg-white/5 border border-white/10 text-white placeholder-gray-500 px-3.5 py-2.5 rounded-2xl text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {error && (
                <div className="text-red-400 text-xs font-bold bg-red-500/10 border border-red-500/20 px-4 py-3 rounded-2xl">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white font-extrabold text-sm shadow-xl shadow-emerald-500/20 transition-all cursor-pointer"
              >
                <Cloud className="w-4 h-4" />
                <span>{t('open_cloud_dashboard')}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Optional Local Server IP Config (especially for Capacitor APK over Hotspot/LAN) */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowServerBox((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                >
                  <Server className="w-3.5 h-3.5" />
                  <span>
                    {t('server_url')}: {serverOrigin || 'Auto'}
                  </span>
                </button>
                {showServerBox && (
                  <input
                    type="text"
                    value={serverInput}
                    onChange={(e) => setServerInput(e.target.value)}
                    placeholder="http://192.168.137.1:5000"
                    className="w-full bg-white/5 border border-emerald-500/40 text-white placeholder-gray-500 px-3.5 py-2.5 rounded-2xl text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                )}
              </div>
            {/* Username Field */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                {t('username')}
              </label>
              <div className="relative">
                <User className="w-4.5 h-4.5 absolute top-3.5 left-4 text-gray-500" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t('username')}
                  className="w-full bg-white/5 border border-white/10 text-white placeholder-gray-500 pl-12 pr-4 py-3 rounded-2xl text-sm font-medium focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                  required
                  autoComplete="username"
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                {t('password')}
              </label>
              <div className="relative">
                <Lock className="w-4.5 h-4.5 absolute top-3.5 left-4 text-gray-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder-gray-500 pl-12 pr-12 py-3 rounded-2xl text-sm font-medium focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute top-3 right-4 text-gray-500 hover:text-gray-300 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div
                className={`flex items-center gap-2 text-red-400 text-xs font-bold bg-red-500/10 border border-red-500/20 px-4 py-3 rounded-2xl ${
                  shake ? 'animate-shake' : ''
                }`}
              >
                <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                {error}
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white font-extrabold text-sm shadow-xl shadow-emerald-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:scale-[1.02] active:scale-[0.98]"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <LogIn className="w-4.5 h-4.5" />
                  {t('login_btn')}
                </>
              )}
            </button>
          </form>
          )}

          {/* Footer */}
          <p className="text-center text-gray-600 text-xs font-medium mt-8">
            RestoFlow POS & ERP System © 2025
          </p>
        </div>
      </div>

      {/* Custom animation for shake */}
      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          10%, 30%, 50%, 70%, 90% { transform: translateX(-4px); }
          20%, 40%, 60%, 80% { transform: translateX(4px); }
        }
        .animate-shake {
          animation: shake 0.5s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
        }
      `}</style>
    </div>
  );
};
