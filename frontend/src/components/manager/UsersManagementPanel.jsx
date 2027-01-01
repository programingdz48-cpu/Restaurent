import React, { useState } from 'react';
import { UserPlus, Edit3, Trash2, X, AlertTriangle, ShieldCheck } from 'lucide-react';

const ROLE_BADGE_MAP = {
  Manager: 'bg-purple-100 text-purple-800',
  Cashier: 'bg-blue-100 text-blue-800',
  Chef: 'bg-amber-100 text-amber-800'
};

export const UsersManagementPanel = ({
  t,
  users,
  currentUser,
  addOrUpdateUser,
  deleteUser
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [deleteId, setDeleteId] = useState(null);

  const [form, setForm] = useState({
    username: '',
    name: '',
    role: 'Cashier',
    password: ''
  });

  const openCreateModal = () => {
    setEditingUser(null);
    setForm({ username: '', name: '', role: 'Cashier', password: '' });
    setModalOpen(true);
  };

  const openEditModal = (user) => {
    setEditingUser(user);
    setForm({
      username: user.username,
      name: user.name,
      role: user.role,
      password: ''
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = editingUser
      ? {
          id: editingUser.id,
          name: form.name,
          role: form.role,
          ...(form.password ? { password: form.password } : {})
        }
      : form;

    const ok = await addOrUpdateUser(payload);
    if (ok) {
      setModalOpen(false);
      setEditingUser(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (deleteId) {
      await deleteUser(deleteId);
    }
    setDeleteId(null);
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#2A1B3D]" />
          <h3 className="font-extrabold text-lg text-[#2A1B3D]">
            {t('users')} ({users.length})
          </h3>
        </div>

        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2A1B3D] text-white font-extrabold text-xs shadow-md hover:bg-[#3D2957] transition-all cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>{t('add_user')}</span>
        </button>
      </div>

      {/* Mobile User Cards */}
      <div className="sm:hidden space-y-2.5">
        {users.map((u) => {
          const isSelf = currentUser?.id === u.id;
          return (
            <div key={u.id} className="p-3.5 rounded-2xl border border-gray-200 bg-[#F8F9FA] flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-extrabold text-xs text-[#2A1B3D] truncate">{u.name}</span>
                  {isSelf && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                      {t('you_label')}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-gray-500">
                  <span className="font-semibold">@{u.username}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      ROLE_BADGE_MAP[u.role] || 'bg-gray-100 text-gray-700'
                    }`}
                  >
                    {t(u.role.toLowerCase())}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  onClick={() => openEditModal(u)}
                  className="p-2 rounded-xl bg-white border border-gray-200 text-gray-600 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                {!isSelf && (
                  <button
                    onClick={() => setDeleteId(u.id)}
                    className="p-2 rounded-xl bg-white border border-rose-200 text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-start text-xs">
          <thead className="bg-[#F8F9FA] text-gray-500 font-bold border-b">
            <tr>
              <th className="p-3 text-start">{t('full_name')}</th>
              <th className="p-3 text-start">{t('username')}</th>
              <th className="p-3 text-start">{t('role')}</th>
              <th className="p-3 text-start">{t('actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {users.map((u) => {
              const isSelf = currentUser?.id === u.id;
              return (
                <tr key={u.id} className="hover:bg-gray-50/50">
                  <td className="p-3 font-bold text-[#2A1B3D]">
                    {u.name}
                    {isSelf && (
                      <span className="ms-2 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                        {t('you_label')}
                      </span>
                    )}
                  </td>
                  <td className="p-3 font-semibold text-gray-600">{u.username}</td>
                  <td className="p-3">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        ROLE_BADGE_MAP[u.role] || 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {t(u.role.toLowerCase())}
                    </span>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openEditModal(u)}
                        className="p-1.5 rounded-lg border text-gray-600 hover:bg-gray-100"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {!isSelf && (
                        <button
                          onClick={() => setDeleteId(u.id)}
                          className="p-1.5 rounded-lg border text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ADD / EDIT USER MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-extrabold text-base text-[#2A1B3D]">
                  {editingUser ? t('edit_user') : t('add_user')}
                </h3>
                <button
                  onClick={() => setModalOpen(false)}
                  className="p-1 rounded-full hover:bg-gray-100 text-gray-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSave} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('full_name')}</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>

                {!editingUser && (
                  <div>
                    <label className="block font-bold text-gray-600 mb-1">{t('username')}</label>
                    <input
                      type="text"
                      required
                      value={form.username}
                      onChange={(e) => setForm({ ...form, username: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-bold text-gray-600 mb-1">{t('role')}</label>
                  <select
                    value={form.role}
                    disabled={editingUser && currentUser?.id === editingUser.id}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 disabled:opacity-60"
                  >
                    <option value="Manager">{t('manager')}</option>
                    <option value="Cashier">{t('cashier')}</option>
                    <option value="Chef">{t('chef')}</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-gray-600 mb-1">
                    {editingUser ? t('new_password') : t('password')}
                  </label>
                  <input
                    type="password"
                    required={!editingUser}
                    minLength={3}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder={editingUser ? t('reset_password_hint') : '••••••••'}
                    className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-gray-50 focus:outline-none focus:border-[#2A1B3D]"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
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

      {/* CONFIRM DELETE MODAL */}
      {deleteId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-base text-[#2A1B3D]">{t('confirm_delete_title')}</h3>
              </div>

              <p className="text-xs text-gray-600 font-medium leading-relaxed">
                {t('confirm_delete_user_msg')}
              </p>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setDeleteId(null)}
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
