import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import toast from 'react-hot-toast';
import { motion } from 'framer-motion';
import {
  History, Search, RefreshCw, ChevronLeft, ChevronRight,
  Calendar, Terminal, User, Globe, Filter, Layers
} from 'lucide-react';

const AUDIT_ROLES = ['ADMIN', 'COMPLIANCE'];

const EMPTY_FILTERS = { userId: '', module: '', dateFrom: '', dateTo: '' };

// datetime-local yields "YYYY-MM-DDThh:mm"; backend wants ISO_LOCAL_DATE_TIME (seconds accepted)
const toIsoDateTime = (v: string) => (v && v.length === 16 ? `${v}:00` : v);

export default function AuditLedger() {
  const { user } = useAuth();
  const canView = AUDIT_ROLES.includes(user?.role || '');

  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Server-side filters (applied) + draft (inputs)
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [draft, setDraft] = useState(EMPTY_FILTERS);

  // In-page free-text refinement (client-side over the current page)
  const [search, setSearch] = useState('');

  // Pagination (driven by Spring Page metadata)
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const fetchLogs = async () => {
    if (!canView) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const params: any = { page, size };
      if (filters.userId.trim()) params.userId = filters.userId.trim();
      if (filters.module.trim()) params.module = filters.module.trim();
      if (filters.dateFrom) params.dateFrom = toIsoDateTime(filters.dateFrom);
      if (filters.dateTo) params.dateTo = toIsoDateTime(filters.dateTo);

      const res = await api.get('/audit-logs', { params });
      const pageData = res.data.data || {};
      setLogs(pageData.content || []);
      setTotalElements(pageData.totalElements || 0);
      setTotalPages(pageData.totalPages || 0);
    } catch (e: any) {
      console.error(e);
      toast.error(e.response?.data?.message || 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, size, filters]);

  const applyFilters = () => {
    setPage(0);
    setFilters(draft);
  };

  const resetFilters = () => {
    setDraft(EMPTY_FILTERS);
    setFilters(EMPTY_FILTERS);
    setPage(0);
  };

  // Client-side refinement over the current page of results
  const visibleLogs = logs.filter(log => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (log.action || '').toLowerCase().includes(q) ||
      (log.details || '').toLowerCase().includes(q);
  });

  if (!canView) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b dark:border-slate-900 pb-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-2">
              <History className="h-6 w-6 text-brand-500" /> Chronological Audit Ledger
            </h1>
            <p className="text-xs text-slate-400 mt-1">Immutable system activity logs, security trails, transaction revisions</p>
          </div>
        </div>
        <div className="glass-card rounded-3xl p-12 text-center text-slate-400">
          <Layers className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm font-medium">Access restricted</p>
          <p className="text-xs mt-1">Only Admin and Compliance roles may view the audit ledger.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b dark:border-slate-900 pb-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-2">
            <History className="h-6 w-6 text-brand-500" /> Chronological Audit Ledger
          </h1>
          <p className="text-xs text-slate-400 mt-1">Immutable system activity logs, security trails, transaction revisions</p>
        </div>
        <button onClick={fetchLogs} className="p-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white hover:bg-slate-100 transition-colors">
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {/* SERVER-SIDE FILTER PANEL */}
      <div className="glass-card rounded-3xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1.5">User ID</label>
            <input
              type="number"
              placeholder="e.g. 4"
              value={draft.userId}
              onChange={(e) => setDraft({ ...draft, userId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1.5">Module</label>
            <input
              type="text"
              placeholder="e.g. LETTER_OF_CREDIT"
              value={draft.module}
              onChange={(e) => setDraft({ ...draft, module: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1.5">From</label>
            <input
              type="datetime-local"
              value={draft.dateFrom}
              onChange={(e) => setDraft({ ...draft, dateFrom: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1.5">To</label>
            <input
              type="datetime-local"
              value={draft.dateTo}
              onChange={(e) => setDraft({ ...draft, dateTo: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Refine current page by action tag or details..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={applyFilters}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-300 border border-brand-500/25 font-extrabold text-xs transition-all shadow-xs"
            >
              <Filter className="h-3.5 w-3.5" /> Apply Filters
            </button>
            <button
              onClick={resetFilters}
              className="px-4 py-2 rounded-xl border dark:border-slate-800 border-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* LOGS GRID TIMELINE */}
      <div className="glass-card rounded-3xl p-6 overflow-hidden space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-base flex items-center gap-1.5">
            <Terminal className="h-4 w-4 text-brand-500" /> Immutable Event Trails
          </h3>
          <span className="h-5 px-2 rounded-full dark:bg-slate-950 bg-slate-100 text-[10px] font-mono text-brand-500">{totalElements} events logged</span>
        </div>

        <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
          {loading ? (
            <div className="text-center py-10 text-xs text-slate-400">Loading audit log stream...</div>
          ) : visibleLogs.length === 0 ? (
            <div className="py-20 text-center text-slate-400 font-semibold text-xs">No audit logs found matching filters.</div>
          ) : (
            visibleLogs.map((log) => (
              <motion.div
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                key={log.id}
                className="p-4 rounded-2xl dark:bg-slate-950/40 bg-slate-50 border dark:border-slate-900 border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 font-mono text-xs hover:border-brand-500/20 transition-all"
              >
                <div className="space-y-1.5 overflow-hidden">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="h-2 w-2 rounded-full bg-brand-500"></span>
                    <span className="font-bold text-slate-600 dark:text-brand-400 flex items-center gap-1">
                      <User className="h-3.5 w-3.5" /> {log.username}
                    </span>
                    <span className="font-black text-slate-800 dark:text-slate-200 uppercase">{log.action}</span>
                    {log.entityType && (
                      <span className="h-4 px-1.5 rounded bg-slate-200 dark:bg-slate-800 text-[9px] font-bold text-slate-500 dark:text-slate-400">{log.entityType}</span>
                    )}
                  </div>
                  <p className="text-slate-400 font-sans text-[11px] leading-relaxed">{log.details}</p>
                </div>

                <div className="flex items-center md:flex-col justify-end gap-3 md:gap-1 text-[10px] text-slate-400 flex-shrink-0">
                  <span className="flex items-center gap-1 font-sans">
                    <Globe className="h-3 w-3" /> {log.ipAddress || '127.0.0.1'}
                  </span>
                  <span className="flex items-center gap-1 font-sans">
                    <Calendar className="h-3 w-3" /> {log.timestamp ? new Date(log.timestamp).toLocaleString() : '-'}
                  </span>
                </div>
              </motion.div>
            ))
          )}
        </div>

        {/* PAGINATION CONTROLS */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t dark:border-slate-800 border-slate-200 pt-4">
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span>Page {totalPages === 0 ? 0 : page + 1} of {totalPages}</span>
            <label className="flex items-center gap-1.5">
              Rows
              <select
                value={size}
                onChange={(e) => { setPage(0); setSize(Number(e.target.value)); }}
                className="px-2 py-1 rounded-lg border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-xs focus:outline-none"
              >
                {[10, 20, 50, 100].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page <= 0 || loading}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl border dark:border-slate-800 border-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              onClick={() => setPage(p => (p + 1 < totalPages ? p + 1 : p))}
              disabled={page + 1 >= totalPages || loading}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl border dark:border-slate-800 border-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
