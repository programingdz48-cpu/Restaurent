import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { OrderTrackerScreen } from './OrderTrackerScreen';
import { 
  Plus, 
  Minus, 
  Printer, 
  CheckCircle2, 
  CreditCard, 
  Banknote, 
  Utensils, 
  X,
  Layers,
  ShoppingBag,
  Clock,
  AlertTriangle,
  Truck,
  Phone,
  MapPin,
  User,
  LayoutGrid
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const POSScreen = () => {
  const { 
    t, 
    language,
    dishes, 
    categories, 
    cart, 
    addToCart, 
    removeFromCart, 
    placeOrder, 
    searchQuery,
    orders,
    tables,
    addToast,
    printThermal,
    printKitchen
  } = useApp();

  const [subTab, setSubTabState] = useState(() => {
    return localStorage.getItem('restoflow_pos_subtab') || 'pos';
  });

  const setSubTab = (tab) => {
    localStorage.setItem('restoflow_pos_subtab', tab);
    setSubTabState(tab);
  };

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [orderType, setOrderType] = useState('Dine in');
  const [discount, setDiscount] = useState(0);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [lastPlacedOrder, setLastPlacedOrder] = useState(null);
  const [autoPrint, setAutoPrint] = useState(() => localStorage.getItem('restoflow_autoprint') === 'true');

  const toggleAutoPrint = () => {
    setAutoPrint(prev => {
      const next = !prev;
      localStorage.setItem('restoflow_autoprint', String(next));
      return next;
    });
  };

  // Table & Delivery Form State
  const [selectedTableNumber, setSelectedTableNumber] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [addressInput, setAddressInput] = useState('');
  const [customerNameInput, setCustomerNameInput] = useState('');

  // Active preparing orders count for badge
  const preparingOrdersCount = orders.filter(o => o.status === 'Preparing' || o.status === 'Pending').length;

  // Filter Dishes by Category & Search
  const filteredDishes = dishes.filter((dish) => {
    const matchesCategory = selectedCategory === 'All' || dish.category_id === Number(selectedCategory);
    const dishName = (language === 'ar' ? dish.name_ar : language === 'fr' ? dish.name_fr : dish.name_en).toLowerCase();
    const matchesSearch = !searchQuery || dishName.includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  // Cart Calculations
  const cartItemsDetailed = cart.map(item => {
    const dish = dishes.find(d => d.id === item.dish_id);
    return { ...item, dish };
  }).filter(item => item.dish);

  const subtotal = cartItemsDetailed.reduce((sum, item) => sum + (item.dish.price * item.quantity), 0);
  const total = Math.max(0, subtotal - discount);
  const currentOrderNumber = `F0${Math.floor(Math.random() * 89999) + 10000}`;

  // Active receipt object (uses cart if populated, or lastPlacedOrder after checkout)
  const activeReceipt = useMemo(() => {
    if (cart.length > 0) {
      return {
        order_number: currentOrderNumber,
        order_type: orderType,
        payment_method: paymentMethod,
        table_number: selectedTableNumber,
        items: cartItemsDetailed.map(i => ({
          name: language === 'ar' ? i.dish.name_ar : language === 'fr' ? i.dish.name_fr : i.dish.name_en,
          quantity: i.quantity,
          price: i.dish.price,
          subtotal: i.dish.price * i.quantity
        })),
        subtotal,
        discount,
        total,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        date: new Date().toLocaleDateString()
      };
    }
    return lastPlacedOrder;
  }, [cart, cartItemsDetailed, subtotal, discount, total, orderType, paymentMethod, selectedTableNumber, currentOrderNumber, lastPlacedOrder, language]);

  const handlePrintNow = () => {
    window.print();
  };

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
      
      {/* CASHIER SUB-NAVIGATION TABS (POS vs ORDER TRACKING) */}
      <div className="bg-slate-100 p-1.5 rounded-2xl border border-slate-300 flex items-center gap-1.5 shadow-xs">
        <button
          onClick={() => setSubTab('pos')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 sm:py-2.5 px-3 rounded-xl font-black text-xs sm:text-sm transition-all ${
            subTab === 'pos'
              ? 'bg-[#2A1B3D] text-white shadow-md'
              : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/60'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          <span className="truncate">{t('new_order_pos')}</span>
        </button>

        <button
          onClick={() => setSubTab('tracker')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 sm:py-2.5 px-3 rounded-xl font-black text-xs sm:text-sm transition-all relative ${
            subTab === 'tracker'
              ? 'bg-[#2A1B3D] text-white shadow-md'
              : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/60'
          }`}
        >
          <Clock className="w-4 h-4 text-amber-400" />
          <span className="truncate">{t('order_tracking')}</span>

          {preparingOrdersCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] sm:text-xs font-black animate-pulse shadow-sm flex-shrink-0">
              {preparingOrdersCount}
            </span>
          )}
        </button>
      </div>

      {subTab === 'tracker' ? (
        <OrderTrackerScreen />
      ) : (
        <div className="flex flex-col xl:flex-row gap-6 items-start">
          
          {/* LEFT / CENTER COLUMN (Foodies Menu & Dish Cards) */}
      <div className="flex-1 space-y-6">

        {/* FAST RADIO CSS / SEGMENTED LIST CATEGORY FILTER (No icons) */}
        <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#2A1B3D]" />
              <h3 className="text-sm font-extrabold text-[#2A1B3D]">{t('foodies_menu')}</h3>
            </div>
            <span className="text-xs text-gray-400 font-medium">{filteredDishes.length} items</span>
          </div>

          {/* Radio CSS Segmented Control */}
          <div className="flex flex-wrap gap-2">
            {/* 'All' Radio Choice */}
            <label className="cursor-pointer">
              <input
                type="radio"
                name="categoryFilter"
                value="All"
                checked={selectedCategory === 'All'}
                onChange={() => setSelectedCategory('All')}
                className="hidden peer"
              />
              <div className="px-4 py-2 rounded-xl text-xs font-bold transition-all peer-checked:bg-[#2A1B3D] peer-checked:text-white peer-checked:shadow-xs bg-[#F8F9FA] text-gray-700 hover:bg-gray-100 border border-gray-200/60">
                {t('all')}
              </div>
            </label>

            {/* Dynamic Category Radio Options (No Icons) */}
            {categories.map((cat) => {
              const name = language === 'ar' ? cat.name_ar : language === 'fr' ? cat.name_fr : cat.name_en;
              return (
                <label key={cat.id} className="cursor-pointer">
                  <input
                    type="radio"
                    name="categoryFilter"
                    value={String(cat.id)}
                    checked={selectedCategory === String(cat.id)}
                    onChange={() => setSelectedCategory(String(cat.id))}
                    className="hidden peer"
                  />
                  <div className="px-4 py-2 rounded-xl text-xs font-bold transition-all peer-checked:bg-[#2A1B3D] peer-checked:text-white peer-checked:shadow-xs bg-[#F8F9FA] text-gray-700 hover:bg-gray-100 border border-gray-200/60">
                    {name}
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* FOOD DISHES GRID */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDishes.map((dish) => {
            const dishName = language === 'ar' ? dish.name_ar : language === 'fr' ? dish.name_fr : dish.name_en;
            const inCart = cart.find(c => c.dish_id === dish.id);

            return (
              <motion.div
                key={dish.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  {/* Dish Image */}
                  <div className="relative w-full h-36 mb-3 rounded-xl overflow-hidden bg-gray-50 flex items-center justify-center">
                    <img
                      src={dish.image_url}
                      alt={dishName}
                      className="w-full h-full object-cover transform hover:scale-105 transition-transform duration-300"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = '/images/beef_steak.png';
                      }}
                    />
                    {!dish.is_available && (
                      <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center text-white font-bold text-xs">
                        Unavailable
                      </div>
                    )}
                  </div>

                  {/* Title & Price */}
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <h4 className="font-bold text-sm text-[#2A1B3D] line-clamp-1">{dishName}</h4>
                    <span className="font-extrabold text-sm text-[#2A1B3D] bg-gray-50 px-2.5 py-0.5 rounded-lg border border-gray-100">
                      {dish.price.toFixed(2)} {t('currency')}
                    </span>
                  </div>
                </div>

                {/* Add to Cart Footer */}
                <div className="flex items-center justify-between pt-2 border-t border-gray-50">
                  {inCart ? (
                    <div className="flex items-center gap-3 bg-gray-100 p-1 rounded-xl w-full justify-between">
                      <button
                        onClick={() => removeFromCart(dish.id)}
                        className="w-7 h-7 rounded-lg bg-white text-gray-700 font-bold flex items-center justify-center hover:bg-gray-200 transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-extrabold text-xs text-[#2A1B3D]">{inCart.quantity}</span>
                      <button
                        onClick={() => addToCart(dish.id)}
                        className="w-7 h-7 rounded-lg bg-[#2A1B3D] text-white font-bold flex items-center justify-center hover:bg-[#3D2957] transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => addToCart(dish.id)}
                      className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-[#2A1B3D] text-white text-xs font-bold hover:bg-[#3D2957] transition-all shadow-xs"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{t('add_to_cart')}</span>
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>


      {/* RIGHT COLUMN (Active Order & Checkout Panel) */}
      <div className="w-full xl:w-96 bg-white rounded-2xl border border-gray-100 p-5 shadow-sm flex flex-col xl:sticky xl:top-4" style={{ maxHeight: 'calc(100vh - 6rem)' }}>
        {/* ── TOP SECTION (fixed — never scrolls) ── */}
        <div className="flex-shrink-0">
          {/* Header Info & Order Type Switcher */}
          <div className="pb-4 border-b border-gray-100 mb-3 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-lg text-[#2A1B3D]">
                  {t('active_cart')}
                </h3>
                <span className="text-xs text-gray-400 font-medium">
                  {t('order_no')} #{currentOrderNumber}
                </span>
              </div>
            </div>

            {/* ORDER TYPE SELECTOR PILLS */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#F8F9FA] border border-gray-200">
              <button
                onClick={() => setOrderType('Dine in')}
                className={`py-1.5 px-2 rounded-xl text-[11px] font-black transition-all flex items-center justify-center gap-1 cursor-pointer ${
                  orderType === 'Dine in' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                <Utensils className="w-3.5 h-3.5" />
                <span>{t('dine_in')}</span>
              </button>
              <button
                onClick={() => setOrderType('Take away')}
                className={`py-1.5 px-2 rounded-xl text-[11px] font-black transition-all flex items-center justify-center gap-1 cursor-pointer ${
                  orderType === 'Take away' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>{t('take_away')}</span>
              </button>
              <button
                onClick={() => setOrderType('Delivery')}
                className={`py-1.5 px-2 rounded-xl text-[11px] font-black transition-all flex items-center justify-center gap-1 cursor-pointer ${
                  orderType === 'Delivery' ? 'bg-amber-500 text-white shadow-xs' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                <Truck className="w-3.5 h-3.5" />
                <span>{t('delivery')}</span>
              </button>
            </div>

            {/* CONDITIONAL FIELD 1: DINE IN TABLE SELECTOR DROPDOWN */}
            {orderType === 'Dine in' && (
              <div className="p-2.5 rounded-2xl bg-purple-50/70 border border-purple-200 text-xs space-y-1">
                <label className="flex items-center gap-1 font-black text-[#2A1B3D]">
                  <LayoutGrid className="w-3.5 h-3.5 text-purple-700" />
                  <span>{t('select_table')}</span>
                </label>
                <select
                  value={selectedTableNumber}
                  onChange={(e) => setSelectedTableNumber(e.target.value)}
                  className="w-full text-xs font-extrabold bg-white border border-purple-300 rounded-xl px-2.5 py-1.5 text-[#2A1B3D] focus:outline-none focus:border-[#2A1B3D]"
                >
                  <option value="">-- {t('select_table')} --</option>
                  {tables.map(tbl => (
                    <option key={tbl.id} value={tbl.table_number}>
                      {t('table_number')} #{tbl.table_number} ({tbl.capacity} {t('table_capacity')} - {tbl.status})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* CONDITIONAL FIELD 2: DELIVERY PHONE (REQUIRED *) & ADDRESS (OPTIONAL) */}
            {orderType === 'Delivery' && (
              <div className="p-2.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs space-y-2">
                <div>
                  <label className="flex items-center gap-1 font-black text-amber-900 mb-1">
                    <Phone className="w-3.5 h-3.5 text-amber-700" />
                    <span>{t('customer_phone')}</span>
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="مثال: 0550 12 34 56"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    className="w-full p-2 rounded-xl border border-amber-300 bg-white font-extrabold text-xs focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1 font-bold text-gray-700 mb-1">
                    <MapPin className="w-3.5 h-3.5 text-gray-500" />
                    <span>{t('delivery_address')}</span>
                  </label>
                  <input
                    type="text"
                    placeholder="مثال: الجزائر العاصمة، حي... (اختياري)"
                    value={addressInput}
                    onChange={(e) => setAddressInput(e.target.value)}
                    className="w-full p-2 rounded-xl border border-gray-200 bg-white font-semibold text-xs focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>
              </div>
            )}

          </div>

        </div>

        {/* ── SCROLLABLE CART ITEMS (grows and scrolls) ── */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-3 py-3 min-h-0">
            {cartItemsDetailed.length === 0 ? (
              <div className="text-center py-16 text-gray-400 text-xs">
                <Utensils className="w-10 h-10 mx-auto mb-2 opacity-30 text-[#2A1B3D]" />
                <p className="font-bold text-gray-600">Cart is empty</p>
                <p className="text-[11px] text-gray-400 mt-1">Select food items from the menu to build order.</p>
              </div>
            ) : (
              cartItemsDetailed.map(({ dish, quantity }) => {
                const dishName = language === 'ar' ? dish.name_ar : language === 'fr' ? dish.name_fr : dish.name_en;
                return (
                  <div key={dish.id} className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#F8F9FA] border border-gray-100">
                    <img
                      src={dish.image_url}
                      alt={dishName}
                      className="w-12 h-12 rounded-lg object-cover bg-white"
                    />
                    <div className="flex-1 min-w-0">
                      <h5 className="font-bold text-xs text-[#2A1B3D] truncate">{dishName}</h5>
                      <span className="text-xs font-semibold text-gray-500">{dish.price.toFixed(2)} {t('currency')}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => removeFromCart(dish.id)}
                        className="w-6 h-6 rounded-md bg-white border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-100 text-xs"
                      >
                        -
                      </button>
                      <span className="font-bold text-xs text-[#2A1B3D]">{quantity}</span>
                      <button
                        onClick={() => addToCart(dish.id)}
                        className="w-6 h-6 rounded-md bg-[#2A1B3D] text-white flex items-center justify-center text-xs"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })
            )}
        </div>

        {/* ── BOTTOM SECTION (fixed — always visible) ── */}
        <div className="flex-shrink-0 pt-4 border-t border-gray-100 mt-2 space-y-4">
          
          {/* Payment Summary */}
          <div className="space-y-2 text-xs">
            <div className="flex justify-between text-gray-500">
              <span>{t('subtotal')}</span>
              <span className="font-semibold text-gray-800">{subtotal.toFixed(2)} {t('currency')}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>{t('discount')}</span>
                <span className="font-semibold">-{discount.toFixed(2)} {t('currency')}</span>
              </div>
            )}
            <div className="flex justify-between items-center pt-2 border-t border-gray-100 text-base font-extrabold text-[#2A1B3D]">
              <span>{t('total')}</span>
              <span className="text-xl">{total.toFixed(2)} {t('currency')}</span>
            </div>
          </div>

          {/* Payment Method Icons */}
          <div>
            <span className="block text-xs font-bold text-gray-500 mb-2">{t('payment_method')}</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setPaymentMethod('Cash')}
                className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border text-xs font-bold transition-all ${
                  paymentMethod === 'Cash'
                    ? 'border-[#2A1B3D] bg-[#2A1B3D]/5 text-[#2A1B3D]'
                    : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                }`}
              >
                <Banknote className="w-4 h-4" />
                <span>{t('cash')}</span>
              </button>
              <button
                onClick={() => setPaymentMethod('Card')}
                className={`flex items-center justify-center gap-2 p-2.5 rounded-xl border text-xs font-bold transition-all ${
                  paymentMethod === 'Card'
                    ? 'border-[#2A1B3D] bg-[#2A1B3D]/5 text-[#2A1B3D]'
                    : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>{t('card')}</span>
              </button>
            </div>
          </div>

          {/* Action Buttons: Print Thermal Receipt & Place Order */}
          <div className="space-y-2">
            {/* Auto Print on Order Checkbox Toggle */}
            <div className="flex items-center justify-between py-1 px-1 text-xs text-slate-600 font-bold border-b border-gray-100 mb-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoPrint}
                  onChange={toggleAutoPrint}
                  className="w-4 h-4 rounded text-[#2A1B3D] focus:ring-0 cursor-pointer"
                />
                <span className="text-[11px] sm:text-xs text-slate-700">{t('auto_print')}</span>
              </label>
            </div>

            {/* Print receipt button (active if cart has items OR if lastPlacedOrder exists) */}
            <button
              onClick={() => setShowReceiptModal(true)}
              disabled={!activeReceipt}
              className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                !activeReceipt 
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed border-gray-200' 
                  : 'bg-gray-50 text-gray-800 border-gray-300 hover:bg-gray-100 shadow-xs active:scale-[0.99]'
              }`}
            >
              <Printer className="w-4 h-4 text-slate-700" />
              <span>
                {cart.length > 0 
                  ? t('print_receipt') 
                  : (lastPlacedOrder ? `${t('print_last_receipt')} (#${lastPlacedOrder.order_number})` : t('print_receipt'))}
              </span>
            </button>

            <button
              onClick={async () => {
                if (orderType === 'Delivery' && !phoneInput.trim()) {
                  if (addToast) addToast(t('phone_required_error'), 'error');
                  return;
                }

                // Capture snapshot for receipt
                const itemsSnapshot = cartItemsDetailed.map(i => ({
                  name: language === 'ar' ? i.dish.name_ar : language === 'fr' ? i.dish.name_fr : i.dish.name_en,
                  quantity: i.quantity,
                  price: i.dish.price,
                  subtotal: i.dish.price * i.quantity
                }));
                const subtotalVal = subtotal;
                const totalVal = total;
                const discountVal = discount;
                const orderTypeVal = orderType;
                const paymentMethodVal = paymentMethod;
                const tableVal = selectedTableNumber;

                const newOrder = await placeOrder({
                  order_type: orderType,
                  discount: discount,
                  payment_method: paymentMethod,
                  table_number: orderType === 'Dine in' && selectedTableNumber ? parseInt(selectedTableNumber) : null,
                  phone: orderType === 'Delivery' ? phoneInput : null,
                  address: orderType === 'Delivery' ? addressInput : null,
                  customer_name: customerNameInput
                });

                if (newOrder) {
                  const receiptData = {
                    order_number: newOrder.order_number || currentOrderNumber,
                    order_type: orderTypeVal,
                    payment_method: paymentMethodVal,
                    table_number: tableVal,
                    items: itemsSnapshot,
                    subtotal: subtotalVal,
                    discount: discountVal,
                    total: totalVal,
                    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    date: new Date().toLocaleDateString()
                  };
                  setLastPlacedOrder(receiptData);

                  if (autoPrint) {
                    setTimeout(() => {
                      window.print();
                    }, 150);
                  }
                }

                setPhoneInput('');
                setAddressInput('');
                setCustomerNameInput('');
              }}
              disabled={cart.length === 0}
              className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl text-white font-extrabold text-sm shadow-md transition-all cursor-pointer ${
                cart.length === 0
                  ? 'bg-gray-300 cursor-not-allowed'
                  : 'bg-[#2A1B3D] hover:bg-[#3D2957] active:scale-[0.99]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{t('place_order')}</span>
            </button>
          </div>

        </div>

      </div>
      </div>
      )}


      {/* THERMAL RECEIPT PRINT STYLES - ULTRA FAST & COMPATIBLE WITH 80MM PRINTERS */}
      <style>{`
        @media print {
          @page {
            size: 80mm auto;
            margin: 0;
          }
          html, body {
            width: 80mm !important;
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
          }
          body * {
            visibility: hidden !important;
          }
          #printable-receipt, #printable-receipt * {
            visibility: visible !important;
          }
          #printable-receipt {
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 76mm !important;
            max-width: 76mm !important;
            padding: 2mm !important;
            margin: 0 auto !important;
            background: white !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            font-size: 13px !important;
            line-height: 1.4 !important;
            font-family: 'Courier New', Courier, monospace !important;
            color: #000 !important;
          }
          #printable-receipt .receipt-header h2 {
            font-size: 20px !important;
            font-weight: 900 !important;
          }
          #printable-receipt .receipt-divider {
            border-top: 1px dashed #000 !important;
          }
          #printable-receipt .print-tearoff {
            height: 8mm !important;
          }
        }
      `}</style>

      {/* THERMAL RECEIPT PREVIEW & PRINT MODAL */}
      <AnimatePresence>
        {showReceiptModal && activeReceipt && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl p-6 max-w-[420px] w-full shadow-2xl flex flex-col"
              style={{ maxHeight: '90vh' }}
            >
              <div className="flex items-center justify-between border-b pb-3 mb-4 flex-shrink-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-lg text-[#2A1B3D]">{t('thermal_receipt')}</h3>
                  <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs">
                    #{activeReceipt.order_number}
                  </span>
                </div>
                <button
                  onClick={() => setShowReceiptModal(false)}
                  className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="overflow-y-auto flex-1 min-h-0 mb-4">
                <div id="printable-receipt" className="bg-white p-4 rounded-lg border border-dashed border-gray-300 font-mono text-sm text-gray-900 leading-relaxed" style={{ width: '100%', maxWidth: '360px', margin: '0 auto' }}>
                  {/* Header */}
                  <div className="receipt-header text-center pb-2">
                    <h2 className="font-black text-xl uppercase tracking-wide">SINOVA</h2>
                    <div className="receipt-divider border-t border-dashed border-gray-400 my-2" />
                    <div className="flex justify-between text-xs text-gray-700 font-bold">
                      <span>#{activeReceipt.order_number}</span>
                      <span>{activeReceipt.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <div className="flex justify-between text-xs text-gray-700 font-bold mt-0.5">
                      <span>{activeReceipt.order_type}</span>
                      {activeReceipt.table_number && <span>{t('table_no')} #{activeReceipt.table_number}</span>}
                    </div>
                  </div>

                  <div className="receipt-divider border-t border-dashed border-gray-400 my-1" />

                  {/* Items */}
                  <div className="py-1 space-y-0.5">
                    {activeReceipt.items && activeReceipt.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between text-xs">
                        <span className="truncate" style={{ maxWidth: '220px' }}>{item.quantity}x {item.name}</span>
                        <span className="font-bold whitespace-nowrap">{(item.subtotal || item.price * item.quantity).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="receipt-divider border-t border-dashed border-gray-400 my-1" />

                  {/* Totals */}
                  <div className="py-1 space-y-0.5 text-xs">
                    {activeReceipt.discount > 0 && (
                      <div className="flex justify-between">
                        <span>{t('discount')}</span>
                        <span>-{activeReceipt.discount.toFixed(2)} {t('currency')}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-black text-base pt-1">
                      <span>TOTAL</span>
                      <span>{(activeReceipt.total || 0).toFixed(2)} {t('currency')}</span>
                    </div>
                  </div>

                  <div className="receipt-divider border-t border-dashed border-gray-400 my-1" />

                  {/* Payment */}
                  <div className="flex justify-between text-xs text-gray-600">
                    <span>Payment:</span>
                    <span className="font-bold uppercase">{activeReceipt.payment_method || 'CASH'}</span>
                  </div>

                  {/* Footer */}
                  <div className="text-center pt-3 pb-1 text-xs text-gray-500">
                    *** MERCI POUR VOTRE VISITE ***
                  </div>
                  {/* Blank space for thermal printer tear-off */}
                  <div className="print-tearoff" style={{ height: 0 }} />
                </div>

              </div>

              <div className="flex gap-2 pt-2 border-t border-gray-100 flex-shrink-0">
                <button
                  onClick={() => setShowReceiptModal(false)}
                  className="flex-1 py-3 rounded-xl border text-sm font-bold text-gray-600 hover:bg-gray-50"
                >
                  {t('cancel')}
                </button>
                <button
                  onClick={handlePrintNow}
                  className="flex-1 py-3 rounded-xl bg-[#2A1B3D] text-white text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#3D2957] shadow-md"
                >
                  <Printer className="w-4 h-4" />
                  <span>{t('print_now')}</span>
                </button>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
