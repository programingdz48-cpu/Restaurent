import React, { useState } from 'react';
import {
  Printer,
  CheckCircle2,
  Utensils,
  ShoppingBag,
  Truck,
  Phone,
  MapPin,
  Armchair,
  X
} from 'lucide-react';

export const POSCartPanel = ({
  t,
  getLocalizedName,
  cart,
  cartItemsDetailed,
  addToCart,
  removeFromCart,
  orderType,
  setOrderType,
  selectedTableNumber,
  setSelectedTableNumber,
  tables,
  phoneInput,
  setPhoneInput,
  addressInput,
  setAddressInput,
  total,
  autoPrint,
  toggleAutoPrint,
  lastPlacedOrder,
  submitting,
  onOpenPreviewReceipt,
  onOpenLastOrderReceipt,
  onPlaceOrder
}) => {
  const [activeControl, setActiveControl] = useState(null);

  const toggleControl = (panel) => {
    setActiveControl((prev) => (prev === panel ? null : panel));
  };

  const OrderTypeIcon =
    orderType === 'Delivery' ? Truck : orderType === 'Take away' ? ShoppingBag : Utensils;

  const orderTypeLabel =
    orderType === 'Delivery'
      ? t('delivery')
      : orderType === 'Take away'
        ? t('take_away')
        : t('dine_in');

  return (
    <div className="w-full xl:w-96 bg-white rounded-2xl border border-gray-100 p-4 sm:p-5 shadow-sm flex flex-col xl:sticky xl:top-4 xl:max-h-[calc(100vh-6rem)]">
      <div className="flex-shrink-0 pb-4 border-b border-gray-100 mb-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleControl('orderType')}
              title={orderTypeLabel}
              aria-label={orderTypeLabel}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer relative ${
                activeControl === 'orderType'
                  ? orderType === 'Delivery'
                    ? 'bg-amber-500 text-white shadow-md ring-2 ring-amber-200'
                    : 'bg-[#2A1B3D] text-white shadow-md ring-2 ring-purple-200'
                  : orderType === 'Delivery'
                    ? 'bg-amber-500 text-white shadow-xs hover:bg-amber-600'
                    : 'bg-[#2A1B3D] text-white shadow-xs hover:bg-[#3D2957]'
              }`}
            >
              <OrderTypeIcon className="w-4 h-4" />
            </button>

            {orderType === 'Dine in' && (
              <button
                type="button"
                onClick={() => toggleControl('table')}
                title={t('select_table')}
                aria-label={t('select_table')}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer relative border ${
                  activeControl === 'table'
                    ? 'bg-purple-100 text-[#2A1B3D] border-[#2A1B3D] shadow-xs'
                    : selectedTableNumber
                      ? 'bg-purple-50 text-[#2A1B3D] border-purple-300 hover:bg-purple-100'
                      : 'bg-[#F8F9FA] text-gray-600 border-gray-200 hover:bg-gray-100'
                }`}
              >
                <Armchair className="w-4 h-4" />
                {selectedTableNumber && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#2A1B3D] text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                    {selectedTableNumber}
                  </span>
                )}
              </button>
            )}
          </div>

          {activeControl && (
            <button
              type="button"
              onClick={() => setActiveControl(null)}
              className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {activeControl === 'orderType' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#F8F9FA] border border-gray-200">
              <button
                type="button"
                onClick={() => {
                  setOrderType('Dine in');
                  setActiveControl(null);
                }}
                className={`py-1.5 px-1.5 rounded-xl text-[10px] sm:text-[11px] font-black transition-all flex items-center justify-center gap-1 cursor-pointer min-w-0 ${
                  orderType === 'Dine in' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                <Utensils className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="truncate">{t('dine_in')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrderType('Take away');
                  setActiveControl(null);
                }}
                className={`py-1.5 px-1.5 rounded-xl text-[10px] sm:text-[11px] font-black transition-all flex items-center justify-center gap-1 cursor-pointer min-w-0 ${
                  orderType === 'Take away' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="truncate">{t('take_away')}</span>
              </button>
              <button
                type="button"
                onClick={() => setOrderType('Delivery')}
                className={`py-1.5 px-1.5 rounded-xl text-[10px] sm:text-[11px] font-black transition-all flex items-center justify-center gap-1 cursor-pointer min-w-0 ${
                  orderType === 'Delivery' ? 'bg-amber-500 text-white shadow-xs' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                <Truck className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="truncate">{t('delivery')}</span>
              </button>
            </div>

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
                    placeholder="0550 12 34 56"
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
                    value={addressInput}
                    onChange={(e) => setAddressInput(e.target.value)}
                    className="w-full p-2 rounded-xl border border-gray-200 bg-white font-semibold text-xs focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {activeControl === 'table' && orderType === 'Dine in' && (
          <div className="p-2.5 rounded-2xl bg-purple-50/70 border border-purple-200 text-xs space-y-1">
            <label className="flex items-center gap-1 font-black text-[#2A1B3D]">
              <Armchair className="w-3.5 h-3.5 text-purple-700" />
              <span>{t('select_table')}</span>
            </label>
            <select
              value={selectedTableNumber}
              onChange={(e) => {
                setSelectedTableNumber(e.target.value);
                setActiveControl(null);
              }}
              className="w-full text-xs font-extrabold bg-white border border-purple-300 rounded-xl px-2.5 py-1.5 text-[#2A1B3D] focus:outline-none focus:border-[#2A1B3D]"
            >
              <option value="">-- {t('select_table')} --</option>
              {tables.map((tbl) => (
                <option key={tbl.id} value={tbl.table_number}>
                  {t('table_number')} #{tbl.table_number} ({tbl.capacity} {t('table_capacity')} - {tbl.status})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* CART ITEMS */}
      <div className="flex-1 overflow-y-auto pr-1 space-y-3 py-2 min-h-0">
        {cartItemsDetailed.length === 0 ? (
          <div className="text-center py-6 xl:py-12 text-gray-400 text-xs">
            <Utensils className="w-10 h-10 mx-auto mb-2 opacity-30 text-[#2A1B3D]" />
            <p className="font-bold text-gray-600">{t('cart_empty_title')}</p>
            <p className="text-[11px] text-gray-400 mt-1">{t('cart_empty_subtitle')}</p>
          </div>
        ) : (
          cartItemsDetailed.map(({ dish, quantity }) => {
            const dishName = getLocalizedName(dish);
            return (
              <div
                key={dish.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#F8F9FA] border border-gray-100"
              >
                <img
                  src={dish.image_url}
                  alt={dishName}
                  className="w-12 h-12 rounded-lg object-cover bg-white"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = '/images/beef_steak.webp';
                  }}
                />
                <div className="flex-1 min-w-0">
                  <h5 className="font-bold text-xs text-[#2A1B3D] truncate">{dishName}</h5>
                  <span className="text-xs font-semibold text-gray-500">
                    {dish.price.toFixed(0)} {t('currency')}
                  </span>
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

      {/* FOOTER SUMMARY */}
      <div className="flex-shrink-0 pt-4 border-t border-gray-100 mt-2 space-y-3">
        <div className="flex justify-between items-center text-base font-extrabold text-[#2A1B3D]">
          <span>{t('total')}</span>
          <span className="text-xl">
            {total.toFixed(0)} {t('currency')}
          </span>
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-2 cursor-pointer select-none py-1 text-xs font-bold text-slate-700 border-b border-gray-100">
            <input
              type="checkbox"
              checked={autoPrint}
              onChange={toggleAutoPrint}
              className="w-4 h-4 rounded accent-[#2A1B3D] cursor-pointer"
            />
            <span>{t('auto_print')}</span>
          </label>

          {cart.length > 0 ? (
            <button
              onClick={onOpenPreviewReceipt}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-bold transition-all bg-gray-50 text-gray-800 border-gray-300 hover:bg-gray-100 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{t('print_receipt')}</span>
            </button>
          ) : lastPlacedOrder ? (
            <button
              onClick={onOpenLastOrderReceipt}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-bold transition-all bg-gray-50 text-gray-800 border-gray-300 hover:bg-gray-100 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>
                {t('print_last_receipt')} (#{lastPlacedOrder.order_number})
              </span>
            </button>
          ) : (
            <button
              disabled
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-bold bg-gray-100 text-gray-400 cursor-not-allowed border-gray-200"
            >
              <Printer className="w-4 h-4" />
              <span>{t('print_receipt')}</span>
            </button>
          )}

          <button
            onClick={onPlaceOrder}
            disabled={cart.length === 0 || submitting}
            className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl text-white font-extrabold text-sm shadow-md transition-all cursor-pointer ${
              cart.length === 0 || submitting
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
  );
};
