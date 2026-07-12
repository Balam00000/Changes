import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { CreditCard, Plus, Search, Eye, RefreshCw, FileText, Calendar, DollarSign, CheckCircle, XCircle, AlertTriangle } from 'lucide-react';
import { lcApi, corporateApi } from '../../api/index';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/ui/StatusBadge';
import Modal from '../../components/ui/Modal';
import toast from 'react-hot-toast';
import { LetterOfCredit, CorporateClient, CreditFacility, LCAmendment, LCDrawing } from '../../types';

export default function LCPage() {
  const { user } = useAuth();
  const [lcs, setLcs] = useState<LetterOfCredit[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Creation modal states
  const [createOpen, setCreateOpen] = useState(false);
  const [clients, setClients] = useState<CorporateClient[]>([]);
  const [clientInfo, setClientInfo] = useState<CorporateClient | null>(null);
  const [facilities, setFacilities] = useState<CreditFacility[]>([]);
  const [loadingFacilities, setLoadingFacilities] = useState(false);

  // Detail modal states
  const [selectedLC, setSelectedLC] = useState<LetterOfCredit | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<'details' | 'amendments' | 'drawings'>('details');

  // Amendments/Drawings list states
  const [amendments, setAmendments] = useState<LCAmendment[]>([]);
  const [loadingAmendments, setLoadingAmendments] = useState(false);
  const [drawings, setDrawings] = useState<LCDrawing[]>([]);
  const [loadingDrawings, setLoadingDrawings] = useState(false);

  // Nested form modals
  const [amendmentOpen, setAmendmentOpen] = useState(false);
  const [drawingOpen, setDrawingOpen] = useState(false);
  const [processing, setProcessing] = useState(false);

  const { register, handleSubmit, watch, reset, formState: { errors } } = useForm<any>({
    defaultValues: {
      lcType: 'SIGHT',
      currency: 'USD',
      issueDate: new Date().toISOString().split('T')[0],
      tolerancePercentage: 0,
    }
  });

  const amendmentForm = useForm<any>({
    defaultValues: {
      newAmount: '',
      newExpiryDate: '',
      justification: '',
    }
  });

  const drawingForm = useForm<any>({
    defaultValues: {
      amount: '',
      documentsPresented: '',
    }
  });

  const selectedClient = watch('clientId');

  // Load LCs list
  const fetchLCs = async () => {
    setLoading(true);
    try {
      const res = await lcApi.getAll();
      setLcs(res.data?.data || []);
    } catch {
      toast.error('Failed to load Letters of Credit');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLCs();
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
      lcNumber: 'LC-' + Math.floor(100000 + Math.random() * 900000),
      lcType: 'SIGHT',
      currency: 'USD',
      issueDate: new Date().toISOString().split('T')[0],
      tolerancePercentage: 0,
    });
    setCreateOpen(true);
  };

  // Submit new LC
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
      lcNumber: data.lcNumber,
      lcType: data.lcType,
      amount: Number(data.amount),
      currency: data.currency,
      applicantName: data.applicantName,
      beneficiaryName: data.beneficiaryName,
      beneficiaryCountry: data.beneficiaryCountry,
      issueDate: data.issueDate,
      expiryDate: data.expiryDate,
      tolerancePercentage: Number(data.tolerancePercentage),
      portOfLoading: data.portOfLoading,
      portOfDischarge: data.portOfDischarge,
      latestShipmentDate: data.latestShipmentDate,
    };

    try {
      await lcApi.create(payload, { clientId, facilityId } as any);
      toast.success('Letter of Credit initiated successfully!');
      setCreateOpen(false);
      fetchLCs();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to create Letter of Credit');
    }
  };

  // Fetch LC details sub-items
  const fetchAmendments = async (id: number) => {
    setLoadingAmendments(true);
    try {
      const res = await lcApi.getAmendments(id);
      setAmendments(res.data?.data || []);
    } catch {
      toast.error('Failed to load amendments');
    } finally {
      setLoadingAmendments(false);
    }
  };

  const fetchDrawings = async (id: number) => {
    setLoadingDrawings(true);
    try {
      const res = await lcApi.getDrawings(id);
      setDrawings(res.data?.data || []);
    } catch {
      toast.error('Failed to load drawings');
    } finally {
      setLoadingDrawings(false);
    }
  };

  const handleOpenDetail = (lc: LetterOfCredit) => {
    setSelectedLC(lc);
    setDetailTab('details');
    setDetailOpen(true);
    fetchAmendments(lc.id);
    fetchDrawings(lc.id);
  };

  // Submit Amendment
  const onSubmitAmendment = async (data: any) => {
    if (!selectedLC) return;
    setProcessing(true);
    try {
      await lcApi.addAmendment(selectedLC.id, {
        newAmount: Number(data.newAmount),
        newExpiryDate: data.newExpiryDate,
        justification: data.justification,
      });
      toast.success('Amendment requested successfully!');
      setAmendmentOpen(false);
      amendmentForm.reset();
      fetchAmendments(selectedLC.id);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to submit amendment request');
    } finally {
      setProcessing(false);
    }
  };

  // Submit Drawing
  const onSubmitDrawing = async (data: any) => {
    if (!selectedLC) return;
    setProcessing(true);
    try {
      await lcApi.addDrawing(selectedLC.id, {
        amount: Number(data.amount),
        documentsPresented: data.documentsPresented,
      });
      toast.success('Documentary drawing presented successfully!');
      setDrawingOpen(false);
      drawingForm.reset();
      fetchDrawings(selectedLC.id);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to present drawing');
    } finally {
      setProcessing(false);
    }
  };

  // Process Amendment (Ops/Admin)
  const handleProcessAmendment = async (amendmentId: number, status: 'APPROVED' | 'REJECTED') => {
    if (!selectedLC) return;
    try {
      await lcApi.processAmendment(amendmentId, { status });
      toast.success(`Amendment ${status.toLowerCase()} successfully`);
      fetchAmendments(selectedLC.id);
      fetchLCs(); // Reload main LC list to pick up amount/expiry changes
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to process amendment');
    }
  };

  // Process Drawing (Ops/Admin)
  const handleProcessDrawing = async (drawingId: number, status: 'APPROVED' | 'REJECTED' | 'DISCREPANT') => {
    if (!selectedLC) return;
    let discrepancyNotes = '';
    if (status === 'DISCREPANT') {
      const notes = prompt('Enter discrepancy remarks:');
      if (notes === null) return;
      discrepancyNotes = notes;
    }
    try {
      await lcApi.processDrawing(drawingId, { status, discrepancyNotes });
      toast.success(`Drawing status updated to ${status.toLowerCase()}`);
      fetchDrawings(selectedLC.id);
      fetchLCs();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to process drawing');
    }
  };

  const handleUpdateLCStatus = async (status: string) => {
    if (!selectedLC) return;
    try {
      await lcApi.updateStatus(selectedLC.id, { status });
      toast.success(`LC status updated to ${status.toLowerCase()}`);
      setSelectedLC(prev => prev ? { ...prev, status: status as any } : null);
      fetchLCs();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update LC status');
    }
  };

  const filtered = lcs.filter(lc =>
    !search ||
    lc.beneficiaryName?.toLowerCase().includes(search.toLowerCase()) ||
    lc.lcNumber?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <CreditCard size={22} className="text-brand-400" /> Letters of Credit
          </h1>
          <p className="text-slate-500 text-sm mt-1">Manage LC lifecycle, amendments, and drawings</p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchLCs} className="btn-secondary flex items-center gap-2 py-2">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <button onClick={onOpenCreate} className="btn-primary flex items-center gap-2">
            <Plus size={15} /> New LC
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
              placeholder="Search LCs…"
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
                    No Letter of Credit records found
                  </td>
                </tr>
              ) : filtered.map(lc => (
                <tr key={lc.id}>
                  <td>
                    <div>
                      <p className="font-semibold text-white text-sm">{lc.lcNumber || `LC-${lc.id}`}</p>
                      <p className="text-slate-500 text-[10px]">{lc.client?.companyName || '—'}</p>
                    </div>
                  </td>
                  <td><span className="text-xs text-slate-400">{lc.lcType || '—'}</span></td>
                  <td>
                    <div>
                      <p className="text-sm text-slate-300 truncate max-w-[160px]">{lc.beneficiaryName || '—'}</p>
                      <p className="text-slate-500 text-[10px]">{lc.beneficiaryCountry || '—'}</p>
                    </div>
                  </td>
                  <td>
                    <span className="font-semibold text-white text-sm">
                      {lc.currency} {Number(lc.amount || lc.lcAmount || 0).toLocaleString()}
                    </span>
                  </td>
                  <td><span className="text-xs text-slate-400">{lc.expiryDate || '—'}</span></td>
                  <td><StatusBadge status={lc.status} /></td>
                  <td>
                    <div className="flex gap-1.5 justify-end">
                      <button onClick={() => handleOpenDetail(lc)} className="p-1.5 rounded-lg bg-brand-500/10 text-brand-400 hover:bg-brand-500/20 transition-colors" title="View details"><Eye size={13} /></button>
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
        title="Initiate Letter of Credit (LC)"
        size="lg"
        footer={<>
          <button onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
          <button form="create-lc-form" type="submit" className="btn-primary">Submit Draft</button>
        </>}
      >
        <form id="create-lc-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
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
              <label className="tv-label">LC Number</label>
              <input
                {...register('lcNumber', { required: 'LC Number is required' })}
                placeholder="LC-2024-001"
                className="tv-input"
              />
              {errors.lcNumber && <p className="text-rose-400 text-xs mt-1">{String(errors.lcNumber.message)}</p>}
            </div>
            <div>
              <label className="tv-label">LC Type</label>
              <select {...register('lcType')} className="tv-input appearance-none">
                <option value="SIGHT">SIGHT LC</option>
                <option value="USANCE">USANCE LC</option>
              </select>
            </div>
            <div>
              <label className="tv-label">Tolerance %</label>
              <input
                {...register('tolerancePercentage')}
                type="number"
                step="0.01"
                placeholder="0.00"
                className="tv-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="tv-label">LC Amount</label>
              <input
                {...register('amount', { required: 'Amount is required', min: { value: 1, message: 'Must be greater than 0' } })}
                type="number"
                step="0.01"
                placeholder="Enter LC Amount"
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
              <label className="tv-label">Applicant Name (Buyer)</label>
              <input
                {...register('applicantName', { required: 'Applicant name is required' })}
                placeholder="Enter applicant name"
                className="tv-input"
              />
              {errors.applicantName && <p className="text-rose-400 text-xs mt-1">{String(errors.applicantName.message)}</p>}
            </div>
            <div>
              <label className="tv-label">Beneficiary Name (Seller)</label>
              <input
                {...register('beneficiaryName', { required: 'Beneficiary name is required' })}
                placeholder="Enter beneficiary name"
                className="tv-input"
              />
              {errors.beneficiaryName && <p className="text-rose-400 text-xs mt-1">{String(errors.beneficiaryName.message)}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="tv-label">Beneficiary Country</label>
              <input
                {...register('beneficiaryCountry', { required: 'Beneficiary country is required' })}
                placeholder="Germany"
                className="tv-input"
              />
              {errors.beneficiaryCountry && <p className="text-rose-400 text-xs mt-1">{String(errors.beneficiaryCountry.message)}</p>}
            </div>
            <div>
              <label className="tv-label">Latest Shipment Date</label>
              <input
                {...register('latestShipmentDate')}
                type="date"
                className="tv-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="tv-label">Issue Date</label>
              <input
                {...register('issueDate', { required: 'Issue date is required' })}
                type="date"
                className="tv-input"
              />
              {errors.issueDate && <p className="text-rose-400 text-xs mt-1">{String(errors.issueDate.message)}</p>}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="tv-label">Port of Loading</label>
              <input
                {...register('portOfLoading')}
                placeholder="Port of Rotterdam"
                className="tv-input"
              />
            </div>
            <div>
              <label className="tv-label">Port of Discharge</label>
              <input
                {...register('portOfDischarge')}
                placeholder="Port of Mumbai"
                className="tv-input"
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* LC Details Modal */}
      {selectedLC && (
        <Modal
          open={detailOpen}
          onClose={() => setDetailOpen(false)}
          title={`Letter of Credit – ${selectedLC.lcNumber || `LC-${selectedLC.id}`}`}
          size="xl"
          footer={<>
            <button onClick={() => setDetailOpen(false)} className="btn-secondary">Close</button>
            {user?.role === 'CLIENT' && selectedLC.status === 'DRAFT' && (
              <button onClick={() => handleUpdateLCStatus('IN_REVIEW')} className="btn-primary">Submit for Review</button>
            )}
            {user?.role !== 'CLIENT' && selectedLC.status === 'IN_REVIEW' && (
              <>
                <button onClick={() => handleUpdateLCStatus('REJECTED')} className="btn-danger">Reject</button>
                <button onClick={() => handleUpdateLCStatus('APPROVED')} className="btn-success">Approve LC</button>
              </>
            )}
          </>}
        >
          {/* Sub-tab selection */}
          <div className="flex gap-2 p-1 bg-slate-900/60 border border-white/8 rounded-xl w-fit mb-5">
            <button onClick={() => setDetailTab('details')} className={detailTab === 'details' ? 'tab-btn-active' : 'tab-btn'}>Details</button>
            <button onClick={() => setDetailTab('amendments')} className={detailTab === 'amendments' ? 'tab-btn-active' : 'tab-btn'}>
              Amendments ({amendments.length})
            </button>
            <button onClick={() => setDetailTab('drawings')} className={detailTab === 'drawings' ? 'tab-btn-active' : 'tab-btn'}>
              Drawings ({drawings.length})
            </button>
          </div>

          {/* TAB 1: DETAILS */}
          {detailTab === 'details' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm text-slate-300">
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">LC Number</span>
                <span className="font-semibold text-white">{selectedLC.lcNumber || '—'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Status</span>
                <StatusBadge status={selectedLC.status} />
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">LC Type</span>
                <span className="font-semibold text-white">{selectedLC.lcType}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Amount</span>
                <span className="font-semibold text-white">{selectedLC.currency} {Number(selectedLC.amount || selectedLC.lcAmount || 0).toLocaleString()}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Applicant (Buyer)</span>
                <span className="font-semibold text-white">{selectedLC.applicantName}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Beneficiary (Seller)</span>
                <span className="font-semibold text-white">{selectedLC.beneficiaryName} ({selectedLC.beneficiaryCountry || '—'})</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Issue Date</span>
                <span className="font-semibold text-white">{selectedLC.issueDate || '—'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Expiry Date</span>
                <span className="font-semibold text-white">{selectedLC.expiryDate || '—'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Port of Loading</span>
                <span className="font-semibold text-white">{selectedLC.portOfLoading || '—'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Port of Discharge</span>
                <span className="font-semibold text-white">{selectedLC.portOfDischarge || '—'}</span>
              </div>
            </div>
          )}

          {/* TAB 2: AMENDMENTS */}
          {detailTab === 'amendments' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-white font-bold text-base">Amendment History</h3>
                {user?.role === 'CLIENT' && selectedLC.status === 'APPROVED' && (
                  <button onClick={() => setAmendmentOpen(true)} className="btn-primary py-1 px-3 text-xs flex items-center gap-1">
                    <Plus size={12} /> Request Amendment
                  </button>
                )}
              </div>

              {loadingAmendments ? (
                <div className="skeleton h-20 rounded-xl" />
              ) : amendments.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">No amendments requested for this LC.</p>
              ) : (
                <div className="space-y-3">
                  {amendments.map((am) => (
                    <div key={am.id} className="p-3.5 rounded-xl bg-white/5 border border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-300">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-white text-sm">{am.amendmentNumber}</span>
                          <StatusBadge status={am.status} />
                        </div>
                        <p className="text-slate-400">
                          New Amount: <strong className="text-white">{selectedLC.currency} {am.newAmount.toLocaleString()}</strong> ·
                          New Expiry: <strong className="text-white">{am.newExpiryDate}</strong>
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1">Requested by: {am.createdByName} · Created on: {new Date(am.createdAt).toLocaleDateString()}</p>
                      </div>

                      {/* Admin/Ops Action Panel */}
                      {user?.role !== 'CLIENT' && am.status === 'PENDING_APPROVAL' && (
                        <div className="flex gap-2">
                          <button onClick={() => handleProcessAmendment(am.id, 'REJECTED')} className="btn-danger py-1 px-2.5 text-[10px] flex items-center gap-1"><XCircle size={11} /> Reject</button>
                          <button onClick={() => handleProcessAmendment(am.id, 'APPROVED')} className="btn-success py-1 px-2.5 text-[10px] flex items-center gap-1"><CheckCircle size={11} /> Approve</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: DRAWINGS */}
          {detailTab === 'drawings' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-white font-bold text-base">Presented Drawings</h3>
                {user?.role === 'CLIENT' && selectedLC.status === 'APPROVED' && (
                  <button onClick={() => setDrawingOpen(true)} className="btn-primary py-1 px-3 text-xs flex items-center gap-1">
                    <Plus size={12} /> Present Drawing
                  </button>
                )}
              </div>

              {loadingDrawings ? (
                <div className="skeleton h-20 rounded-xl" />
              ) : drawings.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">No documentary drawings presented under this LC.</p>
              ) : (
                <div className="space-y-3">
                  {drawings.map((dr) => (
                    <div key={dr.id} className="p-3.5 rounded-xl bg-white/5 border border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-300">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-white text-sm">{dr.drawingRef}</span>
                          <StatusBadge status={dr.status} />
                        </div>
                        <p className="text-slate-400">
                          Amount: <strong className="text-white">{selectedLC.currency} {dr.amount.toLocaleString()}</strong> ·
                          Presented: <strong className="text-white">{dr.presentationDate}</strong>
                        </p>
                        <p className="text-slate-400 mt-1">Documents: <span className="text-slate-500">{dr.presentedDocuments?.join(', ') || 'None'}</span></p>
                        {dr.discrepancyRemarks && (
                          <div className="mt-2 p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[10px] text-rose-400 flex items-start gap-1">
                            <AlertTriangle size={12} className="flex-shrink-0 mt-0.5" />
                            <span>Discrepancies: {dr.discrepancyRemarks}</span>
                          </div>
                        )}
                      </div>

                      {/* Admin/Ops Action Panel */}
                      {user?.role !== 'CLIENT' && dr.status === 'PENDING_REVIEW' && (
                        <div className="flex gap-2 flex-shrink-0">
                          <button onClick={() => handleProcessDrawing(dr.id, 'REJECTED')} className="btn-danger py-1 px-2 text-[10px] flex items-center gap-1"><XCircle size={10} /> Reject</button>
                          <button onClick={() => handleProcessDrawing(dr.id, 'DISCREPANT')} className="btn-warning py-1 px-2 text-[10px] flex items-center gap-1"><AlertTriangle size={10} /> Discrepant</button>
                          <button onClick={() => handleProcessDrawing(dr.id, 'APPROVED')} className="btn-success py-1 px-2 text-[10px] flex items-center gap-1"><CheckCircle size={10} /> Approve</button>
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

      {/* Amendment Request Nested Modal */}
      <Modal
        open={amendmentOpen}
        onClose={() => setAmendmentOpen(false)}
        title="Request LC Amendment"
        size="md"
        footer={<>
          <button onClick={() => setAmendmentOpen(false)} className="btn-secondary" disabled={processing}>Cancel</button>
          <button form="amendment-form" type="submit" className="btn-primary" disabled={processing}>
            {processing ? 'Submitting…' : 'Submit Request'}
          </button>
        </>}
      >
        <form id="amendment-form" onSubmit={amendmentForm.handleSubmit(onSubmitAmendment)} className="space-y-4">
          <div>
            <label className="tv-label">New Amount</label>
            <input
              {...amendmentForm.register('newAmount', { required: 'New amount is required' })}
              type="number"
              step="0.01"
              placeholder="Enter new LC amount"
              className="tv-input"
            />
          </div>
          <div>
            <label className="tv-label">New Expiry Date</label>
            <input
              {...amendmentForm.register('newExpiryDate', { required: 'New expiry date is required' })}
              type="date"
              className="tv-input"
            />
          </div>
          <div>
            <label className="tv-label">Justification / Remarks</label>
            <textarea
              {...amendmentForm.register('justification', { required: 'Justification is required' })}
              placeholder="Describe reasons for the amendment..."
              rows={3}
              className="tv-input py-2"
            />
          </div>
        </form>
      </Modal>

      {/* Present Drawing Nested Modal */}
      <Modal
        open={drawingOpen}
        onClose={() => setDrawingOpen(false)}
        title="Present LC Drawing"
        size="md"
        footer={<>
          <button onClick={() => setDrawingOpen(false)} className="btn-secondary" disabled={processing}>Cancel</button>
          <button form="drawing-form" type="submit" className="btn-primary" disabled={processing}>
            {processing ? 'Submitting…' : 'Present Drawing'}
          </button>
        </>}
      >
        <form id="drawing-form" onSubmit={drawingForm.handleSubmit(onSubmitDrawing)} className="space-y-4">
          <div>
            <label className="tv-label">Drawing Amount</label>
            <input
              {...drawingForm.register('amount', { required: 'Amount is required' })}
              type="number"
              step="0.01"
              placeholder="Enter drawing amount"
              className="tv-input"
            />
          </div>
          <div>
            <label className="tv-label">Documents Presented</label>
            <textarea
              {...drawingForm.register('documentsPresented', { required: 'Specify presented documents' })}
              placeholder="e.g. Bill of Lading, Commercial Invoice, Packing List (comma-separated)"
              rows={3}
              className="tv-input py-2"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
