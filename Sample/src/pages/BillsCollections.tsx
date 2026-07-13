import React, { useState, useEffect, FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  FileSpreadsheet, Plus, Search, RefreshCw, X, CheckCircle, 
  Truck, AlertCircle, FileText, ArrowRight, ShieldCheck, 
  Activity, Clock, PackageCheck, Send
} from 'lucide-react';

export default function BillsCollections() {
  const { user } = useAuth();
  const isClient = user?.role === 'CLIENT';
  const isOps    = user?.role === 'OPERATIONS';
  const isAdmin  = user?.role === 'ADMIN';
  const corporateClientId = user?.corporateClient?.id ?? null;
  const canUpdateStatus = isOps || isAdmin;
  
  // Data State
  const [bills, setBills] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'bills' | 'collections'>('bills'); // bills | collections
  const [selectedItem, setSelectedItem] = useState<any | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [complianceHoldMsg, setComplianceHoldMsg] = useState<string | null>(null);

  // Modals & Panels State
  const [showCreateBillModal, setShowCreateBillModal] = useState(false);
  const [showCreateColModal, setShowCreateColModal] = useState(false);

  // Search/Filters State
  const [search, setSearch] = useState('');

  // 1. Create Export Bill Form State
  const [newBill, setNewBill] = useState<any>({
    billNumber: '',
    amount: '',
    currency: 'USD',
    drawerName: 'Acme Industrial Holdings',
    draweeName: '',
    maturityDate: '',
    collectionBank: ''
  });

  // 2. Create Collection Instruction Form State
  const [newCol, setNewCol] = useState<any>({
    instructionRef: '',
    amount: '',
    currency: 'USD',
    tenureType: 'SIGHT',
    draweeName: '',
    instructionDetails: ''
  });

  // Fetch Bills and Collections
  const fetchData = async () => {
    try {
      setLoading(true);
      const billsRes = await api.get('/bills');
      setBills(billsRes.data.data || []);

      const colRes = await api.get('/bills/collections');
      setCollections(colRes.data.data || []);

      if (corporateClientId) {
        const clientRes = await api.get('/corporates/clients');
        const clientList = clientRes.data.data || [];
        if (clientList.length > 0) {
          setNewBill((prev: any) => ({ ...prev, drawerName: clientList[0].companyName }));
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  // Status Update Handlers
  const BILL_WORKFLOW = [
    { status: 'INITIATED', tracking: 'DOCUMENTS_PREPARED', label: 'Initiated', icon: Clock },
    { status: 'DOCUMENTS_SENT', tracking: 'COURIER_DISPATCHED', label: 'Documents Sent', icon: Send },
    { status: 'ACCEPTED', tracking: 'DRAWEE_ACCEPTED', label: 'Accepted', icon: CheckCircle },
    { status: 'PAID', tracking: 'REMITTANCE_COMPLETE', label: 'Paid', icon: PackageCheck },
  ];

  const COL_WORKFLOW = [
    { status: 'PENDING', label: 'Pending', icon: Clock },
    { status: 'PROCESSING', label: 'Processing', icon: Activity },
    { status: 'COLLECTED', label: 'Collected', icon: PackageCheck },
  ];

  const handleUpdateBillStatus = async (billId: number, newStatus: string, trackingStatus: string) => {
    try {
      setUpdatingStatus(true);
      setComplianceHoldMsg(null);
      const res = await api.put(`/bills/${billId}/status`, { status: newStatus, trackingStatus });
      const updated = res.data.data;
      setBills(prev => prev.map(b => b.id === billId ? updated : b));
      setSelectedItem({ ...updated, type: 'bill' });
    } catch (e: any) {
      console.error(e);
      const msg = e.response?.data?.message || e.message;
      if (e.response?.status === 403 && msg.includes('COMPLIANCE_HOLD')) {
        setComplianceHoldMsg(msg);
      } else {
        alert('Failed to update bill status: ' + msg);
      }
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleMarkBillOverdue = async (billId: number) => {
    try {
      setUpdatingStatus(true);
      setComplianceHoldMsg(null);
      const res = await api.put(`/bills/${billId}/status`, { status: 'OVERDUE', trackingStatus: 'OVERDUE' });
      const updated = res.data.data;
      setBills(prev => prev.map(b => b.id === billId ? updated : b));
      setSelectedItem({ ...updated, type: 'bill' });
    } catch (e: any) {
      console.error(e);
      const msg = e.response?.data?.message || e.message;
      if (e.response?.status === 403 && msg.includes('COMPLIANCE_HOLD')) {
        setComplianceHoldMsg(msg);
      } else {
        alert('Failed to mark bill as overdue: ' + msg);
      }
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleUpdateColStatus = async (colId: number, newStatus: string) => {
    try {
      setUpdatingStatus(true);
      setComplianceHoldMsg(null);
      const res = await api.put(`/bills/collections/${colId}`, { status: newStatus });
      const updated = res.data.data;
      setCollections(prev => prev.map(c => c.id === colId ? updated : c));
      setSelectedItem({ ...updated, type: 'collection' });
    } catch (e: any) {
      console.error(e);
      const msg = e.response?.data?.message || e.message;
      if (e.response?.status === 403 && msg.includes('COMPLIANCE_HOLD')) {
        setComplianceHoldMsg(msg);
      } else {
        alert('Failed to update collection status: ' + msg);
      }
    } finally {
      setUpdatingStatus(false);
    }
  };

  const getNextBillStep = (currentStatus: string) => {
    const idx = BILL_WORKFLOW.findIndex(s => s.status === currentStatus);
    if (idx >= 0 && idx < BILL_WORKFLOW.length - 1) return BILL_WORKFLOW[idx + 1];
    return null;
  };

  const getNextColStep = (currentStatus: string) => {
    const idx = COL_WORKFLOW.findIndex(s => s.status === currentStatus);
    if (idx >= 0 && idx < COL_WORKFLOW.length - 1) return COL_WORKFLOW[idx + 1];
    return null;
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateBill = async (e: FormEvent) => {
    e.preventDefault();
    if (!corporateClientId) {
      alert('Your account is not associated with any corporate client company. Please contact your administrator.');
      return;
    }
    try {
      const res = await api.post(`/bills?clientId=${corporateClientId}`, newBill);
      setBills(prev => [res.data.data, ...prev]);
      alert(`Export Bill registered successfully under transaction id ${res.data.data.billNumber}.`);
      setShowCreateBillModal(false);
      resetBillForm();
      fetchData();
    } catch (e) {
      console.error(e);
      alert('Error registering export bill');
    }
  };

  const handleCreateCol = async (e: FormEvent) => {
    e.preventDefault();
    if (!corporateClientId) {
      alert('Your account is not associated with any corporate client company. Please contact your administrator.');
      return;
    }
    try {
      const res = await api.post(`/bills/collections?clientId=${corporateClientId}`, newCol);
      setCollections(prev => [res.data.data, ...prev]);
      alert(`Documentary Collection Instruction ${res.data.data.instructionRef} recorded successfully.`);
      setShowCreateColModal(false);
      resetColForm();
      fetchData();
    } catch (e) {
      console.error(e);
      alert('Error issuing collection instruction');
    }
  };

  const resetBillForm = () => {
    setNewBill((prev: any) => ({
      ...prev,
      billNumber: 'EXP-BILL-' + Math.floor(Math.random() * 9000 + 1000),
      amount: '',
      draweeName: '',
      maturityDate: '',
      collectionBank: ''
    }));
  };

  const resetColForm = () => {
    setNewCol({
      instructionRef: 'COL-INST-' + Math.floor(Math.random() * 900 + 100),
      amount: '',
      currency: 'USD',
      tenureType: 'SIGHT',
      draweeName: '',
      instructionDetails: ''
    });
  };

  const getBillBadge = (status: string) => {
    const badges: Record<string, string> = {
      INITIATED: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
      DOCUMENTS_SENT: 'bg-blue-500/10 text-blue-500 border border-blue-500/20',
      ACCEPTED: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
      PAID: 'bg-teal-500/10 text-teal-500 border border-teal-500/20',
      OVERDUE: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
    };
    return badges[status] || badges.INITIATED;
  };

  const getColBadge = (status: string) => {
    const badges: Record<string, string> = {
      PENDING: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
      PROCESSING: 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
      COLLECTED: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
      RETURNED: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
    };
    return badges[status] || badges.PENDING;
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b dark:border-slate-900 pb-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Export Bills &amp; Collections</h1>
          <p className="text-xs text-slate-400 mt-1">Manage corporate exports tracking, DP/DA collection instructions, remittance mapping</p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchData} className="p-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white hover:bg-slate-100 transition-colors">
            <RefreshCw className="h-4 w-4" />
          </button>
          {isClient && corporateClientId && (
            <>
              <button 
                onClick={() => { resetBillForm(); setShowCreateBillModal(true); }}
                className="px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs transition-all"
              >
                + Register Export Bill
              </button>
              <button 
                onClick={() => { resetColForm(); setShowCreateColModal(true); }}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs transition-all"
              >
                + Issue Documentary Collection
              </button>
            </>
          )}
        </div>
      </div>

      {/* CLIENT ACCOUNT STATUS BANNER */}
      {isClient && !corporateClientId && (
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs">
          <AlertCircle className="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5" />
          <div className="flex-1 space-y-1">
            <p className="font-bold text-amber-500">Account Pending Corporate Client Assignment</p>
            <p className="text-slate-505 dark:text-slate-400">
              Please ask your System Administrator to map your account to a corporate client.
            </p>
          </div>
        </div>
      )}

      {/* SECURE TAB CONTROLS */}
      <div className="flex border-b dark:border-slate-900 border-slate-200 max-w-sm">
        <button
          onClick={() => { setActiveTab('bills'); setSelectedItem(null); }}
          className={`flex-1 py-3 text-xs font-bold transition-all border-b-2 text-center ${activeTab === 'bills' ? 'border-brand-500 text-brand-500 dark:text-white' : 'border-transparent text-slate-405'}`}
        >
          Export Bills Registry
        </button>
        <button
          onClick={() => { setActiveTab('collections'); setSelectedItem(null); }}
          className={`flex-1 py-3 text-xs font-bold transition-all border-b-2 text-center ${activeTab === 'collections' ? 'border-brand-500 text-brand-500 dark:text-white' : 'border-transparent text-slate-405'}`}
        >
          Documentary Collections
        </button>
      </div>

      {/* ACTIVE PORTFOLIO GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Table list */}
        <div className="glass-card rounded-3xl p-6 lg:col-span-2 space-y-4">
          <h3 className="font-bold text-base uppercase tracking-wider text-slate-500">{activeTab === 'bills' ? 'Export Bills' : 'Collection Orders'}</h3>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="text-slate-400 font-bold border-b dark:border-slate-800">
                  <th className="py-3">{activeTab === 'bills' ? 'Bill Number' : 'Instruction Ref'}</th>
                  <th>Drawee partner</th>
                  <th>Amount</th>
                  <th>{activeTab === 'bills' ? 'Maturity' : 'Tenure'}</th>
                  <th>Status</th>
                  <th className="text-right">Inspect</th>
                </tr>
              </thead>
              <tbody>
                {activeTab === 'bills' ? (
                  bills.length === 0 ? (
                    <tr><td colSpan={6} className="py-8 text-center text-slate-400">No export bills logged.</td></tr>
                  ) : (
                    bills.map(item => (
                      <tr key={item.id} className="border-b dark:border-slate-900/60 hover:bg-slate-500/5 transition-colors">
                        <td className="py-3.5 font-bold tracking-tight text-brand-500 dark:text-brand-400">{item.billNumber}</td>
                        <td className="font-semibold">{item.draweeName}</td>
                        <td className="font-bold">USD {item.amount.toLocaleString()}</td>
                        <td>{item.maturityDate}</td>
                        <td>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${getBillBadge(item.status)}`}>{item.status}</span>
                        </td>
                        <td className="text-right">
                          <button onClick={() => { setSelectedItem({ ...item, type: 'bill' }); setComplianceHoldMsg(null); }} className="p-1.5 rounded-lg dark:hover:bg-slate-800 hover:bg-slate-100 text-slate-400 hover:text-slate-700">
                            <Plus className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )
                ) : (
                  collections.length === 0 ? (
                    <tr><td colSpan={6} className="py-8 text-center text-slate-400 font-semibold">No collection instructions logged.</td></tr>
                  ) : (
                    collections.map(item => (
                      <tr key={item.id} className="border-b dark:border-slate-900/60 hover:bg-slate-500/5 transition-colors">
                        <td className="py-3.5 font-bold tracking-tight text-emerald-500 dark:text-emerald-400">{item.instructionRef}</td>
                        <td className="font-semibold">{item.draweeName}</td>
                        <td className="font-bold">USD {item.amount.toLocaleString()}</td>
                        <td>{item.tenureType}</td>
                        <td>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${getColBadge(item.status)}`}>{item.status}</span>
                        </td>
                        <td className="text-right">
                          <button onClick={() => { setSelectedItem({ ...item, type: 'collection' }); setComplianceHoldMsg(null); }} className="p-1.5 rounded-lg dark:hover:bg-slate-800 hover:bg-slate-100 text-slate-400 hover:text-slate-700">
                            <Plus className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Audit pipeline tracking details */}
        <div className="glass-card rounded-3xl p-6 space-y-6">
          <h3 className="font-bold text-base border-b dark:border-slate-800 pb-3">Remittance Tracker Pipeline</h3>

          {selectedItem ? (
            <div className="space-y-6">
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">TRACKING KEY: {selectedItem.id}</span>
                <h4 className="text-xl font-black">{selectedItem.type === 'bill' ? selectedItem.billNumber : selectedItem.instructionRef}</h4>
                <div className="flex gap-2 items-center mt-1">
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${selectedItem.type === 'bill' ? getBillBadge(selectedItem.status) : getColBadge(selectedItem.status)}`}>{selectedItem.status}</span>
                  <span className="text-xs text-slate-400 font-semibold">{selectedItem.type === 'bill' ? 'Export Bill' : 'Collection Order'}</span>
                </div>
              </div>

              {complianceHoldMsg && (
                <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs">
                  <p className="font-bold">Compliance Hold Triggered</p>
                  <p className="text-[10px] leading-relaxed mt-0.5">{complianceHoldMsg}</p>
                </div>
              )}

              {/* Progress Courier Pipeline — Export Bills */}
              {selectedItem.type === 'bill' && (
                <div className="space-y-4 p-4 rounded-2xl dark:bg-slate-950/40 bg-slate-50 border dark:border-slate-900 border-slate-200">
                  <h5 className="font-bold text-xs uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <Truck className="h-4 w-4 text-brand-500" /> Dispatch Milestones
                  </h5>
                  
                  <div className="flex items-center justify-between relative pt-2">
                    <div className="absolute top-4 left-0 right-0 h-0.5 dark:bg-slate-800 bg-slate-200 z-0"></div>
                    {BILL_WORKFLOW.map((s, idx) => {
                      const stages = ['INITIATED', 'DOCUMENTS_SENT', 'ACCEPTED', 'PAID'];
                      const currentIdx = stages.indexOf(selectedItem.status);
                      const isPassed = currentIdx >= idx;
                      const Icon = s.icon;
                      
                      return (
                        <div key={s.status} className="flex flex-col items-center z-10 relative">
                          <div className={`h-8 w-8 rounded-full border-2 flex items-center justify-center ${isPassed ? 'bg-brand-500 border-brand-500 text-white shadow-lg' : 'dark:bg-slate-950 bg-white dark:border-slate-800 border-slate-300 text-slate-400'}`}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <span className="text-[8px] font-bold mt-1 text-slate-400 uppercase tracking-widest">{s.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Metrics */}
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900/30 bg-slate-50/50">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">Remittance Value</span>
                  <div className="font-extrabold text-base mt-1">USD {selectedItem.amount.toLocaleString()}</div>
                </div>
                <div className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900/30 bg-slate-50/50">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">{selectedItem.type === 'bill' ? 'Drawer Client' : 'Tenure Type'}</span>
                  <div className="font-extrabold text-sm mt-1 truncate">{selectedItem.type === 'bill' ? selectedItem.drawerName : selectedItem.tenureType}</div>
                </div>
              </div>

              {/* Workflow Actions */}
              {canUpdateStatus && (
                <div className="border-t dark:border-slate-800 pt-4 space-y-2">
                  {selectedItem.type === 'bill' && getNextBillStep(selectedItem.status) && (
                    <button
                      onClick={() => {
                        const next = getNextBillStep(selectedItem.status);
                        if (next) handleUpdateBillStatus(selectedItem.id, next.status, next.tracking);
                      }}
                      disabled={updatingStatus}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                      Advance Status to {getNextBillStep(selectedItem.status)?.label}
                    </button>
                  )}

                  {selectedItem.type === 'bill' && selectedItem.status !== 'PAID' && selectedItem.status !== 'OVERDUE' && (
                    <button
                      onClick={() => handleMarkBillOverdue(selectedItem.id)}
                      disabled={updatingStatus}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs transition-colors"
                    >
                      Mark as Overdue / Defaulted
                    </button>
                  )}

                  {selectedItem.type === 'collection' && getNextColStep(selectedItem.status) && (
                    <button
                      onClick={() => {
                        const next = getNextColStep(selectedItem.status);
                        if (next) handleUpdateColStatus(selectedItem.id, next.status);
                      }}
                      disabled={updatingStatus}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-emerald-505 hover:bg-emerald-600 text-white font-bold text-xs transition-colors"
                    >
                      Advance Collection to {getNextColStep(selectedItem.status)?.label}
                    </button>
                  )}

                  {selectedItem.type === 'collection' && selectedItem.status !== 'COLLECTED' && selectedItem.status !== 'RETURNED' && (
                    <button
                      onClick={() => handleUpdateColStatus(selectedItem.id, 'RETURNED')}
                      disabled={updatingStatus}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs transition-colors"
                    >
                      Return Documents Uncollected
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="py-20 text-center text-slate-400 text-xs font-semibold">
              Select an Export Bill or Collection instruction to track dispatch status and apply changes.
            </div>
          )}
        </div>
      </div>

      {/* CREATE BILL MODAL */}
      <AnimatePresence>
        {showCreateBillModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCreateBillModal(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            ></motion.div>
            
            <motion.div 
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="w-full max-w-md rounded-3xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white shadow-2xl relative z-10 p-6 space-y-4"
            >
              <div className="flex justify-between items-center border-b dark:border-slate-800 pb-3">
                <h4 className="font-extrabold text-sm flex items-center gap-2">
                  <FileText className="h-4.5 w-4.5 text-brand-500" /> Register Export Bill
                </h4>
                <button onClick={() => setShowCreateBillModal(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              <form onSubmit={handleCreateBill} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Bill Number</label>
                  <input
                    type="text"
                    disabled
                    value={newBill.billNumber}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-slate-50/50 text-xs focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Drawer Name (Exporter)</label>
                  <input
                    type="text"
                    disabled
                    value={newBill.drawerName}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-slate-50/50 text-xs focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Drawee Name (Importer Buyer)</label>
                  <input
                    type="text"
                    placeholder="e.g. Nippon Imports Ltd"
                    value={newBill.draweeName}
                    onChange={(e) => setNewBill((prev: any) => ({ ...prev, draweeName: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Bill Amount (USD)</label>
                    <input
                      type="number"
                      placeholder="Amount"
                      value={newBill.amount}
                      onChange={(e) => setNewBill((prev: any) => ({ ...prev, amount: parseFloat(e.target.value) }))}
                      className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Maturity Expiry Date</label>
                    <input
                      type="date"
                      value={newBill.maturityDate}
                      onChange={(e) => setNewBill((prev: any) => ({ ...prev, maturityDate: e.target.value }))}
                      className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Collection Bank</label>
                  <input
                    type="text"
                    placeholder="e.g. DBS Bank Singapore"
                    value={newBill.collectionBank}
                    onChange={(e) => setNewBill((prev: any) => ({ ...prev, collectionBank: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    required
                  />
                </div>

                <button type="submit" className="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold transition-all">
                  Register Export Bill
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CREATE COLLECTION MODAL */}
      <AnimatePresence>
        {showCreateColModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCreateColModal(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            ></motion.div>
            
            <motion.div 
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="w-full max-w-md rounded-3xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white shadow-2xl relative z-10 p-6 space-y-4"
            >
              <div className="flex justify-between items-center border-b dark:border-slate-800 pb-3">
                <h4 className="font-extrabold text-sm flex items-center gap-2">
                  <FileSpreadsheet className="h-4.5 w-4.5 text-emerald-500" /> Issue Documentary Collection
                </h4>
                <button onClick={() => setShowCreateColModal(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              <form onSubmit={handleCreateCol} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Instruction Reference</label>
                  <input
                    type="text"
                    disabled
                    value={newCol.instructionRef}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-slate-50/50 text-xs focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Drawee (Importer)</label>
                  <input
                    type="text"
                    placeholder="e.g. Dubai Trading LLC"
                    value={newCol.draweeName}
                    onChange={(e) => setNewCol((prev: any) => ({ ...prev, draweeName: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Collection Value (USD)</label>
                    <input
                      type="number"
                      placeholder="Value"
                      value={newCol.amount}
                      onChange={(e) => setNewCol((prev: any) => ({ ...prev, amount: parseFloat(e.target.value) }))}
                      className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Tenure Type</label>
                    <select
                      value={newCol.tenureType}
                      onChange={(e) => setNewCol((prev: any) => ({ ...prev, tenureType: e.target.value }))}
                      className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    >
                      <option value="SIGHT">SIGHT (DP - Documents Against Payment)</option>
                      <option value="USANCE">USANCE (DA - Documents Against Acceptance)</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Special Instructions details</label>
                  <textarea
                    rows={3}
                    placeholder="Provide special dispatch and document handling rules..."
                    value={newCol.instructionDetails}
                    onChange={(e) => setNewCol((prev: any) => ({ ...prev, instructionDetails: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                  ></textarea>
                </div>

                <button type="submit" className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold transition-all">
                  Issue Documentary Instruction
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
