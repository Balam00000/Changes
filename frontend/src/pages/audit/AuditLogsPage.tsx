import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, RefreshCw, Search, Shield, User, LogIn, LogOut,
  Plus, Edit3, Trash2, Eye, Filter, Download, ChevronDown,
  ChevronRight, Clock, Globe, Database, AlertTriangle,
  CheckCircle, XCircle, Lock, Unlock, FileText, Building2,
  BarChart2, Hash, X
} from 'lucide-react';
import { auditApi } from '../../api/index';
import { AuditLog } from '../../types';
import toast from 'react-hot-toast';

/* ── Action category config ─────────────────────────────── */
type ActionCategory = 'AUTH' | 'CREATE' | 'UPDATE' | 'DELETE' | 'STATUS' | 'SYSTEM' | 'OTHER';

interface ActionMeta {
  icon: React.ElementType;
  label: string;
  color: string;
  bgColor: string;
  border: string;
  category: ActionCategory;
}

const ACTION_META: Record<string, ActionMeta> = {
  USER_LOGIN:          { icon: LogIn,       label: 'Login',          color: '#38bdf8', bgColor: 'rgba(56,189,248,0.12)',   border: 'rgba(56,189,248,0.25)',   category: 'AUTH' },
  USER_LOGOUT:         { icon: LogOut,      label: 'Logout',         color: '#94a3b8', bgColor: 'rgba(148,163,184,0.10)',  border: 'rgba(148,163,184,0.2)',   category: 'AUTH' },
  USER_REGISTER:       { icon: User,        label: 'Register',       color: '#a78bfa', bgColor: 'rgba(167,139,250,0.12)',  border: 'rgba(167,139,250,0.25)',  category: 'AUTH' },
  PROFILE_UPDATE:      { icon: Edit3,       label: 'Profile Update', color: '#818cf8', bgColor: 'rgba(129,140,248,0.12)',  border: 'rgba(129,140,248,0.25)',  category: 'UPDATE' },
  USER_STATUS_CHANGE:  { icon: Lock,        label: 'Status Change',  color: '#f59e0b', bgColor: 'rgba(245,158,11,0.12)',   border: 'rgba(245,158,11,0.25)',   category: 'STATUS' },
  USER_APPROVED:       { icon: CheckCircle, label: 'Approved',       color: '#34d399', bgColor: 'rgba(52,211,153,0.12)',   border: 'rgba(52,211,153,0.25)',   category: 'STATUS' },
  USER_SUSPENDED:      { icon: XCircle,     label: 'Suspended',      color: '#fb7185', bgColor: 'rgba(251,113,133,0.12)',  border: 'rgba(251,113,133,0.25)',  category: 'STATUS' },
  LC_CREATED:          { icon: Plus,        label: 'LC Created',     color: '#6366f1', bgColor: 'rgba(99,102,241,0.12)',   border: 'rgba(99,102,241,0.25)',   category: 'CREATE' },
  LC_STATUS_CHANGED:   { icon: Edit3,       label: 'LC Updated',     color: '#818cf8', bgColor: 'rgba(129,140,248,0.12)',  border: 'rgba(129,140,248,0.25)',  category: 'UPDATE' },
  BG_CREATED:          { icon: Plus,        label: 'BG Created',     color: '#10b981', bgColor: 'rgba(16,185,129,0.12)',   border: 'rgba(16,185,129,0.25)',   category: 'CREATE' },
  BG_STATUS_CHANGED:   { icon: Edit3,       label: 'BG Updated',     color: '#34d399', bgColor: 'rgba(52,211,153,0.12)',   border: 'rgba(52,211,153,0.25)',   category: 'UPDATE' },
  BILL_CREATED:        { icon: Plus,        label: 'Bill Created',   color: '#f59e0b', bgColor: 'rgba(245,158,11,0.12)',   border: 'rgba(245,158,11,0.25)',   category: 'CREATE' },
  CLIENT_LINKED:       { icon: Building2,   label: 'Client Linked',  color: '#06b6d4', bgColor: 'rgba(6,182,212,0.12)',    border: 'rgba(6,182,212,0.25)',    category: 'UPDATE' },
  FACILITY_CREATED:    { icon: Database,    label: 'Facility Added', color: '#06b6d4', bgColor: 'rgba(6,182,212,0.12)',    border: 'rgba(6,182,212,0.25)',    category: 'CREATE' },
  COMPLIANCE_RESOLVED: { icon: Shield,      label: 'Compliance',     color: '#fb923c', bgColor: 'rgba(251,146,60,0.12)',   border: 'rgba(251,146,60,0.25)',   category: 'STATUS' },
  USER_DELETED:        { icon: Trash2,      label: 'Deleted',        color: '#f43f5e', bgColor: 'rgba(244,63,94,0.12)',    border: 'rgba(244,63,94,0.25)',    category: 'DELETE' },
};

function getActionMeta(action: string): ActionMeta {
  if (ACTION_META[action]) return ACTION_META[action];
  if (action?.includes('LOGIN'))   return ACTION_META.USER_LOGIN;
  if (action?.includes('LOGOUT'))  return ACTION_META.USER_LOGOUT;
  if (action?.includes('REGISTER')) return ACTION_META.USER_REGISTER;
  if (action?.includes('CREATE'))  return { icon: Plus,   label: action, color: '#34d399', bgColor: 'rgba(52,211,153,0.12)',  border: 'rgba(52,211,153,0.25)',  category: 'CREATE' };
  if (action?.includes('DELETE'))  return { icon: Trash2, label: action, color: '#f43f5e', bgColor: 'rgba(244,63,94,0.12)',   border: 'rgba(244,63,94,0.25)',   category: 'DELETE' };
  if (action?.includes('UPDATE') || action?.includes('CHANGE'))
                                   return { icon: Edit3,  label: action, color: '#818cf8', bgColor: 'rgba(129,140,248,0.12)', border: 'rgba(129,140,248,0.25)', category: 'UPDATE' };
  if (action?.includes('STATUS'))  return { icon: Lock,   label: action, color: '#f59e0b', bgColor: 'rgba(245,158,11,0.12)',  border: 'rgba(245,158,11,0.25)',  category: 'STATUS' };
  return { icon: Activity, label: action || '—', color: '#64748b', bgColor: 'rgba(100,116,139,0.10)', border: 'rgba(100,116,139,0.2)', category: 'OTHER' };
}

const CATEGORY_COLORS: Record<ActionCategory, string> = {
  AUTH:   '#38bdf8', CREATE: '#34d399', UPDATE: '#818cf8',
  DELETE: '#f43f5e', STATUS: '#f59e0b', SYSTEM: '#06b6d4', OTHER: '#64748b',
};

const FILTERS: ActionCategory[] = ['AUTH', 'CREATE', 'UPDATE', 'DELETE', 'STATUS'];

/* ── Stat card ──────────────────────────────────────────── */
const StatCard = ({ icon: Icon, label, value, color, sub }: any) => (
  <div className="glass-card p-4 flex items-center gap-4">
    <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
      style={{ background: `${color}18`, boxShadow: `0 4px 12px ${color}30` }}>
      <Icon size={18} style={{ color }} />
    </div>
    <div>
      <p className="text-2xl font-black text-white leading-none">{value}</p>
      <p className="text-xs font-semibold text-slate-400 mt-0.5">{label}</p>
      {sub && <p className="text-[10px] text-slate-600 mt-0.5">{sub}</p>}
    </div>
  </div>
);

/* ── Detail row (expandable) ────────────────────────────── */
const LogRow = ({ log, index }: { log: AuditLog; index: number }) => {
  const [expanded, setExpanded] = useState(false);
  const meta = getActionMeta(log.action);
  const Icon = meta.icon;

  return (
    <motion.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.03, duration: 0.25 }}>
      {/* Main row */}
      <div
        className="flex items-center gap-3 px-5 py-3.5 hover:bg-white/3 transition-colors cursor-pointer group border-b"
        style={{ borderColor: 'rgba(255,255,255,0.04)' }}
        onClick={() => setExpanded(!expanded)}>

        {/* Expand indicator */}
        <div className="flex-shrink-0 text-slate-700 group-hover:text-slate-500 transition-colors">
          {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </div>

        {/* Action icon */}
        <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ background: meta.bgColor, border: `1px solid ${meta.border}` }}>
          <Icon size={13} style={{ color: meta.color }} />
        </div>

        {/* Timestamp */}
        <div className="w-36 flex-shrink-0">
          <p className="text-xs text-slate-400 font-medium">
            {log.timestamp ? new Date(log.timestamp).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'2-digit' }) : '—'}
          </p>
          <p className="text-[10px] text-slate-600">
            {log.timestamp ? new Date(log.timestamp).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit', second:'2-digit' }) : ''}
          </p>
        </div>

        {/* User */}
        <div className="w-32 flex-shrink-0">
          <div className="flex items-center gap-1.5">
            <div className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold text-white flex-shrink-0"
              style={{ background: 'linear-gradient(135deg,#6366f1,#4f46e5)' }}>
              {(log.username || '?')[0].toUpperCase()}
            </div>
            <span className="text-xs text-slate-300 font-medium truncate">@{log.username || '—'}</span>
          </div>
        </div>

        {/* Action badge */}
        <div className="w-44 flex-shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold"
            style={{ background: meta.bgColor, color: meta.color, border: `1px solid ${meta.border}` }}>
            {log.action || '—'}
          </span>
        </div>

        {/* Details (truncated) */}
        <div className="flex-1 min-w-0">
          <p className="text-xs text-slate-400 truncate">{log.details || '—'}</p>
        </div>

        {/* Entity */}
        <div className="w-28 flex-shrink-0 text-right">
          {log.entityType ? (
            <span className="text-[10px] text-slate-500 font-mono">{log.entityType}#{log.recordId || '?'}</span>
          ) : (
            <span className="text-[10px] text-slate-700">—</span>
          )}
        </div>

        {/* IP */}
        <div className="w-28 flex-shrink-0 text-right">
          <span className="text-[10px] text-slate-600 font-mono">{log.ipAddress || '—'}</span>
        </div>
      </div>

      {/* Expanded detail panel */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden">
            <div className="mx-5 mb-3 mt-1 p-4 rounded-xl"
              style={{ background: 'rgba(99,102,241,0.04)', border: '1px solid rgba(99,102,241,0.12)' }}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                <div>
                  <p className="text-slate-600 uppercase tracking-wider font-semibold mb-1">Log ID</p>
                  <p className="text-white font-mono font-bold">#{log.id}</p>
                </div>
                <div>
                  <p className="text-slate-600 uppercase tracking-wider font-semibold mb-1">User ID</p>
                  <p className="text-white font-mono">{log.userId ?? '—'}</p>
                </div>
                <div>
                  <p className="text-slate-600 uppercase tracking-wider font-semibold mb-1">Entity</p>
                  <p className="text-white font-mono">{log.entityType ? `${log.entityType} / ID ${log.recordId}` : '—'}</p>
                </div>
                <div>
                  <p className="text-slate-600 uppercase tracking-wider font-semibold mb-1">IP Address</p>
                  <p className="text-white font-mono">{log.ipAddress || '—'}</p>
                </div>
                <div className="col-span-2 md:col-span-4">
                  <p className="text-slate-600 uppercase tracking-wider font-semibold mb-1">Full Details</p>
                  <p className="text-slate-300 leading-relaxed">{log.details || 'No additional details.'}</p>
                </div>
                <div className="col-span-2 md:col-span-4">
                  <p className="text-slate-600 uppercase tracking-wider font-semibold mb-1">Timestamp (ISO)</p>
                  <p className="text-slate-400 font-mono text-[10px]">{log.timestamp}</p>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

/* ── Main Page ──────────────────────────────────────────── */
export default function AuditLogsPage() {
  const [logs, setLogs]             = useState<AuditLog[]>([]);
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState('');
  const [activeFilter, setActiveFilter] = useState<ActionCategory | 'ALL'>('ALL');
  const [userFilter, setUserFilter] = useState('');
  const [dateFrom, setDateFrom]     = useState('');
  const [dateTo, setDateTo]         = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage]             = useState(0);
  const PAGE_SIZE = 50;

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await auditApi.getAll({ page: 0, size: 500 });
      const data: any = res.data?.data;
      setLogs(Array.isArray(data) ? data : data?.content || []);
    } catch {
      toast.error('Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchLogs(); }, []);

  /* ── Derived stats ─────────────────────────────────────── */
  const stats = useMemo(() => {
    const logins    = logs.filter(l => l.action?.includes('LOGIN')).length;
    const creates   = logs.filter(l => l.action?.includes('CREATE')).length;
    const updates   = logs.filter(l => l.action?.includes('UPDATE') || l.action?.includes('CHANGE')).length;
    const deletions = logs.filter(l => l.action?.includes('DELETE')).length;
    return { logins, creates, updates, deletions };
  }, [logs]);

  /* ── Category counts for badge ─────────────────────────── */
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: logs.length };
    FILTERS.forEach(cat => {
      counts[cat] = logs.filter(l => getActionMeta(l.action).category === cat).length;
    });
    return counts;
  }, [logs]);

  /* ── Filtered list ─────────────────────────────────────── */
  const filtered = useMemo(() => {
    return logs.filter(l => {
      if (activeFilter !== 'ALL' && getActionMeta(l.action).category !== activeFilter) return false;
      if (userFilter && !l.username?.toLowerCase().includes(userFilter.toLowerCase())) return false;
      if (dateFrom && new Date(l.timestamp) < new Date(dateFrom)) return false;
      if (dateTo   && new Date(l.timestamp) > new Date(dateTo + 'T23:59:59')) return false;
      if (search) {
        const q = search.toLowerCase();
        return l.action?.toLowerCase().includes(q) ||
               l.username?.toLowerCase().includes(q) ||
               l.details?.toLowerCase().includes(q) ||
               l.entityType?.toLowerCase().includes(q) ||
               l.ipAddress?.includes(q);
      }
      return true;
    });
  }, [logs, activeFilter, userFilter, dateFrom, dateTo, search]);

  /* ── Paginated ─────────────────────────────────────────── */
  const paginated = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);

  /* ── Export CSV ──────────────────────────────────────────  */
  const exportCSV = () => {
    const header = 'ID,Timestamp,Username,Action,Details,EntityType,RecordID,IP';
    const rows   = filtered.map(l =>
      `${l.id},"${l.timestamp}","${l.username}","${l.action}","${(l.details || '').replace(/"/g,'""')}","${l.entityType || ''}","${l.recordId || ''}","${l.ipAddress || ''}"`
    );
    const blob = new Blob([header + '\n' + rows.join('\n')], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a'); a.href = url;
    a.download = `audit-logs-${new Date().toISOString().split('T')[0]}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  const clearFilters = () => {
    setSearch(''); setUserFilter(''); setDateFrom(''); setDateTo(''); setActiveFilter('ALL'); setPage(0);
  };
  const hasActiveFilters = search || userFilter || dateFrom || dateTo || activeFilter !== 'ALL';

  return (
    <div className="space-y-5 animate-fade-in">

      {/* ── Page Header ─────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(99,102,241,0.15)', border: '1px solid rgba(99,102,241,0.3)' }}>
              <Activity size={17} className="text-indigo-400" />
            </div>
            Audit Log Monitor
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Complete, immutable record of every system action and change
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button onClick={exportCSV}
            className="btn-secondary flex items-center gap-2 text-xs py-2">
            <Download size={13} /> Export CSV
          </button>
          <button onClick={fetchLogs}
            className="btn-secondary flex items-center gap-2 text-xs py-2">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* ── Stats Row ───────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard icon={Activity}      label="Total Events"   value={loading ? '…' : logs.length}        color="#6366f1" sub="All time" />
        <StatCard icon={LogIn}         label="Login Events"   value={loading ? '…' : stats.logins}       color="#38bdf8" sub="Auth actions" />
        <StatCard icon={Plus}          label="Create Actions" value={loading ? '…' : stats.creates}      color="#34d399" sub="New records" />
        <StatCard icon={Trash2}        label="Delete Actions" value={loading ? '…' : stats.deletions}    color="#f43f5e" sub="Removals" />
      </div>

      {/* ── Filter Bar ──────────────────────────────────────── */}
      <div className="glass-card p-4 space-y-3">
        {/* Top row: search + toggle */}
        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              value={search} onChange={e => { setSearch(e.target.value); setPage(0); }}
              placeholder="Search action, user, details, IP…"
              className="tv-input pl-9 py-2 text-xs" />
            {search && (
              <button onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-300">
                <X size={12} />
              </button>
            )}
          </div>
          <button onClick={() => setShowFilters(!showFilters)}
            className={`btn-secondary flex items-center gap-2 text-xs py-2 ${showFilters ? 'border-indigo-500/40 text-indigo-300' : ''}`}>
            <Filter size={13} /> Filters
            {hasActiveFilters && <span className="w-2 h-2 rounded-full bg-indigo-400" />}
          </button>
          {hasActiveFilters && (
            <button onClick={clearFilters} className="text-xs text-slate-500 hover:text-rose-400 transition-colors">
              Clear all
            </button>
          )}
        </div>

        {/* Category chips */}
        <div className="flex flex-wrap gap-2">
          <button onClick={() => { setActiveFilter('ALL'); setPage(0); }}
            className={`text-xs px-3 py-1 rounded-full font-semibold transition-all border ${
              activeFilter === 'ALL'
                ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35'
                : 'bg-white/4 text-slate-500 border-white/8 hover:border-white/15 hover:text-slate-300'
            }`}>
            All <span className="ml-1 opacity-70">{categoryCounts.ALL}</span>
          </button>
          {FILTERS.map(cat => (
            <button key={cat} onClick={() => { setActiveFilter(cat); setPage(0); }}
              className={`text-xs px-3 py-1 rounded-full font-semibold transition-all border ${
                activeFilter === cat
                  ? 'text-white border-transparent'
                  : 'bg-white/4 text-slate-500 border-white/8 hover:border-white/15 hover:text-slate-300'
              }`}
              style={activeFilter === cat ? { background: `${CATEGORY_COLORS[cat]}22`, border: `1px solid ${CATEGORY_COLORS[cat]}44`, color: CATEGORY_COLORS[cat] } : {}}>
              {cat} <span className="ml-1 opacity-70">{categoryCounts[cat] || 0}</span>
            </button>
          ))}
        </div>

        {/* Advanced filters */}
        <AnimatePresence>
          {showFilters && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
              className="overflow-hidden">
              <div className="pt-3 border-t border-white/6 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="tv-label">Filter by User</label>
                  <div className="relative">
                    <User size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input value={userFilter} onChange={e => { setUserFilter(e.target.value); setPage(0); }}
                      placeholder="Username…" className="tv-input pl-8 py-2 text-xs" />
                  </div>
                </div>
                <div>
                  <label className="tv-label">From Date</label>
                  <input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setPage(0); }}
                    className="tv-input py-2 text-xs" style={{ colorScheme: 'dark' }} />
                </div>
                <div>
                  <label className="tv-label">To Date</label>
                  <input type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setPage(0); }}
                    className="tv-input py-2 text-xs" style={{ colorScheme: 'dark' }} />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Log Table ───────────────────────────────────────── */}
      <div className="glass-card overflow-hidden">

        {/* Table header */}
        <div className="hidden md:flex items-center gap-3 px-5 py-3 border-b text-[10px] text-slate-600 uppercase tracking-wider font-bold"
          style={{ borderColor: 'rgba(255,255,255,0.06)', background: 'rgba(0,0,0,0.2)' }}>
          <div className="w-4 flex-shrink-0" />
          <div className="w-8 flex-shrink-0" />
          <div className="w-36 flex-shrink-0">Timestamp</div>
          <div className="w-32 flex-shrink-0">User</div>
          <div className="w-44 flex-shrink-0">Action</div>
          <div className="flex-1">Details</div>
          <div className="w-28 flex-shrink-0 text-right">Entity</div>
          <div className="w-28 flex-shrink-0 text-right">IP Address</div>
        </div>

        {/* Rows */}
        {loading ? (
          <div className="p-4 space-y-2">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="skeleton h-11 rounded-xl" />
            ))}
          </div>
        ) : paginated.length === 0 ? (
          <div className="py-16 text-center">
            <Activity size={36} className="text-slate-700 mx-auto mb-3" />
            <p className="text-slate-500 font-semibold">No audit entries found</p>
            <p className="text-slate-700 text-sm mt-1">Try adjusting your filters</p>
          </div>
        ) : (
          <div>
            {paginated.map((log, i) => (
              <LogRow key={log.id} log={log} index={i} />
            ))}
          </div>
        )}

        {/* Footer: count + pagination */}
        <div className="flex items-center justify-between px-5 py-3 border-t"
          style={{ borderColor: 'rgba(255,255,255,0.06)', background: 'rgba(0,0,0,0.15)' }}>
          <p className="text-xs text-slate-600">
            Showing <span className="text-slate-400 font-semibold">{paginated.length}</span> of{' '}
            <span className="text-slate-400 font-semibold">{filtered.length}</span> entries
            {hasActiveFilters && <span className="text-indigo-400"> (filtered)</span>}
          </p>
          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button disabled={page === 0} onClick={() => setPage(p => p - 1)}
                className="px-3 py-1 rounded-lg text-xs font-semibold text-slate-400 disabled:opacity-30 hover:text-white hover:bg-white/5 transition-all">
                ← Prev
              </button>
              <span className="text-xs text-slate-600">
                {page + 1} / {totalPages}
              </span>
              <button disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}
                className="px-3 py-1 rounded-lg text-xs font-semibold text-slate-400 disabled:opacity-30 hover:text-white hover:bg-white/5 transition-all">
                Next →
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
