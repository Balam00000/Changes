import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Eye, EyeOff, Lock, User, Briefcase, ArrowRight, ShieldCheck, Globe2, TrendingUp } from 'lucide-react';
import { authApi } from '../../api/index';
import { useAuth } from '../../context/AuthContext';

const FEATURES = [
  { icon: ShieldCheck, label: 'Bank-Grade Security',  desc: 'JWT + BCrypt encrypted' },
  { icon: Globe2,      label: 'Global Trade Finance', desc: 'LC, BG, Documentary Collections' },
  { icon: TrendingUp,  label: 'Live Analytics',       desc: 'Real-time exposure metrics' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate  = useNavigate();
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading]  = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm<any>();

  const onSubmit = async (data: any) => {
    setLoading(true);
    try {
      const res = await authApi.login(data);
      const payload = res.data?.data;

      if (!payload?.token) throw new Error(res.data?.message || 'Login failed');

      // Normalize: backend sends corporateClientId, frontend expects clientId
      // Cast to `any` because raw is the backend response, not yet a typed User
      const raw: any = payload.user || payload;
      const user = {
        ...raw,
        clientId: raw.clientId ?? raw.corporateClientId ?? null,
      };

      login(payload.token, user);
      toast.success(`Welcome back, ${user.fullName || user.username}!`);
      navigate('/dashboard');
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Login failed';
      // Pending approval
      if (msg.toLowerCase().includes('pending')) {
        navigate('/pending-approval');
      } else if (msg.toLowerCase().includes('suspended')) {
        toast.error('Your account has been suspended. Contact your administrator.');
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex" style={{ background: 'linear-gradient(135deg, #080d1a 0%, #0f172a 60%, #0d0f1f 100%)' }}>
      {/* Left – Branding Panel */}
      <div className="hidden lg:flex w-[46%] flex-col justify-between p-12 relative overflow-hidden">
        {/* Decorative orbs */}
        <div className="absolute -top-20 -left-20 w-80 h-80 rounded-full opacity-20" style={{ background: 'radial-gradient(circle, #6366f1, transparent)' }} />
        <div className="absolute bottom-20 right-10 w-60 h-60 rounded-full opacity-15" style={{ background: 'radial-gradient(circle, #8b5cf6, transparent)' }} />
        <div className="absolute top-1/2 -left-10 w-48 h-48 rounded-full opacity-10" style={{ background: 'radial-gradient(circle, #10b981, transparent)' }} />

        {/* Grid overlay */}
        <div className="absolute inset-0 bg-grid opacity-30" />

        {/* Logo */}
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="relative flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)', boxShadow: '0 0 32px rgba(99,102,241,0.5)' }}>
            <Briefcase size={22} className="text-white" />
          </div>
          <div>
            <div className="text-2xl font-bold text-white tracking-tight">TradeVault</div>
            <div className="text-[11px] text-indigo-400 font-medium tracking-widest uppercase">Enterprise Platform</div>
          </div>
        </motion.div>

        {/* Hero Text */}
        <div className="relative space-y-6">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <h1 className="text-5xl font-black text-white leading-tight tracking-tight">
              Trade Finance<br />
              <span className="gradient-text">Reimagined.</span>
            </h1>
            <p className="mt-4 text-slate-400 leading-relaxed text-base max-w-sm">
              The enterprise-grade platform for Letters of Credit, Bank Guarantees, Export Bills, and Corporate Banking — all in one secure portal.
            </p>
          </motion.div>

          {/* Feature pills */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="space-y-3">
            {FEATURES.map((f, i) => (
              <motion.div key={i} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 + i * 0.1 }}
                className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/8 backdrop-blur-sm">
                <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ background: 'linear-gradient(135deg, rgba(99,102,241,0.3), rgba(79,70,229,0.2))' }}>
                  <f.icon size={16} className="text-indigo-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{f.label}</p>
                  <p className="text-xs text-slate-500">{f.desc}</p>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>

        {/* Bottom note */}
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}
          className="relative text-xs text-slate-600">
          © 2024 TradeVault · Trusted by global banks and corporates
        </motion.p>
      </div>

      {/* Right – Login Form */}
      <motion.div
        initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5 }}
        className="flex-1 flex items-center justify-center p-6 relative"
      >
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)' }}>
              <Briefcase size={20} className="text-white" />
            </div>
            <div className="font-bold text-white text-xl">TradeVault</div>
          </div>

          {/* Card */}
          <div className="glass-card p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-white">Sign in</h2>
              <p className="text-slate-400 text-sm mt-1">Access your trade finance portal</p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {/* Username */}
              <div>
                <label className="tv-label">Username</label>
                <div className="relative">
                  <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    {...register('username', { required: 'Username is required' })}
                    placeholder="Enter your username"
                    className="tv-input pl-10"
                    autoComplete="username"
                  />
                </div>
                {errors.username && <p className="text-rose-400 text-xs mt-1">{String(errors.username.message)}</p>}
              </div>

              {/* Password */}
              <div>
                <label className="tv-label">Password</label>
                <div className="relative">
                  <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    {...register('password', { required: 'Password is required' })}
                    type={showPwd ? 'text' : 'password'}
                    placeholder="Enter your password"
                    className="tv-input pl-10 pr-10"
                    autoComplete="current-password"
                  />
                  <button type="button" onClick={() => setShowPwd(!showPwd)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                    {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                {errors.password && <p className="text-rose-400 text-xs mt-1">{String(errors.password.message)}</p>}
              </div>

              {/* Submit */}
              <button type="submit" disabled={loading} className="btn-primary w-full mt-2 flex items-center justify-center gap-2 py-3">
                {loading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Signing in…
                  </>
                ) : (
                  <>Sign In <ArrowRight size={15} /></>
                )}
              </button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3 my-5">
              <div className="flex-1 h-px bg-white/8" />
              <span className="text-xs text-slate-600">New to TradeVault?</span>
              <div className="flex-1 h-px bg-white/8" />
            </div>

            <Link to="/register">
              <button className="btn-secondary w-full flex items-center justify-center gap-2">
                Create Account
              </button>
            </Link>

            {/* Demo hint */}
            <div className="mt-4 p-3 rounded-xl bg-indigo-500/8 border border-indigo-500/15">
              <p className="text-xs text-indigo-400 text-center">
                <span className="font-semibold">Demo:</span> admin / admin123
              </p>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
