// @refresh reset
import React, { createContext, useState, useEffect, useContext, useCallback, useRef, useMemo } from 'react';
import { translations } from './translations';

const AppContext = createContext();
export default AppContext;
const API_BASE = '/api';

export const AppProvider = ({ children }) => {
  const [language, setLanguage] = useState('en');
  
  // Auth State
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [currentRole, setCurrentRole] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  
  // Data State
  const [categories, setCategories] = useState([]);
  const [dishes, setDishes] = useState([]);
  const [orders, setOrders] = useState([]);
  const [reports, setReports] = useState(null);
  const [ingredients, setIngredients] = useState([]);
  const [dailySummary, setDailySummary] = useState(null);
  const [tables, setTables] = useState([]);
  const [settings, setSettings] = useState({
    kitchen_printer_ip: '192.168.123.100',
    kitchen_printer_port: '9100',
    kitchen_printer_enabled: 'true'
  });

  // UI State
  const [cart, setCart] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Toast State
  const [toasts, setToasts] = useState([]);

  // Auto-refresh interval ref
  const refreshIntervalRef = useRef(null);

  const addToast = useCallback((message, type = 'success', duration = 2500) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type, duration }]);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);
  
  // Translate helper
  const t = (key) => {
    const dict = translations[language] || translations['en'];
    return dict[key] || translations['en'][key] || key;
  };

  // Change Language and apply layout direction
  const changeLanguage = (lang) => {
    setLanguage(lang);
    if (lang === 'ar') {
      document.documentElement.dir = 'rtl';
      document.documentElement.lang = 'ar';
    } else {
      document.documentElement.dir = 'ltr';
      document.documentElement.lang = lang;
    }
  };

  // ============ AUTH SYSTEM ============

  // Check for stored user session on app load
  useEffect(() => {
    const storedUser = localStorage.getItem('restoflow_user');
    if (storedUser) {
      try {
        const user = JSON.parse(storedUser);
        setCurrentUser({ name: user.name, role: user.role });
        setCurrentRole(user.role);
        setIsAuthenticated(true);
      } catch (e) {
        localStorage.removeItem('restoflow_user');
      }
    }
    setAuthLoading(false);
  }, []);

  // Login function
  const login = async (username, password) => {
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      if (!res.ok) {
        return { success: false };
      }

      const userData = await res.json();
      
      if (userData.error) {
        return { success: false };
      }

      const user = {
        id: userData.id,
        name: userData.name,
        role: userData.role,
        username: userData.username
      };

      localStorage.setItem('restoflow_user', JSON.stringify(user));
      setCurrentUser({ name: user.name, role: user.role });
      setCurrentRole(user.role);
      setIsAuthenticated(true);

      return { success: true };
    } catch (err) {
      console.error('Login failed:', err);
      return { success: false };
    }
  };

  // Logout function
  const logout = () => {
    localStorage.removeItem('restoflow_user');
    setCurrentUser(null);
    setCurrentRole(null);
    setIsAuthenticated(false);
    setCart([]);
    setOrders([]);
    setCategories([]);
    setDishes([]);
    setReports(null);
    setIngredients([]);
    setDailySummary(null);
    // Clear auto-refresh
    if (refreshIntervalRef.current) {
      clearInterval(refreshIntervalRef.current);
      refreshIntervalRef.current = null;
    }
  };

  // ============ DATA FETCHING ============

  // Fetch all database records
  const fetchData = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const [catsRes, dishesRes, ordersRes, repRes, ingRes, sumRes, tablesRes, setRes] = await Promise.all([
        fetch(`${API_BASE}/categories`).then(r => r.json()),
        fetch(`${API_BASE}/dishes`).then(r => r.json()),
        fetch(`${API_BASE}/orders`).then(r => r.json()),
        fetch(`${API_BASE}/reports`).then(r => r.json()),
        fetch(`${API_BASE}/ingredients`).then(r => r.json()),
        fetch(`${API_BASE}/inventory/daily-summary`).then(r => r.json()),
        fetch(`${API_BASE}/tables`).then(r => r.json()),
        fetch(`${API_BASE}/settings`).then(r => r.json()).catch(() => ({}))
      ]);

      if (Array.isArray(catsRes)) setCategories(catsRes);
      if (Array.isArray(dishesRes)) setDishes(dishesRes);
      if (Array.isArray(ordersRes)) setOrders(ordersRes);
      if (repRes && !repRes.error) setReports(repRes);
      if (Array.isArray(ingRes)) setIngredients(ingRes);
      if (sumRes && !sumRes.error) setDailySummary(sumRes);
      if (Array.isArray(tablesRes)) setTables(tablesRes);
      if (setRes && !setRes.error && setRes.kitchen_printer_ip) setSettings(setRes);
      
    } catch (error) {
      console.warn("Backend API offline. Using memory fallbacks.", error);
      initializeMockFallbacks();
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  // Lightweight fetch for real-time live data (orders + tables)
  // Compares incoming data with previous state to prevent unnecessary React re-renders
  const fetchDataSilent = async () => {
    try {
      const [ordersRes, tablesRes] = await Promise.all([
        fetch(`${API_BASE}/orders?limit=200`).then(r => r.json()),
        fetch(`${API_BASE}/tables`).then(r => r.json())
      ]);

      if (Array.isArray(ordersRes)) {
        setOrders(prevOrders => {
          if (prevOrders.length === ordersRes.length) {
            const hasChange = ordersRes.some((newO, i) => {
              const oldO = prevOrders[i];
              return !oldO || newO.id !== oldO.id || newO.status !== oldO.status;
            });
            if (!hasChange) return prevOrders; // Same reference: zero re-render!
          }
          return ordersRes;
        });
      }

      if (Array.isArray(tablesRes)) {
        setTables(prevTables => {
          if (prevTables.length === tablesRes.length) {
            const hasChange = tablesRes.some((newT, i) => {
              const oldT = prevTables[i];
              return !oldT || newT.id !== oldT.id || newT.status !== oldT.status;
            });
            if (!hasChange) return prevTables; // Same reference: zero re-render!
          }
          return tablesRes;
        });
      }
    } catch (error) {
      // Silent fail for background polling
    }
  };

  // Dedicated inventory fetcher (only called when inventory screen is viewed or updated)
  const fetchInventoryData = async () => {
    try {
      const [ingRes, sumRes] = await Promise.all([
        fetch(`${API_BASE}/ingredients`).then(r => r.json()),
        fetch(`${API_BASE}/inventory/daily-summary`).then(r => r.json())
      ]);
      if (Array.isArray(ingRes)) setIngredients(ingRes);
      if (sumRes && !sumRes.error) setDailySummary(sumRes);
    } catch (e) {}
  };

  const initializeMockFallbacks = () => {
    const mockCats = [
      { id: 1, name_en: 'Steak', name_ar: 'ستيك', name_fr: 'Steak' },
      { id: 2, name_en: 'Salad', name_ar: 'سلطة', name_fr: 'Salade' },
      { id: 3, name_en: 'Pizza', name_ar: 'بيتزا', name_fr: 'Pizza' },
      { id: 4, name_en: 'Noodle', name_ar: 'نودلز', name_fr: 'Nouilles' },
      { id: 5, name_en: 'Fruits', name_ar: 'فواكه', name_fr: 'Fruits' },
      { id: 6, name_en: 'Drinks', name_ar: 'مشروبات', name_fr: 'Boissons' },
      { id: 7, name_en: 'Pasta', name_ar: 'باستا', name_fr: 'Pâtes' }
    ];
    setCategories(mockCats);

    const mockDishes = [
      { id: 1, name_en: 'Beef Steak', name_ar: 'ستيك لحم بقر', name_fr: 'Steak de Bœuf', price: 62.00, image_url: '/images/beef_steak.png', is_available: true, category_id: 1 },
      { id: 2, name_en: 'Fresh Garden Salad', name_ar: 'سلطة الحديقة الطازجة', name_fr: 'Salade Verte du Jardin', price: 24.99, image_url: '/images/garden_salad.png', is_available: true, category_id: 2 },
      { id: 3, name_en: 'Jalapeno Pizza 12"', name_ar: 'بيتزا هالبينو ١٢ بوصة', name_fr: 'Pizza Jalapeno 12"', price: 28.00, image_url: '/images/jalapeno_pizza.png', is_available: true, category_id: 3 },
      { id: 4, name_en: 'Chicken Chow Mein', name_ar: 'تشاو مين دجاج', name_fr: 'Chow Mein au Poulet', price: 22.00, image_url: '/images/chicken_chow_mein.png', is_available: true, category_id: 4 },
      { id: 5, name_en: 'Mix Fruits', name_ar: 'فواكه مشكلة', name_fr: 'Salade de Fruits Mixte', price: 19.00, image_url: '/images/mix_fruits.png', is_available: true, category_id: 5 }
    ];
    setDishes(mockDishes);

    setIngredients([
      { id: 1, name_ar: 'بطاطا', name_en: 'Potato', name_fr: 'Pomme de Terre', stock: 150.0, unit: 'kg', min_threshold: 20.0, purchase_price: 70.0, used_today: 50.0, cost_today: 3500.0, is_low_stock: false, is_out_of_stock: false },
      { id: 2, name_ar: 'طماطم', name_en: 'Tomato', name_fr: 'Tomate', stock: 80.0, unit: 'kg', min_threshold: 15.0, purchase_price: 100.0, used_today: 12.5, cost_today: 1250.0, is_low_stock: false, is_out_of_stock: false },
      { id: 3, name_ar: 'جبن شيدار', name_en: 'Cheddar Cheese', name_fr: 'Fromage Cheddar', stock: 25.0, unit: 'kg', min_threshold: 5.0, purchase_price: 1200.0, used_today: 4.0, cost_today: 4800.0, is_low_stock: false, is_out_of_stock: false },
      { id: 4, name_ar: 'دقيق (عجينة)', name_en: 'Flour', name_fr: 'Farine', stock: 200.0, unit: 'kg', min_threshold: 30.0, purchase_price: 80.0, used_today: 15.0, cost_today: 1200.0, is_low_stock: false, is_out_of_stock: false },
      { id: 5, name_ar: 'لحم بقر طازج', name_en: 'Beef Meat', name_fr: 'Viande de Bœuf', stock: 45.0, unit: 'kg', min_threshold: 10.0, purchase_price: 1800.0, used_today: 7.0, cost_today: 12600.0, is_low_stock: false, is_out_of_stock: false },
      { id: 6, name_ar: 'صدر دجاج', name_en: 'Chicken Breast', name_fr: 'Blanc de Poulet', stock: 60.0, unit: 'kg', min_threshold: 12.0, purchase_price: 650.0, used_today: 6.0, cost_today: 3900.0, is_low_stock: false, is_out_of_stock: false },
    ]);
    setDailySummary({
      total_daily_cost: 27250.0,
      items_used_count: 6,
      total_ingredients_count: 6,
      low_stock_count: 0,
      out_of_stock_count: 0
    });

    setOrders([
      {
        id: 106,
        order_number: 'F0951',
        status: 'Preparing',
        order_type: 'Dine in',
        total_amount: 86.99,
        tax: 12.00,
        discount: 5.00,
        payment_method: null,
        created_at: new Date().toISOString(),
        items: [
          { dish_id: 1, dish_name_en: 'Beef Steak', dish_name_ar: 'ستيك لحم بقر', dish_name_fr: 'Steak de Bœuf', dish_image: '/images/beef_steak.png', quantity: 1, price: 62.00 },
          { dish_id: 2, dish_name_en: 'Fresh Garden Salad', dish_name_ar: 'سلطة الحديقة الطازجة', dish_name_fr: 'Salade Verte du Jardin', dish_image: '/images/garden_salad.png', quantity: 1, price: 24.99 }
        ]
      }
    ]);

    setReports({
      best_sellers: [
        { name_en: 'Jalapeno Pizza 12"', name_ar: 'بيتزا هالبينو ١٢ بوصة', quantity: 18 },
        { name_en: 'Fresh Garden Salad', name_ar: 'سلطة الحديقة الطازجة', quantity: 15 },
        { name_en: 'Beef Steak', name_ar: 'ستيك لحم بقر', quantity: 12 },
        { name_en: 'Chicken Chow Mein', name_ar: 'تشاو مين دجاج', quantity: 9 },
        { name_en: 'Mix Fruits', name_ar: 'فواكه مشكلة', quantity: 6 }
      ]
    });

    setTables([
      { id: 1, table_number: 1, capacity: 4, status: 'Occupied' },
      { id: 2, table_number: 2, capacity: 2, status: 'Available' },
      { id: 3, table_number: 3, capacity: 6, status: 'Served' },
      { id: 4, table_number: 4, capacity: 4, status: 'Cleaning' },
      { id: 5, table_number: 5, capacity: 2, status: 'Available' },
      { id: 6, table_number: 6, capacity: 8, status: 'Available' },
      { id: 7, table_number: 7, capacity: 4, status: 'Available' },
      { id: 8, table_number: 8, capacity: 4, status: 'Available' }
    ]);
  };

  // Cart operations
  const addToCart = (dishId) => {
    setCart((prevCart) => {
      const existing = prevCart.find(item => item.dish_id === dishId);
      if (existing) {
        return prevCart.map(item =>
          item.dish_id === dishId ? { ...item, quantity: item.quantity + 1 } : item
        );
      } else {
        return [...prevCart, { dish_id: dishId, quantity: 1 }];
      }
    });
    // Toast
    const dish = dishes.find(d => d.id === dishId);
    if (dish) {
      const name = language === 'ar' ? dish.name_ar : language === 'fr' ? dish.name_fr : dish.name_en;
      addToast(`${t('toast_added_to_cart')}: ${name}`, 'success', 1500);
    }
  };

  const removeFromCart = (dishId) => {
    setCart((prevCart) => {
      const existing = prevCart.find(item => item.dish_id === dishId);
      if (existing) {
        if (existing.quantity <= 1) {
          return prevCart.filter(item => item.dish_id !== dishId);
        } else {
          return prevCart.map(item =>
            item.dish_id === dishId ? { ...item, quantity: item.quantity - 1 } : item
          );
        }
      }
      return prevCart;
    });
  };

  const clearCart = () => setCart([]);

  // Place Order POS
  const placeOrder = async (orderTypeOrOptions = 'Dine in', discountVal = 0) => {
    if (cart.length === 0) return;

    let orderType = 'Dine in';
    let discount = 0;
    let paymentMethod = null;
    let tableNumber = null;
    let phone = null;
    let address = null;
    let customerName = null;

    if (typeof orderTypeOrOptions === 'object' && orderTypeOrOptions !== null) {
      orderType = orderTypeOrOptions.order_type || 'Dine in';
      discount = orderTypeOrOptions.discount || 0;
      paymentMethod = orderTypeOrOptions.payment_method || null;
      tableNumber = orderTypeOrOptions.table_number || null;
      phone = orderTypeOrOptions.phone || null;
      address = orderTypeOrOptions.address || null;
      customerName = orderTypeOrOptions.customer_name || null;
    } else {
      orderType = orderTypeOrOptions;
      discount = discountVal;
    }

    const subtotal = cart.reduce((acc, item) => {
      const dish = dishes.find(d => d.id === item.dish_id);
      return acc + (dish ? dish.price * item.quantity : 0);
    }, 0);
    const total = Math.max(0, subtotal - discount);

    const payload = {
      order_type: orderType,
      items: cart,
      discount,
      tax: 0,
      total_amount: total,
      payment_method: paymentMethod,
      table_number: tableNumber,
      phone: phone,
      address: address,
      customer_name: customerName
    };

    try {
      const res = await fetch(`${API_BASE}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      // Handle HTTP-level errors (4xx, 5xx)
      if (!res.ok) {
        let errMsg = `Server error (${res.status})`;
        try {
          const errData = await res.json();
          if (errData.error) errMsg = errData.error;
        } catch (_) {}
        addToast(errMsg, 'error');
        return;
      }

      const data = await res.json();
      
      if (data.error) {
        addToast(data.error, 'error');
        return null;
      }

      const createdOrder = data.order || null;
      if (createdOrder) {
        setOrders(prev => [createdOrder, ...prev.filter(o => o.id !== createdOrder.id)]);
      }
      clearCart();
      addToast(t('toast_order_placed'), 'success');

      // Sync lightweight in background without blocking UI or printer
      fetchDataSilent();
      return createdOrder;
    } catch (err) {
      // Network error — backend is unreachable
      console.warn("Backend offline. Cannot place order.", err);
      addToast('⚠️ لا يمكن الاتصال بالخادم. تأكد من تشغيل البيكاند.', 'error');
      return null;
    }
  };

  const updateOrderStatus = async (orderId, status) => {
    try {
      const res = await fetch(`${API_BASE}/orders/${orderId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      if (res.ok) {
        setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status } : o));
        fetchDataSilent();
      }
    } catch (err) {
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status } : o));
    }
  };

  // Add Category (3 languages)
  const addCategory = async (categoryData) => {
    try {
      const res = await fetch(`${API_BASE}/categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(categoryData)
      });
      if (res.ok) {
        fetchData();
        addToast(t('toast_category_added'), 'success');
      } else {
        const newC = { ...categoryData, id: Date.now() };
        setCategories(prev => [...prev, newC]);
        addToast(t('toast_category_added'), 'success');
      }
    } catch (err) {
      const newC = { ...categoryData, id: Date.now() };
      setCategories(prev => [...prev, newC]);
      addToast(t('toast_category_added'), 'success');
    }
  };

  // Upload image file to backend and return its URL path
  const uploadDishImage = async (base64DataUrl) => {
    // If it's already a URL path (not base64), return it as-is
    if (!base64DataUrl || !base64DataUrl.startsWith('data:')) {
      return base64DataUrl;
    }
    try {
      // Convert base64 to Blob
      const res = await fetch(base64DataUrl);
      const blob = await res.blob();
      const ext = blob.type.split('/')[1] || 'jpg';
      const filename = `dish_${Date.now()}.${ext}`;

      const formData = new FormData();
      formData.append('file', blob, filename);

      const uploadRes = await fetch(`${API_BASE}/upload-image`, {
        method: 'POST',
        body: formData
      });

      if (uploadRes.ok) {
        const data = await uploadRes.json();
        return data.url; // e.g. "/images/dish_1234.jpg"
      }
    } catch (e) {
      console.warn('Image upload failed, using base64 as fallback:', e);
    }
    return base64DataUrl; // fallback: use base64 directly
  };

  // Dish Management CRUD helpers
  const addOrUpdateDish = async (dishData) => {
    const isEdit = !!dishData.id;
    try {
      // Upload image first if it's base64 (avoids storing large data in DB)
      let imageUrl = dishData.image_url || '/images/beef_steak.png';
      if (imageUrl && imageUrl.startsWith('data:')) {
        imageUrl = await uploadDishImage(imageUrl);
      }

      const payload = { ...dishData, image_url: imageUrl };
      const url = dishData.id ? `${API_BASE}/dishes/${dishData.id}` : `${API_BASE}/dishes`;
      const method = dishData.id ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const updatedDish = await res.json();
        // Update dishes state directly instead of full refetch
        if (isEdit) {
          setDishes(prev => prev.map(d => d.id === updatedDish.id ? updatedDish : d));
        } else {
          setDishes(prev => [...prev, updatedDish]);
        }
        addToast(isEdit ? t('toast_dish_updated') : t('toast_dish_added'), 'success');
      }
    } catch (err) {
      if (dishData.id) {
        setDishes(prev => prev.map(d => d.id === dishData.id ? { ...d, ...dishData } : d));
      } else {
        const newD = { ...dishData, id: Date.now(), image_url: dishData.image_url || '/images/beef_steak.png' };
        setDishes(prev => [...prev, newD]);
      }
      addToast(isEdit ? t('toast_dish_updated') : t('toast_dish_added'), 'success');
    }
  };

  const deleteDish = async (dishId) => {
    try {
      const res = await fetch(`${API_BASE}/dishes/${dishId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        // Optimistic update — remove from state immediately, no full refetch
        setDishes(prev => prev.filter(d => d.id !== dishId));
        addToast(t('toast_dish_deleted'), 'success');
      }
    } catch (err) {
      setDishes(prev => prev.filter(d => d.id !== dishId));
      addToast(t('toast_dish_deleted'), 'success');
    }
  };

  // Ingredient CRUD & Log operations
  const addOrUpdateIngredient = async (ingData) => {
    const isEdit = !!ingData.id;
    try {
      const url = ingData.id ? `${API_BASE}/ingredients/${ingData.id}` : `${API_BASE}/ingredients`;
      const method = ingData.id ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ingData)
      });
      if (res.ok) {
        const updated = await res.json();
        // Optimistic update — no full fetchData()
        if (isEdit) {
          setIngredients(prev => prev.map(i => i.id === updated.id ? { ...i, ...updated } : i));
        } else {
          setIngredients(prev => [...prev, { ...updated, used_today: 0, cost_today: 0 }]);
        }
        addToast(isEdit ? t('toast_ingredient_updated') : t('toast_ingredient_added'), 'success');
      }
    } catch (err) {
      if (ingData.id) {
        setIngredients(prev => prev.map(i => i.id === ingData.id ? { ...i, ...ingData } : i));
      } else {
        const newIng = { ...ingData, id: Date.now(), used_today: 0, cost_today: 0 };
        setIngredients(prev => [...prev, newIng]);
      }
      addToast(isEdit ? t('toast_ingredient_updated') : t('toast_ingredient_added'), 'success');
    }
  };

  const deleteIngredient = async (ingId) => {
    try {
      const res = await fetch(`${API_BASE}/ingredients/${ingId}`, { method: 'DELETE' });
      if (res.ok) fetchData();
    } catch (err) {
      setIngredients(prev => prev.filter(i => i.id !== ingId));
    }
  };

  const logIngredientAction = async (ingId, actionType, quantity) => {
    try {
      const res = await fetch(`${API_BASE}/ingredients/${ingId}/log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action_type: actionType, quantity })
      });
      if (res.ok) {
        fetchData();
        addToast(actionType === 'restock' ? t('restock') : t('log_usage'), 'success');
      }
    } catch (err) {
      fetchData();
    }
  };

  const fetchDishRecipe = async (dishId) => {
    try {
      const res = await fetch(`${API_BASE}/recipes/dish/${dishId}`);
      if (res.ok) return await res.json();
    } catch (err) {
      return null;
    }
  };

  const saveDishRecipeItem = async (dishId, ingredientId, quantity) => {
    try {
      const res = await fetch(`${API_BASE}/recipes/dish/${dishId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ingredient_id: ingredientId, quantity })
      });
      if (res.ok) {
        fetchData();
        addToast(t('toast_recipe_updated'), 'success');
      }
    } catch (err) {
      fetchData();
    }
  };

  const deleteDishRecipeItem = async (dishId, ingredientId) => {
    try {
      const res = await fetch(`${API_BASE}/recipes/dish/${dishId}/ingredient/${ingredientId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        fetchData();
        addToast(t('toast_recipe_updated'), 'success');
      }
    } catch (err) {
      fetchData();
    }
  };

  // ============ PRINTER SIMULATION ============
  /**
   * printThermal — sends receipt data to the thermal (customer) printer.
   * In dev mode: logs to backend console + shows toast.
   * In production: backend sends ESC/POS commands to the actual printer.
   */
  const printThermal = async (orderData) => {
    const payload = {
      order_number: orderData.order_number || orderData.orderNumber,
      order_type: orderData.order_type || orderData.orderType || 'Dine in',
      payment_method: orderData.payment_method || orderData.paymentMethod || 'Cash',
      total: orderData.total_amount || orderData.total || 0,
      items: (orderData.items || []).map(item => ({
        name: item.dish_name_en || item.name || '?',
        quantity: item.quantity || 1,
        subtotal: (item.price || 0) * (item.quantity || 1)
      }))
    };
    try {
      const res = await fetch(`${API_BASE}/print/thermal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        console.log('%c🧾 THERMAL PRINTER — Sent!', 'color: #10b981; font-weight: bold; font-size: 14px;', payload);
        addToast('🖨️ ' + t('print_receipt') + ' ✓', 'success');
      }
    } catch (e) {
      // Dev fallback: just log to console
      console.log('%c🧾 THERMAL PRINTER (offline sim)', 'color: #f59e0b; font-weight: bold;', payload);
      addToast('🖨️ ' + t('print_receipt') + ' (simulation)', 'info');
    }
  };

  /**
   * printKitchen — sends a kitchen ticket to the kitchen/bar printer.
   * In dev mode: logs to backend console + shows toast.
   */
  const printKitchen = async (orderData) => {
    const payload = {
      order_number: orderData.order_number || orderData.orderNumber,
      order_type: orderData.order_type || orderData.orderType || 'Dine in',
      table_number: orderData.table_number || orderData.tableNumber || null,
      notes: orderData.notes || '',
      items: (orderData.items || []).map(item => ({
        name: item.dish_name_en || item.name || '?',
        quantity: item.quantity || 1
      }))
    };
    try {
      const res = await fetch(`${API_BASE}/print/kitchen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        console.log('%c👨‍🍳 KITCHEN PRINTER — Sent!', 'color: #8b5cf6; font-weight: bold; font-size: 14px;', payload);
        addToast('🍳 Kitchen ticket sent ✓', 'success');
      }
    } catch (e) {
      console.log('%c👨‍🍳 KITCHEN PRINTER (offline sim)', 'color: #f59e0b; font-weight: bold;', payload);
      addToast('🍳 Kitchen ticket (simulation)', 'info');
    }
  };

  const updateCategory = async (categoryId, catData) => {
    try {
      const res = await fetch(`${API_BASE}/categories/${categoryId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(catData)
      });
      if (res.ok) {
        const updated = await res.json();
        setCategories(prev => prev.map(c => c.id === categoryId ? updated : c));
        addToast(language === 'ar' ? 'تم تحديث التصنيف بنجاح ✓' : 'Category updated ✓', 'success');
        return updated;
      }
    } catch (e) {
      setCategories(prev => prev.map(c => c.id === categoryId ? { ...c, ...catData } : c));
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch(`${API_BASE}/settings`);
      if (res.ok) {
        const data = await res.json();
        setSettings(data);
        return data;
      }
    } catch (e) {
      console.warn("Failed to fetch settings", e);
    }
  };

  const saveSettings = async (newSettings) => {
    try {
      const res = await fetch(`${API_BASE}/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSettings)
      });
      if (res.ok) {
        const data = await res.json();
        setSettings(data);
        addToast(language === 'ar' ? 'تم حفظ الإعدادات بنجاح ✓' : 'Settings saved successfully ✓', 'success');
        return { success: true, settings: data };
      } else {
        addToast(language === 'ar' ? 'فشل حفظ الإعدادات' : 'Failed to save settings', 'error');
        return { success: false };
      }
    } catch (e) {
      addToast(language === 'ar' ? 'خطأ في الاتصال بالخادم' : 'Server connection error', 'error');
      return { success: false };
    }
  };

  const testKitchenPrinter = async (ip, port) => {
    try {
      const res = await fetch(`${API_BASE}/print/test-kitchen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ip, port })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        addToast(
          language === 'ar' 
            ? `✅ طابعة المطبخ متصلة وتطبع بنجاح! (${data.ip})` 
            : `✅ Kitchen printer connected & printing! (${data.ip})`,
          'success',
          4000
        );
        return { success: true, message: data.message };
      } else {
        addToast(
          language === 'ar'
            ? `❌ تعذر الاتصال بالطابعة: ${data.message || 'خطأ'}`
            : `❌ Printer connection failed: ${data.message || 'Error'}`,
          'error',
          5000
        );
        return { success: false, message: data.message };
      }
    } catch (e) {
      addToast(
        language === 'ar'
          ? `❌ تعذر الاتصال بالخادم: ${e.message}`
          : `❌ Server unreachable: ${e.message}`,
        'error'
      );
      return { success: false, message: e.message };
    }
  };

  // Fetch data when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      fetchData(true);
    }
  }, [isAuthenticated]);

  // ============ REAL-TIME AUTO-REFRESH FOR ALL ROLES ============
  useEffect(() => {
    // Clear any existing interval
    if (refreshIntervalRef.current) {
      clearInterval(refreshIntervalRef.current);
      refreshIntervalRef.current = null;
    }

    // Set up auto-refresh every 8 seconds — avoids overloading server with large image data
    if (isAuthenticated) {
      refreshIntervalRef.current = setInterval(() => {
        fetchDataSilent();
      }, 8000);
    }

    return () => {
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
        refreshIntervalRef.current = null;
      }
    };
  }, [isAuthenticated]);

  // ============ TABLE MANAGEMENT ============
  const addTable = async (tableData) => {
    try {
      const res = await fetch(`${API_BASE}/tables`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tableData)
      });
      const data = await res.json();
      if (res.ok) {
        setTables(prev => [...prev, data]);
        addToast(t('add_new_table') + " ✓", 'success');
        fetchDataSilent();
        return { success: true, table: data };
      } else {
        addToast(data.error || 'Failed to add table', 'error');
        return { success: false, error: data.error };
      }
    } catch (e) {
      addToast('Network error', 'error');
      return { success: false };
    }
  };

  const updateTableStatus = async (tableId, status) => {
    try {
      const res = await fetch(`${API_BASE}/tables/${tableId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      const data = await res.json();
      if (res.ok) {
        setTables(prev => prev.map(t => t.id === tableId ? data : t));
        addToast("تم تحديث حالة الطاولة ✓", 'success');
        fetchDataSilent();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const deleteTable = async (tableId) => {
    try {
      const res = await fetch(`${API_BASE}/tables/${tableId}`, { method: 'DELETE' });
      if (res.ok) {
        setTables(prev => prev.filter(t => t.id !== tableId));
        addToast(t('delete_table') + " ✓", 'info');
        fetchDataSilent();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Cart total item count
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const contextValue = useMemo(() => ({
    language,
    changeLanguage,
    currentRole,
    currentUser,
    
    // Auth
    isAuthenticated,
    authLoading,
    login,
    logout,

    categories,
    dishes,
    orders,
    reports,
    ingredients,
    dailySummary,

    // Table Management
    tables,
    addTable,
    updateTableStatus,
    deleteTable,
    
    cart,
    cartItemCount,
    addToCart,
    removeFromCart,
    clearCart,
    placeOrder,
    updateOrderStatus,
    addCategory,
    addOrUpdateDish,
    deleteDish,

    // Inventory & Recipe Management
    ingredients,
    dailySummary,
    fetchInventoryData,
    addOrUpdateIngredient,
    deleteIngredient,
    logIngredientAction,
    fetchDishRecipe,
    saveDishRecipeItem,
    deleteDishRecipeItem,

    // Printer
    printThermal,
    printKitchen,
    settings,
    fetchSettings,
    saveSettings,
    testKitchenPrinter,
    updateCategory,
    
    loading,
    searchQuery,
    setSearchQuery,
    t,

    // Toast
    toasts,
    addToast,
    removeToast
  }), [
    language,
    currentRole,
    currentUser,
    isAuthenticated,
    authLoading,
    categories,
    dishes,
    orders,
    reports,
    ingredients,
    dailySummary,
    tables,
    settings,
    cart,
    cartItemCount,
    loading,
    searchQuery,
    toasts
  ]);

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
