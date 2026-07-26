import React, { useState, useEffect, FormEvent, ChangeEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import { exportBillApi, documentApi } from '../api';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, RefreshCw, X, CheckCircle,
  Truck, AlertCircle, FileText, ShieldCheck,
  Activity, Clock, PackageCheck, Send, Banknote, Wallet,
  Eye, Download, Upload, FileCheck, AlertTriangle, Image as ImageIcon
} from 'lucide-react';
import ComplianceHoldPanel from '../components/ComplianceHoldPanel';
import PdfViewerModal from '../components/PdfViewerModal';
import { ExportBillDocument, DocumentReviewStatus } from '../types';

export default function BillsCollections() {
  const { user } = useAuth();
  const isClient = user?.role === 'CLIENT';
  const isOps    = user?.role === 'OPERATIONS' || user?.role === 'TRADE_OFFICER';
  const isRm     = user?.role === 'RELATIONSHIP_MANAGER';
  const isTreasury = user?.role === 'TREASURY';
  const isAdmin  = user?.role === 'ADMIN';
  const corporateClientId = user?.corporateClient?.id ?? null;

  // Backend guards
  const canUpdateStatus = isOps || isAdmin;
  const canRecordPayment = isOps || isTreasury || isAdmin;
  const canCreate = isClient || isOps || isRm || isAdmin;
  const canReview = isOps || isAdmin || isRm;

  // Data State
  const [bills, setBills] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'bills' | 'collections' | 'documents'>('bills');
  const [selectedItem, setSelectedItem] = useState<any | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [complianceHoldMsg, setComplianceHoldMsg] = useState<string | null>(null);

  // Document Collection State
  const [documents, setDocuments] = useState<ExportBillDocument[]>([]);
  const [allDocuments, setAllDocuments] = useState<ExportBillDocument[]>([]);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [docSearchQuery, setDocSearchQuery] = useState('');
  const [selectedPdfFile, setSelectedPdfFile] = useState<File | null>(null);
  const [documentType, setDocumentType] = useState<string>('Commercial Invoice');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [activeDocForViewer, setActiveDocForViewer] = useState<ExportBillDocument | null>(null);

  // Payments State
  const [payments, setPayments] = useState<any[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [paymentForm, setPaymentForm] = useState<any>({
    paymentAmount: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentReference: ''
  });

  // Modals State
  const [showCreateBillModal, setShowCreateBillModal] = useState(false);
  const [showCreateColModal, setShowCreateColModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);

  // 1. Create Export Bill Form State
  const [newBill, setNewBill] = useState<any>({
    billNumber: '',
    amount: '',
    currency: 'USD',
    drawerName: user?.corporateClient?.companyName || 'Acme Industrial Holdings',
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
    instructionType: 'DP',
    draweeName: '',
    instructionDetails: ''
  });

  // Fetch All Documents across system / corporate client
  const fetchAllDocuments = async () => {
    try {
      setLoadingDocuments(true);
      const res = await documentApi.getAll();
      setAllDocuments(res.data.data || []);
    } catch (e: any) {
      console.error(e);
      setAllDocuments([]);
    } finally {
      setLoadingDocuments(false);
    }
  };

  // Fetch Bills, Collections, and All System Documents
  const fetchData = async () => {
    try {
      setLoading(true);
      const [billsRes, colRes, docsRes] = await Promise.all([
        api.get('/bills'),
        api.get('/bills/collections'),
        documentApi.getAll(),
      ]);
      setBills(billsRes.data.data || []);
      setCollections(colRes.data.data || []);
      setAllDocuments(docsRes.data.data || []);
    } catch (e: any) {
      console.error(e);
      toast.error(e.response?.data?.message || 'Failed to load bills & collections');
    } finally {
      setLoading(false);
    }
  };

  // Fetch documents for a bill
  const fetchDocuments = async (billId: number) => {
    try {
      setLoadingDocuments(true);
      const res = await exportBillApi.getDocuments(billId);
      setDocuments(res.data.data || []);
    } catch (e: any) {
      console.error(e);
      setDocuments([]);
    } finally {
      setLoadingDocuments(false);
    }
  };

  // Fetch payments for a bill
  const fetchPayments = async (billId: number) => {
    try {
      setLoadingPayments(true);
      const res = await api.get(`/bills/${billId}/payments`);
      setPayments(res.data.data || []);
    } catch (e: any) {
      console.error(e);
      setPayments([]);
    } finally {
      setLoadingPayments(false);
    }
  };

  const BILL_WORKFLOW = [
    { status: 'INITIATED', tracking: 'DOCUMENTS_PREPARED', label: 'Initiated', icon: Clock },
    { status: 'LODGED', tracking: 'COLLECTION_ISSUED', label: 'Lodged', icon: FileCheck },
    { status: 'SENT_FOR_COLLECTION', tracking: 'COURIER_DISPATCHED', label: 'Sent to Bank', icon: Send },
    { status: 'ACCEPTED', tracking: 'DRAWEE_ACCEPTED', label: 'Accepted', icon: CheckCircle },
    { status: 'PAID', tracking: 'REMITTANCE_COMPLETE', label: 'Paid', icon: PackageCheck },
  ];

  const COL_WORKFLOW = [
    { status: 'SENT', label: 'Sent to Bank', icon: Send },
    { status: 'ACKNOWLEDGED_BY_BANK', label: 'Bank Ack', icon: ShieldCheck },
    { status: 'SETTLED', label: 'Settled', icon: PackageCheck },
  ];

  const handleUpdateBillStatus = async (billId: number, newStatus: string, trackingStatus: string) => {
    try {
      setUpdatingStatus(true);
      setComplianceHoldMsg(null);
      const res = await api.put(`/bills/${billId}/status`, { status: newStatus, trackingStatus });
      const updated = res.data.data;
      setBills(prev => prev.map(b => b.id === billId ? updated : b));
      if (selectedItem && selectedItem.id === billId) {
        setSelectedItem({ ...updated, type: 'bill' });
      }
      toast.success(`Bill advanced to ${newStatus}`);
    } catch (e: any) {
      console.error(e);
      const msg = e.response?.data?.message || e.message;
      if (msg && msg.includes('COMPLIANCE_HOLD')) {
        setComplianceHoldMsg(msg);
      }
      toast.error('Failed to update bill status: ' + msg);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleIssueCollection = async (billId: number) => {
    try {
      setUpdatingStatus(true);
      const res = await exportBillApi.issueCollection(billId);
      const updated = res.data.data;
      setBills(prev => prev.map(b => b.id === billId ? updated : b));
      setSelectedItem({ ...updated, type: 'bill' });
      toast.success(`Document Collection Issued for ${updated.billNumber}`);
      fetchData();
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to issue collection: ' + (e.response?.data?.message || e.message));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSendToBank = async (billId: number) => {
    try {
      setUpdatingStatus(true);
      const res = await exportBillApi.sendToBank(billId);
      const updated = res.data.data;
      setBills(prev => prev.map(b => b.id === billId ? updated : b));
      setSelectedItem({ ...updated, type: 'bill' });
      toast.success(`Document Collection sent to Bank for ${updated.billNumber}`);
      fetchData();
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to send to bank: ' + (e.response?.data?.message || e.message));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleUpdateColStatus = async (colId: number, newStatus: string) => {
    try {
      setUpdatingStatus(true);
      setComplianceHoldMsg(null);
      const res = await exportBillApi.updateCollectionStatus(colId, { status: newStatus });
      const updated = res.data.data;
      setCollections(prev => prev.map(c => c.id === colId ? updated : c));
      if (selectedItem && selectedItem.id === colId) {
        setSelectedItem({ ...updated, type: 'collection' });
      }
      toast.success(`Collection advanced to ${newStatus}`);
      fetchData();
    } catch (e: any) {
      console.error(e);
      const msg = e.response?.data?.message || e.message;
      if (msg && msg.includes('COMPLIANCE_HOLD')) {
        setComplianceHoldMsg(msg);
      }
      toast.error('Failed to update collection status: ' + msg);
    } finally {
      setUpdatingStatus(false);
    }
  };

  // File Selection & Support for PDFs, Images, and Documents
  const handlePdfFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const lowerName = file.name.toLowerCase();
      const allowedExts = ['.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.doc', '.docx', '.txt'];
      const isAllowed = allowedExts.some(ext => lowerName.endsWith(ext)) || file.type.startsWith('image/') || file.type === 'application/pdf';
      
      if (!isAllowed) {
        toast.error('Unsupported file format! Please upload PDF, Image, or Word documents.');
        setSelectedPdfFile(null);
        e.target.value = '';
        return;
      }
      setSelectedPdfFile(file);
    }
  };

  // Document Upload Submission
  const handleUploadDocumentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedItem || selectedItem.type !== 'bill') {
      toast.error('Select an Export Bill first to upload documents');
      return;
    }
    if (!selectedPdfFile) {
      toast.error('Please select a document or image file to upload');
      return;
    }

    try {
      setUploadingDoc(true);
      const formData = new FormData();
      formData.append('file', selectedPdfFile);
      formData.append('documentType', documentType);

      await exportBillApi.uploadDocument(selectedItem.id, formData);
      toast.success(`Document '${selectedPdfFile.name}' uploaded successfully!`);
      setSelectedPdfFile(null);
      setShowUploadModal(false);
      fetchDocuments(selectedItem.id);
    } catch (e: any) {
      console.error(e);
      toast.error('Upload failed: ' + (e.response?.data?.message || e.message));
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedItem || selectedItem.type !== 'bill') return;
    const amt = parseFloat(paymentForm.paymentAmount);
    if (!amt || amt <= 0) {
      toast.error('Enter a valid payment amount');
      return;
    }
    try {
      setRecordingPayment(true);
      const res = await api.post(`/bills/${selectedItem.id}/payments`, {
        paymentAmount: String(paymentForm.paymentAmount),
        paymentDate: paymentForm.paymentDate,
        paymentReference: paymentForm.paymentReference || ''
      });
      const payment = res.data.data;
      const updatedBill = payment?.exportBill;
      if (updatedBill) {
        setBills(prev => prev.map(b => b.id === updatedBill.id ? updatedBill : b));
        setSelectedItem({ ...updatedBill, type: 'bill' });
      }
      toast.success(`Payment recorded (${payment?.settlementType || 'PARTIAL'})`);
      setShowPaymentModal(false);
      setPaymentForm({ paymentAmount: '', paymentDate: new Date().toISOString().slice(0, 10), paymentReference: '' });
      fetchPayments(selectedItem.id);
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to record payment: ' + (e.response?.data?.message || e.message));
    } finally {
      setRecordingPayment(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (selectedItem && selectedItem.type === 'bill') {
      fetchPayments(selectedItem.id);
      fetchDocuments(selectedItem.id);
    } else {
      setPayments([]);
      setDocuments([]);
    }
  }, [selectedItem?.id, selectedItem?.type]);

  const handleCreateBill = async (e: FormEvent) => {
    e.preventDefault();
    if (!corporateClientId && isClient) {
      toast.error('Your account is not associated with any corporate client company. Please contact your administrator.');
      return;
    }
    try {
      const clientIdToUse = corporateClientId || 1;
      const res = await api.post(`/bills?clientId=${clientIdToUse}`, newBill);
      const created = res.data.data;
      setBills(prev => [created, ...prev]);

      // Upload initial attached PDF if selected
      if (selectedPdfFile) {
        const formData = new FormData();
        formData.append('file', selectedPdfFile);
        formData.append('documentType', documentType);
        await exportBillApi.uploadDocument(created.id, formData);
        toast.success(`PDF document uploaded and linked to ${created.billNumber}`);
      }

      toast.success(`Export Bill ${created.billNumber} registered successfully.`);
      setShowCreateBillModal(false);
      resetBillForm();
    } catch (e: any) {
      console.error(e);
      toast.error('Error registering export bill: ' + (e.response?.data?.message || e.message));
    }
  };

  const handleCreateCol = async (e: FormEvent) => {
    e.preventDefault();
    const clientIdToUse = corporateClientId || 1;
    try {
      const res = await api.post(`/bills/collections?clientId=${clientIdToUse}`, newCol);
      const created = res.data.data;
      setCollections(prev => [created, ...prev]);
      toast.success(`Documentary Collection Instruction ${created.instructionRef} recorded successfully.`);
      setShowCreateColModal(false);
      resetColForm();
    } catch (e: any) {
      console.error(e);
      toast.error('Error issuing collection instruction: ' + (e.response?.data?.message || e.message));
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
    setSelectedPdfFile(null);
  };

  const resetColForm = () => {
    setNewCol({
      instructionRef: 'COL-INST-' + Math.floor(Math.random() * 900 + 100),
      amount: '',
      currency: 'USD',
      tenureType: 'SIGHT',
      instructionType: 'DP',
      draweeName: '',
      instructionDetails: ''
    });
  };

  const getBillBadge = (status: string) => {
    const badges: Record<string, string> = {
      INITIATED: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
      LODGED: 'bg-indigo-500/10 text-indigo-500 border border-indigo-500/20',
      Lodged: 'bg-indigo-500/10 text-indigo-500 border border-indigo-500/20',
      DOCUMENTS_SENT: 'bg-blue-500/10 text-blue-500 border border-blue-500/20',
      SENT_FOR_COLLECTION: 'bg-blue-500/10 text-blue-500 border border-blue-500/20',
      SentForCollection: 'bg-blue-500/10 text-blue-500 border border-blue-500/20',
      ACCEPTED: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
      Accepted: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
      PARTIALLY_PAID: 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
      PAID: 'bg-teal-500/10 text-teal-500 border border-teal-500/20',
      Paid: 'bg-teal-500/10 text-teal-500 border border-teal-500/20',
      OVERDUE: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
      DISHONOURED: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
      Dishonoured: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
      RETURNED: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
      Returned: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
    };
    return badges[status] || badges.INITIATED;
  };

  const getColBadge = (status: string) => {
    const badges: Record<string, string> = {
      PENDING: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
      PROCESSING: 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
      SENT: 'bg-blue-500/10 text-blue-500 border border-blue-500/20',
      Sent: 'bg-blue-500/10 text-blue-500 border border-blue-500/20',
      ACKNOWLEDGED_BY_BANK: 'bg-violet-500/10 text-violet-500 border border-violet-500/20',
      AcknowledgedByBank: 'bg-violet-500/10 text-violet-500 border border-violet-500/20',
      COLLECTED: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
      SETTLED: 'bg-teal-500/10 text-teal-500 border border-teal-500/20',
      Settled: 'bg-teal-500/10 text-teal-500 border border-teal-500/20',
      DISPUTED: 'bg-orange-500/10 text-orange-500 border border-orange-500/20',
      Disputed: 'bg-orange-500/10 text-orange-500 border border-orange-500/20',
      RETURNED: 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
    };
    return badges[status] || badges.PENDING;
  };

  const getReviewBadge = (status: string) => {
    switch (status) {
      case 'REVIEWED':
        return 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20';
      case 'UNDER_REVIEW':
        return 'bg-amber-500/10 text-amber-500 border border-amber-500/20';
      case 'CLARIFICATION_REQUIRED':
        return 'bg-rose-500/10 text-rose-500 border border-rose-500/20';
      default:
        return 'bg-slate-500/10 text-slate-500 border border-slate-500/20';
    }
  };

  const selBillAmount = selectedItem?.type === 'bill' ? Number(selectedItem.amount) || 0 : 0;
  const selBillPaid = selectedItem?.type === 'bill' ? Number(selectedItem.paidAmount) || 0 : 0;
  const selBillOutstanding = Math.max(selBillAmount - selBillPaid, 0);
  const selBillPaidPct = selBillAmount > 0 ? Math.min((selBillPaid / selBillAmount) * 100, 100) : 0;

  return (
    <div className="space-y-6">
      {/* Embedded PDF Viewer Modal */}
      <AnimatePresence>
        {activeDocForViewer && (
          <PdfViewerModal
            document={activeDocForViewer}
            exportBill={selectedItem && selectedItem.type === 'bill' ? selectedItem : null}
            userRole={user?.role}
            onClose={() => setActiveDocForViewer(null)}
            onUpdate={() => {
              fetchData();
              if (selectedItem?.id) fetchDocuments(selectedItem.id);
            }}
          />
        )}
      </AnimatePresence>

      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b dark:border-slate-900 pb-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Export Bills &amp; Document Collections</h1>
          <p className="text-xs text-slate-400 mt-1">Manage export bill submissions, PDF document verification, trade officer reviews, and bank collection processing</p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchData} className="p-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white hover:bg-slate-100 transition-colors">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {canCreate && (
            <>
              <button
                onClick={() => { resetBillForm(); setShowCreateBillModal(true); }}
                className="px-4 py-2.5 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-300 border border-brand-500/25 font-extrabold text-xs transition-all shadow-xs flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" /> Register Export Bill
              </button>
              <button
                onClick={() => { resetColForm(); setShowCreateColModal(true); }}
                className="px-4 py-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 font-extrabold text-xs transition-all shadow-xs flex items-center gap-1.5"
              >
                <FileCheck className="h-4 w-4" /> Issue Collection Order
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
            <p className="text-slate-405 dark:text-slate-400">
              Please ask your System Administrator to map your account to a corporate client.
            </p>
          </div>
        </div>
      )}

      {/* SECURE TAB CONTROLS */}
      <div className="flex border-b dark:border-slate-900 border-slate-200 max-w-lg">
        <button
          onClick={() => { setActiveTab('bills'); setSelectedItem(null); }}
          className={`flex-1 py-3 text-xs font-bold transition-all border-b-2 text-center ${activeTab === 'bills' ? 'border-brand-500 text-brand-500 dark:text-white' : 'border-transparent text-slate-400'}`}
        >
          Export Bills Registry
        </button>
        <button
          onClick={() => { setActiveTab('collections'); setSelectedItem(null); }}
          className={`flex-1 py-3 text-xs font-bold transition-all border-b-2 text-center ${activeTab === 'collections' ? 'border-brand-500 text-brand-500 dark:text-white' : 'border-transparent text-slate-400'}`}
        >
          Collection Orders
        </button>
        <button
          onClick={() => { setActiveTab('documents'); fetchAllDocuments(); }}
          className={`flex-1 py-3 text-xs font-bold transition-all border-b-2 text-center ${activeTab === 'documents' ? 'border-brand-500 text-brand-500 dark:text-white' : 'border-transparent text-slate-400'}`}
        >
          Document Collection Module
        </button>
      </div>

      {/* ACTIVE PORTFOLIO GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Table list */}
        <div className={`glass-card rounded-3xl p-6 space-y-4 transition-all duration-300 ${selectedItem ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b dark:border-slate-800 pb-3">
            <h3 className="font-bold text-base uppercase tracking-wider text-slate-500">
              {activeTab === 'bills' ? 'Export Bills' : activeTab === 'collections' ? 'Collection Orders' : 'Document Collection Module'}
            </h3>

            {activeTab === 'documents' && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Filter by document name or type..."
                  value={docSearchQuery}
                  onChange={(e) => setDocSearchQuery(e.target.value)}
                  className="px-3 py-1.5 rounded-xl text-xs border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white font-semibold focus:outline-none w-64"
                />
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            {activeTab === 'documents' ? (
              /* DOCUMENT COLLECTION MODULE VIEW */
              <div className="space-y-4">
                <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-950/40 p-3.5 rounded-2xl border dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
                    <ShieldCheck className="h-4 w-4 text-brand-500" />
                    <span>
                      {selectedItem && selectedItem.type === 'bill'
                        ? `Filtered Documents for Export Bill: ${selectedItem.billNumber}`
                        : isClient
                        ? 'All Corporate Client Supporting Documents (PDFs & Images)'
                        : 'System-wide Trade Document Vault (All Corporate Client Files)'}
                    </span>
                  </div>
                  {selectedItem && selectedItem.type === 'bill' && !isClient && (
                    <button
                      onClick={() => setShowUploadModal(true)}
                      className="px-3 py-1.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs transition-colors flex items-center gap-1"
                    >
                      <Upload className="h-3.5 w-3.5" /> Upload Document
                    </button>
                  )}
                </div>

                {(() => {
                  const sourceList = (selectedItem && selectedItem.type === 'bill' && documents.length > 0) ? documents : allDocuments;
                  const filtered = sourceList.filter(d => {
                    if (!docSearchQuery) return true;
                    const q = docSearchQuery.toLowerCase();
                    return (d.fileName || '').toLowerCase().includes(q) ||
                           (d.documentType || '').toLowerCase().includes(q) ||
                           (d.uploadedBy || '').toLowerCase().includes(q);
                  });

                  if (filtered.length === 0) {
                    return (
                      <div className="py-12 text-center text-slate-400 text-xs font-semibold space-y-1">
                        <FileText className="h-8 w-8 text-slate-500 mx-auto opacity-40 mb-2" />
                        <p>No documents found in the database.</p>
                        <p className="text-[10px] text-slate-500">Upload a document under an Export Bill to populate the vault.</p>
                      </div>
                    );
                  }

                  return (
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="text-slate-600 dark:text-slate-400 font-extrabold uppercase text-[10px] tracking-wider border-b dark:border-slate-800 border-slate-200">
                          <th className="py-3 px-4">Document Type</th>
                          <th className="py-3 px-4">File Name</th>
                          <th className="py-3 px-4">Uploaded By</th>
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Review Status</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y dark:divide-slate-800/60 divide-slate-100">
                        {filtered.map((doc) => (
                          <tr key={doc.id} className="hover:bg-slate-500/5 transition-colors">
                            <td className="py-3.5 px-4 font-bold text-slate-800 dark:text-slate-100">{doc.documentType}</td>
                            <td className="py-3.5 px-4 font-bold text-brand-600 dark:text-brand-400">
                              <div className="flex items-center gap-2 max-w-[240px] min-w-0">
                                {/\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(doc.fileName || '') ? (
                                  <ImageIcon className="h-4 w-4 text-emerald-500 flex-shrink-0" />
                                ) : (
                                  <FileText className="h-4 w-4 text-brand-500 flex-shrink-0" />
                                )}
                                <span className="truncate min-w-0" title={doc.fileName}>{doc.fileName}</span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-medium text-slate-700 dark:text-slate-300">{doc.uploadedBy}</td>
                            <td className="py-3.5 px-4 font-medium text-slate-700 dark:text-slate-300">{new Date(doc.uploadedDate).toLocaleDateString()}</td>
                            <td className="py-3.5 px-4">
                              <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold border ${getReviewBadge(doc.reviewStatus)}`}>
                                {doc.reviewStatus}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => setActiveDocForViewer(doc)}
                                  className="px-3 py-1 rounded-lg bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-400 font-extrabold text-[11px] transition-colors inline-flex items-center gap-1"
                                  title="View & review document"
                                >
                                  <Eye className="h-3.5 w-3.5" /> View
                                </button>
                                <button
                                  onClick={() => documentApi.downloadBlob(doc.id, doc.fileName)}
                                  className="p-1.5 rounded-lg dark:hover:bg-slate-800 hover:bg-slate-100 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors inline-block"
                                  title="Download document"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            ) : (

              /* REGULAR BILLS OR COLLECTIONS TABLE */
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="text-slate-600 dark:text-slate-400 font-extrabold uppercase text-[10px] tracking-wider border-b dark:border-slate-800 border-slate-200">
                    <th className="py-3 px-4">{activeTab === 'bills' ? 'Bill Number' : 'Instruction Ref'}</th>
                    <th className="py-3 px-4">Drawee partner</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">{activeTab === 'bills' ? 'Maturity' : 'Tenure'}</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y dark:divide-slate-800/60 divide-slate-100">
                  {activeTab === 'bills' ? (
                    bills.length === 0 ? (
                      <tr><td colSpan={6} className="py-8 px-4 text-center text-slate-400 font-semibold">No export bills logged.</td></tr>
                    ) : (
                      bills.map(item => (
                        <tr key={item.id} className="hover:bg-slate-500/5 transition-colors">
                          <td className="py-3.5 px-4 font-bold tracking-tight text-brand-600 dark:text-brand-400">{item.billNumber}</td>
                          <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-200">{item.draweeName}</td>
                          <td className="py-3.5 px-4 font-mono font-bold text-slate-900 dark:text-slate-100">{item.currency || 'USD'} {Number(item.amount).toLocaleString()}</td>
                          <td className="py-3.5 px-4 font-medium text-slate-700 dark:text-slate-300">{item.maturityDate}</td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${getBillBadge(item.status)}`}>{item.status}</span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button onClick={() => { setSelectedItem({ ...item, type: 'bill' }); setComplianceHoldMsg(null); }} className="p-1.5 rounded-lg dark:hover:bg-slate-800 hover:bg-slate-100 text-slate-400 hover:text-slate-700">
                              <Plus className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )
                  ) : (
                    collections.length === 0 ? (
                      <tr><td colSpan={6} className="py-8 px-4 text-center text-slate-400 font-semibold">No collection instructions logged.</td></tr>
                    ) : (
                      collections.map(item => (
                        <tr key={item.id} className="hover:bg-slate-500/5 transition-colors">
                          <td className="py-3.5 px-4 font-bold tracking-tight text-emerald-600 dark:text-emerald-400">{item.instructionRef}</td>
                          <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-200">{item.draweeName}</td>
                          <td className="py-3.5 px-4 font-mono font-bold text-slate-900 dark:text-slate-100">{item.currency || 'USD'} {Number(item.amount).toLocaleString()}</td>
                          <td className="py-3.5 px-4 font-medium text-slate-700 dark:text-slate-300">{item.tenureType}{item.instructionType ? ` / ${item.instructionType}` : ''}</td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${getColBadge(item.status)}`}>{item.status}</span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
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
            )}
          </div>
        </div>

        {/* Audit pipeline tracking details (Only rendered when an item is selected) */}
        {selectedItem && (
          <div className="glass-card rounded-3xl p-6 space-y-6 h-fit self-start">
            <div className="flex items-center justify-between border-b dark:border-slate-800 pb-3">
              <h3 className="font-bold text-base">Remittance Tracker Pipeline</h3>
              <button 
                onClick={() => setSelectedItem(null)} 
                className="p-1.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:hover:bg-slate-900 hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                title="Close Inspector"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-6">
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">TRACKING KEY: {selectedItem.id}</span>
                <h4 className="text-xl font-black">{selectedItem.type === 'bill' ? selectedItem.billNumber : selectedItem.instructionRef}</h4>
                <div className="flex gap-2 items-center mt-1">
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${selectedItem.type === 'bill' ? getBillBadge(selectedItem.status) : getColBadge(selectedItem.status)}`}>{selectedItem.status}</span>
                  <span className="text-xs text-slate-400 font-semibold">{selectedItem.type === 'bill' ? 'Export Bill' : 'Collection Order'}</span>
                </div>
              </div>

              <ComplianceHoldPanel message={complianceHoldMsg} onDismiss={() => setComplianceHoldMsg(null)} />

              {/* Progress Courier Pipeline — Export Bills */}
              {selectedItem.type === 'bill' && (
                <div className="space-y-4 p-4 rounded-2xl dark:bg-slate-950/40 bg-slate-50 border dark:border-slate-900 border-slate-200">
                  <h5 className="font-bold text-xs uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <Truck className="h-4 w-4 text-brand-500" /> Lifecycle Milestones
                  </h5>

                  <div className="flex items-center justify-between relative pt-2">
                    <div className="absolute top-4 left-0 right-0 h-0.5 dark:bg-slate-800 bg-slate-200 z-0"></div>
                    {BILL_WORKFLOW.map((s, idx) => {
                      const stages = ['INITIATED', 'LODGED', 'SENT_FOR_COLLECTION', 'ACCEPTED', 'PAID'];
                      const currentIdx = stages.indexOf(selectedItem.status);
                      const isPassed = currentIdx >= idx;
                      const Icon = s.icon;

                      return (
                        <div key={s.status} className="flex flex-col items-center z-10 relative">
                          <div className={`h-7 w-7 rounded-full border-2 flex items-center justify-center ${isPassed ? 'bg-brand-500 border-brand-500 text-white shadow-lg' : 'dark:bg-slate-950 bg-white dark:border-slate-800 border-slate-300 text-slate-400'}`}>
                            <Icon className="h-3.5 w-3.5" />
                          </div>
                          <span className="text-[7.5px] font-bold mt-1 text-slate-400 uppercase tracking-tight">{s.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Supporting Documents Drawer */}
              {selectedItem.type === 'bill' && (
                <div className="space-y-3 p-4 rounded-2xl dark:bg-slate-950/40 bg-slate-50 border dark:border-slate-900 border-slate-200">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <h5 className="font-bold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5 min-w-0 truncate">
                      <FileText className="h-4 w-4 text-indigo-500 flex-shrink-0" />
                      <span className="truncate">Supporting Documents ({documents.length})</span>
                    </h5>
                    <button
                      onClick={() => setShowUploadModal(true)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-xs font-extrabold transition-colors flex items-center gap-1 flex-shrink-0 whitespace-nowrap"
                    >
                      <Upload className="h-3.5 w-3.5" /> Add File
                    </button>
                  </div>

                  {documents.length === 0 ? (
                    <p className="text-[10px] text-slate-400 font-semibold">No supporting documents uploaded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {documents.map((d) => (
                        <div key={d.id} className="flex items-center justify-between text-xs py-2 px-3 rounded-xl dark:bg-slate-900 bg-white border dark:border-slate-800 border-slate-200 shadow-sm gap-2 min-w-0">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            {/\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(d.fileName || '') ? (
                              <ImageIcon className="h-4 w-4 text-emerald-500 flex-shrink-0" />
                            ) : (
                              <FileText className="h-4 w-4 text-indigo-500 flex-shrink-0" />
                            )}
                            <span className="font-bold text-slate-800 dark:text-slate-200 text-xs truncate min-w-0 flex-1" title={d.fileName}>{d.fileName}</span>
                          </div>
                          <button
                            onClick={() => setActiveDocForViewer(d)}
                            className="px-2.5 py-1 rounded-lg bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-400 text-xs font-extrabold transition-colors flex-shrink-0 whitespace-nowrap"
                          >
                            View
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Metrics */}
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900/30 bg-slate-50/50">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">Remittance Value</span>
                  <div className="font-extrabold text-base mt-1">{selectedItem.currency || 'USD'} {Number(selectedItem.amount).toLocaleString()}</div>
                </div>
                <div className="p-3.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900/30 bg-slate-50/50">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">{selectedItem.type === 'bill' ? 'Drawer Client' : 'Tenure / Type'}</span>
                  <div className="font-extrabold text-sm mt-1 truncate">{selectedItem.type === 'bill' ? selectedItem.drawerName : `${selectedItem.tenureType}${selectedItem.instructionType ? ' / ' + selectedItem.instructionType : ''}`}</div>
                </div>
              </div>

              {/* PAYMENTS & SETTLEMENT */}
              {selectedItem.type === 'bill' && (
                <div className="space-y-3 p-4 rounded-2xl dark:bg-slate-950/40 bg-slate-50 border dark:border-slate-900 border-slate-200">
                  <div className="flex items-center justify-between">
                    <h5 className="font-bold text-xs uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Wallet className="h-4 w-4 text-teal-500" /> Settlement
                    </h5>
                    {canRecordPayment && selBillOutstanding > 0 && (
                      <button
                        onClick={() => {
                          setPaymentForm({
                            paymentAmount: String(selBillOutstanding),
                            paymentDate: new Date().toISOString().slice(0, 10),
                            paymentReference: ''
                          });
                          setShowPaymentModal(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-600 text-white font-bold text-[10px] transition-colors flex items-center gap-1"
                      >
                        <Banknote className="h-3.5 w-3.5" /> Record Payment
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Paid</span>
                      <div className="font-extrabold text-sm text-teal-500 mt-0.5">{selectedItem.currency || 'USD'} {selBillPaid.toLocaleString()}</div>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Outstanding</span>
                      <div className="font-extrabold text-sm text-amber-500 mt-0.5">{selectedItem.currency || 'USD'} {selBillOutstanding.toLocaleString()}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Workflow Actions for Trade Officer / Admin */}
              {canUpdateStatus && (
                <div className="border-t dark:border-slate-800 pt-4 space-y-2">
                  <h5 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Trade Officer Workflow Actions</h5>

                  {selectedItem.type === 'bill' && (selectedItem.status === 'INITIATED' || selectedItem.status === 'DOCUMENTS_PREPARED') && (
                    <button
                      onClick={() => handleIssueCollection(selectedItem.id)}
                      disabled={updatingStatus}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 border border-indigo-500/25 font-extrabold text-xs transition-all shadow-xs flex items-center justify-center gap-1.5"
                    >
                      <FileCheck className="h-4 w-4" /> Issue Document Collection (LODGED)
                    </button>
                  )}

                  {selectedItem.type === 'bill' && (selectedItem.status === 'LODGED' || selectedItem.status === 'Lodged' || selectedItem.status === 'DOCUMENTS_SENT') && (
                    <button
                      onClick={() => handleSendToBank(selectedItem.id)}
                      disabled={updatingStatus}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-teal-500/10 hover:bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/25 font-extrabold text-xs transition-all shadow-xs flex items-center justify-center gap-1.5"
                    >
                      <Send className="h-4 w-4" /> Send Document Collection to Bank
                    </button>
                  )}

                  {selectedItem.type === 'collection' && selectedItem.status === 'SENT' && (
                    <button
                      onClick={() => handleUpdateColStatus(selectedItem.id, 'ACKNOWLEDGED_BY_BANK')}
                      disabled={updatingStatus}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-violet-500/10 hover:bg-violet-500/20 text-violet-600 dark:text-violet-300 border border-violet-500/25 font-extrabold text-xs transition-all shadow-xs flex items-center justify-center gap-1.5"
                    >
                      <ShieldCheck className="h-4 w-4" /> Bank Acknowledged Collection
                    </button>
                  )}

                  {selectedItem.type === 'collection' && (selectedItem.status === 'ACKNOWLEDGED_BY_BANK' || selectedItem.status === 'SENT') && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => handleUpdateColStatus(selectedItem.id, 'SETTLED')}
                        disabled={updatingStatus}
                        className="py-2.5 rounded-xl bg-teal-500/10 hover:bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/25 font-extrabold text-xs transition-all shadow-xs flex items-center justify-center gap-1"
                      >
                        <CheckCircle className="h-4 w-4" /> Mark Settled
                      </button>
                      <button
                        onClick={() => handleUpdateColStatus(selectedItem.id, 'DISPUTED')}
                        disabled={updatingStatus}
                        className="py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/25 font-extrabold text-xs transition-all shadow-xs flex items-center justify-center gap-1"
                      >
                        <AlertTriangle className="h-4 w-4" /> Mark Disputed
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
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
                  <FileText className="h-4.5 w-4.5 text-brand-500" /> Register Export Bill & Attach PDF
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
                    placeholder="e.g. EuroDistribution SA"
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
                    <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Maturity Date</label>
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
                    placeholder="e.g. Deutsche Bank Frankfurt"
                    value={newBill.collectionBank}
                    onChange={(e) => setNewBill((prev: any) => ({ ...prev, collectionBank: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    required
                  />
                </div>

                {/* File Upload Field */}
                <div className="space-y-1.5 p-3.5 rounded-2xl dark:bg-slate-950/60 bg-slate-50 border dark:border-slate-800 border-slate-200">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400 flex items-center justify-between">
                    <span>Upload Supporting Document</span>
                    <span className="text-brand-500">PDF / Image / Doc</span>
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.svg,.doc,.docx,.txt,image/*,application/pdf"
                    onChange={handlePdfFileSelect}
                    className="w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-brand-500 file:text-white hover:file:bg-brand-600"
                  />
                  {selectedPdfFile && (
                    <p className="text-[10px] text-emerald-500 font-bold">Selected: {selectedPdfFile.name} ({(selectedPdfFile.size / 1024).toFixed(1)} KB)</p>
                  )}
                </div>

                <button type="submit" className="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold transition-all">
                  Register Export Bill
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* UPLOAD DOCUMENT SEPARATE MODAL */}
      <AnimatePresence>
        {showUploadModal && selectedItem?.type === 'bill' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowUploadModal(false)}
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
                  <Upload className="h-4.5 w-4.5 text-brand-500" /> Upload Document for {selectedItem.billNumber}
                </h4>
                <button onClick={() => setShowUploadModal(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              <form onSubmit={handleUploadDocumentSubmit} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Document Type</label>
                  <select
                    value={documentType}
                    onChange={(e) => setDocumentType(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                  >
                    <option value="Commercial Invoice">Commercial Invoice</option>
                    <option value="Packing List">Packing List</option>
                    <option value="Bill of Lading">Bill of Lading</option>
                    <option value="Certificate of Origin">Certificate of Origin</option>
                    <option value="Draft / Bill of Exchange">Draft / Bill of Exchange</option>
                    <option value="Insurance Policy">Insurance Policy</option>
                  </select>
                </div>

                <div className="space-y-1.5 p-3.5 rounded-2xl dark:bg-slate-950/60 bg-slate-50 border dark:border-slate-800 border-slate-200">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400 flex items-center justify-between">
                    <span>Select Document or Image File</span>
                    <span className="text-brand-500">PDF / Image / Doc</span>
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.svg,.doc,.docx,.txt,image/*,application/pdf"
                    onChange={handlePdfFileSelect}
                    className="w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-brand-500 file:text-white hover:file:bg-brand-600"
                    required
                  />
                  {selectedPdfFile && (
                    <p className="text-[10px] text-emerald-500 font-bold">Selected: {selectedPdfFile.name}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={uploadingDoc || !selectedPdfFile}
                  className="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold transition-all"
                >
                  {uploadingDoc ? 'Uploading Document...' : 'Upload Document'}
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
                  <FileCheck className="h-4.5 w-4.5 text-emerald-500" /> Issue Documentary Collection Order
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
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Drawee Name (Buyer)</label>
                  <input
                    type="text"
                    placeholder="e.g. Ontario Heavy Metals Corp"
                    value={newCol.draweeName}
                    onChange={(e) => setNewCol((prev: any) => ({ ...prev, draweeName: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Amount (USD)</label>
                    <input
                      type="number"
                      placeholder="Amount"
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
                      <option value="SIGHT">SIGHT (at sight)</option>
                      <option value="USANCE">USANCE (deferred)</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Instruction Type</label>
                  <select
                    value={newCol.instructionType}
                    onChange={(e) => setNewCol((prev: any) => ({ ...prev, instructionType: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                  >
                    <option value="DP">DP — Documents Against Payment</option>
                    <option value="DAP">DAP — Documents Against Payment (Acceptance)</option>
                    <option value="DAT">DAT — Documents Against Acceptance</option>
                  </select>
                </div>

                <button type="submit" className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold transition-all">
                  Issue Documentary Instruction
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* RECORD PAYMENT MODAL */}
      <AnimatePresence>
        {showPaymentModal && selectedItem?.type === 'bill' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowPaymentModal(false)}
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
                  <Banknote className="h-4.5 w-4.5 text-teal-500" /> Record Payment — {selectedItem.billNumber}
                </h4>
                <button onClick={() => setShowPaymentModal(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              <form onSubmit={handleRecordPayment} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Payment Amount</label>
                  <input
                    type="number"
                    step="0.01"
                    max={selBillOutstanding}
                    placeholder="Amount"
                    value={paymentForm.paymentAmount}
                    onChange={(e) => setPaymentForm((prev: any) => ({ ...prev, paymentAmount: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Payment Reference</label>
                  <input
                    type="text"
                    placeholder="e.g. MT103 / SWIFT ref"
                    value={paymentForm.paymentReference}
                    onChange={(e) => setPaymentForm((prev: any) => ({ ...prev, paymentReference: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                  />
                </div>

                <button type="submit" disabled={recordingPayment} className="w-full py-3 rounded-xl bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white font-bold transition-all">
                  {recordingPayment ? 'Recording…' : 'Record Payment'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
