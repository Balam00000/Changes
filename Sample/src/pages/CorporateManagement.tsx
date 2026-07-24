import React, { useState, useEffect, FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, Plus, RefreshCw, X, ChevronDown, ChevronUp,
  Pencil, Search, AlertTriangle, CreditCard,
  Globe2, Hash, ShieldCheck, Eye, Trash2
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';

const FACILITY_TYPES = [
  { value: 'LETTER_OF_CREDIT_FACILITY', label: 'Letter of Credit Facility' },
  { value: 'GUARANTEE_FACILITY', label: 'Guarantee Facility' },
  { value: 'EXPORT_FINANCE_FACILITY', label: 'Export Finance Facility' },
];

const CURRENCIES = ['USD', 'EUR', 'GBP', 'AED', 'SAR', 'INR', 'SGD', 'CHF'];
// Matches backend enum CorporateClientStatus
const CLIENT_STATUSES = ['ACTIVE', 'RESTRICTED', 'BLACKLISTED'];
// Matches backend enum KYCStatus
const KYC_STATUSES = ['PENDING', 'VERIFIED', 'EXPIRED'];
// Matches backend enum CreditFacilityStatus
const FACILITY_STATUSES = ['ACTIVE', 'SUSPENDED', 'EXPIRED'];

const fmtMoney = (n: number | string) =>
  Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });

const statusBadge = (s: string) => {
  const map: Record<string, string> = {
    ACTIVE: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
    RESTRICTED: 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
    BLACKLISTED: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
  };
  return map[s] || 'bg-slate-500/10 text-slate-400 border border-slate-500/20';
};

const kycBadge = (s: string) => {
  const map: Record<string, string> = {
    VERIFIED: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
    PENDING: 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
    EXPIRED: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
  };
  return map[s] || 'bg-slate-500/10 text-slate-400 border border-slate-500/20';
};

const facilityBadge = (s: string) => {
  const map: Record<string, string> = {
    ACTIVE: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
    EXPIRED: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
    SUSPENDED: 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
    INACTIVE: 'bg-slate-500/10 text-slate-400 border border-slate-500/20',
  };
  return map[s] || map.INACTIVE;
};

const utilization = (limit: number, used: number) => {
  if (!limit || limit === 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
};

interface EmptyStateProps {
  icon: any;
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}

const EmptyState = ({ icon: Icon, title, subtitle, action }: EmptyStateProps) => (
  <div className="flex flex-col items-center justify-center py-20 text-center space-y-3">
    <div className="h-14 w-14 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
      <Icon className="h-7 w-7 text-slate-400" />
    </div>
    <p className="font-bold text-slate-600 dark:text-slate-300">{title}</p>
    <p className="text-xs text-slate-400 max-w-xs">{subtitle}</p>
    {action}
  </div>
);

export default function CorporateManagement() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isRM = user?.role === 'RELATIONSHIP_MANAGER';
  // Backend restricts corporate/facility writes to ADMIN only.
  const canWrite = isAdmin;

  // State
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expandedClient, setExpandedClient] = useState<number | null>(null);
  const [clientFacilities, setClientFacilities] = useState<Record<number, any[]>>({});
  const [loadingFacilities, setLoadingFacilities] = useState<Record<number, boolean>>({});

  // Modals
  const [showClientModal, setShowClientModal] = useState(false);
  const [editClient, setEditClient] = useState<any | null>(null);
  const [showFacilityModal, setShowFacilityModal] = useState(false);
  const [facilityForClient, setFacilityForClient] = useState<any | null>(null);
  const [editFacility, setEditFacility] = useState<any | null>(null);

  // Forms
  const [clientForm, setClientForm] = useState<any>({
    companyName: '', country: '', taxId: '', creditLimit: '', status: 'ACTIVE',
    kycStatus: 'PENDING', relationshipManagerId: ''
  });
  const [relationshipManagers, setRelationshipManagers] = useState<any[]>([]);
  const [facilityForm, setFacilityForm] = useState<any>({
    facilityType: 'LETTER_OF_CREDIT_FACILITY', limitAmount: '',
    currency: 'USD', expiryDate: '', status: 'ACTIVE'
  });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Fetch Clients
  const fetchClients = async () => {
    try {
      setLoading(true);
      const res = await api.get('/corporates');
      setClients(res.data.data || []);
    } catch (err: any) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to load corporate clients.');
    } finally {
      setLoading(false);
    }
  };

  // Fetch Relationship Managers (Admins can assign them)
  const fetchRelationshipManagers = async () => {
    try {
      const res = await api.get('/users');
      const users = res.data.data || [];
      // Only Admin-approved (ACTIVE) Relationship Managers may be assigned. Pending/suspended RMs are excluded.
      setRelationshipManagers(users.filter((u: any) => u.role === 'RELATIONSHIP_MANAGER' && u.status === 'ACTIVE'));
    } catch (err: any) {
      console.error(err);
    }
  };

  const fetchFacilitiesForClient = async (clientId: number) => {
    try {
      setLoadingFacilities(prev => ({ ...prev, [clientId]: true }));
      const res = await api.get(`/corporates/${clientId}/facilities`);
      setClientFacilities(prev => ({ ...prev, [clientId]: res.data.data || [] }));
    } catch (err: any) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to load credit facilities.');
    } finally {
      setLoadingFacilities(prev => ({ ...prev, [clientId]: false }));
    }
  };

  useEffect(() => {
    fetchClients();
    if (isAdmin) {
      fetchRelationshipManagers();
    }
  }, [isAdmin]);

  const handleExpandToggle = (clientId: number) => {
    if (expandedClient === clientId) {
      setExpandedClient(null);
    } else {
      setExpandedClient(clientId);
      if (!clientFacilities[clientId]) {
        fetchFacilitiesForClient(clientId);
      }
    }
  };

  const openCreateClient = () => {
    setEditClient(null);
    setClientForm({
      companyName: '', country: '', taxId: '', creditLimit: '0', status: 'ACTIVE',
      kycStatus: 'PENDING', relationshipManagerId: ''
    });
    setFormError('');
    setShowClientModal(true);
  };

  const openEditClient = (c: any) => {
    setEditClient(c);
    setClientForm({
      companyName: c.companyName,
      country: c.country,
      taxId: c.taxId,
      creditLimit: c.creditLimit,
      status: c.status,
      kycStatus: c.kycStatus || 'PENDING',
      relationshipManagerId: c.relationshipManagerId || ''
    });
    setFormError('');
    setShowClientModal(true);
  };

  const handleClientSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        ...clientForm,
        creditLimit: parseFloat(clientForm.creditLimit) || 0,
        relationshipManagerId: clientForm.relationshipManagerId ? parseInt(clientForm.relationshipManagerId) : null
      };
      if (editClient) {
        await api.put(`/corporates/${editClient.id}`, payload);
        toast.success('Corporate client updated.');
      } else {
        await api.post('/corporates', payload);
        toast.success('Corporate client created.');
      }
      setShowClientModal(false);
      fetchClients();
    } catch (err: any) {
      console.error(err);
      const msg = err.response?.data?.message || 'Failed to save corporate client.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClient = async (c: any) => {
    if (!window.confirm(`Delete corporate client "${c.companyName}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/corporates/${c.id}`);
      toast.success(`Corporate client "${c.companyName}" deleted.`);
      if (expandedClient === c.id) setExpandedClient(null);
      fetchClients();
    } catch (err: any) {
      console.error(err);
      // Backend returns a clear message listing dependencies that block deletion.
      toast.error(err.response?.data?.message || 'Failed to delete corporate client.');
    }
  };

  const handleDeleteFacility = async (clientId: number, f: any) => {
    if (!window.confirm(`Delete this ${f.facilityType?.replace(/_/g, ' ') || 'credit'} facility? This cannot be undone.`)) return;
    try {
      await api.delete(`/corporates/facilities/${f.id}`);
      toast.success('Credit facility deleted.');
      fetchFacilitiesForClient(clientId);
    } catch (err: any) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to delete credit facility.');
    }
  };

  const openCreateFacility = (c: any) => {
    setFacilityForClient(c);
    setEditFacility(null);
    setFacilityForm({
      facilityType: 'LETTER_OF_CREDIT_FACILITY', limitAmount: '',
      currency: 'USD', expiryDate: '', status: 'ACTIVE'
    });
    setFormError('');
    setShowFacilityModal(true);
  };

  const openEditFacility = (c: any, f: any) => {
    setFacilityForClient(c);
    setEditFacility(f);
    setFacilityForm({
      facilityType: f.facilityType,
      limitAmount: f.limitAmount,
      currency: f.currency,
      expiryDate: f.expiryDate,
      status: f.status
    });
    setFormError('');
    setShowFacilityModal(true);
  };

  const handleFacilitySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        ...facilityForm,
        limitAmount: parseFloat(facilityForm.limitAmount) || 0
      };
      if (editFacility) {
        await api.put(`/corporates/facilities/${editFacility.id}`, payload);
        toast.success('Credit facility updated.');
      } else {
        // Backend expects clientId as a request param, facility fields in the body.
        await api.post('/corporates/facilities', payload, { params: { clientId: facilityForClient.id } });
        toast.success('Credit facility created.');
      }
      setShowFacilityModal(false);
      fetchFacilitiesForClient(facilityForClient.id);
    } catch (err: any) {
      console.error(err);
      const msg = err.response?.data?.message || 'Failed to save facility.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const filteredClients = clients.filter(c =>
    (c.companyName || '').toLowerCase().includes(search.toLowerCase()) ||
    (c.country || '').toLowerCase().includes(search.toLowerCase()) ||
    (c.taxId || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b dark:border-slate-900 pb-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Corporate Client Directory</h1>
          <p className="text-xs text-slate-400 mt-1">Manage global enterprise customers, assign relationship managers, and configure credit facility limits</p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchClients} className="p-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white hover:bg-slate-100 transition-colors">
            <RefreshCw className="h-4 w-4" />
          </button>
          {canWrite && (
            <button
              onClick={openCreateClient}
              className="px-4 py-2.5 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-300 border border-brand-500/25 font-extrabold text-xs transition-all shadow-xs flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" /> Add Corporate Client
            </button>
          )}
        </div>
      </div>

      {/* SEARCH */}
      <div className="relative max-w-md">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          placeholder="Search by company name, country, tax registry id..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
      </div>

      {/* LIST */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map(n => (
            <div key={n} className="h-20 bg-slate-100 dark:bg-slate-900 rounded-2xl animate-pulse"></div>
          ))}
        </div>
      ) : filteredClients.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No Corporate Clients found"
          subtitle="Add enterprise customers and map credit limits to unlock Letter of Credit / Bank Guarantee workspace applications."
          action={canWrite && <button onClick={openCreateClient} className="px-4 py-2 rounded-xl bg-brand-500 text-white text-xs font-bold hover:bg-brand-600">Create Client Profile</button>}
        />
      ) : (
        <div className="space-y-4">
          {filteredClients.map(c => {
            const isExpanded = expandedClient === c.id;
            return (
              <div key={c.id} className="glass-card rounded-3xl overflow-hidden border dark:border-slate-900 border-slate-200/60 shadow-sm transition-all duration-300">

                {/* Client Main row */}
                <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="h-12 w-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 text-indigo-500">
                      <Building2 className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-sm text-slate-800 dark:text-slate-100">{c.companyName}</h3>
                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-slate-400">
                        <span className="flex items-center gap-1"><Globe2 className="h-3.5 w-3.5" /> {c.country}</span>
                        <span className="flex items-center gap-1"><Hash className="h-3.5 w-3.5" /> Registry ID: {c.taxId}</span>
                        <span className="flex items-center gap-1"><CreditCard className="h-3.5 w-3.5 text-brand-500" /> Limit: USD {fmtMoney(c.creditLimit)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end md:self-auto">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${kycBadge(c.kycStatus)}`}>
                      <ShieldCheck className="h-3 w-3" /> KYC: {c.kycStatus || 'PENDING'}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${statusBadge(c.status)}`}>{c.status}</span>

                    <div className="flex items-center gap-1.5">
                      {canWrite && (
                        <button
                          onClick={() => openEditClient(c)}
                          className="p-2 rounded-xl border dark:border-slate-800 border-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 transition-colors"
                          title="Edit Client"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {canWrite && (
                        <button
                          onClick={() => handleDeleteClient(c)}
                          className="p-2 rounded-xl border dark:border-slate-800 border-slate-200 hover:bg-rose-500/10 hover:border-rose-500/30 text-slate-400 hover:text-rose-500 transition-colors"
                          title="Delete Client"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        onClick={() => handleExpandToggle(c.id)}
                        className="p-2 rounded-xl border dark:border-slate-800 border-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 transition-colors flex items-center gap-1.5 font-semibold text-[11px]"
                      >
                        <Eye className="h-4 w-4" /> Facilities
                        {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Facilities Sub-panel Expanded */}
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: 'auto' }}
                      exit={{ height: 0 }}
                      className="border-t dark:border-slate-900 border-slate-200 bg-slate-50/50 dark:bg-slate-950/20"
                    >
                      <div className="p-6 space-y-4">
                        <div className="flex justify-between items-center pb-2 border-b dark:border-slate-900/60 border-slate-200">
                          <h4 className="font-bold text-xs uppercase tracking-wider text-slate-450 dark:text-slate-400">Trade Finance Credit Facilities</h4>
                          {canWrite && (
                            <button
                              onClick={() => openCreateFacility(c)}
                              className="px-2.5 py-1.5 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-300 border border-brand-500/25 font-extrabold text-[10px] transition-all shadow-xs flex items-center gap-1"
                            >
                              <Plus className="h-3.5 w-3.5" /> Configure Facility
                            </button>
                          )}
                        </div>

                        {loadingFacilities[c.id] ? (
                          <div className="flex items-center gap-2 text-xs text-slate-400 py-4"><RefreshCw className="h-4 w-4 animate-spin text-brand-500" /> Retrieving active limits...</div>
                        ) : !clientFacilities[c.id] || clientFacilities[c.id].length === 0 ? (
                          <p className="text-xs text-slate-400 italic py-4">No active credit facilities assigned. Create one to enable LC / BG issuing.</p>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {clientFacilities[c.id].map(fac => {
                              const utilPct = utilization(fac.limitAmount, fac.utilizedAmount);
                              return (
                                <div key={fac.id} className="p-4 rounded-2xl dark:bg-slate-900/40 bg-white border dark:border-slate-900 border-slate-200 shadow-sm relative overflow-hidden flex flex-col justify-between gap-3">
                                  <div>
                                    <div className="flex justify-between items-start">
                                      <span className="text-xs font-extrabold uppercase tracking-wide text-indigo-500">{fac.facilityType?.replace(/_/g, ' ')}</span>
                                      <span className={`px-2 py-0.5 rounded text-[8px] font-extrabold ${facilityBadge(fac.status)}`}>{fac.status}</span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400 mt-2">
                                      <div>Limit Amount: <strong className="text-slate-700 dark:text-slate-200">{fac.currency} {fmtMoney(fac.limitAmount)}</strong></div>
                                      <div>Utilized: <strong className="text-slate-750 dark:text-slate-200">{fac.currency} {fmtMoney(fac.utilizedAmount)}</strong></div>
                                      <div className="col-span-2">Expiry Date: <strong className="text-slate-700 dark:text-slate-200">{fac.expiryDate}</strong></div>
                                    </div>
                                  </div>

                                  <div>
                                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                      <div className="bg-brand-500 h-full" style={{ width: `${utilPct}%` }}></div>
                                    </div>
                                    <div className="flex justify-between items-center mt-2">
                                      <span className="text-[9px] font-bold text-slate-455 dark:text-slate-400">{utilPct}% Utilized</span>
                                      {canWrite && (
                                        <div className="flex gap-1">
                                          <button onClick={() => openEditFacility(c, fac)} title="Edit Facility" className="p-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-700"><Pencil className="h-3.5 w-3.5" /></button>
                                          <button onClick={() => handleDeleteFacility(c.id, fac)} title="Delete Facility" className="p-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-rose-500"><Trash2 className="h-3.5 w-3.5" /></button>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}

      {/* CLIENT MODAL */}
      <AnimatePresence>
        {showClientModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowClientModal(false)} className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" />
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="w-full max-w-md rounded-3xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white shadow-2xl relative z-10 p-6 space-y-4">
              <div className="flex justify-between items-center border-b dark:border-slate-800 pb-3">
                <h4 className="font-extrabold text-sm">{editClient ? 'Edit Corporate Profile' : 'Add Corporate Client'}</h4>
                <button onClick={() => setShowClientModal(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4.5 w-4.5" /></button>
              </div>

              {formError && <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-500 text-xs flex gap-2"><AlertTriangle className="h-4.5 w-4.5 flex-shrink-0" /><p>{formError}</p></div>}

              <form onSubmit={handleClientSubmit} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="font-bold text-slate-400">Corporate Company Name</label>
                  <input type="text" placeholder="e.g. Nexus Electronics Corp" value={clientForm.companyName} onChange={e => setClientForm({ ...clientForm, companyName: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none" required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">Country Location</label>
                    <input type="text" placeholder="e.g. Singapore" value={clientForm.country} onChange={e => setClientForm({ ...clientForm, country: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none" required />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">Tax ID Registry</label>
                    <input type="text" placeholder="e.g. SG-12009-X" value={clientForm.taxId} onChange={e => setClientForm({ ...clientForm, taxId: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none" required />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">Overall Credit limit (USD)</label>
                    <input type="number" placeholder="Credit limit" value={clientForm.creditLimit} onChange={e => setClientForm({ ...clientForm, creditLimit: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none" required />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">Account status</label>
                    <select value={clientForm.status} onChange={e => setClientForm({ ...clientForm, status: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none">
                      {CLIENT_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-400">KYC Verification Status</label>
                  <select value={clientForm.kycStatus} onChange={e => setClientForm({ ...clientForm, kycStatus: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none">
                    {KYC_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
                  </select>
                </div>

                {isAdmin && (
                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">Relationship Manager Assignee</label>
                    <select value={clientForm.relationshipManagerId || ''} onChange={e => setClientForm({ ...clientForm, relationshipManagerId: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none">
                      <option value="">Unassigned (General Queue)</option>
                      {relationshipManagers.map(rm => <option key={rm.id} value={rm.id}>{rm.fullName} ({rm.username})</option>)}
                    </select>
                  </div>
                )}

                <button type="submit" disabled={saving} className="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold transition-all flex items-center justify-center gap-2">
                  {saving && <RefreshCw className="h-4 w-4 animate-spin" />} Save Corporate Client
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* FACILITY MODAL */}
      <AnimatePresence>
        {showFacilityModal && facilityForClient && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowFacilityModal(false)} className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" />
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="w-full max-w-md rounded-3xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white shadow-2xl relative z-10 p-6 space-y-4">
              <div className="flex justify-between items-center border-b dark:border-slate-800 pb-3">
                <h4 className="font-extrabold text-sm">{editFacility ? 'Edit credit facility' : 'Add credit facility to ' + facilityForClient.companyName}</h4>
                <button onClick={() => setShowFacilityModal(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4.5 w-4.5" /></button>
              </div>

              {formError && <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-500 text-xs flex gap-2"><AlertTriangle className="h-4.5 w-4.5 flex-shrink-0" /><p>{formError}</p></div>}

              <form onSubmit={handleFacilitySubmit} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="font-bold text-slate-400">Facility type</label>
                  <select value={facilityForm.facilityType} onChange={e => setFacilityForm({ ...facilityForm, facilityType: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none">
                    {FACILITY_TYPES.map(ft => <option key={ft.value} value={ft.value}>{ft.label}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">Limit Amount</label>
                    <input type="number" placeholder="Limit" value={facilityForm.limitAmount} onChange={e => setFacilityForm({ ...facilityForm, limitAmount: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none" required />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">Currency</label>
                    <select value={facilityForm.currency} onChange={e => setFacilityForm({ ...facilityForm, currency: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none">
                      {CURRENCIES.map(cur => <option key={cur} value={cur}>{cur}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">Expiry Date</label>
                    <input type="date" value={facilityForm.expiryDate} onChange={e => setFacilityForm({ ...facilityForm, expiryDate: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none" required />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">Status</label>
                    <select value={facilityForm.status} onChange={e => setFacilityForm({ ...facilityForm, status: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none">
                      {FACILITY_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
                    </select>
                  </div>
                </div>

                <button type="submit" disabled={saving} className="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold transition-all flex items-center justify-center gap-2">
                  {saving && <RefreshCw className="h-4 w-4 animate-spin" />} Configure Facility Limit
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
