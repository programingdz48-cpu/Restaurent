import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { 
  Plus, 
  Edit3, 
  Trash2, 
  X,
  Flame,
  Upload,
  FolderPlus,
  AlertTriangle
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const ManagerDashboard = ({ defaultTab = 'overview' }) => {
  const { 
    t, 
    language,
    reports, 
    dishes, 
    categories, 
    addCategory,
    addOrUpdateDish, 
    deleteDish 
  } = useApp();

  const [activeTab, setActiveTab] = useState(defaultTab);
  
  // Sync internal tab when sidebar selection changes
  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  // Modals state
  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingDishId, setDeletingDishId] = useState(null);

  const [editingDish, setEditingDish] = useState(null);
  const [dishForm, setDishForm] = useState({
    name_en: '', name_ar: '', name_fr: '', price: '', category_id: 1, image_url: ''
  });

  const [categoryForm, setCategoryForm] = useState({
    name_en: '', name_ar: '', name_fr: ''
  });

  const [imagePreview, setImagePreview] = useState(null);

  // File Upload Reader Handler
  const handleImageFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
        setDishForm(prev => ({ ...prev, image_url: reader.result }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCategorySave = (e) => {
    e.preventDefault();
    addCategory({
      name_en: categoryForm.name_en || categoryForm.name_ar || 'New Category',
      name_ar: categoryForm.name_ar || categoryForm.name_en || 'قائمة جديدة',
      name_fr: categoryForm.name_fr || categoryForm.name_en || 'Nouvelle Catégorie'
    });
    setCategoryModalOpen(false);
    setCategoryForm({ name_en: '', name_ar: '', name_fr: '' });
  };

  const handleDishSave = (e) => {
    e.preventDefault();
    addOrUpdateDish({
      ...dishForm,
      id: editingDish?.id,
      name_en: dishForm.name_en || dishForm.name_ar || 'New Dish',
      name_ar: dishForm.name_ar || dishForm.name_en || 'طبق جديد',
      name_fr: dishForm.name_fr || dishForm.name_en || 'Nouveau Plat',
      price: Number(dishForm.price || 0),
      category_id: Number(dishForm.category_id || categories[0]?.id || 1),
      image_url: dishForm.image_url || '/images/beef_steak.png',
      is_available: true
    });
    setDishModalOpen(false);
    setEditingDish(null);
    setImagePreview(null);
  };

  const handleDeleteRequest = (dishId) => {
    setDeletingDishId(dishId);
    setDeleteConfirmOpen(true);
  };

  const handleDeleteConfirm = () => {
    if (deletingDishId) {
      deleteDish(deletingDishId);
    }
    setDeleteConfirmOpen(false);
    setDeletingDishId(null);
  };

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
      
      {/* Top Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border-2 border-slate-200 shadow-sm">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-[#2A1B3D] tracking-tight">{t('menu')} & {t('analytics')}</h2>
          <p className="text-xs text-gray-500 font-medium">Manage restaurant dishes and best-selling dish reports</p>
        </div>

        {/* Tab Navigation Buttons */}
        <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-2xl border border-slate-200">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
              activeTab === 'overview' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {t('analytics')}
          </button>
          <button
            onClick={() => setActiveTab('menu')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
              activeTab === 'menu' ? 'bg-[#2A1B3D] text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {t('menu')}
          </button>
        </div>
      </div>

      {/* FINANCIAL REPORTS TAB - BEST SELLING DISHES ONLY */}
      {activeTab === 'overview' && (
        <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-2 border-slate-200 shadow-sm space-y-6">
          <div className="flex items-center gap-3 border-b-2 border-slate-100 pb-4">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-base sm:text-lg text-[#2A1B3D]">{t('best_sellers')}</h3>
              <p className="text-xs text-gray-500 font-medium">Most ordered dishes in the restaurant</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {reports?.best_sellers?.map((dish, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border-2 border-slate-200 shadow-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[#2A1B3D] text-white font-black text-sm flex items-center justify-center shadow-xs">
                    #{idx + 1}
                  </span>
                  <div>
                    <h4 className="font-black text-sm text-[#2A1B3D]">
                      {language === 'ar' ? dish.name_ar : dish.name_en}
                    </h4>
                    <span className="text-[11px] text-gray-500 font-bold">Rank #{idx + 1} Best Seller</span>
                  </div>
                </div>
                <span className="text-xs font-black text-emerald-800 bg-emerald-100 border border-emerald-300 px-3 py-1 rounded-xl">
                  {dish.quantity} Sold
                </span>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* MENU CRUD TAB */}
      {activeTab === 'menu' && (
        <div className="bg-white rounded-2xl sm:rounded-3xl border-2 border-slate-200 p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b">
            <h3 className="font-extrabold text-lg text-[#2A1B3D]">{t('menu')}</h3>
            
            {/* Action Buttons for Adding Categories & Dishes */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setCategoryForm({ name_en: '', name_ar: '', name_fr: '' });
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
                  setDishForm({ name_en: '', name_ar: '', name_fr: '', price: '', category_id: categories[0]?.id || 1, image_url: '' });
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

          <div className="overflow-x-auto">
            <table className="w-full text-left rtl:text-right text-xs">
              <thead className="bg-[#F8F9FA] text-gray-500 font-bold border-b">
                <tr>
                  <th className="p-3">{t('dish_name')}</th>
                  <th className="p-3">{t('category')}</th>
                  <th className="p-3">{t('price')}</th>
                  <th className="p-3">{t('status')}</th>
                  <th className="p-3">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {dishes.map((dish) => {
                  const cat = categories.find(c => c.id === dish.category_id);
                  const catName = cat ? (language === 'ar' ? cat.name_ar : language === 'fr' ? cat.name_fr : cat.name_en) : `Category #${dish.category_id}`;
                  const dishName = language === 'ar' ? dish.name_ar : language === 'fr' ? dish.name_fr : dish.name_en;

                  return (
                    <tr key={dish.id} className="hover:bg-gray-50/50">
                      <td className="p-3 flex items-center gap-3 font-bold text-[#2A1B3D]">
                        <img
                          src={dish.image_url}
                          alt=""
                          className="w-10 h-10 rounded-lg object-cover bg-gray-100"
                          onError={(e) => { e.target.onerror = null; e.target.src = '/images/beef_steak.png'; }}
                        />
                        <span>{dishName}</span>
                      </td>
                      <td className="p-3 font-semibold text-gray-600">{catName}</td>
                      <td className="p-3 font-extrabold text-[#2A1B3D]">{dish.price.toFixed(2)} {t('currency')}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          dish.is_available ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {dish.is_available ? t('available') : t('unavailable')}
                        </span>
                      </td>
                      <td className="p-3 flex items-center gap-2">
                        <button
                          onClick={() => {
                            setEditingDish(dish);
                            setDishForm(dish);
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
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ADD NEW CATEGORY MODAL (3 Languages) */}
      <AnimatePresence>
        {categoryModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-extrabold text-base text-[#2A1B3D]">
                  {t('add_category')}
                </h3>
                <button onClick={() => setCategoryModalOpen(false)} className="p-1 rounded-full hover:bg-gray-100 text-gray-400">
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
                    placeholder="مثال: مشروبات"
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
                    placeholder="e.g. Drinks"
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
                    placeholder="e.g. Boissons"
                  />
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
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ADD / EDIT DISH MODAL (With French Name + File Upload + No Cost) */}
      <AnimatePresence>
        {dishModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-extrabold text-base text-[#2A1B3D]">
                  {editingDish ? t('edit_dish') : t('add_dish')}
                </h3>
                <button onClick={() => setDishModalOpen(false)} className="p-1 rounded-full hover:bg-gray-100 text-gray-400">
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
                    placeholder="مثال: عصير برتقال طازج"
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
                    placeholder="e.g. Fresh Orange Juice"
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
                    placeholder="ex. Jus d'Orange Frais"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-gray-600 mb-1">{t('price')} ({t('currency')})</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={dishForm.price}
                      onChange={(e) => setDishForm({ ...dishForm, price: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50"
                      placeholder="12.00"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-600 mb-1">{t('category')}</label>
                    <select
                      value={dishForm.category_id}
                      onChange={(e) => setDishForm({ ...dishForm, category_id: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50"
                    >
                      {categories.map(c => (
                        <option key={c.id} value={c.id}>{language === 'ar' ? c.name_ar : c.name_en}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Dish Image File Upload Button */}
                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('upload_image')}</label>
                  <div className="flex items-center gap-3">
                    <label className="flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-gray-300 bg-gray-50 hover:bg-gray-100 cursor-pointer transition-all">
                      <Upload className="w-4 h-4 text-[#2A1B3D]" />
                      <span className="font-extrabold text-xs text-[#2A1B3D]">{t('choose_file')}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageFileChange}
                        className="hidden"
                      />
                    </label>

                    {(imagePreview || dishForm.image_url) && (
                      <img
                        src={imagePreview || dishForm.image_url}
                        alt="Preview"
                        className="w-12 h-12 rounded-xl object-cover border"
                        onError={(e) => { e.target.onerror = null; e.target.src = '/images/beef_steak.png'; }}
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
                    className="flex-1 py-2.5 rounded-xl bg-[#2A1B3D] text-white text-xs font-extrabold shadow-md hover:bg-[#3D2957]"
                  >
                    {t('confirm')}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CONFIRM DELETE MODAL */}
      <AnimatePresence>
        {deleteConfirmOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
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
                  onClick={() => { setDeleteConfirmOpen(false); setDeletingDishId(null); }}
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
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
