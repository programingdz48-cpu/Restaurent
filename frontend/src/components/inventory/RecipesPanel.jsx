import React, { useState, useMemo, useDeferredValue, useEffect } from 'react';
import { PaginationBar } from '../PaginationBar';
import { Utensils, ChefHat, Trash2, DollarSign, X, Layers, Search, ArrowLeft } from 'lucide-react';

const DISHES_PER_PAGE = 12;

export const RecipesPanel = ({
  t,
  language,
  dishes,
  categories = [],
  ingredients,
  selectedDishId,
  setSelectedDishId,
  dishRecipeData,
  addRecipeIngId,
  setAddRecipeIngId,
  addRecipeQty,
  setAddRecipeQty,
  onAddRecipeItem,
  onRemoveRecipeItem
}) => {
  const [showCostDetails, setShowCostDetails] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [dishSearch, setDishSearch] = useState('');
  const deferredSearch = useDeferredValue(dishSearch);
  const [page, setPage] = useState(1);

  const getLocalized = (item) =>
    language === 'ar' ? item.name_ar : language === 'fr' ? item.name_fr : item.name_en;

  const categoryCounts = useMemo(() => {
    const map = new Map();
    for (const d of dishes) {
      map.set(d.category_id, (map.get(d.category_id) || 0) + 1);
    }
    return map;
  }, [dishes]);

  const filteredDishes = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return dishes.filter((d) => {
      if (selectedCategoryId && d.category_id !== selectedCategoryId) return false;
      if (!query) return true;
      return (
        (d.name_en && d.name_en.toLowerCase().includes(query)) ||
        (d.name_ar && d.name_ar.toLowerCase().includes(query)) ||
        (d.name_fr && d.name_fr.toLowerCase().includes(query))
      );
    });
  }, [dishes, selectedCategoryId, deferredSearch]);

  useEffect(() => {
    setPage(1);
  }, [selectedCategoryId, deferredSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredDishes.length / DISHES_PER_PAGE));
  const paginatedDishes = useMemo(() => {
    const start = (page - 1) * DISHES_PER_PAGE;
    return filteredDishes.slice(start, start + DISHES_PER_PAGE);
  }, [filteredDishes, page]);

  const activeCategory = categories.find((c) => c.id === selectedCategoryId);
  const showingDishes = Boolean(selectedCategoryId) || Boolean(deferredSearch.trim()) || categories.length === 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="bg-white p-5 rounded-3xl border-2 border-slate-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-black text-sm text-[#2A1B3D] flex items-center gap-2">
            {showingDishes && categories.length > 0 ? (
              <Layers className="w-4 h-4 text-purple-700" />
            ) : (
              <Utensils className="w-4 h-4 text-purple-700" />
            )}
            <span>
              {activeCategory ? getLocalized(activeCategory) : t('foodies_menu')}
            </span>
          </h3>

          {showingDishes && categories.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId(null);
                setDishSearch('');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-[#2A1B3D] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
              <span>{t('foodies_menu')}</span>
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={dishSearch}
            onChange={(e) => setDishSearch(e.target.value)}
            placeholder={t('dish_name')}
            className="w-full pl-8 rtl:pl-3 rtl:pr-8 pr-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs font-semibold focus:outline-none focus:border-[#2A1B3D]"
          />
        </div>

        {!showingDishes ? (
          <div className="space-y-2 mt-2 max-h-[500px] overflow-y-auto pr-1">
            {categories.map((cat) => {
              const count = categoryCounts.get(cat.id) || 0;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className="w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl border-2 border-slate-100 bg-slate-50 hover:bg-purple-50 hover:border-[#2A1B3D]/40 text-start transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#2A1B3D]/10 text-[#2A1B3D] flex items-center justify-center flex-shrink-0">
                      <Layers className="w-4 h-4" />
                    </div>
                    <span className="font-extrabold text-xs text-[#2A1B3D] truncate">
                      {getLocalized(cat)}
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-black text-[#2A1B3D] flex-shrink-0">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3 mt-2">
            {categories.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                      selectedCategoryId === cat.id
                        ? 'bg-[#2A1B3D] text-white border-[#2A1B3D]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {getLocalized(cat)}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-2 max-h-[440px] overflow-y-auto pr-1">
              {paginatedDishes.map((dish) => {
                const isSelected = selectedDishId === dish.id;
                const dishName = getLocalized(dish);

                return (
                  <button
                    key={dish.id}
                    onClick={() => setSelectedDishId(dish.id)}
                    className={`w-full flex items-center gap-3 p-3 rounded-2xl border-2 text-start transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#2A1B3D] bg-[#2A1B3D]/5 shadow-xs'
                        : 'border-slate-100 bg-slate-50 hover:bg-slate-100/70'
                    }`}
                  >
                    <img
                      src={dish.image_url}
                      alt={dishName}
                      loading="lazy"
                      className="w-11 h-11 rounded-xl object-cover bg-gray-200 border"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = '/images/beef_steak.webp';
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-extrabold text-xs text-[#2A1B3D] truncate">{dishName}</p>
                      <p className="text-[11px] font-black text-emerald-700">
                        {dish.price.toFixed(0)} {t('currency')}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <PaginationBar page={page} totalPages={totalPages} onPageChange={setPage} t={t} />
          </div>
        )}
      </div>

      <div className="lg:col-span-2 bg-white p-5 sm:p-6 rounded-3xl border-2 border-slate-200 shadow-xs space-y-6">
        {dishRecipeData ? (
          <>
            <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-50 to-purple-50/50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-[#2A1B3D] text-white flex items-center justify-center font-black">
                    <ChefHat className="w-6 h-6" />
                  </div>
                  <h3 className="font-black text-base text-[#2A1B3D]">
                    {language === 'ar'
                      ? dishRecipeData.dish_name_ar
                      : language === 'fr'
                      ? dishRecipeData.dish_name_fr
                      : dishRecipeData.dish_name_en}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setShowCostDetails((prev) => !prev)}
                  title={`${t('sale_price')} / ${t('estimated_cost_per_dish')} / ${t('profit_margin')}`}
                  aria-label={t('profit_margin')}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-all shadow-xs cursor-pointer ${
                    showCostDetails
                      ? 'bg-[#2A1B3D] text-white border-[#2A1B3D]'
                      : 'bg-white text-[#2A1B3D] border-slate-200 hover:bg-purple-50 hover:border-[#2A1B3D]'
                  }`}
                >
                  <DollarSign className="w-5 h-5" />
                </button>
              </div>

              {showCostDetails && (
                <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200/80">
                  <div className="grid grid-cols-3 gap-3 flex-1">
                    <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                      <p className="text-[10px] text-gray-500 font-bold">{t('sale_price')}</p>
                      <p className="text-sm font-black text-[#2A1B3D]">
                        {dishRecipeData.dish_price.toFixed(0)} {t('currency')}
                      </p>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                      <p className="text-[10px] text-gray-500 font-bold">{t('estimated_cost_per_dish')}</p>
                      <p className="text-sm font-black text-amber-700">
                        {dishRecipeData.estimated_cost.toFixed(0)} {t('currency')}
                      </p>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                      <p className="text-[10px] text-gray-500 font-bold">{t('profit_margin')}</p>
                      <p className="text-sm font-black text-emerald-700">
                        {dishRecipeData.margin.toFixed(0)} {t('currency')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCostDetails(false)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-white cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(dishRecipeData.recipes || []).map((item) => (
                <div
                  key={item.ingredient_id}
                  className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200"
                >
                  <div>
                    <p className="font-extrabold text-xs text-[#2A1B3D]">
                      {language === 'ar'
                        ? item.name_ar
                        : language === 'fr'
                        ? item.name_fr
                        : item.name_en}
                    </p>
                    <p className="text-[11px] text-blue-700 font-black mt-0.5">
                      {item.quantity} {item.unit}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <p className="text-xs font-black text-amber-700">
                      {(item.cost_per_serving || 0).toFixed(0)} {t('currency')}
                    </p>
                    <button
                      onClick={() => onRemoveRecipeItem(item.ingredient_id)}
                      className="p-1.5 rounded-xl hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={onAddRecipeItem}
              className="p-4 rounded-2xl bg-[#2A1B3D]/5 border border-[#2A1B3D]/20 space-y-3"
            >
              <h4 className="font-black text-xs text-[#2A1B3D]">{t('add_recipe_item')}</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <select
                    required
                    value={addRecipeIngId}
                    onChange={(e) => setAddRecipeIngId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 bg-white font-semibold text-xs focus:outline-none"
                  >
                    <option value="">-- {t('ingredient_name')} --</option>
                    {ingredients.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {language === 'ar' ? ing.name_ar : language === 'fr' ? ing.name_fr : ing.name_en} (
                        {ing.unit}) - {ing.purchase_price} {t('currency')}/{ing.unit}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    placeholder="0.25"
                    value={addRecipeQty}
                    onChange={(e) => setAddRecipeQty(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 bg-white font-semibold text-xs focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#2A1B3D] text-white text-xs font-black hover:bg-[#3D2957] transition-all cursor-pointer"
              >
                {t('confirm')}
              </button>
            </form>
          </>
        ) : (
          <div className="p-12 text-center text-gray-400 font-bold text-xs">{t('loading')}</div>
        )}
      </div>
    </div>
  );
};
