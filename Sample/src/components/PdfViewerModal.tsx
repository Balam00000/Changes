import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  X, ZoomIn, ZoomOut, RotateCcw, Download, CheckCircle2,
  AlertTriangle, FileText, Send, ShieldCheck, HelpCircle, Save, Image as ImageIcon
} from 'lucide-react';
import toast from 'react-hot-toast';
import * as pdfjsLib from 'pdfjs-dist';
import PdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import api from '../api/axios';
import { exportBillApi, documentApi } from '../api';
import { ExportBillDocument, DocumentReviewStatus, ExportBill } from '../types';

// Use Vite ?url import to correctly resolve the worker from node_modules
pdfjsLib.GlobalWorkerOptions.workerSrc = PdfjsWorkerUrl;


interface PdfViewerModalProps {
  document: ExportBillDocument | null;
  exportBill: ExportBill | null;
  userRole?: string;
  onClose: () => void;
  onUpdate: () => void;
}

export default function PdfViewerModal({
  document,
  exportBill,
  userRole,
  onClose,
  onUpdate,
}: PdfViewerModalProps) {
  if (!document) return null;

  const isClient = userRole === 'CLIENT';
  const canReview = userRole === 'OPERATIONS' || userRole === 'TRADE_OFFICER' || userRole === 'ADMIN' || userRole === 'RELATIONSHIP_MANAGER';
  const canIssueOrSend = userRole === 'OPERATIONS' || userRole === 'TRADE_OFFICER' || userRole === 'ADMIN';

  const fileNameLower = (document.fileName || '').toLowerCase();
  const isImage = /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(fileNameLower);

  // Blob loader state
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [loadingBlob, setLoadingBlob] = useState<boolean>(true);
  const [blobError, setBlobError] = useState<string | null>(null);

  // PDF.js canvas renderer state
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [renderingPage, setRenderingPage] = useState(false);
  const renderTaskRef = useRef<any>(null);

  // Viewer Controls
  const [zoom, setZoom] = useState<number>(100);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);

  // Review Form State
  const [reviewStatus, setReviewStatus] = useState<DocumentReviewStatus>(document.reviewStatus || 'PENDING');
  const [invoiceVerified, setInvoiceVerified] = useState<boolean>(document.invoiceVerified || false);
  const [packingListVerified, setPackingListVerified] = useState<boolean>(document.packingListVerified || false);
  const [billOfLadingVerified, setBillOfLadingVerified] = useState<boolean>(document.billOfLadingVerified || false);
  const [amountVerified, setAmountVerified] = useState<boolean>(document.amountVerified || false);
  const [beneficiaryVerified, setBeneficiaryVerified] = useState<boolean>(document.beneficiaryVerified || false);
  const [signatureVerified, setSignatureVerified] = useState<boolean>(document.signatureVerified || false);
  const [remarks, setRemarks] = useState<string>(document.remarks || '');

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (document) {
      setReviewStatus(document.reviewStatus || 'PENDING');
      setInvoiceVerified(document.invoiceVerified || false);
      setPackingListVerified(document.packingListVerified || false);
      setBillOfLadingVerified(document.billOfLadingVerified || false);
      setAmountVerified(document.amountVerified || false);
      setBeneficiaryVerified(document.beneficiaryVerified || false);
      setSignatureVerified(document.signatureVerified || false);
      setRemarks(document.remarks || '');
    }
  }, [document]);

  useEffect(() => {
    let isMounted = true;

    async function fetchDocumentBytes() {
      if (!document) return;
      try {
        setLoadingBlob(true);
        setBlobError(null);
        const res = await api.get(`/documents/${document.id}/view`, { responseType: 'arraybuffer' });

        const ct = (res.headers['content-type'] as string) || '';

        // If the server returned JSON (error payload), parse it
        if (ct.includes('application/json')) {
          const text = new TextDecoder().decode(res.data);
          try {
            const json = JSON.parse(text);
            if (isMounted) setBlobError(json.message || 'Error loading document');
          } catch {
            if (isMounted) setBlobError('Failed to load document');
          }
          return;
        }

        if (isImage) {
          const blob = new Blob([res.data], { type: ct || 'image/jpeg' });
          const url = URL.createObjectURL(blob);
          if (isMounted) setImgUrl(url);
        } else {
          const bytes = new Uint8Array(res.data as ArrayBuffer);
          if (isMounted) setPdfBytes(bytes);
        }
      } catch (err: any) {
        console.error('Failed to fetch document:', err);
        if (isMounted) setBlobError(err.response?.data?.message || 'Failed to load document');
      } finally {
        if (isMounted) setLoadingBlob(false);
      }
    }

    fetchDocumentBytes();

    return () => {
      isMounted = false;
    };
  }, [document.id]);

  // Load PDF using PDF.js when bytes arrive
  useEffect(() => {
    if (!pdfBytes || isImage) return;
    let cancelled = false;
    (async () => {
      try {
        console.log('[PDF.js] Loading document, bytes length:', pdfBytes.length, 'worker:', pdfjsLib.GlobalWorkerOptions.workerSrc);
        const loadingTask = pdfjsLib.getDocument({ data: pdfBytes });
        const pdf = await loadingTask.promise;
        console.log('[PDF.js] Document loaded, pages:', pdf.numPages);
        if (!cancelled) {
          setPdfDoc(pdf);
          setTotalPages(pdf.numPages);
          setCurrentPage(1);
        }
      } catch (e) {
        console.error('[PDF.js] Load error:', e);
        if (!cancelled) setBlobError('Failed to parse PDF: ' + (e instanceof Error ? e.message : String(e)));
      }
    })();
    return () => { cancelled = true; };
  }, [pdfBytes]);

  // Render current page to canvas whenever page or zoom changes
  const renderPage = useCallback(async () => {
    if (!pdfDoc || !canvasRef.current) return;
    if (renderTaskRef.current) {
      try { renderTaskRef.current.cancel(); } catch {}
      renderTaskRef.current = null;
    }
    setRenderingPage(true);
    try {
      console.log('[PDF.js] Rendering page', currentPage, 'at zoom', zoom);
      const page = await pdfDoc.getPage(currentPage);
      const scale = (zoom / 100) * (window.devicePixelRatio || 1);
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d')!;
      canvas.height = viewport.height;
      canvas.width = viewport.width;
      canvas.style.width = `${viewport.width / (window.devicePixelRatio || 1)}px`;
      canvas.style.height = `${viewport.height / (window.devicePixelRatio || 1)}px`;
      const renderContext = { canvasContext: ctx, viewport };
      const task = page.render(renderContext);
      renderTaskRef.current = task;
      await task.promise;
      console.log('[PDF.js] Page rendered successfully');
    } catch (e: any) {
      if (e?.name !== 'RenderingCancelledException') {
        console.error('[PDF.js] Render error:', e);
        setBlobError('Failed to render PDF page: ' + (e?.message || ''));
      }
    } finally {
      setRenderingPage(false);
    }
  }, [pdfDoc, currentPage, zoom]);

  useEffect(() => {
    renderPage();
  }, [renderPage]);

  const handleSaveReview = async (targetStatus?: DocumentReviewStatus) => {
    try {
      setSaving(true);
      const statusToSave = targetStatus || reviewStatus;
      await documentApi.review(document.id, {
        reviewStatus: statusToSave,
        invoiceVerified,
        packingListVerified,
        billOfLadingVerified,
        amountVerified,
        beneficiaryVerified,
        signatureVerified,
        remarks,
      });
      setReviewStatus(statusToSave);
      toast.success(`Review saved as ${statusToSave}`);
      onUpdate();
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to save review: ' + (e.response?.data?.message || e.message));
    } finally {
      setSaving(false);
    }
  };

  const handleIssueCollection = async () => {
    if (!exportBill) return;
    try {
      setSaving(true);
      await exportBillApi.issueCollection(exportBill.id);
      toast.success(`Document Collection Issued for ${exportBill.billNumber}`);
      onUpdate();
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to issue collection: ' + (e.response?.data?.message || e.message));
    } finally {
      setSaving(false);
    }
  };

  const handleSendToBank = async () => {
    if (!exportBill) return;
    try {
      setSaving(true);
      await exportBillApi.sendToBank(exportBill.id);
      toast.success(`Document Collection sent to Bank for ${exportBill.billNumber}`);
      onUpdate();
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to send to bank: ' + (e.response?.data?.message || e.message));
    } finally {
      setSaving(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'REVIEWED':
        return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
      case 'UNDER_REVIEW':
        return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
      case 'CLARIFICATION_REQUIRED':
        return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
      default:
        return 'bg-slate-500/10 text-slate-500 border-slate-500/20';
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[999999] flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md overflow-hidden">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="w-full max-w-7xl h-[90vh] rounded-3xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-500 border border-brand-500/20">
              {isImage ? <ImageIcon className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-base tracking-tight">{document.fileName}</h3>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadge(reviewStatus)}`}>
                  {reviewStatus}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {document.documentType} • Uploaded by <span className="font-semibold text-slate-300">{document.uploadedBy}</span> on {new Date(document.uploadedDate).toLocaleDateString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => documentApi.downloadBlob(document.id, document.fileName)}
              className="px-3.5 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-900 bg-white hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition-colors flex items-center gap-1.5"
            >
              <Download className="h-4 w-4" /> Download Document
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl dark:hover:bg-slate-800 hover:bg-slate-200 transition-colors text-slate-400 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Dual-Pane Workspace */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT PANEL: Document / Image Viewer */}
          <div className="lg:col-span-7 xl:col-span-8 flex flex-col dark:bg-slate-950/60 bg-slate-100 border-r dark:border-slate-800 border-slate-200 overflow-hidden">
            {/* Viewer Controls Toolbar */}
            <div className="flex items-center justify-between px-4 py-2.5 dark:bg-slate-900 bg-white border-b dark:border-slate-800 border-slate-200 text-xs font-semibold">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setZoom(prev => Math.max(prev - 15, 30))}
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400"
                  title="Zoom Out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="text-slate-400 min-w-[50px] text-center font-mono">{zoom}%</span>
                <button
                  onClick={() => setZoom(prev => Math.min(prev + 15, 300))}
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400"
                  title="Zoom In"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setZoom(100)}
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400"
                  title="Reset Zoom"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-3 text-slate-400 text-xs">
                <span>{isImage ? 'Image View (1 of 1)' : `Page ${currentPage} of ${totalPages}`}</span>
                {!isImage && (
                  <div className="flex gap-1">
                    <button
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
                      className="px-2.5 py-1 rounded-lg border dark:border-slate-800 border-slate-300 disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <button
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage(p => p + 1)}
                      className="px-2.5 py-1 rounded-lg border dark:border-slate-800 border-slate-300 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Embedded Canvas / Image Container */}
            <div className="flex-1 overflow-auto p-4 flex justify-center items-center">
              {loadingBlob ? (
                <div className="flex flex-col items-center justify-center p-12 text-slate-400 space-y-3">
                  <div className="h-8 w-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
                  <p className="text-xs font-bold">Loading document viewer...</p>
                </div>
              ) : blobError ? (
                <div className="flex flex-col items-center justify-center p-8 text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-2xl space-y-2 max-w-md text-center">
                  <AlertTriangle className="h-8 w-8 text-rose-500" />
                  <p className="text-xs font-bold">{blobError}</p>
                </div>
              ) : isImage ? (
                <div
                  className="transition-transform duration-150 origin-top shadow-2xl rounded-xl overflow-hidden max-w-full max-h-full flex items-center justify-center p-2"
                  style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
                >
                  <img
                    src={imgUrl || undefined}
                    alt={document.fileName}
                    className="max-w-full max-h-[70vh] object-contain rounded-xl shadow-2xl border border-slate-700/30 bg-slate-900/50"
                  />
                </div>
              ) : (
                <div className="relative flex flex-col items-center w-full">
                  {renderingPage && (
                    <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
                      <div className="h-6 w-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                    </div>
                  )}
                  {!pdfDoc && !loadingBlob && !blobError && (
                    <div className="flex flex-col items-center justify-center p-8 text-slate-400 space-y-2">
                      <div className="h-8 w-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" />
                      <p className="text-xs font-bold">Rendering PDF...</p>
                    </div>
                  )}
                  <canvas
                    ref={canvasRef}
                    className="rounded-xl shadow-2xl border border-slate-700/20 bg-white max-w-full"
                    style={{ display: pdfDoc ? 'block' : 'none' }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PANEL: Review Panel & Verification Checklist */}
          <div className="lg:col-span-5 xl:col-span-4 flex flex-col p-6 dark:bg-slate-900 bg-white overflow-y-auto space-y-5 border-l dark:border-slate-800 border-slate-200">
            {/* Header */}
            <div>
              <h4 className="font-extrabold text-sm uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2 border-b dark:border-slate-800 border-slate-200 pb-3">
                <ShieldCheck className="h-4.5 w-4.5 text-brand-500" /> Document Review & Verification
              </h4>

              {isClient && (
                <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                  Read-Only Access: Review & Collection status changes are managed by Trade Officers.
                </div>
              )}
            </div>

            {/* 6-Point Verification Checklist */}
            <div className="space-y-3 p-4 rounded-2xl dark:bg-slate-950/40 bg-slate-50 border dark:border-slate-800 border-slate-200">
              <h5 className="font-extrabold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">Document Verification Checklist</h5>
              <div className="space-y-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <label className="flex items-center gap-2.5 cursor-pointer hover:text-brand-500 transition-colors">
                  <input
                    type="checkbox"
                    disabled={!canReview}
                    checked={invoiceVerified}
                    onChange={(e) => setInvoiceVerified(e.target.checked)}
                    className="h-4 w-4 rounded accent-brand-500"
                  />
                  <span>Commercial Invoice Verified</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer hover:text-brand-500 transition-colors">
                  <input
                    type="checkbox"
                    disabled={!canReview}
                    checked={packingListVerified}
                    onChange={(e) => setPackingListVerified(e.target.checked)}
                    className="h-4 w-4 rounded accent-brand-500"
                  />
                  <span>Packing List Verified</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer hover:text-brand-500 transition-colors">
                  <input
                    type="checkbox"
                    disabled={!canReview}
                    checked={billOfLadingVerified}
                    onChange={(e) => setBillOfLadingVerified(e.target.checked)}
                    className="h-4 w-4 rounded accent-brand-500"
                  />
                  <span>Bill of Lading Verified</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer hover:text-brand-500 transition-colors">
                  <input
                    type="checkbox"
                    disabled={!canReview}
                    checked={amountVerified}
                    onChange={(e) => setAmountVerified(e.target.checked)}
                    className="h-4 w-4 rounded accent-brand-500"
                  />
                  <span>Amount &amp; Currency Verified</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer hover:text-brand-500 transition-colors">
                  <input
                    type="checkbox"
                    disabled={!canReview}
                    checked={beneficiaryVerified}
                    onChange={(e) => setBeneficiaryVerified(e.target.checked)}
                    className="h-4 w-4 rounded accent-brand-500"
                  />
                  <span>Beneficiary &amp; Drawee Verified</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer hover:text-brand-500 transition-colors">
                  <input
                    type="checkbox"
                    disabled={!canReview}
                    checked={signatureVerified}
                    onChange={(e) => setSignatureVerified(e.target.checked)}
                    className="h-4 w-4 rounded accent-brand-500"
                  />
                  <span>Authorized Signatures Verified</span>
                </label>
              </div>
            </div>

            {/* Officer Remarks Textarea */}
            <div className="space-y-2">
              <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">Trade Officer Remarks</label>
              <textarea
                rows={3}
                disabled={!canReview}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Enter review findings, LC discrepancies, or audit remarks..."
                className="w-full p-3 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              ></textarea>
            </div>

            {/* Lifecycle Progress Timeline */}
            <div className="p-4 rounded-2xl dark:bg-slate-950/40 bg-slate-50 border dark:border-slate-800 border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h5 className="font-extrabold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">Document Lifecycle Progress</h5>
                <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold border ${getStatusBadge(reviewStatus)}`}>
                  {reviewStatus}
                </span>
              </div>

              {(() => {
                const billStatus = exportBill?.status || 'INITIATED';
                const steps = [
                  { label: 'Client Uploaded', done: true },
                  { label: 'Viewing Document', done: true },
                  { label: 'Review Complete', done: reviewStatus === 'REVIEWED' },
                  { label: 'Collection Issued', done: billStatus === 'LODGED' || billStatus === 'DOCUMENTS_SENT' || billStatus === 'SENT_FOR_COLLECTION' || billStatus === 'ACCEPTED' || billStatus === 'PAID' },
                  { label: 'Sent to Bank', done: billStatus === 'DOCUMENTS_SENT' || billStatus === 'SENT_FOR_COLLECTION' || billStatus === 'ACCEPTED' || billStatus === 'PAID' },
                  { label: 'Bank Acknowledged', done: billStatus === 'ACCEPTED' || billStatus === 'PAID' },
                  { label: 'Settled', done: billStatus === 'PAID' }
                ];

                return (
                  <div className="space-y-2 text-xs">
                    {steps.map((st, i) => (
                      <div key={i} className="flex items-center gap-2.5">
                        <span className={`h-4 w-4 rounded-full flex items-center justify-center text-[10px] font-black ${st.done ? 'bg-emerald-500 text-white' : 'border border-slate-300 dark:border-slate-700 text-slate-400'}`}>
                          {st.done ? '✓' : i + 1}
                        </span>
                        <span className={`font-semibold ${st.done ? 'text-slate-900 dark:text-slate-100 font-bold' : 'text-slate-400'}`}>
                          {st.label}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* NEXT ACTION WORKFLOW PANEL (Single Primary Action) */}
            {canReview && (
              <div className="pt-2 space-y-2.5 border-t dark:border-slate-800 border-slate-200">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">Next Action</label>

                {/* Workflow State 1: Document Review in Progress */}
                {reviewStatus !== 'REVIEWED' && (
                  <div className="space-y-2">
                    <button
                      onClick={() => handleSaveReview('REVIEWED')}
                      disabled={saving}
                      className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs transition-all shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Complete Review &amp; Mark Verified
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleSaveReview()}
                        disabled={saving}
                        className="flex-1 py-2 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
                      >
                        <Save className="h-3.5 w-3.5" /> Save Draft
                      </button>
                      <button
                        onClick={() => handleSaveReview('CLARIFICATION_REQUIRED')}
                        disabled={saving}
                        className="flex-1 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-600 dark:text-amber-400 font-bold text-xs transition-colors flex items-center justify-center gap-1"
                      >
                        <HelpCircle className="h-3.5 w-3.5" /> Request Clarification
                      </button>
                    </div>
                  </div>
                )}

                {/* Workflow State 2: Document Reviewed -> Issue Collection */}
                {reviewStatus === 'REVIEWED' && canIssueOrSend && exportBill && (exportBill.status === 'INITIATED' || exportBill.status === 'DOCUMENTS_PREPARED') && (
                  <button
                    onClick={handleIssueCollection}
                    disabled={saving}
                    className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-xs transition-all shadow-md shadow-brand-600/20 flex items-center justify-center gap-2"
                  >
                    Issue Collection Order (LODGED) &rarr;
                  </button>
                )}

                {/* Workflow State 3: Collection Issued -> Send to Bank */}
                {reviewStatus === 'REVIEWED' && canIssueOrSend && exportBill && (exportBill.status === 'LODGED' || exportBill.status === 'Lodged') && (
                  <button
                    onClick={handleSendToBank}
                    disabled={saving}
                    className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs transition-all shadow-md shadow-teal-600/20 flex items-center justify-center gap-2"
                  >
                    <Send className="h-4 w-4" /> Send Collection to Bank &rarr;
                  </button>
                )}

                {/* Workflow State 4: Already Sent to Bank */}
                {reviewStatus === 'REVIEWED' && exportBill && (exportBill.status === 'SENT_FOR_COLLECTION' || exportBill.status === 'DOCUMENTS_SENT' || exportBill.status === 'ACCEPTED' || exportBill.status === 'PAID') && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold text-xs text-center flex items-center justify-center gap-2">
                    <CheckCircle2 className="h-4 w-4" /> Sent to Collection Bank (Workflow Active)
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>,
    window.document.body
  );
}
