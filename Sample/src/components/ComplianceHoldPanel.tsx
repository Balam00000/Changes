import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldAlert, X, CheckCircle2, Ban } from 'lucide-react';

/**
 * Structured "Compliance Hold" notification panel.
 *
 * Replaces the raw backend popup text (e.g. "COMPLIANCE_HOLD: Letter of Credit 'LC-2026-8918' has an
 * unresolved sanctions screening flag. A Compliance Manager must clear or block this entity before
 * status can be advanced.") with an alert banner / warning card that breaks the message into
 * Entity, Issue, and Action Required sections.
 */

export interface ParsedComplianceHold {
  entity: string;     // e.g. "Letter of Credit (LC-2026-8918)"
  raw: string;
}

/** Detects and parses a backend compliance-hold message. Returns null if the message is not a hold. */
export function parseComplianceHold(message?: string | null): ParsedComplianceHold | null {
  if (!message || !message.includes('COMPLIANCE_HOLD')) return null;

  // Strip the "COMPLIANCE_HOLD:" prefix.
  const body = message.replace(/^.*COMPLIANCE_HOLD:\s*/i, '').trim();

  // Try to extract "<Entity Type> '<REF>'" from the leading part of the sentence.
  const match = body.match(/^(.*?)\s+'([^']+)'/);
  let entity = 'This transaction';
  if (match) {
    entity = `${match[1].trim()} (${match[2].trim()})`;
  }
  return { entity, raw: message };
}

interface Props {
  message?: string | null;
  onDismiss?: () => void;
}

export default function ComplianceHoldPanel({ message, onDismiss }: Props) {
  const parsed = parseComplianceHold(message);

  return (
    <AnimatePresence>
      {parsed && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          role="alert"
          className="rounded-2xl border border-amber-500/30 bg-amber-500/10 overflow-hidden"
        >
          {/* Alert banner header */}
          <div className="flex items-center justify-between px-4 py-3 bg-amber-500/15 border-b border-amber-500/20">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-500" />
              <span className="font-black text-sm text-amber-600 dark:text-amber-400 tracking-tight">
                Compliance Hold
              </span>
            </div>
            {onDismiss && (
              <button
                onClick={onDismiss}
                className="p-1 rounded-lg hover:bg-amber-500/20 transition-colors"
                aria-label="Dismiss"
              >
                <X className="h-4 w-4 text-amber-500" />
              </button>
            )}
          </div>

          {/* Structured body */}
          <div className="px-4 py-3 space-y-3 text-xs">
            <div className="space-y-0.5">
              <span className="text-[10px] uppercase font-bold tracking-wider text-amber-600/70 dark:text-amber-400/70">
                Entity
              </span>
              <p className="font-bold text-slate-800 dark:text-slate-100">{parsed.entity}</p>
            </div>

            <div className="space-y-0.5">
              <span className="text-[10px] uppercase font-bold tracking-wider text-amber-600/70 dark:text-amber-400/70">
                Issue
              </span>
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                An unresolved sanctions screening flag was detected for this entity.
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] uppercase font-bold tracking-wider text-amber-600/70 dark:text-amber-400/70">
                Action Required
              </span>
              <div className="flex flex-col gap-1.5">
                <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Clear the screening flag, or
                </span>
                <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  <Ban className="h-3.5 w-3.5 text-rose-500" /> Block the entity
                </span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 border-t border-amber-500/20 pt-2.5">
              The transaction status cannot be advanced until a Compliance Manager completes this review
              in the Compliance module.
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
