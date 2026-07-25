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
**End of Official TradeVault Compliance & Watchlist Registry Module Execution Document**
