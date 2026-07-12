import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, NavLink } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, Search, Menu, ChevronDown, UserCircle, LogOut, Sun, Moon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { notificationsApi } from '../../api/index';
import { Notification, Role } from '../../types';

interface NavbarProps {
  onMobileMenuToggle: () => void;
}

export default function Navbar({ onMobileMenuToggle }: NavbarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen]       = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount]   = useState(0);
  const [searchQuery, setSearchQuery]   = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>(
    (localStorage.getItem('theme') as 'light' | 'dark') || 'dark'
  );
  const dropRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  // Fetch notifications
  useEffect(() => {
    notificationsApi.getAll({ page: 0, size: 8 })
      .then(res => {
        const list = (res.data?.data as any)?.content || res.data?.data || [];
        setNotifications(list.slice(0, 6));
        setUnreadCount(list.filter((n: Notification) => n.status === 'UNREAD').length);
      })
      .catch(() => {});
  }, []);

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) setDropdownOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleLogout = () => { logout(); navigate('/login'); };

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    localStorage.setItem('theme', nextTheme);
    if (nextTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  return (
    <header className="h-16 flex items-center px-4 lg:px-6 border-b border-white/8 gap-4 sticky top-0 z-10"
      style={{ background: 'rgba(15,23,42,0.95)', backdropFilter: 'blur(12px)' }}>

      {/* Mobile menu toggle */}
      <button onClick={onMobileMenuToggle}
        className="lg:hidden p-2 rounded-lg hover:bg-white/8 text-slate-400 hover:text-white transition-colors">
        <Menu size={20} />
      </button>

      {/* Search bar */}
      <div className="flex-1 max-w-md relative hidden sm:block">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          placeholder="Search instruments, clients, references…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-white/5 border border-white/8 rounded-xl pl-9 pr-4 py-2 text-sm text-slate-300 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-brand-500/40 focus:border-brand-500/40 transition-all"
        />
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-2 ml-auto">

        {/* Theme Toggle */}
        <button onClick={toggleTheme}
          className="p-2 rounded-xl hover:bg-white/8 text-slate-400 hover:text-white transition-all"
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}>
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        {/* Notification bell */}
        <div ref={notifRef} className="relative">
          <button onClick={() => setNotifOpen(!notifOpen)}
            className="relative p-2 rounded-xl hover:bg-white/8 text-slate-400 hover:text-white transition-all">
            <Bell size={18} />
            {unreadCount > 0 && (
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}
                className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-0.5 rounded-full bg-rose-500 text-[9px] font-bold text-white flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </motion.span>
            )}
          </button>

          <AnimatePresence>
            {notifOpen && (
              <motion.div initial={{ opacity: 0, y: 8, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 top-12 w-80 glass-card overflow-hidden z-50 border border-white/12">
                <div className="px-4 py-3 border-b border-white/8 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">Notifications</span>
                  {unreadCount > 0 && <span className="badge badge-pending text-[10px]">{unreadCount} new</span>}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-white/5">
                  {notifications.length === 0 ? (
                    <div className="py-8 text-center text-slate-500 text-sm">No notifications</div>
                  ) : notifications.map((n, i) => (
                    <div key={i} className={`px-4 py-3 hover:bg-white/5 transition-colors cursor-pointer ${n.status === 'UNREAD' ? 'bg-brand-500/5' : ''}`}>
                      <p className="text-sm text-slate-300 leading-snug">{n.message || n.title}</p>
                      <p className="text-xs text-slate-600 mt-1">{n.category || 'System'}</p>
                    </div>
                  ))}
                </div>
                <div className="px-4 py-2 border-t border-white/8">
                  <NavLink to="/notifications" onClick={() => setNotifOpen(false)}
                    className="text-xs text-brand-400 hover:text-brand-300 font-medium">
                    View all notifications →
                  </NavLink>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* User dropdown */}
        <div ref={dropRef} className="relative">
          <button onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-2.5 pl-1 pr-3 py-1.5 rounded-xl hover:bg-white/8 transition-all">
            <div className="avatar w-8 h-8 text-xs">{user?.fullName?.[0] || user?.username?.[0] || 'U'}</div>
            <div className="hidden sm:block text-left">
              <p className="text-sm font-semibold text-white leading-tight max-w-[120px] truncate">{user?.fullName || user?.username}</p>
              <p className="text-[10px] text-slate-500 truncate">{getRoleLabel(user?.role)}</p>
            </div>
            <ChevronDown size={14} className={`text-slate-500 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          <AnimatePresence>
            {dropdownOpen && (
              <motion.div initial={{ opacity: 0, y: 8, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 top-12 w-60 glass-card overflow-hidden z-50 border border-white/12">

                {/* User info */}
                <div className="px-4 py-3 border-b border-white/8 bg-white/3">
                  <p className="text-sm font-semibold text-white">{user?.fullName}</p>
                  <p className="text-xs text-slate-500">{user?.email}</p>
                  <div className="mt-2">
                    <span className={getRoleBadgeClass(user?.role)}>{getRoleLabel(user?.role)}</span>
                  </div>
                </div>

                {/* Menu items */}
                <div className="py-1.5">
                  <NavLink to="/profile" onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-slate-300 hover:text-white hover:bg-white/8 transition-colors">
                    <UserCircle size={15} className="text-slate-500" />
                    My Profile
                  </NavLink>
                  <NavLink to="/notifications" onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-slate-300 hover:text-white hover:bg-white/8 transition-colors">
                    <Bell size={15} className="text-slate-500" />
                    Notifications
                    {unreadCount > 0 && <span className="ml-auto badge badge-pending text-[10px]">{unreadCount}</span>}
                  </NavLink>
                  <div className="border-t border-white/8 mt-1 pt-1">
                    <button onClick={handleLogout}
                      className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors">
                      <LogOut size={15} />
                      Sign Out
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}

function getRoleLabel(role?: Role) {
  if (!role) return 'User';
  const map: Record<Role, string> = {
    ADMIN: 'System Admin',
    CLIENT: 'Corporate Client',
    OPERATIONS: 'Trade Operations',
    RELATIONSHIP_MANAGER: 'Relationship Manager',
    TREASURY: 'Treasury Manager',
    COMPLIANCE: 'Compliance Officer'
  };
  return map[role] || role || 'User';
}

function getRoleBadgeClass(role?: Role) {
  if (!role) return 'badge bg-slate-500/15 text-slate-400';
  const map: Record<Role, string> = {
    ADMIN: 'role-admin',
    CLIENT: 'role-client',
    OPERATIONS: 'role-ops',
    RELATIONSHIP_MANAGER: 'role-rm',
    TREASURY: 'role-treasury',
    COMPLIANCE: 'role-compliance'
  };
  return map[role] || 'badge bg-slate-500/15 text-slate-400';
}
