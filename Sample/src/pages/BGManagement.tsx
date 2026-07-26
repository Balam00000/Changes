import React, { useState, useEffect, FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Award, Plus, Search, RefreshCw, X, CheckCircle,
  AlertTriangle, Calendar, FileText, ArrowRight, ShieldCheck,
  Eye, AlertCircle, Send, Unlock, Clock
} from 'lucide-react';
import ComplianceHoldPanel from '../components/ComplianceHoldPanel';

export default function BGManagement() {
  const { user } = useAuth();
  const isClient = user?.role === 'CLIENT';
  const isOps    = user?.role === 'OPERATIONS';
  const isRM     = user?.role === 'RELATIONSHIP_MANAGER';
  const isTreasury = user?.role === 'TREASURY';
  const isAdmin  = user?.role === 'ADMIN';
  const corporateClientId = user?.corporateClient?.id ?? null;
  // BG status update: activation (-> ACTIVE) is Admin/Ops only; RM may approve but not activate (enforced server-side too).
  const canUpdateStatus = isOps || isRM || isTreasury || isAdmin;
  const canActivate = isOps || isAdmin;
  // Claim workflow: only the CLIENT files/submits; RM or Admin (or Ops) enable; Ops/Treasury/Admin approve or reject.
  const canFileClaim   = isClient;
  const canEnableClaim = isRM || isOps || isAdmin;
  const canProcessClaim = isOps || isTreasury || isAdmin;
  
  // Data State
  const [bgs, setBgs] = useState<any[]>([]);
  const [facilities, setFacilities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBg, setSelectedBg] = useState<any | null>(null);
  const [bgClaims, setBgClaims] = useState<Record<number, any[]>>({}); // bgId -> list of claims
  const [complianceHoldMsg, setComplianceHoldMsg] = useState<string | null>(null);

  // Modals & Panels State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showClaimModal, setShowClaimModal] = useState(false);

  // Search/Filters State
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // 1. Create BG Form State
  const [newBg, setNewBg] = useState<any>({
    bgType: 'PERFORMANCE_BOND',
    creditFacilityId: '',
    amount: '',
    currency: 'USD',
    beneficiaryName: '',
    expiryDate: '',
    termsConditions: ''
  });

  // 2. Submit Claim State
  const [claim, setClaim] = useState<any>({
    claimRef: '',
    amount: '',
    paymentDetails: ''
  });

  // Fetch Bank Guarantees & Claims
  const fetchBgs = async () => {
    try {
      setLoading(true);
      const res = await api.get('/bgs');
      const bgsList = res.data.data || [];
      setBgs(bgsList);

      const facRes = await api.get('/corporates/facilities');
      // Filter to only show GUARANTEE_FACILITY type facilities
      const allFacs = facRes.data.data || [];
      const gFacs = allFacs.filter((f: any) => f.facilityType === 'GUARANTEE_FACILITY');
      setFacilities(gFacs);
      if (gFacs.length > 0) {
        setNewBg((prev: any) => ({ ...prev, creditFacilityId: gFacs[0].id }));
      } else {
        setNewBg((prev: any) => ({ ...prev, creditFacilityId: '' }));
      }

      // Fetch claims for each BG via real API endpoint
      const claimsMap: Record<number, any[]> = {};
      for (const bg of bgsList) {
        try {
          const claimsRes = await api.get(`/bgs/${bg.id}/claims`);
          claimsMap[bg.id] = claimsRes.data.data || [];
        } catch (e) {
          console.error("Error fetching claims for BG " + bg.id, e);
          claimsMap[bg.id] = [];
        }
      }
      setBgClaims(claimsMap);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBgs();
  }, []);

  const handleCreateBg = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (isClient && !corporateClientId) {
        toast.error('Your account has not been mapped to a corporate client yet. Please ask your administrator to assign your corporate client in User Management.');
        return;
      }
      if (facilities.length === 0) {
        toast.error('No active Guarantee Facility found for your account. Please contact your Relationship Manager to set up a guarantee facility.');
        return;
      }
      const selectedFacility = facilities.find(f => f.id === parseInt(newBg.creditFacilityId)) || facilities[0];
      const clientId = corporateClientId || selectedFacility?.client?.id;
      const facilityId = selectedFacility?.id;

      if (!clientId || !facilityId) {
        toast.error('Unable to determine corporate client or guarantee facility. Please contact your administrator.');
        return;
      }

      // POST /bgs expects clientId & facilityId as @RequestParam and a BankGuarantee entity body.
      // Send only real entity fields (creditFacilityId is passed as a query param, not a body field).
      const payload = {
        bgType: newBg.bgType,
        amount: parseFloat(newBg.amount),
        currency: newBg.currency,
        beneficiaryName: newBg.beneficiaryName,
        expiryDate: newBg.expiryDate,
        termsConditions: newBg.termsConditions
      };

      const res = await api.post(`/bgs?clientId=${clientId}&facilityId=${facilityId}`, payload);
      setBgs(prev => [res.data.data, ...prev]);
      setShowCreateModal(false);
      resetCreateForm();
      toast.success(`Bank Guarantee draft ${res.data.data?.bgNumber || ''} created.`);
      fetchBgs();
    } catch (e: any) {
      console.error(e);
      toast.error(e.response?.data?.message || 'Error creating BG application');
    }
  };

  const handleStatusUpdate = async (bgId: number, newStatus: string) => {
    try {
      setComplianceHoldMsg(null);
      const res = await api.put(`/bgs/${bgId}/status`, { status: newStatus });
      const updatedBg = res.data.data;
      setBgs(prev => prev.map(item =>
        item.id === bgId ? (updatedBg ?? { ...item, status: newStatus }) : item
      ));
      if (selectedBg?.id === bgId) {
        setSelectedBg(updatedBg ?? { ...selectedBg, status: newStatus });
      }
      toast.success(`Guarantee status updated to ${newStatus}.`);
      fetchBgs();
    } catch (e: any) {
      console.error(e);
      const msg = e.response?.data?.message || e.message || 'Failed to update status.';
      if (e.response?.status === 403 && msg.includes('COMPLIANCE_HOLD')) {
        setComplianceHoldMsg(msg);
        toast.error('Compliance hold: status change blocked pending sanctions clearance.');
      } else {
        toast.error('Failed to update BG status: ' + msg);
      }
    }
  };

  const handleSubmitForApproval = async (bgId: number) => {
    try {
      const res = await api.put(`/bgs/${bgId}/submit`, {});
      const updatedBg = res.data.data;
      setBgs(prev => prev.map(item =>
        item.id === bgId ? (updatedBg ?? { ...item, status: 'PENDING_APPROVAL' }) : item
      ));
      if (selectedBg?.id === bgId) {
        setSelectedBg(updatedBg ?? { ...selectedBg, status: 'PENDING_APPROVAL' });
      }
      toast.success('Guarantee submitted for approval review.');
      fetchBgs();
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to submit for approval. ' + (e.response?.data?.message || ''));
    }
  };

  // Step 1 — CLIENT uploads claim documents. POST /bgs/{id}/claims body { amount, paymentDetails }.
  // Creates a claim in DOCUMENTS_SUBMITTED state; the Claim (submit) action stays disabled until enabled.
  const handleClaimSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedBg) return;
    try {
      const res = await api.post(`/bgs/${selectedBg.id}/claims`, {
        amount: parseFloat(claim.amount),
        paymentDetails: claim.paymentDetails
      });
      toast.success(`Claim documents ${res.data.data?.claimRef || ''} submitted. Awaiting RM/Admin review.`);
      setShowClaimModal(false);
      setClaim({ claimRef: '', amount: '', paymentDetails: '' });
      fetchBgs();
    } catch (e: any) {
      console.error(e);
      toast.error(e.response?.data?.message || 'Error submitting claim documents');
    }
  };

  // Step 2 — RM/Admin enables the client's Claim button. PUT /bgs/claims/{id}/enable
  const handleEnableClaim = async (claimId: number) => {
    try {
      await api.put(`/bgs/claims/${claimId}/enable`, {});
      toast.success('Claim enabled. The client can now submit it.');
      fetchBgs();
    } catch (e: any) {
      console.error(e);
      toast.error(e.response?.data?.message || 'Failed to enable claim');
    }
  };

  // Step 3 — CLIENT submits the enabled claim into the approval workflow. PUT /bgs/claims/{id}/submit
  const handleSubmitClaim = async (claimId: number) => {
    try {
      await api.put(`/bgs/claims/${claimId}/submit`, {});
      toast.success('Claim submitted for approval.');
      fetchBgs();
    } catch (e: any) {
      console.error(e);
      toast.error(e.response?.data?.message || 'Failed to submit claim');
    }
  };

  // Step 4 — Ops/Treasury/Admin approve or reject. PUT /bgs/claims/{id} body { status }.
  const handleProcessClaim = async (claimId: number, status: string) => {
    try {
      await api.put(`/bgs/claims/${claimId}`, { status });
      toast.success(status === 'APPROVED' ? 'Claim honoured.' : 'Claim rejected.');
      fetchBgs();
    } catch (e: any) {
      console.error(e);
      toast.error(e.response?.data?.message || 'Failed to process claim');
    }
  };

  // Human-friendly claim status label — REJECTED must read "Claim Rejected", etc.
  const claimStatusLabel = (status: string) => {
    const map: Record<string, string> = {
      DOCUMENTS_SUBMITTED: 'Documents Submitted',
      PENDING: 'Pending Approval',
      UNDER_REVIEW: 'Under Review',
      HONOURED: 'Claim Honoured',
      APPROVED: 'Claim Approved',
      REJECTED: 'Claim Rejected',
      DISPUTED: 'Disputed',
      RECEIVED: 'Received',
    };
    return map[status] || status;
  };

  const claimStatusBadge = (status: string) => {
    const map: Record<string, string> = {
      DOCUMENTS_SUBMITTED: 'bg-blue-500/10 text-blue-500 border border-blue-500/20',
      PENDING: 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
      UNDER_REVIEW: 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
      HONOURED: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
      APPROVED: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
      REJECTED: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
      DISPUTED: 'bg-purple-500/10 text-purple-500 border border-purple-500/20',
    };
    return map[status] || 'bg-slate-500/10 text-slate-500 border border-slate-500/20';
  };

  const resetCreateForm = () => {
    const firstFac = facilities[0];
    setNewBg({
      bgType: 'PERFORMANCE_BOND',
      creditFacilityId: firstFac?.id || '',
      amount: '',
      currency: 'USD',
      beneficiaryName: '',
      expiryDate: '',
      termsConditions: ''
    });
  };

  const filteredBgs = bgs.filter(item => {
    const matchesSearch = (item.bgNumber || '').toLowerCase().includes(search.toLowerCase()) ||
      (item.beneficiaryName || '').toLowerCase().includes(search.toLowerCase());
    const matchesType = typeFilter ? item.bgType === typeFilter : true;
    const matchesStatus = statusFilter ? item.status === statusFilter : true;
    return matchesSearch && matchesType && matchesStatus;
  });

  const getStatusBadge = (status: string) => {
    const badges: Record<string, string> = {
      DRAFT: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
      PENDING_APPROVAL: 'bg-amber-500/10 text-amber-550 border border-amber-500/20 animate-pulse',
      APPROVED: 'bg-blue-500/10 text-blue-500 border border-blue-500/20',
      ACTIVE: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 badge-pulse',
      CLAIMED: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
      EXPIRED: 'bg-slate-500/10 text-slate-500 border border-slate-500/20',
      RELEASED: 'bg-slate-500/10 text-slate-500 border border-slate-500/20',
      COMPLIANCE_HOLD: 'bg-rose-500/20 text-rose-600 border border-rose-500/30'
    };
    return badges[status] || badges.DRAFT;
  };

  const getBgTypeLabel = (type: string) => {
    const types: Record<string, string> = {
      PERFORMANCE_BOND: 'Performance Bond',
      BID_BOND: 'Bid Bond',
      ADVANCE_PAYMENT: 'Advance Payment Guarantee',
      FINANCIAL: 'Financial Guarantee'
    };
    return types[type] || type;
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b dark:border-slate-900 pb-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Bank Guarantees Workspace</h1>
          <p className="text-xs text-slate-400 mt-1">Issue performance bonds, bid bonds, process breach claims under credit facilities</p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchBgs} className="p-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white hover:bg-slate-100 transition-colors">
            <RefreshCw className="h-4 w-4" />
          </button>
          {isClient && corporateClientId && facilities.length > 0 && (
            <button 
              onClick={() => { resetCreateForm(); setShowCreateModal(true); }}
              className="px-4 py-2.5 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-300 border border-brand-500/25 font-extrabold text-xs transition-all shadow-xs flex items-center gap-2"
            >
              <Plus className="h-4 w-4" /> Apply for Guarantee
            </button>
          )}
        </div>
      </div>

      {/* CLIENT BANNER MAP CHECK */}
      {isClient && !corporateClientId && (
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs">
          <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5" />
          <div className="flex-1 space-y-1">
            <p className="font-bold text-amber-500">Account Pending Corporate Client Mapping</p>
            <p className="text-slate-500 dark:text-slate-400">
              Please contact your administrator to assign your corporate client in User Control.
            </p>
          </div>
        </div>
      )}

      {isClient && corporateClientId && facilities.length === 0 && !loading && (
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-xs">
          <ShieldCheck className="h-5 w-5 text-blue-500 flex-shrink-0 mt-0.5" />
          <div className="flex-1 space-y-1">
            <p className="font-bold text-blue-500">No Active Guarantee Facility</p>
            <p className="text-slate-500 dark:text-slate-400">
              Please contact your Relationship Manager to assign a Guarantee credit facility.
            </p>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="relative md:col-span-2">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by BG Number, beneficiary name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-xs focus:outline-none"
        >
          <option value="">All Types</option>
          <option value="PERFORMANCE_BOND">Performance Bond</option>
          <option value="BID_BOND">Bid Bond</option>
          <option value="ADVANCE_PAYMENT">Advance Payment Guarantee</option>
          <option value="FINANCIAL">Financial Guarantee</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white text-xs focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">DRAFT</option>
          <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
          <option value="APPROVED">APPROVED</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="CLAIMED">CLAIMED</option>
          <option value="COMPLIANCE_HOLD">COMPLIANCE_HOLD</option>
          <option value="RELEASED">RELEASED</option>
        </select>
      </div>

      {/* Main Table Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className={`glass-card rounded-3xl p-6 overflow-hidden space-y-4 transition-all duration-300 ${selectedBg ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
          <h3 className="font-bold text-base">Active Bank Guarantees</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="text-slate-400 font-bold border-b dark:border-slate-800">
                  <th className="py-3">BG Number</th>
                  <th>Type</th>
                  <th>Beneficiary</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredBgs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400 font-semibold">No Guarantee records found.</td>
                  </tr>
                ) : (
                  filteredBgs.map(bg => (
                    <tr key={bg.id} className="border-b dark:border-slate-900/60 hover:bg-slate-500/5 transition-colors">
                      <td className="py-3.5 font-bold tracking-tight text-emerald-500 dark:text-emerald-400">{bg.bgNumber}</td>
                      <td>{getBgTypeLabel(bg.bgType)}</td>
                      <td className="font-semibold">{bg.beneficiaryName}</td>
                      <td className="font-bold">USD {bg.amount.toLocaleString()}</td>
                      <td>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${getStatusBadge(bg.status)}`}>
                          {bg.status}
                        </span>
                      </td>
                      <td className="text-right">
                        <button 
                          onClick={() => setSelectedBg(bg)}
                          className="p-1.5 rounded-lg dark:hover:bg-slate-800 hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
                        >
                          <Eye className="h-4.5 w-4.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Audit Inspector Panel (Only rendered when a BG is selected) */}
        {selectedBg && (
          <div className="glass-card rounded-3xl p-6 space-y-6 h-fit self-start">
            <div className="flex items-center justify-between border-b dark:border-slate-800 pb-3">
              <h3 className="font-bold text-base">Guarantee Audit Inspector</h3>
              <button 
                onClick={() => setSelectedBg(null)} 
                className="p-1.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:hover:bg-slate-900 hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                title="Close Inspector"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            
            <div className="space-y-6">
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">BG SYSTEM ID: {selectedBg.id}</span>
                <h4 className="text-xl font-black">{selectedBg.bgNumber}</h4>
                <div className="flex gap-2 items-center mt-1">
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${getStatusBadge(selectedBg.status)}`}>{selectedBg.status}</span>
                  <span className="text-xs text-slate-400 font-semibold">{getBgTypeLabel(selectedBg.bgType)}</span>
                </div>
              </div>

              <ComplianceHoldPanel message={complianceHoldMsg} onDismiss={() => setComplianceHoldMsg(null)} />

              {/* Financial Metrics */}
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900/30 bg-slate-50/50">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">Guarantee Amount</span>
                  <div className="font-extrabold text-base mt-1">USD {selectedBg.amount.toLocaleString()}</div>
                </div>
                <div className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900/30 bg-slate-50/50">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">Expiry Date Limit</span>
                  <div className="font-extrabold text-sm mt-1">{selectedBg.expiryDate}</div>
                </div>
                <div className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900/30 bg-slate-50/50 col-span-2">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">Beneficiary Partner</span>
                  <div className="font-extrabold text-sm mt-1">{selectedBg.beneficiaryName}</div>
                </div>
              </div>

              {/* Covenants */}
              {selectedBg.termsConditions && (
                <div className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900/30 bg-slate-50/50 text-xs">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">Terms &amp; Conditions Covenants</span>
                  <p className="mt-1 leading-normal text-slate-600 dark:text-slate-350">{selectedBg.termsConditions}</p>
                </div>
              )}

              {/* Claims Section */}
              <div className="border-t dark:border-slate-800 pt-4 space-y-3">
                <div className="flex justify-between items-center">
                  <h5 className="font-bold text-xs uppercase tracking-wider text-slate-400">Claims Log</h5>
                  {/* Step 1: only the CLIENT applies for a claim by uploading documents (BG must be ACTIVE). */}
                  {canFileClaim && selectedBg.status === 'ACTIVE' && (
                    <button
                      onClick={() => {
                        setClaim({ claimRef: '', amount: '', paymentDetails: '' });
                        setShowClaimModal(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-600 text-white font-bold text-[10px] transition-colors flex items-center gap-1"
                    >
                      <FileText className="h-3 w-3" /> Submit Claim Documents
                    </button>
                  )}
                </div>

                {(!bgClaims[selectedBg.id] || bgClaims[selectedBg.id].length === 0) ? (
                  <p className="text-xs text-slate-400 italic">No claims submitted under this guarantee.</p>
                ) : (
                  <div className="space-y-2">
                    {bgClaims[selectedBg.id].map((cl: any) => (
                      <div key={cl.id} className="p-3 rounded-xl dark:bg-slate-950/40 bg-slate-50 border dark:border-slate-900 text-xs">
                        <div className="flex justify-between font-bold">
                          <span className="font-mono text-rose-500">{cl.claimRef}</span>
                          <span className="text-slate-400">USD {cl.amount.toLocaleString()}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${claimStatusBadge(cl.status)}`}>
                            {claimStatusLabel(cl.status)}
                          </span>
                          {cl.status === 'DOCUMENTS_SUBMITTED' && (
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${cl.claimEnabled ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-slate-500/10 text-slate-500 border border-slate-500/20'}`}>
                              {cl.claimEnabled ? 'Claim Enabled' : 'Claim Disabled'}
                            </span>
                          )}
                          {cl.paymentReference && (
                            <span className="text-[9px] font-mono text-emerald-500">Pay ref: {cl.paymentReference}</span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500 mt-1">Documents / Payment Instructions: {cl.paymentDetails}</p>

                        {/* Step 2: RM/Admin/Ops enable a submitted-but-not-yet-enabled claim */}
                        {cl.status === 'DOCUMENTS_SUBMITTED' && !cl.claimEnabled && canEnableClaim && (
                          <button
                            onClick={() => handleEnableClaim(cl.id)}
                            className="mt-2 w-full px-2 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white font-bold text-[10px] transition-colors flex items-center justify-center gap-1"
                          >
                            <Unlock className="h-3 w-3" /> Review &amp; Enable Claim
                          </button>
                        )}

                        {/* Client waiting for enablement */}
                        {cl.status === 'DOCUMENTS_SUBMITTED' && !cl.claimEnabled && isClient && (
                          <p className="mt-2 flex items-center gap-1 text-[10px] font-semibold text-amber-500">
                            <Clock className="h-3 w-3" /> Awaiting RM/Admin review before you can submit the claim.
                          </p>
                        )}

                        {/* Step 3: client submits the enabled claim */}
                        {cl.status === 'DOCUMENTS_SUBMITTED' && cl.claimEnabled && isClient && (
                          <button
                            onClick={() => handleSubmitClaim(cl.id)}
                            className="mt-2 w-full px-2 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-[10px] transition-colors flex items-center justify-center gap-1"
                          >
                            <Send className="h-3 w-3" /> Submit Claim
                          </button>
                        )}
                        {cl.status === 'DOCUMENTS_SUBMITTED' && cl.claimEnabled && !isClient && (
                          <p className="mt-2 flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                            <Clock className="h-3 w-3" /> Enabled — awaiting client submission.
                          </p>
                        )}

                        {/* Step 4: Ops/Treasury/Admin approve or reject a submitted claim */}
                        {canProcessClaim && (cl.status === 'PENDING' || cl.status === 'UNDER_REVIEW' || cl.status === 'RECEIVED') && (
                          <div className="flex gap-2 mt-2">
                            <button
                              onClick={() => handleProcessClaim(cl.id, 'APPROVED')}
                              className="flex-1 px-2 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-[10px] transition-colors"
                            >
                              Honour Claim
                            </button>
                            <button
                              onClick={() => handleProcessClaim(cl.id, 'REJECTED')}
                              className="px-2 py-1 rounded-lg bg-rose-500 hover:bg-rose-600 text-white font-bold text-[10px] transition-colors"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="border-t dark:border-slate-800 pt-4 space-y-2">
                {isClient && selectedBg.status === 'DRAFT' && (
                  <button 
                    onClick={() => handleSubmitForApproval(selectedBg.id)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2"
                  >
                    <ArrowRight className="h-3.5 w-3.5" /> Submit for Approval Review
                  </button>
                )}

                {canUpdateStatus && selectedBg.status === 'PENDING_APPROVAL' && (
                  <div className="flex gap-2">
                    <button 
                      onClick={() => handleStatusUpdate(selectedBg.id, 'APPROVED')}
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 font-bold text-xs transition-all shadow-xs"
                    >
                      ✓ Approve (Maker Check)
                    </button>
                    <button 
                      onClick={() => handleStatusUpdate(selectedBg.id, 'REJECTED')}
                      className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/25 font-bold text-xs transition-all shadow-xs"
                    >
                      Reject
                    </button>
                  </div>
                )}

                {canActivate && selectedBg.status === 'APPROVED' && (
                  <button
                    onClick={() => handleStatusUpdate(selectedBg.id, 'ACTIVE')}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs transition-colors"
                  >
                    Activate Guarantee &amp; Check Limits
                  </button>
                )}
                {isRM && selectedBg.status === 'APPROVED' && (
                  <p className="text-[10px] text-slate-400 font-semibold text-center">
                    Activation is performed by Admin or Trade Operations.
                  </p>
                )}

                {canUpdateStatus && selectedBg.status === 'ACTIVE' && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleStatusUpdate(selectedBg.id, 'RELEASED')}
                      className="flex-1 px-3.5 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-xs text-slate-500 dark:text-slate-400 transition-colors"
                    >
                      Release Guarantee
                    </button>
                    <button
                      onClick={() => handleStatusUpdate(selectedBg.id, 'EXPIRED')}
                      className="flex-1 px-3.5 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-xs text-slate-500 dark:text-slate-400 transition-colors"
                    >
                      Mark Expired
                    </button>
                  </div>
                )}

                {canUpdateStatus && (selectedBg.status === 'RELEASED' || selectedBg.status === 'EXPIRED') && (
                  <button
                    onClick={() => handleStatusUpdate(selectedBg.id, 'CLOSED')}
                    className="w-full px-3.5 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-xs text-slate-500 dark:text-slate-400 transition-colors"
                  >
                    Close Guarantee File
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* CREATE MODAL */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCreateModal(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            ></motion.div>
            
            <motion.div 
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="w-full max-w-lg rounded-3xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white shadow-2xl relative z-10 p-6 space-y-4"
            >
              <div className="flex justify-between items-center border-b dark:border-slate-800 pb-3">
                <h4 className="font-extrabold text-sm flex items-center gap-2">
                  <Award className="h-4.5 w-4.5 text-emerald-500" /> Apply for Bank Guarantee
                </h4>
                <button onClick={() => setShowCreateModal(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              <form onSubmit={handleCreateBg} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Guarantee Type</label>
                    <select
                      value={newBg.bgType}
                      onChange={(e) => setNewBg((prev: any) => ({ ...prev, bgType: e.target.value }))}
                      className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    >
                      <option value="PERFORMANCE_BOND">Performance Bond</option>
                      <option value="BID_BOND">Bid Bond</option>
                      <option value="ADVANCE_PAYMENT">Advance Payment Guarantee</option>
                      <option value="FINANCIAL">Financial Guarantee</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Credit Facility Utilizer</label>
                    <select
                      value={newBg.creditFacilityId}
                      onChange={(e) => setNewBg((prev: any) => ({ ...prev, creditFacilityId: e.target.value }))}
                      className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    >
                      {facilities.map(fac => (
                        <option key={fac.id} value={fac.id}>
                          {fac.client?.companyName} — {(fac.limitAmount - fac.utilizedAmount).toLocaleString()} USD Left
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Guarantee Limit (USD)</label>
                    <input
                      type="number"
                      placeholder="e.g. 200000"
                      value={newBg.amount}
                      onChange={(e) => setNewBg((prev: any) => ({ ...prev, amount: parseFloat(e.target.value) }))}
                      className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Expiry Date</label>
                    <input
                      type="date"
                      value={newBg.expiryDate}
                      onChange={(e) => setNewBg((prev: any) => ({ ...prev, expiryDate: e.target.value }))}
                      className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Beneficiary Merchant Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Emirates Steel Alloys"
                    value={newBg.beneficiaryName}
                    onChange={(e) => setNewBg((prev: any) => ({ ...prev, beneficiaryName: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Terms &amp; Conditions Covenants</label>
                  <textarea
                    rows={3}
                    placeholder="Specify project terms and guarantee release rules..."
                    value={newBg.termsConditions}
                    onChange={(e) => setNewBg((prev: any) => ({ ...prev, termsConditions: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                  ></textarea>
                </div>

                <button type="submit" className="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold transition-all">
                  Submit Application (Draft)
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CLAIM MODAL */}
      <AnimatePresence>
        {showClaimModal && selectedBg && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowClaimModal(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            ></motion.div>
            
            <motion.div 
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="w-full max-w-md rounded-3xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white shadow-2xl relative z-10 p-6 space-y-4"
            >
              <div className="flex justify-between items-center border-b dark:border-slate-800 pb-3">
                <h4 className="font-extrabold text-sm text-rose-500">Submit Guarantee Claim Documents</h4>
                <button onClick={() => setShowClaimModal(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              <div className="flex items-start gap-2 p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-[11px] text-blue-600 dark:text-blue-400">
                <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                <span>Your documents will be reviewed by an RM or Admin. Once they enable the claim, you can submit it for approval.</span>
              </div>

              <form onSubmit={handleClaimSubmit} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="font-bold text-slate-400">Claim Reference Number</label>
                  <input
                    type="text"
                    disabled
                    value="Auto-generated on submission"
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-slate-50/50 font-mono text-xs italic text-slate-400 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-400">Claim Amount (USD)</label>
                  <input
                    type="number"
                    placeholder="Enter breach claim amount"
                    value={claim.amount}
                    onChange={(e) => setClaim((prev: any) => ({ ...prev, amount: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-400">Supporting Documents / Payment Details</label>
                  <textarea
                    rows={3}
                    placeholder="Describe the supporting claim documents and target settlement account details..."
                    value={claim.paymentDetails}
                    onChange={(e) => setClaim((prev: any) => ({ ...prev, paymentDetails: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    required
                  ></textarea>
                </div>

                <button type="submit" className="w-full py-3 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-bold transition-all">
                  Submit Claim Documents
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
