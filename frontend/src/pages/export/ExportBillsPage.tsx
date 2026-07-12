import React, { useState, useEffect } from 'react';
import { FileText, Plus, Search, Eye, RefreshCw, CheckCircle, XCircle } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { exportBillApi, corporateApi } from '../../api/index';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/ui/Modal';
import { ExportBill, CorporateClient, CollectionInstruction } from '../../types';
import toast from 'react-hot-toast';

export default function ExportBillsPage() {
  const { user } = useAuth();
  
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<'bills' | 'collections'>('bills');

  // Common loading / search
  const [loading, setLoading] = useState(true);
  const [search, setSearch]   = useState('');

  // Export Bills list and creation states
  const [bills, setBills]           = useState<ExportBill[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [clients, setClients]       = useState<CorporateClient[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Collections list and registration states
  const [collections, setCollections] = useState<CollectionInstruction[]>([]);
  const [regOpen, setRegOpen]         = useState(false);
  const [regSubmitting, setRegSubmitting] = useState(false);

  const billForm = useForm<any>({
    defaultValues: {
      billType: 'SIGHT',
      currency: 'USD',
      maturityDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    }
  });

  const collectionForm = useForm<any>({
    defaultValues: {
      instructionType: 'DP',
      currency: 'USD',
      tenureType: 'SIGHT',
      instructionDate: new Date().toISOString().split('T')[0],
    }
  });

  const selectedClient = billForm.watch('clientId');
  const regSelectedClient = collectionForm.watch('clientId');

  // Load Bills
  const fetchBills = async () => {
    setLoading(true);
    try {
      const res = await exportBillApi.getAll();
      setBills(res.data?.data || []);
    } catch { toast.error('Failed to load Export Bills'); }
    finally { setLoading(false); }
  };

  // Load Collections
  const fetchCollections = async () => {
    setLoading(true);
    try {
      const res = await exportBillApi.getAllCollections();
      setCollections(res.data?.data || []);
    } catch { toast.error('Failed to load Collection Instructions'); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    if (activeTab === 'bills') {
      fetchBills();
    } else {
      fetchCollections();
    }
  }, [activeTab]);

  // Load clients list for Admin/Staff
  useEffect(() => {
    if ((createOpen || regOpen) && user?.role !== 'CLIENT') {
      corporateApi.getAll()
        .then(res => setClients(res.data?.data || []))
        .catch(() => toast.error('Failed to load corporate clients'));
    }
  }, [createOpen, regOpen, user?.role]);

  // Submit new Export Bill
  const onBillSubmit = async (data: any) => {
    const clientId = user?.role === 'CLIENT' ? user?.corporateClient?.id : Number(data.clientId);
    if (!clientId) {
      toast.error('No corporate client selected or linked');
      return;
    }

    setSubmitting(true);
    const payload = {
      billNumber: data.billNumber,
      billType: data.billType,
      amount: Number(data.amount),
      currency: data.currency,
      drawerName: data.drawerName,
      draweeName: data.draweeName,
      buyerCountry: data.buyerCountry,
      maturityDate: data.maturityDate,
      collectionBank: data.collectionBank,
    };

    try {
      await exportBillApi.create(payload, { clientId });
      toast.success('Export Bill initiated successfully!');
      setCreateOpen(false);
      fetchBills();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to initiate Export Bill');
    } finally {
      setSubmitting(false);
    }
  };

  // Submit new Collection Instruction
  const onCollectionSubmit = async (data: any) => {
    const clientId = user?.role === 'CLIENT' ? user?.corporateClient?.id : Number(data.clientId);
    if (!clientId) {
      toast.error('No corporate client selected or linked');
      return;
    }

    setRegSubmitting(true);
    const payload = {
      instructionRef: data.instructionRef,
      collectingBankRef: data.collectingBankRef,
      amount: Number(data.amount),
      currency: data.currency,
      tenureType: data.tenureType,
      instructionType: data.instructionType,
      draweeName: data.draweeName,
      instructionDetails: data.instructionDetails,
    };

    try {
      await exportBillApi.createCollection(payload, { clientId });
      toast.success('Collection Instruction registered successfully!');
      setRegOpen(false);
      collectionForm.reset();
      fetchCollections();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to register Collection Instruction');
    } finally {
      setRegSubmitting(false);
    }
  };

  // Maker-checker update status of collection instruction
  const handleUpdateCollectionStatus = async (id: number, status: string) => {
    try {
      await exportBillApi.updateCollectionStatus(id, { status });
      toast.success(`Collection instruction updated to ${status}`);
      fetchCollections();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update status');
    }
  };

  // Filter bills
  const filteredBills = bills.filter(b =>
    !search || 
    b.billNumber?.toLowerCase().includes(search.toLowerCase()) ||
    b.draweeName?.toLowerCase().includes(search.toLowerCase())
  );

  // Filter collections
  const filteredCollections = collections.filter(c =>
    !search ||
    c.instructionRef?.toLowerCase().includes(search.toLowerCase()) ||
    c.draweeName?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <FileText size={22} className="text-amber-400" /> Export Bills & Collections
          </h1>
          <p className="text-slate-500 text-sm mt-1">Track export bill processing and documentary collections</p>
        </div>
        <div className="flex gap-2">
          <button onClick={activeTab === 'bills' ? fetchBills : fetchCollections} className="btn-secondary py-2">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          {activeTab === 'bills' ? (
            <button onClick={() => {
              billForm.reset({
                billNumber: 'EXP-BILL-' + Math.floor(1000 + Math.random() * 9000),
                billType: 'SIGHT',
                currency: 'USD',
                maturityDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                drawerName: user?.fullName || '',
              });
              setCreateOpen(true);
            }} className="btn-primary flex items-center gap-2">
              <Plus size={15} /> New Bill
            </button>
          ) : (
            <button onClick={() => {
              collectionForm.reset({
                instructionRef: 'COL-INST-' + Math.floor(100 + Math.random() * 900),
                instructionType: 'DP',
                currency: 'USD',
                tenureType: 'SIGHT',
                instructionDetails: '',
              });
              setRegOpen(true);
            }} className="btn-primary flex items-center gap-2">
              <Plus size={15} /> Register Collection
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-1 bg-slate-900/60 border border-white/8 rounded-xl w-fit">
        <button onClick={() => { setSearch(''); setActiveTab('bills'); }} className={activeTab === 'bills' ? 'tab-btn-active' : 'tab-btn'}>
          Export Bills
        </button>
        <button onClick={() => { setSearch(''); setActiveTab('collections'); }} className={activeTab === 'collections' ? 'tab-btn-active' : 'tab-btn'}>
          Collection Instructions
        </button>
      </div>

      {/* Main List */}
      <div className="glass-card overflow-hidden">
        <div className="flex items-center gap-3 p-4 border-b border-white/8">
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={activeTab === 'bills' ? 'Search bills…' : 'Search collections…'}
              className="tv-input pl-9 py-2 text-xs"
            />
          </div>
        </div>

        {/* TAB 1: EXPORT BILLS */}
        {activeTab === 'bills' && (
          <div className="tv-table-wrapper">
            <table className="tv-table">
              <thead>
                <tr>
                  <th>Reference / Number</th>
                  <th>Type</th>
                  <th>Drawee</th>
                  <th>Amount</th>
                  <th>Maturity Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? Array.from({length:5}).map((_,i) => <tr key={i}><td colSpan={7}><div className="skeleton h-5 my-2 rounded" /></td></tr>)
                : filteredBills.length === 0 ? <tr><td colSpan={7} className="py-12 text-center text-slate-500">No export bill records found</td></tr>
                : filteredBills.map(b => (
                  <tr key={b.id}>
                    <td><p className="font-semibold text-white text-sm">{b.billNumber || `EB-${b.id}`}</p></td>
                    <td><span className="text-xs text-slate-400">{b.billType?.replace('_', ' ') || '—'}</span></td>
                    <td>
                      <div>
                        <p className="text-sm text-slate-300 font-medium">{b.draweeName || '—'}</p>
                        <p className="text-[10px] text-slate-500 uppercase">{b.buyerCountry || '—'}</p>
                      </div>
                    </td>
                    <td><span className="font-semibold text-white text-sm">{b.currency} {Number(b.amount||0).toLocaleString()}</span></td>
                    <td><span className="text-xs text-slate-400">{b.maturityDate || '—'}</span></td>
                    <td><StatusBadge status={b.status} /></td>
                    <td>
                      <div className="flex gap-1.5">
                        <button className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors"><Eye size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 2: COLLECTION INSTRUCTIONS */}
        {activeTab === 'collections' && (
          <div className="tv-table-wrapper">
            <table className="tv-table">
              <thead>
                <tr>
                  <th>Ref Number</th>
                  <th>Type</th>
                  <th>Tenure</th>
                  <th>Drawee</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? Array.from({length:5}).map((_,i) => <tr key={i}><td colSpan={7}><div className="skeleton h-5 my-2 rounded" /></td></tr>)
                : filteredCollections.length === 0 ? <tr><td colSpan={7} className="py-12 text-center text-slate-500">No collection instructions registered</td></tr>
                : filteredCollections.map(c => (
                  <tr key={c.id}>
                    <td>
                      <div>
                        <p className="font-semibold text-white text-sm">{c.instructionRef}</p>
                        <p className="text-[10px] text-slate-500">{c.client?.companyName || '—'}</p>
                      </div>
                    </td>
                    <td><span className="text-xs text-slate-400 font-semibold">{c.instructionType}</span></td>
                    <td><span className="text-xs text-slate-400">{c.tenureType}</span></td>
                    <td><span className="text-sm text-slate-300 font-medium">{c.draweeName}</span></td>
                    <td><span className="font-semibold text-white text-sm">{c.currency} {Number(c.amount).toLocaleString()}</span></td>
                    <td><StatusBadge status={c.status} /></td>
                    <td>
                      <div className="flex items-center justify-end gap-1.5">
                        {user?.role !== 'CLIENT' && c.status === 'PENDING' && (
                          <>
                            <button onClick={() => handleUpdateCollectionStatus(c.id, 'RETURNED')} className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition-colors" title="Return / Reject"><XCircle size={13} /></button>
                            <button onClick={() => handleUpdateCollectionStatus(c.id, 'SENT')} className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-colors" title="Send / Process"><CheckCircle size={13} /></button>
                          </>
                        )}
                        {user?.role !== 'CLIENT' && c.status === 'SENT' && (
                          <button onClick={() => handleUpdateCollectionStatus(c.id, 'COLLECTED')} className="btn-success py-1 px-2 text-[10px]">Settle / Collect</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 py-3 border-t border-white/8 text-xs text-slate-600">
          {activeTab === 'bills' ? filteredBills.length : filteredCollections.length} records
        </div>
      </div>

      {/* Bill Initiation Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Initiate Export Bill"
        size="lg"
        footer={<>
          <button onClick={() => setCreateOpen(false)} className="btn-secondary" disabled={submitting}>Cancel</button>
          <button form="create-bill-form" type="submit" className="btn-primary" disabled={submitting}>Initiate Bill</button>
        </>}
      >
        <form id="create-bill-form" onSubmit={billForm.handleSubmit(onBillSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {user?.role !== 'CLIENT' ? (
              <div>
                <label className="tv-label">Corporate Client</label>
                <select
                  {...billForm.register('clientId', { required: 'Corporate client is required' })}
                  className="tv-input appearance-none"
                >
                  <option value="">Select client…</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.id}>{c.companyName}</option>
                  ))}
                </select>
                {billForm.formState.errors.clientId && <p className="text-rose-400 text-xs mt-1">{String(billForm.formState.errors.clientId.message)}</p>}
              </div>
            ) : (
              <div>
                <label className="tv-label">Corporate Client</label>
                <input
                  type="text"
                  value={user?.corporateClient?.companyName || ''}
                  readOnly
                  className="tv-input opacity-60 cursor-not-allowed"
                />
              </div>
            )}

            <div>
              <label className="tv-label">Bill Number</label>
              <input
                {...billForm.register('billNumber', { required: 'Bill number is required' })}
                placeholder="EXP-BILL-1001"
                className="tv-input"
              />
              {billForm.formState.errors.billNumber && <p className="text-rose-400 text-xs mt-1">{String(billForm.formState.errors.billNumber.message)}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="tv-label">Bill Type</label>
              <select {...billForm.register('billType')} className="tv-input appearance-none">
                <option value="SIGHT">Sight D/P</option>
                <option value="USANCE">Usance D/A</option>
              </select>
            </div>
            <div>
              <label className="tv-label">Amount</label>
              <input
                {...billForm.register('amount', { required: 'Amount is required', min: { value: 1, message: 'Must be greater than 0' } })}
                type="number"
                step="0.01"
                placeholder="Enter bill amount"
                className="tv-input"
              />
              {billForm.formState.errors.amount && <p className="text-rose-400 text-xs mt-1">{String(billForm.formState.errors.amount.message)}</p>}
            </div>
            <div>
              <label className="tv-label">Currency</label>
              <select {...billForm.register('currency')} className="tv-input appearance-none">
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="JPY">JPY (¥)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="tv-label">Drawer Name (Exporter)</label>
              <input
                {...billForm.register('drawerName', { required: 'Drawer name is required' })}
                placeholder="Acme Export Division"
                className="tv-input"
              />
              {billForm.formState.errors.drawerName && <p className="text-rose-400 text-xs mt-1">{String(billForm.formState.errors.drawerName.message)}</p>}
            </div>
            <div>
              <label className="tv-label">Drawee Name (Buyer)</label>
              <input
                {...billForm.register('draweeName', { required: 'Drawee name is required' })}
                placeholder="Global Imports Corp"
                className="tv-input"
              />
              {billForm.formState.errors.draweeName && <p className="text-rose-400 text-xs mt-1">{String(billForm.formState.errors.draweeName.message)}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="tv-label">Buyer Country</label>
              <input
                {...billForm.register('buyerCountry', { required: 'Buyer country is required' })}
                placeholder="Germany"
                className="tv-input"
              />
              {billForm.formState.errors.buyerCountry && <p className="text-rose-400 text-xs mt-1">{String(billForm.formState.errors.buyerCountry.message)}</p>}
            </div>
            <div>
              <label className="tv-label">Maturity / Due Date</label>
              <input
                {...billForm.register('maturityDate', { required: 'Maturity date is required' })}
                type="date"
                className="tv-input"
              />
              {billForm.formState.errors.maturityDate && <p className="text-rose-400 text-xs mt-1">{String(billForm.formState.errors.maturityDate.message)}</p>}
            </div>
            <div>
              <label className="tv-label">Collection Bank</label>
              <input
                {...billForm.register('collectionBank', { required: 'Collection bank is required' })}
                placeholder="Deutsche Bank AG"
                className="tv-input"
              />
              {billForm.formState.errors.collectionBank && <p className="text-rose-400 text-xs mt-1">{String(billForm.formState.errors.collectionBank.message)}</p>}
            </div>
          </div>
        </form>
      </Modal>

      {/* Collection Instruction Registration Modal */}
      <Modal
        open={regOpen}
        onClose={() => setRegOpen(false)}
        title="Register Collection Instruction"
        size="lg"
        footer={<>
          <button onClick={() => setRegOpen(false)} className="btn-secondary" disabled={regSubmitting}>Cancel</button>
          <button form="create-collection-form" type="submit" className="btn-primary" disabled={regSubmitting}>Register</button>
        </>}
      >
        <form id="create-collection-form" onSubmit={collectionForm.handleSubmit(onCollectionSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {user?.role !== 'CLIENT' ? (
              <div>
                <label className="tv-label">Corporate Client</label>
                <select
                  {...collectionForm.register('clientId', { required: 'Corporate client is required' })}
                  className="tv-input appearance-none"
                >
                  <option value="">Select client…</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.id}>{c.companyName}</option>
                  ))}
                </select>
                {collectionForm.formState.errors.clientId && <p className="text-rose-400 text-xs mt-1">{String(collectionForm.formState.errors.clientId.message)}</p>}
              </div>
            ) : (
              <div>
                <label className="tv-label">Corporate Client</label>
                <input
                  type="text"
                  value={user?.corporateClient?.companyName || ''}
                  readOnly
                  className="tv-input opacity-60 cursor-not-allowed"
                />
              </div>
            )}

            <div>
              <label className="tv-label">Instruction Reference</label>
              <input
                {...collectionForm.register('instructionRef', { required: 'Reference is required' })}
                placeholder="COL-INST-101"
                className="tv-input"
              />
              {collectionForm.formState.errors.instructionRef && <p className="text-rose-400 text-xs mt-1">{String(collectionForm.formState.errors.instructionRef.message)}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="tv-label">Instruction Type</label>
              <select {...collectionForm.register('instructionType')} className="tv-input appearance-none">
                <option value="DP">DP (Documents against Payment)</option>
                <option value="DAP">DAP (Delivered at Place)</option>
                <option value="DAT">DAT (Delivered at Terminal)</option>
              </select>
            </div>
            <div>
              <label className="tv-label">Amount</label>
              <input
                {...collectionForm.register('amount', { required: 'Amount is required' })}
                type="number"
                step="0.01"
                placeholder="Enter amount"
                className="tv-input"
              />
              {collectionForm.formState.errors.amount && <p className="text-rose-400 text-xs mt-1">{String(collectionForm.formState.errors.amount.message)}</p>}
            </div>
            <div>
              <label className="tv-label">Currency</label>
              <select {...collectionForm.register('currency')} className="tv-input appearance-none">
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="JPY">JPY (¥)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="tv-label">Tenure Type</label>
              <select {...collectionForm.register('tenureType')} className="tv-input appearance-none">
                <option value="SIGHT">SIGHT</option>
                <option value="USANCE">USANCE</option>
              </select>
            </div>
            <div>
              <label className="tv-label">Drawee Name</label>
              <input
                {...collectionForm.register('draweeName', { required: 'Drawee name is required' })}
                placeholder="Enter drawee name"
                className="tv-input"
              />
              {collectionForm.formState.errors.draweeName && <p className="text-rose-400 text-xs mt-1">{String(collectionForm.formState.errors.draweeName.message)}</p>}
            </div>
            <div>
              <label className="tv-label">Collecting Bank Ref (optional)</label>
              <input
                {...collectionForm.register('collectingBankRef')}
                placeholder="BK-REF-998"
                className="tv-input"
              />
            </div>
          </div>

          <div>
            <label className="tv-label">Remittance & Settlement details</label>
            <textarea
              {...collectionForm.register('instructionDetails')}
              placeholder="Describe document delivery instructions and payment rules..."
              rows={3}
              className="tv-input py-2"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
