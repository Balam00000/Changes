import React, { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import { authApi } from '../../api';
import { useAuth } from '../../context/AuthContext';

export default function AppLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { updateUser } = useAuth();

  // Use a ref so we can call the latest updateUser without it being a reactive dependency.
  // If we put updateUser directly in deps, it recreates on every call (its useCallback
  // depends on state.user), causing an infinite sync → re-render loop → sidebar blink.
  const updateUserRef = React.useRef(updateUser);
  React.useEffect(() => { updateUserRef.current = updateUser; });

  useEffect(() => {
    authApi.me()
      .then(res => {
        const raw: any = res.data?.data;
        if (raw) {
          // Normalize: backend sends corporateClientId, frontend expects clientId
          updateUserRef.current({
            ...raw,
            clientId: raw.clientId ?? raw.corporateClientId ?? null,
          });
        }
      })
      .catch(() => {});
  }, []); // ← run once on mount only

  return (
    <div className="flex min-h-screen" style={{ background: 'linear-gradient(135deg, #060c1a 0%, #080e1f 40%, #0a0f20 70%, #060b18 100%)' }}>
      {/* Background layer — fixed orbs + grid */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {/* Grid */}
        <div className="absolute inset-0 bg-grid opacity-30" />
        {/* Ambient orbs */}
        <div className="orb orb-indigo w-[600px] h-[600px]" style={{ top: '-15%', left: '-8%', opacity: 0.18 }} />
        <div className="orb orb-purple w-[400px] h-[400px]" style={{ top: '50%', right: '-6%', opacity: 0.13 }} />
        <div className="orb orb-emerald w-[300px] h-[300px]" style={{ bottom: '5%', left: '35%', opacity: 0.08 }} />
        {/* Subtle noise texture via radial gradient dots */}
        <div className="absolute inset-0" style={{
          backgroundImage: 'radial-gradient(rgba(99,102,241,0.03) 1px, transparent 1px)',
          backgroundSize: '32px 32px'
        }} />
      </div>

      {/* Sidebar */}
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />

      {/* Main content area */}
      <motion.div
        animate={{ marginLeft: sidebarCollapsed ? '68px' : '260px' }}
        transition={{ duration: 0.25, ease: 'easeInOut' }}
        className="flex-1 flex flex-col min-w-0 relative"
      >
        {/* Mobile: no margin */}
        <div className="lg:hidden" style={{ marginLeft: 0 }} />

        <Navbar onMobileMenuToggle={() => setMobileOpen(!mobileOpen)} />

        <main className="flex-1 overflow-x-hidden">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="page-wrapper"
          >
            <Outlet />
          </motion.div>
        </main>

        {/* Footer */}
        <footer className="px-6 py-3 border-t border-white/5 text-center">
          <p className="text-xs text-slate-700">
            © 2024 TradeVault · Enterprise Trade Finance Platform · v1.0.0
          </p>
        </footer>
      </motion.div>
    </div>
  );
}
