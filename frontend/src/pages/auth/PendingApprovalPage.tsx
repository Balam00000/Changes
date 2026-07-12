import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Clock, ShieldAlert, Mail, ArrowLeft, CheckCircle } from 'lucide-react';

const STEPS = [
  { icon: CheckCircle, label: 'Registration Submitted', status: 'done',    color: 'text-emerald-400', bg: 'bg-emerald-500/15 border-emerald-500/25' },
  { icon: Clock,       label: 'Awaiting Admin Review',  status: 'current', color: 'text-amber-400',   bg: 'bg-amber-500/15 border-amber-500/25' },
  { icon: Mail,        label: 'Account Activation',     status: 'pending', color: 'text-slate-500',   bg: 'bg-slate-500/10 border-slate-500/20' },
];

export default function PendingApprovalPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6"
      style={{ background: 'linear-gradient(135deg, #080d1a 0%, #0f172a 60%, #0d0f1f 100%)' }}>
      
      {/* Background effects */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="orb orb-indigo w-96 h-96" style={{ top: '-5%', left: '50%', transform: 'translateX(-50%)', opacity: 0.15 }} />
        <div className="absolute inset-0 bg-grid opacity-20" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
        className="w-full max-w-md relative z-10 text-center"
      >
        {/* Animated clock icon */}
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
          className="relative w-24 h-24 mx-auto mb-6"
        >
          <div className="absolute inset-0 rounded-full border-2 border-dashed border-amber-500/30" />
          <div className="absolute inset-3 rounded-full flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, rgba(245,158,11,0.2), rgba(245,158,11,0.1))', border: '2px solid rgba(245,158,11,0.3)' }}>
            <Clock size={30} className="text-amber-400" />
          </div>
        </motion.div>

        <div className="glass-card p-8">
          {/* Alert badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/12 border border-amber-500/25 mb-4">
            <ShieldAlert size={14} className="text-amber-400" />
            <span className="text-xs font-semibold text-amber-400 uppercase tracking-wider">Pending Approval</span>
          </div>

          <h1 className="text-2xl font-bold text-white mb-3">Registration Submitted</h1>
          <p className="text-slate-400 text-sm leading-relaxed mb-6">
            Your account has been created and is currently <strong className="text-amber-400">pending administrator review</strong>. You'll receive access once an admin approves your registration.
          </p>

          {/* Approval steps */}
          <div className="space-y-3 mb-6 text-left">
            {STEPS.map((step, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.2 + i * 0.1 }}
                className={`flex items-center gap-3 p-3 rounded-xl border ${step.bg}`}
              >
                <step.icon size={16} className={step.color} />
                <span className={`text-sm font-medium ${step.status === 'pending' ? 'text-slate-600' : 'text-slate-300'}`}>
                  {step.label}
                </span>
                {step.status === 'current' && (
                  <div className="ml-auto flex gap-1">
                    {[0, 0.15, 0.3].map((d, j) => (
                      <motion.div key={j} className="w-1.5 h-1.5 rounded-full bg-amber-400"
                        animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: d }} />
                    ))}
                  </div>
                )}
                {step.status === 'done' && (
                  <CheckCircle size={14} className="ml-auto text-emerald-400" />
                )}
              </motion.div>
            ))}
          </div>

          {/* Info box */}
          <div className="p-3.5 rounded-xl bg-slate-800/60 border border-white/8 mb-5">
            <p className="text-xs text-slate-500 leading-relaxed">
              Typical review time is <span className="text-slate-400 font-medium">1–2 business hours</span>. 
              If your account is not activated within 24 hours, please contact your bank relationship manager.
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-3">
            <Link to="/login">
              <button className="btn-primary w-full flex items-center justify-center gap-2">
                <ArrowLeft size={15} /> Return to Sign In
              </button>
            </Link>
          </div>
        </div>

        <p className="text-xs text-slate-700 mt-4">
          TradeVault · Enterprise Trade Finance Platform
        </p>
      </motion.div>
    </div>
  );
}
