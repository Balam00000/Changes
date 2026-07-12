import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard, CreditCard, Shield, FileText, Users,
  BookOpen, AlertTriangle, UserCircle, LogOut, ChevronLeft,
  ChevronRight, Briefcase, TrendingUp, Bell, Building2, X,
  Layers, Activity, Settings
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usersApi } from '../../api/index';
import { Role } from '../../types';

const NAV_GROUPS = [
  {
    label: 'Core Modules',
    items: [
      { label: 'Dashboard',          icon: LayoutDashboard, path: '/dashboard',     roles: ['ALL'] },
      { label: 'Letters of Credit',  icon: CreditCard,      path: '/lc',            roles: ['ALL'] },
      { label: 'Bank Guarantees',    icon: Shield,           path: '/guarantees',    roles: ['ALL'] },
      { label: 'Export Bills',       icon: FileText,         path: '/export-bills',  roles: ['ALL'] },
    ]
  },
  {
    label: 'Management',
    items: [
      { label: 'Corporate Clients',  icon: Building2,        path: '/corporate',     roles: ['ADMIN','RELATIONSHIP_MANAGER','TREASURY'] },
      { label: 'Compliance',         icon: AlertTriangle,    path: '/compliance',    roles: ['ADMIN','COMPLIANCE'] },
      { label: 'Analytics',          icon: TrendingUp,       path: '/analytics',     roles: ['ALL'] },
      { label: 'Notifications',      icon: Bell,             path: '/notifications', roles: ['ALL'] },
      { label: 'Reports',            icon: BookOpen,         path: '/reports',       roles: ['ADMIN','TREASURY','OPERATIONS'] },
    ]
  }
];

const ADMIN_ITEMS = [
  { label: 'User Management', icon: Users,    path: '/users',      badge: 'pending' },
  { label: 'Audit Logs',      icon: Activity, path: '/audit-logs', badge: null },
];

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
}

export default function Sidebar({ collapsed, onToggle, mobileOpen, onMobileClose }: SidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (user?.role === 'ADMIN') {
      usersApi.getAll()
        .then(res => {
          const users = res.data?.data || [];
          setPendingCount(users.filter(u => u.status === 'PENDING').length);
        })
        .catch(() => {});
    }
  }, [user?.role, location.pathname]);

  const isActive = (path: string) => location.pathname === path;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const filterItems = (items: typeof NAV_GROUPS[0]['items']) =>
    items.filter(item => item.roles.includes('ALL') || (user?.role && item.roles.includes(user.role)));

  const NavItemEl = ({ item }: { item: typeof NAV_GROUPS[0]['items'][0] }) => {
    const active = isActive(item.path);
    const Icon = item.icon;
    return (
      <NavLink to={item.path} onClick={onMobileClose}>
        <motion.div
          whileHover={{ x: collapsed ? 0 : 3 }}
          className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer ${
            active
              ? 'text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
          style={active ? {
            background: 'linear-gradient(135deg, rgba(99,102,241,0.20), rgba(79,70,229,0.12))',
            boxShadow: 'inset 0 0 0 1px rgba(99,102,241,0.25), 0 4px 12px rgba(99,102,241,0.1)',
          } : {}}
          title={collapsed ? item.label : undefined}
        >
          {active && (
            <motion.div layoutId="activeIndicator"
              className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-r-full bg-indigo-400"
              transition={{ type: 'spring', stiffness: 500, damping: 35 }}
            />
          )}
          <Icon size={17} className={active ? 'text-indigo-400' : 'text-slate-500'} />
          <AnimatePresence>
            {!collapsed && (
              <motion.span
                initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }} className="truncate flex-1 overflow-hidden whitespace-nowrap">
                {item.label}
              </motion.span>
            )}
          </AnimatePresence>
          {active && !collapsed && (
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}
              className="w-1.5 h-1.5 rounded-full bg-indigo-400 flex-shrink-0" />
          )}
        </motion.div>
      </NavLink>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full overflow-hidden">

      {/* ── Logo ─────────────────────────── */}
      <div className={`flex items-center gap-3 px-4 py-4 border-b flex-shrink-0 ${collapsed ? 'justify-center' : ''}`}
        style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
        <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 relative"
          style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)', boxShadow: '0 0 20px rgba(99,102,241,0.45)' }}>
          <Briefcase size={17} className="text-white" />
          <div className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-slate-900 animate-pulse-slow" />
        </div>
        <AnimatePresence>
          {!collapsed && (
            <motion.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.15 }}>
              <div className="font-black text-white text-[15px] leading-tight tracking-tight">TradeVault</div>
              <div className="text-[9px] text-slate-500 font-semibold tracking-[0.15em] uppercase">Enterprise · v1.0</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── User Card ──────────────────── */}
      <AnimatePresence>
        {!collapsed && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}
            className="mx-3 mt-3 mb-1 p-3 rounded-xl flex-shrink-0"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div className="flex items-center gap-2.5">
              <div className="avatar w-8 h-8 text-xs flex-shrink-0 relative">
                {user?.fullName?.[0] || user?.username?.[0] || 'U'}
                <div className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 border border-slate-900" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-white text-xs font-bold truncate leading-snug">{user?.fullName || user?.username}</p>
                <p className="text-slate-500 text-[10px] truncate font-medium">{getRoleLabel(user?.role)}</p>
              </div>
              <NavLink to="/profile" onClick={onMobileClose}>
                <div className="p-1 rounded-lg hover:bg-white/10 text-slate-600 hover:text-slate-300 transition-colors">
                  <Settings size={13} />
                </div>
              </NavLink>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Navigation ─────────────────── */}
      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-4 scrollbar-thin">
        {NAV_GROUPS.map((group) => {
          const visible = filterItems(group.items);
          if (!visible.length) return null;
          return (
            <div key={group.label}>
              {!collapsed && (
                <p className="text-[10px] text-slate-600 font-bold uppercase tracking-[0.12em] px-3 mb-1.5">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {visible.map(item => <NavItemEl key={item.path} item={item} />)}
              </div>
            </div>
          );
        })}

        {/* Admin section */}
        {user?.role === 'ADMIN' && (
          <div>
            {!collapsed && (
              <p className="text-[10px] text-slate-600 font-bold uppercase tracking-[0.12em] px-3 mb-1.5">
                Administration
              </p>
            )}
            <div className="space-y-0.5">
              {ADMIN_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                const count = item.badge === 'pending' ? pendingCount : 0;
                return (
                  <NavLink key={item.path} to={item.path} onClick={onMobileClose}>
                    <motion.div whileHover={{ x: collapsed ? 0 : 3 }}
                      className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer ${
                        active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                      style={active ? {
                        background: 'linear-gradient(135deg, rgba(99,102,241,0.20), rgba(79,70,229,0.12))',
                        boxShadow: 'inset 0 0 0 1px rgba(99,102,241,0.25)',
                      } : {}}
                      title={collapsed ? item.label : undefined}>
                      <Icon size={17} className={active ? 'text-indigo-400' : 'text-slate-500'} />
                      <AnimatePresence>
                        {!collapsed && (
                          <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                            className="flex-1 truncate">
                            {item.label}
                          </motion.span>
                        )}
                      </AnimatePresence>
                      {count > 0 && (
                        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}
                          className="flex-shrink-0 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
                          style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}>
                          {count}
                        </motion.span>
                      )}
                    </motion.div>
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      {/* ── Bottom actions ─────────────── */}
      <div className="px-3 pb-4 pt-2 flex-shrink-0 space-y-0.5"
        style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <NavLink to="/profile" onClick={onMobileClose}>
          <motion.div whileHover={{ x: 2 }}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${isActive('/profile') ? 'text-white' : 'text-slate-400 hover:text-slate-200'}`}
            style={isActive('/profile') ? { background: 'linear-gradient(135deg, rgba(99,102,241,0.20), rgba(79,70,229,0.12))', boxShadow: 'inset 0 0 0 1px rgba(99,102,241,0.25)' } : {}}
          >
            <UserCircle size={17} className={isActive('/profile') ? 'text-indigo-400' : 'text-slate-500'} />
            {!collapsed && <span>My Profile</span>}
          </motion.div>
        </NavLink>
        <motion.button whileHover={{ x: 2 }} onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-400 hover:text-rose-400 transition-all w-full text-left group">
          <LogOut size={17} className="text-slate-500 group-hover:text-rose-400 transition-colors" />
          {!collapsed && <span>Sign Out</span>}
        </motion.button>
      </div>

      {/* Collapse toggle (desktop) */}
      <button onClick={onToggle}
        className="hidden lg:flex absolute -right-3 top-20 w-6 h-6 rounded-full border border-white/12 items-center justify-center text-slate-400 hover:text-white transition-all z-10"
        style={{ background: 'rgba(30,41,59,0.95)', boxShadow: '0 2px 8px rgba(0,0,0,0.4)' }}>
        {collapsed ? <ChevronRight size={11} /> : <ChevronLeft size={11} />}
      </button>
    </div>
  );

  const sidebarBg = 'linear-gradient(180deg, rgba(8,14,31,0.99) 0%, rgba(10,16,32,1) 100%)';
  const sidebarBorder = '1px solid rgba(255,255,255,0.06)';

  return (
    <>
      {/* Mobile overlay */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onMobileClose}
            className="fixed inset-0 z-30 lg:hidden"
            style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }} />
        )}
      </AnimatePresence>

      {/* Desktop sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 68 : 260 }}
        transition={{ duration: 0.25, ease: 'easeInOut' }}
        className="hidden lg:flex flex-col fixed top-0 left-0 h-full z-20"
        style={{ background: sidebarBg, borderRight: sidebarBorder }}>
        {sidebarContent}
      </motion.aside>

      {/* Mobile sidebar */}
      <motion.aside
        initial={{ x: -280 }} animate={{ x: mobileOpen ? 0 : -280 }}
        transition={{ duration: 0.25, ease: 'easeInOut' }}
        className="lg:hidden fixed top-0 left-0 h-full w-64 z-40"
        style={{ background: sidebarBg, borderRight: sidebarBorder }}>
        {sidebarContent}
        <button onClick={onMobileClose}
          className="absolute top-4 right-3 p-1.5 rounded-lg text-slate-400 hover:text-white transition-colors"
          style={{ background: 'rgba(255,255,255,0.08)' }}>
          <X size={15} />
        </button>
      </motion.aside>
    </>
  );
}

function getRoleLabel(role?: Role) {
  if (!role) return 'User';
  const map: Record<Role, string> = {
    ADMIN: 'System Administrator',
    CLIENT: 'Corporate Client',
    OPERATIONS: 'Trade Operations',
    RELATIONSHIP_MANAGER: 'Relationship Manager',
    TREASURY: 'Treasury Manager',
    COMPLIANCE: 'Compliance Officer',
  };
  return map[role] || role || 'User';
}
