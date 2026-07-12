import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import {
  Users, UserCheck, UserX, Clock, Search, Trash2, Edit3, CheckCircle, XCircle,
  AlertTriangle, RefreshCw, Shield, Building2, Hash
} from 'lucide-react';
import { usersApi, corporateApi } from '../../api/index';
import { StatusBadge, RoleBadge } from '../../components/ui/StatusBadge';
import Modal from '../../components/ui/Modal';
import { User, Role, CorporateClient } from '../../types';

const ROLES: Role[] = ['ADMIN','CLIENT','OPERATIONS','RELATIONSHIP_MANAGER','TREASURY','COMPLIANCE'];
const STATUSES = ['ACTIVE','PENDING','INACTIVE','SUSPENDED','LOCKED'];
const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Admin',
  CLIENT: 'Client',
  OPERATIONS: 'Operations',
  RELATIONSHIP_MANAGER: 'Rel. Manager',
  TREASURY: 'Treasury',
  COMPLIANCE: 'Compliance'
};

export default function UsersPage() {
  const [users, setUsers]         = useState<User[]>([]);
  const [loading, setLoading]     = useState(true);
  const [search, setSearch]       = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterRole, setFilterRole]     = useState('');
  const [activeTab, setActiveTab] = useState<'pending' | 'all'>('pending');
  const [editUser, setEditUser]   = useState<User | null>(null);
  const [editOpen, setEditOpen]   = useState(false);
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const [clients, setClients]     = useState<CorporateClient[]>([]);

  const { register, handleSubmit, reset, formState: { errors } } = useForm<any>();

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await usersApi.getAll();
      setUsers(res.data?.data || []);
    } catch {
      toast.error('Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  useEffect(() => {
    corporateApi.getAll()
      .then(res => setClients(res.data?.data || []))
      .catch(() => {});
  }, []);

  // Derived lists
  const pendingUsers = users.filter(u => u.status === 'PENDING');
  const filteredUsers = users.filter(u => {
    const q = search.toLowerCase();
    const matchSearch = !q || u.username?.toLowerCase().includes(q) || u.fullName?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q);
    const matchStatus = !filterStatus || u.status === filterStatus;
    const matchRole   = !filterRole   || u.role   === filterRole;
    return matchSearch && matchStatus && matchRole;
  });

  // Approve user
  const handleApprove = async (u: User) => {
    setActionLoading(p => ({ ...p, [`approve_${u.id}`]: true }));
    try {
      await usersApi.update(u.id, { fullName: u.fullName, email: u.email, role: u.role, status: 'ACTIVE', corporateClientId: u.corporateClient?.id || null });
      toast.success(`✓ ${u.fullName || u.username} approved & activated`);
      fetchUsers();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Approval failed');
    } finally {
      setActionLoading(p => ({ ...p, [`approve_${u.id}`]: false }));
    }
  };

  // Reject / suspend user
  const handleReject = async (u: User) => {
    setActionLoading(p => ({ ...p, [`reject_${u.id}`]: true }));
    try {
      await usersApi.update(u.id, { fullName: u.fullName, email: u.email, role: u.role, status: 'SUSPENDED', corporateClientId: u.corporateClient?.id || null });
      toast.success(`${u.fullName || u.username}'s registration rejected`);
      fetchUsers();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Rejection failed');
    } finally {
      setActionLoading(p => ({ ...p, [`reject_${u.id}`]: false }));
    }
  };

  // Delete user
  const handleDelete = async (u: User) => {
    if (!confirm(`Delete user "${u.username}"? This cannot be undone.`)) return;
    try {
      await usersApi.delete(u.id);
      toast.success('User deleted');
      fetchUsers();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Delete failed');
    }
  };

  // Open edit modal
  const openEdit = (u: User) => {
    setEditUser(u);
    reset({ fullName: u.fullName, email: u.email, role: u.role, status: u.status, corporateClientId: u.corporateClient?.id || '' });
    setEditOpen(true);
  };

  // Submit edit
  const onEdit = async (data: any) => {
    if (!editUser) return;
    try {
      await usersApi.update(editUser.id, {
        fullName: data.fullName,
        email: data.email,
        role: data.role,
        status: data.status,
        corporateClientId: data.corporateClientId ? Number(data.corporateClientId) : null,
      });
      toast.success('User updated successfully');
      setEditOpen(false);
      fetchUsers();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Update failed');
    }
  };

  // Metrics
  const metrics = [
    { label: 'Total Users',  value: users.length,                             icon: Users,     color: 'text-brand-400',   bg: 'bg-brand-500/15' },
    { label: 'Pending',      value: pendingUsers.length,                      icon: Clock,     color: 'text-amber-400',   bg: 'bg-amber-500/15' },
    { label: 'Active',       value: users.filter(u=>u.status==='ACTIVE').length, icon: UserCheck, color: 'text-emerald-400', bg: 'bg-emerald-500/15' },
    { label: 'Suspended',    value: users.filter(u=>u.status==='SUSPENDED').length, icon: UserX, color: 'text-rose-400',   bg: 'bg-rose-500/15' },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Shield size={22} className="text-brand-400" /> User Management
          </h1>
          <p className="text-slate-500 text-sm mt-1">Manage user accounts, roles, and approve new registrations</p>
        </div>
        <button onClick={fetchUsers} className="btn-secondary flex items-center gap-2">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}
            className="stat-card glass-card-hover">
            <div className={`stat-icon ${m.bg}`}>
              <m.icon size={20} className={m.color} />
            </div>
            <div>
              <p className="text-2xl font-black text-white count-up">{m.value}</p>
              <p className="text-xs text-slate-500 mt-0.5">{m.label}</p>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Pending Approval Banner */}
      <AnimatePresence>
        {pendingUsers.length > 0 && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            className="flex items-center gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/25">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center flex-shrink-0">
              <AlertTriangle size={16} className="text-amber-400" />
            </div>
            <p className="text-sm text-amber-300 flex-1">
              <strong>{pendingUsers.length} user{pendingUsers.length > 1 ? 's' : ''}</strong> awaiting your approval. Review the Pending Approvals tab.
            </p>
            <button onClick={() => setActiveTab('pending')} className="text-xs text-amber-400 font-semibold hover:underline">
              Review now →
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tabs */}
      <div className="glass-card overflow-hidden">
        {/* Tab header */}
        <div className="flex items-center gap-1 p-2 border-b border-white/8 bg-slate-900/40">
          <button onClick={() => setActiveTab('pending')}
            className={`${activeTab === 'pending' ? 'tab-btn-active' : 'tab-btn'} flex items-center gap-2`}>
            <Clock size={14} />
            Pending Approvals
            {pendingUsers.length > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-amber-500 text-[10px] font-bold text-white flex items-center justify-center">
                {pendingUsers.length}
              </span>
            )}
          </button>
          <button onClick={() => setActiveTab('all')}
            className={`${activeTab === 'all' ? 'tab-btn-active' : 'tab-btn'} flex items-center gap-2`}>
            <Users size={14} />
            All Users
            <span className="text-slate-600 text-xs">({users.length})</span>
          </button>
        </div>

        {/* PENDING TAB */}
        {activeTab === 'pending' && (
          <div className="p-4">
            {loading ? (
              <div className="space-y-3">
                {[1,2,3].map(i => <div key={i} className="skeleton h-20 rounded-xl" />)}
              </div>
            ) : pendingUsers.length === 0 ? (
              <div className="py-16 text-center">
                <CheckCircle size={40} className="text-emerald-500/40 mx-auto mb-3" />
                <p className="text-slate-400 font-semibold">All caught up!</p>
                <p className="text-slate-600 text-sm mt-1">No pending registrations to review</p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingUsers.map((u, i) => (
                  <motion.div key={u.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                    className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl bg-amber-500/5 border border-amber-500/15 hover:border-amber-500/25 transition-all">

                    {/* Avatar + info */}
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="avatar w-10 h-10 text-sm flex-shrink-0">
                        {(u.fullName || u.username || 'U')[0].toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-white font-semibold truncate">{u.fullName || u.username}</p>
                        <p className="text-slate-500 text-xs truncate">@{u.username} · {u.email}</p>
                        <div className="flex items-center gap-2 mt-1.5">
                          <RoleBadge role={u.role} />
                          <StatusBadge status={u.status} />
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        onClick={() => handleApprove(u)}
                        disabled={actionLoading[`approve_${u.id}`]}
                        className="btn-success flex items-center gap-1.5 py-2 px-4 text-xs"
                      >
                        {actionLoading[`approve_${u.id}`] ? (
                          <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : <CheckCircle size={13} />}
                        Approve
                      </button>
                      <button
                        onClick={() => handleReject(u)}
                        disabled={actionLoading[`reject_${u.id}`]}
                        className="btn-danger flex items-center gap-1.5 py-2 px-4 text-xs"
                      >
                        {actionLoading[`reject_${u.id}`] ? (
                          <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : <XCircle size={13} />}
                        Reject
                      </button>
                      <button onClick={() => openEdit(u)} className="btn-secondary p-2">
                        <Edit3 size={13} />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ALL USERS TAB */}
        {activeTab === 'all' && (
          <div>
            {/* Filters bar */}
            <div className="flex flex-wrap items-center gap-3 p-4 border-b border-white/8 bg-slate-900/20">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="Search users…" className="tv-input pl-9 py-2 text-xs" />
              </div>
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                className="tv-input py-2 text-xs w-36 appearance-none cursor-pointer">
                <option value="">All Statuses</option>
                {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={filterRole} onChange={e => setFilterRole(e.target.value)}
                className="tv-input py-2 text-xs w-40 appearance-none cursor-pointer">
                <option value="">All Roles</option>
                {ROLES.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>

            {/* Table */}
            <div className="tv-table-wrapper">
              <table className="tv-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Email</th>
                    <th>Client</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i}><td colSpan={6}><div className="skeleton h-5 my-2 rounded" /></td></tr>
                    ))
                  ) : filteredUsers.length === 0 ? (
                    <tr><td colSpan={6} className="text-center py-12 text-slate-500">No users found</td></tr>
                  ) : filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <div className="avatar w-8 h-8 text-xs flex-shrink-0">
                            {(u.fullName || u.username || 'U')[0].toUpperCase()}
                          </div>
                          <div>
                            <p className="text-white font-semibold text-sm">{u.fullName || u.username}</p>
                            <p className="text-slate-500 text-xs">@{u.username}</p>
                          </div>
                        </div>
                      </td>
                      <td><RoleBadge role={u.role} /></td>
                      <td><StatusBadge status={u.status} /></td>
                      <td className="text-slate-400 text-xs">{u.email}</td>
                      <td className="text-slate-500 text-xs">{u.corporateClient?.companyName || '—'}</td>
                      <td>
                        <div className="flex items-center justify-end gap-2">
                          {u.status === 'PENDING' && (
                            <button onClick={() => handleApprove(u)} disabled={actionLoading[`approve_${u.id}`]}
                              className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 transition-colors" title="Approve">
                              <CheckCircle size={14} />
                            </button>
                          )}
                          <button onClick={() => openEdit(u)} className="p-1.5 rounded-lg bg-white/8 text-slate-400 hover:text-white hover:bg-white/15 transition-colors" title="Edit">
                            <Edit3 size={14} />
                          </button>
                          <button onClick={() => handleDelete(u)} className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition-colors" title="Delete">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-white/8 text-xs text-slate-600">
              Showing {filteredUsers.length} of {users.length} users
            </div>
          </div>
        )}
      </div>

      {/* Edit User Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={`Edit User – ${editUser?.username}`} size="md"
        footer={<>
          <button onClick={() => setEditOpen(false)} className="btn-secondary">Cancel</button>
          <button form="edit-user-form" type="submit" className="btn-primary">Save Changes</button>
        </>}
      >
        {editUser && (
          <form id="edit-user-form" onSubmit={handleSubmit(onEdit)} className="space-y-4">
            {/* User info summary */}
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/8 mb-2">
              <div className="avatar w-10 h-10 text-sm">{(editUser.fullName || editUser.username || 'U')[0].toUpperCase()}</div>
              <div>
                <p className="text-white font-semibold">{editUser.fullName}</p>
                <p className="text-slate-500 text-xs">{editUser.email}</p>
              </div>
            </div>

            <div>
              <label className="tv-label">Full Name</label>
              <input {...register('fullName', { required: true })} className="tv-input" />
            </div>
            <div>
              <label className="tv-label">Email</label>
              <input {...register('email', { required: true })} type="email" className="tv-input" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="tv-label">Role</label>
                <select {...register('role', { required: true })} className="tv-input appearance-none">
                  {ROLES.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
              </div>
              <div>
                <label className="tv-label">Status</label>
                <select {...register('status', { required: true })} className="tv-input appearance-none">
                  {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="tv-label">Corporate Client (optional)</label>
              <select {...register('corporateClientId')} className="tv-input appearance-none">
                <option value="">None / Unlinked</option>
                {clients.map(c => (
                  <option key={c.id} value={c.id}>{c.companyName}</option>
                ))}
              </select>
            </div>

            {/* Quick action buttons */}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => { reset({ ...editUser, status: 'ACTIVE', corporateClientId: editUser.corporateClient?.id || '' }); }}
                className="text-xs text-emerald-400 hover:underline flex items-center gap-1">
                <CheckCircle size={12} /> Set Active
              </button>
              <button type="button" onClick={() => { reset({ ...editUser, status: 'SUSPENDED', corporateClientId: editUser.corporateClient?.id || '' }); }}
                className="text-xs text-rose-400 hover:underline flex items-center gap-1 ml-3">
                <XCircle size={12} /> Set Suspended
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
