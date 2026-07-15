import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';
import {
  FileSpreadsheet, Printer, RefreshCw, Download,
  Percent, FolderOpen, Filter, CheckCircle, Clock, Layers, PlusCircle
} from 'lucide-react';

// Report scopes supported by the backend ReportScope enum
const GENERATE_SCOPES = ['CLIENT', 'PRODUCT', 'BRANCH', 'PERIOD', 'COMPLIANCE', 'OVERDUE'];
const SCOPES = ['ALL', ...GENERATE_SCOPES];

// Roles allowed to manage trade reports (matches TradeReportController @PreAuthorize)
const REPORT_ROLES = ['ADMIN', 'TREASURY', 'OPERATIONS'];

const SCOPE_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  CLIENT:     { bg: 'bg-blue-500/10',    text: 'text-blue-400',    border: 'border-blue-500/30'    },
  PRODUCT:    { bg: 'bg-purple-500/10',  text: 'text-purple-400',  border: 'border-purple-500/30'  },
  BRANCH:     { bg: 'bg-amber-500/10',   text: 'text-amber-400',   border: 'border-amber-500/30'   },
  PERIOD:     { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/30' },
  COMPLIANCE: { bg: 'bg-rose-500/10',    text: 'text-rose-400',    border: 'border-rose-500/30'    },
  OVERDUE:    { bg: 'bg-red-500/10',     text: 'text-red-400',     border: 'border-red-500/30'     },
};

// Report.metrics is a JSON string produced by the backend; parse it defensively.
const parseMetrics = (m: any): Record<string, any> => {
  if (!m) return {};
  if (typeof m === 'object') return m;
  try { return JSON.parse(m); } catch { return {}; }
};

export default function Reports() {
  const { user } = useAuth();
  const canManageReports = REPORT_ROLES.includes(user?.role || '');

  // Analytics Data State
  const [stats, setStats] = useState<any>({
    totalLimit: 0,
    totalUtilized: 0,
    utilizationRate: 0
  });
  const [facilities, setFacilities] = useState<any[]>([]);
  const [lcs, setLcs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Trade Reports State
  const [tradeReports, setTradeReports] = useState<any[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [scopeFilter, setScopeFilter] = useState('ALL');
  const [generating, setGenerating] = useState(false);
  const [generateScope, setGenerateScope] = useState('PERIOD');
  const [showGenerateForm, setShowGenerateForm] = useState(false);
  const [generateSuccess, setGenerateSuccess] = useState<string | null>(null);

  const [exportingId, setExportingId] = useState<number | null>(null);

  const fetchStats = async () => {
    try {
      setLoading(true);
      const res = await api.get('/analytics/summary');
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
    } catch (e: any) {
      console.error(e);
      toast.error(e.response?.data?.message || 'Failed to load analytics summary');
    } finally {
      setLoading(false);
    }
  };

  // Fetch trade reports (from /reports backend)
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

  // Generate new report
  const handleGenerate = async () => {
    setGenerating(true);
    setGenerateSuccess(null);
    try {
      const res = await api.post(`/reports/generate?scope=${generateScope}`);
      const newReport = res.data.data;
      setTradeReports(prev => [newReport, ...prev]);
      const msg = `${newReport.scope} report generated successfully!`;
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

  // Export a report to CSV / EXCEL / PDF (raw bytes, not enveloped)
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
      const filename = match ? decodeURIComponent(match[1].replace(/"/g, '')) : `trade-report-${reportId}.csv`;
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(objectUrl);
      toast.success(`Exported report #${reportId} as ${format}`);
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

  // When scope filter changes, re-fetch
  useEffect(() => {
    fetchTradeReports(scopeFilter);
  }, [scopeFilter]);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);
  };

  // DYNAMIC CHART DATA CALCULATIONS
  const facilityChartData = facilities.map((f: any) => ({
    name: `${f.client?.companyName?.split(' ')[0] || 'Client'} ${f.facilityType?.replace('_FACILITY', '').replace('_', ' ')}`,
    limit: Number(f.limitAmount) / 1000000,
    utilized: Number(f.utilizedAmount) / 1000000
  }));

  const finalFacilityChartData = facilityChartData.length > 0 ? facilityChartData : [
    { name: 'Acme LC Limit', limit: 20.0, utilized: 4.5 },
    { name: 'Acme Guarantee', limit: 10.0, utilized: 2.0 },
    { name: 'Acme Revolving', limit: 20.0, utilized: 12.0 },
    { name: 'Global LC Limit', limit: 15.0, utilized: 3.2 },
    { name: 'Nexus LC Limit', limit: 50.0, utilized: 24.0 },
  ];

  const regionalDataMap: Record<string, number> = {};
  lcs.forEach((lc: any) => {
    const country = lc.beneficiaryCountry || 'Unknown';
    const amount = Number(lc.amount) / 1000000;
    regionalDataMap[country] = (regionalDataMap[country] || 0) + amount;
  });
  const dynamicRegionalData = Object.keys(regionalDataMap).map(country => ({
    country,
    amount: Number(regionalDataMap[country].toFixed(2))
  })).sort((a, b) => b.amount - a.amount);

  const finalRegionalData = dynamicRegionalData.length > 0 ? dynamicRegionalData : [
    { country: 'United States', amount: 30.5 },
    { country: 'Singapore', amount: 24.0 },
    { country: 'United Kingdom', amount: 15.0 },
    { country: 'Japan', amount: 8.5 },
    { country: 'Germany', amount: 3.0 },
  ];

  const sightCount = lcs.filter((lc: any) => lc.lcType === 'SIGHT').length;
  const usanceCount = lcs.filter((lc: any) => lc.lcType === 'USANCE').length;
  const totalLcCount = sightCount + usanceCount;
  const sightPct = totalLcCount > 0 ? Math.round((sightCount / totalLcCount) * 100) : 65;
  const usancePct = totalLcCount > 0 ? Math.round((usanceCount / totalLcCount) * 100) : 35;
  const leadStructure = sightPct >= usancePct ? 'Sight Lead' : 'Usance Lead';

  const sightUsanceData = [
    { name: `Sight Draft (Sight) - ${sightPct}%`, value: sightPct, color: '#4a6be9' },
    { name: `Term Usance (Usance) - ${usancePct}%`, value: usancePct, color: '#f59e0b' },
  ];

  const handleExportCSV = () => {
    const csvContent = "data:text/csv;charset=utf-8," 
      + "Facility Name,Limit Amount (Millions),Utilized Amount (Millions),Utilization Percentage\n"
      + finalFacilityChartData.map(e => `"${e.name}",${e.limit},${e.utilized},${e.limit > 0 ? ((e.utilized/e.limit)*100).toFixed(1) : 0}%`).join("\n");
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `tradevault_exposure_report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  const isDark = document.body.classList.contains('dark');

  return (
    <div className="space-y-6 print:bg-white print:text-black">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b dark:border-slate-900 pb-4 print:hidden">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Trade Analytics &amp; Reports</h1>
          <p className="text-xs text-slate-400 mt-1">Export exposure trends, credit facility metrics, and risk limits distributions</p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchStats} className="p-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white hover:bg-slate-100 transition-colors">
            <RefreshCw className="h-4 w-4" />
          </button>
          <button 
            onClick={handleExportCSV}
            className="px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs transition-all flex items-center gap-2"
          >
            <FileSpreadsheet className="h-4 w-4" /> Export CSV Ledger
          </button>
          <button 
            onClick={handlePrint}
            className="px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white hover:bg-slate-100 font-bold text-xs transition-all flex items-center gap-2"
          >
            <Printer className="h-4 w-4" /> Print Report Card
          </button>
        </div>
      </div>

      {/* METRICS ROW */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="glass-card p-6 rounded-3xl space-y-2">
          <span className="text-[10px] uppercase font-bold text-slate-400">Total Credit Facility Pool</span>
          <h3 className="text-2xl font-black">{formatCurrency(stats?.totalLimit)}</h3>
          <div className="text-xs text-slate-400">Onboarded Corporate Credit lines</div>
        </div>
        <div className="glass-card p-6 rounded-3xl space-y-2">
          <span className="text-[10px] uppercase font-bold text-slate-400">Active Utilized Exposure</span>
          <h3 className="text-2xl font-black text-brand-500 dark:text-brand-400">{formatCurrency(stats?.totalUtilized)}</h3>
          <div className="text-xs text-slate-400">Utilized limits via Active LCs/BGs</div>
        </div>
        <div className="glass-card p-6 rounded-3xl space-y-2">
          <span className="text-[10px] uppercase font-bold text-slate-400">Global Utilization Rate</span>
          <h3 className="text-2xl font-black text-emerald-500">{stats?.utilizationRate ? stats.utilizationRate.toFixed(2) : '0.00'}%</h3>
          <div className="text-xs text-slate-400">Available remaining capacity: {(100 - (stats?.utilizationRate || 0)).toFixed(2)}%</div>
        </div>
      </div>

      {/* CHARTS GRAPHICS BLOCK */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Chart 1: Credit Limits vs Utilization */}
        <div className="glass-card p-6 rounded-3xl space-y-4">
          <div>
            <h4 className="font-bold text-base">Corporate Credit Facility utilization</h4>
            <p className="text-xs text-slate-400">Limits vs Active Utilized value (in Millions USD)</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={finalFacilityChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={9} />
                <YAxis stroke="#94a3b8" fontSize={10} />
                <Tooltip />
                <Legend verticalAlign="top" height={36} />
                <Bar dataKey="limit" fill="#4a6be9" name="Limit Pool" radius={[4, 4, 0, 0]} />
                <Bar dataKey="utilized" fill="#10b981" name="Utilized Amount" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Regional Risk Heatmap */}
        <div className="glass-card p-6 rounded-3xl space-y-4">
          <div>
            <h4 className="font-bold text-base">Regional Exposure Distribution</h4>
            <p className="text-xs text-slate-400">Top countries by active utilize volume (in Millions USD)</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={finalRegionalData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                <XAxis type="number" stroke="#94a3b8" fontSize={10} />
                <YAxis dataKey="country" type="category" stroke="#94a3b8" fontSize={10} width={80} />
                <Tooltip />
                <Bar dataKey="amount" fill="#f59e0b" name="Exposure" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 3: Sight vs Usance distribution */}
        <div className="glass-card p-6 rounded-3xl space-y-4 lg:col-span-2">
          <div className="flex justify-between items-center border-b dark:border-slate-800 pb-3">
            <div>
              <h4 className="font-bold text-base">LC Drafting Structure</h4>
              <p className="text-xs text-slate-400">Draft distribution between sight drafts and term usance credit structures</p>
            </div>
          </div>
          <div className="flex flex-col md:flex-row items-center justify-around gap-6">
            <div className="h-52 w-52 relative flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={sightUsanceData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {sightUsanceData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute flex flex-col items-center text-center">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Active LCs</span>
                <span className="text-xl font-black">{leadStructure}</span>
              </div>
            </div>

            <div className="space-y-4 max-w-sm">
              <div className="p-4 rounded-2xl dark:bg-slate-900/40 bg-slate-50 border dark:border-slate-800 border-slate-100 text-xs leading-relaxed">
                <h5 className="font-bold text-slate-700 dark:text-slate-200 mb-1 flex items-center gap-1">
                  <Percent className="h-4 w-4 text-brand-500" /> Sight Draft Dominance ({sightPct}%)
                </h5>
                <p className="text-slate-400">
                  Sight drafts dominate the export portfolio. Corporate clients prefer immediate payment against shipping presentations to maximize working capital liquidity.
                </p>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* TRADE REPORTS SECTION */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t dark:border-slate-900 border-slate-200 pt-6">
          <div>
            <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
              <FolderOpen className="h-5 w-5 text-brand-500" />
              Generated Trade Reports
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">System-generated exposure and portfolio reports by scope</p>
          </div>
          {canManageReports && (
            <button
              onClick={() => setShowGenerateForm(v => !v)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs transition-all"
            >
              <PlusCircle className="h-4 w-4" />
              Generate Report
            </button>
          )}
        </div>

        {/* Generate Form */}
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
                  <label className="block text-xs font-bold text-slate-500 mb-1.5">Report Scope</label>
                  <select
                    value={generateScope}
                    onChange={e => setGenerateScope(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 border-slate-200 dark:bg-slate-900 bg-white text-sm font-medium focus:outline-none"
                  >
                    {GENERATE_SCOPES.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleGenerate}
                    disabled={generating}
                    className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs transition-all disabled:opacity-60 flex items-center gap-2"
                  >
                    {generating ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle className="h-3.5 w-3.5" />}
                    {generating ? 'Generating…' : 'Generate'}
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
              className="flex items-center gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold"
            >
              <CheckCircle className="h-4 w-4" />
              {generateSuccess}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scope Filter Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl dark:bg-slate-900 bg-slate-100 w-fit">
          <Filter className="h-3.5 w-3.5 text-slate-400 ml-2 mr-1" />
          {SCOPES.map(s => (
            <button
              key={s}
              onClick={() => setScopeFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                scopeFilter === s
                  ? 'bg-brand-500 text-white shadow'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        {/* Reports Table / List */}
        {!canManageReports ? (
          <div className="text-center py-16 text-slate-400">
            <Layers className="h-10 w-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm font-medium">Trade report management is restricted</p>
            <p className="text-xs mt-1">Only Admin, Treasury and Operations roles can view and generate trade reports.</p>
          </div>
        ) : reportsLoading ? (
          <div className="space-y-3 animate-pulse">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-16 rounded-2xl dark:bg-slate-800/60 bg-slate-200/60" />
            ))}
          </div>
        ) : tradeReports.length === 0 ? (
          <div className="text-center py-16 text-slate-400">
            <Layers className="h-10 w-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm font-medium">No reports found{scopeFilter !== 'ALL' ? ` for scope "${scopeFilter}"` : ''}</p>
            <p className="text-xs mt-1">Generate a new report using the button above</p>
          </div>
        ) : (
          <div className="space-y-3">
            {tradeReports.map((report, idx) => {
              const sc = SCOPE_COLORS[report.scope] || SCOPE_COLORS.PERIOD;
              const metrics = parseMetrics(report.metrics);
              const tradeValue = Number(metrics.totalTradeValue);
              const instruments = metrics.instrumentsIssued;
              const generatedDate = report.generatedDate || report.generatedAt;
              return (
                <motion.div
                  key={report.id || idx}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className="glass-card p-4 rounded-2xl border dark:border-slate-800 border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4">
                    <div className={`p-2.5 rounded-xl ${sc.bg} border ${sc.border}`}>
                      <FolderOpen className={`h-4 w-4 ${sc.text}`} />
                    </div>
                    <div>
                      <h5 className="font-bold text-sm">{report.scope} Trade Report #{report.id}</h5>
                      <div className="flex items-center gap-3 mt-0.5">
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${sc.bg} ${sc.text}`}>
                          {report.scope}
                        </span>
                        {generatedDate && (
                          <span className="flex items-center gap-1 text-[10px] text-slate-400">
                            <Clock className="h-3 w-3" />
                            {new Date(generatedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-6 flex-wrap">
                    <div className="hidden sm:flex items-center gap-6 text-right">
                      {!Number.isNaN(tradeValue) && metrics.totalTradeValue != null && (
                        <div>
                          <p className="text-[10px] text-slate-400 uppercase font-bold">Trade Value</p>
                          <p className="font-black text-sm">{formatCurrency(tradeValue)}</p>
                        </div>
                      )}
                      {instruments != null && (
                        <div>
                          <p className="text-[10px] text-slate-400 uppercase font-bold">Instruments</p>
                          <p className="font-black text-sm">{instruments}</p>
                        </div>
                      )}
                    </div>
                    {/* Export buttons — download raw blob */}
                    <div className="flex items-center gap-1.5">
                      {(['CSV', 'EXCEL', 'PDF'] as const).map(fmt => (
                        <button
                          key={fmt}
                          onClick={() => handleExportReport(report.id, fmt)}
                          disabled={exportingId === report.id}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border dark:border-slate-700 border-slate-200 text-[10px] font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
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
    </div>
  );
}
