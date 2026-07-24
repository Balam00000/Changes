import React, { useState, useEffect, FormEvent } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users, Search, RefreshCw, Edit, Trash2, X,
  UserCheck, ShieldAlert, Building, User2, Lock
} from 'lucide-react';

export default function UserManagement() {
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'ADMIN';
  const [users, setUsers] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  // Edit Modal State
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [editForm, setEditForm] = useState<any>({
    fullName: '',
    email: '',
    role: '',
    status: '',
    corporateClientId: ''
  });

  const fetchUsersAndClients = async () => {
    try {
      setLoading(true);
      const userRes = await api.get('/users');
      setUsers(userRes.data.data || []);

      const clientRes = await api.get('/corporates/clients');
      setClients(clientRes.data.data || []);
    } catch (err: any) {
      console.error('Error fetching users and clients', err);
      toast.error(err.response?.data?.message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) fetchUsersAndClients();
    else setLoading(false);
  }, [isAdmin]);

  const handleQuickStatus = async (user: any, newStatus: string) => {
    try {
      await api.put(`/users/${user.id}`, {
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: newStatus,
        corporateClientId: user.corporateClient?.id || null
      });
      toast.success(`${user.username} set to ${newStatus}.`);
      fetchUsersAndClients();
    } catch (err: any) {
      console.error('Error updating status', err);
      toast.error(err.response?.data?.message || 'Failed to update status.');
    }
  };

  const handleDelete = async (user: any) => {
    if (!window.confirm(`Are you sure you want to permanently delete user "${user.username}"? This action cannot be undone.`)) return;
    try {
      await api.delete(`/users/${user.id}`);
      toast.success(`User ${user.username} deleted.`);
      fetchUsersAndClients();
    } catch (err: any) {
      console.error('Error deleting user', err);
      toast.error(err.response?.data?.message || 'Failed to delete user.');
    }
  };

  const handleEditOpen = (user: any) => {
    setEditingUser(user);
    setEditForm({
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
      corporateClientId: user.corporateClient?.id || ''
    });
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.put(`/users/${editingUser.id}`, {
        fullName: editForm.fullName,
        email: editForm.email,
        role: editForm.role,
        status: editForm.status,
        corporateClientId: editForm.role === 'CLIENT' && editForm.corporateClientId
          ? parseInt(editForm.corporateClientId)
          : null
      });
      toast.success('User authority updated.');
      setEditingUser(null);
      fetchUsersAndClients();
    } catch (err: any) {
      console.error('Error updating user details', err);
      toast.error(err.response?.data?.message || 'Failed to update user details.');
    }
  };

  const filteredUsers = users.filter(u => {
    const matchesSearch = (u.username || '').toLowerCase().includes(search.toLowerCase()) ||
      (u.fullName || '').toLowerCase().includes(search.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter ? u.status === statusFilter : true;
    const matchesRole = roleFilter ? u.role === roleFilter : true;
    return matchesSearch && matchesStatus && matchesRole;
  });

  const getStatusBadge = (status: string) => {
    const badges: Record<string, string> = {
      ACTIVE: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
      PENDING: 'bg-amber-500/10 text-amber-550 border border-amber-500/20 animate-pulse',
      SUSPENDED: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
      LOCKED: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
      INACTIVE: 'bg-slate-500/10 text-slate-400 border border-slate-500/20'
    };
    return badges[status] || 'bg-slate-500/10 text-slate-500';
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center space-y-3">
        <div className="h-14 w-14 rounded-2xl bg-rose-500/10 flex items-center justify-center border border-rose-500/20">
          <Lock className="h-7 w-7 text-rose-500" />
        </div>
        <p className="font-bold text-slate-600 dark:text-slate-300">Access Restricted</p>
        <p className="text-xs text-slate-400 max-w-xs">Identity &amp; Access Governance is available to administrators only.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b dark:border-slate-900 pb-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-2">
            <Users className="h-6 w-6 text-brand-500" /> Identity &amp; Access Governance
          </h1>
          <p className="text-xs text-slate-400 mt-1">Authorise pending client registrations, suspend sessions, and manage role parameters</p>
        </div>
        <button onClick={fetchUsersAndClients} className="p-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white hover:bg-slate-100 transition-colors">
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="relative md:col-span-2">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by username, email, full name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-xs focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="PENDING">PENDING</option>
          <option value="SUSPENDED">SUSPENDED</option>
          <option value="LOCKED">LOCKED</option>
          <option value="INACTIVE">INACTIVE</option>
        </select>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-xs focus:outline-none"
        >
          <option value="">All Roles</option>
          <option value="CLIENT">CLIENT</option>
          <option value="OPERATIONS">OPERATIONS</option>
          <option value="RELATIONSHIP_MANAGER">RELATIONSHIP_MANAGER</option>
          <option value="TREASURY">TREASURY</option>
          <option value="COMPLIANCE">COMPLIANCE</option>
          <option value="ADMIN">ADMIN</option>
        </select>
      </div>

      {/* Users List */}
      <div className="glass-card rounded-3xl p-6 overflow-hidden space-y-4">
        <h3 className="font-bold text-base flex items-center gap-1.5">User Accounts Ledger</h3>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs border-collapse">
            <thead>
              <tr className="text-slate-600 dark:text-slate-400 font-extrabold uppercase text-[10px] tracking-wider border-b dark:border-slate-800 border-slate-200">
                <th className="py-3 px-4 whitespace-nowrap">Username</th>
                <th className="py-3 px-4 whitespace-nowrap">Full Name &amp; Email</th>
                <th className="py-3 px-4 whitespace-nowrap">System Role</th>
                <th className="py-3 px-4 whitespace-nowrap">Corporate Tenant</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Status</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y dark:divide-slate-800/60 divide-slate-100">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-slate-400 font-semibold">No registered users found matching the filter credentials.</td>
                </tr>
              ) : (
                filteredUsers.map(u => (
                  <tr key={u.id} className="hover:bg-slate-500/5 transition-colors">
                    <td className="py-3.5 px-4 font-bold tracking-tight text-brand-500 dark:text-brand-400 whitespace-nowrap flex items-center gap-2">
                      <User2 className="h-4 w-4 flex-shrink-0" /> {u.username}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      <div>{u.fullName}</div>
                      <div className="text-[10px] text-slate-400 font-normal mt-0.5">{u.email}</div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[11px] uppercase tracking-wider whitespace-nowrap">{u.role.replace('_', ' ')}</td>
                    <td className="py-3.5 px-4 text-slate-400 font-medium whitespace-nowrap">
                      {u.corporateClient ? (
                        <span className="flex items-center gap-1">
                          <Building className="h-3.5 w-3.5 text-brand-500 flex-shrink-0" /> {u.corporateClient.companyName}
                        </span>
                      ) : (
                        <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Internal Bank Employee</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold whitespace-nowrap ${getStatusBadge(u.status)}`}>
                        {u.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap space-x-1">
                      {u.status === 'PENDING' && (
                        <button
                          onClick={() => handleQuickStatus(u, 'ACTIVE')}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-505 hover:bg-emerald-600 text-white text-[10px] font-bold transition-all inline-flex items-center gap-1"
                        >
                          <UserCheck className="h-3.5 w-3.5" /> Admit
                        </button>
                      )}
                      {u.status === 'ACTIVE' && (
                        <button
                          onClick={() => handleQuickStatus(u, 'SUSPENDED')}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white border border-rose-500/20 text-[10px] font-bold transition-all inline-flex items-center gap-1"
                        >
                          <ShieldAlert className="h-3.5 w-3.5" /> Suspend
                        </button>
                      )}
                      {u.status === 'SUSPENDED' && (
                        <button
                          onClick={() => handleQuickStatus(u, 'ACTIVE')}
                          className="px-2.5 py-1.5 rounded-lg bg-brand-500/10 hover:bg-brand-505 text-brand-500 hover:text-white border border-brand-500/20 text-[10px] font-bold transition-all inline-flex items-center gap-1"
                        >
                          Reactivate
                        </button>
                      )}

                      <button
                        onClick={() => handleEditOpen(u)}
                        className="p-1.5 rounded-lg border dark:border-slate-800 border-slate-200 dark:hover:bg-slate-800 hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors inline-flex items-center"
                      >
                        <Edit className="h-4 w-4" />
                      </button>

                      {u.username !== 'admin' && (
                        <button
                          onClick={() => handleDelete(u)}
                          className="p-1.5 rounded-lg border border-rose-500/10 hover:bg-rose-500/5 text-rose-500 transition-colors inline-flex items-center"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Modal */}
      <AnimatePresence>
        {editingUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingUser(null)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            ></motion.div>

            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="w-full max-w-md rounded-3xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white shadow-2xl p-6 space-y-4 relative z-10 text-xs"
            >
              <div className="flex justify-between items-center border-b dark:border-slate-800 pb-3">
                <h4 className="font-extrabold text-sm flex items-center gap-2">
                  <Edit className="h-4.5 w-4.5 text-brand-500" /> Edit User Authority: {editingUser.username}
                </h4>
                <button onClick={() => setEditingUser(null)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              <form onSubmit={handleEditSubmit} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="font-bold text-slate-400">Full Name</label>
                  <input
                    type="text"
                    value={editForm.fullName}
                    onChange={(e) => setEditForm((prev: any) => ({ ...prev, fullName: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-400">Email Address</label>
                  <input
                    type="email"
                    value={editForm.email}
                    onChange={(e) => setEditForm((prev: any) => ({ ...prev, email: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">System Role</label>
                    <select
                      value={editForm.role}
                      onChange={(e) => setEditForm((prev: any) => ({ ...prev, role: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    >
                      <option value="CLIENT">CLIENT</option>
                      <option value="OPERATIONS">OPERATIONS</option>
                      <option value="RELATIONSHIP_MANAGER">RELATIONSHIP_MANAGER</option>
                      <option value="TREASURY">TREASURY</option>
                      <option value="COMPLIANCE">COMPLIANCE</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">Account Status</label>
                    <select
                      value={editForm.status}
                      onChange={(e) => setEditForm((prev: any) => ({ ...prev, status: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="PENDING">PENDING</option>
                      <option value="SUSPENDED">SUSPENDED</option>
                      <option value="LOCKED">LOCKED</option>
                      <option value="INACTIVE">INACTIVE</option>
                    </select>
                  </div>
                </div>

                {editForm.role === 'CLIENT' && (
                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">Corporate Client Mapping</label>
                    <select
                      value={editForm.corporateClientId}
                      onChange={(e) => setEditForm((prev: any) => ({ ...prev, corporateClientId: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    >
                      <option value="">-- Unassigned --</option>
                      {clients.map(c => (
                        <option key={c.id} value={c.id}>{c.companyName} ({c.taxId})</option>
                      ))}
                    </select>
                  </div>
                )}

                <button type="submit" className="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold transition-all">
                  Commit Authority Changes
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
