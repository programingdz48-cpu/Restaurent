import React from 'react';
import { Printer, X } from 'lucide-react';

export const ReceiptModal = ({ receiptData, onClose, onPrint, t }) =>
  receiptData ? (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
      <div
        className="bg-white rounded-3xl p-6 max-w-[420px] w-full shadow-2xl flex flex-col"
        style={{ maxHeight: '90vh' }}
      >
            <div className="flex items-center justify-between border-b pb-3 mb-4 flex-shrink-0">
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-lg text-[#2A1B3D]">{t('thermal_receipt')}</h3>
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs">
                  {receiptData.orderNumber}
                </span>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 min-h-0 mb-4">
              <div
                id="printable-receipt"
                className="bg-white p-4 rounded-lg border border-dashed border-gray-300 font-mono text-sm text-gray-900 leading-relaxed"
                style={{ width: '100%', maxWidth: '360px', margin: '0 auto' }}
              >
                <div className="receipt-header text-center pb-2">
                  <h2 className="font-black text-xl uppercase tracking-wide">{t('appName')}</h2>
                  <div className="receipt-divider border-t border-dashed border-gray-400 my-2" />
                  <div className="flex justify-between text-xs text-gray-700 font-bold">
                    <span>{receiptData.orderNumber}</span>
                    <span>
                      {receiptData.createdAt.toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-gray-700 font-bold mt-0.5">
                    <span>
                      {receiptData.orderType === 'Take away'
                        ? t('take_away')
                        : receiptData.orderType === 'Delivery'
                        ? t('delivery')
                        : t('dine_in')}
                    </span>
                    {receiptData.tableNumber && (
                      <span>
                        {t('table_no')} #{receiptData.tableNumber}
                      </span>
                    )}
                  </div>
                  {receiptData.phone && (
                    <div className="text-[11px] text-start font-bold text-gray-700 mt-0.5">
                      {receiptData.phone}
                    </div>
                  )}
                </div>

                <div className="receipt-divider border-t border-dashed border-gray-400 my-1" />

                <div className="py-1 space-y-0.5">
                  {receiptData.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between text-xs gap-2">
                      <span className="truncate" style={{ maxWidth: '220px' }}>
                        {item.quantity}x {item.name}
                      </span>
                      <span className="font-bold whitespace-nowrap">
                        {item.lineTotal.toFixed(0)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="receipt-divider border-t border-dashed border-gray-400 my-1" />

                <div className="py-1 space-y-0.5 text-xs">
                  {receiptData.discount > 0 && (
                    <div className="flex justify-between">
                      <span>{t('discount')}</span>
                      <span>
                        -{receiptData.discount.toFixed(0)} {t('currency')}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between font-black text-base pt-1">
                    <span>{t('total')}</span>
                    <span>
                      {receiptData.total.toFixed(0)} {t('currency')}
                    </span>
                  </div>
                </div>

                <div className="receipt-divider border-t border-dashed border-gray-400 my-1" />

                <div className="flex justify-between text-xs text-gray-600">
                  <span>{t('payment_method')}:</span>
                  <span className="font-bold uppercase">
                    {receiptData.paymentMethod === 'Card' ? t('card') : t('cash')}
                  </span>
                </div>

                <div className="text-center pt-3 pb-1 text-xs text-gray-500">
                  {t('receipt_thank_you')}
                </div>
                <div className="print-tearoff" style={{ height: 0 }} />
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-gray-100 flex-shrink-0">
              <button
                onClick={onClose}
                className="flex-1 py-3 rounded-xl border text-sm font-bold text-gray-600 hover:bg-gray-50"
              >
                {t('cancel')}
              </button>
              <button
                onClick={onPrint}
                className="flex-1 py-3 rounded-xl bg-[#2A1B3D] text-white text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#3D2957] shadow-md"
              >
                <Printer className="w-4 h-4" />
                <span>{t('print_now')}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null;
