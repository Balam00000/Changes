import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell, CheckCheck, Check, Filter, X,
  Info, AlertTriangle, AlertCircle, CheckCircle2,
  RefreshCw, Inbox, Clock, ChevronLeft, ChevronRight
} from 'lucide-react';

const CATEGORY_CONFIG: Record<string, { icon: any; color: string; bg: string; border: string; dot: string }> = {
  INFO:          { icon: Info,          color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/30',    dot: 'bg-blue-400'    },
  ALERT:         { icon: AlertCircle,   color: 'text-rose-400',    bg: 'bg-rose-500/10',    border: 'border-rose-500/30',    dot: 'bg-rose-400'    },
  WARNING:       { icon: AlertTriangle, color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-amber-500/30',   dot: 'bg-amber-400'   },
  SUCCESS:       { icon: CheckCircle2,  color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', dot: 'bg-emerald-400' },
  APPROVAL:      { icon: CheckCircle2,  color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', dot: 'bg-emerald-400' },
  COMPLIANCE:    { icon: AlertCircle,   color: 'text-rose-400',    bg: 'bg-rose-500/10',    border: 'border-rose-500/30',    dot: 'bg-rose-400'    },
  LC:            { icon: Info,          color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/30',    dot: 'bg-blue-400'    },
  BANK_GUARANTEE:{ icon: Info,          color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/30',    dot: 'bg-blue-400'    },
  EXPORT_BILL:   { icon: Info,          color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/30',    dot: 'bg-blue-400'    },
  FACILITY:      { icon: Info,          color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/30',    dot: 'bg-blue-400'    },
};

const DEFAULT_CAT = CATEGORY_CONFIG.INFO;

const getConfig = (type: string) => CATEGORY_CONFIG[type?.toUpperCase()] || DEFAULT_CAT;

const timeAgo = (dateStr: string) => {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(mins  / 60);
  const days  = Math.floor(hours / 24);
  if (days  > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (mins  > 0) return `${mins}m ago`;
  return 'Just now';
};

// Maps UI labels -> backend NotificationStatus values (empty = no filter).
const STATUS_FILTERS: { label: string; value: string }[] = [
  { label: 'All',       value: '' },
  { label: 'Unread',    value: 'UNREAD' },
  { label: 'Read',      value: 'READ' },
  { label: 'Dismissed', value: 'DISMISSED' },
];

// Backend NotificationCategory enum values.
const CATEGORY_FILTERS = [
  'ALL', 'INFO', 'WARNING', 'ALERT', 'APPROVAL',
  'COMPLIANCE', 'LC', 'BANK_GUARANTEE', 'EXPORT_BILL', 'FACILITY',
];

const PAGE_SIZE = 20;

export default function Notifications() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading]             = useState(true);
  const [markingId, setMarkingId]         = useState<number | null>(null);
  const [dismissingId, setDismissingId]   = useState<number | null>(null);
  const [markingAll, setMarkingAll]       = useState(false);
  const [refreshing, setRefreshing]       = useState(false);

  // Server-side filters + pagination
  const [statusFilter, setStatusFilter]   = useState('');   // '' | UNREAD | READ | DISMISSED
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [page, setPage]                   = useState(0);
  const [totalPages, setTotalPages]       = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  const fetchNotifications = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else         setRefreshing(true);
    try {
      const params: Record<string, any> = { page, size: PAGE_SIZE };
      if (statusFilter) params.status = statusFilter;
      if (categoryFilter && categoryFilter !== 'ALL') params.category = categoryFilter;

      const res = await api.get('/notifications', { params });
      // Response is a Spring Page object: array is at data.data.content.
      const pageData = res.data.data || {};
      setNotifications(pageData.content || []);
      setTotalPages(pageData.totalPages ?? 0);
      setTotalElements(pageData.totalElements ?? 0);
    } catch (err: any) {
      console.error('Failed to load notifications', err);
      toast.error(err.response?.data?.message || 'Failed to load notifications');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, statusFilter, categoryFilter]);

  useEffect(() => { fetchNotifications(); }, [fetchNotifications]);

  const isUnread = (n: any) =>
    n.status ? n.status === 'UNREAD' : !n.isRead;

  const markRead = async (id: number) => {
    setMarkingId(id);
    try {
      await api.put(`/notifications/${id}/read`);
      toast.success('Marked as read');
      await fetchNotifications(true);
    } catch (err: any) {
      console.error('Failed to mark notification as read', err);
      toast.error(err.response?.data?.message || 'Failed to mark as read');
    } finally {
      setMarkingId(null);
    }
  };

  const dismiss = async (id: number) => {
    setDismissingId(id);
    try {
      await api.put(`/notifications/${id}/dismiss`);
      toast.success('Notification dismissed');
      await fetchNotifications(true);
    } catch (err: any) {
      console.error('Failed to dismiss notification', err);
      toast.error(err.response?.data?.message || 'Failed to dismiss notification');
    } finally {
      setDismissingId(null);
    }
  };

  const markAllRead = async () => {
    const unread = notifications.filter(isUnread);
    if (unread.length === 0) return;
    setMarkingAll(true);
    try {
      await Promise.all(unread.map(n => api.put(`/notifications/${n.id}/read`)));
      toast.success('All notifications on this page marked as read');
      await fetchNotifications(true);
    } catch (err: any) {
      console.error('Failed to mark all as read', err);
      toast.error(err.response?.data?.message || 'Failed to mark all as read');
    } finally {
      setMarkingAll(false);
    }
  };

  const changeStatus = (value: string) => { setPage(0); setStatusFilter(value); };
  const changeCategory = (value: string) => { setPage(0); setCategoryFilter(value); };

  const unreadOnPage = notifications.filter(isUnread).length;

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse max-w-3xl mx-auto">
        <div className="h-10 w-64 rounded-xl dark:bg-slate-800 bg-slate-200" />
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-20 rounded-2xl dark:bg-slate-800/60 bg-slate-200/60" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-2">
            <Bell className="h-6 w-6 text-brand-500" />
            Notification Centre
            {unreadOnPage > 0 && (
              <span className="ml-1 inline-flex items-center justify-center h-6 min-w-6 px-1.5 rounded-full bg-rose-500 text-white text-xs font-bold animate-bounce">
                {unreadOnPage}
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            System alerts, trade events, and compliance notifications
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchNotifications(true)}
            disabled={refreshing}
            className="p-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white hover:bg-slate-100 transition-colors disabled:opacity-50"
            title="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          {unreadOnPage > 0 && (
            <button
              onClick={markAllRead}
              disabled={markingAll}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs transition-all disabled:opacity-60"
            >
              <CheckCheck className="h-4 w-4" />
              {markingAll ? 'Marking…' : 'Mark All Read'}
            </button>
          )}
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total',        value: totalElements,   color: 'text-slate-400'   },
          { label: 'Unread (page)',value: unreadOnPage,    color: 'text-rose-400'    },
          { label: 'On Page',      value: notifications.length, color: 'text-emerald-400' },
        ].map(stat => (
          <div key={stat.label} className="glass-card p-4 rounded-2xl text-center">
            <div className={`text-2xl font-black ${stat.color}`}>{stat.value}</div>
            <div className="text-[10px] uppercase font-bold text-slate-400 mt-0.5">{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        {/* Status Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl dark:bg-slate-900 bg-slate-100 w-fit">
          <Filter className="h-3.5 w-3.5 text-slate-400 ml-2 mr-1" />
          {STATUS_FILTERS.map(f => (
            <button
              key={f.label}
              onClick={() => changeStatus(f.value)}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                statusFilter === f.value
                  ? 'bg-brand-500 text-white shadow'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Category Dropdown */}
        <select
          value={categoryFilter}
          onChange={(e) => changeCategory(e.target.value)}
          className="px-3 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs font-semibold focus:outline-none"
        >
          {CATEGORY_FILTERS.map(c => (
            <option key={c} value={c}>{c === 'ALL' ? 'All Categories' : c.replace(/_/g, ' ')}</option>
          ))}
        </select>
      </div>

      {/* Notification List */}
      <AnimatePresence mode="popLayout">
        {notifications.length === 0 ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3"
          >
            <Inbox className="h-12 w-12 opacity-30" />
            <p className="text-sm font-medium">No notifications to show</p>
          </motion.div>
        ) : (
          notifications.map((n, idx) => {
            const cfg = getConfig(n.category || n.type);
            const Icon = cfg.icon;
            const unread = isUnread(n);
            const dismissed = n.status === 'DISMISSED';

            return (
              <motion.div
                key={n.id}
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ delay: idx * 0.04, duration: 0.3 }}
                className={`relative p-4 rounded-2xl border transition-all duration-300 ${
                  unread
                    ? `${cfg.bg} ${cfg.border}`
                    : 'dark:bg-slate-900/30 bg-white border-slate-100 dark:border-slate-800/50'
                } ${dismissed ? 'opacity-60' : ''}`}
              >
                {unread && (
                  <span className={`absolute left-0 top-4 bottom-4 w-1 rounded-full ${cfg.dot}`} />
                )}

                <div className="flex items-start gap-4 pl-1">
                  <div className={`mt-0.5 p-2 rounded-xl ${cfg.bg} border ${cfg.border} flex-shrink-0`}>
                    <Icon className={`h-4 w-4 ${cfg.color}`} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className={`font-bold text-sm leading-tight ${unread ? '' : 'text-slate-500 dark:text-slate-400'}`}>
                        {n.title}
                      </h4>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {(n.createdAt || n.timestamp) && (
                          <span className="flex items-center gap-1 text-[10px] text-slate-400">
                            <Clock className="h-3 w-3" />
                            {timeAgo(n.createdAt || n.timestamp)}
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${cfg.bg} ${cfg.color}`}>
                          {n.category || n.type || 'INFO'}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {n.message}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    {unread && (
                      <button
                        onClick={() => markRead(n.id)}
                        disabled={markingId === n.id}
                        className="p-1.5 rounded-lg dark:hover:bg-slate-800 hover:bg-slate-100 transition-colors disabled:opacity-50"
                        title="Mark as read"
                      >
                        {markingId === n.id
                          ? <RefreshCw className="h-4 w-4 animate-spin text-slate-400" />
                          : <Check className="h-4 w-4 text-slate-400 hover:text-emerald-400" />
                        }
                      </button>
                    )}
                    {!dismissed && (
                      <button
                        onClick={() => dismiss(n.id)}
                        disabled={dismissingId === n.id}
                        className="p-1.5 rounded-lg dark:hover:bg-slate-800 hover:bg-slate-100 transition-colors disabled:opacity-50"
                        title="Dismiss"
                      >
                        {dismissingId === n.id
                          ? <RefreshCw className="h-4 w-4 animate-spin text-slate-400" />
                          : <X className="h-4 w-4 text-slate-400 hover:text-rose-400" />
                        }
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })
        )}
      </AnimatePresence>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 pb-4">
          <span className="text-[11px] text-slate-400">
            Page {page + 1} of {totalPages} · {totalElements} total
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page <= 0}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white text-xs font-semibold hover:bg-slate-100 transition-colors disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </button>
            <button
              onClick={() => setPage(p => (p + 1 < totalPages ? p + 1 : p))}
              disabled={page + 1 >= totalPages}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white text-xs font-semibold hover:bg-slate-100 transition-colors disabled:opacity-40"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
