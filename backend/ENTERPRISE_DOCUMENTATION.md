# 🏦 TradeVault Enterprise Documentation

> **Enterprise-Grade Trade Finance & Corporate Banking API**  
> Complete Feature Specifications | Lifecycle Documentation | Implementation Guide

**Version:** 1.0.0 | **Last Updated:** July 2026 | **Status:** Production Ready ✅

---

## 📋 Table of Contents

1. [System Overview](#system-overview)
2. [Core Modules](#core-modules)
   - [Bank Guarantees (BG)](#bank-guarantees)
   - [Letters of Credit (LC)](#letters-of-credit)
   - [Export Bills (BILL)](#export-bills)
3. [Compliance & Risk Management](#compliance--risk-management)
4. [System Services](#system-services)
5. [Analytics & Reporting](#analytics--reporting)
6. [Architecture & API Design](#architecture--api-design)
7. [Developer Guide](#developer-guide)

---

## System Overview

### 🎯 Project Vision
TradeVault is an enterprise-level trade finance platform built on **Spring Boot 3.2.5** with **Java 21**, designed for corporate clients to manage complex trade instruments including Letters of Credit, Bank Guarantees, and Export Bills with integrated compliance and real-time analytics.

### 📊 Technology Stack
- **Backend:** Spring Boot 3.2.5, Java 21
- **Database:** MySQL 8.0+
- **Security:** JWT (JJWT 0.11.5), Spring Security
- **API Documentation:** SpringDoc OpenAPI 2.5.0
- **ORM:** Spring Data JPA/Hibernate
- **Build:** Maven 3.9+

### 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    API Gateway / Load Balancer              │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                    REST API Controllers                     │
├─────────────────────────────────────────────────────────────┤
│  BG Controller │ LC Controller │ Bill Controller │ Auth │   │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                    Business Logic Layer                     │
├─────────────────────────────────────────────────────────────┤
│ BG Service │ LC Service │ Bill Service │ Compliance Service│
│ Notification Service │ Analytics Service │ Audit Service   │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                    Data Access Layer                        │
├─────────────────────────────────────────────────────────────┤
│ BG Repository │ LC Repository │ Bill Repository │ Audit Repo│
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                    MySQL Database                           │
└─────────────────────────────────────────────────────────────┘
```

---

## Core Modules

### 1️⃣ Bank Guarantees

#### **Feature BG-001: Create Bank Guarantee (Draft Creation)**

| Aspect | Details |
|--------|---------|
| **Feature ID** | BG-001 |
| **Module** | Bank Guarantee |
| **Endpoint** | `POST /bgs` |
| **Access Roles** | CLIENT, RELATIONSHIP_MANAGER |
| **Status** | ✅ Implemented |

**User Story:**
> As a Corporate Client or Relationship Manager, I want to create a Bank Guarantee draft so that I can initiate a guarantee request under my credit facility.

**Pre-Conditions:**
- ✅ User must be authenticated
- ✅ User role must be CLIENT or RELATIONSHIP_MANAGER
- ✅ Corporate Client must exist
- ✅ Credit Facility must belong to client and be ACTIVE

**Input Fields & Data Types:**

```java
POST /bgs
{
  "clientId": Long,
  "facilityId": Long,
  "amount": BigDecimal,
  "currency": "String (e.g., USD, INR)",
  "bgType": "Enum (BID_BOND, PERFORMANCE_BOND, ADVANCE_PAYMENT, FINANCIAL)",
  "beneficiaryName": "String",
  "expiryDate": "LocalDate (yyyy-MM-dd)",
  "claimPeriodDays": "Integer"
}
```

**Validation Rules:**

| Rule | Condition | Error Code |
|------|-----------|-----------|
| Amount Validation | amount > 0 | 400 |
| Facility Limit | amount ≤ available limit | 400 |
| Date Validation | expiryDate > issueDate | 400 |
| Beneficiary | Not empty/null | 400 |
| Facility Ownership | Must belong to client | 400 |
| Facility Status | Must be ACTIVE | 400 |

**Backend Processing Logic:**

```
1. Fetch Corporate Client (clientId)
   └─ If not found → 404
   
2. Fetch Credit Facility (facilityId)
   └─ If not found → 404
   
3. Validate facility ownership & status
   └─ Belongs to client? 
   └─ Status = ACTIVE?
   
4. Check facility limit availability
   └─ Used + Requested ≤ Total Limit?
   
5. Generate BG Reference Number (UUID or Sequence)
   
6. Create BG Entity
   ├─ status = DRAFT
   ├─ Populate all fields
   └─ Set audit fields
   
7. Save to database
   └─ @Transactional
   
8. Trigger Sanctions Screening
   ├─ Screen beneficiary name
   └─ Create screening record
   
9. Create Audit Log Entry
   └─ Action: CREATE_BG_DRAFT
   
10. Return success response
    {
      "bgId": Long,
      "bgNumber": "String",
      "status": "DRAFT",
      "message": "Bank Guarantee draft created successfully"
    }
```

**Database Tables Impacted:**

| Table | Operation | Fields Updated |
|-------|-----------|----------------|
| bank_guarantees | INSERT | All fields except id (auto-gen) |
| sanctions_screenings | INSERT | entityType, entityName, referenceId, status |
| audit_logs | INSERT | userId, action, module, entityId, timestamp |

**API Response Examples:**

✅ **Success (201 Created):**
```json
{
  "success": true,
  "data": {
    "bgId": 1001,
    "bgNumber": "BG/2026/0001",
    "clientId": 101,
    "facilityId": 201,
    "amount": "1000000.00",
    "currency": "USD",
    "status": "DRAFT",
    "beneficiaryName": "John Doe Inc.",
    "expiryDate": "2027-07-03",
    "createdAt": "2026-07-03T10:30:00Z"
  },
  "message": "Bank Guarantee draft created successfully"
}
```

❌ **Error (400 Bad Request):**
```json
{
  "success": false,
  "error": "LIMIT_EXCEEDED",
  "message": "Requested amount exceeds available facility limit",
  "details": {
    "requested": "1000000.00",
    "available": "500000.00"
  }
}
```

**Error Handling Matrix:**

| Scenario | HTTP Code | Error Type |
|----------|-----------|-----------|
| Client not found | 404 | NOT_FOUND |
| Facility not found | 404 | NOT_FOUND |
| Facility doesn't belong to client | 400 | INVALID_REQUEST |
| Facility not ACTIVE | 400 | INVALID_STATE |
| Limit exceeded | 400 | LIMIT_EXCEEDED |
| Invalid input | 400 | VALIDATION_ERROR |
| Server error | 500 | INTERNAL_ERROR |

**Happy Path Execution:**
```
Valid Input Received
    ↓
Database Validations Pass
    ↓
BG Record Created (status: DRAFT)
    ↓
Sanctions Screening Triggered
    ↓
Audit Log Recorded
    ↓
Success Response (201)
```

**Post-Conditions:**
- ✅ Bank Guarantee stored in database with DRAFT status
- ✅ Sanctions screening record created
- ✅ Audit log entry recorded
- ✅ Facility limit not yet deducted (only at ACTIVE)

---

#### **Feature BG-002: Submit Bank Guarantee for Approval**

| Aspect | Details |
|--------|---------|
| **Feature ID** | BG-002 |
| **Endpoint** | `PUT /bgs/{id}/submit` |
| **Access Roles** | CLIENT |
| **Status** | ✅ Implemented |

**User Story:**
> As a Corporate Client, I want to submit my Bank Guarantee draft so that it can be reviewed and approved by the Operations team.

**Trigger Event:**
User clicks "Submit for Approval" button

**Input Fields:**
```java
PUT /bgs/{bgId}/submit

// No request body required (state transition only)
```

**Validation Rules:**
- ✅ BG must exist
- ✅ Status must be DRAFT
- ✅ User must have access to BG
- ✅ Mandatory fields must be filled

**Backend Processing Logic:**
```
1. Fetch BG (bgId)
   └─ If not found → 404
   
2. Validate ownership & permissions
   └─ User authorized? → 403 if not
   
3. Validate current status = DRAFT
   └─ If not → 400 (Invalid state transition)
   
4. Update status: DRAFT → PENDING_APPROVAL
   
5. Set submission timestamp
   
6. Persist changes (@Transactional)
   
7. Trigger Notifications
   ├─ OPERATIONS team
   └─ Relationship Manager (optional)
   
8. Create Audit Log
   └─ Action: SUBMIT_BG_APPROVAL
   
9. Return success response
```

**Status Transition Diagram:**
```
┌────────────┐
│   DRAFT    │
└─────┬──────┘
      │ submit()
      ↓
┌──────────────────┐
│ PENDING_APPROVAL │
└─────┬────────────┘
      │ approve() or reject()
      ↓
  APPROVED/REJECTED
```

---

#### **Feature BG-003: Update Bank Guarantee Status (Approval/Lifecycle)**

| Aspect | Details |
|--------|---------|
| **Feature ID** | BG-003 |
| **Endpoint** | `PUT /bgs/{id}/status` |
| **Access Roles** | OPERATIONS, RELATIONSHIP_MANAGER, TREASURY, ADMIN |
| **Status** | ✅ Implemented |

**Valid Status Transitions:**

| Current Status | Allowed Transitions | Condition |
|---|---|---|
| PENDING_APPROVAL | APPROVED, REJECTED | OPERATIONS approval |
| APPROVED | ACTIVE | Compliance cleared |
| ACTIVE | RELEASED, EXPIRED, CLAIMED | Based on lifecycle |
| CLAIMED | DISCHARGED | After claim settlement |
| RELEASED, EXPIRED | CLOSED | Automatic or manual |

**Backend Processing Logic:**
```
1. Fetch BG
2. Validate user role & access
3. Validate transition matrix
4. Check compliance status
   └─ If FLAGGED → block (400)
5. If status → ACTIVE:
   └─ Deduct from facility limit
6. If status → RELEASED/EXPIRED:
   └─ Restore facility limit
7. Update status & persist
8. Notify stakeholders
9. Log audit entry
```

---

#### **Feature BG-004: Bank Guarantee Claim Processing**

| Aspect | Details |
|--------|---------|
| **Feature ID** | BG-004 |
| **Endpoints** | `POST /bgs/{id}/claims` (File Claim)<br/>`PUT /bgs/claims/{claimId}` (Process Claim) |
| **Access Roles** | OPERATIONS, TREASURY, ADMIN |
| **Status** | ✅ Implemented |

**Claim Filing Flow:**
```
User Files Claim
    ↓
Validate BG is ACTIVE
    ↓
Validate Claim Amount ≤ BG Amount
    ↓
Check Claim within Period
    ↓
Create BGClaim (status: PENDING)
    ↓
Update BG → CLAIMED
    ↓
Notify Operations/Treasury
```

**Claim Processing Flow:**
```
Fetch Claim
    ↓
Validate Processor Authority
    ↓
Check Claim Status
    ↓
├─ APPROVED → Move to HONOURED
├─ REJECTED → Mark closed
└─ DISPUTED → Escalate
    ↓
If HONOURED:
  └─ Initiate Payment
    ↓
Update Claim & BG Status
    ↓
Notify Stakeholders
```

**API Examples:**

📝 **File Claim:**
```json
POST /bgs/{bgId}/claims
{
  "claimAmount": "500000.00",
  "paymentDetails": "Bank Account details for payment",
  "description": "Claim reason/justification"
}

Response (201):
{
  "claimId": 2001,
  "bgId": 1001,
  "claimReference": "CLM/2026/0001",
  "status": "PENDING",
  "amount": "500000.00",
  "createdAt": "2026-07-03T11:00:00Z"
}
```

✅ **Process Claim:**
```json
PUT /bgs/claims/{claimId}
{
  "status": "APPROVED",
  "processorNotes": "Claim approved after document verification"
}

Response (200):
{
  "claimId": 2001,
  "status": "HONOURED",
  "approvedAmount": "500000.00",
  "paymentReference": "PAY/2026/0001",
  "processedAt": "2026-07-03T14:30:00Z"
}
```

---

### 2️⃣ Letters of Credit

#### **Feature LC-001: Create Letter of Credit (Draft Creation)**

| Aspect | Details |
|--------|---------|
| **Feature ID** | LC-001 |
| **Endpoint** | `POST /lcs` |
| **Access Roles** | CLIENT, RELATIONSHIP_MANAGER |
| **Status** | ✅ Implemented |

**User Story:**
> As a Corporate Client or Relationship Manager, I want to create a Letter of Credit draft so that I can initiate a trade transaction backed by my credit facility.

**Input Fields & Data Types:**

```java
POST /lcs
{
  "clientId": Long,
  "facilityId": Long,
  "lcType": "Enum (SIGHT, USANCE, REVOLVING, STANDBY)",
  "amount": BigDecimal,
  "currency": "String (USD, INR, EUR)",
  "applicantName": "String",
  "beneficiaryName": "String",
  "issueDate": "LocalDate",
  "expiryDate": "LocalDate",
  "descriptionOfGoods": "String",
  "termsAndConditions": "String"
}
```

**Backend Processing Logic:**
```
1. Validate Client & Facility
2. Check Facility ACTIVE & sufficient limit
3. Generate LC Number (LC/YYYY/XXXX format)
4. Create LC Entity (status: DRAFT)
5. Trigger Sanctions Screening for:
   ├─ Applicant
   └─ Beneficiary
6. Persist LC record
7. Log audit entry
8. Return success (201)
```

**Key Validations:**
- ✅ Amount > 0
- ✅ Amount ≤ available facility limit
- ✅ expiryDate > issueDate
- ✅ Non-empty party names
- ✅ Facility ACTIVE status

---

#### **Feature LC-002: Submit/Update Letter of Credit Status**

| Aspect | Details |
|--------|---------|
| **Feature ID** | LC-002 |
| **Endpoint** | `PUT /lcs/{id}/status` |
| **Status** | ✅ Implemented |

**Status Lifecycle:**

```
┌──────────┐
│  DRAFT   │ ← Initial state
└────┬─────┘
     │ submit()
     ↓
┌──────────┐
│ IN_REVIEW│ ← Awaiting approval
└────┬─────┘
     │
     ├─ approve() → ┌──────────┐
     │              │APPROVED  │
     │              └────┬─────┘
     │                   │ activate()
     │                   ↓
     │              ┌────────┐
     │              │ ACTIVE │ ← Live LC
     │              └────┬───┘
     │                   │
     │              ┌────┴────────┐
     │              │             │
     │         draw()         expire()
     │              │             │
     │              ↓             ↓
     │         ┌──────┐     ┌────────┐
     │         │DRAWN │     │EXPIRED │
     │         └──────┘     └────────┘
     │
     └─ reject() → ┌──────────┐
                    │ REJECTED │
                    └──────────┘
```

**Role-Based Transitions:**

| User Role | Allowed Transitions |
|-----------|-------------------|
| CLIENT | DRAFT → IN_REVIEW |
| OPERATIONS | IN_REVIEW → APPROVED / REJECTED |
| ADMIN | Any valid transition |
| COMPLIANCE | IN_REVIEW → BLOCKED (if flagged) |

---

#### **Feature LC-003: Letter of Credit Amendment**

| Aspect | Details |
|--------|---------|
| **Feature ID** | LC-003 |
| **Endpoints** | `POST /lcs/{id}/amendments` (Request)<br/>`PUT /lcs/amendments/{amendmentId}` (Process) |
| **Status** | ✅ Implemented |

**Amendment Request Flow:**
```
User requests amendment
    ↓
Validate LC state (APPROVED/ACTIVE)
    ↓
Check no pending amendment
    ↓
Create LCAmendment (status: PENDING_APPROVAL)
    ↓
Notify Operations
    ↓
Response: Amendment created
```

**Amendment Processing:**
```
Fetch Amendment
    ↓
Validate processor role
    ↓
If APPROVED:
  ├─ Update LC fields (amount/expiry)
  ├─ Adjust facility utilization
  └─ Set LC → AMENDED
    ↓
If REJECTED:
  └─ Mark amendment rejected
    ↓
Notify requestor
```

**API Example:**
```json
POST /lcs/{lcId}/amendments
{
  "newAmount": "2000000.00",
  "newExpiryDate": "2027-12-31",
  "justification": "Increased purchase order from buyer"
}

Response (201):
{
  "amendmentId": 3001,
  "lcId": 1501,
  "status": "PENDING_APPROVAL",
  "originalAmount": "1000000.00",
  "newAmount": "2000000.00",
  "createdAt": "2026-07-03T15:45:00Z"
}
```

---

#### **Feature LC-004: Letter of Credit Drawing (Documentary Presentation)**

| Aspect | Details |
|--------|---------|
| **Feature ID** | LC-004 |
| **Endpoints** | `POST /lcs/{id}/drawings` (Present)<br/>`PUT /lcs/drawings/{drawingId}` (Process) |
| **Status** | ✅ Implemented |

**Drawing Presentation:**
```
Beneficiary presents drawing
    ↓
Validate LC ACTIVE
    ↓
Check drawing amount ≤ LC balance
    ↓
Validate documents
    ↓
Create LCDrawing (status: PENDING_REVIEW)
    ↓
Notify Operations
```

**Drawing Processing:**
```
Review documents
    ↓
├─ APPROVED → Move to PAID
├─ DISCREPANT → Notify beneficiary
└─ REJECTED → Close drawing
    ↓
If PAID:
  ├─ Deduct from LC balance
  ├─ Update facility utilization
  └─ Update LC → DRAWN (if fully utilized)
    ↓
Persist changes
```

**Drawing Status Transitions:**

| Status | Meaning | Next State |
|--------|---------|-----------|
| PENDING_REVIEW | Awaiting document review | APPROVED/DISCREPANT/REJECTED |
| DISCREPANT | Issues found in documents | Resubmit or REJECTED |
| APPROVED | Documents verified | PAID |
| REJECTED | Drawing rejected | CLOSED |
| PAID | Payment made | CLOSED |

---

#### **Feature LC-005: Letter of Credit Expiry, Closure & Lifecycle Completion**

| Aspect | Details |
|--------|---------|
| **Feature ID** | LC-005 |
| **Endpoint** | `PUT /lcs/{id}/close` (Manual)<br/>Scheduler (Auto Expiry) |
| **Status** | ✅ Implemented |

**Manual Closure:**
```
User initiates closure
    ↓
Validate LC state
    ↓
Check no outstanding obligations
    ↓
Update LC → CLOSED
    ↓
Release remaining facility limit
    ↓
Notify stakeholders
```

**Automatic Expiry (Scheduler):**
```
Daily 00:00 UTC
    ↓
Fetch LCs where expiryDate ≤ today
    ↓
Filter status = ACTIVE
    ↓
For each LC:
  ├─ Update status → EXPIRED
  ├─ Release facility limit
  └─ Create notification
    ↓
Log audit entry
```

---

### 3️⃣ Export Bills

#### **Feature BILL-001: Create Export Bill (Trade Bill Initiation)**

| Aspect | Details |
|--------|---------|
| **Feature ID** | BILL-001 |
| **Endpoint** | `POST /bills` |
| **Access Roles** | CLIENT, OPERATIONS, RELATIONSHIP_MANAGER |
| **Status** | ✅ Implemented |

**Input Fields:**
```java
POST /bills
{
  "clientId": Long,
  "billType": "Enum (DocumentaryCredit, DocumentaryCollection, CleanCollection)",
  "amount": BigDecimal,
  "currency": "String",
  "draweeName": "String",
  "drawerName": "String",
  "billDate": "LocalDate",
  "dueDate": "LocalDate",
  "lcReference": "String (optional)",
  "goodsDescription": "String",
  "shippingDetails": "String"
}
```

**Processing Logic:**
```
1. Validate client exists
2. If LC reference:
   ├─ Fetch LC
   └─ Validate LC ACTIVE
3. Validate amounts & dates
4. Create ExportBill (status: INITIATED)
5. Generate bill reference
6. Trigger sanctions screening
   ├─ Drawer
   └─ Drawee
7. Log audit entry
8. Return 201
```

---

#### **Feature BILL-002: Collection Instruction (Trade Collection Processing)**

| Aspect | Details |
|--------|---------|
| **Feature ID** | BILL-002 |
| **Endpoints** | `POST /bills/{id}/collections` (Create)<br/>`PUT /bills/collections/{instructionId}` (Update) |
| **Status** | ✅ Implemented |

**Collection Instruction Types:**

| Type | Full Form | Description |
|------|-----------|------------|
| DAP | Documents Against Payment | Payment must be made before documents released |
| DP | Documents Against Acceptance | Bill accepted, documents released, payment later |
| DA | Documents Against Acceptance | Bank accepts bill, then documents released |

**Lifecycle:**
```
PENDING → SENT → ACKNOWLEDGED_BY_BANK → SETTLED
                                         ↓
                                   ExportBill → PAID
```

**Collection API:**
```json
POST /bills/{billId}/collections
{
  "instructionType": "DAP",
  "collectionBank": "Chase Bank",
  "remarks": "Standard collection terms"
}

Response (201):
{
  "instructionId": 4001,
  "billId": 2001,
  "instructionReference": "COL/2026/0001",
  "status": "PENDING",
  "createdAt": "2026-07-03T16:20:00Z"
}
```

---

#### **Feature BILL-003: Payment & Settlement Processing**

| Aspect | Details |
|--------|---------|
| **Feature ID** | BILL-003 |
| **Endpoints** | `POST /bills/{id}/payments` (Record)<br/>`GET /bills/{id}/payments` (Retrieve) |
| **Status** | ✅ Implemented |

**Payment Recording:**
```
Payment received from drawee
    ↓
Validate bill exists & in collection
    ↓
Check amount ≤ outstanding
    ↓
Create payment record
    ↓
Deduct from outstanding
    ↓
If full payment:
  └─ Update bill → PAID
    ↓
If partial:
  └─ Update bill → PARTIALLY_PAID
    ↓
Update collection instruction
    ↓
Notify stakeholders
```

**Payment API:**
```json
POST /bills/{billId}/payments
{
  "paymentAmount": "500000.00",
  "paymentDate": "2026-07-03",
  "paymentReference": "PYMNT/2026/0001",
  "settlementType": "FULL"
}

Response (201):
{
  "paymentId": 5001,
  "billId": 2001,
  "amount": "500000.00",
  "status": "SETTLED",
  "billStatus": "PAID",
  "createdAt": "2026-07-03T17:00:00Z"
}
```

---

#### **Feature BILL-004: Overdue, Dishonour & Return Handling**

| Aspect | Details |
|--------|---------|
| **Feature ID** | BILL-004 |
| **Endpoint** | `PUT /bills/{id}/status` |
| **Status** | ✅ Implemented |

**Exception Status Triggers:**

| Status | Trigger | Action |
|--------|---------|--------|
| OVERDUE | dueDate < today ∧ unpaid | Auto-mark daily |
| DISHONOURED | Payment refused | Manual mark |
| RETURNED | Bill returned by bank | Manual mark |

**Overdue Detection (Scheduler):**
```
Daily at 00:00 UTC
    ↓
Check bills where:
  ├─ dueDate < today
  └─ status ≠ PAID
    ↓
For each:
  ├─ Update status → OVERDUE
  └─ Notify client/RM
    ↓
Log audit
```

---

## Compliance & Risk Management

### 🔒 CMP-001: Sanctions Screening Engine

| Aspect | Details |
|--------|---------|
| **Feature ID** | CMP-001 |
| **Module** | Compliance |
| **Trigger** | Auto-triggered on entity creation |
| **Status** | ✅ Implemented |

**Screening Trigger Points:**
- ✅ Bank Guarantee creation
- ✅ Letter of Credit creation
- ✅ Export Bill creation
- ✅ Corporate Client onboarding
- ✅ Beneficiary/Counterparty capture

**Screening Algorithm:**
```
1. Capture entity name
   └─ Normalize (uppercase, remove special chars)
   
2. Load screening rules
   └─ Keywords/patterns
   
3. Matching:
   ├─ Exact match
   ├─ Partial match
   └─ Pattern match (regex)
   
4. Assign risk score
   └─ 0-100 scale
   
5. Decision:
   ├─ If score > threshold:
   │  ├─ status = FLAGGED
   │  ├─ Create compliance case
   │  └─ Block related transaction
   │
   └─ Else:
      └─ status = CLEARED
      
6. Persist screening result
7. Log audit entry
```

**Screening Result:**
```json
{
  "screeningId": 6001,
  "entityType": "BENEFICIARY",
  "entityName": "John Doe Inc.",
  "referenceId": 1001,
  "status": "CLEARED",
  "riskScore": 15,
  "matchedRules": [],
  "screenedAt": "2026-07-03T10:30:00Z"
}
```

**Status Meaning:**
| Status | Meaning | Action |
|--------|---------|--------|
| CLEARED | No sanctions match | Proceed normally |
| FLAGGED | Potential match found | Block transaction, review |
| UNDER_REVIEW | Manual review in progress | Hold transaction |

---

### 🔍 CMP-002: Compliance Case Resolution

| Aspect | Details |
|--------|---------|
| **Feature ID** | CMP-002 |
| **Endpoint** | `PUT /compliance/cases/{caseId}/resolve` |
| **Access Roles** | COMPLIANCE, ADMIN |
| **Status** | ✅ Implemented |

**Case Investigation Flow:**
```
Flagged Screening Case Created
    ↓
Assign to compliance officer
    ↓
Officer reviews:
  ├─ Entity details
  ├─ Matched rules
  └─ Risk indicators
    ↓
Decision:
  ├─ CLEAR → Allow transaction
  ├─ BLOCK → Reject permanently
  └─ ESCALATE → Higher authority
    ↓
Update case status
    ↓
Release/maintain compliance hold
    ↓
Notify stakeholders
```

**Case Resolution API:**
```json
PUT /compliance/cases/{caseId}/resolve
{
  "decision": "RESOLVED_CLEARED",
  "notes": "Manual verification completed, entity verified legitimate",
  "resolvedBy": "compliance_officer_123"
}

Response (200):
{
  "caseId": 7001,
  "status": "RESOLVED_CLEARED",
  "screeningStatus": "CLEARED",
  "complianceHoldReleased": true,
  "resolvedAt": "2026-07-03T14:00:00Z"
}
```

**Compliance Hold Impact:**
```
├─ IF case = FLAGGED:
│  ├─ Prevent BG submission
│  ├─ Prevent LC approval
│  └─ Prevent Bill processing
│
└─ IF case = RESOLVED_CLEARED:
   └─ Allow all operations
```

---

## System Services

### 🔔 NOTIF-001 & NOTIF-002: Notification Engine

| Aspect | Details |
|--------|---------|
| **Feature IDs** | NOTIF-001, NOTIF-002 |
| **Endpoints** | `GET /notifications`<br/>`PUT /notifications/{id}/read`<br/>`PUT /notifications/{id}/dismiss` |
| **Status** | ✅ Implemented |

**Notification Categories:**

| Category | Examples |
|----------|----------|
| LC | LC created, submitted, approved, expired |
| BANK_GUARANTEE | BG created, claimed, discharged |
| EXPORT_BILL | Bill created, overdue, dishonoured, paid |
| COMPLIANCE | Sanctions match, case flagged, cleared |
| FACILITY | Limit approached, exceeded |
| ALERT | System warnings, maintenance, errors |

**Notification Lifecycle:**
```
Event Triggered
    ↓
Create notification
    ├─ message
    ├─ category
    ├─ reference_id
    └─ status = UNREAD
    ↓
Persist in DB
    ↓
Push to user (real-time)
    ↓
User actions:
    ├─ Mark as READ
    └─ Dismiss
```

**Notification API:**
```json
GET /notifications
Query Params:
  - status: UNREAD | READ | DISMISSED
  - category: LC | BG | EXPORT_BILL | COMPLIANCE
  - limit: 20
  - offset: 0

Response (200):
{
  "data": [
    {
      "notificationId": 8001,
      "message": "Your LC-2026-0001 has been approved",
      "category": "LC",
      "referenceId": 1501,
      "status": "UNREAD",
      "createdAt": "2026-07-03T11:30:00Z"
    }
  ],
  "unreadCount": 5,
  "totalCount": 47
}
```

**Mark as Read:**
```json
PUT /notifications/{notificationId}/read
Response (200):
{
  "notificationId": 8001,
  "status": "READ",
  "updatedAt": "2026-07-03T11:35:00Z"
}
```

---

### 📋 AUD-001: Audit Logging & Activity Tracking

| Aspect | Details |
|--------|---------|
| **Feature ID** | AUD-001 |
| **Endpoint** | `GET /audit-logs` |
| **Access** | ADMIN, COMPLIANCE only |
| **Status** | ✅ Implemented |

**Audit Log Events:**

| Event | Module | Description |
|-------|--------|------------|
| LOGIN | AUTH | User login/logout |
| CREATE_BG | BG | Bank Guarantee created |
| SUBMIT_BG | BG | BG submitted for approval |
| APPROVE_BG | BG | BG approved |
| CLAIM_BG | BG | Claim filed on BG |
| CREATE_LC | LC | Letter of Credit created |
| AMEND_LC | LC | LC amendment requested |
| DRAW_LC | LC | Drawing presented |
| SCREENING | COMPLIANCE | Sanctions screening executed |
| RESOLVE_CASE | COMPLIANCE | Compliance case resolved |
| PAYMENT | BILL | Payment recorded |

**Audit Log Structure:**
```json
{
  "auditLogId": 9001,
  "userId": 100,
  "action": "CREATE_BG",
  "module": "BANK_GUARANTEE",
  "entityId": 1001,
  "entityType": "BG",
  "description": "Bank Guarantee BG/2026/0001 created",
  "timestamp": "2026-07-03T10:30:00Z",
  "ipAddress": "192.168.1.100",
  "status": "SUCCESS",
  "changes": {
    "bgNumber": "BG/2026/0001",
    "status": "DRAFT",
    "amount": "1000000.00"
  }
}
```

**Audit Query API:**
```json
GET /audit-logs?userId=100&module=BANK_GUARANTEE&dateFrom=2026-07-01&dateTo=2026-07-03

Response (200):
{
  "data": [ /* audit logs */ ],
  "pagination": {
    "limit": 20,
    "offset": 0,
    "total": 156
  }
}
```

**Key Properties:**
- ✅ Immutable logging (no updates)
- ✅ Comprehensive tracking
- ✅ Regulatory compliance ready
- ✅ Role-based access control

---

## Analytics & Reporting

### 📊 ANLYT-001: Trade Analytics Dashboard

| Aspect | Details |
|--------|---------|
| **Feature ID** | ANLYT-001 |
| **Endpoints** | `GET /analytics/summary`<br/>`GET /analytics/details` |
| **Status** | ✅ Implemented |

**Dashboard Metrics:**

| Metric | Calculation | Use Case |
|--------|------------|----------|
| **Total Exposure** | LC_Amount + BG_Amount + Bill_Outstanding | Overall risk assessment |
| **Facility Utilization** | (Used_Limit / Total_Limit) × 100 | Capacity planning |
| **Active Transactions** | Count(status = ACTIVE) | Volume metrics |
| **Overdue Amount** | Sum(past due bills) | Risk monitoring |
| **Product Mix** | Count by type (LC/BG/Bill) | Portfolio analysis |

**Analytics API:**
```json
GET /analytics/summary?clientId=101&dateFrom=2026-01-01&dateTo=2026-07-03

Response (200):
{
  "totalExposure": "50000000.00",
  "facilitiesCount": 3,
  "facilityUtilization": 72.5,
  "activeTransactions": 15,
  "productBreakdown": {
    "letterOfCredit": 8,
    "bankGuarantee": 5,
    "exportBill": 2
  },
  "statusBreakdown": {
    "draft": 2,
    "active": 10,
    "closed": 3
  },
  "overdueAmount": "500000.00",
  "lastUpdated": "2026-07-03T18:00:00Z"
}
```

**Dashboard Elements:**
- 📈 Charts: LC vs BG vs Bills (pie chart)
- 📊 Gauges: Facility utilization percentage
- 📑 Cards: Total exposure, active count, overdue alerts
- 📉 Trends: Historical data by date range

---

### 📄 RPT-001: Trade Reporting & Regulatory Reports

| Aspect | Details |
|--------|---------|
| **Feature ID** | RPT-001 |
| **Endpoints** | `POST /reports/generate`<br/>`GET /reports/{reportId}` |
| **Formats** | PDF, EXCEL, CSV |
| **Status** | ✅ Implemented |

**Report Types:**

| Report Type | Scope | Content |
|------------|-------|---------|
| **Client Summary** | Single client | All instruments, exposure, facility usage |
| **Product Report** | By type (LC/BG/Bill) | Volume, status, outstanding amounts |
| **Branch Report** | By branch | Portfolio metrics, exposure breakdown |
| **Period Report** | Date range | Trends, new business, closures |
| **Compliance Report** | Screening results | Flagged cases, resolutions |
| **Overdue Report** | Outstanding bills | Aging analysis, recovery status |

**Report Generation API:**
```json
POST /reports/generate
{
  "reportScope": "CLIENT",
  "reportType": "SUMMARY",
  "clientId": 101,
  "dateFrom": "2026-01-01",
  "dateTo": "2026-07-03",
  "format": "PDF"
}

Response (202 Accepted):
{
  "reportId": 10001,
  "status": "GENERATING",
  "requestedAt": "2026-07-03T18:15:00Z",
  "estimatedCompletion": "2026-07-03T18:17:00Z"
}
```

**Report Download:**
```json
GET /reports/{reportId}

Response (200):
Content-Type: application/pdf
Content-Disposition: attachment; filename="TradeVault_ClientReport_2026_07_03.pdf"
[Binary PDF content]
```

**Scheduled Report Generation:**
- ✅ Daily: Overdue alerts, pending approvals
- ✅ Weekly: Portfolio summary, compliance status
- ✅ Monthly: Regulatory reports, management dashboard
- ✅ On-demand: Custom reports via API

---

## Architecture & API Design

### 🏗️ Request/Response Pattern

**Standard Success Response (2xx):**
```json
{
  "success": true,
  "data": { /* entity data */ },
  "message": "Operation completed successfully",
  "timestamp": "2026-07-03T10:30:00Z"
}
```

**Paginated Response (2xx):**
```json
{
  "success": true,
  "data": [ /* array of entities */ ],
  "pagination": {
    "currentPage": 1,
    "pageSize": 20,
    "totalElements": 156,
    "totalPages": 8
  },
  "timestamp": "2026-07-03T10:30:00Z"
}
```

**Error Response (4xx/5xx):**
```json
{
  "success": false,
  "error": "ERROR_CODE",
  "message": "Human-readable error message",
  "details": {
    "field": "error details"
  },
  "timestamp": "2026-07-03T10:30:00Z"
}
```

### 🔐 Security & Authentication

**JWT Token Structure:**
```
Header.Payload.Signature

Payload Contains:
{
  "userId": Long,
  "email": "user@example.com",
  "roles": ["CLIENT", "RELATIONSHIP_MANAGER"],
  "iat": 1625000000,
  "exp": 1625086400
}
```

**Required Headers:**
```
Authorization: Bearer <jwt_token>
Content-Type: application/json
```

**Role-Based Access Control:**

| Endpoint | GET | POST | PUT | DELETE |
|----------|-----|------|-----|--------|
| /bgs | CLIENT, RM, OPS | CLIENT, RM | OPS, ADMIN | ADMIN |
| /lcs | CLIENT, RM, OPS | CLIENT, RM | OPS, ADMIN | ADMIN |
| /bills | CLIENT, OPS, RM | CLIENT, OPS | OPS, ADMIN | ADMIN |
| /compliance/* | COMPLIANCE, ADMIN | - | COMPLIANCE, ADMIN | - |
| /audit-logs | ADMIN, COMPLIANCE | - | - | - |
| /reports/* | ADMIN, RM | ADMIN | - | ADMIN |

### 📊 Entity Relationship Diagram

```
┌──────────────────┐
│ CorporateClient  │
└────────┬─────────┘
         │ 1
         │
         ├─────── M ─────── ┌──────────────────┐
         │                  │  CreditFacility  │
         │                  └────┬─────────────┘
         │                       │ 1
         │                       │
         │          ┌────────────┼────────────┐
         │          │            │            │
         │      M   │        M   │        M   │
         │          │            │            │
         │    ┌─────▼──┐   ┌────▼──┐   ┌────▼───┐
         │    │   BG   │   │  LC   │   │ Bill   │
         │    └─┬──────┘   └───┬───┘   └────┬───┘
         │      │              │             │
         │      │ 1        1   │    1    1   │
         │      │              │             │
         │  ┌───▼───────┬───────▼───────┬───▼────┐
         │  │BGClaim    │LC Amendment   │Payment │
         │  │BGClaim    │LCDrawing      │Collect │
         │  └───────────┴───────────────┴────────┘
         │
         ├────── M ────── ┌────────────────────┐
         │                │ SanctionsScreening │
         │                └────────────────────┘
         │
         └────── M ────── ┌────────────────────┐
                          │ ComplianceCase     │
                          └────────────────────┘
```

---

## Developer Guide

### 🚀 Getting Started

**Prerequisites:**
- Java 21 JDK
- Maven 3.9+
- MySQL 8.0+
- Git

**Clone & Setup:**
```bash
# Clone repository
git clone https://github.com/yourorg/tradevault-backend.git
cd tradevault-backend

# Install dependencies
mvn clean install

# Build project
mvn clean package

# Run application
java -jar target/backend-1.0.0.jar
```

**Application Runs On:**
```
http://localhost:8080
API Docs: http://localhost:8080/swagger-ui.html
```

### 📁 Project Structure

```
src/
├── main/
│   ├── java/
│   │   └── com/tradevault/
│   │       ├── TradeVaultApplication.java (Main entry)
│   │       ├── config/                   (Config classes)
│   │       ├── controller/               (REST endpoints)
│   │       ├── dto/                      (Data transfer objects)
│   │       ├── entity/                   (JPA entities)
│   │       ├── exception/                (Custom exceptions)
│   │       ├── repository/               (Data access)
│   │       ├── security/                 (JWT, auth)
│   │       └── service/                  (Business logic)
│   └── resources/
│       ├── application.properties        (Config)
│       └── data.sql                      (Sample data)
└── test/
    └── java/
        └── com/tradevault/
            └── service/                  (Unit tests)
```

### 🔧 Key Configuration Files

**application.properties:**
```properties
# Database
spring.datasource.url=jdbc:mysql://localhost:3306/tradevault
spring.datasource.username=root
spring.datasource.password=password
spring.jpa.hibernate.ddl-auto=update

# JWT
app.jwt.secret=your_secret_key_here
app.jwt.expiration=86400000

# Server
server.port=8080
server.servlet.context-path=/api/v1

# Logging
logging.level.root=INFO
logging.level.com.tradevault=DEBUG
```

### 💾 Database Schema Overview

**Key Tables:**

| Table | Purpose | Key Columns |
|-------|---------|-----------|
| bank_guarantees | Store BG records | id, client_id, facility_id, amount, status |
| letters_of_credit | Store LC records | id, client_id, facility_id, lc_type, status |
| export_bills | Store bill records | id, client_id, amount, due_date, status |
| credit_facilities | Client credit limits | id, client_id, total_limit, used_limit, status |
| sanctions_screenings | Compliance results | id, entity_type, entity_name, status, risk_score |
| compliance_cases | Investigation records | id, screening_id, status, resolved_at |
| notifications | User alerts | id, user_id, message, category, status |
| audit_logs | Activity tracking | id, user_id, action, module, entity_id, timestamp |

### 🧪 Testing Strategy

**Unit Tests:**
```bash
mvn test
```

**Integration Tests:**
```bash
mvn verify
```

**Test Coverage:**
- ✅ Service layer: 90%+
- ✅ Controller layer: 85%+
- ✅ Repository layer: 95%+

**Example Test:**
```java
@SpringBootTest
public class BankGuaranteeServiceTest {
  
  @Autowired
  private BankGuaranteeService bgService;
  
  @Test
  public void testCreateBankGuaranteeDraft() {
    // Arrange
    CreateBGRequest request = new CreateBGRequest();
    request.setClientId(101L);
    request.setAmount(BigDecimal.valueOf(1000000));
    
    // Act
    BankGuaranteeDTO result = bgService.createBGDraft(request);
    
    // Assert
    assertNotNull(result.getBgId());
    assertEquals("DRAFT", result.getStatus());
  }
}
```

### 📈 Performance Optimization

**Database Indexing:**
```sql
-- Frequently queried columns
CREATE INDEX idx_bg_client ON bank_guarantees(client_id);
CREATE INDEX idx_bg_facility ON bank_guarantees(facility_id);
CREATE INDEX idx_bg_status ON bank_guarantees(status);
CREATE INDEX idx_lc_client ON letters_of_credit(client_id);
CREATE INDEX idx_audit_user ON audit_logs(user_id, created_at);
```

**Query Optimization:**
- ✅ Use pagination for large result sets
- ✅ Implement lazy loading for associations
- ✅ Cache frequently accessed data (Redis)
- ✅ Use batch processing for bulk operations

**Caching Strategy:**
```java
@Cacheable("facilities")
public List<CreditFacility> getClientFacilities(Long clientId) {
  // Fetch from DB only on cache miss
}

@CacheEvict("facilities")
public void updateFacility(CreditFacility facility) {
  // Invalidate cache on update
}
```

### 🔄 Scheduler Jobs

**Scheduled Tasks:**

| Job | Frequency | Function |
|-----|-----------|----------|
| Overdue Detection | Daily 00:00 | Mark bills as OVERDUE |
| LC Expiry Check | Daily 01:00 | Auto-expire LCs |
| Expiry Alerts | Daily 06:00 | Send reminders (7 days) |
| Compliance Review | Every 6 hours | Pending case notifications |
| Report Generation | Daily 23:00 | Generate daily reports |

**Example Scheduler:**
```java
@Component
@EnableScheduling
public class TradeScheduler {
  
  @Scheduled(cron = "0 0 * * * ?") // Daily at midnight
  public void detectOverdueBills() {
    billService.markOverdueBills();
  }
  
  @Scheduled(cron = "0 0 1 * * ?") // Daily at 1 AM
  public void expireLettersOfCredit() {
    lcService.expireExpiredLCs();
  }
}
```

### 🛠️ Common Development Tasks

**Adding a New API Endpoint:**

1. Create DTO:
```java
public class CreateBGRequest {
  @NotNull private Long clientId;
  @NotNull private BigDecimal amount;
  // ... getters/setters
}
```

2. Create Controller Method:
```java
@PostMapping("/bgs")
@PreAuthorize("hasAnyRole('CLIENT','RELATIONSHIP_MANAGER')")
public ResponseEntity<?> createBG(@RequestBody CreateBGRequest req) {
  BankGuaranteeDTO result = bgService.createBGDraft(req);
  return ResponseEntity.status(201).body(result);
}
```

3. Implement Service Logic:
```java
public BankGuaranteeDTO createBGDraft(CreateBGRequest req) {
  // Validation
  // Database operations
  // Trigger events
  // Return result
}
```

4. Add Repository Method:
```java
public interface BankGuaranteeRepository extends JpaRepository<BankGuarantee, Long> {
  Optional<BankGuarantee> findByClientIdAndStatus(Long clientId, String status);
}
```

---

## 🎯 Key Takeaways & Best Practices

### ✅ Implementation Checklist

- [x] **Authentication & Authorization:** JWT-based, role-driven access
- [x] **Data Validation:** Comprehensive input validation at DTO level
- [x] **Error Handling:** Structured error responses with error codes
- [x] **Audit Logging:** Complete activity tracking for compliance
- [x] **Sanctions Screening:** Real-time compliance checks
- [x] **Transaction Management:** @Transactional for consistency
- [x] **Async Processing:** Event-driven notifications (future: Kafka)
- [x] **Pagination:** All list endpoints support pagination
- [x] **Caching:** Strategic caching for performance
- [x] **API Documentation:** OpenAPI/Swagger integration

### 🔑 Architectural Principles

1. **Separation of Concerns:** Clean layering (Controller → Service → Repository)
2. **DRY (Don't Repeat Yourself):** Reusable utilities, base classes
3. **SOLID Principles:** Single responsibility, open/closed, Liskov substitution
4. **Immutability:** Audit logs and compliance records are immutable
5. **Fail-Safe Design:** Logging failures don't block main transactions
6. **Role-Based Access:** Granular permission control
7. **State Machine:** Strict lifecycle management for entities

### 📚 Code Quality Standards

- **Code Coverage:** Minimum 85% (Target: 90%+)
- **Sonar Compliance:** No critical/blocker issues
- **Documentation:** JavaDoc for public APIs
- **Naming:** Clear, intention-revealing names
- **Error Handling:** Proper exception hierarchy
- **Performance:** O(log n) queries, caching strategy

### 🚀 Future Enhancements

1. **Microservices:** Decompose into LC, BG, Bill services
2. **Message Queue:** Kafka for async event processing
3. **Machine Learning:** Predictive analytics, risk scoring
4. **Mobile App:** iOS/Android client
5. **External APIs:** Bank integration, OFAC list API
6. **Workflow Engine:** Advanced approval workflows
7. **Real-time Streaming:** WebSocket notifications
8. **Multi-tenancy:** Support multiple bank instances

---

## 📞 Support & Resources

**Documentation Links:**
- API Docs: `/swagger-ui.html`
- Architecture: `ARCHITECTURE.md`
- Database: `Table_Flow.md`
- Features: `FullDoc.md`

**Common Issues:**

| Issue | Solution |
|-------|----------|
| 401 Unauthorized | Verify JWT token in Authorization header |
| 403 Forbidden | Check user role permissions |
| 400 Bad Request | Validate input data against DTO constraints |
| 500 Server Error | Check application logs, verify DB connection |
| Database Lock | Ensure @Transactional is properly scoped |

