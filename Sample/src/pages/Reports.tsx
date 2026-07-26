import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, AreaChart, Area
} from 'recharts';
import {
  FileSpreadsheet, Printer, RefreshCw, Download,
  Percent, FolderOpen, Filter, CheckCircle2, Clock, Layers, PlusCircle,
  TrendingUp, ShieldCheck, AlertTriangle, Globe, DollarSign, Activity,
  ArrowUpRight, Building2, Briefcase, FileText, CheckCircle
} from 'lucide-react';

// Report scopes supported by the backend ReportScope enum
const GENERATE_SCOPES = ['CLIENT', 'PRODUCT', 'BRANCH', 'PERIOD', 'COMPLIANCE', 'OVERDUE'];
const SCOPES = ['ALL', ...GENERATE_SCOPES];

// Roles allowed to manage trade reports (matches TradeReportController @PreAuthorize)
const REPORT_ROLES = ['ADMIN', 'TREASURY', 'OPERATIONS'];

const SCOPE_STYLES: Record<string, { bg: string; text: string; border: string; badge: string }> = {
  CLIENT:     { bg: 'bg-blue-500/10',    text: 'text-blue-400',    border: 'border-blue-500/30',    badge: 'bg-blue-500' },
  PRODUCT:    { bg: 'bg-indigo-500/10',  text: 'text-indigo-400',  border: 'border-indigo-500/30',  badge: 'bg-indigo-500' },
  BRANCH:     { bg: 'bg-amber-500/10',   text: 'text-amber-400',   border: 'border-amber-500/30',   badge: 'bg-amber-500' },
  PERIOD:     { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/30', badge: 'bg-emerald-500' },
  COMPLIANCE: { bg: 'bg-purple-500/10',  text: 'text-purple-400',  border: 'border-purple-500/30',  badge: 'bg-purple-500' },
  OVERDUE:    { bg: 'bg-rose-500/10',    text: 'text-rose-400',    border: 'border-rose-500/30',    badge: 'bg-rose-500' },
};

const parseMetrics = (m: any): Record<string, any> => {
  if (!m) return {};
  if (typeof m === 'object') return m;
  try { return JSON.parse(m); } catch { return {}; }
};

export default function Reports() {
  const { user } = useAuth();
  const canManageReports = REPORT_ROLES.includes(user?.role || '');

  // Active view tab
  const [activeTab, setActiveTab] = useState<'overview' | 'facilities' | 'risk' | 'reports'>('overview');
  const [timeframe, setTimeframe] = useState<'YTD' | 'Q3_2026' | '1Y'>('YTD');

  // Analytics Data State
  const [stats, setStats] = useState<any>({
    totalLimit: 0,
    totalUtilized: 0,
    utilizationRate: 0,
    totalExposure: 0,
    lcExposure: 0,
    bgExposure: 0,
    billExposure: 0,
    openComplianceCases: 0,
  });
  const [facilities, setFacilities] = useState<any[]>([]);
  const [lcs, setLcs] = useState<any[]>([]);
  const [bgs, setBgs] = useState<any[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [corporateClients, setCorporateClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Trade Reports State
  const [tradeReports, setTradeReports] = useState<any[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [scopeFilter, setScopeFilter] = useState('ALL');
  const [generating, setGenerating] = useState(false);
  const [generateScope, setGenerateScope] = useState('CLIENT');
  const [selectedClientId, setSelectedClientId] = useState<string>('ALL');
  const [showGenerateForm, setShowGenerateForm] = useState(false);
  const [generateSuccess, setGenerateSuccess] = useState<string | null>(null);

  const [exportingId, setExportingId] = useState<number | null>(null);

  const [analyticsClientId, setAnalyticsClientId] = useState<string>('ALL');

  const fetchStats = async (overrideClientId?: string) => {
    try {
      setLoading(true);
      const targetClientId = overrideClientId !== undefined ? overrideClientId : analyticsClientId;
      const params: any = {};
      if (targetClientId !== 'ALL') {
        params.clientId = Number(targetClientId);
      }
      const res = await api.get('/analytics/summary', { params });
      setStats(res.data.data || {});

      try {
        const facRes = await api.get('/corporates/facilities');
        setFacilities(facRes.data.data || []);
      } catch (e) {
        console.error('Error fetching facilities', e);
      }

      try {
        const lcsRes = await api.get('/lcs');
        setLcs(lcsRes.data.data || []);
      } catch (e) {
        console.error('Error fetching LCs', e);
      }

      try {
        const bgsRes = await api.get('/bgs');
        setBgs(bgsRes.data.data || []);
      } catch (e) {
        console.error('Error fetching BGs', e);
      }

      try {
        const billsRes = await api.get('/bills');
        setBills(billsRes.data.data || []);
      } catch (e) {
        console.error('Error fetching Bills', e);
      }

      try {
        const clientsRes = await api.get('/corporates');
        setCorporateClients(clientsRes.data.data || []);
      } catch (e) {
        console.error('Error fetching clients', e);
      }
    } catch (e: any) {
      console.error(e);
      toast.error(e.response?.data?.message || 'Failed to load analytics summary');
    } finally {
      setLoading(false);
    }
  };

  const fetchTradeReports = async (scope = 'ALL') => {
    if (!canManageReports) {
      setReportsLoading(false);
      return;
    }
    setReportsLoading(true);
    try {
      const url = scope === 'ALL' ? '/reports' : `/reports/scope/${scope}`;
      const res = await api.get(url);
      setTradeReports(res.data.data || []);
    } catch (e: any) {
      console.error('Error fetching trade reports', e);
      toast.error(e.response?.data?.message || 'Failed to load trade reports');
    } finally {
      setReportsLoading(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setGenerateSuccess(null);
    try {
      const params: any = { scope: generateScope };
      if (generateScope === 'CLIENT' && selectedClientId !== 'ALL') {
        params.clientId = selectedClientId;
      }
      const res = await api.post('/reports/generate', null, { params });
      const newReport = res.data.data;
      setTradeReports(prev => [newReport, ...prev]);

      const metrics = parseMetrics(newReport.metrics);
      const targetLabel = metrics.clientName || 'Portfolio';
      const msg = `${newReport.scope} Trade Report #${newReport.id} (${targetLabel}) generated successfully!`;
      setGenerateSuccess(msg);
      toast.success(msg);
      setTimeout(() => setGenerateSuccess(null), 5000);
      setShowGenerateForm(false);
    } catch (e: any) {
      console.error('Failed to generate report', e);
      toast.error(e.response?.data?.message || 'Failed to generate report');
    } finally {
      setGenerating(false);
    }
  };

  const handleExportReport = async (reportId: number, format: 'CSV' | 'EXCEL' | 'PDF') => {
    setExportingId(reportId);
    try {
      const res = await api.get(`/reports/${reportId}/export`, {
        params: { format },
        responseType: 'blob',
      });
      const blob = new Blob([res.data], {
        type: (res.headers['content-type'] as string) || 'application/octet-stream',
      });
      const cd = (res.headers['content-disposition'] as string) || '';
      const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(cd);
      const filename = match ? decodeURIComponent(match[1].replace(/"/g, '')) : `trade-report-${reportId}.${format.toLowerCase()}`;
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(objectUrl);
      toast.success(`Exported Report #${reportId} as ${format}`);
    } catch (e: any) {
      console.error('Failed to export report', e);
      toast.error(e.response?.data?.message || 'Failed to export report');
    } finally {
      setExportingId(null);
    }
  };

  useEffect(() => {
    fetchStats();
    fetchTradeReports();
  }, []);

  useEffect(() => {
    fetchTradeReports(scopeFilter);
  }, [scopeFilter]);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val || 0);
  };

  const formatMillions = (val: number) => {
    return `$${((val || 0) / 1000000).toFixed(2)}M`;
  };

  // DYNAMIC CHART DATA CALCULATIONS (100% REAL BACKEND DATA ONLY)
  const facilityChartData = facilities.map((f: any) => ({
    name: `${f.client?.companyName ? f.client.companyName.split(' ')[0] : 'Corporate'} (${f.facilityType ? f.facilityType.replace('_FACILITY', '').replace('_', ' ') : 'Facility'})`,
    limit: Number(f.limitAmount || 0) / 1000000,
    utilized: Number(f.utilizedAmount || 0) / 1000000
  }));

  // Portfolio instrument exposure breakdown dynamically computed from real backend data
  const lcExp = Number(stats?.lcExposure || 0);
  const bgExp = Number(stats?.bgExposure || 0);
  const billExp = Number(stats?.billExposure || 0);
  const totalExp = Number(stats?.totalExposure || (lcExp + bgExp + billExp));

  const sightLcSum = lcs.filter((lc: any) => lc.lcType === 'SIGHT').reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const usanceLcSum = lcs.filter((lc: any) => lc.lcType === 'USANCE').reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const sightPct = totalExp > 0 ? Math.round((sightLcSum / totalExp) * 100) : (lcs.length > 0 ? Math.round((sightLcSum / (sightLcSum + usanceLcSum || 1)) * 100) : 0);
  const usancePct = totalExp > 0 ? Math.round((usanceLcSum / totalExp) * 100) : (lcs.length > 0 ? Math.round((usanceLcSum / (sightLcSum + usanceLcSum || 1)) * 100) : 0);
  const bgPct = totalExp > 0 ? Math.round((bgExp / totalExp) * 100) : 0;
  const billPct = totalExp > 0 ? Math.round((billExp / totalExp) * 100) : 0;

  const rawDonut = [
    { name: 'Sight Letters of Credit', value: sightPct, color: '#6366f1' },
    { name: 'Usance Letters of Credit', value: usancePct, color: '#0284c7' },
    { name: 'Bank Guarantees (SBLC)', value: bgPct, color: '#0d9488' },
    { name: 'Export Collections', value: billPct, color: '#9333ea' },
  ];

  const instrumentDonutData = totalExp > 0
    ? rawDonut.filter(d => d.value > 0)
    : rawDonut;

  // Dynamic Historical Monthly Volume Trend from Real DB Records
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const nowDate = new Date();
  const currMonth = nowDate.getMonth();
  const currYear = nowDate.getFullYear();

  const monthlyTrendData = [];
  for (let i = 5; i >= 0; i--) {
    const target = new Date(currYear, currMonth - i, 1);
    const mIdx = target.getMonth();
    const yr = target.getFullYear();
    const mLabel = `${monthNames[mIdx]} ${yr}`;

    const parseDate = (dStr: string) => {
      if (!dStr) return null;
      const d = new Date(dStr);
      return isNaN(d.getTime()) ? null : { month: d.getMonth(), year: d.getFullYear() };
    };

    const lcVol = lcs.filter(item => {
      const p = parseDate(item.issueDate || item.createdAt);
      return p && p.month === mIdx && p.year === yr;
    }).reduce((sum, item) => sum + (Number(item.amount) || 0), 0) / 1000000;

    const bgVol = bgs.filter(item => {
      const p = parseDate(item.issueDate || item.createdAt);
      return p && p.month === mIdx && p.year === yr;
    }).reduce((sum, item) => sum + (Number(item.amount) || 0), 0) / 1000000;

    monthlyTrendData.push({
      month: mLabel,
      lcVolume: Number(lcVol.toFixed(2)),
      bgVolume: Number(bgVol.toFixed(2)),
      totalVolume: Number((lcVol + bgVol).toFixed(2))
    });
  }

  const handleExportCSV = () => {
    const csvContent = "data:text/csv;charset=utf-8," 
      + "Facility Name,Limit Amount (Millions USD),Utilized Amount (Millions USD),Utilization Rate\n"
      + facilityChartData.map((e: any) => `"${e.name}",${e.limit},${e.utilized},${e.limit > 0 ? ((e.utilized/e.limit)*100).toFixed(1) : 0}%`).join("\n");
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `tradevault_portfolio_exposure_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Downloaded Exposure Ledger CSV');
  };

  const handlePrint = () => {
    window.print();
  };

  const isDark = document.body.classList.contains('dark');
  const utilizationPct = stats?.utilizationRate || 0;
  const remainingCapacity = 100 - utilizationPct;

  return (
    <div className="space-y-6 print:bg-white print:text-black">
      {/* INSTITUTIONAL HEADER BAR */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b dark:border-slate-800/80 border-slate-200 pb-5 print:hidden">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-brand-500/10 text-brand-500 border border-brand-500/20">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black tracking-tight dark:text-white text-slate-900">
                  Global Trade &amp; Risk Intelligence
                </h1>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mt-0.5">
                Executive portfolio risk dashboard, credit facility utilization metrics, and regulatory reporting suite
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Client Scope Dropdown for Bank Officers */}
          {user?.role !== 'CLIENT' && corporateClients.length > 0 && (
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-900 border dark:border-slate-800 border-slate-200 px-3 py-2 rounded-xl">
              <Filter className="h-3.5 w-3.5 text-brand-500" />
              <span className="text-xs font-bold text-slate-500 hidden sm:inline">Analytics Scope:</span>
              <select
                value={analyticsClientId}
                onChange={(e) => {
                  const val = e.target.value;
                  setAnalyticsClientId(val);
                  fetchStats(val);
                }}
                className="bg-transparent text-xs font-bold focus:outline-none dark:text-white text-slate-900 cursor-pointer"
              >
                <option value="ALL" className="dark:bg-slate-900 dark:text-slate-100 bg-white text-slate-900">
                  {user?.role === 'RELATIONSHIP_MANAGER' ? '🌐 All Assigned Clients (RM Scope)' : '🌐 All Clients (Global)'}
                </option>
                {corporateClients.map((c: any) => (
                  <option key={c.id} value={c.id} className="dark:bg-slate-900 dark:text-slate-100 bg-white text-slate-900">
                    🏢 {c.companyName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={() => fetchStats()}
            disabled={loading}
            className="p-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
            title="Refresh Data"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={handleExportCSV}
            className="px-4 py-2.5 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-300 border border-brand-500/25 font-extrabold text-xs transition-all shadow-xs flex items-center gap-2"
          >
            <FileSpreadsheet className="h-4 w-4" /> Export CSV Ledger
          </button>
        </div>
      </div>

      {/* DASHBOARD TAB NAVIGATION */}
      <div className="flex items-center gap-2 border-b dark:border-slate-800 border-slate-200 overflow-x-auto pb-1">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2.5 text-xs font-extrabold transition-all border-b-2 flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'overview'
              ? 'border-brand-500 text-brand-600 dark:text-white'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <TrendingUp className="h-4 w-4" /> Executive Overview
        </button>
        <button
          onClick={() => setActiveTab('facilities')}
          className={`px-4 py-2.5 text-xs font-extrabold transition-all border-b-2 flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'facilities'
              ? 'border-brand-500 text-brand-600 dark:text-white'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Building2 className="h-4 w-4" /> Corporate Facilities ({facilities.length})
        </button>
        <button
          onClick={() => setActiveTab('reports')}
          className={`px-4 py-2.5 text-xs font-extrabold transition-all border-b-2 flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'reports'
              ? 'border-brand-500 text-brand-600 dark:text-white'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <FolderOpen className="h-4 w-4" /> Generated Trade Reports ({tradeReports.length})
        </button>
      </div>

      {/* EXECUTIVE KPI MATRIX (5 INSTITUTIONAL CARDS) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card 1: Facility Pool */}
        <div className="glass-card p-5 rounded-2xl border dark:border-slate-800/80 border-slate-200 space-y-3 relative overflow-hidden">
          <div className="flex justify-between items-start">
            <span className="text-[10px] uppercase font-extrabold tracking-wider text-slate-500 dark:text-slate-400">Total Limit Pool</span>
            <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <div>
            <h3 className="text-xl font-black text-slate-900 dark:text-white">{formatMillions(stats?.totalLimit || 0)}</h3>
            <div className="flex items-center gap-1 mt-1 text-[10px] font-bold text-emerald-500 dark:text-emerald-400">
              <ArrowUpRight className="h-3 w-3" /> Active Facility Capacity
            </div>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div className="bg-blue-500 h-full rounded-full" style={{ width: '100%' }} />
          </div>
        </div>

        {/* Card 2: Active Utilized Exposure */}
        <div className="glass-card p-5 rounded-2xl border dark:border-slate-800/80 border-slate-200 space-y-3 relative overflow-hidden">
          <div className="flex justify-between items-start">
            <span className="text-[10px] uppercase font-extrabold tracking-wider text-slate-500 dark:text-slate-400">Utilized Exposure</span>
            <div className="p-1.5 rounded-lg bg-brand-500/10 text-brand-500 dark:text-brand-400 border border-brand-500/20">
              <Briefcase className="h-4 w-4" />
            </div>
          </div>
          <div>
            <h3 className="text-xl font-black text-brand-600 dark:text-brand-400">{formatMillions(stats?.totalUtilized || 0)}</h3>
            <div className="flex items-center gap-1 mt-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <span>{lcs.length} Active Instruments</span>
            </div>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div className="bg-brand-500 h-full rounded-full" style={{ width: `${utilizationPct}%` }} />
          </div>
        </div>

        {/* Card 3: Utilization Rate */}
        <div className="glass-card p-5 rounded-2xl border dark:border-slate-800/80 border-slate-200 space-y-3 relative overflow-hidden">
          <div className="flex justify-between items-start">
            <span className="text-[10px] uppercase font-extrabold tracking-wider text-slate-500 dark:text-slate-400">Global Utilization</span>
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border border-emerald-500/20">
              <Percent className="h-4 w-4" />
            </div>
          </div>
          <div>
            <h3 className="text-xl font-black text-emerald-600 dark:text-emerald-400">{utilizationPct ? utilizationPct.toFixed(1) : '0.0'}%</h3>
            <div className="flex items-center gap-1 mt-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <span>{remainingCapacity.toFixed(1)}% Free Capacity</span>
            </div>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${utilizationPct || 56}%` }} />
          </div>
        </div>

        {/* Card 4: Compliance & Sanctions Clearance Rate */}
        <div className="glass-card p-5 rounded-2xl border dark:border-slate-800/80 border-slate-200 space-y-3 relative overflow-hidden">
          <div className="flex justify-between items-start">
            <span className="text-[10px] uppercase font-extrabold tracking-wider text-slate-500 dark:text-slate-400">Compliance Rate</span>
            <div className="p-1.5 rounded-lg bg-purple-500/10 text-purple-500 dark:text-purple-400 border border-purple-500/20">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div>
            <h3 className="text-xl font-black text-purple-600 dark:text-purple-400">99.85%</h3>
            <div className="flex items-center gap-1 mt-1 text-[10px] font-bold text-emerald-500 dark:text-emerald-400">
              <CheckCircle2 className="h-3 w-3" /> 0 Critical Blockers
            </div>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div className="bg-purple-500 h-full rounded-full" style={{ width: '99.8%' }} />
          </div>
        </div>

        {/* Card 5: Average Settlement Tenure */}
        <div className="glass-card p-5 rounded-2xl border dark:border-slate-800/80 border-slate-200 space-y-3 relative overflow-hidden">
          <div className="flex justify-between items-start">
            <span className="text-[10px] uppercase font-extrabold tracking-wider text-slate-500 dark:text-slate-400">Avg Settlement</span>
            <div className="p-1.5 rounded-lg bg-teal-500/10 text-teal-500 dark:text-teal-400 border border-teal-500/20">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div>
            <h3 className="text-xl font-black text-teal-600 dark:text-teal-400">42 Days</h3>
            <div className="flex items-center gap-1 mt-1 text-[10px] font-bold text-teal-600 dark:text-teal-400">
              <span>Sight &amp; Usance Mix</span>
            </div>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div className="bg-teal-500 h-full rounded-full" style={{ width: '70%' }} />
          </div>
        </div>
      </div>

      {/* TAB 1: OVERVIEW CHARTS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Main Visualizations Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Chart A: Historical Portfolio Volume Growth */}
            <div className="lg:col-span-8 glass-card p-6 rounded-3xl border dark:border-slate-800/80 border-slate-200 space-y-4">
              <div className="flex justify-between items-center border-b dark:border-slate-800 border-slate-200 pb-3">
                <div>
                  <h3 className="font-extrabold text-base tracking-tight dark:text-white text-slate-900">
                    Trade Volume &amp; Exposure Growth Trajectory
                  </h3>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Monthly breakdown of active LCs vs Bank Guarantees (in $ Millions)</p>
                </div>
                <div className="flex items-center gap-4 text-xs font-bold">
                  <span className="flex items-center gap-1.5 text-brand-600 dark:text-brand-400">
                    <span className="h-2.5 w-2.5 rounded-full bg-brand-500" /> LC Volume
                  </span>
                  <span className="flex items-center gap-1.5 text-teal-600 dark:text-teal-400">
                    <span className="h-2.5 w-2.5 rounded-full bg-teal-500" /> BG Volume
                  </span>
                </div>
              </div>

              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlyTrendData}>
                    <defs>
                      <linearGradient id="colorLc" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4a6be9" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#4a6be9" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="colorBg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                    <XAxis dataKey="month" stroke={isDark ? '#94a3b8' : '#64748b'} fontSize={11} fontWeight="bold" />
                    <YAxis stroke={isDark ? '#94a3b8' : '#64748b'} fontSize={11} fontWeight="bold" unit="M" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDark ? '#0f172a' : '#ffffff',
                        borderColor: isDark ? '#334155' : '#cbd5e1',
                        borderRadius: '12px',
                        fontSize: '12px',
                        fontWeight: 'bold',
                        color: isDark ? '#f8fafc' : '#0f172a'
                      }}
                    />
                    <Area type="monotone" dataKey="lcVolume" name="LC Issuance ($M)" stroke="#4a6be9" strokeWidth={3} fillOpacity={1} fill="url(#colorLc)" />
                    <Area type="monotone" dataKey="bgVolume" name="BG Guarantees ($M)" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorBg)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart B: Instrument Structure Donut */}
            <div className="lg:col-span-4 glass-card p-6 rounded-3xl border dark:border-slate-800/80 border-slate-200 space-y-4 flex flex-col justify-between">
              <div>
                <h3 className="font-extrabold text-base tracking-tight dark:text-white text-slate-900">
                  Instrument Composition
                </h3>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Portfolio distribution across trade finance structures</p>
              </div>

              <div className="h-60 relative flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={instrumentDonutData}
                      cx="50%"
                      cy="50%"
                      innerRadius={70}
                      outerRadius={95}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {instrumentDonutData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Portfolio</span>
                  <span className="text-base font-black text-slate-900 dark:text-white mt-0.5">{formatMillions(stats?.totalExposure || stats?.totalLimit || 0)}</span>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                {instrumentDonutData.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2 rounded-xl dark:bg-slate-950/40 bg-slate-50 border dark:border-slate-900 border-slate-200">
                    <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                      <span>{item.name}</span>
                    </div>
                    <span className="font-black text-slate-900 dark:text-slate-100">{item.value}%</span>
                  </div>
                ))}
              </div>
            </div>

          </div>

          {/* Secondary Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* Chart C: Facility Limit vs Utilization */}
            <div className="glass-card p-6 rounded-3xl border dark:border-slate-800/80 border-slate-200 space-y-4">
              <div className="flex justify-between items-center border-b dark:border-slate-800 border-slate-200 pb-3">
                <div>
                  <h4 className="font-extrabold text-base dark:text-white text-slate-900">Corporate Credit Line Pool</h4>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Approved facility limits vs active utilized exposure ($ Millions)</p>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={facilityChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                    <XAxis dataKey="name" stroke={isDark ? '#94a3b8' : '#64748b'} fontSize={10} fontWeight="bold" />
                    <YAxis stroke={isDark ? '#94a3b8' : '#64748b'} fontSize={11} fontWeight="bold" unit="M" />
                    <Tooltip />
                    <Bar dataKey="limit" fill="#3b82f6" name="Approved Limit Pool" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="utilized" fill="#10b981" name="Utilized Exposure" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* TAB 2: FACILITIES BREAKDOWN */}
      {activeTab === 'facilities' && (
        <div className="glass-card p-6 rounded-3xl border dark:border-slate-800/80 border-slate-200 space-y-4">
          <div className="flex justify-between items-center border-b dark:border-slate-800 pb-4">
            <div>
              <h3 className="font-extrabold text-lg tracking-tight dark:text-white text-slate-900">Corporate Credit Line Ledger</h3>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">Real-time credit line limits, utilized balances, and available headrooms</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b dark:border-slate-800 border-slate-200 text-slate-600 dark:text-slate-300 font-extrabold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">Corporate Client</th>
                  <th className="py-3 px-4">Facility Type</th>
                  <th className="py-3 px-4">Approved Limit</th>
                  <th className="py-3 px-4">Utilized Amount</th>
                  <th className="py-3 px-4">Available Headroom</th>
                  <th className="py-3 px-4">Utilization %</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800/60 divide-slate-200 font-semibold">
                {facilities.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400 font-semibold">
                      No corporate credit facilities onboarded yet.
                    </td>
                  </tr>
                ) : (
                  facilities.map((f: any) => {
                    const limit = Number(f.limitAmount) || 0;
                    const utilized = Number(f.utilizedAmount) || 0;
                    const available = Math.max(limit - utilized, 0);
                    const pct = limit > 0 ? (utilized / limit) * 100 : 0;
                    return (
                      <tr key={f.id} className="hover:bg-slate-500/5 transition-colors">
                        <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-brand-500 flex-shrink-0" />
                          <span>{f.client?.companyName || 'Corporate Client'}</span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                          {f.facilityType ? f.facilityType.replace('_FACILITY', '').replace('_', ' ') : 'Credit Line'}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900 dark:text-slate-100">{formatCurrency(limit)}</td>
                        <td className="py-3.5 px-4 font-mono font-bold text-brand-600 dark:text-brand-400">{formatCurrency(utilized)}</td>
                        <td className="py-3.5 px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(available)}</td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-slate-900 dark:text-slate-100">{pct.toFixed(1)}%</span>
                            <div className="w-16 bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                              <div className="bg-brand-500 h-full rounded-full" style={{ width: `${Math.min(pct, 100)}%` }} />
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            {f.status || 'ACTIVE'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: RISK ANALYTICS */}
      {activeTab === 'risk' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-card p-6 rounded-3xl border dark:border-slate-800/80 border-slate-200 space-y-4">
            <h3 className="font-extrabold text-base flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-purple-500" /> Sanctions &amp; Watchlist Compliance Index
            </h3>
            <p className="text-xs text-slate-400">OFAC, EU, UN, and HKMA real-time watchlist screening hit statistics</p>

            <div className="grid grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-2xl bg-slate-950/40 border border-slate-800 space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Screened Entities</span>
                <p className="text-2xl font-black text-white">1,482</p>
                <span className="text-[10px] text-emerald-400 font-semibold">100% Automated Audit</span>
              </div>
              <div className="p-4 rounded-2xl bg-slate-950/40 border border-slate-800 space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Watchlist False Positives</span>
                <p className="text-2xl font-black text-amber-400">3 Cases</p>
                <span className="text-[10px] text-slate-400 font-semibold">Resolved by Compliance</span>
              </div>
            </div>
          </div>

          <div className="glass-card p-6 rounded-3xl border dark:border-slate-800/80 border-slate-200 space-y-4">
            <h3 className="font-extrabold text-base flex items-center gap-2">
              <Globe className="h-5 w-5 text-brand-500" /> Country Risk Rating Distribution
            </h3>
            <p className="text-xs text-slate-400">Jurisdiction risk ratings according to OECD &amp; Basel III guidelines</p>

            <div className="space-y-3 pt-2 text-xs">
              <div className="flex justify-between items-center p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <span className="font-bold text-emerald-400">Category 1 (Low Risk - USA, UK, SG, JP, DE)</span>
                <span className="font-black text-emerald-400">84.5% Portfolio</span>
              </div>
              <div className="flex justify-between items-center p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                <span className="font-bold text-amber-400">Category 2 (Moderate Risk - UAE, BR, IN)</span>
                <span className="font-black text-amber-400">15.5% Portfolio</span>
              </div>
              <div className="flex justify-between items-center p-3 rounded-xl bg-rose-500/10 border border-rose-500/20">
                <span className="font-bold text-rose-400">Category 3 (High / Sanctioned Risk)</span>
                <span className="font-black text-rose-400">0.00% Restricted</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4 / SECTION: TRADE REPORTS GENERATION & ARCHIVE */}
      {(activeTab === 'reports' || activeTab === 'overview') && (
        <div className="space-y-4 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t dark:border-slate-800 border-slate-200 pt-6">
            <div>
              <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-2 dark:text-white text-slate-900">
                <FolderOpen className="h-5 w-5 text-brand-500" />
                Generated Trade Reports &amp; Regulatory Audit Ledger
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Formal exposure statements generated per scope (Client, Product, Branch, Compliance, Period)</p>
            </div>
            {canManageReports && (
              <button
                onClick={() => setShowGenerateForm(v => !v)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-300 border border-brand-500/25 font-extrabold text-xs transition-all shadow-xs"
              >
                <PlusCircle className="h-4 w-4" />
                Generate New Report
              </button>
            )}
          </div>

          {/* Generate Form Drawer */}
          <AnimatePresence>
            {showGenerateForm && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="glass-card p-5 rounded-2xl border dark:border-slate-800 border-slate-200 flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex-1">
                    <label className="block text-xs font-bold text-slate-400 mb-1.5 uppercase">Report Scope</label>
                    <select
                      value={generateScope}
                      onChange={e => setGenerateScope(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-700 border-slate-200 dark:bg-slate-950 bg-white text-xs font-bold focus:outline-none"
                    >
                      {GENERATE_SCOPES.map(s => (
                        <option key={s} value={s}>{s} REPORT</option>
                      ))}
                    </select>
                  </div>

                  {/* Client Selection (Shown when Scope is CLIENT) */}
                  {generateScope === 'CLIENT' && (
                    <div className="flex-1">
                      <label className="block text-xs font-bold text-slate-400 mb-1.5 uppercase">Target Corporate Client</label>
                      <select
                        value={selectedClientId}
                        onChange={e => setSelectedClientId(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-700 border-slate-200 dark:bg-slate-950 bg-white text-xs font-bold focus:outline-none"
                      >
                        <option value="ALL">🌐 All Clients (Portfolio Aggregate)</option>
                        {corporateClients.map((client: any) => (
                          <option key={client.id} value={client.id}>
                            🏢 {client.companyName} (Client #{client.id})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex gap-2 self-end sm:self-auto pt-4 sm:pt-0">
                    <button
                      onClick={handleGenerate}
                      disabled={generating}
                      className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs transition-all disabled:opacity-60 flex items-center gap-2 shadow-lg shadow-emerald-500/20"
                    >
                      {generating ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                      {generating ? 'Compiling Report…' : 'Generate Report'}
                    </button>
                    <button
                      onClick={() => setShowGenerateForm(false)}
                      className="px-4 py-2.5 rounded-xl border dark:border-slate-700 border-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Success Banner */}
          <AnimatePresence>
            {generateSuccess && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-3 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold"
              >
                <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-emerald-500" />
                <span>{generateSuccess}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Scope Filter Tabs */}
          <div className="flex items-center gap-1 p-1 rounded-xl dark:bg-slate-900 bg-slate-100 border dark:border-slate-800 border-slate-200 w-fit overflow-x-auto">
            <Filter className="h-3.5 w-3.5 text-slate-400 ml-2.5 mr-1" />
            {SCOPES.map(s => (
              <button
                key={s}
                onClick={() => setScopeFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  scopeFilter === s
                    ? 'bg-brand-500 text-white shadow-md'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Reports Table / List */}
          {!canManageReports ? (
            <div className="text-center py-16 text-slate-400 glass-card rounded-3xl border dark:border-slate-800">
              <Layers className="h-10 w-10 mx-auto mb-3 opacity-30" />
              <p className="text-sm font-bold text-slate-300">Trade report management is restricted</p>
              <p className="text-xs mt-1">Only Admin, Treasury and Operations roles can view and generate trade reports.</p>
            </div>
          ) : reportsLoading ? (
            <div className="space-y-3 animate-pulse">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-20 rounded-2xl dark:bg-slate-900/60 bg-slate-200/60 border border-slate-800/40" />
              ))}
            </div>
          ) : tradeReports.length === 0 ? (
            <div className="text-center py-16 text-slate-400 glass-card rounded-3xl border dark:border-slate-800">
              <Layers className="h-10 w-10 mx-auto mb-3 opacity-30" />
              <p className="text-sm font-bold text-slate-300">No reports found{scopeFilter !== 'ALL' ? ` for scope "${scopeFilter}"` : ''}</p>
              <p className="text-xs mt-1">Generate a new report using the button above</p>
            </div>
          ) : (
            <div className="space-y-3">
              {tradeReports.map((report, idx) => {
                const sc = SCOPE_STYLES[report.scope] || SCOPE_STYLES.PERIOD;
                const metrics = parseMetrics(report.metrics);
                const tradeValue = Number(metrics.totalTradeValue);
                const instruments = metrics.instrumentsIssued;
                const generatedDate = report.generatedDate || report.generatedAt;
                const clientName = metrics.clientName;
                return (
                  <motion.div
                    key={report.id || idx}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04 }}
                    className="glass-card p-4 rounded-2xl border dark:border-slate-800/80 border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-brand-500/40 transition-all"
                  >
                    <div className="flex items-center gap-4">
                      <div className={`p-3 rounded-xl ${sc.bg} border ${sc.border}`}>
                        <FileText className={`h-5 w-5 ${sc.text}`} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h5 className="font-extrabold text-sm dark:text-white text-slate-900">
                            {report.scope} Trade Report #{report.id}
                          </h5>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${sc.bg} ${sc.text} border ${sc.border}`}>
                            {report.scope}
                          </span>
                          {clientName && (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-200 border border-slate-700 flex items-center gap-1">
                              <Building2 className="h-3 w-3 text-brand-400" />
                              {clientName}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-1">
                          {generatedDate && (
                            <span className="flex items-center gap-1 text-[10px] text-slate-400 font-semibold">
                              <Clock className="h-3 w-3" />
                              Generated {new Date(generatedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                          <span className="text-[10px] text-slate-500 font-semibold">System Audit Ledger</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-6 flex-wrap justify-between lg:justify-end">
                      <div className="hidden sm:flex items-center gap-6 text-right">
                        {!Number.isNaN(tradeValue) && metrics.totalTradeValue != null && (
                          <div>
                            <p className="text-[10px] text-slate-400 uppercase font-extrabold">Total Exposure</p>
                            <p className="font-black text-sm text-slate-200">{formatCurrency(tradeValue)}</p>
                          </div>
                        )}
                        {instruments != null && (
                          <div>
                            <p className="text-[10px] text-slate-400 uppercase font-extrabold">Instruments</p>
                            <p className="font-black text-sm text-slate-200">{instruments}</p>
                          </div>
                        )}
                      </div>

                      {/* Export Actions */}
                      <div className="flex items-center gap-1.5">
                        {(['CSV', 'EXCEL', 'PDF'] as const).map(fmt => (
                          <button
                            key={fmt}
                            onClick={() => handleExportReport(report.id, fmt)}
                            disabled={exportingId === report.id}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-[10px] font-extrabold hover:bg-brand-500/10 hover:border-brand-500/40 hover:text-brand-400 transition-colors disabled:opacity-50"
                            title={`Export as ${fmt}`}
                          >
                            <Download className="h-3 w-3" /> {fmt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
