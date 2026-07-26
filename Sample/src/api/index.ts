import api from './axios';
import {
  ApiResponse,
  User,
  LetterOfCredit,
  LCAmendment,
  LCDrawing,
  BankGuarantee,
  BGClaim,
  ExportBill,
  ExportBillDocument,
  CollectionInstruction,
  CorporateClient,
  CreditFacility,
  ComplianceCase,
  SanctionsScreening,
  Notification,
  AuditLog,
  TradeReport
} from '../types';

/* ── Auth APIs ─────────────────────────────────────────────────────────────── */
export const authApi = {
  login:         (data: any) => api.post<ApiResponse<{ token: string; user: User }>>('/auth/login', data),
  register:      (data: any) => api.post<ApiResponse<User>>('/auth/register', data),
  me:            ()          => api.get<ApiResponse<User>>('/auth/me'),
  updateProfile: (data: any) => api.put<ApiResponse<User>>('/auth/profile', data),
};

/* ── User Management APIs (Admin only) — /users ────────────────────────────── */
export const usersApi = {
  getAll:  ()                  => api.get<ApiResponse<User[]>>('/users'),
  update:  (id: number, data: any) => api.put<ApiResponse<User>>(`/users/${id}`, data),
  delete:  (id: number)        => api.delete<ApiResponse<void>>(`/users/${id}`),
};

/* ── Letter of Credit APIs — /lcs ──────────────────────────────────────────── */
export const lcApi = {
  getAll:        (params?: any) => api.get<ApiResponse<LetterOfCredit[]>>('/lcs', { params }),
  getById:       (id: number)     => api.get<ApiResponse<LetterOfCredit>>(`/lcs/${id}`),
  create:        (data: any, params?: { clientId: number }) => api.post<ApiResponse<LetterOfCredit>>('/lcs', data, { params }),
  updateStatus:  (id: number, d: { status: string; remarks?: string }) => api.put<ApiResponse<LetterOfCredit>>(`/lcs/${id}/status`, d),
  submit:        (id: number)     => api.put<ApiResponse<LetterOfCredit>>(`/lcs/${id}/submit`),
  approve:       (id: number)     => api.put<ApiResponse<LetterOfCredit>>(`/lcs/${id}/approve`),
  getAmendments: (id: number)     => api.get<ApiResponse<LCAmendment[]>>(`/lcs/${id}/amendments`),
  addAmendment:  (id: number, d: any) => api.post<ApiResponse<LCAmendment>>(`/lcs/${id}/amendments`, d),
  getDrawings:   (id: number)     => api.get<ApiResponse<LCDrawing[]>>(`/lcs/${id}/drawings`),
  addDrawing:    (id: number, d: any) => api.post<ApiResponse<LCDrawing>>(`/lcs/${id}/drawings`, d),
  processAmendment: (amendmentId: number, d: { status: string }) => api.put<ApiResponse<LCAmendment>>(`/lcs/amendments/${amendmentId}`, d),
  processDrawing:   (drawingId: number, d: { status: string; discrepancyNotes?: string }) => api.put<ApiResponse<LCDrawing>>(`/lcs/drawings/${drawingId}`, d),
};

/* ── Bank Guarantee APIs — /bgs ─────────────────────────────────────────────── */
export const bgApi = {
  getAll:       (params?: any) => api.get<ApiResponse<BankGuarantee[]>>('/bgs', { params }),
  getById:      (id: number)     => api.get<ApiResponse<BankGuarantee>>(`/bgs/${id}`),
  create:       (data: any, params?: { clientId: number }) => api.post<ApiResponse<BankGuarantee>>('/bgs', data, { params }),
  updateStatus: (id: number, d: { status: string }) => api.put<ApiResponse<BankGuarantee>>(`/bgs/${id}/status`, d),
  submit:       (id: number)     => api.put<ApiResponse<BankGuarantee>>(`/bgs/${id}/submit`),
  getClaims:    (id: number)     => api.get<ApiResponse<BGClaim[]>>(`/bgs/${id}/claims`),
  fileClaim:    (id: number, d: any) => api.post<ApiResponse<BGClaim>>(`/bgs/${id}/claims`, d),
  enableClaim:  (claimId: number) => api.put<ApiResponse<BGClaim>>(`/bgs/claims/${claimId}/enable`),
  submitClaim:  (claimId: number) => api.put<ApiResponse<BGClaim>>(`/bgs/claims/${claimId}/submit`),
  processClaim: (claimId: number, d: { status: string }) => api.put<ApiResponse<BGClaim>>(`/bgs/claims/${claimId}`, d),
};

/* ── Export Bill APIs — /bills ──────────────────────────────────────────────── */
export const exportBillApi = {
  getAll:       (params?: any) => api.get<ApiResponse<ExportBill[]>>('/bills', { params }),
  getById:      (id: number)     => api.get<ApiResponse<ExportBill>>(`/bills/${id}`),
  create:       (data: any, params?: { clientId: number }) => api.post<ApiResponse<ExportBill>>('/bills', data, { params }),
  updateStatus: (id: number, d: { status: string; trackingStatus?: string }) => api.put<ApiResponse<ExportBill>>(`/bills/${id}/status`, d),
  submit:       (id: number)     => api.put<ApiResponse<ExportBill>>(`/bills/${id}/submit`),

  // Documents & Workflow APIs
  getDocuments:    (id: number)     => api.get<ApiResponse<ExportBillDocument[]>>(`/export-bills/${id}/documents`),
  uploadDocument:  (id: number, formData: FormData) => api.post<ApiResponse<ExportBillDocument>>(`/export-bills/${id}/documents`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  issueCollection: (id: number)     => api.put<ApiResponse<ExportBill>>(`/export-bills/${id}/issue-collection`),
  sendToBank:      (id: number)     => api.put<ApiResponse<ExportBill>>(`/export-bills/${id}/send-to-bank`),

  // Collection Instructions
  getAllCollections:       () => api.get<ApiResponse<CollectionInstruction[]>>('/bills/collections'),
  getCollectionsByClientId: (clientId: number) => api.get<ApiResponse<CollectionInstruction[]>>(`/bills/collections/client/${clientId}`),
  createCollection:        (data: any, params?: { clientId: number }) => api.post<ApiResponse<CollectionInstruction>>('/bills/collections', data, { params }),
  updateCollectionStatus:  (id: number, d: { status: string }) => api.put<ApiResponse<CollectionInstruction>>(`/collections/${id}/status`, d),
};

/* ── Document Management APIs — /documents ────────────────────────────────────── */
export const documentApi = {
  getAll: () => api.get<ApiResponse<ExportBillDocument[]>>('/documents'),
  getViewUrl: (id: number) => {
    const token = localStorage.getItem('tv_token');
    return `/api/v1/documents/${id}/view` + (token ? `?token=${encodeURIComponent(token)}` : '');
  },
  getDownloadUrl: (id: number) => {
    const token = localStorage.getItem('tv_token');
    return `/api/v1/documents/${id}/download` + (token ? `?token=${encodeURIComponent(token)}` : '');
  },
  downloadBlob: async (id: number, fileName: string) => {
    const response = await api.get(`/documents/${id}/download`, { responseType: 'blob' });
    const contentType = (response.headers['content-type'] as string) || 'application/octet-stream';
    const url = window.URL.createObjectURL(new Blob([response.data], { type: contentType }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName || 'document');
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
  review: (id: number, data: any) => api.put<ApiResponse<ExportBillDocument>>(`/documents/${id}/review`, data),
};

/* ── Corporate Client APIs — /corporates ────────────────────────────────────── */
export const corporateApi = {
  getAll:         (params?: any) => api.get<ApiResponse<CorporateClient[]>>('/corporates', { params }),
  getById:        (id: number)     => api.get<ApiResponse<CorporateClient>>(`/corporates/${id}`),
  create:         (data: any)      => api.post<ApiResponse<CorporateClient>>('/corporates', data),
  update:         (id: number, d: any) => api.put<ApiResponse<CorporateClient>>(`/corporates/${id}`, d),
  remove:         (id: number)     => api.delete<ApiResponse<void>>(`/corporates/${id}`),
  getFacilities:  (clientId: number) => api.get<ApiResponse<CreditFacility[]>>(`/corporates/${clientId}/facilities`),
  createFacility: (data: any, params?: { clientId: number }) => api.post<ApiResponse<CreditFacility>>('/corporates/facilities', data, { params }),
  updateFacility: (id: number, d: any) => api.put<ApiResponse<CreditFacility>>(`/corporates/facilities/${id}`, d),
  removeFacility: (id: number)     => api.delete<ApiResponse<void>>(`/corporates/facilities/${id}`),
};

/* ── Compliance APIs — /compliance ─────────────────────────────────────────── */
export const complianceApi = {
  getCases:      (params?: any) => api.get<ApiResponse<ComplianceCase[]>>('/compliance/cases', { params }),
  resolveCase:   (caseId: number, d: { action: string; remarks: string }) => api.put<ApiResponse<ComplianceCase>>(`/compliance/cases/${caseId}/resolve`, d),
  getScreenings: (params?: any) => api.get<ApiResponse<SanctionsScreening[]>>('/compliance/screenings', { params }),
  getScreeningsPaged: (page: number, size: number) =>
    api.get<ApiResponse<{ content: SanctionsScreening[]; page: number; size: number; totalElements: number; totalPages: number; first: boolean; last: boolean }>>(
      '/compliance/screenings/paged', { params: { page, size } }),
};

/* ── Analytics APIs — /analytics ────────────────────────────────────────────── */
export const analyticsApi = {
  getSummary: (params?: { clientId?: number; dateFrom?: string; dateTo?: string }) =>
    api.get<ApiResponse<any>>('/analytics/summary', { params }),
  getDetails: (params?: { clientId?: number; dateFrom?: string; dateTo?: string }) =>
    api.get<ApiResponse<any>>('/analytics/details', { params }),
};

/* ── Notifications APIs — /notifications ────────────────────────────────────── */
export const notificationsApi = {
  getForUser: (userId: number, params?: any) => api.get<ApiResponse<Notification[]>>(`/notifications/user/${userId}`, { params }),
  getUnread:  (userId: number)              => api.get<ApiResponse<Notification[]>>(`/notifications/user/${userId}/unread`),
  markRead:   (id: number)                  => api.put<ApiResponse<Notification>>(`/notifications/${id}/read`),
  getAll:     (params?: any)                => api.get<ApiResponse<Notification[]>>('/notifications/user/0', { params }),
};

/* ── Audit Logs APIs — /audit-logs ──────────────────────────────────────────── */
export const auditApi = {
  getAll: (params?: any) => api.get<ApiResponse<AuditLog[]>>('/audit-logs', { params }),
};

/* ── Trade Reports — /reports ────────────────────────────────────────────────── */
export const reportsApi = {
  getAll: (params?: any) => api.get<ApiResponse<TradeReport[]>>('/reports', { params }),
  generate: (scope: string) => api.post<ApiResponse<TradeReport>>('/reports/generate', null, { params: { scope } }),
};
