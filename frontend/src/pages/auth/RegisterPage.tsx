import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Eye, EyeOff, Lock, User, Mail, Briefcase, ArrowRight, ChevronLeft } from 'lucide-react';
import { authApi } from '../../api/index';

const ROLES = [
  { value: 'CLIENT',               label: 'Corporate Client',       desc: 'Access your trade instruments' },
  { value: 'OPERATIONS',           label: 'Trade Operations',        desc: 'Process LCs, BGs, collections' },
  { value: 'RELATIONSHIP_MANAGER', label: 'Relationship Manager',    desc: 'Manage client portfolios' },
  { value: 'TREASURY',             label: 'Treasury Manager',        desc: 'Monitor exposure & facilities' },
  { value: 'COMPLIANCE',           label: 'Compliance Officer',      desc: 'Sanctions screening & cases' },
];

export default function RegisterPage() {
  const navigate = useNavigate();
  const [loading, setLoading]    = useState(false);
  const [showPwd, setShowPwd]    = useState(false);
  const [selectedRole, setSelectedRole] = useState('');
  const { register, handleSubmit, watch, formState: { errors } } = useForm<any>();
  const pwd = watch('password');

  const onSubmit = async (data: any) => {
    if (!selectedRole) { toast.error('Please select your role'); return; }
    setLoading(true);
    try {
      await authApi.register({ ...data, role: selectedRole });
      toast.success('Registration submitted! Awaiting admin approval.');
      navigate('/pending-approval');
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Registration failed';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6"
      style={{ background: 'linear-gradient(135deg, #080d1a 0%, #0f172a 60%, #0d0f1f 100%)' }}>
      <div className="fixed inset-0 pointer-events-none">
        <div className="orb orb-indigo w-96 h-96" style={{ top: '-10%', right: '10%', opacity: 0.2 }} />
        <div className="orb orb-purple w-72 h-72" style={{ bottom: '5%', left: '5%', opacity: 0.15 }} />
        <div className="absolute inset-0 bg-grid opacity-20" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
        className="w-full max-w-2xl relative z-10"
      >
        {/* Back link */}
        <Link to="/login" className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-300 text-sm mb-6 transition-colors">
          <ChevronLeft size={16} /> Back to Sign In
        </Link>

        <div className="glass-card p-8">
          {/* Header */}
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
              <Briefcase size={20} className="text-white" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Create Account</h2>
              <p className="text-xs text-slate-500">Your account will be reviewed by an administrator</p>
            </div>
          </div>

          {/* Info notice */}
          <div className="mb-6 p-3.5 rounded-xl bg-amber-500/8 border border-amber-500/20 flex items-start gap-3">
            <div className="w-5 h-5 rounded-full bg-amber-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
              <span className="text-amber-400 text-xs font-bold">!</span>
            </div>
            <p className="text-xs text-amber-400 leading-relaxed">
              New accounts require <strong>admin approval</strong> before portal access is granted. You will be notified once your account is activated.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            {/* Name + Username row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="tv-label">Full Name</label>
                <div className="relative">
                  <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input {...register('fullName', { required: 'Full name required', minLength: { value: 2, message: 'At least 2 characters' } })}
                    placeholder="John Smith" className="tv-input pl-10" />
                </div>
                {errors.fullName && <p className="text-rose-400 text-xs mt-1">{String(errors.fullName.message)}</p>}
              </div>
              <div>
                <label className="tv-label">Username</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-600 text-sm font-medium">@</span>
                  <input {...register('username', { required: 'Username required', minLength: { value: 3, message: 'Min 3 characters' }, pattern: { value: /^[a-z0-9_]+$/, message: 'Lowercase, numbers, underscores only' } })}
                    placeholder="john_smith" className="tv-input pl-8" />
                </div>
                {errors.username && <p className="text-rose-400 text-xs mt-1">{String(errors.username.message)}</p>}
              </div>
            </div>

            {/* Email */}
            <div>
              <label className="tv-label">Work Email</label>
              <div className="relative">
                <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input {...register('email', { required: 'Email required', pattern: { value: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, message: 'Invalid email address' } })}
                  type="email" placeholder="john@yourcompany.com" className="tv-input pl-10" />
              </div>
              {errors.email && <p className="text-rose-400 text-xs mt-1">{String(errors.email.message)}</p>}
            </div>

            {/* Password */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="tv-label">Password</label>
                <div className="relative">
                  <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input {...register('password', { required: 'Password required', minLength: { value: 6, message: 'Min 6 characters' } })}
                    type={showPwd ? 'text' : 'password'} placeholder="Min 6 characters" className="tv-input pl-10 pr-10" />
                  <button type="button" onClick={() => setShowPwd(!showPwd)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                    {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                {errors.password && <p className="text-rose-400 text-xs mt-1">{String(errors.password.message)}</p>}
              </div>
              <div>
                <label className="tv-label">Confirm Password</label>
                <div className="relative">
                  <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input {...register('confirmPassword', { required: 'Please confirm', validate: v => v === pwd || 'Passwords do not match' })}
                    type={showPwd ? 'text' : 'password'} placeholder="Repeat password" className="tv-input pl-10" />
                </div>
                {errors.confirmPassword && <p className="text-rose-400 text-xs mt-1">{String(errors.confirmPassword.message)}</p>}
              </div>
            </div>

            {/* Role selector */}
            <div>
              <label className="tv-label">Your Role</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                {ROLES.map((r) => (
                  <button type="button" key={r.value} onClick={() => setSelectedRole(r.value)}
                    className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-all ${
                      selectedRole === r.value
                        ? 'border-brand-500/50 bg-brand-500/10 text-white'
                        : 'border-white/8 bg-white/3 text-slate-400 hover:border-white/15 hover:bg-white/5'
                    }`}>
                    <div className={`w-3.5 h-3.5 rounded-full border-2 mt-0.5 flex-shrink-0 transition-all ${
                      selectedRole === r.value ? 'border-brand-400 bg-brand-400' : 'border-slate-600'
                    }`} />
                    <div>
                      <p className="text-sm font-semibold leading-tight">{r.label}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{r.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2 py-3 mt-2">
              {loading ? (
                <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Submitting…</>
              ) : (
                <>Submit Registration <ArrowRight size={15} /></>
              )}
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
