import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Building2, Plus, Search, Eye, RefreshCw, Briefcase, Calendar, DollarSign, Edit3, ShieldAlert } from 'lucide-react';
import { corporateApi, usersApi } from '../../api/index';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CorporateClient, CreditFacility, User } from '../../types';
import Modal from '../../components/ui/Modal';
import toast from 'react-hot-toast';

export default function CorporatePage() {
  const { user } = useAuth();
  const [clients, setClients] = useState<CorporateClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch]   = useState('');

  // Onboard client modal
  const [onboardOpen, setOnboardOpen] = useState(false);
  const [rms, setRms]                 = useState<User[]>([]);
  const [submitting, setSubmitting]   = useState(false);

  // Edit client modal
  const [editOpen, setEditOpen] = useState(false);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const editForm = useForm<any>();

  // Detail view modal
  const [selectedClient, setSelectedClient] = useState<CorporateClient | null>(null);
  const [detailOpen, setDetailOpen]         = useState(false);
  
  // Facilities lists
  const [facilities, setFacilities] = useState<CreditFacility[]>([]);
  const [loadingFac, setLoadingFac] = useState(false);

  // Facility management modals
  const [facilityOpen, setFacilityOpen]     = useState(false);
  const [editingFacility, setEditingFacility] = useState<CreditFacility | null>(null);
  const [facSubmitting, setFacSubmitting]   = useState(false);

  const onboardForm = useForm<any>({
    defaultValues: {
      kycStatus: 'PENDING',
      status: 'ACTIVE',
      creditLimit: '',
    }
  });

  const facilityForm = useForm<any>({
    defaultValues: {
      facilityType: 'TERM_LOAN',
      limitAmount: '',
      currency: 'USD',
      expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 1 year default
      status: 'ACTIVE',
    }
  });

  const fetchClients = async () => {
    setLoading(true);
    try {
      const res = await corporateApi.getAll();
      setClients(res.data?.data || []);
    } catch { toast.error('Failed to load corporate clients'); }
    finally { setLoading(false); }
  };

  const fetchFacilities = async (clientId: number) => {
    setLoadingFac(true);
    try {
      const res = await corporateApi.getFacilities(clientId);
      setFacilities(res.data?.data || []);
    } catch { toast.error('Failed to load credit facilities'); }
    finally { setLoadingFac(false); }
  };

  useEffect(() => {
    fetchClients();
  }, []);

  // Load relationship managers for client onboarding/editing
  useEffect(() => {
    if ((onboardOpen || editOpen) && user?.role === 'ADMIN') {
      usersApi.getAll()
        .then(res => {
          const list = res.data?.data || [];
          setRms(list.filter(u => u.role === 'RELATIONSHIP_MANAGER'));
        })
        .catch(() => {});
    }
  }, [onboardOpen, editOpen, user?.role]);

  const handleOpenDetail = (client: CorporateClient) => {
    setSelectedClient(client);
    setDetailOpen(true);
    fetchFacilities(client.id);
  };

  const handleOpenEdit = () => {
    if (!selectedClient) return;
    setDetailOpen(false); // Close Details Modal to show the Edit Modal in foreground
    editForm.reset({
      companyName: selectedClient.companyName || '',
      registrationNumber: selectedClient.registrationNumber || '',
      taxId: selectedClient.taxId || '',
      country: selectedClient.country || '',
      industry: selectedClient.industry || '',
      creditLimit: selectedClient.creditLimit || '',
      kycStatus: selectedClient.kycStatus || 'PENDING',
      status: selectedClient.status || 'ACTIVE',
      relationshipManagerId: selectedClient.relationshipManagerId || '',
    });
    setEditOpen(true);
  };

  const onEditSubmit = async (data: any) => {
    if (!selectedClient) return;
    setEditSubmitting(true);
    try {
      const res = await corporateApi.update(selectedClient.id, {
        companyName: data.companyName,
        taxId: data.taxId,
        country: data.country,
        registrationNumber: data.registrationNumber,
        industry: data.industry,
        creditLimit: Number(data.creditLimit),
        kycStatus: data.kycStatus,
        status: data.status,
        relationshipManagerId: data.relationshipManagerId ? Number(data.relationshipManagerId) : null,
      });
      toast.success('Corporate client profile updated successfully!');
      setEditOpen(false);
      setSelectedClient(res.data?.data || null);
      fetchClients();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update corporate client');
    } finally {
      setEditSubmitting(false);
    }
  };

  // Submit client onboarding
  const onOnboardSubmit = async (data: any) => {
    setSubmitting(true);
    try {
      await corporateApi.create({
        companyName: data.companyName,
        taxId: data.taxId,
        country: data.country,
        registrationNumber: data.registrationNumber,
        industry: data.industry,
        creditLimit: Number(data.creditLimit),
        kycStatus: data.kycStatus,
        status: data.status,
        relationshipManagerId: data.relationshipManagerId ? Number(data.relationshipManagerId) : null,
      });
      toast.success('Corporate client onboarded successfully!');
      setOnboardOpen(false);
      onboardForm.reset();
      fetchClients();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to onboard client');
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Facility Creation / Update
  const onFacilitySubmit = async (data: any) => {
    if (!selectedClient) return;
    setFacSubmitting(true);
    const payload = {
      facilityNumber: data.facilityNumber,
      facilityType: data.facilityType,
      limitAmount: Number(data.limitAmount),
      utilizedAmount: editingFacility ? Number(editingFacility.utilizedAmount) : 0,
      currency: data.currency,
      expiryDate: data.expiryDate,
      status: data.status,
    };

    try {
      if (editingFacility) {
        await corporateApi.updateFacility(editingFacility.id, payload);
        toast.success('Credit facility updated successfully');
      } else {
        await corporateApi.createFacility(payload, { clientId: selectedClient.id });
        toast.success('Credit facility created successfully');
      }
      setFacilityOpen(false);
      setEditingFacility(null);
      facilityForm.reset();
      fetchFacilities(selectedClient.id);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to save facility');
    } finally {
      setFacSubmitting(false);
    }
  };

  const handleEditFacility = (fac: CreditFacility) => {
    setEditingFacility(fac);
    facilityForm.reset({
      facilityNumber: fac.facilityNumber,
      facilityType: fac.facilityType,
      limitAmount: fac.limitAmount,
      currency: fac.currency,
      expiryDate: fac.expiryDate,
      status: fac.status,
    });
    setFacilityOpen(true);
  };

  const filtered = clients.filter(c =>
    !search || c.companyName?.toLowerCase().includes(search.toLowerCase()) ||
    c.registrationNumber?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2"><Building2 size={22} className="text-teal-400" /> Corporate Clients</h1>
          <p className="text-slate-500 text-sm mt-1">Manage client profiles, credit facilities, and portfolios</p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchClients} className="btn-secondary py-2"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /></button>
          {user?.role === 'ADMIN' && (
            <button onClick={() => setOnboardOpen(true)} className="btn-primary flex items-center gap-2">
              <Plus size={15} /> Onboard Client
            </button>
          )}
        </div>
      </div>

      <div className="glass-card overflow-hidden">
        <div className="flex items-center gap-3 p-4 border-b border-white/8">
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search clients…" className="tv-input pl-9 py-2 text-xs" />
          </div>
        </div>
        <div className="tv-table-wrapper">
          <table className="tv-table">
            <thead><tr><th>Company</th><th>Reg. No.</th><th>Country</th><th>KYC Status</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {loading ? Array.from({length:5}).map((_,i) => <tr key={i}><td colSpan={6}><div className="skeleton h-5 my-2 rounded" /></td></tr>)
              : filtered.length === 0 ? <tr><td colSpan={6} className="py-12 text-center text-slate-500">No corporate clients found</td></tr>
              : filtered.map(c => (
                <tr key={c.id}>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-teal-500/15 flex items-center justify-center flex-shrink-0">
                        <Building2 size={13} className="text-teal-400" />
                      </div>
                      <div>
                        <p className="font-semibold text-white text-sm">{c.companyName}</p>
                        <p className="text-xs text-slate-500">ID: #{c.id}</p>
                      </div>
                    </div>
                  </td>
                  <td><span className="text-xs text-slate-400">{c.registrationNumber || '—'}</span></td>
                  <td><span className="text-sm text-slate-300">{c.country || '—'}</span></td>
                  <td><StatusBadge status={c.kycStatus} /></td>
                  <td><StatusBadge status={c.status} /></td>
                  <td>
                    <div className="flex justify-end gap-1.5">
                      <button onClick={() => handleOpenDetail(c)} className="p-1.5 rounded-lg bg-teal-500/10 text-teal-400 hover:bg-teal-500/20 transition-colors" title="View details"><Eye size={13} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-white/8 text-xs text-slate-600">{filtered.length} records</div>
      </div>

      {/* Onboard Client Modal */}
      <Modal
        open={onboardOpen}
        onClose={() => setOnboardOpen(false)}
        title="Onboard Corporate Client"
        size="lg"
        footer={<>
          <button onClick={() => setOnboardOpen(false)} className="btn-secondary" disabled={submitting}>Cancel</button>
          <button form="onboard-client-form" type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Onboarding…' : 'Onboard Client'}
          </button>
        </>}
      >
        <form id="onboard-client-form" onSubmit={onboardForm.handleSubmit(onOnboardSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="tv-label">Company Name</label>
              <input {...onboardForm.register('companyName', { required: 'Company name is required' })} placeholder="Enter company name" className="tv-input" />
            </div>
            <div>
              <label className="tv-label">Registration Number</label>
              <input {...onboardForm.register('registrationNumber', { required: 'Reg number is required' })} placeholder="REG-10928-AX" className="tv-input" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="tv-label">Tax ID / PAN</label>
              <input {...onboardForm.register('taxId', { required: 'Tax ID is required' })} placeholder="TX-1092-B" className="tv-input" />
            </div>
            <div>
              <label className="tv-label">Country of Incorporation</label>
              <input {...onboardForm.register('country', { required: 'Country is required' })} placeholder="United Kingdom" className="tv-input" />
            </div>
            <div>
              <label className="tv-label">Industry Sector</label>
              <input {...onboardForm.register('industry', { required: 'Industry is required' })} placeholder="Logistics / Manufacturing" className="tv-input" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="tv-label">Global Credit Limit</label>
              <input {...onboardForm.register('creditLimit', { required: 'Global limit is required' })} type="number" placeholder="Enter Credit Limit" className="tv-input" />
            </div>
            <div>
              <label className="tv-label">KYC Status</label>
              <select {...onboardForm.register('kycStatus')} className="tv-input appearance-none">
                <option value="PENDING">Pending Review</option>
                <option value="VERIFIED">Verified / Approved</option>
                <option value="EXPIRED">Expired</option>
              </select>
            </div>
            <div>
              <label className="tv-label">Relationship Manager</label>
              <select {...onboardForm.register('relationshipManagerId')} className="tv-input appearance-none">
                <option value="">Unassigned</option>
                {rms.map(rm => (
                  <option key={rm.id} value={rm.id}>{rm.fullName}</option>
                ))}
              </select>
            </div>
          </div>
        </form>
      </Modal>

      {/* Edit Client Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Corporate Client"
        size="lg"
        footer={<>
          <button onClick={() => setEditOpen(false)} className="btn-secondary" disabled={editSubmitting}>Cancel</button>
          <button form="edit-client-form" type="submit" className="btn-primary" disabled={editSubmitting}>
            {editSubmitting ? 'Saving…' : 'Save Changes'}
          </button>
        </>}
      >
        <form id="edit-client-form" onSubmit={editForm.handleSubmit(onEditSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="tv-label">Company Name</label>
              <input {...editForm.register('companyName', { required: 'Company name is required' })} placeholder="Enter company name" className="tv-input" />
            </div>
            <div>
              <label className="tv-label">Registration Number</label>
              <input {...editForm.register('registrationNumber', { required: 'Registration number is required' })} placeholder="REG-10928-AX" className="tv-input" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="tv-label">Tax ID / PAN</label>
              <input {...editForm.register('taxId', { required: 'Tax ID is required' })} placeholder="TX-1092-B" className="tv-input" />
            </div>
            <div>
              <label className="tv-label">Country of Incorporation</label>
              <input {...editForm.register('country', { required: 'Country is required' })} placeholder="United Kingdom" className="tv-input" />
            </div>
            <div>
              <label className="tv-label">Industry Sector</label>
              <input {...editForm.register('industry', { required: 'Industry is required' })} placeholder="Logistics / Manufacturing" className="tv-input" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="tv-label">Global Credit Limit</label>
              <input {...editForm.register('creditLimit', { required: 'Global limit is required' })} type="number" placeholder="Enter Credit Limit" className="tv-input" />
            </div>
            <div>
              <label className="tv-label">KYC Status</label>
              <select {...editForm.register('kycStatus')} className="tv-input appearance-none">
                <option value="PENDING">Pending Review</option>
                <option value="VERIFIED">Verified / Approved</option>
                <option value="EXPIRED">Expired</option>
              </select>
            </div>
            <div>
              <label className="tv-label">Account Status</label>
              <select {...editForm.register('status')} className="tv-input appearance-none">
                <option value="ACTIVE">Active</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
            <div>
              <label className="tv-label">Relationship Manager</label>
              <select {...editForm.register('relationshipManagerId')} className="tv-input appearance-none">
                <option value="">Unassigned</option>
                {rms.map(rm => (
                  <option key={rm.id} value={rm.id}>{rm.fullName}</option>
                ))}
              </select>
            </div>
          </div>
        </form>
      </Modal>

      {/* Client Details & Facilities Modal */}
      {selectedClient && (
        <Modal
          open={detailOpen}
          onClose={() => setDetailOpen(false)}
          title={`Corporate Client Details – ${selectedClient.companyName}`}
          size="xl"
          footer={<button onClick={() => setDetailOpen(false)} className="btn-secondary">Close</button>}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            {/* Left side: Client profile metadata */}
            <div className="md:col-span-1 p-4 rounded-xl bg-white/5 border border-white/8 space-y-4 text-xs text-slate-300">
              <div className="flex justify-between items-center mb-2">
                <h3 className="text-white font-bold text-sm uppercase tracking-wider">Company Metadata</h3>
                {user?.role === 'ADMIN' && (
                  <button onClick={handleOpenEdit} className="p-1 rounded bg-teal-500/10 text-teal-400 hover:bg-teal-500/20 transition-colors" title="Edit Profile">
                    <Edit3 size={12} />
                  </button>
                )}
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Tax ID</span>
                <span className="font-semibold text-white">{selectedClient.taxId}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Reg Number</span>
                <span className="font-semibold text-white">{selectedClient.registrationNumber}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">KYC Status</span>
                <StatusBadge status={selectedClient.kycStatus} />
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Account Status</span>
                <StatusBadge status={selectedClient.status} />
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Credit Limit</span>
                <span className="font-semibold text-white">${Number(selectedClient.creditLimit).toLocaleString()}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/5">
                <span className="text-slate-500">Country</span>
                <span className="font-semibold text-white">{selectedClient.country}</span>
              </div>
            </div>

            {/* Right side: Credit Facilities section */}
            <div className="md:col-span-2 space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-white font-bold text-sm uppercase tracking-wider">Credit Facilities</h3>
                {user?.role === 'ADMIN' && (
                  <button onClick={() => {
                    setEditingFacility(null);
                    facilityForm.reset({
                      facilityNumber: 'FAC-' + Math.floor(1000 + Math.random() * 9000),
                      facilityType: 'TERM_LOAN',
                      limitAmount: '',
                      currency: 'USD',
                      expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                      status: 'ACTIVE',
                    });
                    setFacilityOpen(true);
                  }} className="btn-primary py-1 px-3 text-xs flex items-center gap-1">
                    <Plus size={12} /> Add Facility
                  </button>
                )}
              </div>

              {loadingFac ? (
                <div className="skeleton h-20 rounded-xl" />
              ) : facilities.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">No credit facilities allocated for this corporate client.</p>
              ) : (
                <div className="space-y-3">
                  {facilities.map(fac => (
                    <div key={fac.id} className="p-3 rounded-xl bg-white/5 border border-white/8 flex items-center justify-between gap-4 text-xs text-slate-300">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-white text-sm">{fac.facilityNumber}</span>
                          <span className="badge bg-slate-500/10 text-slate-400 border border-slate-500/20">{fac.facilityType.replace('_', ' ')}</span>
                          <StatusBadge status={fac.status} />
                        </div>
                        <p className="text-slate-400">
                          Limit: <strong className="text-white">{fac.currency} {Number(fac.limitAmount).toLocaleString()}</strong> ·
                          Utilized: <strong className="text-white">{fac.currency} {Number(fac.utilizedAmount || 0).toLocaleString()}</strong>
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1">Expiry: {fac.expiryDate}</p>
                      </div>

                      {user?.role === 'ADMIN' && (
                        <button onClick={() => handleEditFacility(fac)} className="p-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 transition-colors">
                          <Edit3 size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        </Modal>
      )}

      {/* Credit Facility Create/Edit Modal */}
      <Modal
        open={facilityOpen}
        onClose={() => setFacilityOpen(false)}
        title={editingFacility ? 'Edit Credit Facility' : 'Create Credit Facility'}
        size="md"
        footer={<>
          <button onClick={() => setFacilityOpen(false)} className="btn-secondary" disabled={facSubmitting}>Cancel</button>
          <button form="facility-form" type="submit" className="btn-primary" disabled={facSubmitting}>
            {facSubmitting ? 'Saving…' : 'Save Facility'}
          </button>
        </>}
      >
        <form id="facility-form" onSubmit={facilityForm.handleSubmit(onFacilitySubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="tv-label">Facility Number</label>
              <input {...facilityForm.register('facilityNumber', { required: 'Facility number is required' })} placeholder="FAC-1001" className="tv-input" />
            </div>
            <div>
              <label className="tv-label">Facility Type</label>
              <select {...facilityForm.register('facilityType')} className="tv-input appearance-none">
                <option value="TERM_LOAN">Term Loan</option>
                <option value="REVOLVING_LINE">Revolving Line</option>
                <option value="LETTER_OF_CREDIT_FACILITY">Letter of Credit Facility</option>
                <option value="LCFacility">LC Facility (Legacy)</option>
                <option value="GUARANTEE_FACILITY">Guarantee Facility</option>
                <option value="BGFacility">BG Facility (Legacy)</option>
                <option value="ExportBillFacility">Export Bill Facility</option>
                <option value="Omnibus">Omnibus Facility</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="col-span-2">
              <label className="tv-label">Limit Amount</label>
              <input {...facilityForm.register('limitAmount', { required: 'Limit is required' })} type="number" placeholder="Enter amount limit" className="tv-input" />
            </div>
            <div>
              <label className="tv-label">Currency</label>
              <select {...facilityForm.register('currency')} className="tv-input appearance-none">
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="JPY">JPY (¥)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="tv-label">Expiry Date</label>
              <input {...facilityForm.register('expiryDate', { required: 'Expiry date is required' })} type="date" className="tv-input" />
            </div>
            <div>
              <label className="tv-label">Status</label>
              <select {...facilityForm.register('status')} className="tv-input appearance-none">
                <option value="ACTIVE">ACTIVE</option>
                <option value="EXPIRED">EXPIRED</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </select>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// Inline useAuth mapping for this component
import { useAuth } from '../../context/AuthContext';
