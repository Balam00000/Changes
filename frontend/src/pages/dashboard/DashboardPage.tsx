import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  CreditCard, Shield, FileText, Bell, ArrowUpRight, Activity,
  Globe, BarChart2, TrendingUp, TrendingDown, Zap, Clock,
  CheckCircle, AlertTriangle, Building2, Users, DollarSign,
  ArrowRight, RefreshCw, ChevronRight, Layers, Target
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, LineChart, Line
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { lcApi, bgApi, exportBillApi, notificationsApi } from '../../api/index';
import { LetterOfCredit, BankGuarantee, ExportBill, Notification } from '../../types';

const MONTHLY_DATA = [
  { month: 'Jan', lc: 18, bg: 9,  bills: 14, volume: 4.2 },
  { month: 'Feb', lc: 24, bg: 12, bills: 20, volume: 6.1 },
  { month: 'Mar', lc: 22, bg: 8,  bills: 17, volume: 5.4 },
  { month: 'Apr', lc: 30, bg: 15, bills: 23, volume: 8.7 },
  { month: 'May', lc: 28, bg: 11, bills: 19, volume: 7.3 },
  { month: 'Jun', lc: 36, bg: 18, bills: 28, volume: 11.2 },
  { month: 'Jul', lc: 32, bg: 14, bills: 25, volume: 9.8 },
];

const SPARKLINE_LC    = [18, 24, 22, 30, 28, 36, 32];
const SPARKLINE_BG    = [9, 12, 8, 15, 11, 18, 14];
const SPARKLINE_BILLS = [14, 20, 17, 23, 19, 28, 25];
const SPARKLINE_ALERTS = [3, 5, 2, 7, 4, 6, 2];

const INSTRUMENT_MIX = [
  { name: 'Letters of Credit', value: 45, color: '#6366f1' },
  { name: 'Bank Guarantees',   value: 28, color: '#10b981' },
  { name: 'Export Bills',      value: 27, color: '#f59e0b' },
];

const REGION_DATA = [
  { region: 'Asia Pacific',   pct: 38, color: '#6366f1' },
  { region: 'Middle East',    pct: 24, color: '#10b981' },
  { region: 'Europe',         pct: 21, color: '#f59e0b' },
  { region: 'Americas',       pct: 11, color: '#ec4899' },
  { region: 'Africa',         pct: 6,  color: '#06b6d4' },
];

const RISK_ITEMS = [
  { label: 'Country Risk',     level: 'LOW',    pct: 18 },
  { label: 'FX Exposure',      level: 'MEDIUM', pct: 54 },
  { label: 'Counterparty',     level: 'LOW',    pct: 23 },
  { label: 'Documentation',    level: 'HIGH',   pct: 72 },
  { label: 'Compliance',       level: 'MEDIUM', pct: 45 },
];

const RECENT_ACTIVITIES = [
  { type: 'lc',         icon: CreditCard, color: '#6366f1', title: 'LC Approved',        desc: 'LC-2024-0087 approved by Operations', time: '2m ago', dot: 'bg-indigo-400' },
  { type: 'alert',      icon: AlertTriangle, color: '#f59e0b', title: 'Expiry Alert',     desc: 'LC-2024-0041 expires in 3 days', time: '14m ago', dot: 'bg-amber-400' },
  { type: 'bg',         icon: Shield, color: '#10b981', title: 'BG Issued',               desc: 'BG-2024-0033 issued to Emirates Steel', time: '1h ago', dot: 'bg-emerald-400' },
  { type: 'compliance', icon: CheckCircle, color: '#34d399', title: 'KYC Verified',        desc: 'OCTANET SERVICES PVT LTD verified', time: '2h ago', dot: 'bg-emerald-400' },
  { type: 'bill',       icon: FileText, color: '#f59e0b', title: 'Bill Collected',          desc: 'Bill EB-2024-0019 settled $245K', time: '3h ago', dot: 'bg-amber-400' },
];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-card px-4 py-3 border border-white/12 text-xs shadow-2xl">
      <p className="text-slate-400 font-semibold mb-2 uppercase tracking-wider">{label}</p>
      {payload.map((p: any, i: number) => (
        <div key={i} className="flex items-center gap-2 mb-1">
          <div className="w-2 h-2 rounded-full" style={{ background: p.color }} />
          <span className="text-slate-300">{p.name}:</span>
          <span className="font-bold text-white">{p.value}</span>
        </div>
      ))}
    </div>
  );
};

const Sparkline = ({ data, color }: { data: number[], color: string }) => (
  <ResponsiveContainer width="100%" height={36}>
    <LineChart data={data.map((v, i) => ({ i, v }))} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
      <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={false} />
    </LineChart>
  </ResponsiveContainer>
);

const AnimatedCounter = ({ value, loading }: { value: number, loading: boolean }) => {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (loading) return;
    let start = 0;
    const step = Math.max(1, Math.floor(value / 20));
    const timer = setInterval(() => {
      start = Math.min(start + step, value);
      setDisplay(start);
      if (start >= value) clearInterval(timer);
    }, 40);
    return () => clearInterval(timer);
  }, [value, loading]);
  if (loading) return <div className="skeleton h-9 w-16 rounded-lg" />;
  return <span>{display}</span>;
};

export default function DashboardPage() {
  const { user } = useAuth();
  const [lcs, setLcs]             = useState<LetterOfCredit[]>([]);
  const [bgs, setBgs]             = useState<BankGuarantee[]>([]);
  const [bills, setBills]         = useState<ExportBill[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading]     = useState(true);
  const [activeChart, setActiveChart] = useState<'area' | 'bar'>('area');

  useEffect(() => {
    Promise.allSettled([
      lcApi.getAll(),
      bgApi.getAll(),
      exportBillApi.getAll(),
      user?.id ? notificationsApi.getForUser(user.id) : Promise.resolve({ data: { data: [] } } as any),
    ]).then(([lcRes, bgRes, billRes, notifRes]) => {
      const extract = <T,>(r: PromiseSettledResult<any>): T[] =>
        r.status === 'fulfilled' ? (r.value.data?.data?.content || r.value.data?.data || []) : [];
      setLcs(extract<LetterOfCredit>(lcRes));
      setBgs(extract<BankGuarantee>(bgRes));
      setBills(extract<ExportBill>(billRes));
      setNotifications(extract<Notification>(notifRes));
    }).finally(() => setLoading(false));
  }, [user?.id]);

  const unreadCount = notifications.filter(n => n.status === 'UNREAD').length;

  const kpis = [
    {
      label: 'Letters of Credit', value: lcs.length, sub: 'Active instruments',
      icon: CreditCard, color: '#6366f1', glow: 'rgba(99,102,241,0.3)',
      bg: 'from-indigo-500/20 to-indigo-600/5', border: 'border-indigo-500/20',
      sparkline: SPARKLINE_LC, trend: +12, link: '/lc'
    },
    {
      label: 'Bank Guarantees', value: bgs.length, sub: 'Issued guarantees',
      icon: Shield, color: '#10b981', glow: 'rgba(16,185,129,0.3)',
      bg: 'from-emerald-500/20 to-emerald-600/5', border: 'border-emerald-500/20',
      sparkline: SPARKLINE_BG, trend: +8, link: '/guarantees'
    },
    {
      label: 'Export Bills', value: bills.length, sub: 'In processing',
      icon: FileText, color: '#f59e0b', glow: 'rgba(245,158,11,0.3)',
      bg: 'from-amber-500/20 to-amber-600/5', border: 'border-amber-500/20',
      sparkline: SPARKLINE_BILLS, trend: +15, link: '/export-bills'
    },
    {
      label: 'Live Alerts', value: unreadCount, sub: 'Require attention',
      icon: Bell, color: '#f43f5e', glow: 'rgba(244,63,94,0.3)',
      bg: 'from-rose-500/20 to-rose-600/5', border: 'border-rose-500/20',
      sparkline: SPARKLINE_ALERTS, trend: -3, link: '/notifications'
    },
  ];

  const recentLCs = lcs.slice(0, 5);
  const pendingCount = lcs.filter(l => l.status === 'IN_REVIEW' || l.status === 'DRAFT').length;

  return (
    <div className="space-y-6 animate-fade-in">

      {/* ── Hero Header ────────────────────────────── */}
      <div className="relative overflow-hidden rounded-2xl border border-white/8 p-6"
        style={{ background: 'linear-gradient(135deg, rgba(99,102,241,0.12) 0%, rgba(30,41,59,0.9) 50%, rgba(15,23,42,0.95) 100%)' }}>
        <div className="absolute inset-0 pointer-events-none">
          <div className="orb orb-indigo w-72 h-72" style={{ top: '-40%', right: '-5%', opacity: 0.2 }} />
          <div className="orb orb-purple w-48 h-48" style={{ bottom: '-20%', left: '30%', opacity: 0.15 }} />
          <div className="absolute inset-0 bg-grid opacity-20" />
        </div>
        <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse-slow" />
              <span className="text-xs text-emerald-400 font-semibold uppercase tracking-widest">All systems operational</span>
            </div>
            <h1 className="text-3xl font-black text-white tracking-tight">
              Good {getGreeting()},{' '}
              <span className="gradient-text">{user?.fullName?.split(' ')[0] || user?.username}</span>
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              {' · '}<span className="text-slate-500">TradeVault Enterprise · v1.0</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <motion.div whileHover={{ scale: 1.03 }}
              className="hidden sm:flex flex-col items-center px-5 py-3 rounded-xl border border-white/8 text-center"
              style={{ background: 'rgba(99,102,241,0.08)' }}>
              <p className="text-xs text-slate-500 uppercase tracking-wider">Pending Review</p>
              <p className="text-2xl font-black text-white mt-0.5">{loading ? '–' : pendingCount}</p>
            </motion.div>
            <Link to="/lc">
              <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}
                className="btn-primary flex items-center gap-2">
                <Zap size={15} /> Quick Action
              </motion.button>
            </Link>
          </div>
        </div>
      </div>

      {/* ── KPI Cards ────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, i) => (
          <motion.div key={i}
            initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.09, type: 'spring', stiffness: 200, damping: 20 }}>
            <Link to={kpi.link}>
              <motion.div whileHover={{ y: -4, boxShadow: `0 20px 60px ${kpi.glow}` }}
                className={`relative overflow-hidden rounded-2xl border ${kpi.border} p-5 cursor-pointer transition-all duration-300 group`}
                style={{ background: `linear-gradient(135deg, rgba(30,41,59,0.95), rgba(15,23,42,0.98))` }}>
                {/* Glow top accent */}
                <div className={`absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r ${kpi.bg.replace('/20', '/60').replace('/5', '/20')}`} />
                <div className="flex items-start justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                    style={{ background: `${kpi.color}22`, boxShadow: `0 4px 16px ${kpi.glow}` }}>
                    <kpi.icon size={18} style={{ color: kpi.color }} />
                  </div>
                  <div className={`flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full ${kpi.trend > 0 ? 'text-emerald-400 bg-emerald-500/10' : 'text-rose-400 bg-rose-500/10'}`}>
                    {kpi.trend > 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                    {Math.abs(kpi.trend)}%
                  </div>
                </div>
                <p className="text-3xl font-black text-white">
                  <AnimatedCounter value={kpi.value} loading={loading} />
                </p>
                <p className="text-xs font-bold text-slate-300 mt-0.5">{kpi.label}</p>
                <p className="text-xs text-slate-600 mt-0.5">{kpi.sub}</p>
                <div className="mt-3 opacity-70 group-hover:opacity-100 transition-opacity">
                  <Sparkline data={kpi.sparkline} color={kpi.color} />
                </div>
                <div className="absolute bottom-3 right-3">
                  <ArrowUpRight size={13} className="text-slate-700 group-hover:text-slate-400 transition-colors" />
                </div>
              </motion.div>
            </Link>
          </motion.div>
        ))}
      </div>

      {/* ── Charts Row ───────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Main Volume Chart */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
          className="glass-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="section-title flex items-center gap-2">
                <BarChart2 size={16} className="text-brand-400" /> Trade Volume Trend
              </h3>
              <p className="section-subtitle">Monthly instrument issuance activity</p>
            </div>
            <div className="flex gap-1 p-1 rounded-lg bg-white/5 border border-white/8">
              {(['area', 'bar'] as const).map(t => (
                <button key={t} onClick={() => setActiveChart(t)}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${activeChart === t ? 'tab-btn-active' : 'text-slate-500 hover:text-slate-300'}`}>
                  {t === 'area' ? 'Area' : 'Bar'}
                </button>
              ))}
            </div>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            {activeChart === 'area' ? (
              <AreaChart data={MONTHLY_DATA} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <defs>
                  {[['lc','#6366f1'],['bg','#10b981'],['bills','#f59e0b']].map(([k,c]) => (
                    <linearGradient key={k} id={`g_${k}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor={c} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={c} stopOpacity={0} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.07)" />
                <XAxis dataKey="month" tick={{ fill:'#64748b', fontSize:11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill:'#64748b', fontSize:11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="lc"    name="LC"    stroke="#6366f1" fill="url(#g_lc)"    strokeWidth={2.5} dot={false} />
                <Area type="monotone" dataKey="bg"    name="BG"    stroke="#10b981" fill="url(#g_bg)"    strokeWidth={2.5} dot={false} />
                <Area type="monotone" dataKey="bills" name="Bills" stroke="#f59e0b" fill="url(#g_bills)" strokeWidth={2.5} dot={false} />
              </AreaChart>
            ) : (
              <BarChart data={MONTHLY_DATA} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.07)" />
                <XAxis dataKey="month" tick={{ fill:'#64748b', fontSize:11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill:'#64748b', fontSize:11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="lc"    name="LC"    fill="#6366f1" radius={[4,4,0,0]} opacity={0.85} />
                <Bar dataKey="bg"    name="BG"    fill="#10b981" radius={[4,4,0,0]} opacity={0.85} />
                <Bar dataKey="bills" name="Bills" fill="#f59e0b" radius={[4,4,0,0]} opacity={0.85} />
              </BarChart>
            )}
          </ResponsiveContainer>
          <div className="flex gap-5 mt-3 pt-3 border-t border-white/6">
            {[['LC','#6366f1'],['Bank Guarantee','#10b981'],['Export Bills','#f59e0b']].map(([n,c]) => (
              <div key={n} className="flex items-center gap-2 text-xs text-slate-500">
                <div className="w-3 h-1.5 rounded-full" style={{ background: c }} />
                {n}
              </div>
            ))}
          </div>
        </motion.div>

        {/* Instrument Mix Donut */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.32 }}
          className="glass-card p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="section-title flex items-center gap-2">
              <Globe size={16} className="text-brand-400" /> Portfolio Mix
            </h3>
            <p className="section-subtitle">Instrument allocation</p>
          </div>
          <div className="flex-1 flex items-center justify-center">
            <ResponsiveContainer width="100%" height={170}>
              <PieChart>
                <Pie data={INSTRUMENT_MIX} cx="50%" cy="50%" innerRadius={48} outerRadius={72}
                  paddingAngle={4} dataKey="value" stroke="none">
                  {INSTRUMENT_MIX.map((e, i) => <Cell key={i} fill={e.color} />)}
                </Pie>
                <Tooltip formatter={(v) => [`${v}%`]}
                  contentStyle={{ background:'#1e293b', border:'1px solid rgba(255,255,255,0.1)', borderRadius:10, fontSize:12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2.5 mt-2">
            {INSTRUMENT_MIX.map((item, i) => (
              <div key={i}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full" style={{ background: item.color }} />
                    <span className="text-slate-400">{item.name}</span>
                  </div>
                  <span className="text-white font-bold">{item.value}%</span>
                </div>
                <div className="h-1 rounded-full bg-white/6">
                  <motion.div initial={{ width: 0 }} animate={{ width: `${item.value}%` }}
                    transition={{ delay: 0.4 + i * 0.1, duration: 0.8, ease: 'easeOut' }}
                    className="h-full rounded-full" style={{ background: item.color }} />
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* ── Bottom Grid: 3 columns ───────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Recent LC instruments */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.38 }}
          className="glass-card overflow-hidden lg:col-span-1">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
            <h3 className="section-title flex items-center gap-2 text-base">
              <CreditCard size={15} className="text-indigo-400" /> Recent LCs
            </h3>
            <Link to="/lc" className="text-xs text-brand-400 hover:text-brand-300 font-semibold flex items-center gap-1">
              All <ChevronRight size={12} />
            </Link>
          </div>
          {loading ? (
            <div className="p-4 space-y-3">{[1,2,3,4].map(i => <div key={i} className="skeleton h-12 rounded-xl" />)}</div>
          ) : recentLCs.length === 0 ? (
            <div className="py-12 text-center text-slate-600 text-sm">No LC instruments yet</div>
          ) : (
            <div className="divide-y divide-white/5">
              {recentLCs.map((lc, i) => (
                <motion.div key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4 + i * 0.06 }}
                  className="flex items-center gap-3 px-5 py-3 hover:bg-white/3 transition-colors group">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ background: 'rgba(99,102,241,0.12)' }}>
                    <CreditCard size={13} className="text-indigo-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white font-semibold truncate">{lc.lcNumber || `LC-${lc.id}`}</p>
                    <p className="text-xs text-slate-500 truncate">{lc.beneficiaryName}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-xs text-white font-bold">{lc.currency} {Number(lc.amount || 0).toLocaleString()}</p>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${getLCStatusStyle(lc.status)}`}>{lc.status}</span>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </motion.div>

        {/* Live Activity Feed */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.44 }}
          className="glass-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
            <h3 className="section-title flex items-center gap-2 text-base">
              <Activity size={15} className="text-brand-400" /> Live Activity
            </h3>
            <Link to={user?.role === 'ADMIN' ? '/audit-logs' : '/notifications'} className="text-xs text-brand-400 hover:text-brand-300 font-semibold flex items-center gap-1">
              All <ChevronRight size={12} />
            </Link>
          </div>
          <div className="divide-y divide-white/5">
            {RECENT_ACTIVITIES.map((item, i) => (
              <motion.div key={i} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.46 + i * 0.07 }}
                className="flex items-start gap-3 px-5 py-3.5 hover:bg-white/3 transition-colors group">
                <div className="relative flex-shrink-0 mt-0.5">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center"
                    style={{ background: `${item.color}18` }}>
                    <item.icon size={12} style={{ color: item.color }} />
                  </div>
                  <div className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ${item.dot} border border-slate-900`} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white font-semibold leading-snug">{item.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
                <span className="text-[10px] text-slate-600 whitespace-nowrap mt-0.5">{item.time}</span>
              </motion.div>
            ))}
          </div>
          <div className="px-5 py-3 border-t border-white/6">
            <Link to={user?.role === 'ADMIN' ? '/audit-logs' : '/notifications'}>
              <motion.button whileHover={{ x: 2 }}
                className="text-xs text-brand-400 font-semibold flex items-center gap-1.5 hover:text-brand-300">
                {user?.role === 'ADMIN' ? 'View all audit logs' : 'View all notifications'} <ArrowRight size={11} />
              </motion.button>
            </Link>
          </div>
        </motion.div>

        {/* Risk & Regional breakdown */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}
          className="glass-card p-5 flex flex-col gap-5">

          {/* Risk Indicators */}
          <div>
            <h3 className="section-title flex items-center gap-2 text-base mb-3">
              <Target size={15} className="text-rose-400" /> Risk Indicators
            </h3>
            <div className="space-y-3">
              {RISK_ITEMS.map((r, i) => (
                <div key={i}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-400">{r.label}</span>
                    <span className={`font-bold px-1.5 py-0.5 rounded text-[10px] ${
                      r.level === 'HIGH' ? 'bg-rose-500/15 text-rose-400' :
                      r.level === 'MEDIUM' ? 'bg-amber-500/15 text-amber-400' :
                      'bg-emerald-500/15 text-emerald-400'
                    }`}>{r.level}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/6">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${r.pct}%` }}
                      transition={{ delay: 0.55 + i * 0.08, duration: 0.7 }}
                      className="h-full rounded-full"
                      style={{ background: r.level === 'HIGH' ? '#f43f5e' : r.level === 'MEDIUM' ? '#f59e0b' : '#10b981' }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="tv-divider" />

          {/* Regional breakdown */}
          <div>
            <h3 className="section-title flex items-center gap-2 text-base mb-3">
              <Globe size={15} className="text-cyan-400" /> Regional Coverage
            </h3>
            <div className="space-y-2">
              {REGION_DATA.map((r, i) => (
                <div key={i} className="flex items-center gap-3">
                  <span className="text-xs text-slate-500 w-24 flex-shrink-0">{r.region}</span>
                  <div className="flex-1 h-1.5 rounded-full bg-white/6">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${r.pct}%` }}
                      transition={{ delay: 0.6 + i * 0.07, duration: 0.8 }}
                      className="h-full rounded-full" style={{ background: r.color }} />
                  </div>
                  <span className="text-xs text-white font-bold w-8 text-right">{r.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>

      {/* ── Quick Actions Banner ─────────────────────── */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }}
        className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { icon: CreditCard, label: 'New LC',        desc: 'Initiate letter of credit', color: '#6366f1', link: '/lc' },
          { icon: Shield,     label: 'New BG',        desc: 'Issue bank guarantee',       color: '#10b981', link: '/guarantees' },
          { icon: FileText,   label: 'Export Bill',   desc: 'Create export bill',         color: '#f59e0b', link: '/export-bills' },
          { icon: Building2,  label: 'Corporates',    desc: 'Manage clients',             color: '#ec4899', link: '/corporate' },
        ].map((a, i) => (
          <Link to={a.link} key={i}>
            <motion.div whileHover={{ scale: 1.03, y: -2 }} whileTap={{ scale: 0.97 }}
              className="relative overflow-hidden p-4 rounded-2xl border border-white/8 cursor-pointer group transition-all"
              style={{ background: 'rgba(30,41,59,0.6)' }}>
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ background: `radial-gradient(circle at 30% 50%, ${a.color}18, transparent 70%)` }} />
              <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-3"
                style={{ background: `${a.color}18` }}>
                <a.icon size={17} style={{ color: a.color }} />
              </div>
              <p className="text-sm font-bold text-white">{a.label}</p>
              <p className="text-xs text-slate-500 mt-0.5">{a.desc}</p>
              <ArrowUpRight size={13} className="absolute top-3 right-3 text-slate-700 group-hover:text-slate-400 transition-colors" />
            </motion.div>
          </Link>
        ))}
      </motion.div>

    </div>
  );
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

function getLCStatusStyle(status: string) {
  const map: Record<string, string> = {
    DRAFT:             'bg-slate-500/20 text-slate-400',
    IN_REVIEW:         'bg-amber-500/15 text-amber-400',
    APPROVED:          'bg-emerald-500/15 text-emerald-400',
    ACTIVE:            'bg-emerald-500/15 text-emerald-400',
    REJECTED:          'bg-rose-500/15 text-rose-400',
    EXPIRED:           'bg-slate-500/20 text-slate-500',
    AMENDMENT_PENDING: 'bg-sky-500/15 text-sky-400',
    AMENDED:           'bg-sky-500/15 text-sky-400',
    COMPLIANCE_HOLD:   'bg-orange-500/15 text-orange-400',
    DRAWN:             'bg-purple-500/15 text-purple-400',
    PAID:              'bg-teal-500/15 text-teal-400',
  };
  return map[status] || 'bg-slate-500/20 text-slate-400';
}
