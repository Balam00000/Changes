import React, { useState, useEffect } from 'react';
import { AlertTriangle, Search, Eye, RefreshCw } from 'lucide-react';
import { complianceApi } from '../../api/index';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ComplianceCase } from '../../types';
import Modal from '../../components/ui/Modal';
import toast from 'react-hot-toast';

export default function CompliancePage() {
  const [cases, setCases]     = useState<ComplianceCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch]   = useState('');
  
  // Resolution modal state
  const [selectedCase, setSelectedCase] = useState<ComplianceCase | null>(null);
  const [remarks, setRemarks]           = useState('');
  const [submitting, setSubmitting]     = useState(false);

  const fetchCases = async () => {
    setLoading(true);
    try {
      const res = await complianceApi.getCases();
      setCases(res.data?.data || []);
    } catch { toast.error('Failed to load compliance cases'); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchCases(); }, []);

  const filtered = cases.filter(c =>
    !search || 
    c.screening?.entityName?.toLowerCase().includes(search.toLowerCase()) ||
    c.assignedTo?.toLowerCase().includes(search.toLowerCase())
  );

  const handleResolve = async (action: 'CLEARED' | 'RESOLVED_BLOCKED') => {
    if (!selectedCase) return;
    if (!remarks.trim()) {
      toast.error('Please enter resolution remarks');
      return;
    }

    setSubmitting(true);
    try {
      await complianceApi.resolveCase(selectedCase.id, { action, remarks });
      toast.success(`Compliance case has been set to ${action}`);
      setSelectedCase(null);
      setRemarks('');
      fetchCases();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to resolve compliance case');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2"><AlertTriangle size={22} className="text-orange-400" /> Compliance & Sanctions</h1>
          <p className="text-slate-500 text-sm mt-1">Manage compliance cases and sanctions screening</p>
        </div>
        <button onClick={fetchCases} className="btn-secondary flex items-center gap-2 py-2"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh</button>
      </div>
      <div className="glass-card overflow-hidden">
        <div className="flex items-center gap-3 p-4 border-b border-white/8">
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search cases…" className="tv-input pl-9 py-2 text-xs" />
          </div>
        </div>
        <div className="tv-table-wrapper">
          <table className="tv-table">
            <thead><tr><th>Case Reference</th><th>Entity Name</th><th>Match Score</th><th>Assigned To</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {loading ? Array.from({length:5}).map((_,i) => <tr key={i}><td colSpan={6}><div className="skeleton h-5 my-2 rounded" /></td></tr>)
              : filtered.length === 0 ? <tr><td colSpan={6} className="py-12 text-center text-slate-500">No compliance cases found</td></tr>
              : filtered.map(c => (
                <tr key={c.id}>
                  <td><p className="font-semibold text-white text-sm">{`CC-${c.id}`}</p></td>
                  <td>
                    <div>
                      <p className="text-sm text-slate-300 font-medium">{c.screening?.entityName || '—'}</p>
                      <p className="text-[10px] text-slate-500 uppercase">{c.screening?.entityType || '—'} · {c.screening?.entityCountry || 'Global'}</p>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 rounded-full bg-slate-700 overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${c.screening?.matchScore || 0}%`, background: (c.screening?.matchScore || 0) > 70 ? '#f43f5e' : (c.screening?.matchScore || 0) > 40 ? '#f59e0b' : '#10b981' }} />
                      </div>
                      <span className="text-xs text-slate-400">{Number(c.screening?.matchScore || 0)}%</span>
                    </div>
                  </td>
                  <td><span className="text-xs text-slate-400">{c.assignedTo || 'Unassigned'}</span></td>
                  <td><StatusBadge status={c.caseStatus} /></td>
                  <td>
                    <button onClick={() => setSelectedCase(c)} className="p-1.5 rounded-lg bg-orange-500/10 text-orange-400 hover:bg-orange-500/20 transition-colors">
                      <Eye size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-white/8 text-xs text-slate-600">{filtered.length} records</div>
      </div>

      {/* Detail / Resolution Modal */}
      <Modal
        open={!!selectedCase}
        onClose={() => setSelectedCase(null)}
        title={`Compliance Investigation: CC-${selectedCase?.id}`}
        size="lg"
        footer={<>
          <button onClick={() => setSelectedCase(null)} className="btn-secondary" disabled={submitting}>Close</button>
          {selectedCase?.caseStatus === 'OPEN' && (
            <>
              <button onClick={() => handleResolve('RESOLVED_BLOCKED')} className="btn-danger" disabled={submitting}>Block Transaction</button>
              <button onClick={() => handleResolve('CLEARED')} className="btn-success" disabled={submitting}>Clear Transaction</button>
            </>
          )}
        </>}
      >
        {selectedCase && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl bg-white/3 border border-white/8">
                <span className="text-xs text-slate-500 uppercase block font-semibold mb-1">Target Entity</span>
                <p className="text-white font-semibold text-sm">{selectedCase.screening?.entityName}</p>
                <p className="text-xs text-slate-400 mt-1">{selectedCase.screening?.entityType} · {selectedCase.screening?.entityCountry || 'Unknown Country'}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-white/3 border border-white/8">
                <span className="text-xs text-slate-500 uppercase block font-semibold mb-1">Sanctions Engine Assessment</span>
                <p className="text-rose-400 font-semibold text-sm">{Number(selectedCase.screening?.matchScore)}% Watchlist Match</p>
                <p className="text-xs text-slate-400 mt-1">Source Watchlist: {selectedCase.screening?.watchlistSource || 'Global Registry'}</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white/3 border border-white/8 space-y-2">
              <span className="text-xs text-slate-500 uppercase block font-semibold">Instrument Scope</span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div><span className="text-slate-500">Related Type:</span> <span className="text-slate-300 font-medium">{selectedCase.screening?.transactionType}</span></div>
                <div><span className="text-slate-500">Reference ID:</span> <span className="text-slate-300 font-mono font-medium">{selectedCase.screening?.transactionId}</span></div>
                <div><span className="text-slate-500">Assigned Team:</span> <span className="text-slate-300 font-medium">{selectedCase.assignedTo}</span></div>
                <div><span className="text-slate-500">Case Status:</span> <span className="text-slate-300 font-medium">{selectedCase.caseStatus}</span></div>
              </div>
            </div>

            {selectedCase.screening?.complianceNotes && (
              <div className="p-3.5 rounded-xl bg-slate-800/60 border border-white/8">
                <span className="text-xs text-slate-500 uppercase block font-semibold mb-1">Screening Log Details</span>
                <p className="text-slate-300 text-xs font-mono whitespace-pre-wrap">{selectedCase.screening.complianceNotes}</p>
              </div>
            )}

            {selectedCase.caseStatus === 'OPEN' ? (
              <div className="space-y-1.5">
                <label className="tv-label">Compliance Officer Resolution Notes</label>
                <textarea
                  value={remarks}
                  onChange={e => setRemarks(e.target.value)}
                  placeholder="Provide detailed compliance audit findings, justification for override, or blockage reference..."
                  rows={3}
                  className="tv-input resize-none text-xs"
                />
              </div>
            ) : (
              selectedCase.resolutionNotes && (
                <div className="p-3.5 rounded-xl bg-slate-900 border border-white/8">
                  <span className="text-xs text-slate-500 uppercase block font-semibold mb-1">Resolution Summary</span>
                  <p className="text-xs text-slate-300 italic">"{selectedCase.resolutionNotes}"</p>
                </div>
              )
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
