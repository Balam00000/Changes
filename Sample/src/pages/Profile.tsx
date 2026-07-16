import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User, Mail, Lock, ShieldCheck, KeyRound, Loader2, Save,
  Eye, EyeOff, Pencil, BadgeInfo, Hash, Building2, UserCheck, AtSign, Info
} from 'lucide-react';

/** Friendly display label for the raw backend role string. */
const roleLabel = (role?: string) => {
  switch (role) {
    case 'ADMIN': return 'Administrator';
    case 'COMPLIANCE': return 'Compliance Officer';
    case 'OPERATIONS': return 'Trade Operations';
    case 'RELATIONSHIP_MANAGER': return 'Relationship Manager';
    case 'TREASURY': return 'Treasury';
    case 'CLIENT': return 'Corporate Client';
    default: return role || '—';
  }
};

const roleBadge = (role?: string) => {
  switch (role) {
    case 'ADMIN': return 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/30';
    case 'COMPLIANCE': return 'bg-amber-500/10 text-amber-500 border border-amber-500/30';
    case 'TREASURY': return 'bg-indigo-500/10 text-indigo-500 border border-indigo-500/30';
    case 'OPERATIONS': return 'bg-sky-500/10 text-sky-500 border border-sky-500/30';
    case 'RELATIONSHIP_MANAGER': return 'bg-purple-500/10 text-purple-500 border border-purple-500/30';
    default: return 'bg-brand-500/10 text-brand-500 border border-brand-500/30';
  }
};

const initials = (name?: string, username?: string) => {
  const base = (name || username || '?').trim();
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return base.slice(0, 2).toUpperCase();
};

type Tab = 'details' | 'security' | 'account';

export default function Profile() {
  const { user, updateUser } = useAuth();
  const [tab, setTab] = useState<Tab>('details');

  // Profile Details form
  const [newUsername, setNewUsername] = useState(user?.username || '');
  const [newEmail, setNewEmail] = useState(user?.email || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Security form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // The logged-in user payload only carries a clientId, so fetch the corporate client's
  // company name for the "Linked Client" field when the account is linked to one.
  const linkedClientId = user?.corporateClient?.id ?? user?.clientId ?? null;
  const [clientName, setClientName] = useState<string | null>(user?.corporateClient?.companyName ?? null);

  useEffect(() => {
    if (!linkedClientId) {
      setClientName(null);
      return;
    }
    if (user?.corporateClient?.companyName) {
      setClientName(user.corporateClient.companyName);
      return;
    }
    let active = true;
    api.get(`/corporates/${linkedClientId}`)
      .then(res => { if (active) setClientName(res.data.data?.companyName ?? null); })
      .catch(() => { /* leave null; falls back to N/A */ });
    return () => { active = false; };
  }, [linkedClientId, user?.corporateClient?.companyName]);

  const linkedClient = clientName || 'N/A';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim()) return toast.error('Username cannot be empty.');
    if (!newEmail.trim()) return toast.error('Email address cannot be empty.');

    setSavingProfile(true);
    try {
      const res = await api.put('/auth/profile', {
        newUsername: newUsername.trim() !== user?.username ? newUsername.trim() : null,
        newEmail: newEmail.trim() !== user?.email ? newEmail.trim() : null,
        currentPassword: null,
        newPassword: null,
      });
      const updated = res.data.data;
      if (updated?.token) localStorage.setItem('tv_token', updated.token);
      updateUser({
        username: updated?.username || user?.username,
        email: updated?.email || user?.email,
        fullName: updated?.fullName || user?.fullName,
      });
      toast.success('Profile details updated.');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) return toast.error('Current password is required.');
    if (newPassword.length < 6) return toast.error('New password must be at least 6 characters.');
    if (newPassword !== confirmPassword) return toast.error('New password and confirmation do not match.');

    setSavingPassword(true);
    try {
      const res = await api.put('/auth/profile', {
        newUsername: null,
        newEmail: null,
        currentPassword,
        newPassword,
      });
      if (res.data.data?.token) localStorage.setItem('tv_token', res.data.data.token);
      toast.success('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'details', label: 'Profile Details', icon: <User className="h-3.5 w-3.5" /> },
    { key: 'security', label: 'Security', icon: <KeyRound className="h-3.5 w-3.5" /> },
    { key: 'account', label: 'Account Info', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
  ];

  const inputBase =
    'w-full pl-10 pr-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-slate-50/50 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all';

  return (
    <div className="space-y-6">
      {/* ── Hero header card ─────────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card rounded-3xl p-6 relative overflow-hidden"
      >
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-brand-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center gap-5 relative">
          <div className="h-20 w-20 rounded-3xl bg-gradient-to-br from-brand-500 to-brand-400 flex items-center justify-center text-white text-2xl font-black shadow-lg shadow-brand-500/20 flex-shrink-0">
            {initials(user?.fullName, user?.username)}
          </div>

          <div className="flex-1 space-y-2">
            <h1 className="text-2xl font-extrabold tracking-tight">{user?.fullName || user?.username}</h1>
            <p className="text-sm text-slate-400 font-mono">@{user?.username}</p>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${roleBadge(user?.role)}`}>
                {user?.role?.replace('_', ' ')}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/30 flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {user?.status || 'ACTIVE'}
              </span>
            </div>
          </div>

          <div className="flex gap-8 md:pr-4">
            <div>
              <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">User ID</p>
              <p className="text-lg font-black mt-1">#{user?.id ?? '—'}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Role</p>
              <p className="text-lg font-black mt-1 text-brand-500">{roleLabel(user?.role)}</p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* ── Tab bar ──────────────────────────────────────────────────────── */}
      <div className="flex gap-1.5 p-1.5 rounded-2xl glass-card w-full md:w-fit">
        {tabs.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex-1 md:flex-none flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              tab === t.key
                ? 'bg-brand-500 text-white shadow-md shadow-brand-500/20'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-500/10'
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* ── Tab content ──────────────────────────────────────────────────── */}
      <AnimatePresence mode="wait">
        {/* Profile Details */}
        {tab === 'details' && (
          <motion.div
            key="details"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="glass-card rounded-3xl p-6 space-y-6"
          >
            <div className="border-b dark:border-slate-800 pb-4">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                <Pencil className="h-4.5 w-4.5 text-brand-500" /> Edit Profile Details
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Update your username and email address</p>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={user?.fullName || ''}
                    disabled
                    className={`${inputBase} opacity-70 cursor-not-allowed`}
                  />
                </div>
                <p className="text-[10px] text-slate-400">Contact admin to change your full name</p>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Username</label>
                <div className="relative">
                  <AtSign className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    className={inputBase}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className={inputBase}
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="px-6 py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-sm transition-all flex items-center gap-2 hover:shadow-lg hover:shadow-brand-500/20 active:scale-[0.98] disabled:opacity-50"
              >
                {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Changes
              </button>
            </form>
          </motion.div>
        )}

        {/* Security */}
        {tab === 'security' && (
          <motion.div
            key="security"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="glass-card rounded-3xl p-6 space-y-6"
          >
            <div className="border-b dark:border-slate-800 pb-4">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                <Lock className="h-4.5 w-4.5 text-brand-500" /> Change Password
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Keep your account secure with a strong password</p>
            </div>

            <div className="flex items-start gap-2 p-3.5 rounded-2xl bg-brand-500/5 border border-brand-500/15 text-[11px] text-slate-500 dark:text-slate-400">
              <Info className="h-4 w-4 text-brand-500 flex-shrink-0 mt-0.5" />
              <span>Use at least <strong>6 characters</strong> with a mix of uppercase, lowercase, numbers and symbols for a strong password.</span>
            </div>

            <form onSubmit={handleUpdatePassword} className="space-y-5">
              {[
                { label: 'Current Password', val: currentPassword, set: setCurrentPassword, show: showCurrent, toggle: () => setShowCurrent(v => !v), ph: 'Enter your current password' },
                { label: 'New Password', val: newPassword, set: setNewPassword, show: showNew, toggle: () => setShowNew(v => !v), ph: 'Enter new password' },
                { label: 'Confirm New Password', val: confirmPassword, set: setConfirmPassword, show: showConfirm, toggle: () => setShowConfirm(v => !v), ph: 'Repeat new password' },
              ].map((f) => (
                <div key={f.label} className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{f.label}</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type={f.show ? 'text' : 'password'}
                      placeholder={f.ph}
                      value={f.val}
                      onChange={(e) => f.set(e.target.value)}
                      className={`${inputBase} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={f.toggle}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      tabIndex={-1}
                    >
                      {f.show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              ))}

              <button
                type="submit"
                disabled={savingPassword}
                className="px-6 py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-sm transition-all flex items-center gap-2 hover:shadow-lg hover:shadow-brand-500/20 active:scale-[0.98] disabled:opacity-50"
              >
                {savingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Update Password
              </button>
            </form>
          </motion.div>
        )}

        {/* Account Info */}
        {tab === 'account' && (
          <motion.div
            key="account"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="glass-card rounded-3xl p-6 space-y-6"
          >
            <div className="border-b dark:border-slate-800 pb-4">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                <ShieldCheck className="h-4.5 w-4.5 text-brand-500" /> Account Information
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Read-only account details managed by administration</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { icon: <Hash className="h-4 w-4" />, label: 'User ID', value: `#${user?.id ?? '—'}` },
                { icon: <User className="h-4 w-4" />, label: 'Full Name', value: user?.fullName || '—' },
                { icon: <BadgeInfo className="h-4 w-4" />, label: 'Role', value: null, badge: true },
                { icon: <UserCheck className="h-4 w-4" />, label: 'Account Status', value: null, status: true },
                { icon: <Mail className="h-4 w-4" />, label: 'Email', value: user?.email || '—' },
                { icon: <AtSign className="h-4 w-4" />, label: 'Username', value: `@${user?.username}` },
                { icon: <Building2 className="h-4 w-4" />, label: 'Linked Client', value: String(linkedClient) },
              ].map((f) => (
                <div
                  key={f.label}
                  className="flex items-start gap-3 p-4 rounded-2xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/30 bg-slate-50/50"
                >
                  <div className="h-9 w-9 rounded-xl bg-brand-500/10 text-brand-500 flex items-center justify-center flex-shrink-0">
                    {f.icon}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">{f.label}</p>
                    {f.badge ? (
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${roleBadge(user?.role)}`}>
                        {user?.role?.replace('_', ' ')}
                      </span>
                    ) : f.status ? (
                      <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-emerald-500">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {user?.status || 'ACTIVE'}
                      </span>
                    ) : (
                      <p className="text-sm font-bold dark:text-slate-100 text-slate-800 truncate">{f.value}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
