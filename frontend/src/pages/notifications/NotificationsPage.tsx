import React, { useState, useEffect } from 'react';
import { Bell, Check, RefreshCw } from 'lucide-react';
import { notificationsApi } from '../../api/index';
import { useAuth } from '../../context/AuthContext';
import { Notification } from '../../types';
import toast from 'react-hot-toast';

export default function NotificationsPage() {
  const { user } = useAuth();
  const [notifications, setNotifs] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifs = async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const res = await notificationsApi.getForUser(user.id);
      const list = res.data?.data || [];
      setNotifs(list);
    } catch {
      toast.error('Failed to load notifications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchNotifs(); }, [user?.id]);

  const unread = notifications.filter(n => n.status === 'UNREAD').length;

  const handleMarkRead = async (id: number) => {
    try {
      await notificationsApi.markRead(id);
      fetchNotifs();
    } catch { /* silent */ }
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-3xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Bell size={22} className="text-brand-400" /> Notifications
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            {unread > 0 ? `${unread} unread notification${unread > 1 ? 's' : ''}` : 'All caught up!'}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchNotifs} className="btn-secondary py-2 flex items-center gap-2">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="glass-card overflow-hidden divide-y divide-white/5">
        {loading ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-14 rounded-xl" />)}
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-16 text-center">
            <Bell size={36} className="text-slate-700 mx-auto mb-3" />
            <p className="text-slate-400 font-semibold">No notifications</p>
            <p className="text-slate-600 text-sm mt-1">You're all caught up!</p>
          </div>
        ) : notifications.map((n, i) => (
          <div
            key={n.id || i}
            className={`flex items-start gap-4 px-5 py-4 hover:bg-white/3 transition-colors ${n.status === 'UNREAD' ? 'bg-brand-500/4' : ''}`}
          >
            <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1.5 ${n.status === 'UNREAD' ? 'bg-brand-400 animate-pulse' : 'bg-slate-700'}`} />
            <div className="flex-1 min-w-0">
              <p className={`text-sm leading-snug ${n.status === 'UNREAD' ? 'text-white font-medium' : 'text-slate-400'}`}>
                {n.message || n.title || 'System notification'}
              </p>
              <div className="flex items-center gap-3 mt-1.5">
                <span className={`badge text-[10px] ${
                  n.category === 'EXPIRY'     ? 'bg-rose-500/15 text-rose-400 border-rose-500/25' :
                  n.category === 'COMPLIANCE' ? 'bg-orange-500/15 text-orange-400 border-orange-500/25' :
                  n.category === 'APPROVAL'   ? 'bg-amber-500/15 text-amber-400 border-amber-500/25' :
                  'bg-slate-500/15 text-slate-500 border-slate-500/25'
                }`}>{n.category || 'System'}</span>
                {n.createdAt && (
                  <span className="text-xs text-slate-700">
                    {new Date(n.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                )}
              </div>
            </div>
            {n.status === 'UNREAD' && (
              <button
                onClick={() => handleMarkRead(n.id)}
                className="p-1.5 rounded-lg bg-brand-500/10 text-brand-400 hover:bg-brand-500/20 transition-colors flex-shrink-0"
                title="Mark as read"
              >
                <Check size={13} />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
