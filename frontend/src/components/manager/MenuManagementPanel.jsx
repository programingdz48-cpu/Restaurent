import React, { useState, useMemo, useEffect, useDeferredValue } from 'react';
import { PaginationBar } from '../PaginationBar';
import {
  Plus,
  Edit3,
  Trash2,
  X,
  Upload,
  FolderPlus,
  AlertTriangle,
  Layers,
  Search
} from 'lucide-react';

const ITEMS_PER_PAGE = 15;

export const MenuManagementPanel = ({
  t,
  getLocalizedName,
  dishes,
  categories,
  addCategory,
  uploadDishImage,
  addOrUpdateDish,
  deleteDish,
  addToast
}) => {
  const [page, setPage] = useState(1);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [dishSearch, setDishSearch] = useState('');
  const deferredSearch = useDeferredValue(dishSearch);
  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingDishId, setDeletingDishId] = useState(null);

  const [editingDish, setEditingDish] = useState(null);
  const [dishForm, setDishForm] = useState({
    name_en: '',
    name_ar: '',
    name_fr: '',
    price: '',
    category_id: 1,
    image_url: '',
    station: '',
    is_available: true
  });

  const [categoryForm, setCategoryForm] = useState({
    name_en: '',
    name_ar: '',
    name_fr: '',
    station: 'kitchen'
  });

  const [imagePreview, setImagePreview] = useState(null);
  const [uploadingImage, setUploadingImage] = useState(false);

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
      if (selectedCategory !== 'All' && String(d.category_id) !== selectedCategory) return false;
      if (!query) return true;
      return (
        (d.name_en && d.name_en.toLowerCase().includes(query)) ||
        (d.name_ar && d.name_ar.toLowerCase().includes(query)) ||
        (d.name_fr && d.name_fr.toLowerCase().includes(query))
      );
    });
  }, [dishes, selectedCategory, deferredSearch]);

  useEffect(() => {
    setPage(1);
  }, [selectedCategory, deferredSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredDishes.length / ITEMS_PER_PAGE));

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paginatedDishes = useMemo(() => {
    const start = (page - 1) * ITEMS_PER_PAGE;
    return filteredDishes.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredDishes, page]);

  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const uploadedUrl = await uploadDishImage(file);
      setImagePreview(uploadedUrl);
      setDishForm((prev) => ({ ...prev, image_url: uploadedUrl }));
      addToast(t('toast_image_uploaded'), 'success', 1800);
    } catch (err) {
      addToast(err.message || t('toast_upload_failed'), 'error');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleCategorySave = async (e) => {
    e.preventDefault();
    const ok = await addCategory({
      name_en: categoryForm.name_en || categoryForm.name_ar || 'New Category',
      name_ar: categoryForm.name_ar || categoryForm.name_en || 'قائمة جديدة',
      name_fr: categoryForm.name_fr || categoryForm.name_en || 'Nouvelle Catégorie',
      station: categoryForm.station || 'kitchen'
    });
    if (ok) {
      setCategoryModalOpen(false);
      setCategoryForm({ name_en: '', name_ar: '', name_fr: '', station: 'kitchen' });
    }
  };

  const handleDishSave = async (e) => {
    e.preventDefault();
    if (uploadingImage) return;

    const ok = await addOrUpdateDish({
      ...dishForm,
      id: editingDish?.id,
      name_en: dishForm.name_en || dishForm.name_ar || 'New Dish',
      name_ar: dishForm.name_ar || dishForm.name_en || 'طبق جديد',
      name_fr: dishForm.name_fr || dishForm.name_en || 'Nouveau Plat',
      price: Number(dishForm.price || 0),
      category_id: Number(dishForm.category_id || categories[0]?.id || 1),
      image_url: dishForm.image_url || '/images/beef_steak.webp',
      station: dishForm.station || '',
      is_available: Boolean(dishForm.is_available)
    });

    if (ok) {
      setDishModalOpen(false);
      setEditingDish(null);
      setImagePreview(null);
    }
  };

  const handleToggleAvailability = (dish) => {
    addOrUpdateDish({
      id: dish.id,
      is_available: !dish.is_available
    });
  };

  const handleDeleteRequest = (dishId) => {
    setDeletingDishId(dishId);
    setDeleteConfirmOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (deletingDishId) {
      await deleteDish(deletingDishId);
    }
    setDeleteConfirmOpen(false);
    setDeletingDishId(null);
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b">
        <h3 className="font-extrabold text-lg text-[#2A1B3D]">
          {t('menu')} ({dishes.length})
        </h3>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setCategoryForm({ name_en: '', name_ar: '', name_fr: '', station: 'kitchen' });
              setCategoryModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-100 text-gray-800 border border-gray-200 font-extrabold text-xs hover:bg-gray-200 transition-all cursor-pointer"
          >
            <FolderPlus className="w-4 h-4 text-[#2A1B3D]" />
            <span>{t('add_category')}</span>
          </button>

          <button
            onClick={() => {
              setEditingDish(null);
              setDishForm({
                name_en: '',
                name_ar: '',
                name_fr: '',
                price: '',
                category_id: categories[0]?.id || 1,
                image_url: '',
                station: '',
                is_available: true
              });
              setImagePreview(null);
              setDishModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2A1B3D] text-white font-extrabold text-xs shadow-md hover:bg-[#3D2957] transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t('add_dish')}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#2A1B3D] me-1">
            <Layers className="w-3.5 h-3.5" />
          </span>
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-[#2A1B3D] text-white border-[#2A1B3D] shadow-xs'
                : 'bg-[#F8F9FA] text-gray-700 border-gray-200 hover:bg-gray-100'
            }`}
          >
            {t('all')} ({dishes.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(String(cat.id))}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                selectedCategory === String(cat.id)
                  ? 'bg-[#2A1B3D] text-white border-[#2A1B3D] shadow-xs'
                  : 'bg-[#F8F9FA] text-gray-700 border-gray-200 hover:bg-gray-100'
              }`}
            >
              {getLocalizedName(cat)} ({categoryCounts.get(cat.id) || 0})
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-56">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={dishSearch}
            onChange={(e) => setDishSearch(e.target.value)}
            placeholder={t('dish_name')}
            className="w-full pl-8 rtl:pl-3 rtl:pr-8 pr-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-semibold focus:outline-none focus:border-[#2A1B3D]"
          />
        </div>
      </div>

      {/* Mobile Dish Cards */}
      <div className="md:hidden space-y-2.5">
        {paginatedDishes.map((dish) => {
          const cat = categories.find((c) => c.id === dish.category_id);
          const catName = cat ? getLocalizedName(cat) : `${t('category')} #${dish.category_id}`;
          const dishName = getLocalizedName(dish);
          const effectiveStation = dish.station || cat?.station || 'kitchen';

          return (
            <div key={dish.id} className="p-3 rounded-2xl border border-gray-200 bg-[#F8F9FA] flex items-center gap-3">
              <img
                src={dish.image_url}
                alt={dishName}
                loading="lazy"
                className="w-14 h-14 rounded-xl object-cover bg-white border border-gray-200 flex-shrink-0"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = '/images/beef_steak.webp';
                }}
              />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-extrabold text-xs text-[#2A1B3D] leading-snug break-words">
                    {dishName}
                  </h4>
                  <span className="font-black text-xs text-[#2A1B3D] whitespace-nowrap flex-shrink-0">
                    {dish.price.toFixed(0)} {t('currency')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-semibold text-gray-500">{catName}</span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-black border ${
                      effectiveStation === 'bar'
                        ? 'bg-purple-50 text-purple-700 border-purple-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    {effectiveStation === 'bar' ? t('station_bar') : t('station_kitchen')}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleAvailability(dish)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                      dish.is_available ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {dish.is_available ? t('available') : t('unavailable')}
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-1.5 flex-shrink-0">
                <button
                  onClick={() => {
                    setEditingDish(dish);
                    setDishForm({
                      name_en: dish.name_en,
                      name_ar: dish.name_ar,
                      name_fr: dish.name_fr,
                      price: dish.price,
                      category_id: dish.category_id,
                      image_url: dish.image_url,
                      station: dish.station || '',
                      is_available: dish.is_available
                    });
                    setImagePreview(dish.image_url);
                    setDishModalOpen(true);
                  }}
                  className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-600 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleDeleteRequest(dish.id)}
                  className="p-1.5 rounded-lg bg-white border border-rose-200 text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-start text-xs">
          <thead className="bg-[#F8F9FA] text-gray-500 font-bold border-b">
            <tr>
              <th className="p-3 text-start">{t('dish_name')}</th>
              <th className="p-3 text-start">{t('category')}</th>
              <th className="p-3 text-start">{t('station')}</th>
              <th className="p-3 text-start">{t('price')}</th>
              <th className="p-3 text-start">{t('status')}</th>
              <th className="p-3 text-start">{t('actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {paginatedDishes.map((dish) => {
              const cat = categories.find((c) => c.id === dish.category_id);
              const catName = cat ? getLocalizedName(cat) : `${t('category')} #${dish.category_id}`;
              const dishName = getLocalizedName(dish);
              const effectiveStation = dish.station || cat?.station || 'kitchen';

              return (
                <tr key={dish.id} className="hover:bg-gray-50/50">
                  <td className="p-3 flex items-center gap-3 font-bold text-[#2A1B3D]">
                    <img
                      src={dish.image_url}
                      alt={dishName}
                      loading="lazy"
                      className="w-10 h-10 rounded-lg object-cover bg-gray-100 flex-shrink-0"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = '/images/beef_steak.webp';
                      }}
                    />
                    <span className="whitespace-nowrap">{dishName}</span>
                  </td>
                  <td className="p-3 font-semibold text-gray-600">{catName}</td>
                  <td className="p-3">
                    <span
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-black inline-flex items-center border ${
                        effectiveStation === 'bar'
                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {effectiveStation === 'bar' ? t('station_bar') : t('station_kitchen')}
                    </span>
                  </td>
                  <td className="p-3 font-extrabold text-[#2A1B3D]">
                    {dish.price.toFixed(0)} {t('currency')}
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={() => handleToggleAvailability(dish)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors cursor-pointer ${
                        dish.is_available
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                      }`}
                    >
                      {dish.is_available ? t('available') : t('unavailable')}
                    </button>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setEditingDish(dish);
                          setDishForm({
                            name_en: dish.name_en,
                            name_ar: dish.name_ar,
                            name_fr: dish.name_fr,
                            price: dish.price,
                            category_id: dish.category_id,
                            image_url: dish.image_url,
                            station: dish.station || '',
                            is_available: dish.is_available
                          });
                          setImagePreview(dish.image_url);
                          setDishModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg border text-gray-600 hover:bg-gray-100"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteRequest(dish.id)}
                        className="p-1.5 rounded-lg border text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <PaginationBar page={page} totalPages={totalPages} onPageChange={setPage} t={t} />

      {/* ADD CATEGORY MODAL */}
      {categoryModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-extrabold text-base text-[#2A1B3D]">{t('add_category')}</h3>
                <button
                  onClick={() => setCategoryModalOpen(false)}
                  className="p-1 rounded-full hover:bg-gray-100 text-gray-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCategorySave} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('category_name_ar')}</label>
                  <input
                    type="text"
                    required
                    value={categoryForm.name_ar}
                    onChange={(e) => setCategoryForm({ ...categoryForm, name_ar: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('category_name_en')}</label>
                  <input
                    type="text"
                    required
                    value={categoryForm.name_en}
                    onChange={(e) => setCategoryForm({ ...categoryForm, name_en: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('category_name_fr')}</label>
                  <input
                    type="text"
                    required
                    value={categoryForm.name_fr}
                    onChange={(e) => setCategoryForm({ ...categoryForm, name_fr: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('station')}</label>
                  <select
                    value={categoryForm.station}
                    onChange={(e) => setCategoryForm({ ...categoryForm, station: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50"
                  >
                    <option value="kitchen">{t('station_kitchen')}</option>
                    <option value="bar">{t('station_bar')}</option>
                  </select>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCategoryModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border text-xs font-bold text-gray-600"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-xl bg-[#2A1B3D] text-white text-xs font-extrabold shadow-md hover:bg-[#3D2957]"
                  >
                    {t('confirm')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      {/* ADD / EDIT DISH MODAL */}
      {dishModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-extrabold text-base text-[#2A1B3D]">
                  {editingDish ? t('edit_dish') : t('add_dish')}
                </h3>
                <button
                  onClick={() => setDishModalOpen(false)}
                  className="p-1 rounded-full hover:bg-gray-100 text-gray-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleDishSave} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('dish_name_ar')}</label>
                  <input
                    type="text"
                    required
                    value={dishForm.name_ar}
                    onChange={(e) => setDishForm({ ...dishForm, name_ar: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('dish_name_en')}</label>
                  <input
                    type="text"
                    required
                    value={dishForm.name_en}
                    onChange={(e) => setDishForm({ ...dishForm, name_en: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('dish_name_fr')}</label>
                  <input
                    type="text"
                    required
                    value={dishForm.name_fr}
                    onChange={(e) => setDishForm({ ...dishForm, name_fr: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-gray-600 mb-1">
                      {t('price')} ({t('currency')})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={dishForm.price}
                      onChange={(e) => setDishForm({ ...dishForm, price: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-600 mb-1">{t('category')}</label>
                    <select
                      value={dishForm.category_id}
                      onChange={(e) => setDishForm({ ...dishForm, category_id: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {getLocalizedName(c)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('station')}</label>
                  <select
                    value={dishForm.station || ''}
                    onChange={(e) => setDishForm({ ...dishForm, station: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50"
                  >
                    <option value="">{t('category')}</option>
                    <option value="kitchen">{t('station_kitchen')}</option>
                    <option value="bar">{t('station_bar')}</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(dishForm.is_available)}
                    onChange={(e) => setDishForm({ ...dishForm, is_available: e.target.checked })}
                    className="w-4 h-4 accent-[#2A1B3D] rounded"
                  />
                  <span className="font-bold text-gray-700">{t('available')}</span>
                </label>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('upload_image')}</label>
                  <div className="flex items-center gap-3">
                    <label className="flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-gray-300 bg-gray-50 hover:bg-gray-100 cursor-pointer transition-all">
                      <Upload className="w-4 h-4 text-[#2A1B3D]" />
                      <span className="font-extrabold text-xs text-[#2A1B3D]">
                        {uploadingImage ? t('uploading') : t('choose_file')}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingImage}
                        onChange={handleImageFileChange}
                        className="hidden"
                      />
                    </label>

                    {(imagePreview || dishForm.image_url) && (
                      <img
                        src={imagePreview || dishForm.image_url}
                        alt="Preview"
                        className="w-12 h-12 rounded-xl object-cover border"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = '/images/beef_steak.webp';
                        }}
                      />
                    )}
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDishModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border text-xs font-bold text-gray-600"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={uploadingImage}
                    className="flex-1 py-2.5 rounded-xl bg-[#2A1B3D] text-white text-xs font-extrabold shadow-md hover:bg-[#3D2957] disabled:opacity-50"
                  >
                    {t('confirm')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      {/* CONFIRM DELETE MODAL */}
      {deleteConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-base text-[#2A1B3D]">{t('confirm_delete_title')}</h3>
              </div>

              <p className="text-xs text-gray-600 font-medium leading-relaxed">
                {t('confirm_delete_msg')}
              </p>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => {
                    setDeleteConfirmOpen(false);
                    setDeletingDishId(null);
                  }}
                  className="flex-1 py-2.5 rounded-xl border text-xs font-bold text-gray-600 hover:bg-gray-50"
                >
                  {t('cancel')}
                </button>
                <button
                  onClick={handleDeleteConfirm}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold shadow-md hover:bg-rose-700 flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('delete')}</span>
                </button>
              </div>
            </div>
          </div>
        )}
    </div>
  );
};
