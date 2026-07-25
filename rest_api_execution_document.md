# TradeVault REST API End-to-End Execution Document
**Complete Request-to-Response Trace Across Every Layer for Every API Module**

---

# SECTION 1: UNIVERSAL API REQUEST LIFECYCLE

Every single API call in TradeVault traverses an identical 16-step execution pipeline. This section documents the universal mechanics; subsequent sections trace each specific API module through this pipeline.

## 1.1 The 16-Step Universal Pipeline

```
STEP  1 │ React Component         │ User triggers event (click, submit, mount)
         │                         │ File: e.g. BillsCollections.tsx
         ▼
STEP  2 │ Component Handler       │ Event handler function executes
         │                         │ e.g. handleCreateBill(e: FormEvent)
         ▼
STEP  3 │ Loading State Set       │ setState(true) -> React re-renders -> spinner shows
         │                         │ e.g. setLoading(true)
         ▼
STEP  4 │ API Service Module      │ Calls typed API function
         │                         │ File: src/api/index.ts
         │                         │ e.g. exportBillApi.create(data, { clientId })
         ▼
STEP  5 │ Central Axios Instance  │ Constructs HTTP request object
         │                         │ File: src/api/axios.ts
         ▼
STEP  6 │ Request Interceptor     │ Reads 'tv_token' from localStorage
         │                         │ Injects header: Authorization: Bearer <JWT>
         │                         │ File: src/api/axios.ts (lines 10-18)
         ▼
STEP  7 │ Browser Network Engine  │ Sends HTTP packet over TCP to localhost:8300
         ▼
STEP  8 │ Spring Security Chain   │ JwtAuthenticationFilter.doFilterInternal()
         │                         │ Validates JWT signature & expiration
         │                         │ Populates SecurityContextHolder with principal
         │                         │ File: config/JwtAuthenticationFilter.java
         ▼
STEP  9 │ DispatcherServlet       │ HandlerMapping resolves target @RestController method
         ▼
STEP 10 │ Controller Method       │ @PreAuthorize checks role authorization
         │                         │ Jackson deserializes JSON body into Java object
         │                         │ Calls service layer method
         │                         │ File: e.g. controller/ExportBillController.java
         ▼
STEP 11 │ Service Layer           │ Executes business logic within @Transactional
         │                         │ May invoke compliance screening, audit logging
         │                         │ File: e.g. service/ExportBillServiceImpl.java
         ▼
STEP 12 │ JPA Repository          │ Calls Spring Data method (save, findAll, findById)
         │                         │ File: e.g. repository/ExportBillRepository.java
         ▼
STEP 13 │ Hibernate + MySQL       │ Generates parameterized SQL (INSERT/SELECT/UPDATE)
         │                         │ HikariCP submits via JDBC to MySQL on port 3306
         │                         │ Database: tradevault
         ▼
STEP 14 │ Response Construction   │ Controller wraps result in ResponseEntity<ApiResponse<T>>
         │                         │ Jackson serializes Java object to JSON string
         │                         │ HTTP 200 OK (or 400/401/403/500) returned
         ▼
STEP 15 │ Axios Response Handler  │ Response interceptor checks status
         │                         │ If 401: clears localStorage, redirects to /login
         │                         │ If 200: resolves Promise with data payload
         │                         │ File: src/api/axios.ts (lines 22-33)
         ▼
STEP 16 │ React State & Re-render │ Component catch/then block updates state
         │                         │ e.g. setBills(prev => [created, ...prev])
         │                         │ setLoading(false)
         │                         │ React reconciles Virtual DOM -> paints Real DOM
         │                         │ Toast notification displayed
```

---

# SECTION 2: AUTHENTICATION MODULE APIs

## API 2.1: User Login — `POST /api/v1/auth/login`

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│ FRONTEND                                                                       │
│                                                                                │
│ Component:  Login.tsx                                                          │
│ Trigger:    User clicks "Sign In to TradeVault" button                         │
│ Handler:    handleSubmit(e: FormEvent)                                         │
│ State:      setLoading(true) -> spinner renders on button                      │
│ API Call:   authApi.login({ username, password })                              │
│ File:       src/api/index.ts line 24                                           │
│ Axios:      api.post('/auth/login', { username, password })                    │
│ Interceptor: No JWT injected (user is not yet authenticated)                   │
│ HTTP:       POST http://localhost:8300/api/v1/auth/login                       │
│ Headers:    Content-Type: application/json                                     │
│ Body:       { "username": "ops_user", "password": "password123" }              │
├─────────────────────────────────────────────────────────────────────────────────┤
│ BACKEND                                                                        │
│                                                                                │
│ Security:   /auth/** is permitAll() in SecurityConfig.java line 71             │
│             JwtAuthenticationFilter skips (no token present)                    │
│ Controller: AuthController.java -> authenticateUser(@RequestBody LoginRequest) │
│ Service:    AuthServiceImpl.authenticateUser(loginRequest)                     │
│             -> AuthenticationManager.authenticate(UsernamePasswordAuthToken)    │
│             -> CustomUserDetailsService.loadUserByUsername(username)            │
│             -> BCryptPasswordEncoder.matches(rawPassword, encodedHash)          │
│             -> JwtTokenProvider.generateToken(username, role)                   │
│ Repository: UserRepository.findByUsername("ops_user")                          │
│ Database:   SELECT * FROM users WHERE username = 'ops_user'                    │
│ Response:   { success:true, message:"Authentication successful",               │
│              data: { token:"eyJhbG...", user: { id:2, username:"ops_user",     │
│              role:"OPERATIONS", fullName:"Operations Officer" } } }            │
│ HTTP:       200 OK                                                             │
├─────────────────────────────────────────────────────────────────────────────────┤
│ FRONTEND RESPONSE HANDLING                                                     │
│                                                                                │
│ File:       Login.tsx                                                          │
│ Actions:    const { token, user } = res.data.data                              │
│             AuthContext.login(token, user):                                     │
│               -> localStorage.setItem('tv_token', token)                       │
│               -> localStorage.setItem('tv_user', JSON.stringify(user))         │
│               -> dispatch({ type: 'LOGIN', token, user })                      │
│             navigate('/dashboard') via React Router                            │
│ Re-render:  AuthProvider re-renders -> ProtectedRoute sees isAuthenticated     │
│             -> Dashboard component mounts                                      │
│                                                                                │
│ ON ERROR:   catch(e) -> toast.error("Invalid credentials")                    │
│             setLoading(false) -> button re-enables                             │
└─────────────────────────────────────────────────────────────────────────────────┘
```

## API 2.2: User Registration — `POST /api/v1/auth/register`

```
Component:    Register.tsx
Handler:      handleSubmit(e: FormEvent)
API Call:     authApi.register({ username, password, fullName, email })
File:         src/api/index.ts line 25
Axios:        api.post('/auth/register', data)
HTTP:         POST /api/v1/auth/register

Controller:   AuthController.registerUser(@RequestBody RegisterRequest)
Service:      AuthServiceImpl.registerUser(request)
              -> BCryptPasswordEncoder.encode(rawPassword)
              -> UserRepository.save(newUser)
Database:     INSERT INTO users (username, password, role, full_name, email) VALUES (...)
Response:     { success:true, message:"User registered successfully", data:null }

Frontend:     toast.success("Registration successful") -> navigate('/login')
```

---

# SECTION 3: EXPORT BILLS MODULE APIs

## API 3.1: Fetch All Export Bills — `GET /api/v1/bills`

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│ FRONTEND                                                                       │
│                                                                                │
│ Component:  BillsCollections.tsx                                               │
│ Trigger:    useEffect(() => { fetchData() }, []) — on component mount          │
│ Handler:    fetchData() async function                                         │
│ State:      setLoading(true)                                                   │
│ API Call:   Promise.all([                                                      │
│               api.get('/bills'),           <-- THIS CALL                       │
│               api.get('/bills/collections'),                                   │
│               documentApi.getAll()                                             │
│             ])                                                                 │
│ File:       src/api/axios.ts (central instance)                                │
│ Interceptor: Reads tv_token -> Authorization: Bearer eyJhbG...                 │
│ HTTP:       GET http://localhost:8300/api/v1/bills                              │
├─────────────────────────────────────────────────────────────────────────────────┤
│ BACKEND                                                                        │
│                                                                                │
│ Security:   JwtAuthenticationFilter validates token, extracts ROLE_OPERATIONS  │
│ Controller: ExportBillController.getAllBills(Principal principal)               │
│             File: controller/ExportBillController.java line 53                 │
│             -> Reads user role from UserRepository                             │
│             -> If CLIENT: billService.getBillsByClientId(corporateClient.id)   │
│             -> If RM: billService.getBillsByRelationshipManagerId(user.id)     │
│             -> Else: billService.getAllBills()                                 │
│ Service:    ExportBillServiceImpl.getAllBills()                                │
│ Repository: ExportBillRepository.findAll()                                    │
│ Hibernate:  SELECT * FROM export_bills ORDER BY id DESC                       │
│ Database:   MySQL tradevault.export_bills                                     │
│ Response:   { success:true, message:"Export Bills fetched successfully",        │
│              data: [ { id:1, billNumber:"EXP-BILL-001", amount:150000,         │
│              status:"INITIATED", currency:"USD", ... }, ... ] }               │
│ HTTP:       200 OK                                                             │
├─────────────────────────────────────────────────────────────────────────────────┤
│ FRONTEND RESPONSE HANDLING                                                     │
│                                                                                │
│ Actions:    setBills(billsRes.data.data || [])                                │
│             setCollections(colRes.data.data || [])                             │
│             setAllDocuments(docsRes.data.data || [])                           │
│             setLoading(false)                                                  │
│ Re-render:  React batches all 4 state updates into 1 render cycle             │
│             Table renders with populated bill rows                             │
│                                                                                │
│ ON ERROR:   toast.error("Failed to load bills & collections")                 │
│             setLoading(false)                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

## API 3.2: Create Export Bill — `POST /api/v1/bills?clientId=1`

```
Component:    BillsCollections.tsx
Handler:      handleCreateBill(e: FormEvent)
State:        Form validated locally (amount, draweeName required)
API Call:     api.post('/bills?clientId=${clientIdToUse}', newBill)
Interceptor:  Authorization: Bearer <JWT>
HTTP:         POST /api/v1/bills?clientId=1
Body:         { billNumber:"EXP-BILL-4821", amount:"150000", currency:"USD",
              drawerName:"Acme Holdings", draweeName:"Delta Corp", maturityDate:"2026-09-15" }

Security:     @PreAuthorize("hasAnyRole('CLIENT','OPERATIONS','RELATIONSHIP_MANAGER','ADMIN')")
Controller:   ExportBillController.createBill(@RequestBody ExportBill, @RequestParam clientId, Principal)
              File: controller/ExportBillController.java line 91
              -> tradeSecurityService.checkClientAccess(clientId, principal)
Service:      ExportBillServiceImpl.createBill(bill, clientId, username)
              -> Sets status to INITIATED
              -> Runs SanctionsScreeningService.screenTransaction()
              -> If sanctions hit: throws IllegalStateException (COMPLIANCE_HOLD)
Repository:   ExportBillRepository.save(bill)
Hibernate:    INSERT INTO export_bills (bill_number, amount, currency, ...) VALUES (?, ?, ?, ...)
Database:     MySQL tradevault.export_bills -> new row with auto-generated ID
Response:     { success:true, data: { id:1042, billNumber:"EXP-BILL-4821", status:"INITIATED" } }

Frontend:     setBills(prev => [created, ...prev])
              setShowCreateBillModal(false)
              toast.success("Export Bill EXP-BILL-4821 registered successfully.")
Re-render:    Modal unmounts + new <tr> row prepended to table
```

## API 3.3: Update Export Bill Status — `PUT /api/v1/bills/{id}/status`

```
Component:    BillsCollections.tsx
Handler:      handleUpdateBillStatus(billId, newStatus, trackingStatus)
State:        setUpdatingStatus(true), setComplianceHoldMsg(null)
API Call:     api.put('/bills/${billId}/status', { status: newStatus, trackingStatus })
HTTP:         PUT /api/v1/bills/1042/status
Body:         { "status": "SENT_FOR_COLLECTION", "trackingStatus": "COURIER_DISPATCHED" }

Security:     @PreAuthorize("hasAnyRole('OPERATIONS','TRADE_OFFICER','ADMIN')")
Controller:   ExportBillController.updateBillStatus(@PathVariable id, @RequestBody Map, Principal)
              File: controller/ExportBillController.java line 141
Service:      ExportBillServiceImpl.updateBillStatus(id, statusEnum, trackingStatus, username)
              -> Validates status transition legality
              -> Runs SanctionsScreeningService screening check
              -> If COMPLIANCE_HOLD: throws IllegalStateException
Repository:   ExportBillRepository.save(updatedBill)
Hibernate:    UPDATE export_bills SET status='SENT_FOR_COLLECTION', tracking_status='...' WHERE id=1042
Response:     200 OK -> updated bill JSON  |  403 Forbidden -> COMPLIANCE_HOLD error

Frontend:     Success: setBills(prev => prev.map(b => b.id === billId ? updated : b))
              Hold:    setComplianceHoldMsg(msg) -> renders <ComplianceHoldPanel />
```

## API 3.4: Record Payment — `POST /api/v1/bills/{id}/payments`

```
Component:    BillsCollections.tsx
Handler:      handleRecordPayment(e: FormEvent)
API Call:     api.post('/bills/${selectedItem.id}/payments', paymentPayload)
HTTP:         POST /api/v1/bills/1042/payments
Body:         { "paymentAmount": "50000", "paymentDate": "2026-07-25", "paymentReference": "TXN-REF-001" }

Security:     @PreAuthorize("hasAnyRole('OPERATIONS','TREASURY','ADMIN')")
Controller:   ExportBillController.recordPayment(@PathVariable id, @RequestBody Map, Principal)
              File: controller/ExportBillController.java line 157
Service:      ExportBillServiceImpl.recordPayment(id, amount, date, reference, username)
              -> Creates BillPayment entity
              -> Updates ExportBill.paidAmount += paymentAmount
              -> Sets status: PARTIALLY_PAID or PAID (if fully settled)
Repository:   BillPaymentRepository.save(payment) + ExportBillRepository.save(bill)
Database:     INSERT INTO bill_payments ... + UPDATE export_bills SET paid_amount=..., status=...
Response:     { data: { id:1, paymentAmount:50000, settlementType:"PARTIAL", exportBill:{...} } }

Frontend:     setBills(prev => prev.map(b => b.id === updatedBill.id ? updatedBill : b))
              setShowPaymentModal(false)
              toast.success("Payment recorded (PARTIAL)")
              fetchPayments(selectedItem.id) -> refreshes payment history list
```

---

# SECTION 4: DOCUMENT MANAGEMENT MODULE APIs

## API 4.1: Upload Document — `POST /api/v1/export-bills/{id}/documents`

```
Component:    BillsCollections.tsx
Handler:      handleUploadDocumentSubmit(e: FormEvent)
Construct:    const formData = new FormData()
              formData.append('file', selectedPdfFile)
              formData.append('documentType', documentType)
State:        setUploadingDoc(true) -> spinner in upload modal
API Call:     exportBillApi.uploadDocument(selectedItem.id, formData)
              File: src/api/index.ts line 77
Axios:        api.post('/export-bills/1042/documents', formData,
              { headers: { 'Content-Type': 'multipart/form-data' } })
Interceptor:  Authorization: Bearer <JWT> appended
HTTP:         POST /api/v1/export-bills/1042/documents (multipart stream)

Security:     @PreAuthorize("hasAnyRole('CLIENT','OPERATIONS','ADMIN')")
Controller:   ExportBillController.uploadDocument(@PathVariable id,
              @RequestParam("file") MultipartFile, @RequestParam documentType, Principal)
              File: controller/ExportBillController.java line 105
Service:      ExportBillDocumentServiceImpl.uploadDocument(id, file, documentType, username)
              File: service/ExportBillDocumentServiceImpl.java line 51
              -> Validates file extension (.pdf, .png, .jpg, .jpeg, etc.)
              -> Reads file.getBytes() -> stores in entity.fileData (BLOB)
              -> Sets filePath = "MYSQL_BLOB"
              -> Sets reviewStatus = PENDING
Repository:   ExportBillDocumentRepository.save(doc)
Hibernate:    INSERT INTO export_bill_documents (file_name, file_data, file_size,
              document_type, uploaded_by, review_status, export_bill_id, ...)
Database:     MySQL tradevault.export_bill_documents -> binary LONGBLOB stored
Response:     { data: { id:5, fileName:"Invoice.pdf", reviewStatus:"PENDING" } }

Frontend:     setSelectedPdfFile(null) -> setShowUploadModal(false)
              fetchDocuments(selectedItem.id) -> refreshes document list
              toast.success("Document 'Invoice.pdf' uploaded successfully!")
```

## API 4.2: View Document — `GET /api/v1/documents/{id}/view`

```
Component:    PdfViewerModal.tsx (renders <iframe> pointing to stream URL)
Trigger:      User clicks "View" button on a document row
State:        setActiveDocForViewer(doc) -> PdfViewerModal mounts
URL Build:    documentApi.getViewUrl(doc.id)
              File: src/api/index.ts lines 91-94
              Returns: '/api/v1/documents/5/view?token=eyJhbG...'
Browser:      <iframe src="/api/v1/documents/5/view?token=eyJhbG..."> direct GET request

Security:     JwtAuthenticationFilter reads token from ?token= query param (line 64-67)
Controller:   DocumentController.viewDocument(@PathVariable id, Principal)
              File: controller/DocumentController.java line 81
Service:      ExportBillDocumentServiceImpl.loadDocumentAsResource(id)
              -> Loads fileData byte[] from MySQL BLOB column
              -> Returns ByteArrayResource wrapping raw bytes
Controller:   Returns ResponseEntity with Content-Type: application/pdf
              Header: Content-Disposition: inline; filename="Invoice.pdf"
Browser:      Native PDF viewer engine renders document inside <iframe>
```

## API 4.3: Review Document — `PUT /api/v1/documents/{id}/review`

```
Component:    PdfViewerModal.tsx
Handler:      handleReview(status) — Officer clicks "Accept" or "Request Clarification"
API Call:     documentApi.review(doc.id, { reviewStatus, remarks, invoiceVerified, ... })
              File: src/api/index.ts line 111
HTTP:         PUT /api/v1/documents/5/review
Body:         { "reviewStatus":"REVIEWED", "remarks":"All documents verified",
              "invoiceVerified":true, "amountVerified":true }

Security:     @PreAuthorize("hasAnyRole('OPERATIONS','TRADE_OFFICER','RELATIONSHIP_MANAGER','ADMIN')")
Controller:   DocumentController.reviewDocument(@PathVariable id, @RequestBody DocumentReviewDTO, Principal)
              File: controller/DocumentController.java line 107
Service:      ExportBillDocumentServiceImpl.reviewDocument(id, reviewDTO, username)
              File: service/ExportBillDocumentServiceImpl.java line 230
              -> Updates reviewStatus, verification flags, remarks
              -> Logs audit entry via AuditLogService
Repository:   ExportBillDocumentRepository.save(doc)
Hibernate:    UPDATE export_bill_documents SET review_status='REVIEWED', remarks=... WHERE id=5
Response:     { data: { id:5, reviewStatus:"REVIEWED", remarks:"All documents verified" } }

Frontend:     toast.success("Document review updated")
              onUpdate() callback -> parent BillsCollections calls fetchData()
              onClose() -> PdfViewerModal unmounts
              Parent table re-renders with updated status badge (green "REVIEWED")
```

---

# SECTION 5: COMPLIANCE MODULE APIs

## API 5.1: Fetch Compliance Cases — `GET /api/v1/compliance/cases`

```
Component:    ComplianceCases.tsx
Trigger:      useEffect(() => { fetchCases() }, []) on mount
API Call:     complianceApi.getCases()
              File: src/api/index.ts line 129
HTTP:         GET /api/v1/compliance/cases

Security:     @PreAuthorize("hasAnyRole('COMPLIANCE','ADMIN')")
Controller:   ComplianceController.getAllCases(Principal)
              File: controller/ComplianceController.java line 68
Service:      SanctionsScreeningServiceImpl.getAllCases()
Repository:   ComplianceCaseRepository.findAll()
Hibernate:    SELECT * FROM compliance_cases ORDER BY created_date DESC
Response:     { data: [ { id:55, caseNumber:"COMP-001", status:"OPEN", riskScore:85 } ] }

Frontend:     setCases(res.data.data || []) -> table renders compliance case rows
```

## API 5.2: Resolve Compliance Case — `PUT /api/v1/compliance/cases/{id}/resolve`

```
Component:    ComplianceCases.tsx
Handler:      handleResolveCase(caseId, decision, notes)
API Call:     complianceApi.resolveCase(caseId, { action: decision, remarks: notes })
              File: src/api/index.ts line 130
HTTP:         PUT /api/v1/compliance/cases/55/resolve
Body:         { "decision": "APPROVE", "notes": "Sanctions match is a false positive" }

Controller:   ComplianceController.resolveCase(@PathVariable caseId, @RequestBody Map, Principal)
              File: controller/ComplianceController.java line 76
Service:      SanctionsScreeningServiceImpl.resolveCase(caseId, decision, notes, username)
              -> Updates ComplianceCase status to RESOLVED
              -> Releases hold on linked ExportBill (status reverts from COMPLIANCE_HOLD)
              -> Logs audit trail entry
Repository:   ComplianceCaseRepository.save(resolved)
              ExportBillRepository.save(releasedBill)
Database:     UPDATE compliance_cases SET status='RESOLVED' ... WHERE id=55
              UPDATE export_bills SET status='INITIATED' WHERE id=1042
Response:     { data: { id:55, status:"RESOLVED", resolvedBy:"compliance_officer" } }

Frontend:     setCases(prev => prev.filter(c => c.id !== caseId)) -> removes row
              toast.success("Compliance case resolved")
```

---

# SECTION 6: ANALYTICS MODULE APIs

## API 6.1: Fetch Analytics Summary — `GET /api/v1/analytics/summary`

```
Component:    Dashboard.tsx
Trigger:      useEffect(() => { fetchAnalytics() }, []) on mount
API Call:     analyticsApi.getSummary()
              File: src/api/index.ts line 139
HTTP:         GET /api/v1/analytics/summary

Security:     @PreAuthorize("hasAnyRole('CLIENT','RELATIONSHIP_MANAGER',...,'ADMIN')")
Controller:   TradeAnalyticsController.getAnalyticsSummary(Principal, clientId, dateFrom, dateTo)
              File: controller/TradeAnalyticsController.java line 35
              -> Determines user role:
                 CLIENT -> analyticsService.getAnalyticsSummaryForClient(clientId)
                 RM     -> analyticsService.getAnalyticsSummaryForRelationshipManager(userId)
                 ELSE   -> analyticsService.getAnalyticsSummary(clientId, dateFrom, dateTo)
Service:      TradeAnalyticsServiceImpl.getAnalyticsSummary()
              -> Aggregates counts/totals across ExportBill, LetterOfCredit, BankGuarantee tables
Repository:   Multiple repositories queried (ExportBillRepository, LCRepository, BGRepository)
Hibernate:    SELECT COUNT(*), SUM(amount) FROM export_bills WHERE ...
              SELECT COUNT(*), SUM(amount) FROM letters_of_credit WHERE ...
Database:     MySQL tradevault (multi-table aggregation)
Response:     { data: { totalBills: 45, totalLCs: 12, totalBGs: 8,
              totalTradeVolume: 12500000, pendingCompliance: 3, ... } }

Frontend:     setAnalytics(res.data.data) -> Dashboard metric cards render
```

---

# SECTION 7: CORPORATE CLIENT MODULE APIs

## API 7.1: Fetch All Corporate Clients — `GET /api/v1/corporates`

```
Component:    CorporateManagement.tsx
API Call:     corporateApi.getAll()
              File: src/api/index.ts line 116
HTTP:         GET /api/v1/corporates

Controller:   CorporateController.getAllClients(Principal)
Service:      (Inline) CorporateClientRepository.findAll()
Database:     SELECT * FROM corporate_clients
Response:     { data: [ { id:1, companyName:"Acme Industrial Holdings", country:"India" } ] }

Frontend:     setClients(res.data.data) -> corporate client table renders
```

---

# SECTION 8: NOTIFICATION MODULE APIs

## API 8.1: Fetch Unread Notifications — `GET /api/v1/notifications/user/{id}/unread`

```
Component:    Layout.tsx (sidebar notification badge)
Trigger:      useEffect(() => { fetchNotifications() }, []) on Layout mount
API Call:     notificationsApi.getUnread(user.id)
              File: src/api/index.ts line 145
HTTP:         GET /api/v1/notifications/user/2/unread

Controller:   NotificationController.getUnreadNotifications(@PathVariable userId)
Service:      NotificationServiceImpl.getUnreadNotifications(userId)
Repository:   NotificationRepository.findByUserIdAndReadFalse(userId)
Hibernate:    SELECT * FROM notifications WHERE user_id=2 AND is_read=false
Response:     { data: [ { id:10, message:"Export Bill EXP-001 approved", read:false } ] }

Frontend:     setNotifications(res.data.data)
              setUnreadCount(res.data.data.length) -> badge count renders
```

---

# SECTION 9: AUDIT LOG MODULE APIs

## API 9.1: Fetch Audit Logs — `GET /api/v1/audit-logs`

```
Component:    AuditLedger.tsx
Trigger:      useEffect(() => { fetchLogs() }, [page, size, filters]) on mount/filter change
API Call:     auditApi.getAll({ page, size, ...filters })
              File: src/api/index.ts line 152
HTTP:         GET /api/v1/audit-logs?page=0&size=20

Controller:   AuditLogController.getAllLogs(@RequestParam params)
Service:      AuditLogServiceImpl.getAllLogs(params)
Repository:   AuditLogRepository.findAll(pageable)
Hibernate:    SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 20 OFFSET 0
Response:     { data: [ { id:1, action:"BILL_CREATED", username:"ops_user",
              timestamp:"2026-07-25T10:30:00" } ] }

Frontend:     setLogs(res.data.data) -> audit timeline table renders
              setTotalPages(...) -> pagination controls update
```

---

# SECTION 10: TRADE REPORTS MODULE APIs

## API 10.1: Generate Report — `POST /api/v1/reports/generate?scope=MONTHLY`

```
Component:    Reports.tsx
Handler:      handleGenerateReport(scope)
API Call:     reportsApi.generate(scope)
              File: src/api/index.ts line 158
HTTP:         POST /api/v1/reports/generate?scope=MONTHLY

Controller:   TradeReportController.generateReport(@RequestParam scope, Principal)
Service:      TradeReportServiceImpl.generateReport(scope, username)
              -> Aggregates trade data for specified scope (DAILY/WEEKLY/MONTHLY)
              -> Creates TradeReport entity with computed metrics
Repository:   TradeReportRepository.save(report)
Database:     INSERT INTO trade_reports (scope, generated_by, total_volume, ...) VALUES (...)
Response:     { data: { id:3, scope:"MONTHLY", totalVolume:8500000, generatedBy:"ops_user" } }

Frontend:     setReports(prev => [created, ...prev])
              toast.success("Monthly report generated")
```

---

# SECTION 11: COMPLETE CROSS-REFERENCE — API ENDPOINT MAP

| # | HTTP Method | Endpoint | Frontend File | API Service (`index.ts`) | Backend Controller | Backend Service |
|:--|:--|:--|:--|:--|:--|:--|
| 1 | POST | `/auth/login` | Login.tsx | `authApi.login` | AuthController | AuthServiceImpl |
| 2 | POST | `/auth/register` | Register.tsx | `authApi.register` | AuthController | AuthServiceImpl |
| 3 | GET | `/auth/me` | Profile.tsx | `authApi.me` | AuthController | AuthServiceImpl |
| 4 | PUT | `/auth/profile` | Profile.tsx | `authApi.updateProfile` | AuthController | AuthServiceImpl |
| 5 | GET | `/bills` | BillsCollections.tsx | `api.get('/bills')` | ExportBillController | ExportBillServiceImpl |
| 6 | POST | `/bills?clientId=` | BillsCollections.tsx | `api.post('/bills')` | ExportBillController | ExportBillServiceImpl |
| 7 | PUT | `/bills/{id}/status` | BillsCollections.tsx | `api.put('/bills/{id}/status')` | ExportBillController | ExportBillServiceImpl |
| 8 | POST | `/bills/{id}/payments` | BillsCollections.tsx | `api.post('/bills/{id}/payments')` | ExportBillController | ExportBillServiceImpl |
| 9 | GET | `/bills/{id}/payments` | BillsCollections.tsx | `api.get('/bills/{id}/payments')` | ExportBillController | ExportBillServiceImpl |
| 10 | GET | `/bills/collections` | BillsCollections.tsx | `api.get('/bills/collections')` | ExportBillController | ExportBillServiceImpl |
| 11 | POST | `/bills/collections?clientId=` | BillsCollections.tsx | `api.post('/bills/collections')` | ExportBillController | ExportBillServiceImpl |
| 12 | PUT | `/collections/{id}/status` | BillsCollections.tsx | `exportBillApi.updateCollectionStatus` | ExportBillController | ExportBillServiceImpl |
| 13 | PUT | `/export-bills/{id}/issue-collection` | BillsCollections.tsx | `exportBillApi.issueCollection` | ExportBillController | ExportBillServiceImpl |
| 14 | PUT | `/export-bills/{id}/send-to-bank` | BillsCollections.tsx | `exportBillApi.sendToBank` | ExportBillController | ExportBillServiceImpl |
| 15 | POST | `/export-bills/{id}/documents` | BillsCollections.tsx | `exportBillApi.uploadDocument` | ExportBillController | ExportBillDocumentServiceImpl |
| 16 | GET | `/export-bills/{id}/documents` | BillsCollections.tsx | `exportBillApi.getDocuments` | ExportBillController | ExportBillDocumentServiceImpl |
| 17 | GET | `/documents` | BillsCollections.tsx | `documentApi.getAll` | DocumentController | ExportBillDocumentServiceImpl |
| 18 | GET | `/documents/{id}/view` | PdfViewerModal.tsx | `documentApi.getViewUrl` | DocumentController | ExportBillDocumentServiceImpl |
| 19 | GET | `/documents/{id}/download` | BillsCollections.tsx | `documentApi.downloadBlob` | DocumentController | ExportBillDocumentServiceImpl |
| 20 | PUT | `/documents/{id}/review` | PdfViewerModal.tsx | `documentApi.review` | DocumentController | ExportBillDocumentServiceImpl |
| 21 | GET | `/lcs` | LCManagement.tsx | `lcApi.getAll` | LetterOfCreditController | LetterOfCreditServiceImpl |
| 22 | POST | `/lcs` | LCManagement.tsx | `lcApi.create` | LetterOfCreditController | LetterOfCreditServiceImpl |
| 23 | PUT | `/lcs/{id}/status` | LCManagement.tsx | `lcApi.updateStatus` | LetterOfCreditController | LetterOfCreditServiceImpl |
| 24 | GET | `/bgs` | BGManagement.tsx | `bgApi.getAll` | BankGuaranteeController | BankGuaranteeServiceImpl |
| 25 | POST | `/bgs` | BGManagement.tsx | `bgApi.create` | BankGuaranteeController | BankGuaranteeServiceImpl |
| 26 | PUT | `/bgs/{id}/status` | BGManagement.tsx | `bgApi.updateStatus` | BankGuaranteeController | BankGuaranteeServiceImpl |
| 27 | POST | `/bgs/{id}/claims` | BGManagement.tsx | `bgApi.fileClaim` | BankGuaranteeController | BankGuaranteeServiceImpl |
| 28 | GET | `/compliance/cases` | ComplianceCases.tsx | `complianceApi.getCases` | ComplianceController | SanctionsScreeningServiceImpl |
| 29 | PUT | `/compliance/cases/{id}/resolve` | ComplianceCases.tsx | `complianceApi.resolveCase` | ComplianceController | SanctionsScreeningServiceImpl |
| 30 | GET | `/compliance/screenings` | ComplianceCases.tsx | `complianceApi.getScreenings` | ComplianceController | SanctionsScreeningServiceImpl |
| 31 | GET | `/analytics/summary` | Dashboard.tsx | `analyticsApi.getSummary` | TradeAnalyticsController | TradeAnalyticsServiceImpl |
| 32 | GET | `/corporates` | CorporateManagement.tsx | `corporateApi.getAll` | CorporateController | (inline) |
| 33 | GET | `/notifications/user/{id}/unread` | Layout.tsx | `notificationsApi.getUnread` | NotificationController | NotificationServiceImpl |
| 34 | PUT | `/notifications/{id}/read` | Notifications.tsx | `notificationsApi.markRead` | NotificationController | NotificationServiceImpl |
| 35 | GET | `/audit-logs` | AuditLedger.tsx | `auditApi.getAll` | AuditLogController | AuditLogServiceImpl |
| 36 | GET | `/reports` | Reports.tsx | `reportsApi.getAll` | TradeReportController | TradeReportServiceImpl |
| 37 | POST | `/reports/generate` | Reports.tsx | `reportsApi.generate` | TradeReportController | TradeReportServiceImpl |
| 38 | GET | `/users` | UserManagement.tsx | `usersApi.getAll` | UserController | (inline) |

---
**End of Official TradeVault REST API End-to-End Execution Document**
