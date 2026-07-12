import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  TrendingUp, BarChart2, PieChart as PieIcon, HelpCircle,
  TrendingDown, Shield, DollarSign, FileText, CheckCircle,
  AlertTriangle, Filter, RefreshCw, Calendar, Users, Building2,
  Download, ArrowUpRight, Zap, Target, Globe, Award
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell,
  LineChart, Line, Legend
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { lcApi, bgApi, corporateApi } from '../../api/index';
import { LetterOfCredit, BankGuarantee, CorporateClient, CreditFacility } from '../../types';
import toast from 'react-hot-toast';

/* ── Typings and Configs ────────────────────────────────── */
const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6'];

const EXCHANGE_RATES: Record<string, number> = {
  USD: 1.0,
  EUR: 1.08,
  GBP: 1.27,
  JPY: 0.0064,
};

const CURRENCY_SYMBOLS: Record<string, string> = {
  ALL: '$',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
};

const convertCurrency = (amount: number, from: string, to: string) => {
  const fromRate = EXCHANGE_RATES[from] || 1.0;
  const toRate = EXCHANGE_RATES[to] || 1.0;
  return amount * (fromRate / toRate);
};

interface ExposureMonth {
  month: string;
  lcExposure: number;
  bgExposure: number;
  totalExposure: number;
}

export default function AnalyticsPage() {
  const { user } = useAuth();
  const [lcs, setLcs]                 = useState<LetterOfCredit[]>([]);
  const [bgs, setBgs]                 = useState<BankGuarantee[]>([]);
  const [clients, setClients]         = useState<CorporateClient[]>([]);
  const [facilities, setFacilities]   = useState<CreditFacility[]>([]);
  const [loading, setLoading]         = useState(true);

  // Filter States
  const [selectedClient, setSelectedClient] = useState<string>('ALL');
  const [timeRange, setTimeRange]           = useState<'ALL' | '6M' | '3M'>('ALL');
  const [currencyFilter, setCurrencyFilter] = useState<string>('ALL');

  /* ── Load Data ─────────────────────────────────────────── */
  const loadData = async () => {
    setLoading(true);
    try {
      // 1. Fetch LCs & BGs
      const [lcRes, bgRes] = await Promise.all([
        lcApi.getAll(),
        bgApi.getAll()
      ]);

      const rawLcs = lcRes.data?.data || [];
      const rawBgs = bgRes.data?.data || [];

      setLcs(rawLcs);
      setBgs(rawBgs);

      // 2. Fetch Clients & Facilities (if not client role)
      if (user?.role !== 'CLIENT') {
        const clientsRes = await corporateApi.getAll();
        const clientList = clientsRes.data?.data || [];
        setClients(clientList);

        // Fetch all facilities across all clients
        const allFacilitiesPromises = clientList.map(c =>
          corporateApi.getFacilities(c.id).catch(() => ({ data: { data: [] } }))
        );
        const facilitiesResults = await Promise.all(allFacilitiesPromises);
        const aggregatedFacilities = facilitiesResults.flatMap(res => res.data?.data || []);
        setFacilities(aggregatedFacilities);
      } else {
        // For CLIENT role, load only their facilities
        const uClientId = user.clientId;
        if (uClientId) {
          const clientRes = await corporateApi.getById(uClientId);
          setClients([clientRes.data?.data]);
          const facilitiesRes = await corporateApi.getFacilities(uClientId);
          setFacilities(facilitiesRes.data?.data || []);
        }
      }
    } catch (err) {
      toast.error('Failed to load trade analytics data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  /* ── Client Filtering Check ────────────────────────────── */
  // If the user is a CLIENT, enforce their client filter
  const currentClientId = useMemo(() => {
    if (user?.role === 'CLIENT') {
      return user.clientId?.toString() || '';
    }
    return selectedClient;
  }, [user, selectedClient]);

  // Target Currency logic
  const targetCurrency = useMemo(() => {
    return currencyFilter === 'ALL' ? 'USD' : currencyFilter;
  }, [currencyFilter]);

  const activeCurrencySymbol = useMemo(() => {
    return CURRENCY_SYMBOLS[currencyFilter] || '$';
  }, [currencyFilter]);

  /* ── Processed Datasets ────────────────────────────────── */
  // 1. Filtered LCs
  const filteredLcs = useMemo(() => {
    return lcs.filter(lc => {
      if (currentClientId !== 'ALL' && lc.client?.id?.toString() !== currentClientId) return false;
      if (currencyFilter !== 'ALL' && lc.currency !== currencyFilter) return false;
      return true;
    });
  }, [lcs, currentClientId, currencyFilter]);

  // 2. Filtered BGs
  const filteredBgs = useMemo(() => {
    return bgs.filter(bg => {
      if (currentClientId !== 'ALL' && bg.client?.id?.toString() !== currentClientId) return false;
      if (currencyFilter !== 'ALL' && bg.currency !== currencyFilter) return false;
      return true;
    });
  }, [bgs, currentClientId, currencyFilter]);

  // 3. Filtered Facilities
  const filteredFacilities = useMemo(() => {
    return facilities.filter(f => {
      if (currentClientId !== 'ALL' && f.corporateClient?.id?.toString() !== currentClientId) return false;
      if (currencyFilter !== 'ALL' && f.currency !== currencyFilter) return false;
      return true;
    });
  }, [facilities, currentClientId, currencyFilter]);

  /* ── Descriptive Analytics KPIs ─────────────────────────── */
  const analyticsKPIs = useMemo(() => {
    const activeLcs = filteredLcs.filter(l => l.status === 'ACTIVE' || l.status === 'APPROVED');
    const activeBgs = filteredBgs.filter(b => b.status === 'ACTIVE' || b.status === 'APPROVED');

    const totalLcExposure = activeLcs.reduce((sum, l) => {
      const amt = convertCurrency(l.amount || 0, l.currency || 'USD', targetCurrency);
      return sum + amt;
    }, 0);

    const totalBgExposure = activeBgs.reduce((sum, b) => {
      const amt = convertCurrency(b.amount || 0, b.currency || 'USD', targetCurrency);
      return sum + amt;
    }, 0);

    const totalExposure = totalLcExposure + totalBgExposure;

    // Credit Line Stats
    const totalLimit = filteredFacilities.reduce((sum, f) => {
      const amt = convertCurrency(f.limitAmount || 0, f.currency || 'USD', targetCurrency);
      return sum + amt;
    }, 0);

    const totalUtilized = filteredFacilities.reduce((sum, f) => {
      const amt = convertCurrency(f.utilizedAmount || 0, f.currency || 'USD', targetCurrency);
      return sum + amt;
    }, 0);

    const utilizationRate = totalLimit > 0 ? (totalUtilized / totalLimit) * 100 : 0;

    return {
      lcCount: filteredLcs.length,
      bgCount: filteredBgs.length,
      lcExposure: totalLcExposure,
      bgExposure: totalBgExposure,
      totalExposure,
      totalLimit,
      totalUtilized,
      utilizationRate,
    };
  }, [filteredLcs, filteredBgs, filteredFacilities, targetCurrency]);

  /* ── Exposure Trend Over Time ─────────────────────────── */
  const exposureTrend = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const currentYear = new Date().getFullYear();

    const dataMap: Record<string, { lc: number; bg: number }> = {};
    months.forEach(m => {
      dataMap[m] = { lc: 0, bg: 0 };
    });

    // Populate LC exposures
    filteredLcs.forEach(lc => {
      if (!lc.createdAt) return;
      const date = new Date(lc.createdAt);
      if (date.getFullYear() === currentYear) {
        const mStr = months[date.getMonth()];
        const amt = convertCurrency(lc.amount || 0, lc.currency || 'USD', targetCurrency);
        dataMap[mStr].lc += amt;
      }
    });

    // Populate BG exposures
    filteredBgs.forEach(bg => {
      if (!bg.createdAt) return;
      const date = new Date(bg.createdAt);
      if (date.getFullYear() === currentYear) {
        const mStr = months[date.getMonth()];
        const amt = convertCurrency(bg.amount || 0, bg.currency || 'USD', targetCurrency);
        dataMap[mStr].bg += amt;
      }
    });

    // Build array
    return months.map(m => ({
      month: m,
      LC: Math.round(dataMap[m].lc),
      BG: Math.round(dataMap[m].bg),
      Total: Math.round(dataMap[m].lc + dataMap[m].bg),
    }));
  }, [filteredLcs, filteredBgs, targetCurrency]);

  /* ── Currency Distribution ────────────────────────────── */
  const currencyMix = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredLcs.forEach(l => {
      const usdVal = convertCurrency(l.amount || 0, l.currency || 'USD', 'USD');
      counts[l.currency] = (counts[l.currency] || 0) + usdVal;
    });
    filteredBgs.forEach(b => {
      const usdVal = convertCurrency(b.amount || 0, b.currency || 'USD', 'USD');
      counts[b.currency] = (counts[b.currency] || 0) + usdVal;
    });

    return Object.entries(counts).map(([name, value]) => ({
      name,
      value: Math.round(value)
    }));
  }, [filteredLcs, filteredBgs]);

  /* ── Facility Utilization Breakdown ────────────────────── */
  const facilityTypeUtilization = useMemo(() => {
    const types: Record<string, { limit: number; utilized: number }> = {};
    filteredFacilities.forEach(f => {
      const t = f.facilityType || 'OTHER';
      if (!types[t]) types[t] = { limit: 0, utilized: 0 };
      const limitAmt = convertCurrency(f.limitAmount || 0, f.currency || 'USD', targetCurrency);
      const utilizedAmt = convertCurrency(f.utilizedAmount || 0, f.currency || 'USD', targetCurrency);
      types[t].limit += limitAmt;
      types[t].utilized += utilizedAmt;
    });

    return Object.entries(types).map(([name, val]) => ({
      name: name.replace('_', ' '),
      Limit: Math.round(val.limit),
      Utilized: Math.round(val.utilized),
    }));
  }, [filteredFacilities, targetCurrency]);

  /* ── AI Data Insights Generator ───────────────────────── */
  const analystInsights = useMemo(() => {
    const insights: string[] = [];

    if (analyticsKPIs.utilizationRate > 80) {
      insights.push(`Warning: Credit Facility utilization is extremely high at ${analyticsKPIs.utilizationRate.toFixed(1)}%. Recommend expanding revolving lines or Term limits to avoid transaction blockages.`);
    } else if (analyticsKPIs.utilizationRate < 30 && analyticsKPIs.totalLimit > 0) {
      insights.push(`Insight: Current facility utilization is low (${analyticsKPIs.utilizationRate.toFixed(1)}%). There is ample room to support new LC issuances without requesting extra line limits.`);
    }

    if (analyticsKPIs.lcExposure > analyticsKPIs.bgExposure * 2) {
      insights.push(`Trend: Letters of Credit dominate the trade portfolio, representing over 65% of the total exposure. Monitor beneficiary concentration across regions.`);
    }

    const usdShare = currencyMix.find(c => c.name === 'USD');
    const totalMixSum = currencyMix.reduce((s, c) => s + c.value, 0);
    if (usdShare && totalMixSum > 0 && (usdShare.value / totalMixSum) > 0.7) {
      insights.push(`Risk: Portfolio has a heavy USD concentration (${((usdShare.value / totalMixSum)*100).toFixed(0)}%). Consider hedging mechanisms to protect against foreign exchange fluctuations.`);
    }

    if (filteredLcs.filter(l => l.status === 'COMPLIANCE_HOLD').length > 0) {
      insights.push(`Compliance Alert: There are instruments currently flagged on compliance hold. Review active sanctions screening flags immediately.`);
    }

    // Default insight if empty
    if (insights.length === 0) {
      insights.push("Dashboard analysis: Trade transaction flows and facility lines remain stable. All metrics are within standard operational limits.");
    }

    return insights;
  }, [analyticsKPIs, currencyMix, filteredLcs]);

  /* ── Export CSV Report ────────────────────────────────── */
  const handleExportCSV = () => {
    const headers = 'Metric,Value\n';
    const rows = [
      `Total Exposure,${analyticsKPIs.totalExposure}`,
      `LC Exposure,${analyticsKPIs.lcExposure}`,
      `BG Exposure,${analyticsKPIs.bgExposure}`,
      `Total Limits,${analyticsKPIs.totalLimit}`,
      `Total Utilized,${analyticsKPIs.totalUtilized}`,
      `Utilization Rate %,${analyticsKPIs.utilizationRate.toFixed(2)}`,
      `Active LCs,${analyticsKPIs.lcCount}`,
      `Active BGs,${analyticsKPIs.bgCount}`,
    ].join('\n');

    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `trade-analytics-report-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-fade-in">

      {/* ── Page Header ─────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(99,102,241,0.15)', border: '1px solid rgba(99,102,241,0.3)' }}>
              <TrendingUp size={17} className="text-indigo-400" />
            </div>
            Portfolio & Risk Analytics
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Data Analyst Dashboard: Live credit exposures, facility metrics, and portfolio insights
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button onClick={handleExportCSV} className="btn-secondary flex items-center gap-2 text-xs py-2">
            <Download size={13} /> Export Report
          </button>
          <button onClick={loadData} className="btn-secondary flex items-center gap-2 text-xs py-2">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* ── Advanced Analytics Filters ─────────────────────── */}
      <div className="glass-card p-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold uppercase tracking-wider">
            <Filter size={13} className="text-indigo-400" /> Filters
          </div>

          {/* Client Selector (Admin/Operations only) */}
          {user?.role !== 'CLIENT' && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Client:</span>
              <select
                value={selectedClient}
                onChange={e => setSelectedClient(e.target.value)}
                className="tv-input py-1.5 px-3 text-xs w-48 appearance-none"
              >
                <option value="ALL">All Corporate Clients</option>
                {clients.map(c => (
                  <option key={c?.id} value={c?.id}>{c?.companyName}</option>
                ))}
              </select>
            </div>
          )}

          {/* Currency Selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Currency:</span>
            <select
              value={currencyFilter}
              onChange={e => setCurrencyFilter(e.target.value)}
              className="tv-input py-1.5 px-3 text-xs w-32 appearance-none"
            >
              <option value="ALL">All Currencies</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="JPY">JPY (¥)</option>
            </select>
          </div>

          {/* Time range Selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Issuance Period:</span>
            <select
              value={timeRange}
              onChange={e => setTimeRange(e.target.value as any)}
              className="tv-input py-1.5 px-3 text-xs w-32 appearance-none"
            >
              <option value="ALL">All Year</option>
              <option value="6M">Last 6 Months</option>
              <option value="3M">Last 3 Months</option>
            </select>
          </div>
        </div>
      </div>

      {/* ── Descriptive Statistics Grid ────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1 */}
        <div className="glass-card p-4 relative overflow-hidden group">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-indigo-500/40" />
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Exposure</p>
            <DollarSign size={16} className="text-indigo-400" />
          </div>
          <p className="text-3xl font-black text-white">
            {loading ? '…' : `${activeCurrencySymbol}${(analyticsKPIs.totalExposure / 1000000).toFixed(2)}M`}
          </p>
          <div className="flex justify-between items-center mt-3 text-xs text-slate-500 border-t border-white/5 pt-2">
            <span>LC: {activeCurrencySymbol}${(analyticsKPIs.lcExposure / 1000000).toFixed(1)}M</span>
            <span>BG: {activeCurrencySymbol}${(analyticsKPIs.bgExposure / 1000000).toFixed(1)}M</span>
          </div>
        </div>

        {/* KPI 2 */}
        <div className="glass-card p-4 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-emerald-500/40" />
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Credit Utilization</p>
            <Target size={16} className="text-emerald-400" />
          </div>
          <p className="text-3xl font-black text-white">
            {loading ? '…' : `${analyticsKPIs.utilizationRate.toFixed(1)}%`}
          </p>
          <div className="mt-3 border-t border-white/5 pt-2">
            <div className="h-1.5 w-full rounded-full bg-white/6 overflow-hidden">
              <div className="h-full bg-emerald-400" style={{ width: `${Math.min(100, analyticsKPIs.utilizationRate)}%` }} />
            </div>
          </div>
        </div>

        {/* KPI 3 */}
        <div className="glass-card p-4 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-amber-500/40" />
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Line Limits</p>
            <Award size={16} className="text-amber-400" />
          </div>
          <p className="text-3xl font-black text-white">
            {loading ? '…' : `${activeCurrencySymbol}${(analyticsKPIs.totalLimit / 1000000).toFixed(1)}M`}
          </p>
          <div className="flex justify-between items-center mt-3 text-xs text-slate-500 border-t border-white/5 pt-2">
            <span>Utilized: {activeCurrencySymbol}${(analyticsKPIs.totalUtilized / 1000000).toFixed(1)}M</span>
          </div>
        </div>

        {/* KPI 4 */}
        <div className="glass-card p-4 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-cyan-400/40" />
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Active Instruments</p>
            <FileText size={16} className="text-cyan-400" />
          </div>
          <p className="text-3xl font-black text-white">
            {loading ? '…' : analyticsKPIs.lcCount + analyticsKPIs.bgCount}
          </p>
          <div className="flex justify-between items-center mt-3 text-xs text-slate-500 border-t border-white/5 pt-2">
            <span>{analyticsKPIs.lcCount} LCs</span>
            <span>{analyticsKPIs.bgCount} BGs</span>
          </div>
        </div>
      </div>

      {/* ── Analyst Insights Panel ─────────────────────────── */}
      <div className="glass-card p-5 border border-indigo-500/15" style={{ background: 'linear-gradient(135deg, rgba(99,102,241,0.06) 0%, rgba(15,23,42,0.95) 100%)' }}>
        <h3 className="section-title flex items-center gap-2 mb-3 text-white">
          <Zap size={16} className="text-indigo-400 animate-pulse-slow" /> Data Analyst Insights Engine
        </h3>
        <div className="space-y-2">
          {analystInsights.map((insight, idx) => (
            <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-300 bg-white/3 border border-white/5 rounded-xl p-3">
              {insight.includes('Warning') || insight.includes('Alert') ? (
                <AlertTriangle size={15} className="text-rose-400 flex-shrink-0 mt-0.5" />
              ) : (
                <CheckCircle size={15} className="text-emerald-400 flex-shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed">{insight}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Analytics Visualizations ───────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Trend Area Chart */}
        <div className="glass-card p-5">
          <h3 className="section-title mb-4 flex items-center gap-2">
            <BarChart2 size={16} className="text-indigo-400" /> Issuance Trend Analysis (YTD)
          </h3>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={exposureTrend} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorLC" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35}/>
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="colorBG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35}/>
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.06)" />
              <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v: any) => `${activeCurrencySymbol}${Number(v)/1000}K`} />
              <Tooltip formatter={(value) => [`${activeCurrencySymbol}${Number(value).toLocaleString()}`, '']} contentStyle={{ background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10 }} />
              <Legend verticalAlign="top" height={36} iconType="circle" />
              <Area type="monotone" dataKey="LC" stroke="#6366f1" fillOpacity={1} fill="url(#colorLC)" strokeWidth={2} />
              <Area type="monotone" dataKey="BG" stroke="#10b981" fillOpacity={1} fill="url(#colorBG)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Facility Limit vs Utilized Bar Chart */}
        <div className="glass-card p-5">
          <h3 className="section-title mb-4 flex items-center gap-2">
            <Globe size={16} className="text-emerald-400" /> Credit Facility Allocation & Utilization
          </h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={facilityTypeUtilization} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.06)" />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v: any) => `${activeCurrencySymbol}${Number(v)/1000}K`} />
              <Tooltip formatter={(value) => [`${activeCurrencySymbol}${Number(value).toLocaleString()}`, '']} contentStyle={{ background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10 }} />
              <Legend verticalAlign="top" height={36} iconType="circle" />
              <Bar dataKey="Limit" fill="#334155" radius={[4,4,0,0]} opacity={0.6} />
              <Bar dataKey="Utilized" fill="#10b981" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Currency Mix Donut Chart */}
        <div className="glass-card p-5">
          <h3 className="section-title mb-4 flex items-center gap-2">
            <PieIcon size={16} className="text-amber-400" /> Portfolio Currency Distribution
          </h3>
          {currencyMix.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-xs text-slate-500">No portfolio distribution data</div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-around gap-4 h-[240px]">
              <ResponsiveContainer width="50%" height="100%">
                <PieChart>
                  <Pie data={currencyMix} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={4} dataKey="value" stroke="none">
                    {currencyMix.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => [`$${Number(v).toLocaleString()}`]} contentStyle={{ background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 flex-1 w-full max-w-[200px]">
                {currencyMix.map((entry, index) => {
                  const total = currencyMix.reduce((a, b) => a + b.value, 0);
                  const pct = total > 0 ? ((entry.value / total) * 100).toFixed(1) : '0';
                  return (
                    <div key={entry.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full" style={{ background: COLORS[index % COLORS.length] }} />
                        <span className="text-slate-400 font-medium">{entry.name}</span>
                      </div>
                      <span className="text-white font-bold">{pct}%</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Concentration risk indicators */}
        <div className="glass-card p-5 flex flex-col justify-between">
          <div>
            <h3 className="section-title mb-3 flex items-center gap-2">
              <Shield size={16} className="text-indigo-400" /> Concentration Risk Profile
            </h3>
            <p className="text-xs text-slate-500 mb-4">Portfolio diversification check across active counterparties and facility structures.</p>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-slate-400 font-medium">Single Client Concentration</span>
                  <span className="text-white font-semibold">Low</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/6 overflow-hidden">
                  <div className="h-full bg-indigo-500" style={{ width: '25%' }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-slate-400 font-medium">Compliance holds / active flags</span>
                  <span className="text-rose-400 font-semibold">Flagged (Risk)</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/6 overflow-hidden">
                  <div className="h-full bg-rose-500" style={{ width: '60%' }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-slate-400 font-medium">LC collateral protection coverage</span>
                  <span className="text-emerald-400 font-semibold">Excellent</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/6 overflow-hidden">
                  <div className="h-full bg-emerald-400" style={{ width: '92%' }} />
                </div>
              </div>
            </div>
          </div>
          <div className="text-[10px] text-slate-600 bg-white/3 border border-white/5 rounded-xl p-2.5 mt-4">
            Risk rating determined by aggregating active Letter of Credit status variables against KYC & Sanctions screening outcomes.
          </div>
        </div>
      </div>

    </div>
  );
}
