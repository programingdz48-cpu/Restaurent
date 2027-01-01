import React, { useState, useMemo, useCallback, useEffect, useDeferredValue } from 'react';
import { useApp } from '../context/useApp';
import { OrderTrackerScreen } from './OrderTrackerScreen';
import { ReceiptModal } from '../components/ReceiptModal';
import { PaginationBar } from '../components/PaginationBar';
import { POSCartPanel } from '../components/pos/POSCartPanel';
import { Plus, Minus, Layers, ShoppingBag, Clock } from 'lucide-react';

const DISHES_PER_PAGE = 18;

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
    addToast
  } = useApp();

  const [subTab, setSubTab] = useState('pos');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [orderType, setOrderType] = useState('Dine in');
  const [receiptData, setReceiptData] = useState(null);
  const [lastPlacedOrder, setLastPlacedOrder] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [page, setPage] = useState(1);

  const [autoPrint, setAutoPrint] = useState(() => localStorage.getItem('restoflow_autoprint') === 'true');
  const [selectedTableNumber, setSelectedTableNumber] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [addressInput, setAddressInput] = useState('');

  const toggleAutoPrint = () => {
    setAutoPrint((prev) => {
      const next = !prev;
      localStorage.setItem('restoflow_autoprint', String(next));
      return next;
    });
  };

  const getLocalizedName = useCallback(
    (item) => (language === 'ar' ? item.name_ar : language === 'fr' ? item.name_fr : item.name_en),
    [language]
  );

  const preparingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'Preparing' || o.status === 'Pending').length,
    [orders]
  );

  const deferredSearchQuery = useDeferredValue(searchQuery);

  const filteredDishes = useMemo(() => {
    const query = deferredSearchQuery.trim().toLowerCase();
    return dishes.filter((dish) => {
      const matchesCategory = selectedCategory === 'All' || dish.category_id === Number(selectedCategory);
      if (!matchesCategory) return false;
      if (!query) return true;
      return getLocalizedName(dish).toLowerCase().includes(query);
    });
  }, [dishes, selectedCategory, deferredSearchQuery, getLocalizedName]);

  useEffect(() => {
    setPage(1);
  }, [selectedCategory, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredDishes.length / DISHES_PER_PAGE));
  const paginatedDishes = useMemo(() => {
    const start = (page - 1) * DISHES_PER_PAGE;
    return filteredDishes.slice(start, start + DISHES_PER_PAGE);
  }, [filteredDishes, page]);

  const cartItemsDetailed = useMemo(() => {
    return cart
      .map((item) => {
        const dish = dishes.find((d) => d.id === item.dish_id);
        return { ...item, dish };
      })
      .filter((item) => item.dish);
  }, [cart, dishes]);

  const subtotal = useMemo(
    () => cartItemsDetailed.reduce((sum, item) => sum + item.dish.price * item.quantity, 0),
    [cartItemsDetailed]
  );
  const total = Math.max(0, subtotal);

  const buildOrderReceipt = (order) => {
    const orderSubtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    return {
      orderNumber: `#${order.order_number}`,
      orderType: order.order_type,
      tableNumber: order.table_number,
      phone: order.phone,
      paymentMethod: order.payment_method || 'Cash',
      createdAt: order.created_at ? new Date(order.created_at) : new Date(),
      items: order.items.map((item) => ({
        name:
          language === 'ar'
            ? item.dish_name_ar
            : language === 'fr'
            ? item.dish_name_fr
            : item.dish_name_en,
        quantity: item.quantity,
        lineTotal: item.price * item.quantity
      })),
      subtotal: orderSubtotal,
      discount: order.discount || 0,
      total: order.total_amount
    };
  };

  const handleOpenPreviewReceipt = () => {
    setReceiptData({
      orderNumber: t('receipt_draft'),
      orderType,
      tableNumber: orderType === 'Dine in' && selectedTableNumber ? selectedTableNumber : null,
      phone: orderType === 'Delivery' ? phoneInput : null,
      paymentMethod: 'Cash',
      createdAt: new Date(),
      items: cartItemsDetailed.map(({ dish, quantity }) => ({
        name: getLocalizedName(dish),
        quantity,
        lineTotal: dish.price * quantity
      })),
      subtotal,
      discount: 0,
      total
    });
  };

  const handlePlaceOrder = async () => {
    if (cart.length === 0 || submitting) return;
    if (orderType === 'Delivery' && !phoneInput.trim()) {
      addToast(t('phone_required_error'), 'error');
      return;
    }

    setSubmitting(true);
    try {
      const createdOrder = await placeOrder({
        order_type: orderType,
        discount: 0,
        payment_method: 'Cash',
        table_number:
          orderType === 'Dine in' && selectedTableNumber ? parseInt(selectedTableNumber, 10) : null,
        phone: orderType === 'Delivery' ? phoneInput.trim() : null,
        address: orderType === 'Delivery' ? addressInput.trim() : null
      });

      if (createdOrder) {
        setLastPlacedOrder(createdOrder);
        setSelectedTableNumber('');
        setPhoneInput('');
        setAddressInput('');
        if (autoPrint) {
          setReceiptData(buildOrderReceipt(createdOrder));
          setTimeout(() => {
            window.print();
          }, 200);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-5">
      <div className="inline-flex bg-slate-100 p-1.5 rounded-2xl border border-slate-300 items-center gap-1.5 shadow-xs">
        <button
          onClick={() => setSubTab('pos')}
          title={t('new_order_pos')}
          aria-label={t('new_order_pos')}
          className={`w-11 h-10 flex items-center justify-center rounded-xl transition-all cursor-pointer ${
            subTab === 'pos'
              ? 'bg-[#2A1B3D] text-white shadow-md'
              : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/60'
          }`}
        >
          <ShoppingBag className="w-5 h-5" />
        </button>

        <button
          onClick={() => setSubTab('tracker')}
          title={t('order_tracking')}
          aria-label={t('order_tracking')}
          className={`w-11 h-10 flex items-center justify-center rounded-xl transition-all relative cursor-pointer ${
            subTab === 'tracker'
              ? 'bg-[#2A1B3D] text-white shadow-md'
              : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/60'
          }`}
        >
          <Clock className="w-5 h-5 text-amber-400" />
          {preparingOrdersCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center animate-pulse shadow-sm">
              {preparingOrdersCount}
            </span>
          )}
        </button>
      </div>

      {subTab === 'tracker' ? (
        <OrderTrackerScreen />
      ) : (
        <div className="flex flex-col xl:flex-row gap-6 items-start">
          <div className="flex-1 space-y-6 w-full">
            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#2A1B3D]" />
                  <h3 className="text-sm font-extrabold text-[#2A1B3D]">{t('foodies_menu')}</h3>
                </div>
                <span className="text-xs text-gray-400 font-medium">
                  {filteredDishes.length} {t('items_count')}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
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

                {categories.map((cat) => (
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
                      {getLocalizedName(cat)}
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {paginatedDishes.map((dish) => {
                const dishName = getLocalizedName(dish);
                const inCart = cart.find((c) => c.dish_id === dish.id);

                return (
                  <div
                    key={dish.id}
                    className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative w-full h-36 mb-3 rounded-xl overflow-hidden bg-gray-50 flex items-center justify-center">
                        <img
                          src={dish.image_url}
                          alt={dishName}
                          loading="lazy"
                          className="w-full h-full object-cover transform hover:scale-105 transition-transform duration-300"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = '/images/beef_steak.webp';
                          }}
                        />
                        {!dish.is_available && (
                          <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white font-bold text-xs">
                            {t('unavailable')}
                          </div>
                        )}
                      </div>

                      <div className="flex items-start justify-between gap-2 mb-2">
                        <h4 className="font-bold text-sm text-[#2A1B3D] line-clamp-1">{dishName}</h4>
                        <span className="font-extrabold text-sm text-[#2A1B3D] bg-gray-50 px-2.5 py-0.5 rounded-lg border border-gray-100 shrink-0">
                          {dish.price.toFixed(0)} {t('currency')}
                        </span>
                      </div>
                    </div>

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
                            disabled={!dish.is_available}
                            className="w-7 h-7 rounded-lg bg-[#2A1B3D] text-white font-bold flex items-center justify-center hover:bg-[#3D2957] transition-colors disabled:opacity-40"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => addToCart(dish.id)}
                          disabled={!dish.is_available}
                          className={`w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition-all shadow-xs ${
                            dish.is_available
                              ? 'bg-[#2A1B3D] text-white hover:bg-[#3D2957]'
                              : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                          }`}
                        >
                          <Plus className="w-4 h-4" />
                          <span>{dish.is_available ? t('add_to_cart') : t('unavailable')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <PaginationBar page={page} totalPages={totalPages} onPageChange={setPage} t={t} />
          </div>

          <POSCartPanel
            t={t}
            getLocalizedName={getLocalizedName}
            cart={cart}
            cartItemsDetailed={cartItemsDetailed}
            addToCart={addToCart}
            removeFromCart={removeFromCart}
            orderType={orderType}
            setOrderType={setOrderType}
            selectedTableNumber={selectedTableNumber}
            setSelectedTableNumber={setSelectedTableNumber}
            tables={tables}
            phoneInput={phoneInput}
            setPhoneInput={setPhoneInput}
            addressInput={addressInput}
            setAddressInput={setAddressInput}
            total={total}
            autoPrint={autoPrint}
            toggleAutoPrint={toggleAutoPrint}
            lastPlacedOrder={lastPlacedOrder}
            submitting={submitting}
            onOpenPreviewReceipt={handleOpenPreviewReceipt}
            onOpenLastOrderReceipt={() => setReceiptData(buildOrderReceipt(lastPlacedOrder))}
            onPlaceOrder={handlePlaceOrder}
          />
        </div>
      )}

      <ReceiptModal
        receiptData={receiptData}
        onClose={() => setReceiptData(null)}
        onPrint={() => window.print()}
        t={t}
      />
    </div>
  );
};
