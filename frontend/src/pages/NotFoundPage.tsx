import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, Frown } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center"
      style={{ background: 'linear-gradient(135deg, #080d1a 0%, #0f172a 100%)' }}>
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="text-center max-w-md mx-auto px-6">
        <div className="text-8xl font-black gradient-text mb-4">404</div>
        <Frown size={48} className="text-slate-700 mx-auto mb-4" />
        <h2 className="text-2xl font-bold text-white mb-2">Page Not Found</h2>
        <p className="text-slate-400 text-sm mb-6">The page you're looking for doesn't exist or has been moved.</p>
        <Link to="/dashboard">
          <button className="btn-primary flex items-center gap-2 mx-auto">
            <Home size={15} /> Back to Dashboard
          </button>
        </Link>
      </motion.div>
    </div>
  );
}
