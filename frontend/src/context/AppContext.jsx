import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AppContext } from './useApp';
import { translations } from './translations';

const DEFAULT_API_BASE = import.meta.env.VITE_API_URL || '/api';

const isCapacitorRuntime = () =>
  typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());

const normalizeServerOrigin = (raw) => {
  let val = String(raw || '').trim().replace(/\/+$/, '');
  if (!val) return '';
  if (!/^https?:\/\//i.test(val)) {
    val = `http://${val}`;
  }
  if (val.toLowerCase().endsWith('/api')) {
    val = val.slice(0, -4).replace(/\/+$/, '');
  }
  return val;
};

const loadStoredFirebaseConfig = () => {
  try {
    const raw = localStorage.getItem('restoflow_firebase_cfg');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        dbUrl: parsed.dbUrl || '',
        authToken: parsed.authToken || '',
        branchId: parsed.branchId || 'main'
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { dbUrl: '', authToken: '', branchId: 'main' };
};

export const AppProvider = ({ children }) => {
  const [language, setLanguage] = useState('en');
  const [serverOrigin, setServerOrigin] = useState(() => {
    const saved = localStorage.getItem('restoflow_server_url') || '';
    if (saved) return normalizeServerOrigin(saved);
    return isCapacitorRuntime() ? 'http://192.168.137.1:5000' : '';
  });
  const [firebaseConfig, setFirebaseConfig] = useState(loadStoredFirebaseConfig);
  const [cloudMode, setCloudMode] = useState(false);

  const apiBase = useMemo(() => {
    if (serverOrigin) return `${serverOrigin}/api`;
    return DEFAULT_API_BASE;
  }, [serverOrigin]);

  // Auth State (HttpOnly cookie managed by backend)
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [currentRole, setCurrentRole] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Data State
  const [categories, setCategories] = useState([]);
  const [dishes, setDishes] = useState([]);
  const [orders, setOrders] = useState([]);
  const [tables, setTables] = useState([]);
  const [users, setUsers] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [dailySummary, setDailySummary] = useState(null);
  const [reports, setReports] = useState(null);
  const [settings, setSettings] = useState({
    kitchen_printer_ip: '192.168.123.100',
    kitchen_printer_port: '9100',
    kitchen_printer_enabled: 'true',
    firebase_sync_enabled: 'false',
    firebase_db_url: '',
    firebase_auth_token: '',
    firebase_branch_id: 'main'
  });

  // UI State
  const [cart, setCart] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [reportFilter, setReportFilter] = useState({ period: 'all' });
  const [toasts, setToasts] = useState([]);

  const reportPeriod = reportFilter.period || 'all';

  const refreshIntervalRef = useRef(null);
  const inventoryFilterRef = useRef({ period: 'today' });

  const addToast = useCallback((message, type = 'success', duration = 2500) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type, duration }]);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const t = useCallback((key) => {
    const dict = translations[language] || translations.en;
    return dict[key] || translations.en[key] || key;
  }, [language]);

  const changeLanguage = useCallback((lang) => {
    setLanguage(lang);
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, []);

  const clearSessionState = useCallback(() => {
    localStorage.removeItem('restoflow_token');
    localStorage.removeItem('restoflow_user');
    localStorage.removeItem('restoflow_native_token');
    setCurrentUser(null);
    setCurrentRole(null);
    setIsAuthenticated(false);
    setCart([]);
    setOrders([]);
    setCategories([]);
    setDishes([]);
    setTables([]);
    setUsers([]);
    setIngredients([]);
    setDailySummary(null);
    setReports(null);
    if (refreshIntervalRef.current) {
      clearInterval(refreshIntervalRef.current);
      refreshIntervalRef.current = null;
    }
  }, []);

  const updateServerOrigin = useCallback((rawUrl) => {
    const normalized = normalizeServerOrigin(rawUrl);
    if (normalized) {
      localStorage.setItem('restoflow_server_url', normalized);
    } else {
      localStorage.removeItem('restoflow_server_url');
    }
    setServerOrigin(normalized);
    return normalized;
  }, []);

  const saveFirebaseConfig = useCallback((cfg) => {
    const clean = {
      dbUrl: String(cfg?.dbUrl || '').trim().replace(/\/+$/, ''),
      authToken: String(cfg?.authToken || '').trim(),
      branchId:
        String(cfg?.branchId || 'main')
          .trim()
          .replace(/[^a-zA-Z0-9_-]/g, '') || 'main'
    };
    setFirebaseConfig(clean);
    localStorage.setItem('restoflow_firebase_cfg', JSON.stringify(clean));
    return clean;
  }, []);

  const enterCloudMode = useCallback((cfg) => {
    if (cfg) saveFirebaseConfig(cfg);
    setCloudMode(true);
  }, [saveFirebaseConfig]);

  const exitCloudMode = useCallback(() => {
    setCloudMode(false);
  }, []);

  const logout = useCallback(async () => {
    try {
      const nativeToken = localStorage.getItem('restoflow_native_token');
      await fetch(`${apiBase}/auth/logout`, {
        method: 'POST',
        headers: nativeToken ? { Authorization: `Bearer ${nativeToken}` } : undefined,
        credentials: 'include'
      });
    } catch {
      // Clear local state regardless
    } finally {
      clearSessionState();
    }
  }, [apiBase, clearSessionState]);

  const apiFetch = useCallback(async (path, options = {}) => {
    const headers = { ...(options.headers || {}) };
    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const nativeToken = localStorage.getItem('restoflow_native_token');
    if (nativeToken && !headers.Authorization) {
      headers.Authorization = `Bearer ${nativeToken}`;
    }

    const res = await fetch(`${apiBase}${path}`, {
      ...options,
      headers,
      credentials: 'include'
    });

    if (res.status === 401) {
      clearSessionState();
      addToast(t('toast_session_expired'), 'error');
      throw new Error('Unauthorized');
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || data.message || t('toast_error_generic'));
    }
    return data;
  }, [addToast, apiBase, clearSessionState, t]);

  // Verify HttpOnly session cookie (or native Bearer token) on startup
  useEffect(() => {
    let active = true;
    localStorage.removeItem('restoflow_token');
    localStorage.removeItem('restoflow_user');

    const verifyStoredSession = async () => {
      try {
        const nativeToken = localStorage.getItem('restoflow_native_token');
        const res = await fetch(`${apiBase}/auth/me`, {
          headers: nativeToken ? { Authorization: `Bearer ${nativeToken}` } : undefined,
          credentials: 'include'
        });
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.user) {
          setCurrentUser(data.user);
          setCurrentRole(data.user.role);
          setIsAuthenticated(true);
        }
      } catch {
        // Offline or unauthenticated
      } finally {
        if (active) setAuthLoading(false);
      }
    };

    verifyStoredSession();
    return () => {
      active = false;
    };
  }, [apiBase]);

  const login = useCallback(async (username, password, originOverride) => {
    const activeBase = originOverride ? `${normalizeServerOrigin(originOverride)}/api` : apiBase;
    try {
      const res = await fetch(`${activeBase}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password })
      });

      if (res.status === 429) {
        return { success: false, rateLimited: true };
      }
      if (!res.ok) {
        return { success: false };
      }
      const data = await res.json();
      if (!data.user) {
        return { success: false };
      }
      if (data.token && (isCapacitorRuntime() || Boolean(serverOrigin) || Boolean(originOverride))) {
        localStorage.setItem('restoflow_native_token', data.token);
      }

      setCurrentUser(data.user);
      setCurrentRole(data.user.role);
      setIsAuthenticated(true);
      return { success: true };
    } catch (err) {
      console.error('Login failed:', err);
      return { success: false };
    }
  }, [apiBase, serverOrigin]);

  const buildReportQuery = useCallback((filterOrPeriod) => {
    const params = new URLSearchParams();
    params.set('tz_offset', String(new Date().getTimezoneOffset()));
    if (typeof filterOrPeriod === 'string') {
      params.set('period', filterOrPeriod || 'all');
    } else if (filterOrPeriod && typeof filterOrPeriod === 'object') {
      if (filterOrPeriod.date) params.set('date', filterOrPeriod.date);
      else if (filterOrPeriod.month) params.set('month', filterOrPeriod.month);
      else if (filterOrPeriod.start_date || filterOrPeriod.end_date) {
        if (filterOrPeriod.start_date) params.set('start_date', filterOrPeriod.start_date);
        if (filterOrPeriod.end_date) params.set('end_date', filterOrPeriod.end_date);
      } else {
        params.set('period', filterOrPeriod.period || 'all');
      }
    } else {
      params.set('period', 'all');
    }
    return params.toString();
  }, []);

  const fetchInventoryData = useCallback(async (filterOrPeriod) => {
    const activeInvFilter = filterOrPeriod !== undefined ? filterOrPeriod : inventoryFilterRef.current;
    if (filterOrPeriod !== undefined) {
      inventoryFilterRef.current = filterOrPeriod;
    }
    try {
      const tz = new Date().getTimezoneOffset();
      const qs = buildReportQuery(activeInvFilter);
      const [ingRes, sumRes] = await Promise.all([
        apiFetch(`/ingredients?tz_offset=${encodeURIComponent(tz)}`),
        apiFetch(`/inventory/daily-summary?${qs}`)
      ]);
      if (Array.isArray(ingRes)) setIngredients(ingRes);
      if (sumRes && !sumRes.error) setDailySummary(sumRes);
    } catch {
      // Handled silently if role lacks access
    }
  }, [apiFetch, buildReportQuery]);

  const fetchData = useCallback(async (roleOverride, filterOverride = { period: 'all' }) => {
    const activeRole = roleOverride || currentRole;
    setLoading(true);
    try {
      const baseRequests = [
        apiFetch('/categories'),
        apiFetch('/dishes'),
        apiFetch('/orders?status=Pending,Preparing,Ready&limit=200'),
        apiFetch('/tables'),
        apiFetch('/settings')
      ];

      const managerRequests =
        activeRole === 'Manager'
          ? [
              apiFetch(`/reports?${buildReportQuery(filterOverride)}`),
              apiFetch('/users'),
              apiFetch(`/ingredients?tz_offset=${encodeURIComponent(new Date().getTimezoneOffset())}`),
              apiFetch(`/inventory/daily-summary?${buildReportQuery({ period: 'today' })}`)
            ]
          : [];

      const results = await Promise.all([...baseRequests, ...managerRequests]);
      const [catsRes, dishesRes, ordersRes, tablesRes, setRes, repRes, usersRes, ingRes, sumRes] = results;

      if (Array.isArray(catsRes)) setCategories(catsRes);
      if (Array.isArray(dishesRes)) setDishes(dishesRes);
      if (Array.isArray(ordersRes)) setOrders(ordersRes);
      if (Array.isArray(tablesRes)) setTables(tablesRes);
      if (setRes && !setRes.error && setRes.kitchen_printer_ip) setSettings(setRes);
      if (repRes && !repRes.error) setReports(repRes);
      if (Array.isArray(usersRes)) setUsers(usersRes);
      if (Array.isArray(ingRes)) setIngredients(ingRes);
      if (sumRes && !sumRes.error) setDailySummary(sumRes);
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        addToast(err.message || t('toast_error_generic'), 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [addToast, apiFetch, buildReportQuery, currentRole, t]);

  // Lightweight live polling with reference comparison to avoid unnecessary re-renders
  const fetchLiveSilent = useCallback(async () => {
    try {
      const [ordersRes, tablesRes] = await Promise.all([
        apiFetch('/orders?status=Pending,Preparing,Ready&limit=200'),
        apiFetch('/tables')
      ]);

      if (Array.isArray(ordersRes)) {
        setOrders((prev) => {
          if (
            prev.length === ordersRes.length &&
            ordersRes.every(
              (n, i) =>
                prev[i] &&
                n.id === prev[i].id &&
                n.status === prev[i].status &&
                n.payment_method === prev[i].payment_method
            )
          ) {
            return prev;
          }
          return ordersRes;
        });
      }

      if (Array.isArray(tablesRes)) {
        setTables((prev) => {
          if (
            prev.length === tablesRes.length &&
            tablesRes.every(
              (n, i) =>
                prev[i] &&
                n.id === prev[i].id &&
                n.status === prev[i].status &&
                n.current_order_id === prev[i].current_order_id
            )
          ) {
            return prev;
          }
          return tablesRes;
        });
      }
    } catch {
      // Ignore transient polling failures
    }
  }, [apiFetch]);

  const refreshReportsSilent = useCallback(async (filterOverride) => {
    if (currentRole !== 'Manager') return;
    const activeFilter = filterOverride || reportFilter;
    try {
      const repRes = await apiFetch(`/reports?${buildReportQuery(activeFilter)}`);
      if (repRes && !repRes.error) setReports(repRes);
    } catch {
      // Ignore
    }
  }, [apiFetch, buildReportQuery, currentRole, reportFilter]);

  const changeReportPeriod = useCallback(async (periodOrFilter) => {
    const normalized =
      typeof periodOrFilter === 'string'
        ? { period: periodOrFilter }
        : periodOrFilter && typeof periodOrFilter === 'object'
        ? periodOrFilter
        : { period: 'all' };
    setReportFilter(normalized);
    await refreshReportsSilent(normalized);
  }, [refreshReportsSilent]);

  // Cart operations
  const addToCart = useCallback((dishId) => {
    const dish = dishes.find((d) => d.id === dishId);
    if (!dish || !dish.is_available) return;

    setCart((prevCart) => {
      const existing = prevCart.find((item) => item.dish_id === dishId);
      if (existing) {
        return prevCart.map((item) =>
          item.dish_id === dishId ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prevCart, { dish_id: dishId, quantity: 1 }];
    });
  }, [dishes]);

  const removeFromCart = useCallback((dishId) => {
    setCart((prevCart) => {
      const existing = prevCart.find((item) => item.dish_id === dishId);
      if (!existing) return prevCart;
      if (existing.quantity <= 1) {
        return prevCart.filter((item) => item.dish_id !== dishId);
      }
      return prevCart.map((item) =>
        item.dish_id === dishId ? { ...item, quantity: item.quantity - 1 } : item
      );
    });
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  // Place Order POS
  const placeOrder = useCallback(async (orderTypeOrOptions = 'Dine in', discountVal = 0, paymentMethodArg = null) => {
    if (cart.length === 0) return null;

    let payload;
    if (typeof orderTypeOrOptions === 'object' && orderTypeOrOptions !== null) {
      payload = {
        order_type: orderTypeOrOptions.order_type || 'Dine in',
        items: cart,
        discount: Number(orderTypeOrOptions.discount) || 0,
        payment_method: orderTypeOrOptions.payment_method || null,
        table_number: orderTypeOrOptions.table_number || null,
        phone: orderTypeOrOptions.phone || null,
        address: orderTypeOrOptions.address || null,
        customer_name: orderTypeOrOptions.customer_name || null
      };
    } else {
      payload = {
        order_type: orderTypeOrOptions,
        items: cart,
        discount: Number(discountVal) || 0,
        payment_method: paymentMethodArg || null
      };
    }

    try {
      const data = await apiFetch('/orders', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (data.order) {
        setOrders((prev) => [data.order, ...prev.filter((o) => o.id !== data.order.id)]);
      }
      clearCart();
      fetchLiveSilent();
      if (currentRole === 'Manager') {
        refreshReportsSilent();
        fetchInventoryData();
      }
      return data.order || null;
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return null;
    }
  }, [addToast, apiFetch, cart, clearCart, currentRole, fetchInventoryData, fetchLiveSilent, refreshReportsSilent, t]);

  const updateOrderStatus = useCallback(async (orderId, status) => {
    try {
      const updated = await apiFetch(`/orders/${orderId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status })
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      fetchLiveSilent();
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
    }
  }, [addToast, apiFetch, fetchLiveSilent, t]);

  // Category CRUD
  const addCategory = useCallback(async (categoryData) => {
    try {
      const created = await apiFetch('/categories', {
        method: 'POST',
        body: JSON.stringify(categoryData)
      });
      setCategories((prev) => [...prev, created]);
      addToast(t('toast_category_added'), 'success');
      return true;
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return false;
    }
  }, [addToast, apiFetch, t]);

  const updateCategory = useCallback(async (categoryId, catData) => {
    try {
      const updated = await apiFetch(`/categories/${categoryId}`, {
        method: 'PUT',
        body: JSON.stringify(catData)
      });
      setCategories((prev) => prev.map((c) => (c.id === categoryId ? updated : c)));
      setDishes((prev) =>
        prev.map((d) =>
          d.category_id === categoryId && !d.station ? { ...d, station: updated.station } : d
        )
      );
      addToast(t('toast_category_updated'), 'success');
      return updated;
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return null;
    }
  }, [addToast, apiFetch, t]);

  // Upload Dish Image
  const uploadDishImage = useCallback(async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const data = await apiFetch('/uploads', {
      method: 'POST',
      body: formData
    });
    return data.image_url;
  }, [apiFetch]);

  // Dish CRUD
  const addOrUpdateDish = useCallback(async (dishData) => {
    const isEdit = Boolean(dishData.id);
    try {
      const path = isEdit ? `/dishes/${dishData.id}` : '/dishes';
      const method = isEdit ? 'PUT' : 'POST';
      const saved = await apiFetch(path, {
        method,
        body: JSON.stringify(dishData)
      });
      setDishes((prev) =>
        isEdit ? prev.map((d) => (d.id === saved.id ? saved : d)) : [...prev, saved]
      );
      addToast(isEdit ? t('toast_dish_updated') : t('toast_dish_added'), 'success');
      return true;
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return false;
    }
  }, [addToast, apiFetch, t]);

  const deleteDish = useCallback(async (dishId) => {
    try {
      await apiFetch(`/dishes/${dishId}`, { method: 'DELETE' });
      setDishes((prev) => prev.filter((d) => d.id !== dishId));
      addToast(t('toast_dish_deleted'), 'success');
      refreshReportsSilent();
      return true;
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return false;
    }
  }, [addToast, apiFetch, refreshReportsSilent, t]);

  // Staff / Users CRUD
  const addOrUpdateUser = useCallback(async (userData) => {
    const isEdit = Boolean(userData.id);
    try {
      const path = isEdit ? `/users/${userData.id}` : '/users';
      const method = isEdit ? 'PUT' : 'POST';
      const saved = await apiFetch(path, {
        method,
        body: JSON.stringify(userData)
      });
      setUsers((prev) =>
        isEdit ? prev.map((u) => (u.id === saved.id ? saved : u)) : [...prev, saved]
      );
      addToast(isEdit ? t('toast_user_updated') : t('toast_user_added'), 'success');
      return true;
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return false;
    }
  }, [addToast, apiFetch, t]);

  const deleteUser = useCallback(async (userId) => {
    try {
      await apiFetch(`/users/${userId}`, { method: 'DELETE' });
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      addToast(t('toast_user_deleted'), 'success');
      return true;
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return false;
    }
  }, [addToast, apiFetch, t]);

  // Ingredient & Recipe Management
  const addOrUpdateIngredient = useCallback(async (ingData) => {
    const isEdit = Boolean(ingData.id);
    try {
      const path = isEdit ? `/ingredients/${ingData.id}` : '/ingredients';
      const method = isEdit ? 'PUT' : 'POST';
      const saved = await apiFetch(path, {
        method,
        body: JSON.stringify(ingData)
      });
      setIngredients((prev) =>
        isEdit
          ? prev.map((i) => (i.id === saved.id ? { ...i, ...saved } : i))
          : [...prev, { ...saved, used_today: 0, cost_today: 0 }]
      );
      addToast(isEdit ? t('toast_ingredient_updated') : t('toast_ingredient_added'), 'success');
      fetchInventoryData();
      return true;
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return false;
    }
  }, [addToast, apiFetch, fetchInventoryData, t]);

  const deleteIngredient = useCallback(async (ingId) => {
    try {
      await apiFetch(`/ingredients/${ingId}`, { method: 'DELETE' });
      setIngredients((prev) => prev.filter((i) => i.id !== ingId));
      addToast(t('toast_ingredient_deleted'), 'info');
      fetchInventoryData();
      return true;
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return false;
    }
  }, [addToast, apiFetch, fetchInventoryData, t]);

  const logIngredientAction = useCallback(async (ingId, actionType, quantity) => {
    try {
      await apiFetch(`/ingredients/${ingId}/log`, {
        method: 'POST',
        body: JSON.stringify({ action_type: actionType, quantity })
      });
      addToast(actionType === 'restock' ? t('restock') : t('log_usage'), 'success');
      fetchInventoryData();
      return true;
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return false;
    }
  }, [addToast, apiFetch, fetchInventoryData, t]);

  const fetchDishRecipe = useCallback(async (dishId) => {
    try {
      return await apiFetch(`/recipes/dish/${dishId}`);
    } catch {
      return null;
    }
  }, [apiFetch]);

  const saveDishRecipeItem = useCallback(async (dishId, ingredientId, quantity) => {
    try {
      await apiFetch(`/recipes/dish/${dishId}`, {
        method: 'POST',
        body: JSON.stringify({ ingredient_id: ingredientId, quantity })
      });
      addToast(t('toast_recipe_updated'), 'success');
      return true;
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return false;
    }
  }, [addToast, apiFetch, t]);

  const deleteDishRecipeItem = useCallback(async (dishId, ingredientId) => {
    try {
      await apiFetch(`/recipes/dish/${dishId}/ingredient/${ingredientId}`, {
        method: 'DELETE'
      });
      addToast(t('toast_recipe_updated'), 'success');
      return true;
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return false;
    }
  }, [addToast, apiFetch, t]);

  // Table Management
  const addTable = useCallback(async (tableData) => {
    try {
      const created = await apiFetch('/tables', {
        method: 'POST',
        body: JSON.stringify(tableData)
      });
      setTables((prev) => [...prev, created]);
      addToast(`${t('add_new_table')} ✓`, 'success');
      return { success: true, table: created };
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return { success: false, error: err.message };
    }
  }, [addToast, apiFetch, t]);

  const updateTableStatus = useCallback(async (tableId, status) => {
    try {
      const updated = await apiFetch(`/tables/${tableId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status })
      });
      setTables((prev) => prev.map((tb) => (tb.id === tableId ? updated : tb)));
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
    }
  }, [addToast, apiFetch, t]);

  const deleteTable = useCallback(async (tableId) => {
    try {
      await apiFetch(`/tables/${tableId}`, { method: 'DELETE' });
      setTables((prev) => prev.filter((tb) => tb.id !== tableId));
      addToast(`${t('delete_table')} ✓`, 'info');
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
    }
  }, [addToast, apiFetch, t]);

  // Settings & Printers
  const fetchSettings = useCallback(async () => {
    try {
      const data = await apiFetch('/settings');
      setSettings(data);
      return data;
    } catch {
      return null;
    }
  }, [apiFetch]);

  const saveSettings = useCallback(async (newSettings) => {
    try {
      const data = await apiFetch('/settings', {
        method: 'POST',
        body: JSON.stringify(newSettings)
      });
      setSettings(data);
      addToast(t('toast_settings_saved'), 'success');
      return { success: true, settings: data };
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error');
      return { success: false };
    }
  }, [addToast, apiFetch, t]);

  const testKitchenPrinter = useCallback(async (ip, port) => {
    try {
      const data = await apiFetch('/print/test-kitchen', {
        method: 'POST',
        body: JSON.stringify({ ip, port })
      });
      addToast(
        language === 'ar'
          ? `✅ طابعة المطبخ متصلة وتطبع بنجاح! (${data.ip})`
          : `✅ Kitchen printer connected & printing! (${data.ip})`,
        'success',
        4000
      );
      return { success: true, message: data.message };
    } catch (err) {
      addToast(
        language === 'ar'
          ? `❌ تعذر الاتصال بالطابعة: ${err.message}`
          : `❌ Printer connection failed: ${err.message}`,
        'error',
        5000
      );
      return { success: false, message: err.message };
    }
  }, [addToast, apiFetch, language]);

  const fetchServerInfo = useCallback(async () => {
    try {
      const activePort =
        window.location.port || (window.location.protocol === 'https:' ? '443' : '80');
      return await apiFetch(`/server-info?port=${encodeURIComponent(activePort)}`);
    } catch {
      return null;
    }
  }, [apiFetch]);

  const syncFirebaseNow = useCallback(async (overrideCfg) => {
    try {
      const data = await apiFetch('/firebase/sync-now', {
        method: 'POST',
        body: JSON.stringify(overrideCfg || {})
      });
      addToast(
        language === 'ar'
          ? 'تمت مزامنة البيانات مع Firebase بنجاح!'
          : 'Synced data to Firebase successfully!',
        'success',
        3500
      );
      return { success: true, message: data.message, synced_at: data.synced_at };
    } catch (err) {
      addToast(err.message || t('toast_error_generic'), 'error', 4500);
      return { success: false, message: err.message };
    }
  }, [addToast, apiFetch, language, t]);

  // Load initial data after authentication
  useEffect(() => {
    if (isAuthenticated && currentRole) {
      fetchData(currentRole);
    }
  }, [isAuthenticated, currentRole, fetchData]);

  // Real-time polling every 8s for active orders & tables
  useEffect(() => {
    if (refreshIntervalRef.current) {
      clearInterval(refreshIntervalRef.current);
      refreshIntervalRef.current = null;
    }

    if (isAuthenticated) {
      refreshIntervalRef.current = setInterval(() => {
        fetchLiveSilent();
      }, 8000);
    }

    return () => {
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
        refreshIntervalRef.current = null;
      }
    };
  }, [isAuthenticated, fetchLiveSilent]);

  const cartItemCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const contextValue = useMemo(() => ({
    language,
    changeLanguage,
    currentRole,
    currentUser,
    isAuthenticated,
    authLoading,
    login,
    logout,
    categories,
    dishes,
    orders,
    tables,
    users,
    ingredients,
    dailySummary,
    reports,
    reportPeriod,
    reportFilter,
    changeReportPeriod,
    settings,
    cart,
    cartItemCount,
    addToCart,
    removeFromCart,
    clearCart,
    placeOrder,
    updateOrderStatus,
    addCategory,
    updateCategory,
    uploadDishImage,
    addOrUpdateDish,
    deleteDish,
    addOrUpdateUser,
    deleteUser,
    fetchInventoryData,
    addOrUpdateIngredient,
    deleteIngredient,
    logIngredientAction,
    fetchDishRecipe,
    saveDishRecipeItem,
    deleteDishRecipeItem,
    addTable,
    updateTableStatus,
    deleteTable,
    fetchSettings,
    saveSettings,
    testKitchenPrinter,
    syncFirebaseNow,
    serverOrigin,
    updateServerOrigin,
    firebaseConfig,
    saveFirebaseConfig,
    cloudMode,
    enterCloudMode,
    exitCloudMode,
    fetchServerInfo,
    loading,
    searchQuery,
    setSearchQuery,
    t,
    toasts,
    addToast,
    removeToast
  }), [
    language,
    changeLanguage,
    currentRole,
    currentUser,
    isAuthenticated,
    authLoading,
    login,
    logout,
    categories,
    dishes,
    orders,
    tables,
    users,
    ingredients,
    dailySummary,
    reports,
    reportPeriod,
    reportFilter,
    changeReportPeriod,
    settings,
    cart,
    cartItemCount,
    addToCart,
    removeFromCart,
    clearCart,
    placeOrder,
    updateOrderStatus,
    addCategory,
    updateCategory,
    uploadDishImage,
    addOrUpdateDish,
    deleteDish,
    addOrUpdateUser,
    deleteUser,
    fetchInventoryData,
    addOrUpdateIngredient,
    deleteIngredient,
    logIngredientAction,
    fetchDishRecipe,
    saveDishRecipeItem,
    deleteDishRecipeItem,
    addTable,
    updateTableStatus,
    deleteTable,
    fetchSettings,
    saveSettings,
    testKitchenPrinter,
    syncFirebaseNow,
    serverOrigin,
    updateServerOrigin,
    firebaseConfig,
    saveFirebaseConfig,
    cloudMode,
    enterCloudMode,
    exitCloudMode,
    fetchServerInfo,
    loading,
    searchQuery,
    t,
    toasts,
    addToast,
    removeToast
  ]);

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
};
