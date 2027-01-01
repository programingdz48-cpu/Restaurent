import React from 'react';
import { X } from 'lucide-react';

export const IngredientFormModal = ({
  open,
  editingIng,
  ingForm,
  setIngForm,
  onClose,
  onSubmit,
  t
}) =>
  open ? (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
          <div className="flex items-center justify-between border-b pb-3">
            <h3 className="font-black text-base text-[#2A1B3D]">
              {editingIng ? t('edit_ingredient') : t('add_ingredient')}
            </h3>
            <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-100 text-gray-400">
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={onSubmit} className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-gray-700 mb-1">{t('ingredient_name')} (AR)</label>
              <input
                type="text"
                required
                value={ingForm.name_ar}
                onChange={(e) => setIngForm({ ...ingForm, name_ar: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-gray-700 mb-1">{t('ingredient_name')} (EN)</label>
                <input
                  type="text"
                  value={ingForm.name_en}
                  onChange={(e) => setIngForm({ ...ingForm, name_en: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">{t('ingredient_name')} (FR)</label>
                <input
                  type="text"
                  value={ingForm.name_fr}
                  onChange={(e) => setIngForm({ ...ingForm, name_fr: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  {t('purchase_price')} ({t('currency')})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={ingForm.purchase_price}
                  onChange={(e) => setIngForm({ ...ingForm, purchase_price: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">{t('unit')}</label>
                <select
                  value={ingForm.unit}
                  onChange={(e) => setIngForm({ ...ingForm, unit: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold"
                >
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="L">L</option>
                  <option value="ml">ml</option>
                  <option value="pcs">pcs</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-gray-700 mb-1">{t('stock_remaining')}</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={ingForm.stock}
                  onChange={(e) => setIngForm({ ...ingForm, stock: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">{t('min_threshold')}</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={ingForm.min_threshold}
                  onChange={(e) => setIngForm({ ...ingForm, min_threshold: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-semibold"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl border font-bold text-gray-600 hover:bg-gray-50"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#2A1B3D] text-white font-extrabold shadow-md hover:bg-[#3D2957]"
              >
                {t('confirm')}
              </button>
            </div>
          </form>
        </div>
      </div>
    ) : null;

export const IngredientLogModal = ({
  open,
  targetIng,
  logActionType,
  logQuantity,
  setLogQuantity,
  onClose,
  onSubmit,
  language,
  formatQty,
  t
}) =>
  open && targetIng ? (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
          <div className="flex items-center justify-between border-b pb-3">
            <h3 className="font-black text-base text-[#2A1B3D]">
              {logActionType === 'restock' ? t('restock') : t('log_usage')}
            </h3>
            <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-100 text-gray-400">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 space-y-1">
            <p>
              {language === 'ar'
                ? targetIng.name_ar
                : language === 'fr'
                ? targetIng.name_fr
                : targetIng.name_en}
            </p>
            <p className="text-emerald-700">
              {formatQty(targetIng.stock)} {targetIng.unit}
            </p>
          </div>

          <form onSubmit={onSubmit} className="space-y-3 text-xs">
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              autoFocus
              placeholder="50"
              value={logQuantity}
              onChange={(e) => setLogQuantity(e.target.value)}
              className="w-full p-3 rounded-xl border border-gray-200 font-bold bg-gray-50 text-sm focus:outline-none focus:border-[#2A1B3D]"
            />

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl border font-bold text-gray-600 hover:bg-gray-50"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className={`flex-1 py-2.5 rounded-xl text-white font-extrabold shadow-md ${
                  logActionType === 'restock'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {t('confirm')}
              </button>
            </div>
          </form>
        </div>
      </div>
    ) : null;
