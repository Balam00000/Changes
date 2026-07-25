# TradeVault React Frontend Architectural Execution Document
**Client-Side Component Lifecycles, Hook Execution Orders, State Reconciliation & Execution Timelines**

---

## Executive Summary
This document provides a complete technical reference for the React 18 Single Page Application (SPA) frontend of **TradeVault** (`Sample/src`). It details the exact runtime mechanics triggered when a user interacts with the user interface—from native event registration down to Fiber reconciliation, state batching, network dispatch, promise resolution, Virtual DOM diffing, and final DOM painting.

---

# SECTION 1: REACT 18 CORE ARCHITECTURE & EXECUTION MECHANICS

## 1.1 Root Component Lifecycle & Hierarchy Tree

```
                                [ index.html ]
                                       │
                                       ▼
                                 [ main.tsx ]
                         ReactDOM.createRoot(#root)
                                       │
                                       ▼
                              [ <AuthProvider> ]
                     (Instantiates Global Auth Context)
                                       │
                                       ▼
                             [ <BrowserRouter> ]
                        (HTML5 History API Listener)
                                       │
                                       ▼
                                  [ <App> ]
                          (Route Definitions & Layout)
                                       │
                    ┌──────────────────┴──────────────────┐
                    │                                     │
                    ▼                                     ▼
          [ <ProtectedRoute> ]                  [ Unauthenticated ]
        (Role & Token Evaluator)                   - <Login />
                    │                              - <Register />
                    ▼
            [ Page Container ]
      (e.g., <BillsCollections />)
                    │
         ┌──────────┴──────────┐
         ▼                     ▼
[ Modal Components ]   [ Presentational UI ]
- <PdfViewerModal />   - <ComplianceHoldPanel />
```

## 1.2 The Complete Button-Click-to-UI-Update Execution Cycle

When an interactive element (e.g., "Register Export Bill" or "Upload PDF") is clicked by a user, React processes the interaction through 10 deterministic execution phases:

```
+-------------------------------------------------------------------------------------------------------+
| PHASE 1: NATIVE BROWSER EVENT CAPTURE                                                                 |
|   - Browser captures OS mouse click on HTML element (<button>).                                       |
|   - Event bubbles up to root document container (#root).                                              |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
| PHASE 2: SYNTHETIC EVENT WRAPPING                                                                     |
|   - React SyntheticEvent system intercepts event.                                                     |
|   - Wraps native Event object, normalizes cross-browser properties, and invokes JSX handler e.g. onClick.|
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
| PHASE 3: COMPONENT EVENT HANDLER EXECUTION                                                            |
|   - JavaScript function e.g. handleCreateBill(e) executes inside component scope.                     |
|   - e.preventDefault() prevents native form browser submission page reload.                            |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
| PHASE 4: STATE MUTATION & DISPATCH                                                                    |
|   - State setter function e.g. setUploadingDoc(true) is invoked.                                      |
|   - React enqueues update object into Fiber hook linked list queue.                                   |
|   - Fiber node is marked DIRTY with render priority lane (SyncLane).                                  |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
| PHASE 5: REACT 18 BATCHING & FIBER RECONCILIATION (RENDER PHASE)                                      |
|   - React aggregates pending state updates in current event loop tick.                                |
|   - Constructs new Virtual DOM tree representing updated state.                                        |
|   - Runs reconciliation algorithm (Fiber diffing) comparing new VDOM against current Fiber tree.      |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
| PHASE 6: DOM COMMIT & UI PAINT (COMMIT PHASE)                                                         |
|   - React synchronously applies computed layout diffs to Real Browser DOM.                            |
|   - Browser layout engine recalculates styles (Reflow) and paints pixels (Repaint).                   |
|   - UI displays loading spinners / disabled button states.                                           |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
| PHASE 7: ASYNC API DISPATCH (AXIOS INTERCEPTOR)                                                        |
|   - Async function invokes API service call e.g. exportBillApi.uploadDocument().                       |
|   - Central Axios instance (axios.ts) intercepts outbound request.                                    |
|   - Reads 'tv_token' from localStorage & injects "Authorization: Bearer <token>" header.              |
|   - Browser network engine sends HTTP request across network to backend.                              |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
| PHASE 8: NETWORK PROMISE RESOLUTION / REJECTION                                                       |
|   - Backend processes request and returns HTTP 200 OK (or 4xx/5xx error).                             |
|   - Axios response interceptor intercepts incoming response packet.                                   |
|   - If 401: Clears tokens and redirects to /login.                                                    |
|   - If 200: Unwraps data payload and resolves JS Promise.                                             |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
| PHASE 9: SUCCESS / ERROR STATE UPDATES                                                                |
|   - Async await unblocks. In try block: setBills(prev => [newBill, ...prev]), setUploadingDoc(false). |
|   - In catch block: toast.error(message), setComplianceHoldMsg(msg).                                  |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
| PHASE 10: SECONDARY RE-RENDER & NOTIFICATION PAINT                                                    |
|   - React reconciles final state, updates Real DOM to hide spinner, renders new table row,             |
|   - Triggers react-hot-toast DOM notification toast alert.                                            |
+-------------------------------------------------------------------------------------------------------+
```

---

# SECTION 2: HOOK EXECUTION ORDER & MEMORY PERSISTENCE

React executes hooks sequentially based on their exact declaration order in the component function body. On initial mount, React constructs a linked list of hook objects on the component's Fiber node (`fiber.memoizedState`).

## 2.1 Hook Linked List Fiber Storage

```
[ Component Fiber Node: BillsCollections ]
  │
  ├── memoizedState ───► [ Hook 1: useState(bills) ]
  │                           │
  │                           ├── memoizedState: [ { id: 1042, billNumber: "EXP-8821" } ]
  │                           ├── queue: null
  │                           └── next ───► [ Hook 2: useState(collections) ]
  │                                              │
  │                                              ├── memoizedState: []
  │                                              └── next ───► [ Hook 3: useState(loading) ]
  │                                                                 │
  │                                                                 ├── memoizedState: false
  │                                                                 └── next ───► [ Hook 4: useEffect(fetchData) ]
  │                                                                                  │
  │                                                                                  ├── memoizedState: { create: fn, deps: [] }
  │                                                                                  └── next ───► ...
```

## 2.2 Execution Order Matrix for `BillsCollections.tsx`

| Order | Hook Invocation | Purpose & Storage State | Behavior On Re-render |
| :---: | :--- | :--- | :--- |
| **1** | `useAuth()` | Calls `useContext(AuthContext)`. Reads global `user` principal and token. | Returns current context value. Re-renders component if context updates. |
| **2** | `useState<any[]>([])` | Local state for `bills` array. | Retains current `bills` array from Fiber node. |
| **3** | `useState<any[]>([])` | Local state for `collections` array. | Retains current `collections` array from Fiber node. |
| **4** | `useState<boolean>(true)` | Local state for initial page `loading` spinner. | Retains current boolean flag. |
| **5** | `useState<'bills'\|...>` | Local state for active tab selection (`activeTab`). | Retains active tab string. |
| **6** | `useState<any\|null>(null)`| Local state for `selectedItem` drawer inspection. | Retains selected bill/collection item object. |
| **7** | `useState<boolean>(false)`| Local state for `updatingStatus` processing indicator. | Retains status updating flag. |
| **8** | `useState<string\|null>` | Local state for `complianceHoldMsg` alert message. | Retains compliance hold error text. |
| **9** | `useState<Document[]>` | Local state for bill-specific `documents`. | Retains documents list for active bill. |
| **10** | `useState<Document[]>` | Local state for `allDocuments` system-wide vault. | Retains global document collection list. |
| **11** | `useState<File\|null>` | Local state for `selectedPdfFile` binary selection. | Retains selected file object from File input. |
| **12** | `useEffect(..., [])` | Mount effect: Invokes `fetchData()` to load bills from backend. | Dependency array `[]` is empty. Skipped on re-renders; runs only once on mount. |
| **13** | `useEffect(..., [id])` | Active item effect: Invokes `fetchDocuments()` & `fetchPayments()`. | Compares `selectedItem?.id` using `Object.is()`. Runs only when selected item changes. |

---

# SECTION 3: DETAILED FEATURE EXECUTION FLOWS

## FEATURE 1: USER AUTHENTICATION & LOGIN FLOW (`Login.tsx`)

### Execution Flow Diagram

```
[ User Enters Credentials & Clicks 'Sign In' ]
                      │
                      ▼
            handleSubmit(e: FormEvent)
                      │
                      ▼
          setLoading(true) [State Change]
                      │
                      ▼
         React Rerenders -> Spinners Show
                      │
                      ▼
           AuthContext.login(user, pass)
                      │
                      ▼
    api.post('/auth/login', { username, password })
                      │
                      ▼
           Axios Sends Request to Backend
                      │
            ┌─────────┴─────────┐
            │ 200 OK            │ 401 Unauthorized
            ▼                   ▼
   Extract JWT Token    Catch Axios Error
            │                   │
            ▼                   ▼
   localStorage.setItem toast.error("Invalid credentials")
   ('tv_token', token)          │
            │                   ▼
            ▼           setLoading(false)
   Update AuthContext           │
   setToken & setUser           ▼
            │           React Rerenders -> Hide Spinner
            ▼
   navigate('/dashboard')
```

### Detailed Timeline & Mechanics

1. **Component Render Phase**:
   - `Login.tsx` renders first when browser navigates to `/login`.
   - `useAuth()` hook accesses `AuthContext`.
   - Local state initialized: `username` (`""`), `password` (`""`), `loading` (`false`), `errorMsg` (`null`).

2. **User Interaction**:
   - User inputs text into credentials fields. `onChange` triggers `setUsername(e.target.value)` and `setPassword(e.target.value)`.
   - React updates local state and re-renders form inputs controlled values.
   - User clicks **"Sign In to TradeVault"** button.

3. **Event & Function Execution**:
   - Browser fires `onSubmit` event on `<form>`.
   - `handleSubmit(e: FormEvent)` function executes in `Login.tsx`.
   - `e.preventDefault()` suppresses native page navigation.

4. **Loading State Mutation**:
   - `setLoading(true)` is called.
   - React marks component Fiber dirty, executes Virtual DOM diffing, and updates DOM to show loading spinner on submit button.

5. **API & Axios Execution**:
   - `login(username, password)` function inside `AuthContext.tsx` is called.
   - `api.post('/auth/login', { username, password })` is executed.
   - Axios Request Interceptor checks for token (none exists yet; skips Authorization header).
   - Network payload dispatched to `POST http://localhost:8300/api/v1/auth/login`.

6. **Response & State Handling**:
   - **Success Path (HTTP 200 OK)**:
     - Response returns JSON payload: `{ success: true, data: { token: "eyJhbG...", user: { username: "ops_user", role: "OPERATIONS" } } }`.
     - `AuthContext` executes:
       - `localStorage.setItem('tv_token', token)`
       - `localStorage.setItem('tv_user', JSON.stringify(user))`
       - `setToken(token)`
       - `setUser(user)`
     - React re-renders component tree wrapped by `<AuthProvider>`.
     - `navigate('/dashboard')` updates React Router history state, mounting `<Dashboard />` component.
   - **Failure Path (HTTP 401 Unauthorized)**:
     - Axios Response Interceptor receives 401 response and rejects promise.
     - `catch (err)` block in `Login.tsx` executes.
     - `toast.error("Invalid username or password")` renders error notification toast.
     - `setLoading(false)` updates state, triggering re-render to restore button text.

---

## FEATURE 2: EXPORT BILL REGISTRATION & INITIAL DRAFT CREATION (`BillsCollections.tsx`)

### Execution Flow Diagram

```
[ User Fills Registration Modal & Clicks 'Submit Registration' ]
                               │
                               ▼
                   handleCreateBill(e: FormEvent)
                               │
                               ▼
                  Form Validation Verification
                               │
            ┌──────────────────┴──────────────────┐
            │ Valid                               │ Invalid
            ▼                                     ▼
   setUploadingDoc(true)                 toast.error("Fill required fields")
            │                                     │
            ▼                                     ▼
  React Rerenders Modal                  Halt Execution
            │
            ▼
   api.post('/bills?clientId=1', newBill)
            │
            ▼
   Axios Interceptor Injects 'Authorization: Bearer <JWT>'
            │
            ▼
   HTTP POST Packet Sent to Backend
            │
            ┌──────────────────┴──────────────────┐
            │ 200 OK                              │ Error (400 / 403 / 500)
            ▼                                     ▼
   Created Bill Object Returned          Catch Exception
            │                                     │
            ▼                                     ▼
   setBills(prev => [created, ...prev])  toast.error(err.message)
            │                                     │
            ▼                                     ▼
   setShowCreateBillModal(false)         setUploadingDoc(false)
            │
            ▼
   toast.success("Bill Registered!")
            │
            ▼
   React Reconciliation & DOM Update (New row rendered in table)
```

### Detailed Timeline & Mechanics

1. **Initial Page Mount**:
   - User navigates to `/bills`. `<ProtectedRoute>` verifies `user.role` includes `'OPERATIONS'` or `'CLIENT'`.
   - `<BillsCollections />` page component mounts.
   - Hooks execute in strict sequential order (Hooks 1 to 13).
   - `useEffect(fetchData, [])` executes once on mount:
     - Sets `loading = true`.
     - Calls `Promise.all([ api.get('/bills'), api.get('/bills/collections'), documentApi.getAll() ])`.
     - Data populates `bills`, `collections`, `allDocuments` states; `loading` set to `false`.
     - React renders table with populated bill records.

2. **Modal Interaction**:
   - User clicks **"Register Export Bill"** button.
   - `resetBillForm()` generates auto-incremented bill number (`EXP-BILL-XXXX`).
   - `setShowCreateBillModal(true)` mutates state.
   - React reconciles Virtual DOM and mounts form modal UI.

3. **Form Submission Execution**:
   - User fills form fields (`amount`, `draweeName`, `maturityDate`) and clicks **"Submit Registration"**.
   - `handleCreateBill(e)` function executes.
   - Client checks: verifies `corporateClientId` and required form fields.

4. **API Request Dispatch**:
   - `api.post('/bills?clientId=1', newBill)` is invoked.
   - Axios Request Interceptor intercepts request, reads `tv_token` from `localStorage`, and injects header: `Authorization: Bearer eyJhbGci...`.
   - Browser transmits JSON payload to `http://localhost:8300/api/v1/bills`.

5. **Response Resolution & Re-render**:
   - Backend persists record in MySQL database and returns HTTP 200 OK with created entity JSON.
   - Promise resolves in `handleCreateBill`.
   - State setters execute:
     - `setBills(prev => [created, ...prev])` prepends new bill to array.
     - `setShowCreateBillModal(false)` closes modal.
   - React 18 automatic batching combines both state updates into 1 re-render cycle:
     - Virtual DOM computes diff: adds 1 new `<tr>` table row and unmounts modal.
     - Real DOM updated in single layout pass.
     - `toast.success("Export Bill registered successfully")` displays notification.

---

## FEATURE 3: PDF DOCUMENT UPLOAD & IN-STORAGE DB PERSISTENCE (`BillsCollections.tsx` & `PdfViewerModal.tsx`)

### Execution Flow Diagram

```
[ User Selects PDF File & Clicks 'Upload Document' ]
                          │
                          ▼
            handlePdfFileSelect(e: ChangeEvent)
                          │
                          ▼
      Format Validation (.pdf, .png, .jpg allowed)
                          │
            ┌─────────────┴─────────────┐
            │ Valid Format              │ Invalid Format
            ▼                           ▼
  setSelectedPdfFile(file)      toast.error("Unsupported format")
            │                           │
            ▼                           ▼
  handleUploadDocumentSubmit    Reset File Input
            │
            ▼
  Construct JS FormData Object:
  formData.append('file', file)
  formData.append('documentType', type)
            │
            ▼
  setUploadingDoc(true) [State Change]
            │
            ▼
  exportBillApi.uploadDocument(billId, formData)
            │
            ▼
  Axios Interceptor Sets Header: 'Content-Type': 'multipart/form-data'
            │
            ▼
  HTTP Multipart Stream Sent to Backend
            │
            ┌───────────────────────────┴───────────────────────────┐
            │ 200 OK (DB BLOB Persisted)                            │ Error (400 / 500)
            ▼                                                       ▼
  fetchDocuments(selectedItem.id)                          Catch Exception
            │                                                       │
            ▼                                                       ▼
  setDocuments(updatedList)                                toast.error("Upload failed")
            │                                                       │
            ▼                                                       ▼
  setShowUploadModal(false)                                setUploadingDoc(false)
            │
            ▼
  toast.success("Document uploaded!")
```

### Detailed Timeline & Mechanics

1. **File Selection Phase**:
   - User selects an Export Bill from table (`selectedItem` set to active bill).
   - User clicks **"Add File"** / **"Upload Document"**. `setShowUploadModal(true)` renders upload dialog.
   - User selects a file via file input element.
   - `handlePdfFileSelect(e: ChangeEvent<HTMLInputElement>)` executes:
     - Reads `e.target.files[0]`.
     - Validates extension against allowed list (`.pdf`, `.png`, `.jpg`, `.jpeg`, `.docx`).
     - If valid: `setSelectedPdfFile(file)` updates local state.
     - If invalid: Shows error toast and clears file input value.

2. **Multipart Payload Construction**:
   - User clicks **"Submit Upload"**.
   - `handleUploadDocumentSubmit(e: FormEvent)` executes.
   - JavaScript constructs native `FormData` instance:
     ```typescript
     const formData = new FormData();
     formData.append('file', selectedPdfFile);
     formData.append('documentType', documentType);
     ```

3. **Network Dispatch**:
   - `setUploadingDoc(true)` updates loading state, rendering spinner inside modal.
   - `exportBillApi.uploadDocument(selectedItem.id, formData)` calls `api.post('/bills/{id}/documents', formData)`.
   - Axios Request Interceptor attaches `Authorization: Bearer <token>`.
   - Axios automatically formats HTTP header to `Content-Type: multipart/form-data; boundary=----WebKitFormBoundary...`.

4. **Response & Document Vault Update**:
   - Backend saves binary file bytes into MySQL database `LONGBLOB` column and returns metadata JSON.
   - `handleUploadDocumentSubmit` catches 200 OK response.
   - Invokes `fetchDocuments(selectedItem.id)` to reload active bill's document list.
   - State setters execute:
     - `setDocuments(res.data.data)`
     - `setSelectedPdfFile(null)`
     - `setShowUploadModal(false)`
     - `setUploadingDoc(false)`
   - React reconciles Virtual DOM: Document table in side drawer re-renders showing new document badge, reviewer status (`PENDING`), and action buttons (**View**, **Download**).

---

## FEATURE 4: IN-BROWSER PDF DOCUMENT PREVIEW & OFFICER REVIEW (`PdfViewerModal.tsx`)

### Execution Flow Diagram

```
[ User Clicks 'View Document' Button ]
                  │
                  ▼
  setActiveDocForViewer(doc) [State Change]
                  │
                  ▼
  React Mounts <PdfViewerModal document={doc} />
                  │
                  ▼
  Modal Constructs Dynamic Backend Stream URL:
  /api/v1/documents/{id}/view
                  │
                  ▼
  Render <iframe> / <object> Container
                  │
                  ▼
  Browser Requests PDF Stream from Backend
                  │
                  ▼
  Native Browser PDF Engine Renders Page Preview
                  │
       ┌──────────┴──────────┐
       │ Trade Officer Action│
       ▼                     ▼
  Click 'Verify & Accept'  Click 'Request Clarification'
       │                     │
       ▼                     ▼
  handleReview("REVIEWED") handleReview("CLARIFICATION_REQUIRED")
       │                     │
       └──────────┬──────────┘
                  ▼
  setSubmittingReview(true)
                  │
                  ▼
  documentApi.review(doc.id, { reviewStatus, remarks })
                  │
                  ▼
  Axios Sends PUT Request to Backend
                  │
                  ▼
  Backend Updates Record in MySQL DB
                  │
                  ▼
  onUpdate() callback executed -> Refreshes Parent Table
                  │
                  ▼
  onClose() -> Unmounts Modal
```

### Detailed Timeline & Mechanics

1. **Viewer Modal Mount**:
   - User clicks **"View"** button next to a document record.
   - `setActiveDocForViewer(doc)` state setter executes in `BillsCollections.tsx`.
   - React reconciliation mounts `<PdfViewerModal document={doc} onClose={...} onUpdate={...} />`.

2. **Binary Stream Rendering**:
   - `PdfViewerModal` computes document stream endpoint URL: `http://localhost:8300/api/v1/documents/{id}/view`.
   - Modal renders layout with metadata header, zoom controls, review checklist (for Officers), and an `<iframe>` container pointing to the stream URL.
   - Browser makes HTTP GET request with Bearer JWT token to backend.
   - Backend reads byte array from MySQL database `LONGBLOB` column and streams raw PDF bytes with header `Content-Type: application/pdf`.
   - Browser's built-in PDF viewer engine renders document pages inside the iframe.

3. **Officer Review Submission**:
   - Trade Officer checks verification items (Invoice Verified, Amount Verified, Beneficiary Verified) and enters review remarks.
   - Officer clicks **"Accept Document"** or **"Require Clarification"**.
   - `handleReview(status)` executes in `PdfViewerModal.tsx`.
   - `setSubmittingReview(true)` updates local modal state, displaying loading spinner on action buttons.

4. **API Update & Parent Callback**:
   - `documentApi.review(doc.id, reviewPayload)` sends HTTP PUT request to `/api/v1/documents/{id}/review`.
   - Upon receiving HTTP 200 OK, `toast.success("Document review updated")` fires.
   - `onUpdate()` callback function prop executes, triggering `fetchData()` in parent `BillsCollections` component.
   - `onClose()` unmounts modal. Parent table re-renders displaying updated status badge (*REVIEWED* in green or *CLARIFICATION_REQUIRED* in red).

---

## FEATURE 5: SANCTIONS SCREENING & COMPLIANCE HOLD RESOLUTION (`ComplianceCases.tsx`)

### Execution Flow Diagram

```
[ Trade Officer Advances Bill Status ]
                  │
                  ▼
  api.put('/bills/1042/status', { status: "SENT_FOR_COLLECTION" })
                  │
                  ▼
  Backend Runs Automated Sanctions Engine
                  │
       ┌──────────┴──────────┐
       │ Sanctions Match     │ No Match
       ▼                     ▼
  Backend Throws 403       Workflow Advances
  COMPLIANCE_HOLD Error    Return 200 OK
       │
       ▼
  Axios Interceptor Rejects Promise
       │
       ▼
  catch (e) block in BillsCollections executes
       │
       ▼
  setComplianceHoldMsg(e.message)
       │
       ▼
  React Rerenders -> Displays <ComplianceHoldPanel /> Banner
       │
       ▼
  Compliance Officer Navigates to /compliance
       │
       ▼
  <ComplianceCases /> Page Mounts & Fetches Pending Cases
       │
       ▼
  Officer Clicks 'Approve / Override Hold'
       │
       ▼
  api.put('/compliance/cases/55/resolve', { resolutionNotes })
       │
       ▼
  Backend Updates DB (Case RESOLVED, Bill Released)
       │
       ▼
  React State Updates -> Case Cleared from Table
```

### Detailed Timeline & Mechanics

1. **Hold Interception Event**:
   - Operational user attempts to advance Export Bill status (`handleUpdateBillStatus`).
   - Backend `SanctionsScreeningServiceImpl` detects a sanctions list match on drawer/drawee names.
   - Backend throws `IllegalStateException("COMPLIANCE_HOLD: Trade counterparty flagged on sanctions watch list")`.
   - `GlobalExceptionHandler` converts exception to HTTP 403 Forbidden.

2. **Frontend Hold State Handling**:
   - Axios receives HTTP 403 response. Promise rejected.
   - `catch` block in `BillsCollections.tsx` executes:
     - Inspects error message string for `"COMPLIANCE_HOLD"`.
     - `setComplianceHoldMsg(msg)` updates local state.
   - React Virtual DOM reconciles and renders `<ComplianceHoldPanel message={complianceHoldMsg} />` banner component with warning icons and action instructions.

3. **Compliance Officer Resolution**:
   - Compliance Officer logs in and navigates to `/compliance`.
   - `<ComplianceCases.tsx>` page component mounts.
   - `useEffect` fetches all compliance cases via `api.get('/compliance/cases')`.
   - Page displays table of flagged cases with risk scores and matched entity details.
   - Officer selects case and clicks **"Approve Transaction Override"**.

4. **Resolution Submission & State Synchronization**:
   - `handleResolveCase(caseId, 'APPROVED')` function executes.
   - Issues HTTP PUT to `/api/v1/compliance/cases/{id}/resolve`.
   - Backend updates `compliance_cases` status to `RESOLVED`, clears hold on `export_bills`, and records audit entry.
   - Frontend receives HTTP 200 OK response.
   - `setCases(prev => prev.filter(c => c.id !== caseId))` removes resolved case from state list.
   - React reconciles Virtual DOM and updates table view in real-time.

---

# SECTION 4: ERROR HANDLING & EDGE CASE ARCHITECTURE

## 4.1 Global Error Handling Matrix

| Error Scenario | Originating Layer | Interception Point | React Client Response & Recovery Action |
| :--- | :--- | :--- | :--- |
| **HTTP 401 Unauthorized** (Expired JWT token) | Backend Spring Security Filter | Axios Response Interceptor (`axios.ts`) | Clears `tv_token` and `tv_user` from `localStorage`. Programmatically forces window navigation to `/login`. |
| **HTTP 403 Forbidden** (Role restriction / Compliance Hold) | Backend Controller / Security | Axios Response Interceptor / Component `catch` block | Toast error notification displayed. If compliance hold, sets `complianceHoldMsg` state and renders `<ComplianceHoldPanel />`. |
| **HTTP 400 Bad Request** (Form validation / Constraint failure) | Backend `@RestControllerAdvice` | Component `catch` block | Unpacks backend error message payload and renders `toast.error(message)`. Keeps form modal open for user editing. |
| **HTTP 500 Internal Error** (Server failure) | Backend Server | Component `catch` block | Catches generic exception, displays toast: `"An unexpected error occurred on the server"`, resets loading flags. |
| **Network Disconnection / Timeout** (20s limit) | Browser / Axios Client | Axios `AxiosError` handler | Rejects promise with network timeout message. UI displays retry button without crashing component tree. |
| **Unsupported File Format Upload** | Client Browser File API | `handlePdfFileSelect` in `BillsCollections.tsx` | Validates extension on client before network dispatch. Shows error toast and clears file input target. |

---

# SECTION 5: PERFORMANCE OPTIMIZATION & RE-RENDER PREVENTIONS

1. **Automatic State Batching**: React 18 aggregates multiple synchronous and asynchronous state updates inside event handlers (`setBills`, `setCollections`, `setLoading`) into a single render frame, avoiding sequential multi-pass DOM updates.
2. **Context Provider Isolation**: `AuthContext` exposes only authentication credentials (`user`, `token`, `login`, `logout`). Page data collections (`bills`, `documents`) are kept inside local page component states to prevent global application re-render cascades.
3. **Lazy PDF Stream Loading**: PDF binary bytes are fetched on demand via `<iframe>` stream URLs only when `<PdfViewerModal>` is mounted, preventing heavy file payload downloads during table list rendering.
4. **Conditional Modal Mounting**: Modals (`<PdfViewerModal>`, `<ComplianceHoldPanel>`) are wrapped inside Framer Motion `<AnimatePresence>` and conditionally rendered (`{activeDoc && <PdfViewerModal />}`), ensuring unmounted modal DOM elements consume zero memory.

---
**End of Official TradeVault React Frontend Architectural Execution Document**
