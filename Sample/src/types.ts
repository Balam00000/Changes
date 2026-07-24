export type Role = 'CLIENT' | 'OPERATIONS' | 'RELATIONSHIP_MANAGER' | 'TREASURY' | 'COMPLIANCE' | 'ADMIN' | 'TRADE_OFFICER';

export type UserStatus = 'ACTIVE' | 'PENDING' | 'LOCKED' | 'INACTIVE' | 'SUSPENDED';

export interface User {
  id: number;
  username: string;
  email: string;
  fullName: string;
  role: Role;
  status: UserStatus;
  branchId: string | null;
  corporateClient: CorporateClient | null;
  clientId?: number | null;
  createdAt: string;
  updatedAt: string;
}

export type CorporateClientStatus = 'ACTIVE' | 'INACTIVE';

export type KYCStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface CorporateClient {
  id: number;
  companyName: string;
  taxId: string;
  country: string;
  status: CorporateClientStatus;
  registrationNumber: string;
  industry: string;
  relationshipManagerId: number | null;
  kycStatus: KYCStatus;
  creditLimit: number;
  createdAt: string;
  updatedAt: string;
}

export type CreditFacilityStatus = 'ACTIVE' | 'EXPIRED' | 'SUSPENDED';

export type CreditFacilityType = 'LETTER_OF_CREDIT_FACILITY' | 'GUARANTEE_FACILITY' | 'EXPORT_FINANCE_FACILITY' | 'REVOLVING_LINE' | 'TERM_LOAN';

export interface CreditFacility {
  id: number;
  facilityNumber: string;
  facilityType: CreditFacilityType;
  limitAmount: number;
  utilizedAmount: number;
  currency: string;
  expiryDate: string;
  status: CreditFacilityStatus;
  corporateClient: CorporateClient;
  createdAt: string;
  updatedAt: string;
}

export type LetterOfCreditStatus =
  | 'DRAFT'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'ACTIVE'
  | 'AMENDMENT_PENDING'
  | 'AMENDED'
  | 'DRAWN'
  | 'PAID'
  | 'EXPIRED'
  | 'COMPLIANCE_HOLD';

export type LCType = 'SIGHT' | 'USANCE' | 'STANDBY';

export interface LetterOfCredit {
  id: number;
  lcNumber: string | null;
  lcType: LCType;
  currency: string;
  amount: number;
  lcAmount?: number; // Dual support
  issueDate: string | null;
  expiryDate: string;
  applicantName: string;
  applicantCountry?: string;
  beneficiaryName: string;
  beneficiaryCountry: string;
  beneficiaryBank?: string;
  status: LetterOfCreditStatus;
  client: CorporateClient | null;
  relationshipManager: User | null;
  portOfLoading?: string;
  portOfDischarge?: string;
  latestShipmentDate?: string;
  tolerancePercentage?: number;
  createdAt: string;
  updatedAt: string;
}

export type LCAmendmentStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';

export type LCAmendmentType = 'AMOUNT_INCREASE' | 'AMOUNT_DECREASE' | 'EXPIRY_EXTENSION' | 'EXPIRY_SHORTENING' | 'BENEFICIARY_CHANGE';

export interface LCAmendment {
  id: number;
  amendmentNumber: string;
  amendmentType: LCAmendmentType;
  previousAmount: number;
  newAmount: number;
  previousExpiryDate: string;
  newExpiryDate: string;
  status: LCAmendmentStatus;
  createdByName: string;
  approvedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export type LCDrawingStatus = 'PENDING_REVIEW' | 'APPROVED' | 'DISCREPANT' | 'REJECTED';

export interface LCDrawing {
  id: number;
  drawingRef: string;
  amount: number;
  presentationDate: string;
  presentedDocuments: string[];
  status: LCDrawingStatus;
  discrepancyRemarks: string | null;
  createdByName: string;
  processedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export type BankGuaranteeStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'ACTIVE'
  | 'CLAIM_RECEIVED'
  | 'CLAIMED'
  | 'RELEASED'
  | 'EXPIRED';

export type BGType = 'BID_BOND' | 'PERFORMANCE_BOND' | 'PAYMENT_GUARANTEE' | 'FINANCIAL_GUARANTEE';

export interface BankGuarantee {
  id: number;
  bgNumber: string | null;
  bgType: BGType;
  currency: string;
  amount: number;
  issueDate: string | null;
  expiryDate: string;
  applicantName: string;
  beneficiaryName: string;
  beneficiaryCountry: string;
  status: BankGuaranteeStatus;
  client: CorporateClient | null;
  relationshipManager: User | null;
  claimPeriodDays?: number;
  termsConditions?: string;
  createdAt: string;
  updatedAt: string;
}

export type BGClaimStatus =
  | 'DOCUMENTS_SUBMITTED'
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'RECEIVED'
  | 'HONOURED'
  | 'APPROVED'
  | 'REJECTED'
  | 'DISPUTED';

export interface BGClaim {
  id: number;
  claimRef: string;
  amount: number;
  claimDate: string;
  status: BGClaimStatus;
  claimEnabled: boolean;
  paymentDetails: string | null;
  paymentReference: string | null;
  reviewedById: number | null;
  createdAt: string;
}

export type ExportBillStatus =
  | 'INITIATED'
  | 'LODGED'
  | 'Lodged'
  | 'DOCUMENTS_PREPARED'
  | 'DOCUMENTS_SENT'
  | 'SENT_FOR_COLLECTION'
  | 'SentForCollection'
  | 'ACCEPTED'
  | 'Accepted'
  | 'PAID'
  | 'Paid'
  | 'PARTIALLY_PAID'
  | 'OVERDUE'
  | 'DISHONOURED'
  | 'Dishonoured'
  | 'RETURNED'
  | 'Returned'
  | 'REJECTED'
  | 'COMPLIANCE_HOLD';

export type ExportBillType = 'SIGHT' | 'USANCE' | 'DocumentaryCollection';

export interface ExportBill {
  id: number;
  client: CorporateClient | null;
  lc: LetterOfCredit | null;
  billNumber: string;
  amount: number;
  currency: string;
  status: ExportBillStatus;
  billType: ExportBillType;
  billDate: string;
  drawerName: string;
  draweeName: string;
  buyerCountry: string;
  maturityDate: string;
  collectionBank: string;
  trackingStatus: string;
  createdAt: string;
}

export type DocumentReviewStatus = 'PENDING' | 'UNDER_REVIEW' | 'REVIEWED' | 'CLARIFICATION_REQUIRED';

export interface ExportBillDocument {
  id: number;
  exportBill?: ExportBill;
  fileName: string;
  documentType: string;
  uploadedBy: string;
  uploadedDate: string;
  fileSize: number;
  filePath: string;
  reviewStatus: DocumentReviewStatus;
  invoiceVerified: boolean;
  packingListVerified: boolean;
  billOfLadingVerified: boolean;
  amountVerified: boolean;
  beneficiaryVerified: boolean;
  signatureVerified: boolean;
  remarks?: string;
  collectionStatus?: string;
}

export interface DocumentReviewPayload {
  reviewStatus?: DocumentReviewStatus;
  invoiceVerified?: boolean;
  packingListVerified?: boolean;
  billOfLadingVerified?: boolean;
  amountVerified?: boolean;
  beneficiaryVerified?: boolean;
  signatureVerified?: boolean;
  remarks?: string;
}

export type CollectionStatus =
  | 'SENT'
  | 'Sent'
  | 'ACKNOWLEDGED_BY_BANK'
  | 'AcknowledgedByBank'
  | 'SETTLED'
  | 'Settled'
  | 'DISPUTED'
  | 'Disputed'
  | 'PENDING'
  | 'PROCESSING'
  | 'RETURNED';

export type CollectionInstructionStatus = CollectionStatus;

export type CollectionInstructionType = 'DP' | 'DA';

export interface CollectionInstruction {
  id: number;
  client: CorporateClient | null;
  exportBill: ExportBill | null;
  instructionRef: string;
  collectingBankRef?: string;
  amount: number;
  currency: string;
  tenureType: string;
  instructionType: CollectionInstructionType;
  draweeName: string;
  instructionDate?: string;
  responseDate?: string;
  remittanceAmount?: number;
  status: CollectionInstructionStatus;
  instructionDetails?: string;
  createdAt: string;
}

export type ComplianceCaseStatus = 'OPEN' | 'UNDER_INVESTIGATION' | 'ESCALATED' | 'RESOLVED_CLEARED' | 'RESOLVED_BLOCKED';

export interface ComplianceCase {
  id: number;
  screening: SanctionsScreening | null;
  caseStatus: ComplianceCaseStatus;
  assignedOfficerId: number | null;
  assignedTo: string | null;
  openedDate: string;
  closedDate: string | null;
  resolutionNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SanctionsScreeningStatus = 'CLEARED' | 'FLAGGED' | 'UNDER_REVIEW';

export type ScreeningEntityType = 'APPLICANT' | 'BENEFICIARY' | 'BANK';

export interface SanctionsScreening {
  id: number;
  entityName: string;
  entityType: ScreeningEntityType;
  entityCountry: string | null;
  transactionType: string;
  transactionId: string;
  matchScore: number;
  watchlistSource: string;
  status: SanctionsScreeningStatus;
  screenedAt: string;
  complianceNotes: string | null;
}

export type NotificationCategory = 'EXPIRY' | 'LIMIT' | 'COMPLIANCE' | 'APPROVAL' | 'TRANSACTION';

export type NotificationStatus = 'UNREAD' | 'READ';

export interface Notification {
  id: number;
  title: string;
  message: string;
  category: NotificationCategory;
  status: NotificationStatus;
  recipientId: number;
  createdAt: string;
}

export interface AuditLog {
  id: number;
  userId: number | null;
  username: string;
  action: string;
  details: string;
  ipAddress: string;
  entityType: string | null;
  recordId: number | null;
  timestamp: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data: T;
}

export interface TradeReport {
  id: number;
  reportNumber: string;
  reportName: string;
  scope: string;
  generatedByName: string;
  parameters: string;
  dataSummary: string;
  createdAt: string;
}
