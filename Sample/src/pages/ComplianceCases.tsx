import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import toast from 'react-hot-toast';
import {
  ShieldAlert, RefreshCw, ShieldCheck, Ban, User, ArrowUpCircle, ChevronLeft, ChevronRight, X
} from 'lucide-react';

const SCREENINGS_PAGE_SIZE = 10;

export default function ComplianceCases() {
  const { user } = useAuth();

  // Only COMPLIANCE / ADMIN may resolve cases (backend enforces this too).
  const canAct = user?.role === 'COMPLIANCE' || user?.role === 'ADMIN';

  // Data State
  const [screenings, setScreenings] = useState<any[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState(false);
  const [selectedCase, setSelectedCase] = useState<any | null>(null);

  // Screening history pagination (10 records per page, server-side)
  const [screenPage, setScreenPage] = useState(0); // zero-based
  const [screenTotalPages, setScreenTotalPages] = useState(0);
  const [screenTotalElements, setScreenTotalElements] = useState(0);

  // Resolution Form State
  const [resolution, setResolution] = useState({
    notes: '',
    assignedTo: 'compliance'
  });

  const fetchScreenings = async (page: number) => {
    try {
      const res = await api.get('/compliance/screenings/paged', {
        params: { page, size: SCREENINGS_PAGE_SIZE },
      });
      const body = res.data.data || {};
      setScreenings(body.content || []);
      setScreenTotalPages(body.totalPages ?? 0);
      setScreenTotalElements(body.totalElements ?? 0);
      setScreenPage(body.page ?? page);
    } catch (err: any) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to load screening history');
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const casesRes = await api.get('/compliance/cases');
      setCases(casesRes.data.data || []);
      await fetchScreenings(screenPage);
    } catch (err: any) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to load compliance cases');
    } finally {
      setLoading(false);
    }
  };

  const goToScreeningPage = (newPage: number) => {
    if (newPage < 0 || (screenTotalPages > 0 && newPage >= screenTotalPages)) return;
    fetchScreenings(newPage);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleResolveCase = async (caseId: number, actionStatus: string) => {
    if (!resolution.notes.trim()) {
      toast.error('Resolution notes are required');
      return;
    }
    setResolving(true);
    try {
      await api.put(`/compliance/cases/${caseId}/resolve`, {
        decision: actionStatus,
        status: actionStatus,
        action: actionStatus,
        notes: resolution.notes,
        remarks: resolution.notes
      });
      toast.success(`Case updated to ${actionStatus.replace(/_/g, ' ')}`);
      setSelectedCase(null);
      setResolution({ notes: '', assignedTo: 'compliance' });
      fetchData();
    } catch (err: any) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to update case');
    } finally {
      setResolving(false);
    }
  };

  const getScoreColor = (score: any) => {
    const s = Number(score) || 0;
    if (s >= 80) return 'text-rose-500 font-black';
    if (s >= 50) return 'text-amber-500 font-bold';
    return 'text-emerald-500 font-semibold';
  };

  const getStatusBadge = (status: string) => {
    const badges: Record<string, string> = {
      OPEN: 'bg-rose-500/10 text-rose-500 border border-rose-500/20 badge-pulse',
      UNDER_INVESTIGATION: 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
      ESCALATED: 'bg-purple-500/10 text-purple-500 border border-purple-500/20',
      CLEARED: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
      RESOLVED_CLEARED: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
      RESOLVED_BLOCKED: 'bg-slate-500/10 text-slate-500 border border-slate-500/20 font-bold',
    };
    return badges[status] || badges.OPEN;
  };

  const fmtStatus = (status?: string) => (status || '').replace(/_/g, ' ');

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b dark:border-slate-900 pb-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Compliance &amp; Watchlist Registry</h1>
          <p className="text-xs text-slate-400 mt-1">Sovereign watchlist screenings (OFAC, UN list hits), match scores, &amp; case clearing</p>
        </div>
        <button onClick={fetchData} className="p-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950/20 bg-white hover:bg-slate-100 transition-colors">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Left Column: Expandable full width when no case is selected */}
        <div className={`space-y-6 transition-all duration-300 ${selectedCase ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
          
          {/* Card 1: Compliance Cases Queue */}
          <div className="glass-card rounded-3xl p-6 space-y-4">
            <h3 className="font-bold text-base flex items-center gap-1.5 dark:text-white text-slate-900">
              <ShieldAlert className="h-5 w-5 text-rose-500" /> Watchlist Matching Cases Queue
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-xs border-collapse">
                <thead>
                  <tr className="text-slate-600 dark:text-slate-400 font-extrabold uppercase text-[10px] tracking-wider border-b dark:border-slate-800 border-slate-200">
                    <th className="py-3 px-4 whitespace-nowrap">Case ID</th>
                    <th className="py-3 px-4 whitespace-nowrap">Entity Name</th>
                    <th className="py-3 px-4 whitespace-nowrap">Match Source</th>
                    <th className="py-3 px-4 whitespace-nowrap">Score</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y dark:divide-slate-800/60 divide-slate-100">
                  {cases.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-slate-400 font-semibold">No pending sanctions alerts in queue.</td>
                    </tr>
                  ) : (
                    cases.map(item => (
                      <tr key={item.id} className="hover:bg-slate-500/5 transition-colors">
                        <td className="py-3.5 px-4 font-bold tracking-tight text-slate-600 dark:text-slate-400 font-mono whitespace-nowrap">CASE-00{item.id}</td>
                        <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">{item.screening?.entityName}</td>
                        <td className="py-3.5 px-4 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">{item.screening?.watchlistSource}</td>
                        <td className={`py-3.5 px-4 font-black whitespace-nowrap ${getScoreColor(item.screening?.matchScore)}`}>{item.screening?.matchScore}%</td>
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold whitespace-nowrap ${getStatusBadge(item.caseStatus)}`}>
                            {fmtStatus(item.caseStatus)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <button
                            onClick={() => setSelectedCase(item)}
                            className="px-3.5 py-1.5 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-300 border border-brand-500/25 font-extrabold text-[11px] transition-all shadow-xs whitespace-nowrap inline-flex items-center justify-center gap-1.5"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" /> Investigate
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Card 2: Historical Screening Logs */}
          <div className="glass-card rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b dark:border-slate-800 border-slate-200 pb-3">
              <h3 className="font-bold text-base dark:text-white text-slate-900">Historical Screening Logs</h3>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">System Sanctions Audit Feed</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-xs border-collapse">
                <thead>
                  <tr className="text-slate-600 dark:text-slate-400 font-extrabold uppercase text-[10px] tracking-wider border-b dark:border-slate-800 border-slate-200">
                    <th className="py-3 px-4 whitespace-nowrap">Screened Entity Name</th>
                    <th className="py-3 px-4 whitespace-nowrap">Entity Type</th>
                    <th className="py-3 px-4 whitespace-nowrap">Watchlist Source</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Match Score</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Result Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y dark:divide-slate-800/60 divide-slate-100">
                  {screenings.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 px-4 text-center text-slate-400 font-semibold">No screening logs recorded.</td>
                    </tr>
                  ) : (
                    screenings.map(scr => (
                      <tr key={scr.id} className="hover:bg-slate-500/5 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">{scr.entityName}</td>
                        <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">{scr.entityType}</td>
                        <td className="py-3 px-4 font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">{scr.watchlistSource}</td>
                        <td className={`py-3 px-4 font-black text-center whitespace-nowrap ${getScoreColor(scr.matchScore)}`}>{scr.matchScore}%</td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold border ${scr.status === 'CLEARED' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' : scr.status === 'FLAGGED' ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'}`}>
                            {scr.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination controls — 10 records per page */}
            <div className="flex items-center justify-between pt-3 text-xs border-t dark:border-slate-800/80 border-slate-100">
              <span className="text-slate-500 dark:text-slate-400 font-semibold">
                {screenTotalElements === 0
                  ? 'No records'
                  : `Showing ${screenPage * SCREENINGS_PAGE_SIZE + 1}–${Math.min((screenPage + 1) * SCREENINGS_PAGE_SIZE, screenTotalElements)} of ${screenTotalElements}`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => goToScreeningPage(screenPage - 1)}
                  disabled={screenPage <= 0}
                  className="p-1.5 rounded-lg border dark:border-slate-800 border-slate-200 disabled:opacity-40 hover:bg-slate-500/10 transition-colors"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  Page {screenTotalPages === 0 ? 0 : screenPage + 1} of {screenTotalPages}
                </span>
                <button
                  onClick={() => goToScreeningPage(screenPage + 1)}
                  disabled={screenTotalPages === 0 || screenPage >= screenTotalPages - 1}
                  className="p-1.5 rounded-lg border dark:border-slate-800 border-slate-200 disabled:opacity-40 hover:bg-slate-500/10 transition-colors"
                  aria-label="Next page"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

        </div>

        {/* INVESTIGATION WORKBENCH (Only rendered when a case is selected) */}
        {selectedCase && (
          <div className="glass-card rounded-3xl p-6 space-y-6 h-fit self-start">
            <div className="flex items-center justify-between border-b dark:border-slate-800 pb-3">
              <h3 className="font-bold text-base">Investigator workbench</h3>
              <button 
                onClick={() => setSelectedCase(null)} 
                className="p-1.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:hover:bg-slate-900 hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                title="Close Workbench"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-6 text-xs">
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">CASE ID: CASE-00{selectedCase.id}</span>
                <h4 className="text-lg font-black">{selectedCase.screening?.entityName}</h4>
                <div className="flex gap-2 items-center mt-1">
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${getStatusBadge(selectedCase.caseStatus)}`}>{fmtStatus(selectedCase.caseStatus)}</span>
                  <span className={`font-bold ${getScoreColor(selectedCase.screening?.matchScore)}`}>{selectedCase.screening?.matchScore}% Watchlist Match</span>
                </div>
              </div>

              {/* Watchlist Info */}
              <div className="p-4 rounded-2xl dark:bg-slate-950/40 bg-slate-50 border dark:border-slate-900 border-slate-200 space-y-2.5">
                <h5 className="font-bold text-[10px] uppercase tracking-wider text-slate-400">Match Registry Information</h5>
                <div className="space-y-1">
                  <span className="text-slate-400">Watchlist Hit Source: </span>
                  <span className="font-bold">{selectedCase.screening?.watchlistSource}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-400">Entity Type: </span>
                  <span className="font-bold">{selectedCase.screening?.entityType}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-400">Current Assigned Investigator: </span>
                  <span className="font-bold text-brand-500 flex items-center gap-1.5 mt-0.5">
                    <User className="h-4 w-4" /> {selectedCase.assignedTo || 'compliance'}
                  </span>
                </div>
              </div>

              {/* Resolution Form */}
              {canAct ? (
                <div className="space-y-3">
                  <h5 className="font-bold text-xs uppercase tracking-wider text-slate-400 border-b dark:border-slate-850 pb-1.5">Resolution Rationale &amp; Logs</h5>

                  <div className="space-y-1">
                    <label className="text-[10px] text-slate-400 uppercase font-bold">Investigation Resolution Notes</label>
                    <textarea
                      rows={4}
                      placeholder="Provide details of shareholding analysis, PEP checks, or SDN clearance review..."
                      value={resolution.notes}
                      onChange={(e) => setResolution(prev => ({ ...prev, notes: e.target.value }))}
                      className="w-full px-4 py-2.5 rounded-xl border dark:border-slate-800 border-slate-200 dark:bg-slate-950 bg-white text-xs focus:outline-none"
                      required
                    ></textarea>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <button
                      onClick={() => handleResolveCase(selectedCase.id, 'RESOLVED_CLEARED')}
                      disabled={resolving}
                      className="py-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-60"
                    >
                      <ShieldCheck className="h-4 w-4" /> Clear Entity
                    </button>
                    <button
                      onClick={() => handleResolveCase(selectedCase.id, 'RESOLVED_BLOCKED')}
                      disabled={resolving}
                      className="py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/25 font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-60"
                    >
                      <Ban className="h-4 w-4" /> Block Entity
                    </button>
                    <button
                      onClick={() => handleResolveCase(selectedCase.id, 'ESCALATED')}
                      disabled={resolving}
                      className="col-span-2 py-2.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-300 border border-purple-500/25 font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-60"
                    >
                      <ArrowUpCircle className="h-4 w-4" /> Escalate Case
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 text-[11px] font-semibold">
                  Read-only view. Only COMPLIANCE or ADMIN officers can clear, block, or escalate cases.
                </div>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
