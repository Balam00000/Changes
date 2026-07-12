import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Shield, Plus, Search, Eye, RefreshCw, FileText, Calendar, DollarSign, CheckCircle, XCircle, AlertTriangle } from 'lucide-react';
import { bgApi, corporateApi } from '../../api/index';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/ui/StatusBadge';
import Modal from '../../components/ui/Modal';
import toast from 'react-hot-toast';
import { BankGuarantee, CorporateClient, CreditFacility, BGClaim } from '../../types';

export default function BGPage() {
  const { user } = useAuth();
  const [bgs, setBgs]         = useState<BankGuarantee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch]   = useState('');

  // Creation modal states
  const [createOpen, setCreateOpen] = useState(false);
  const [clients, setClients]       = useState<CorporateClient[]>([]);
  const [clientInfo, setClientInfo] = useState<CorporateClient | null>(null);
  const [facilities, setFacilities] = useState<CreditFacility[]>([]);
  const [loadingFacilities, setLoadingFacilities] = useState(false);

  // Detail modal states
  const [selectedBG, setSelectedBG] = useState<BankGuarantee | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailTab, setDetailTab]   = useState<'details' | 'claims'>('details');

  // Claims list states
  const [claims, setClaims]         = useState<BGClaim[]>([]);
  const [loadingClaims, setLoadingClaims] = useState(false);

  // Nested form modals
  const [claimOpen, setClaimOpen]   = useState(false);
  const [processing, setProcessing] = useState(false);

  const { register, handleSubmit, watch, reset, formState: { errors } } = useForm<any>({
    defaultValues: {
      bgType: 'BID_BOND',
      currency: 'USD',
      issueDate: new Date().toISOString().split('T')[0],
      claimPeriodDays: 30,
    }
  });

  const claimForm = useForm<any>({
    defaultValues: {
      amount: '',
      paymentDetails: '',
    }
  });

  const selectedClient = watch('clientId');

  // Load BGs list
  const fetchBGs = async () => {
    setLoading(true);
    try {
      const res = await bgApi.getAll();
      setBgs(res.data?.data || []);
    } catch {
      toast.error('Failed to load Bank Guarantees');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBGs();
  }, []);

  // Load client info for CLIENT role, or all clients for Admin/Staff
  useEffect(() => {
    if (!createOpen) return;
    if (user?.role === 'CLIENT') {
      if (user.clientId) {
        corporateApi.getById(user.clientId)
          .then(res => setClientInfo(res.data?.data || null))
          .catch(() => setClientInfo(null));
      } else {
        setClientInfo(null);
      }
    } else {
      corporateApi.getAll()
        .then(res => setClients(res.data?.data || []))
        .catch(() => toast.error('Failed to load corporate clients'));
    }
  }, [createOpen, user]);

  // For CLIENT role: load facilities as soon as modal opens (user.clientId is fixed)
  useEffect(() => {
    if (!createOpen || user?.role !== 'CLIENT') return;
    const clientId = user?.clientId;
    if (!clientId) { setFacilities([]); return; }
    setLoadingFacilities(true);
    corporateApi.getFacilities(clientId)
      .then(res => setFacilities(res.data?.data || []))
      .catch(() => toast.error('Failed to load credit facilities'))
      .finally(() => setLoadingFacilities(false));
  }, [createOpen, user?.clientId, user?.role]);

  // For Admin/Staff: load facilities when they pick a client from the dropdown
  useEffect(() => {
    if (!createOpen || user?.role === 'CLIENT') return;
    if (!selectedClient) { setFacilities([]); return; }
    setLoadingFacilities(true);
    corporateApi.getFacilities(Number(selectedClient))
      .then(res => setFacilities(res.data?.data || []))
      .catch(() => toast.error('Failed to load credit facilities'))
      .finally(() => setLoadingFacilities(false));
  }, [selectedClient, createOpen, user?.role]);

  const onOpenCreate = () => {
    reset({
      bgNumber: 'BG-' + Math.floor(100000 + Math.random() * 900000),
      bgType: 'BID_BOND',
      currency: 'USD',
      issueDate: new Date().toISOString().split('T')[0],
      claimPeriodDays: 30,
    });
    setCreateOpen(true);
  };

  // Submit new BG
  const onSubmit = async (data: any) => {
    const clientId = user?.role === 'CLIENT' ? user?.clientId : Number(data.clientId);
    const facilityId = Number(data.facilityId);

    if (!clientId) {
      toast.error('No corporate client linked or selected');
      return;
    }
    if (!facilityId) {
      toast.error('Please select a credit facility');
      return;
    }

    const payload = {
      bgNumber: data.bgNumber,
      bgType: data.bgType,
      amount: Number(data.amount),
      currency: data.currency,
      beneficiaryName: data.beneficiaryName,
      issueDate: data.issueDate,
      expiryDate: data.expiryDate,
      claimPeriodDays: Number(data.claimPeriodDays),
      termsConditions: data.termsConditions,
    };

    try {
      await bgApi.create(payload, { clientId, facilityId } as any);
      toast.success('Bank Guarantee draft created successfully!');
      setCreateOpen(false);
      fetchBGs();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to issue Bank Guarantee');
    }
  };

  // Fetch BG details claims
  const fetchClaims = async (id: number) => {
    setLoadingClaims(true);
    try {
      const res = await bgApi.getClaims(id);
      setClaims(res.data?.data || []);
    } catch {
      toast.error('Failed to load claims');
    } finally {
      setLoadingClaims(false);
    }
  };

  const handleOpenDetail = (bg: BankGuarantee) => {
    setSelectedBG(bg);
    setDetailTab('details');
    setDetailOpen(true);
    fetchClaims(bg.id);
  };

  // Submit BG Claim
  const onSubmitClaim = async (data: any) => {
    if (!selectedBG) return;
    setProcessing(true);
    try {
      await bgApi.fileClaim(selectedBG.id, {
        amount: Number(data.amount),
        paymentDetails: data.paymentDetails,
      });
      toast.success('Bank Guarantee claim filed successfully!');
      setClaimOpen(false);
      claimForm.reset();
      fetchClaims(selectedBG.id);
      fetchBGs(); // Refresh parent status (might transition status)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to file claim');
    } finally {
      setProcessing(false);
    }
  };

  // Process BG Claim (Ops/Treasury/Admin)
  const handleProcessClaim = async (claimId: number, status: 'PAID' | 'REJECTED') => {
    if (!selectedBG) return;
    try {
      await bgApi.processClaim(claimId, { status });
      toast.success(`Claim processed successfully: ${status}`);
      fetchClaims(selectedBG.id);
      fetchBGs();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to process claim');
    }
  };

  const handleUpdateBGStatus = async (status: string) => {
    if (!selectedBG) return;
    try {
      if (status === 'SUBMIT') {
        await bgApi.submit(selectedBG.id);
        toast.success('Bank Guarantee submitted for approval');
      } else {
        await bgApi.updateStatus(selectedBG.id, { status });
        toast.success(`Bank Guarantee status updated to ${status.toLowerCase()}`);
      }
      setSelectedBG(prev => prev ? { ...prev, status: (status === 'SUBMIT' ? 'PENDING_APPROVAL' : status) as any } : null);
      fetchBGs();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update BG status');
    }
  };

  const filtered = bgs.filter(bg =>
    !search ||
    bg.beneficiaryName?.toLowerCase().includes(search.toLowerCase()) ||
    bg.bgNumber?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Shield size={22} className="text-emerald-400" /> Bank Guarantees
          </h1>
          <p className="text-slate-500 text-sm mt-1">Manage BG issuance, claims, and extensions</p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchBGs} className="btn-secondary flex items-center gap-2 py-2">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <button onClick={onOpenCreate} className="btn-primary flex items-center gap-2">
            <Plus size={15} /> Issue BG
          </button>
        </div>
      </div>

      {/* Main List */}
      <div className="glass-card overflow-hidden">
        <div className="flex items-center gap-3 p-4 border-b border-white/8">
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search Bank Guarantees…"
              className="tv-input pl-9 py-2 text-xs"
            />
          </div>
        </div>
        <div className="tv-table-wrapper">
          <table className="tv-table">
            <thead>
              <tr>
                <th>Reference / Number</th>
                <th>Type</th>
                <th>Beneficiary</th>
                <th>Amount</th>
                <th>Expiry</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}><td colSpan={7}><div className="skeleton h-5 my-2 rounded" /></td></tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No Bank Guarantee records found
                  </td>
                </tr>
              ) : filtered.map(bg => (
                <tr key={bg.id}>
                  <td>
                    <div>
                      <p className="font-semibold text-white text-sm">{bg.bgNumber || `BG-${bg.id}`}</p>
                      <p className="text-slate-500 text-[10px]">{bg.client?.companyName || '—'}</p>
                    </div>
                  </td>
                  <td><span className="text-xs text-slate-400">{bg.bgType?.replace('_', ' ') || '—'}</span></td>
                  <td><span className="text-sm text-slate-300 font-medium">{bg.beneficiaryName || '—'}</span></td>
                  <td>
                    <span className="font-semibold text-white text-sm">
                      {bg.currency} {Number(bg.amount).toLocaleString()}
                    </span>
                  </td>
                  <td><span className="text-xs text-slate-400">{bg.expiryDate || '—'}</span></td>
                  <td><StatusBadge status={bg.status} /></td>
                  <td>
                    <div className="flex gap-1.5 justify-end">
                      <button onClick={() => handleOpenDetail(bg)} className="p-1.5 rounded-lg bg-brand-500/10 text-brand-400 hover:bg-brand-500/20 transition-colors" title="View details"><Eye size={13}/></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-white/8 text-xs text-slate-600">{filtered.length} records</div>
      </div>

      {/* Creation Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Issue Bank Guarantee (BG)"
        size="lg"
        footer={<>
          <button onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
          <button form="create-bg-form" type="submit" className="btn-primary">Submit Draft</button>
        </>}
      >
        <form id="create-bg-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {user?.role !== 'CLIENT' ? (
              <div>
                <label className="tv-label">Corporate Client</label>
                <select
                  {...register('clientId', { required: 'Corporate client is required' })}
                  className="tv-input appearance-none"
                >
                  <option value="">Select client…</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.id}>{c.companyName}</option>
                  ))}
                </select>
                {errors.clientId && <p className="text-rose-400 text-xs mt-1">{String(errors.clientId.message)}</p>}
              </div>
            ) : (
              <div>
                <label className="tv-label">Corporate Client</label>
                <input
                  type="text"
                  value={clientInfo?.companyName || 'Loading…'}
                  readOnly
                  className="tv-input opacity-60 cursor-not-allowed"
                />
              </div>
            )}

            <div>
              <label className="tv-label">Credit Facility</label>
              <select
                {...register('facilityId', { required: 'Facility is required' })}
                disabled={loadingFacilities}
                className="tv-input appearance-none"
              >
                <option value="">
                  {loadingFacilities ? 'Loading facilities…' : 'Select facility…'}
                </option>
                {facilities.map(f => (
                  <option key={f.id} value={f.id}>
                    {f.facilityType} - {f.currency} {Number(f.limitAmount - f.utilizedAmount).toLocaleString()} Avail.
                  </option>
                ))}
              </select>
              {errors.facilityId && <p className="text-rose-400 text-xs mt-1">{String(errors.facilityId.message)}</p>}
            </div>
          </div>

          <div className="tv-divider" />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="tv-label">BG Number</label>
              <input
                {...register('bgNumber', { required: 'BG Number is required' })}
                placeholder="BG-2024-001"
                className="tv-input"
              />
              {errors.bgNumber && <p className="text-rose-400 text-xs mt-1">{String(errors.bgNumber.message)}</p>}
            </div>
            <div>
              <label className="tv-label">Guarantee Type</label>
              <select {...register('bgType')} className="tv-input appearance-none">
                <option value="BID_BOND">BID BOND</option>
                <option value="PERFORMANCE_BOND">PERFORMANCE BOND</option>
                <option value="PAYMENT_GUARANTEE">PAYMENT GUARANTEE</option>
                <option value="FINANCIAL_GUARANTEE">FINANCIAL GUARANTEE</option>
              </select>
            </div>
            <div>
              <label className="tv-label">Claim Period (Days)</label>
              <input
                {...register('claimPeriodDays')}
                type="number"
                placeholder="30"
                className="tv-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="tv-label">Guarantee Amount</label>
              <input
                {...register('amount', { required: 'Amount is required', min: { value: 1, message: 'Must be greater than 0' } })}
                type="number"
                step="0.01"
                placeholder="Enter Guarantee Amount"
                className="tv-input"
              />
              {errors.amount && <p className="text-rose-400 text-xs mt-1">{String(errors.amount.message)}</p>}
            </div>
            <div>
              <label className="tv-label">Currency</label>
              <select {...register('currency')} className="tv-input appearance-none">
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="JPY">JPY (¥)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="tv-label">Beneficiary Name</label>
              <input
                {...register('beneficiaryName', { required: 'Beneficiary name is required' })}
                placeholder="Enter beneficiary name"
                className="tv-input"
              />
              {errors.beneficiaryName && <p className="text-rose-400 text-xs mt-1">{String(errors.beneficiaryName.message)}</p>}
            </div>
            <div>
              <label className="tv-label">Expiry Date</label>
              <input
                {...register('expiryDate', { required: 'Expiry date is required' })}
                type="date"
                className="tv-input"
              />
              {errors.expiryDate && <p className="text-rose-400 text-xs mt-1">{String(errors.expiryDate.message)}</p>}
            </div>
          </div>

          <div>
            <label className="tv-label">Terms and Conditions</label>
            <textarea
              {...register('termsConditions')}
              placeholder="State any specific terms or clauses..."
              rows={3}
              className="tv-input py-2"
            />
          </div>
        </form>
      </Modal>

      {/* BG Details Modal */}
      {selectedBG && (
        <Modal
          open={detailOpen}
          onClose={() => setDetailOpen(false)}
          title={`Bank Guarantee – ${selectedBG.bgNumber || `BG-${selectedBG.id}`}`}
          size="xl"
          footer={<>
            <button onClick={() => setDetailOpen(false)} className="btn-secondary">Close</button>
            {user?.role === 'CLIENT' && selectedBG.status === 'DRAFT' && (
              <button onClick={() => handleUpdateBGStatus('SUBMIT')} className="btn-primary">Submit for Review</button>
            )}
            {user?.role !== 'CLIENT' && selectedBG.status === 'PENDING_APPROVAL' && (
              <>
                <button onClick={() => handleUpdateBGStatus('REJECTED')} className="btn-danger">Reject</button>
                <button onClick={() => handleUpdateBGStatus('APPROVED')} className="btn-success">Approve BG</button>
              </>
            )}
          </>}
        >
          {/* Sub-tab selection */}
          <div className="flex gap-2 p-1 bg-slate-900/60 border border-white/8 rounded-xl w-fit mb-5">
            <button onClick={() => setDetailTab('details')} className={detailTab === 'details' ? 'tab-btn-active' : 'tab-btn'}>Details</button>
            <button onClick={() => setDetailTab('claims')} className={detailTab === 'claims' ? 'tab-btn-active' : 'tab-btn'}>
              Claims ({claims.length})
            </button>
          </div>

          {/* TAB 1: DETAILS */}
          {detailTab === 'details' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm text-slate-300">
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">BG Number</span>
                <span className="font-semibold text-white">{selectedBG.bgNumber || '—'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Status</span>
                <StatusBadge status={selectedBG.status} />
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Guarantee Type</span>
                <span className="font-semibold text-white">{selectedBG.bgType?.replace('_', ' ')}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Amount</span>
                <span className="font-semibold text-white">{selectedBG.currency} {Number(selectedBG.amount).toLocaleString()}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Beneficiary</span>
                <span className="font-semibold text-white">{selectedBG.beneficiaryName}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Claim Period (Days)</span>
                <span className="font-semibold text-white">{selectedBG.claimPeriodDays || 30} days</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Issue Date</span>
                <span className="font-semibold text-white">{selectedBG.issueDate || '—'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Expiry Date</span>
                <span className="font-semibold text-white">{selectedBG.expiryDate || '—'}</span>
              </div>
            </div>
          )}

          {/* TAB 2: CLAIMS */}
          {detailTab === 'claims' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-white font-bold text-base">Filed Claims</h3>
                {user?.role === 'CLIENT' && selectedBG.status === 'ACTIVE' && (
                  <button onClick={() => setClaimOpen(true)} className="btn-primary py-1 px-3 text-xs flex items-center gap-1">
                    <Plus size={12} /> File Claim
                  </button>
                )}
              </div>

              {loadingClaims ? (
                <div className="skeleton h-20 rounded-xl" />
              ) : claims.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">No claims filed under this guarantee.</p>
              ) : (
                <div className="space-y-3">
                  {claims.map((cl) => (
                    <div key={cl.id} className="p-3.5 rounded-xl bg-white/5 border border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-300">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-white text-sm">{cl.claimRef}</span>
                          <StatusBadge status={cl.status} />
                        </div>
                        <p className="text-slate-400">
                          Claim Amount: <strong className="text-white">{selectedBG.currency} {cl.claimAmount.toLocaleString()}</strong> ·
                          Filed On: <strong className="text-white">{cl.claimDate}</strong>
                        </p>
                        <p className="text-slate-400 mt-1">Payment Details: <span className="text-slate-500">{cl.claimReason || '—'}</span></p>
                      </div>

                      {/* Admin/Ops Action Panel */}
                      {user?.role !== 'CLIENT' && cl.status === 'PENDING_REVIEW' && (
                        <div className="flex gap-2 flex-shrink-0">
                          <button onClick={() => handleProcessClaim(cl.id, 'REJECTED')} className="btn-danger py-1 px-2.5 text-[10px] flex items-center gap-1"><XCircle size={11} /> Reject</button>
                          <button onClick={() => handleProcessClaim(cl.id, 'PAID')} className="btn-success py-1 px-2.5 text-[10px] flex items-center gap-1"><CheckCircle size={11} /> Pay Claim</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Modal>
      )}

      {/* File BG Claim Nested Modal */}
      <Modal
        open={claimOpen}
        onClose={() => setClaimOpen(false)}
        title="File Bank Guarantee Claim"
        size="md"
        footer={<>
          <button onClick={() => setClaimOpen(false)} className="btn-secondary" disabled={processing}>Cancel</button>
          <button form="claim-form" type="submit" className="btn-primary" disabled={processing}>
            {processing ? 'Submitting…' : 'File Claim'}
          </button>
        </>}
      >
        <form id="claim-form" onSubmit={claimForm.handleSubmit(onSubmitClaim)} className="space-y-4">
          <div>
            <label className="tv-label">Claim Amount</label>
            <input
              {...claimForm.register('amount', { required: 'Claim amount is required' })}
              type="number"
              step="0.01"
              placeholder="Enter claim amount"
              className="tv-input"
            />
          </div>
          <div>
            <label className="tv-label">Payment / Settlement Details</label>
            <textarea
              {...claimForm.register('paymentDetails', { required: 'Payment details are required' })}
              placeholder="Enter account number and wire transfer instructions..."
              rows={3}
              className="tv-input py-2"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
