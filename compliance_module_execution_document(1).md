# TradeVault — Compliance & Watchlist Registry Module
## Complete Technical Execution Document for Banking Solution Architects

---

# SECTION 1: MODULE OVERVIEW

The TradeVault **Compliance & Watchlist Registry Module** is a real-time, automated sanctions screening and case management system that enforces financial crime prevention across all trade instruments.

**What it does:**
- Automatically screens every trade party (drawer, drawee, applicant, beneficiary) against OFAC, UN, and EU watchlists at the moment a trade instrument is created.
- If a high-risk name match is detected (score ≥ 80%), it automatically places a **COMPLIANCE_HOLD** on the transaction and raises a **ComplianceCase** for human review.
- Compliance Officers can then investigate and either **Clear**, **Block**, or **Escalate** the case.

---

# SECTION 2: FOLDER STRUCTURE

```
TradeVault/
│
├── FRONTEND (React + TypeScript)
│   └── Sample/src/
│       ├── pages/
│       │   └── ComplianceCases.tsx          ← Main compliance page (cases + screening history)
│       │
│       ├── components/
│       │   └── ComplianceHoldPanel.tsx      ← Warning banner shown when a transaction is blocked
│       │
│       ├── api/
│       │   ├── index.ts                     ← complianceApi.getCases(), complianceApi.resolveCase()
│       │   └── axios.ts                     ← Central Axios instance with request interceptor
│       │
│       ├── context/
│       │   └── AuthContext.tsx              ← useAuth() hook → user.role access control
│       │
│       └── types.ts                         ← ComplianceCase, SanctionsScreening, Enums
│
├── BACKEND (Spring Boot + Java)
│   └── backend/src/main/java/com/tradevault/
│       ├── controller/
│       │   └── ComplianceController.java    ← REST endpoints for /compliance/**
│       │
│       ├── service/
│       │   ├── SanctionsScreeningService.java       ← Interface
│       │   └── SanctionsScreeningServiceImpl.java   ← Full compliance business logic engine
│       │
│       ├── repository/
│       │   ├── ComplianceCaseRepository.java         ← JPA repository for compliance_cases table
│       │   └── SanctionsScreeningRepository.java     ← JPA repository for sanctions_screenings table
│       │
│       ├── entity/
│       │   ├── ComplianceCase.java          ← compliance_cases table entity
│       │   ├── SanctionsScreening.java      ← sanctions_screenings table entity
│       │   └── enums/
│       │       ├── ComplianceCaseStatus.java          ← OPEN, ESCALATED, RESOLVED_CLEARED, RESOLVED_BLOCKED
│       │       └── SanctionsScreeningStatus.java      ← CLEARED, FLAGGED, UNDER_REVIEW
│       │
│       └── config/
│           ├── SecurityConfig.java          ← @PreAuthorize("hasAnyRole('COMPLIANCE','ADMIN')")
│           └── JwtAuthenticationFilter.java ← Validates JWT before every request
│
└── DATABASE (MySQL)
    ├── sanctions_screenings   ← Every screening result record
    └── compliance_cases       ← Every compliance case (linked to screening)
```

---

# SECTION 3: DATABASE SCHEMA

## Table 1: `sanctions_screenings`
```
┌─────────────────────────────────────────────────────────────────────────────────┐
│ Column             │ Type           │ Description                               │
├─────────────────────────────────────────────────────────────────────────────────┤
│ id                 │ BIGINT (PK)    │ Auto-increment primary key                │
│ entity_name        │ VARCHAR(150)   │ Name of screened party (e.g. "IRAN CORP") │
│ entity_type        │ VARCHAR(50)    │ DRAWER / DRAWEE / APPLICANT / BENEFICIARY │
│ entity_country     │ VARCHAR(100)   │ Country of the entity                     │
│ transaction_type   │ VARCHAR(50)    │ LC / BG / EXPORT_BILL / COLLECTION        │
│ transaction_id     │ VARCHAR(50)    │ Bill number / LC number (e.g. EXP-BILL-01)│
│ match_score        │ DECIMAL(5,2)   │ 0.00 – 100.00 risk percentage score       │
│ watchlist_source   │ VARCHAR(100)   │ OFAC_SDN / EU_WATCHLIST / N/A             │
│ status             │ VARCHAR(30)    │ CLEARED / FLAGGED / UNDER_REVIEW          │
│ screened_at        │ DATETIME       │ Timestamp of screening (auto-set)         │
│ compliance_notes   │ TEXT           │ Explanation / screening result details    │
└─────────────────────────────────────────────────────────────────────────────────┘
```

## Table 2: `compliance_cases`
```
┌─────────────────────────────────────────────────────────────────────────────────┐
│ Column             │ Type           │ Description                               │
├─────────────────────────────────────────────────────────────────────────────────┤
│ id                 │ BIGINT (PK)    │ Auto-increment primary key                │
│ screening_id       │ BIGINT (FK)    │ → sanctions_screenings.id (OneToOne)      │
│ case_status        │ VARCHAR(30)    │ OPEN / UNDER_INVESTIGATION / ESCALATED /  │
│                    │                │ RESOLVED_CLEARED / RESOLVED_BLOCKED        │
│ assigned_officer_id│ BIGINT         │ User.id of assigned compliance officer    │
│ assigned_to        │ VARCHAR(50)    │ Username of the assigned investigator     │
│ opened_date        │ DATETIME       │ When case was opened                      │
│ closed_date        │ DATETIME       │ When case was resolved (null if open)     │
│ resolution_notes   │ TEXT           │ Officer's written investigation findings  │
│ created_at         │ DATETIME       │ Record creation timestamp                 │
│ updated_at         │ DATETIME       │ Last updated timestamp                    │
└─────────────────────────────────────────────────────────────────────────────────┘
```

**Relationship:**
```
sanctions_screenings (1) ──────── (1) compliance_cases
                                       │
                    Only created when status = FLAGGED
```

---

# SECTION 4: SANCTIONS SCREENING — HOW IT IS TRIGGERED

> **Important:** Sanctions screening is NOT triggered manually from the Compliance UI.  
> It is triggered **automatically** by the service layer whenever a trade instrument is created.

## Trigger Points Map
```
User creates Export Bill  →  ExportBillServiceImpl.createBill()
                              ↓
                         screenEntity(drawerName, "DRAWER",  "EXPORT_BILL", billNumber)
                         screenEntity(draweeName, "DRAWEE",  "EXPORT_BILL", billNumber)

User creates Collection   →  ExportBillServiceImpl.createInstruction()
Instruction                   ↓
                         screenEntity(draweeName, "DRAWEE", "COLLECTION", instructionRef)

User creates LC           →  LetterOfCreditServiceImpl.createLC()
                              ↓
                         screenEntity(applicantName,   "APPLICANT",   "LC", lcNumber)
                         screenEntity(beneficiaryName, "BENEFICIARY", "LC", lcNumber)

User creates BG           →  BankGuaranteeServiceImpl.createBG()
                              ↓
                         screenEntity(applicantName,   "APPLICANT", "BG", bgNumber)
                         screenEntity(beneficiaryName, "BENEFICIARY","BG", bgNumber)
```

## Screening Algorithm in `SanctionsScreeningServiceImpl.screenEntity()`:
```
Given entityName = "IRAN STEEL CORP"
  ↓
Normalize: entityName.toUpperCase().trim() → "IRAN STEEL CORP"
  ↓
Check:
  Contains "SYRIA" OR "SUDAN" OR "IRAN"?  → YES → score = 89.50, source = OFAC_SDN, status = FLAGGED
  Contains "SHANGHAI" OR "TOKYO"?         → YES → score = 12.00, source = EU_WATCHLIST, status = CLEARED
  No match?                               →        score = 0.00,  source = N/A,          status = CLEARED
  ↓
Save SanctionsScreening to sanctions_screenings table
  ↓
If FLAGGED:
  → Create ComplianceCase (status = OPEN, assignedTo = "compliance")
  → Broadcast notification to all COMPLIANCE users
```

---

# SECTION 5: FULL SEQUENCE DIAGRAM — PAGE LOAD

```
User navigates to /compliance
         │
         ▼
App.tsx: ProtectedRoute allowedRoles={['COMPLIANCE','ADMIN']}
         │ Checks useAuth().user.role
         │ If not COMPLIANCE or ADMIN → redirects to /
         ▼
ComplianceCases.tsx mounts
         │
         ├── useAuth() → reads user from AuthContext (token + role)
         │
         ├── useState() hooks initialize:
         │    screenings = []
         │    cases = []
         │    loading = true
         │    resolving = false
         │    selectedCase = null
         │    screenPage = 0
         │    screenTotalPages = 0
         │    resolution = { notes: '', assignedTo: 'compliance' }
         │
         ▼
useEffect(() => { fetchData() }, [])  ← runs ONCE on mount
         │
         ▼
fetchData() called
         │
         ├── setLoading(true)
         │
         ├── PARALLEL FETCH (Promise.all alternative — sequential here):
         │    ├── fetchScreenings(0)
         │    │    └── GET /compliance/screenings/paged?page=0&size=10
         │    └── GET /compliance/cases
         │
         ▼
React shows spinner (loading = true)
         │
         ▼ (API response arrives)
         │
         ├── setScreenings(body.content)
         ├── setScreenTotalPages(body.totalPages)
         ├── setCases(casesRes.data.data)
         └── setLoading(false)
         │
         ▼
React re-renders:
  → Screening history table populates (10 rows)
  → Compliance cases queue table populates
  → Investigator Workbench shows "Select a case..."
```

---

# SECTION 6: BUTTON CLICK TRACES

## 6.1 Button: "Refresh" (↺ Icon Top Right)

```
File:     ComplianceCases.tsx line 133
Element:  <button onClick={fetchData}>

User clicks ↺
    │
    ▼
fetchData() executes
    │
    ├── setLoading(true)    → RefreshCw icon gets animate-spin class
    │
    ├── fetchScreenings(0)  → GET /compliance/screenings/paged?page=0&size=10
    │
    └── api.get('/compliance/cases')
    │
    ▼
Response arrives
    │
    ├── setScreenings(updated data)
    ├── setCases(updated data)
    └── setLoading(false)   → animate-spin class removed
    │
    ▼
React re-renders both tables with fresh data
```

---

## 6.2 Button: "Investigate" (Shield Icon on Case Row)

```
File:     ComplianceCases.tsx line 179-184
Element:  <button onClick={() => setSelectedCase(item)}>

User clicks "Investigate" on case row
    │
    ▼
setSelectedCase(item)
    │
    No API call is made — only local state changes
    │
    ▼
React re-renders Investigator Workbench panel (right column)
    │
    ├── Renders case entity name header
    ├── Renders match score percentage
    ├── Renders watchlist source, entity type, assigned officer
    ├── Renders Resolution Notes textarea (empty, awaiting input)
    └── Shows 3 action buttons:
         ├── ✅ "Clear Entity"    → decision = 'RESOLVED_CLEARED'
         ├── 🚫 "Block Entity"   → decision = 'RESOLVED_BLOCKED'
         └── ⬆ "Escalate Case"  → decision = 'ESCALATED'

IMPORTANT: If user does not have role COMPLIANCE or ADMIN:
    → canAct = false
    → Buttons are replaced with read-only banner:
      "Read-only view. Only COMPLIANCE or ADMIN officers can clear, block, or escalate."
```

---

## 6.3 Button: "Clear Entity" (Green Button) — COMPLETE TRACE

```
File:     ComplianceCases.tsx line 321-327
Element:  <button onClick={() => handleResolveCase(selectedCase.id, 'RESOLVED_CLEARED')}>

═══════════════════════ FRONTEND EXECUTION ═══════════════════════

STEP 1: Button Click
    User clicks "Clear Entity" button

STEP 2: Permission Check (canAct guard)
    if (!canAct) → toast.error("You do not have permission") → STOP
    canAct = user.role === 'COMPLIANCE' || user.role === 'ADMIN'

STEP 3: Notes Validation
    if (!resolution.notes.trim()) → toast.error("Please provide resolution notes") → STOP
    User MUST type investigation rationale before clearing

STEP 4: setResolving(true)
    → All 3 buttons get disabled={resolving} → disabled state

STEP 5: Axios PUT Request
    await api.put(`/compliance/cases/${caseId}/resolve`, {
        decision: 'RESOLVED_CLEARED',
        notes: "Entity confirmed clean after shareholding analysis. SDN false positive."
    })

STEP 6: Axios Request Interceptor fires
    Reads localStorage.getItem('tv_token')
    Adds: Authorization: Bearer eyJhbGciOiJIUzUxMiJ9...
    HTTP: PUT http://localhost:8300/api/v1/compliance/cases/55/resolve
    Body: { "decision": "RESOLVED_CLEARED", "notes": "..." }

═══════════════════════ BACKEND EXECUTION ═══════════════════════

STEP 7: Spring Security Filter Chain
    JwtAuthenticationFilter reads Authorization header
    Validates HS512 signature via JwtTokenProvider.validateToken()
    Extracts username and role → "ROLE_COMPLIANCE"
    Sets SecurityContextHolder authentication

STEP 8: URL Routing
    DispatcherServlet matches:
    PUT /compliance/cases/55/resolve → ComplianceController.resolveCase()

STEP 9: Class-Level Authorization
    @PreAuthorize("hasAnyRole('COMPLIANCE', 'ADMIN')")
    If role is not COMPLIANCE or ADMIN → 403 Forbidden

STEP 10: ComplianceController.resolveCase() executes
    File: ComplianceController.java line 76-90
    Reads payload:
        String decision = payload.get("decision")  → "RESOLVED_CLEARED"
        String notes    = payload.get("notes")     → "Entity confirmed clean..."
    Calls: sanctionsScreeningService.resolveCase(caseId, decision, notes, principal.getName())

STEP 11: SanctionsScreeningServiceImpl.resolveCase() executes
    File: SanctionsScreeningServiceImpl.java line 151-232

    1. Loads ComplianceCase:
       ComplianceCase compCase = caseRepository.findById(55L).orElseThrow()
       SQL: SELECT * FROM compliance_cases WHERE id = 55

    2. Loads linked SanctionsScreening via @OneToOne EAGER:
       SanctionsScreening screening = compCase.getScreening()
       (Already loaded in same query via JOIN)

    3. Evaluates decision switch:
       case "RESOLVED_CLEARED":
           status = ComplianceCaseStatus.RESOLVED_CLEARED
           screening.setStatus(SanctionsScreeningStatus.CLEARED)
           ← CRITICAL: This removes the COMPLIANCE_HOLD on the transaction

    4. Stamps closure timestamp:
       compCase.setClosedDate(LocalDateTime.now())

    5. Saves updated SanctionsScreening:
       screeningRepository.save(screening)
       SQL: UPDATE sanctions_screenings SET status='CLEARED' WHERE id = ?

    6. Saves updated ComplianceCase:
       caseRepository.save(compCase)
       SQL: UPDATE compliance_cases
            SET case_status='RESOLVED_CLEARED', resolution_notes='...', closed_date=NOW()
            WHERE id = 55

    7. Returns saved ComplianceCase object

STEP 12: Response Serialization
    Controller wraps result:
    ResponseEntity.ok(ApiResponse.success("Compliance case resolved: RESOLVED_CLEARED", resolved))
    Jackson serializes to JSON: HTTP 200 OK

═══════════════════════ FRONTEND RESPONSE ═══════════════════════

STEP 13: Axios Response Handler
    Promise resolves with HTTP 200

STEP 14: UI State Updates
    const label = "resolved cleared"
    toast.success("Case CASE-0055 resolved (resolved cleared). Audit ledger updated.")
    setSelectedCase(null)       → Investigator Workbench resets to empty
    setResolution({ notes: '', assignedTo: 'compliance' })  → Form clears

STEP 15: Data Refresh
    await fetchData()           → Re-fetches both tables
    The resolved case either:
    a) Disappears from the cases table (if filtered to only OPEN cases), OR
    b) Shows updated status badge "RESOLVED CLEARED" (green)

STEP 16: setResolving(false) in finally block
    → Buttons re-enabled
```

---

## 6.4 Button: "Block Entity" (Red Button) — COMPLETE TRACE

```
File:     ComplianceCases.tsx line 328-334
Element:  <button onClick={() => handleResolveCase(selectedCase.id, 'RESOLVED_BLOCKED')}>

Flow is IDENTICAL to "Clear Entity" except:

STEP 5: decision = 'RESOLVED_BLOCKED'

STEP 11 (switch case):
    case "RESOLVED_BLOCKED":
        status = ComplianceCaseStatus.RESOLVED_BLOCKED
        screening.setStatus(SanctionsScreeningStatus.FLAGGED)
        ← CRITICAL: Screening remains FLAGGED → transaction stays permanently blocked

DATABASE WRITES:
    UPDATE sanctions_screenings SET status='FLAGGED' WHERE id = ?
    UPDATE compliance_cases SET case_status='RESOLVED_BLOCKED', closed_date=NOW() WHERE id = 55

CONSEQUENCE:
    Because screening remains FLAGGED, any future attempt to advance the
    transaction status will still trigger COMPLIANCE_HOLD via:
    sanctionsScreeningRepository.findByTransactionIdAndStatus(billNumber, FLAGGED)
    → throws IllegalStateException → bill/LC/BG permanently blocked
```

---

## 6.5 Button: "Escalate Case" (Purple Button) — COMPLETE TRACE

```
File:     ComplianceCases.tsx line 335-341
Element:  <button onClick={() => handleResolveCase(selectedCase.id, 'ESCALATED')}>

Flow is IDENTICAL except:

STEP 5: decision = 'ESCALATED'

STEP 11 (switch case):
    case "ESCALATED":
        status = ComplianceCaseStatus.ESCALATED
        ← Screening status is NOT changed (remains FLAGGED)
        ← closedDate is NOT set (case remains open for senior review)

DATABASE WRITE:
    UPDATE compliance_cases SET case_status='ESCALATED', assigned_to='compliance_officer' WHERE id=55

CONSEQUENCE:
    Case appears with purple "ESCALATED" badge in the queue
    Transaction remains on COMPLIANCE_HOLD (screening still FLAGGED)
    Nightly scheduler (ExpiryAlertScheduler) sends reminders to compliance users
```

---

## 6.6 Pagination: "Next Page" / "Previous Page" Buttons

```
File:     ComplianceCases.tsx lines 244-262
Elements: <button onClick={() => goToScreeningPage(screenPage - 1)}>  ← Previous
          <button onClick={() => goToScreeningPage(screenPage + 1)}>  ← Next

User clicks "Next Page" (screenPage = 0)
    │
    ▼
goToScreeningPage(1)
    │
    ├── Boundary check: if (page < 0 || page >= screenTotalPages) return  ← STOP if out of bounds
    │
    ▼
fetchScreenings(1)
    │
    └── GET /compliance/screenings/paged?page=1&size=10
    │
    ▼
API Response:
    body.content → records 11-20
    body.page    → 1
    body.totalPages → (e.g.) 5
    │
    ▼
setScreenings(body.content)    → Table rows update to page 2 data
setScreenPage(1)               → Page counter: "Page 2 of 5"
setScreenTotalPages(5)
    │
    ▼
React re-renders screening history table with page 2 records
```

---

# SECTION 7: API REFERENCE — COMPLIANCE MODULE

| # | Method | Endpoint | Description | Auth Required |
|:--|:--|:--|:--|:--|
| 1 | GET | `/compliance/screenings` | Fetch ALL screening records | COMPLIANCE, ADMIN |
| 2 | GET | `/compliance/screenings/paged?page=0&size=10` | Paginated screening history (newest first) | COMPLIANCE, ADMIN |
| 3 | GET | `/compliance/cases` | Fetch ALL compliance cases | COMPLIANCE, ADMIN |
| 4 | PUT | `/compliance/cases/{caseId}/resolve` | Resolve a compliance case (Clear/Block/Escalate) | COMPLIANCE, ADMIN |

---

# SECTION 8: COMPLIANCE HOLD ENFORCEMENT (Cross-Module)

The `ComplianceHoldPanel.tsx` component and COMPLIANCE_HOLD logic work across all trade modules:

```
                    ┌──────────────────────────────────────┐
                    │       BillsCollections.tsx           │
                    │  User clicks "Update Status" button  │
                    └───────────────┬──────────────────────┘
                                    │
                                    ▼
                    PUT /bills/{id}/status
                                    │
                                    ▼
                    ExportBillController.updateBillStatus()
                                    │
                                    ▼
                    ExportBillServiceImpl.updateBillStatus()
                                    │
                    ┌───────────────▼──────────────────────┐
                    │   Compliance Hold Check:             │
                    │   sanctionsScreeningRepository       │
                    │   .findByTransactionIdAndStatus(     │
                    │     bill.getBillNumber(), FLAGGED)   │
                    │                                      │
                    │   Is list empty?                     │
                    │   NO → throw IllegalStateException   │
                    │         ("COMPLIANCE_HOLD: ...")     │
                    └───────────────┬──────────────────────┘
                                    │
                                    ▼
                    GlobalExceptionHandler catches it
                    Returns HTTP 403 Forbidden:
                    { success: false, message: "COMPLIANCE_HOLD: Export Bill 'EXP-BILL-001'
                      has an unresolved sanctions screening flag..." }
                                    │
                                    ▼
                    Frontend Axios receives 403
                    BillsCollections.tsx:
                        setComplianceHoldMsg(err.response?.data?.message)
                                    │
                                    ▼
                    <ComplianceHoldPanel message={complianceHoldMsg} />
                    renders as animated amber warning banner showing:
                        Entity: Export Bill (EXP-BILL-001)
                        Issue:  Unresolved sanctions screening flag
                        Action: Clear the flag OR Block the entity
                                    │
                                    ▼
                    Transaction is FROZEN until Compliance Officer
                    resolves the case in the Compliance Module
```

---

# SECTION 9: COMPLETE SEQUENCE DIAGRAM — RESOLVE CASE

```
Browser          ComplianceCases.tsx    axios.ts      ComplianceController    SanctionsScreeningServiceImpl    MySQL
   │                     │                │                   │                           │                      │
   │  Click "Clear"      │                │                   │                           │                      │
   │────────────────────>│                │                   │                           │                      │
   │                     │ notes valid?   │                   │                           │                      │
   │                     │────(check)──>  │                   │                           │                      │
   │                     │ setResolving   │                   │                           │                      │
   │                     │────(true)───>  │                   │                           │                      │
   │                     │                │                   │                           │                      │
   │                     │ api.put(...)   │                   │                           │                      │
   │                     │───────────────>│                   │                           │                      │
   │                     │                │ + Bearer token    │                           │                      │
   │                     │                │──────────────────>│                           │                      │
   │                     │                │                   │ @PreAuthorize check       │                      │
   │                     │                │                   │────────────────────────── │                      │
   │                     │                │                   │ resolveCase(caseId, ...)  │                      │
   │                     │                │                   │──────────────────────────>│                      │
   │                     │                │                   │                           │ findById(caseId)     │
   │                     │                │                   │                           │─────────────────────>│
   │                     │                │                   │                           │  ComplianceCase ←────│
   │                     │                │                   │                           │ SET status=CLEARED   │
   │                     │                │                   │                           │ save(screening)      │
   │                     │                │                   │                           │─────────────────────>│
   │                     │                │                   │                           │ UPDATE sanctions_... │
   │                     │                │                   │                           │ save(compCase)       │
   │                     │                │                   │                           │─────────────────────>│
   │                     │                │                   │                           │ UPDATE compliance_...│
   │                     │                │                   │ ←saved case───────────────│                      │
   │                     │                │ ←200 OK──────────│                           │                      │
   │                     │ ←resolved──────│                   │                           │                      │
   │                     │ toast.success  │                   │                           │                      │
   │                     │ setSelectedCase(null)              │                           │                      │
   │                     │ fetchData()    │                   │                           │                      │
   │ UI updates ─────────│                │                   │                           │                      │
```

---

# SECTION 10: HOOKS EXECUTION ORDER

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  ComplianceCases.tsx — Complete Hooks Execution Sequence on Mount          │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  RENDER PHASE (Synchronous)                                                 │
│  ─────────────────────────                                                  │
│  Hook 1: useAuth()                                                          │
│    → Returns { user } from AuthContext                                      │
│    → Evaluates: canAct = user.role === 'COMPLIANCE' || 'ADMIN'              │
│                                                                             │
│  Hook 2: useState([] )  → screenings state                                 │
│  Hook 3: useState([])   → cases state                                      │
│  Hook 4: useState(true) → loading state                                    │
│  Hook 5: useState(false)→ resolving state                                  │
│  Hook 6: useState(null) → selectedCase state                               │
│  Hook 7: useState(0)    → screenPage state                                 │
│  Hook 8: useState(0)    → screenTotalPages state                           │
│  Hook 9: useState(0)    → screenTotalElements state                        │
│  Hook 10: useState({notes:'',assignedTo:'compliance'}) → resolution state  │
│                                                                             │
│  COMMIT PHASE (After DOM paint)                                             │
│  ─────────────────────────────                                              │
│  Hook 11: useEffect(() => { fetchData() }, [])                             │
│    → Runs fetchData() exactly ONCE after first render                      │
│    → No dependency array means never re-runs on state changes              │
│                                                                             │
│  FETCH EXECUTION (Async, off-thread)                                        │
│  ────────────────────────────────                                           │
│    fetchData() → setLoading(true)                                           │
│                → fetchScreenings(0) → API call 1                           │
│                → api.get('/compliance/cases') → API call 2                 │
│                                                                             │
│  RE-RENDER 1: loading=true → spinner shown                                  │
│  RE-RENDER 2: screenings populated → table rows render                      │
│  RE-RENDER 3: cases populated → case queue renders                          │
│  RE-RENDER 4: loading=false → spinner removed                               │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

# SECTION 11: SECURITY ACCESS CONTROL MATRIX

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ Action                              │ CLIENT │ OPS │ RM │ TREASURY │ COMPLIANCE │ ADMIN │
├──────────────────────────────────────────────────────────────────────────────────┤
│ Access /compliance route            │   ✗    │  ✗  │ ✗  │    ✗     │     ✓      │   ✓   │
│ View screening history              │   ✗    │  ✗  │ ✗  │    ✗     │     ✓      │   ✓   │
│ View compliance cases queue         │   ✗    │  ✗  │ ✗  │    ✗     │     ✓      │   ✓   │
│ Open investigator workbench         │   ✗    │  ✗  │ ✗  │    ✗     │     ✓      │   ✓   │
│ Clear Entity (RESOLVED_CLEARED)     │   ✗    │  ✗  │ ✗  │    ✗     │     ✓      │   ✓   │
│ Block Entity (RESOLVED_BLOCKED)     │   ✗    │  ✗  │ ✗  │    ✗     │     ✓      │   ✓   │
│ Escalate Case (ESCALATED)           │   ✗    │  ✗  │ ✗  │    ✗     │     ✓      │   ✓   │
│ Trigger Screening (Auto, on create) │   ✓    │  ✓  │ ✓  │    ✓     │     ✓      │   ✓   │
└──────────────────────────────────────────────────────────────────────────────────┘

Frontend Guard (canAct):
  const canAct = user?.role === 'COMPLIANCE' || user?.role === 'ADMIN'
  File: ComplianceCases.tsx line 15

Route Guard (ProtectedRoute):
  allowedRoles={['COMPLIANCE', 'ADMIN']}
  File: App.tsx line 85

Backend Guard (@PreAuthorize):
  @PreAuthorize("hasAnyRole('COMPLIANCE', 'ADMIN')")
  File: ComplianceController.java line 24
```

---

# SECTION 12: COMPLIANCE STATUS FLOWCHART

```
 Export Bill / LC / BG Created
              │
              ▼
   Automatic Sanctions Screening
   (screenEntity() called for all parties)
              │
   ┌──────────┴──────────┐
   ▼                     ▼
CLEARED             FLAGGED (score ≥ 80%)
   │                     │
Transaction         ComplianceCase created
proceeds             (status = OPEN)
normally                  │
                          │ Compliance Officer opens Investigator Workbench
                          │
              ┌───────────┼───────────┐
              ▼           ▼           ▼
       RESOLVED_       RESOLVED_    ESCALATED
        CLEARED         BLOCKED         │
              │           │        Case stays OPEN
              │           │        (for senior review)
Screening → CLEARED  Screening remains FLAGGED
Transaction      Transaction
UNBLOCKED        PERMANENTLY BLOCKED
```

---

# SECTION 13: BACKEND CLASSES RESPONSIBILITY SUMMARY

| Class | File | Responsibility |
|:---|:---|:---|
| `ComplianceController` | `controller/ComplianceController.java` | REST endpoints. Routes requests to service layer. Enforces `@PreAuthorize` |
| `SanctionsScreeningServiceImpl` | `service/SanctionsScreeningServiceImpl.java` | Full compliance logic: screening engine, case creation, resolution, notification broadcast |
| `ComplianceCaseRepository` | `repository/ComplianceCaseRepository.java` | JPA repository for `compliance_cases` table. Methods: `findByCaseStatus()`, `findAllByOrderByCreatedAtDesc()` |
| `SanctionsScreeningRepository` | `repository/SanctionsScreeningRepository.java` | JPA repository for `sanctions_screenings` table. Methods: `findByTransactionIdAndStatus()` (used for hold check) |
| `ComplianceCase` | `entity/ComplianceCase.java` | JPA entity: `@Table(compliance_cases)` |
| `SanctionsScreening` | `entity/SanctionsScreening.java` | JPA entity: `@Table(sanctions_screenings)` |
| `ComplianceCaseStatus` | `entity/enums/ComplianceCaseStatus.java` | `OPEN, UNDER_INVESTIGATION, ESCALATED, RESOLVED_CLEARED, RESOLVED_BLOCKED` |
| `SanctionsScreeningStatus` | `entity/enums/SanctionsScreeningStatus.java` | `CLEARED, FLAGGED, UNDER_REVIEW` |

---

---

# SECTION 14: DEFINITIVE TOP-TO-BOTTOM EXECUTION TRACE
## Every Flow, Every Line, Every File — From Browser Click to Rendered Pixel

---

## PHASE 1: BROWSER NAVIGATION TO COMPONENT MOUNT

### Step 1.1 — User Clicks "Compliance" in Sidebar
```
File: Layout.tsx (sidebar navigation link)
User clicks "Compliance & Watchlist Registry" → navigates to URL: http://localhost:5173/compliance
```

### Step 1.2 — React Router Resolution
```
File: App.tsx line 82-91

<Route
  path="/compliance"
  element={
    <ProtectedRoute allowedRoles={['COMPLIANCE', 'ADMIN']}>   ← ROLE GATE
      <Layout>
        <ComplianceCases />    ← THIS is the component that mounts
      </Layout>
    </ProtectedRoute>
  }
/>

ProtectedRoute checks:
  1. localStorage.getItem('tv_token') exists? NO → Navigate to /login
  2. Token exists → decode user from AuthContext
  3. user.role IN ['COMPLIANCE','ADMIN']? NO → Navigate to / (Dashboard)
  4. YES → render children → Layout shell wraps ComplianceCases
```

### Step 1.3 — ComplianceCases Component Function Body Begins
```
File: ComplianceCases.tsx line 11
export default function ComplianceCases() {
  ← React calls this function to produce the initial VDOM tree
  ← Every line below runs TOP TO BOTTOM, synchronously
```

---

## PHASE 2: HOOKS INITIALIZATION (Exact Source-Code Order)

React hooks execute in the **exact order they appear** in the source code.
Here is every hook in ComplianceCases.tsx with line numbers and initial values:

```
┌──────┬─────────────────────────────────────────────────────────────────────────────────────┐
│ Hook │ Code & Location                                      │ Initial Value                │
├──────┼─────────────────────────────────────────────────────────────────────────────────────┤
│  1   │ const { user } = useAuth()                           │ { user: { id:5,              │
│      │   File: ComplianceCases.tsx line 12                    │   role:'COMPLIANCE',         │
│      │   Reads from AuthContext via useContext internally    │   username:'compliance' } }  │
├──────┼─────────────────────────────────────────────────────────────────────────────────────┤
│      │ const canAct = user?.role === 'COMPLIANCE'            │ true                         │
│      │              || user?.role === 'ADMIN'                 │ (not a hook, but evaluated   │
│      │   File: ComplianceCases.tsx line 15                    │  immediately after hook 1)   │
├──────┼─────────────────────────────────────────────────────────────────────────────────────┤
│  2   │ const [screenings, setScreenings] = useState([])      │ []                           │
│      │   File: ComplianceCases.tsx line 18                    │ (empty screening log table)  │
├──────┼─────────────────────────────────────────────────────────────────────────────────────┤
│  3   │ const [cases, setCases] = useState([])                │ []                           │
│      │   File: ComplianceCases.tsx line 19                    │ (empty cases queue table)    │
├──────┼─────────────────────────────────────────────────────────────────────────────────────┤
│  4   │ const [loading, setLoading] = useState(true)          │ true                         │
│      │   File: ComplianceCases.tsx line 20                    │ (spinner shown immediately!) │
├──────┼─────────────────────────────────────────────────────────────────────────────────────┤
│  5   │ const [resolving, setResolving] = useState(false)     │ false                        │
│      │   File: ComplianceCases.tsx line 21                    │ (buttons enabled)            │
├──────┼─────────────────────────────────────────────────────────────────────────────────────┤
│  6   │ const [selectedCase, setSelectedCase] = useState(null)│ null                         │
│      │   File: ComplianceCases.tsx line 22                    │ (workbench shows placeholder)│
├──────┼─────────────────────────────────────────────────────────────────────────────────────┤
│  7   │ const [screenPage, setScreenPage] = useState(0)       │ 0                            │
│      │   File: ComplianceCases.tsx line 25                    │ (first page, zero-indexed)   │
├──────┼─────────────────────────────────────────────────────────────────────────────────────┤
│  8   │ const [screenTotalPages, setScreenTotalPages]         │ 0                            │
│      │   = useState(0)                                       │ (unknown until API responds)  │
│      │   File: ComplianceCases.tsx line 26                    │                              │
├──────┼─────────────────────────────────────────────────────────────────────────────────────┤
│  9   │ const [screenTotalElements, setScreenTotalElements]   │ 0                            │
│      │   = useState(0)                                       │ (total record count)          │
│      │   File: ComplianceCases.tsx line 27                    │                              │
├──────┼─────────────────────────────────────────────────────────────────────────────────────┤
│ 10   │ const [resolution, setResolution] = useState({        │ { notes: '',                 │
│      │   notes: '', assignedTo: 'compliance' })              │   assignedTo: 'compliance' } │
│      │   File: ComplianceCases.tsx line 30-33                 │                              │
├──────┼─────────────────────────────────────────────────────────────────────────────────────┤
│ 11   │ useEffect(() => { fetchData() }, [])                  │ SCHEDULED                    │
│      │   File: ComplianceCases.tsx line 65-67                 │ (runs AFTER first render)    │
│      │   Empty [] = runs exactly ONCE on mount               │                              │
└──────┴─────────────────────────────────────────────────────────────────────────────────────┘
```

---

## PHASE 3: FUNCTION DEFINITIONS (Hoisted, Not Yet Executed)

After hooks, these functions are defined but NOT called yet:

```
Line 35-49:  fetchScreenings(page)      → fetches one page of screening history
Line 51-63:  fetchData()                → master fetch: screenings page 0 + all cases
Line 69-72:  goToScreeningPage(page)    → pagination handler with boundary check
Line 75-102: handleResolveCase(id, dec) → resolve/clear/block/escalate handler
Line 104-109: getScoreColor(score)      → returns CSS color class for match score
Line 111-121: getStatusBadge(status)    → returns CSS badge class for case status
Line 123:     fmtStatus(status)         → replaces underscores with spaces for display
```

---

## PHASE 4: FIRST RENDER — THE JSX OUTPUT

Because `loading === true` at this point, and `cases === []` and `screenings === []`, React renders:

```
VISUAL RESULT (First Paint):
┌─────────────────────────────────────────────────────────────────────┐
│ Compliance & Watchlist Registry                            [↺]     │
│ Sovereign watchlist screenings (OFAC, UN list hits)...              │
├────────────────────────────────────┬────────────────────────────────┤
│                                    │                                │
│ ┌── Cases Queue Table ───────────┐ │ ┌── Investigator Workbench ──┐│
│ │ Case ID │ Entity │ Source │... │ │ │                            ││
│ │─────────│────────│────────│────│ │ │ "Select a pending matching ││
│ │ "No pending sanctions alerts"  │ │ │  case from the queue to    ││
│ │                                │ │ │  start SDN or watchlists   ││
│ └────────────────────────────────┘ │ │  verification audits."     ││
│                                    │ │                            ││
│ ┌── Screening Logs Table ────────┐ │ │ (selectedCase === null)    ││
│ │ Entity │ Type │ Source │ Score  │ │ └────────────────────────────┘│
│ │ "No screening logs recorded."  │ │                                │
│ │                                │ │                                │
│ │ Page 0 of 0                    │ │                                │
│ └────────────────────────────────┘ │                                │
└────────────────────────────────────┴────────────────────────────────┘

The RefreshCw icon has className "animate-spin" because loading === true → icon spins.
```

React commits this DOM, browser paints it. Now `useEffect` fires.

---

## PHASE 5: useEffect FIRES — THE MASTER DATA FETCH

```
File: ComplianceCases.tsx line 65-67

useEffect(() => {
  fetchData();      ← Calls the async function immediately
}, []);             ← Empty dependency array = runs ONCE on mount, never re-runs
```

### Step 5.1 — fetchData() executes (line 51-63)
```
Line 53: setLoading(true)    → loading was already true, no re-render triggered
```

### Step 5.2 — API Call #1: Paginated Screening History
```
Line 54: await fetchScreenings(0)    ← Calls with page = 0

Inside fetchScreenings(0) (line 35-49):

Line 37-39: const res = await api.get('/compliance/screenings/paged', {
              params: { page: 0, size: 10 }
            });

AXIOS INTERCEPTOR (axios.ts line 10-18):
  → Reads: localStorage.getItem('tv_token') → "eyJhbGciOiJIUzUxMiJ9..."
  → Attaches: Authorization: Bearer eyJhbGciOiJIUzUxMiJ9...

HTTP REQUEST SENT:
  GET http://localhost:8300/api/v1/compliance/screenings/paged?page=0&size=10
  Headers: { Authorization: Bearer <JWT>, Content-Type: application/json }

═══════════════════════ BACKEND EXECUTION ═══════════════════════

1. JwtAuthenticationFilter (line by line):
   → Extracts "Bearer eyJhbG..." from Authorization header
   → JwtTokenProvider.validateToken() → validates HS512 signature
   → Extracts username: "compliance"
   → Loads UserDetails from UserDetailsService
   → Sets SecurityContextHolder.getContext().setAuthentication(auth)

2. DispatcherServlet:
   → Matches: GET /compliance/screenings/paged
   → Routes to ComplianceController.getScreeningsPaged()

3. @PreAuthorize("hasAnyRole('COMPLIANCE', 'ADMIN')") at class level:
   → Checks: user has ROLE_COMPLIANCE? YES → proceed

4. ComplianceController.getScreeningsPaged() (line 44-65):
   Line 49: int safePage = Math.max(0, 0) = 0
   Line 50: int safeSize = 10 (between 1 and 100, valid)
   Line 53: Pageable pageable = PageRequest.of(0, 10)
   Line 54: Page<SanctionsScreening> result = sanctionsScreeningService.getScreenings(pageable)

5. SanctionsScreeningServiceImpl.getScreenings(pageable) (line 136-140):
   Line 139: return screeningRepository.findAllByOrderByScreenedAtDesc(pageable)

   HIBERNATE GENERATES SQL:
   SELECT s.* FROM sanctions_screenings s
   ORDER BY s.screened_at DESC
   LIMIT 10 OFFSET 0

   COUNT QUERY:
   SELECT COUNT(*) FROM sanctions_screenings

   → Returns: Page object with content=[10 screenings], totalElements=25, totalPages=3

6. Controller builds response map (line 56-64):
   body = {
     content: [SanctionsScreening×10],
     page: 0,
     size: 10,
     totalElements: 25,
     totalPages: 3,
     first: true,
     last: false
   }

7. RESPONSE:
   HTTP 200 OK
   { success: true, message: "Sanctions Screenings page retrieved", data: { content: [...], ... } }

═══════════════════════ FRONTEND RECEIVES RESPONSE ═══════════════════════

Line 40: const body = res.data.data || {}
Line 41: setScreenings(body.content || [])        → 10 screening records stored
Line 42: setScreenTotalPages(body.totalPages ?? 0) → 3 pages total
Line 43: setScreenTotalElements(body.totalElements ?? 0) → 25 total records
Line 44: setScreenPage(body.page ?? 0)             → current page = 0

→ React SCHEDULES re-render (batched)
```

### Step 5.3 — API Call #2: All Compliance Cases
```
Line 55: const casesRes = await api.get('/compliance/cases')

HTTP REQUEST SENT:
  GET http://localhost:8300/api/v1/compliance/cases
  Headers: { Authorization: Bearer <JWT> }

═══════════════════════ BACKEND EXECUTION ═══════════════════════

1. Same JWT filter chain → authenticated as "compliance" user

2. ComplianceController.getAllCases() (line 67-73):
   Line 70: List<ComplianceCase> cases = sanctionsScreeningService.getAllCases()

3. SanctionsScreeningServiceImpl.getAllCases() (line 142-147):
   Line 144: caseRepository.findAllByOrderByCreatedAtDesc()

   HIBERNATE GENERATES SQL:
   SELECT c.*, s.*
   FROM compliance_cases c
   LEFT JOIN sanctions_screenings s ON c.screening_id = s.id
   ORDER BY c.created_at DESC

   (LEFT JOIN because ComplianceCase has @OneToOne(fetch = EAGER) on screening)

   → Returns: [ComplianceCase{id:55, screening:{entityName:"IRAN STEEL CORP",...}}, ...]

4. RESPONSE:
   HTTP 200 OK
   { success: true, message: "Compliance Cases retrieved", data: [ComplianceCase×N] }

═══════════════════════ FRONTEND RECEIVES RESPONSE ═══════════════════════

Line 56: setCases(casesRes.data.data || [])    → compliance cases stored
```

### Step 5.4 — Loading Complete
```
Line 61: setLoading(false)   (in finally block)

→ loading changes: true → false
→ React processes ALL batched state updates NOW
→ FULL RE-RENDER triggered
→ RefreshCw icon loses "animate-spin" class → stops spinning
```

---

## PHASE 6: SECOND RENDER — FULL UI WITH LIVE DATA

Now all state is populated. React renders the complete UI top to bottom:

### 6.1 — Top Banner (line 126-136)
```
┌──────────────────────────────────────────────────────────────────────┐
│ Compliance & Watchlist Registry                              [↺]    │
│ Sovereign watchlist screenings (OFAC, UN list hits),                 │
│ match scores, & case clearing                                       │
└──────────────────────────────────────────────────────────────────────┘

The [↺] button: <button onClick={fetchData}>
  → Clicking it calls fetchData() again (manual refresh)
  → RefreshCw icon gets animate-spin while loading === true
```

### 6.2 — Left Column: Cases Queue Table (line 144-192)
```
cases.length > 0 → renders cases.map(item => ...)

Each row renders:
┌──────────┬─────────────────┬───────────┬────────┬────────────────┬─────────────┐
│ Case ID  │ Entity Name     │ Match Src │ Score  │ Status         │ Action      │
├──────────┼─────────────────┼───────────┼────────┼────────────────┼─────────────┤
│ CASE-0055│ IRAN STEEL CORP │ OFAC_SDN  │ 89.50% │ ●OPEN (pulse) │ [Investigate]│
│ CASE-0056│ SUDAN EXPORTS   │ OFAC_SDN  │ 89.50% │ ●ESCALATED    │ [Investigate]│
└──────────┴─────────────────┴───────────┴────────┴────────────────┴─────────────┘

SCORE COLORING (getScoreColor function, line 104-109):
  score >= 80 → "text-rose-500 font-black"    (RED, danger)
  score >= 50 → "text-amber-500 font-bold"    (AMBER, warning)
  score < 50  → "text-emerald-500 font-semibold" (GREEN, safe)

STATUS BADGES (getStatusBadge function, line 111-121):
  OPEN              → red pulsing badge (badge-pulse CSS animation)
  UNDER_INVESTIGATION → amber badge
  ESCALATED         → purple badge
  RESOLVED_CLEARED  → green badge
  RESOLVED_BLOCKED  → slate grey badge

"Investigate" button (line 179-184):
  onClick={() => setSelectedCase(item)}
  → NO API call. Only local state change.
  → Re-renders workbench panel with selected case details.
```

### 6.3 — Left Column: Historical Screening Logs Table (line 194-265)
```
screenings.length > 0 → renders screenings.map(scr => ...)

Each row renders:
┌───────────────────┬──────────┬─────────────┬────────────┬──────────┐
│ Screened Entity   │ Type     │ Watchlist    │ Match Score│ Status   │
├───────────────────┼──────────┼─────────────┼────────────┼──────────┤
│ IRAN STEEL CORP   │ DRAWER   │ OFAC_SDN    │ 89.50%     │ FLAGGED  │
│ ACME CORP         │ DRAWEE   │ N/A         │ 0.00%      │ CLEARED  │
│ SHANGHAI METALS   │ APPLICANT│ EU_WATCHLIST│ 12.00%     │ CLEARED  │
└───────────────────┴──────────┴─────────────┴────────────┴──────────┘

STATUS BADGE INLINE LOGIC (line 225):
  scr.status === 'CLEARED' → green badge
  scr.status === 'FLAGGED' → red badge
  else (UNDER_REVIEW)      → amber badge

PAGINATION CONTROLS (line 237-264):
  Left:  "Showing 1–10 of 25"
  Right: [◀] Page 1 of 3 [▶]

  Previous button (line 244-251):
    onClick={() => goToScreeningPage(screenPage - 1)}
    disabled={screenPage <= 0}  → disabled on first page

  Next button (line 255-262):
    onClick={() => goToScreeningPage(screenPage + 1)}
    disabled={screenPage >= screenTotalPages - 1}  → disabled on last page
```

### 6.4 — Right Column: Investigator Workbench (line 269-355)
```
INITIAL STATE (selectedCase === null):
  Line 350-353: Shows placeholder text:
  "Select a pending matching case from the queue to start
   SDN or watchlists verification audits."

AFTER "Investigate" CLICKED (selectedCase !== null):
  Line 273-349 renders:

  ┌─────────────────────────────────────────────┐
  │ Investigator Workbench                       │
  ├─────────────────────────────────────────────┤
  │ CASE ID: CASE-0055                           │
  │ IRAN STEEL CORP          ← entity name       │
  │ ●OPEN  89.50% Watchlist Match                │
  │                                               │
  │ ┌── Match Registry Information ─────────────┐│
  │ │ Watchlist Hit Source: OFAC_SDN             ││
  │ │ Entity Type: DRAWER                        ││
  │ │ Assigned Investigator: 👤 compliance       ││
  │ └───────────────────────────────────────────┘│
  │                                               │
  │ IF canAct === true:                           │
  │ ┌── Resolution Rationale & Logs ────────────┐│
  │ │ Investigation Resolution Notes:            ││
  │ │ ┌─────────────────────────────────────────┐││
  │ │ │ [textarea: 4 rows]                      │││
  │ │ │ value={resolution.notes}                │││
  │ │ │ onChange → setResolution({notes: ...})   │││
  │ │ └─────────────────────────────────────────┘││
  │ │                                            ││
  │ │ ┌──────────────┐ ┌──────────────┐          ││
  │ │ │ ✅Clear Entity│ │ 🚫Block Entity│          ││
  │ │ │ (green btn)  │ │ (red btn)    │          ││
  │ │ └──────────────┘ └──────────────┘          ││
  │ │ ┌──────────────────────────────┐           ││
  │ │ │ ⬆ Escalate Case (purple btn) │           ││
  │ │ └──────────────────────────────┘           ││
  │ └───────────────────────────────────────────┘│
  │                                               │
  │ IF canAct === false:                          │
  │ ┌── Read-Only Banner ───────────────────────┐│
  │ │ Read-only view. Only COMPLIANCE or ADMIN  ││
  │ │ officers can clear, block, or escalate.   ││
  │ └───────────────────────────────────────────┘│
  └─────────────────────────────────────────────┘

  The textarea onChange handler (line 314):
    onChange={(e) => setResolution(prev => ({ ...prev, notes: e.target.value }))}
    → Every keystroke updates resolution.notes state
    → React re-renders the textarea with new value (controlled component)

  Three resolution buttons (line 320-341):

  Button 1: "Clear Entity" (line 321-327):
    onClick={() => handleResolveCase(selectedCase.id, 'RESOLVED_CLEARED')}
    disabled={resolving}
    CSS: bg-emerald-500 hover:bg-emerald-600 (green)

  Button 2: "Block Entity" (line 328-334):
    onClick={() => handleResolveCase(selectedCase.id, 'RESOLVED_BLOCKED')}
    disabled={resolving}
    CSS: bg-rose-500 hover:bg-rose-600 (red)

  Button 3: "Escalate Case" (line 335-341):
    onClick={() => handleResolveCase(selectedCase.id, 'ESCALATED')}
    disabled={resolving}
    CSS: bg-purple-500 hover:bg-purple-600 (purple), col-span-2 (full width)
```

---

## PHASE 7: handleResolveCase() — COMPLETE LINE-BY-LINE TRACE

When user clicks any of the three resolution buttons:

```
File: ComplianceCases.tsx line 75-102

STEP 1: handleResolveCase(55, 'RESOLVED_CLEARED') called

STEP 2: Permission Guard (line 76-79)
  Line 76: if (!canAct) {
  Line 77:   toast.error('You do not have permission to resolve compliance cases.');
  Line 78:   return;    ← STOPS HERE if not COMPLIANCE/ADMIN
  Line 79: }

STEP 3: Notes Validation (line 80-83)
  Line 80: if (!resolution.notes.trim()) {
  Line 81:   toast.error('Please provide resolution notes explaining the rationale.');
  Line 82:   return;    ← STOPS HERE if textarea is empty
  Line 83: }

STEP 4: Disable Buttons (line 85)
  Line 85: setResolving(true)
  → resolving changes: false → true
  → All 3 buttons get disabled={true} → greyed out, unclickable
  → React re-renders with disabled buttons

STEP 5: Axios PUT Request (line 87-90)
  await api.put('/compliance/cases/55/resolve', {
    decision: 'RESOLVED_CLEARED',
    notes: 'Entity confirmed clean after shareholding analysis.'
  })

STEP 6: Axios Request Interceptor (axios.ts line 10-18)
  → localStorage.getItem('tv_token') → JWT string
  → config.headers.Authorization = 'Bearer eyJhbGciOiJIUzUxMiJ9...'

  HTTP REQUEST:
  PUT http://localhost:8300/api/v1/compliance/cases/55/resolve
  Body: { "decision": "RESOLVED_CLEARED", "notes": "Entity confirmed..." }

═══════════════════════ BACKEND EXECUTION ═══════════════════════

STEP 7: JwtAuthenticationFilter
  → Validates HS512 signature → extracts username "compliance"
  → Sets SecurityContext → ROLE_COMPLIANCE

STEP 8: DispatcherServlet
  → Matches: PUT /compliance/cases/{caseId}/resolve
  → Routes to ComplianceController.resolveCase()

STEP 9: @PreAuthorize Check
  → hasAnyRole('COMPLIANCE','ADMIN') → user has ROLE_COMPLIANCE → PASS

STEP 10: ComplianceController.resolveCase() (line 75-90)
  Line 77: @PathVariable Long caseId = 55
  Line 78: @RequestBody Map<String,String> payload = { decision: "RESOLVED_CLEARED", notes: "..." }
  Line 81: String decision = payload.get("decision") → "RESOLVED_CLEARED"
  Line 82-84: decision is not null/blank → skip fallback to "status" key
  Line 85: String notes = payload.get("notes") → "Entity confirmed..."
  Line 87: ComplianceCase resolved = sanctionsScreeningService.resolveCase(55, "RESOLVED_CLEARED", notes, "compliance")

STEP 11: SanctionsScreeningServiceImpl.resolveCase() (line 150-232)

  Line 154-158: ComplianceCase compCase = caseRepository.findById(55L).orElseThrow()
    SQL: SELECT c.*, s.* FROM compliance_cases c
         LEFT JOIN sanctions_screenings s ON c.screening_id = s.id
         WHERE c.id = 55

  Line 163: String decision = "RESOLVED_CLEARED".trim().toUpperCase() → "RESOLVED_CLEARED"
  Line 164: SanctionsScreening screening = compCase.getScreening()
            → Already loaded via EAGER join

  Line 167-212: switch(decision) evaluates:

    case "RESOLVED_CLEARED": (line 168-173)
      Line 169: status = ComplianceCaseStatus.RESOLVED_CLEARED
      Line 170: screening.setStatus(SanctionsScreeningStatus.CLEARED)
               ← CRITICAL: This CLEARS the screening → removes COMPLIANCE_HOLD
      break;

    (For "RESOLVED_BLOCKED": line 181-188)
      status = ComplianceCaseStatus.RESOLVED_BLOCKED
      screening.setStatus(SanctionsScreeningStatus.FLAGGED)
      ← Screening stays FLAGGED → transaction PERMANENTLY BLOCKED

    (For "ESCALATED": line 189-193)
      status = ComplianceCaseStatus.ESCALATED
      ← Screening NOT touched (stays FLAGGED)
      ← closedDate NOT set (case stays open)

  Line 214: ComplianceCaseStatus previousStatus = compCase.getCaseStatus() → OPEN
  Line 215: compCase.setCaseStatus(RESOLVED_CLEARED)
  Line 216: compCase.setResolutionNotes("Entity confirmed...")
  Line 217: compCase.setAssignedTo("compliance")

  Line 220-224: Terminal state check:
    RESOLVED_CLEARED is terminal → YES
    Line 223: compCase.setClosedDate(LocalDateTime.now())  ← stamps closure

  Line 226: screeningRepository.save(screening)
    SQL: UPDATE sanctions_screenings
         SET status = 'CLEARED', compliance_notes = '...'
         WHERE id = 42

  Line 228: ComplianceCase saved = caseRepository.save(compCase)
    SQL: UPDATE compliance_cases
         SET case_status = 'RESOLVED_CLEARED',
             resolution_notes = 'Entity confirmed...',
             assigned_to = 'compliance',
             closed_date = '2026-07-25 13:55:00',
             updated_at = '2026-07-25 13:55:00'
         WHERE id = 55

    @PreUpdate callback fires (ComplianceCase.java line 52-55):
      updatedAt = LocalDateTime.now()

  Line 231: return saved  → ComplianceCase with all updated fields

STEP 12: Response Serialization (Controller line 89)
  ResponseEntity.ok(ApiResponse.success("Compliance case resolved: RESOLVED_CLEARED", resolved))
  → Jackson serializes ComplianceCase → JSON
  → HTTP 200 OK

═══════════════════════ FRONTEND RECEIVES RESPONSE ═══════════════════════

STEP 13: Promise resolves successfully (line 91-95)

  Line 91: const label = "RESOLVED_CLEARED".replace(/_/g, ' ').toLowerCase()
           → "resolved cleared"
  Line 92: toast.success("Case CASE-0055 resolved (resolved cleared). Audit ledger updated.")
           → Green toast notification appears top-right
  Line 93: setSelectedCase(null)
           → Workbench clears back to placeholder text
  Line 94: setResolution({ notes: '', assignedTo: 'compliance' })
           → Textarea empties, form resets
  Line 95: await fetchData()
           → Re-fetches BOTH tables with fresh data from server
           → Resolved case now shows green "RESOLVED CLEARED" badge

STEP 14: Finally block (line 99-101)
  Line 100: setResolving(false)
  → All 3 buttons re-enabled (disabled={false})

ERROR PATH (if API fails, line 96-98):
  Line 97: console.error(err)
  Line 98: toast.error(err.response?.data?.message || 'Error resolving compliance case')
           → Red toast notification appears
  → setResolving(false) still runs in finally → buttons re-enabled
```

---

## PHASE 8: PAGINATION — goToScreeningPage() LINE-BY-LINE

```
File: ComplianceCases.tsx line 69-72

User clicks [▶] "Next Page" button (screenPage currently = 0):

Line 69: goToScreeningPage(0 + 1) → goToScreeningPage(1)

Line 70: Boundary check:
  if (1 < 0)                     → false
  if (screenTotalPages > 0 && 1 >= 3) → false (3 pages, page 1 is valid)
  → passes boundary check

Line 71: fetchScreenings(1)
  → GET /compliance/screenings/paged?page=1&size=10
  → Backend returns records 11-20
  → setScreenings(records 11-20)
  → setScreenPage(1)
  → setScreenTotalPages(3)

UI UPDATES:
  → Table rows update to show records 11-20
  → Counter: "Showing 11–20 of 25"
  → Page indicator: "Page 2 of 3"
  → Previous [◀] button becomes enabled (screenPage > 0)
  → Next [▶] button still enabled (page 1 < 3-1)

User clicks [▶] again (screenPage = 1):
  goToScreeningPage(2) → fetchScreenings(2) → records 21-25
  → "Showing 21–25 of 25" | "Page 3 of 3"
  → Next [▶] becomes disabled (screenPage >= screenTotalPages - 1)

User clicks [◀] (screenPage = 2):
  goToScreeningPage(1) → fetchScreenings(1) → records 11-20
```

---

## PHASE 9: ComplianceHoldPanel — CROSS-MODULE RENDERING

```
File: ComplianceHoldPanel.tsx (114 lines)

This component is NOT used inside ComplianceCases.tsx.
It is imported by OTHER modules (BillsCollections.tsx, LCManagement.tsx, BGManagement.tsx).

HOW IT GETS TRIGGERED:

1. User tries to update a bill status in BillsCollections.tsx
2. Backend ExportBillServiceImpl checks:
   sanctionsScreeningRepository.findByTransactionIdAndStatus(billNumber, FLAGGED)
   → List is NOT empty → throws IllegalStateException("COMPLIANCE_HOLD: ...")
3. Frontend catches error:
   setComplianceHoldMsg(err.response?.data?.message)
4. Renders: <ComplianceHoldPanel message={complianceHoldMsg} />

INSIDE ComplianceHoldPanel:

Line 41: const parsed = parseComplianceHold(message)

parseComplianceHold() function (line 20-33):
  Line 21: if (!message || !message.includes('COMPLIANCE_HOLD')) return null  ← exit if not a hold
  Line 24: Strip "COMPLIANCE_HOLD:" prefix
  Line 27: Regex extracts entity type and reference:
           "Letter of Credit 'LC-2026-8918' has an unresolved..."
           → entity = "Letter of Credit (LC-2026-8918)"

If parsed !== null → AnimatePresence renders the panel:
  Line 46-109: motion.div with entry animation (opacity 0→1, y -8→0)
  → Amber border warning card with 3 sections:
    Entity:  "Letter of Credit (LC-2026-8918)"
    Issue:   "An unresolved sanctions screening flag was detected"
    Action:  "✅ Clear the screening flag, or 🚫 Block the entity"
    Footer:  "The transaction status cannot be advanced until a Compliance
              Manager completes this review in the Compliance module."

If parsed === null → AnimatePresence renders nothing (exit animation)
```

---

## PHASE 10: BACKEND SCHEDULED REMINDERS — notifyPendingComplianceCases()

```
File: SanctionsScreeningServiceImpl.java line 236-280

This runs via ExpiryAlertScheduler (nightly cron job), NOT from UI.

Line 241-243: Fetches all OPEN + UNDER_INVESTIGATION cases:
  SQL: SELECT * FROM compliance_cases WHERE case_status = 'OPEN'
  SQL: SELECT * FROM compliance_cases WHERE case_status = 'UNDER_INVESTIGATION'

Line 251-253: Fetches all COMPLIANCE role users:
  SQL: SELECT * FROM users WHERE role = 'COMPLIANCE'
  → Collects their user IDs

Line 256-276: For each pending case:
  If case has assignedOfficerId → sends notification to that specific officer
  If no officer assigned → broadcasts to ALL compliance users
  If no compliance users exist → logs warning, skips

Result: Compliance officers receive in-app notifications reminding them
        to investigate outstanding cases.
```

---

## PHASE 11: COMPLETE FILE MAP WITH LINE COUNTS

```
┌──── FRONTEND FILES ───────────────────────────────────────────────────────────────────────┐
│ ComplianceCases.tsx (361 lines) │ Main page: hooks, 2 tables, workbench, 3 action buttons │
│ ComplianceHoldPanel.tsx (114 lines) │ Cross-module amber warning banner component          │
│ axios.ts (37 lines)            │ Axios instance + JWT interceptor + 401 redirect           │
│ AuthContext.tsx                 │ useAuth() → provides user object with role                │
│ App.tsx line 82-91              │ Route: /compliance → ProtectedRoute → ComplianceCases    │
│ types.ts line 298-329           │ ComplianceCase, SanctionsScreening, Status enums          │
├──── BACKEND FILES ────────────────────────────────────────────────────────────────────────┤
│ ComplianceController.java (92 lines)     │ 4 endpoints: GET screenings, GET paged,        │
│                                          │ GET cases, PUT resolve                          │
│ SanctionsScreeningServiceImpl.java       │ screenEntity() screening engine,                │
│   (282 lines)                            │ resolveCase() decision router,                  │
│                                          │ notifyPendingComplianceCases() scheduler         │
│ ComplianceCaseRepository.java (17 lines) │ findByCaseStatus, findAllByOrderByCreatedAtDesc │
│ SanctionsScreeningRepository.java        │ findByTransactionIdAndStatus (hold enforcement),│
│   (20 lines)                             │ findAllByOrderByScreenedAtDesc (pageable)       │
│ ComplianceCase.java (61 lines)           │ JPA entity: @Table("compliance_cases")          │
│ SanctionsScreening.java (61 lines)       │ JPA entity: @Table("sanctions_screenings")      │
│ ComplianceCaseStatus.java (12 lines)     │ OPEN, UNDER_INVESTIGATION, ESCALATED,           │
│                                          │ RESOLVED_CLEARED, RESOLVED_BLOCKED, CLEARED     │
│ SanctionsScreeningStatus.java (12 lines) │ CLEARED, FLAGGED, UNDER_REVIEW                  │
└───────────────────────────────────────────────────────────────────────────────────────────┘
```

---

**End of Official TradeVault Compliance & Watchlist Registry Module Execution Document**
