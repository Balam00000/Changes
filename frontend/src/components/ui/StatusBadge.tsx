import React from 'react';

interface BadgeConfig {
  label: string;
  cls: string;
}

const STATUS_MAP: Record<string, BadgeConfig> = {
  // User statuses
  ACTIVE:     { label: 'Active',     cls: 'badge-active' },
  PENDING:    { label: 'Pending',    cls: 'badge-pending' },
  INACTIVE:   { label: 'Inactive',   cls: 'badge-inactive' },
  SUSPENDED:  { label: 'Suspended',  cls: 'badge-suspended' },
  LOCKED:     { label: 'Locked',     cls: 'badge-locked' },
  // LC statuses
  DRAFT:      { label: 'Draft',      cls: 'badge bg-slate-500/20 text-slate-400 border border-slate-500/25' },
  ISSUED:     { label: 'Issued',     cls: 'badge-active' },
  AMENDED:    { label: 'Amended',    cls: 'badge bg-sky-500/15 text-sky-400 border border-sky-500/25' },
  UTILIZED:   { label: 'Utilized',   cls: 'badge bg-indigo-500/15 text-indigo-400 border border-indigo-500/25' },
  EXPIRED:    { label: 'Expired',    cls: 'badge badge-inactive' },
  CANCELLED:  { label: 'Cancelled',  cls: 'badge-suspended' },
  // BG statuses
  VALID:      { label: 'Valid',      cls: 'badge-active' },
  CLAIMED:    { label: 'Claimed',    cls: 'badge-pending' },
  // Compliance
  OPEN:       { label: 'Open',       cls: 'badge-pending' },
  CLOSED:     { label: 'Closed',     cls: 'badge-inactive' },
  ESCALATED:  { label: 'Escalated',  cls: 'badge-suspended' },
  MATCHED:    { label: 'Matched',    cls: 'badge-suspended' },
  NO_MATCH:   { label: 'No Match',   cls: 'badge-active' },
  REVIEWING:  { label: 'Reviewing',  cls: 'badge-pending' },
  // Generic
  APPROVED:   { label: 'Approved',   cls: 'badge-active' },
  REJECTED:   { label: 'Rejected',   cls: 'badge-suspended' },
  PROCESSING: { label: 'Processing', cls: 'badge-pending' },
  COMPLETED:  { label: 'Completed',  cls: 'badge-active' },
};

const ROLE_MAP: Record<string, BadgeConfig> = {
  ADMIN:                { label: 'Admin',          cls: 'role-admin' },
  CLIENT:               { label: 'Client',         cls: 'role-client' },
  OPERATIONS:           { label: 'Operations',     cls: 'role-ops' },
  RELATIONSHIP_MANAGER: { label: 'Rel. Manager',   cls: 'role-rm' },
  TREASURY:             { label: 'Treasury',       cls: 'role-treasury' },
  COMPLIANCE:           { label: 'Compliance',     cls: 'role-compliance' },
};

export function StatusBadge({ status }: { status?: string }) {
  const cfg = STATUS_MAP[status?.toUpperCase() || ''] || {
    label: status || '—',
    cls: 'badge bg-slate-500/20 text-slate-400'
  };
  return (
    <span className={cfg.cls}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
      {cfg.label}
    </span>
  );
}

export function RoleBadge({ role }: { role?: string }) {
  const cfg = ROLE_MAP[role || ''] || {
    label: role || '—',
    cls: 'badge bg-slate-500/20 text-slate-400'
  };
  return <span className={cfg.cls}>{cfg.label}</span>;
}
