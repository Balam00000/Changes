import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import {
  User as UserIcon, Mail, Lock, Eye, EyeOff, Save, Shield,
  Hash, Building2, Edit3, CheckCircle, Key, AlertCircle, Briefcase
} from 'lucide-react';
import { authApi, corporateApi } from '../../api/index';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge, RoleBadge } from '../../components/ui/StatusBadge';
import { User, Role, CorporateClient } from '../../types';

const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'System Administrator',
  CLIENT: 'Corporate Client',
  OPERATIONS: 'Trade Operations Officer',
  RELATIONSHIP_MANAGER: 'Relationship Manager',
  TREASURY: 'Treasury Manager',
  COMPLIANCE: 'Compliance Officer',
};

export default function ProfilePage() {
  const { updateUser } = useAuth();
  const [profile, setProfile]   = useState<User | null>(null);
  const [clientInfo, setClientInfo] = useState<CorporateClient | null>(null);
  const [loading, setLoading]    = useState(true);
  const [saving, setSaving]      = useState(false);
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'info'>('profile');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew]         = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const profileForm = useForm<any>();
  const securityForm = useForm<any>();

  // Load profile from backend
  useEffect(() => {
    authApi.me()
      .then(res => {
        const raw: any = res.data?.data;
        if (raw) {
          // Normalize: backend sends corporateClientId, frontend expects clientId
          const data = {
            ...raw,
            clientId: raw.clientId ?? raw.corporateClientId ?? null,
          };
          setProfile(data);
          updateUser(data); // Sync local storage and context state!
          profileForm.reset({
            newUsername: data.username,
            newEmail:    data.email,
            fullName:    data.fullName,
          });

          // Fetch client company name if CLIENT role has a linked client
          if (data.role === 'CLIENT' && data.clientId) {
            corporateApi.getById(Number(data.clientId))
              .then(cRes => setClientInfo(cRes.data?.data || null))
              .catch(() => setClientInfo(null));
          } else {
            setClientInfo(null);
          }
        }
      })
      .catch(() => toast.error('Failed to load profile'))
      .finally(() => setLoading(false));
  }, []);

  // Save profile details
  const onSaveProfile = async (data: any) => {
    setSaving(true);
    try {
      const res = await authApi.updateProfile({
        newUsername: data.newUsername?.trim() || undefined,
        newEmail:    data.newEmail?.trim()    || undefined,
      });
      const updated = res.data?.data;
      if (updated) {
        setProfile(updated);
        updateUser(updated);
        toast.success('Profile updated successfully!');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  // Save password
  const onChangePassword = async (data: any) => {
    if (data.newPassword !== data.confirmPassword) {
      toast.error('Passwords do not match'); return;
    }
    setSaving(true);
    try {
      await authApi.updateProfile({
        currentPassword: data.currentPassword,
        newPassword:     data.newPassword,
      });
      toast.success('Password changed successfully!');
      securityForm.reset();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Password change failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <ProfileSkeleton />;

  const initials = (profile?.fullName || profile?.username || 'U')
    .split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
      {/* Hero Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-2xl border border-white/10"
        style={{ background: 'linear-gradient(135deg, rgba(99,102,241,0.15) 0%, rgba(30,41,59,0.95) 60%, rgba(15,23,42,0.98) 100%)' }}
      >
        {/* Decorative background */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="orb orb-indigo w-64 h-64" style={{ top: '-30%', right: '-5%', opacity: 0.25 }} />
          <div className="absolute inset-0 bg-grid opacity-10" />
        </div>

        <div className="relative px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center gap-6">
          {/* Avatar */}
          <motion.div
            whileHover={{ scale: 1.05 }}
            className="w-20 h-20 rounded-2xl flex items-center justify-center text-2xl font-black text-white flex-shrink-0"
            style={{
              background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
              boxShadow: '0 8px 32px rgba(99,102,241,0.5)',
            }}
          >
            {initials}
          </motion.div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold text-white truncate">{profile?.fullName}</h1>
            <p className="text-slate-400 text-sm mt-0.5">@{profile?.username}</p>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <RoleBadge role={profile?.role} />
              <StatusBadge status={profile?.status} />
              {profile?.role === 'CLIENT' && (
                <span className="badge bg-sky-500/15 text-sky-400 border border-sky-500/25">
                  <Building2 size={11} className="inline mr-1" /> Linked Client: {
                    clientInfo ? clientInfo.companyName : (
                      (profile?.clientId || (profile?.corporateClient as any)?.id || (profile?.corporateClient as any)) ? 'Loading…' : 'No client linked'
                    )
                  }
                </span>
              )}
            </div>
          </div>

          {/* Stats */}
          <div className="flex gap-6 flex-shrink-0">
            <div className="text-center">
              <p className="text-slate-500 text-xs uppercase tracking-wider">User ID</p>
              <p className="text-white font-bold text-lg">#{profile?.id}</p>
            </div>
            <div className="text-center">
              <p className="text-slate-500 text-xs uppercase tracking-wider">Role</p>
              <p className="text-white font-bold text-sm mt-0.5">{profile?.role ? (ROLE_LABELS[profile.role] || profile.role) : '—'}</p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Tabs */}
      <div className="flex gap-2 p-1 rounded-xl bg-slate-900/60 border border-white/8 w-fit">
        <button onClick={() => setActiveTab('profile')} className={activeTab === 'profile' ? 'tab-btn-active' : 'tab-btn'}>
          <UserIcon size={14} className="inline mr-1.5" />Profile Details
        </button>
        <button onClick={() => setActiveTab('security')} className={activeTab === 'security' ? 'tab-btn-active' : 'tab-btn'}>
          <Key size={14} className="inline mr-1.5" />Security
        </button>
        <button onClick={() => setActiveTab('info')} className={activeTab === 'info' ? 'tab-btn-active' : 'tab-btn'}>
          <Shield size={14} className="inline mr-1.5" />Account Info
        </button>
      </div>

      {/* Profile Details Tab */}
      {activeTab === 'profile' && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-6">
          <div className="section-header mb-6">
            <div>
              <h2 className="section-title flex items-center gap-2">
                <Edit3 size={18} className="text-brand-400" /> Edit Profile Details
              </h2>
              <p className="section-subtitle">Update your username and email address</p>
            </div>
          </div>

          <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-5 max-w-lg">
            {/* Full Name */}
            <div>
              <label className="tv-label">Full Name</label>
              <div className="relative">
                <UserIcon size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  value={profile?.fullName || ''}
                  readOnly
                  className="tv-input pl-10 opacity-60 cursor-not-allowed"
                />
              </div>
              <p className="text-xs text-slate-600 mt-1">Contact admin to change your full name</p>
            </div>

            {/* Username */}
            <div>
              <label className="tv-label">Username</label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-sm font-semibold">@</span>
                <input
                  {...profileForm.register('newUsername', {
                    required: 'Username is required',
                    minLength: { value: 3, message: 'Minimum 3 characters' },
                    pattern: { value: /^[a-z0-9_.]+$/, message: 'Lowercase, numbers, underscores, dots only' }
                  })}
                  className="tv-input pl-8"
                />
              </div>
              {profileForm.formState.errors.newUsername && (
                <p className="text-rose-400 text-xs mt-1">{String(profileForm.formState.errors.newUsername.message)}</p>
              )}
            </div>

            {/* Email */}
            <div>
              <label className="tv-label">Email Address</label>
              <div className="relative">
                <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  {...profileForm.register('newEmail', {
                    required: 'Email is required',
                    pattern: { value: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, message: 'Invalid email' }
                  })}
                  type="email"
                  className="tv-input pl-10"
                />
              </div>
              {profileForm.formState.errors.newEmail && (
                <p className="text-rose-400 text-xs mt-1">{String(profileForm.formState.errors.newEmail.message)}</p>
              )}
            </div>

            <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2">
              {saving ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Save size={15} />}
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </form>
        </motion.div>
      )}

      {/* Security Tab */}
      {activeTab === 'security' && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-6">
          <div className="section-header mb-6">
            <div>
              <h2 className="section-title flex items-center gap-2">
                <Lock size={18} className="text-brand-400" /> Change Password
              </h2>
              <p className="section-subtitle">Keep your account secure with a strong password</p>
            </div>
          </div>

          <div className="mb-5 p-3.5 rounded-xl bg-blue-500/8 border border-blue-500/15 flex items-start gap-3">
            <AlertCircle size={15} className="text-blue-400 mt-0.5 flex-shrink-0" />
            <p className="text-xs text-blue-400 leading-relaxed">
              Use at least <strong>6 characters</strong> with a mix of uppercase, lowercase, numbers and symbols for a strong password.
            </p>
          </div>

          <form onSubmit={securityForm.handleSubmit(onChangePassword)} className="space-y-5 max-w-lg">
            {/* Current Password */}
            <div>
              <label className="tv-label">Current Password</label>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  {...securityForm.register('currentPassword', { required: 'Current password is required' })}
                  type={showCurrent ? 'text' : 'password'}
                  placeholder="Enter your current password"
                  className="tv-input pl-10 pr-10"
                />
                <button type="button" onClick={() => setShowCurrent(!showCurrent)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                  {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {securityForm.formState.errors.currentPassword && (
                <p className="text-rose-400 text-xs mt-1">{String(securityForm.formState.errors.currentPassword.message)}</p>
              )}
            </div>

            {/* New Password */}
            <div>
              <label className="tv-label">New Password</label>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  {...securityForm.register('newPassword', {
                    required: 'New password is required',
                    minLength: { value: 6, message: 'Minimum 6 characters' }
                  })}
                  type={showNew ? 'text' : 'password'}
                  placeholder="Enter new password"
                  className="tv-input pl-10 pr-10"
                />
                <button type="button" onClick={() => setShowNew(!showNew)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                  {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {securityForm.formState.errors.newPassword && (
                <p className="text-rose-400 text-xs mt-1">{String(securityForm.formState.errors.newPassword.message)}</p>
              )}
            </div>

            {/* Confirm Password */}
            <div>
              <label className="tv-label">Confirm New Password</label>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  {...securityForm.register('confirmPassword', { required: 'Please confirm your new password' })}
                  type={showConfirm ? 'text' : 'password'}
                  placeholder="Repeat new password"
                  className="tv-input pl-10 pr-10"
                />
                <button type="button" onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                  {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {securityForm.formState.errors.confirmPassword && (
                <p className="text-rose-400 text-xs mt-1">{String(securityForm.formState.errors.confirmPassword.message)}</p>
              )}
            </div>

            <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2">
              {saving ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Key size={15} />}
              {saving ? 'Updating…' : 'Update Password'}
            </button>
          </form>
        </motion.div>
      )}

      {/* Account Info Tab */}
      {activeTab === 'info' && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-6">
          <div className="section-header mb-6">
            <div>
              <h2 className="section-title flex items-center gap-2">
                <Shield size={18} className="text-brand-400" /> Account Information
              </h2>
              <p className="section-subtitle">Read-only account details managed by administration</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { icon: Hash,      label: 'User ID',        value: `#${profile?.id}` },
              { icon: UserIcon,  label: 'Full Name',       value: profile?.fullName },
              { icon: Briefcase, label: 'Role',            value: profile?.role ? (ROLE_LABELS[profile.role] || profile.role) : '—' },
              { icon: CheckCircle, label: 'Account Status', value: profile?.status },
              { icon: Mail,      label: 'Email',           value: profile?.email },
              { icon: UserIcon,  label: 'Username',        value: `@${profile?.username}` },
              { icon: Building2, label: 'Linked Client',    value: profile?.role === 'CLIENT' ? (clientInfo ? clientInfo.companyName : ((profile?.clientId || (profile?.corporateClient as any)?.id || (profile?.corporateClient as any)) ? 'Loading…' : 'No client linked')) : 'N/A' },
            ].map((item, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                className="flex items-start gap-3 p-4 rounded-xl bg-white/3 border border-white/8 hover:bg-white/5 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-brand-500/15 flex items-center justify-center flex-shrink-0">
                  <item.icon size={15} className="text-brand-400" />
                </div>
                <div>
                  <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">{item.label}</p>
                  {item.label === 'Account Status' ? (
                    <div className="mt-1"><StatusBadge status={item.value} /></div>
                  ) : item.label === 'Role' ? (
                    <div className="mt-1"><RoleBadge role={profile?.role} /></div>
                  ) : (
                    <p className="text-sm text-white font-semibold mt-0.5">{item.value || '—'}</p>
                  )}
                </div>
              </motion.div>
            ))}
          </div>

          {/* Read-only notice */}
          <div className="mt-5 p-3.5 rounded-xl bg-slate-800/60 border border-white/8 flex items-center gap-3">
            <AlertCircle size={15} className="text-slate-500 flex-shrink-0" />
            <p className="text-xs text-slate-500">
              Role, status, and full name changes require administrator action. Contact your system administrator.
            </p>
          </div>
        </motion.div>
      )}
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="skeleton h-36 rounded-2xl" />
      <div className="skeleton h-10 w-64 rounded-xl" />
      <div className="skeleton h-64 rounded-2xl" />
    </div>
  );
}
