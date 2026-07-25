# TradeVault Enterprise Platform Technical Execution Document
**Enterprise Trade Finance & Corporate Banking Application Architecture and Execution Reference**

---

## Document Metadata
- **Application Name**: TradeVault (Trade Finance & Corporate Banking Platform)
- **Target Audience**: Enterprise Architects, Technical Lead Engineers, Audit & Compliance Testers, System Integrators, Interview Candidates
- **Core Modules**: Compliance & Sanctions Screening, Analytics & Intelligence, Export Bills Collection & Settlement, Letter of Credit (LC) Management, Bank Guarantee (BG) Issuance
- **Frontend Stack**: React 18, TypeScript, React Router v6, Axios, Tailwind CSS, Lucide React, Framer Motion
- **Backend Stack**: Java 17, Spring Boot 3.x, Spring Security 6, JWT Authentication, Spring Data JPA / Hibernate, PostgreSQL, Maven

---

# SECTION 1: HIGH-LEVEL PROJECT ARCHITECTURE

## 1.1 Enterprise Overview
TradeVault is a multi-tier enterprise Trade Finance and Corporate Banking application designed to facilitate international trade settlements, letters of credit (LC), bank guarantees (BG), export bill collections, document verifications, and automated sanctions screening.

## 1.2 Repository & Directory Layout

### Frontend Layout (`d:\Final_Application\Sample`)
```
Sample/
├── index.html                  # HTML5 Entry point container (<div id="root">)
├── vite.config.js              # Vite bundling, HMR, proxy configuration
├── package.json                # NPM dependency management & build scripts
├── src/
│   ├── main.tsx                # Client entry point; mounts React DOM & Context Providers
│   ├── App.tsx                 # Root router configuration & Protected Route declarations
│   ├── api/
│   │   ├── axios.ts            # Centralized Axios instance with JWT Interceptors & 401 handling
│   │   └── index.ts            # Modularized API service calls (auth, exportBillApi, documentApi)
│   ├── context/
│   │   └── AuthContext.tsx     # Context API managing user state, tokens, & authentication lifecycle
│   ├── pages/                  # Page-level components
│   │   ├── Login.tsx           # User authentication form
│   │   ├── Dashboard.tsx       # Corporate executive & officer metrics dashboard
│   │   ├── BillsCollections.tsx # Export Bills registration, tracking & payment settlement
│   │   ├── ComplianceCases.tsx # Sanctions screening & AML hold resolution
│   │   ├── LCManagement.tsx    # Letter of Credit lifecycle operations
│   │   ├── BGManagement.tsx    # Bank Guarantee issuance & claim tracking
│   │   ├── Reports.tsx         # Trade analytics & aggregated financial reporting
│   │   └── AuditLedger.tsx     # Immutable system-wide audit logging panel
│   ├── components/             # Reusable UI components
│   │   ├── ComplianceHoldPanel.tsx # UI banner for compliance restriction alerts
│   │   └── PdfViewerModal.tsx  # In-browser document viewer with zoom/review controls
│   └── types.ts                # TypeScript interface definitions (ExportBill, User, etc.)
```

### Backend Layout (`d:\Final_Application\backend`)
```
backend/
├── pom.xml                     # Maven dependency descriptor (Spring Boot, Security, JPA, PostgreSQL)
└── src/
    └── main/
        ├── java/com/tradevault/
        │   ├── TradeVaultApplication.java # Spring Boot entry point (@SpringBootApplication)
        │   ├── config/
        │   │   ├── SecurityConfig.java            # Spring Security 6 filter chain & CORS rules
        │   │   ├── JwtAuthenticationFilter.java  # Custom OncePerRequestFilter for Bearer JWT
        │   │   ├── JwtTokenProvider.java          # JJWT token generation, parsing, & validation
        │   │   ├── DatabaseSeedInitializer.java   # Startup database seeder
        │   │   └── OpenApiConfig.java             # Swagger/OpenAPI documentation configuration
        │   ├── controller/                        # REST Controllers (@RestController)
        │   │   ├── AuthController.java
        │   │   ├── ExportBillController.java
        │   │   ├── DocumentController.java
        │   │   ├── ComplianceController.java
        │   │   └── TradeAnalyticsController.java
        │   ├── service/                           # Business logic abstraction & implementations
        │   │   ├── ExportBillService.java / ExportBillServiceImpl.java
        │   │   ├── ExportBillDocumentService.java / ExportBillDocumentServiceImpl.java
        │   │   ├── SanctionsScreeningService.java / SanctionsScreeningServiceImpl.java
        │   │   └── TradeAnalyticsService.java / TradeAnalyticsServiceImpl.java
        │   ├── repository/                        # Spring Data JPA Data Access Objects
        │   │   ├── ExportBillRepository.java
        │   │   ├── ExportBillDocumentRepository.java
        │   │   └── UserRepository.java
        │   ├── entity/                            # JPA ORM Entities (@Entity)
        │   │   ├── ExportBill.java
        │   │   ├── ExportBillDocument.java
        │   │   ├── ComplianceCase.java
        │   │   └── User.java
        │   ├── dto/                               # Data Transfer Objects
        │   │   ├── ApiResponse.java
        │   │   └── DocumentReviewDTO.java
        │   └── exception/                         # Global Exception Handlers
        │       └── GlobalExceptionHandler.java
        └── resources/
            ├── application.properties             # Spring datasource, Hibernate, JWT secret config
            └── db/migration/                      # Flyway SQL migrations (if enabled)
```

## 1.3 High-Level Data Flow ASCII Diagram

```
+---------------------------------------------------------------------------------------------------+
|                                        CLIENT BROWSER (REACT)                                     |
|                                                                                                   |
|  [ User Interface ]  ---> [ Event Listener ] ---> [ State Change (useState) ]                      |
|                                                              |                                    |
|                                                              v                                    |
|  [ State Rerender ] <--- [ Axios Response ] <--- [ API Layer (axios.ts) Interceptor ]            |
+--------------------------------------------------------------|------------------------------------+
                                                               | HTTP REST / Bearer JWT
                                                               v
+---------------------------------------------------------------------------------------------------+
|                                     SPRING BOOT BACKEND CONTAINER                                 |
|                                                                                                   |
|  +---------------------------------------------------------------------------------------------+  |
|  | Network / Security Layer                                                                    |  |
|  |  HTTP Request ---> SecurityFilterChain ---> JwtAuthenticationFilter ---> SecurityContext    |  |
|  +---------------------------------------------------|-----------------------------------------+  |
|                                                      v                                            |
|  +---------------------------------------------------------------------------------------------+  |
|  | Web Layer                                                                                   |  |
|  |  DispatcherServlet ---> RequestMappingHandlerMapping ---> ExportBillController              |  |
|  +---------------------------------------------------|-----------------------------------------+  |
|                                                      v                                            |
|  +---------------------------------------------------------------------------------------------+  |
|  | Service Layer (Business & Compliance Rules)                                                |  |
|  |  ExportBillServiceImpl (@Transactional) ---> SanctionsScreeningService Check                   |  |
|  +---------------------------------------------------|-----------------------------------------+  |
|                                                      v                                            |
|  +---------------------------------------------------------------------------------------------+  |
|  | Data Access & Persistence Layer                                                             |  |
|  |  ExportBillRepository (JPA) ---> Hibernate ORM ---> Connection Pool (HikariCP)                |  |
|  +---------------------------------------------------|-----------------------------------------+  |
+------------------------------------------------------|--------------------------------------------+
                                                       | SQL Queries / JDBC
                                                       v
+---------------------------------------------------------------------------------------------------+
|                                  POSTGRESQL RELATIONAL DATABASE                                   |
|                                                                                                   |
|  Tables: export_bills, export_bill_documents, compliance_cases, users, corporate_clients           |
+---------------------------------------------------------------------------------------------------+
```

---

# SECTION 2: FRONTEND EXECUTION FLOW

## 2.1 Complete Feature Execution Cycle
Taking the **Export Bill Registration & Document Upload** feature as the benchmark:

```
[ User Clicks 'Register Export Bill' ]
                │
                ▼
  React onClick SyntheticEvent triggers
                │
                ▼
  handleCreateBill(event: FormEvent) executes in BillsCollections.tsx
                │
                ▼
  React batch-updates local form loading state: setUploadingDoc(true)
                │
                ▼
  React schedules Fiber Re-render & DOM Update
                │
                ▼
  exportBillApi.createBill() / axios.post('/bills?clientId=1', newBill) called
                │
                ▼
  Axios Request Interceptor intercepts request:
  Reads 'tv_token' from localStorage -> Injects 'Authorization: Bearer <token>'
                │
                ▼
  Browser Network Engine sends HTTP POST /api/v1/bills
                │
                ▼
  Async Promise remains in 'PENDING' state; UI shows loading spinner
                │
                ▼
  Backend processes request and returns HTTP 200 OK with JSON payload
                │
                ▼
  Axios Response Interceptor unwraps response object
                │
                ▼
  Promise resolves -> .then() or await returns data to handleCreateBill
                │
                ▼
  setBills(prev => [created, ...prev]) updates React State
                │
                ▼
  React Reconciliation Algorithm runs:
  Compares Virtual DOM tree -> Computes minimal DOM diff -> Flushes to Browser Real DOM
                │
                ▼
  UI displays new Export Bill card & triggers react-hot-toast notification
```

## 2.2 React Core Mechanics Explained

### Virtual DOM & Reconciliation Engine
1. **Virtual DOM**: React maintains a lightweight in-memory representation of the DOM tree constructed using JavaScript objects.
2. **Render Trigger**: When `useState` setters (`setBills`) are invoked, React marks the component fiber as dirty (`Lanes` priority).
3. **Reconciliation (Fiber Algorithm)**:
   - React constructs a new Virtual DOM tree representing the updated state.
   - It performs a depth-first traversal comparing the new Virtual DOM with the current fiber tree (Diffing algorithm running in $O(n)$ time complexity using key heuristics).
   - Elements with identical keys and types are reused; modified nodes are flagged for DOM mutation.
4. **Commit Phase**: React applies all accumulated DOM mutations synchronously to the real Browser DOM in a single layout pass, minimizing browser reflows and repaints.

### State Batching (React 18 Automatic Batching)
In React 18, multiple state updates inside asynchronous handlers (such as `fetchData`, promise callbacks, or setTimeout) are automatically batched together into a single re-render cycle. For example:
```typescript
setLoading(false);
setBills(billsRes.data.data);
setCollections(colRes.data.data);
```
React aggregates these 3 state updates and triggers **only 1 single re-render pass**, optimizing rendering efficiency.

---

# SECTION 3: REACT HOOK EXECUTION

## 3.1 `useState` Deep Dive
- **Internal Storage**: React manages component state inside linked list nodes attached to the Fiber node (`fiber.memoizedState`).
- **Persistence Across Renders**: On initial mount, `useState(initialValue)` creates a hook object with `memoizedState: initialValue`. On subsequent re-renders, React traverses the hook linked list in exact execution order, retrieving the stored state without re-evaluating initial values.
- **State Update Queue**: Calling `setBills(newValue)` appends an update object to the hook's update queue (`queue.pending`) and schedules a render pass on the root.

```
Fiber Node
  │
  ├── memoizedState ───> [ Hook 1: bills state ]
  │                           │
  │                           ├── memoizedState: Array(5)
  │                           └── queue ───> Update [ setBills ]
  │                           │
  │                           v
  │                      [ Hook 2: loading state ]
  │                           │
  │                           └── memoizedState: false
```

## 3.2 `useEffect` Lifecycle & Mechanics
- **Execution Order**: Effects run **after** the DOM commit phase has completed and the browser has painted the frame.
- **Dependency Comparison**: React compares current dependency values with previous dependency values using `Object.is()`. If any value has changed, the effect callback is scheduled.
- **Mount & Cleanup Cycle**:
  1. **Component Mount**: Fiber created -> Render -> Paint -> `useEffect` runs.
  2. **Re-render with Changed Dependency**: Cleanup function of previous effect runs -> New effect callback runs.
  3. **Unmount**: Cleanup function runs to detach subscriptions or listeners.
- **Infinite Loop Prevention**: Omitting dependency arrays or updating state inside an effect without specifying the updated variable in the array causes an infinite loop: `Render -> Effect -> State Update -> Render -> Effect`.

## 3.3 `useMemo` & `useCallback` Mechanics
- **`useMemo`**: Memoizes the *result* of a calculation. Stores `[memoizedValue, dependencies]` on the fiber hook linked list. On re-render, if `dependencies` match using `Object.is()`, it returns `memoizedValue` without executing the expensive computation.
- **`useCallback`**: Memoizes a *function reference*. Equivalent to `useMemo(() => fn, deps)`. Prevents child components wrapped in `React.memo` from re-rendering due to reference equality changes of callback functions.

## 3.4 `useRef` Mechanics
- **Structure**: Returns a mutable container object `{ current: initialValue }` whose reference remains static throughout the lifecycle of the component.
- **Why No Re-render**: Modifying `ref.current = newValue` mutates the property directly on the hook object without enqueuing a fiber update lane or marking the fiber node as dirty.

---

# SECTION 4: ROUTING & AUTHORIZATION

## 4.1 React Router Integration (`App.tsx`)
TradeVault uses `react-router-dom` v6 with client-side declarative routing and role-based access guards.

```typescript
// App.tsx Architecture snippet
<AuthProvider>
  <BrowserRouter>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<ProtectedRoute><Layout><Dashboard /></Layout></ProtectedRoute>} />
      <Route path="/bills" element={<ProtectedRoute allowedRoles={['CLIENT','OPERATIONS','RELATIONSHIP_MANAGER','ADMIN']}><Layout><BillsCollections /></Layout></ProtectedRoute>} />
      <Route path="/compliance" element={<ProtectedRoute allowedRoles={['COMPLIANCE_OFFICER','ADMIN']}><Layout><ComplianceCases /></Layout></ProtectedRoute>} />
    </Routes>
  </BrowserRouter>
</AuthProvider>
```

## 4.2 Protected Route & Role-Based Authorization Flow

```
[ User navigates to /bills ]
             │
             ▼
   <ProtectedRoute> interceptor evaluates:
   1. Check AuthContext: isAuthenticated?
   2. Check token in localStorage ('tv_token')
             │
     ┌───────┴─────────────────────────┐
     │ No / Expired                    │ Valid
     ▼                                 ▼
   Navigate to /login           Evaluate User Role:
                                allowedRoles.includes(user.role)?
                                       │
                               ┌───────┴────────────────┐
                               │ False                  │ True
                               ▼                        ▼
                       Render Access Denied      Render <BillsCollections />
```

## 4.3 Internal Browser URL Modification
React Router uses the HTML5 History API (`window.history.pushState` and `window.history.replaceState`) alongside `popstate` event listeners. It updates the browser's location URL bar without triggering a full page reload or requesting a new HTML document from the web server.

---

# SECTION 5: API EXECUTION LAYER

## 5.1 End-to-End API Request Flow

```
+------------------+     Calls      +------------------+     Axios Call     +-------------------+
|  React Page      | ------------>  | API Service      |  ----------------> | Central Axios     |
| (BillsCollections|                | (exportBillApi)  |                    | Instance (axios.ts|
+------------------+                +------------------+                    +-------------------+
                                                                                      │
                                                                                      ▼
                                                                            [ Request Interceptor ]
                                                                            - Reads 'tv_token'
                                                                            - Sets Header:
                                                                              Authorization: Bearer <JWT>
                                                                                      │
                                                                                      ▼
+------------------+     Unwraps    +------------------+     HTTP POST      +-------------------+
| Component State  | <------------  | Response         | <----------------  | Spring Backend    |
| (setBills)       |   Data Payload | Interceptor      |  200 OK + JSON     | Controller        |
+------------------+                +------------------+                    +-------------------+
```

## 5.2 Centralized Axios Configuration (`axios.ts`)
```typescript
import axios, { InternalAxiosRequestConfig, AxiosResponse, AxiosError } from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
});

// Request Interceptor: Attach JWT Bearer Token
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('tv_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => Promise.reject(error)
);

// Response Interceptor: Handling Global Errors & 401 Unauthorized
api.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('tv_token');
      localStorage.removeItem('tv_user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);
```

---

# SECTION 6: SPRING BOOT EXECUTION FLOW

## 6.1 Request Lifecycle Inside Spring Boot

```
[ Incoming HTTP Request ]
          │
          ▼
   Tomcat Embedded Servlet Container (Port 8080)
          │
          ▼
   Spring Security Filter Chain (SecurityConfig.java)
          │
          ▼
   JwtAuthenticationFilter.doFilterInternal()
   - Extracts "Bearer <JWT>" from Authorization header
   - Validates signature via JwtTokenProvider
   - Loads User Principal & GrantedAuthorities (e.g. ROLE_OPERATIONS)
   - Populates SecurityContextHolder.getContext().setAuthentication(auth)
          │
          ▼
   DispatcherServlet (Front Controller)
          │
          ▼
   HandlerMapping (Resolves route to ExportBillController.createBill())
          │
          ▼
   HandlerAdapter -> Jackson ObjectMapper deserializes JSON to ExportBill entity/DTO
          │
          ▼
   Controller Method Call (ExportBillController.java)
          │
          ▼
   Service Layer Business Execution (ExportBillServiceImpl.java)
   - Executes @Transactional boundaries
   - Performs compliance checks via SanctionsScreeningService
          │
          ▼
   Repository Persistence (ExportBillRepository.java)
          │
          ▼
   Hibernate ORM translates entity state to SQL INSERT statement
          │
          ▼
   HikariCP connection pool submits query to PostgreSQL DB
          │
          ▼
   Database Returns Generated ID & Commit Success
          │
          ▼
   ResponseEntity<ApiResponse<ExportBill>> serialized to JSON via Jackson
          │
          ▼
   HTTP 200 OK Returned to React Client
```

## 6.2 Spring Framework Core Concepts

### Inversion of Control (IoC) & Dependency Injection (DI)
The Spring IoC Container initializes, configures, and manages the lifecycle of application objects (Beans). Instead of classes instantiating dependencies manually (`new ExportBillServiceImpl()`), Spring automatically injects dependencies via Constructor Injection:
```java
@RestController
@RequestMapping("/bills")
public class ExportBillController {
    private final ExportBillService billService;

    // Spring automatically injects ExportBillServiceImpl Bean
    public ExportBillController(ExportBillService billService) {
        this.billService = billService;
    }
}
```

### Component Scanning & Bean Creation Lifecycle
1. **Scanning**: `@SpringBootApplication` triggers `@ComponentScan`, parsing packages for `@Component`, `@Service`, `@Repository`, and `@RestController`.
2. **Instantiation**: Spring instantiates bean metadata definitions.
3. **Dependency Resolution**: Injecting required beans via constructor/field injection.
4. **Post-Processing**: Calling `@PostConstruct` methods and initializing proxies for `@Transactional` or `@PreAuthorize` aspects.

---

# SECTION 7: DATABASE & PERSISTENCE LAYER

## 7.1 Entity to Database Relational Mapping
TradeVault utilizes Hibernate 6 as the JPA provider for PostgreSQL persistence.

```java
@Entity
@Table(name = "export_bills")
public class ExportBill {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "bill_number", unique = true, nullable = false)
    private String billNumber;

    @Column(name = "amount", precision = 18, scale = 2)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(name = "status")
    private ExportBillStatus status;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "client_id")
    private CorporateClient corporateClient;
}
```

## 7.2 Transaction Lifecycle & Connection Management
1. **Transaction Boundary**: Service methods annotated with `@Transactional` trigger Spring's `TransactionInterceptor`.
2. **Connection Acquisition**: HikariCP connection pool assigns an active JDBC `java.sql.Connection` to the current thread (`TransactionSynchronizationManager`).
3. **Dirty Checking**: Hibernate monitors managed entity instances. Upon transaction completion, Hibernate compares current entity field values against original snapshot states.
4. **SQL Generation**: Hibernate automatically generates and executes optimized parameterized SQL statements (`INSERT INTO export_bills ...`).
5. **Commit / Rollback**: If no unhandled runtime exception occurs, the transaction issues a `COMMIT` command to PostgreSQL. If an exception (e.g. `IllegalStateException` for AML hold) is thrown, Spring issues a `ROLLBACK` command.

---

# SECTION 8: COMPLETE STEP-BY-STEP FEATURE EXECUTION (EXPORT BILL CREATION)

Below is the complete 24-step end-to-end execution trace for registering an Export Bill:

1. **User Action**: User enters form data in `BillsCollections.tsx` modal and clicks "Submit Registration".
2. **Event Trigger**: Browser triggers `onSubmit` React `FormEvent`.
3. **Form Handler Execution**: `handleCreateBill(e)` executes in `BillsCollections.tsx`.
4. **Client Validation**: Handler validates required fields (`amount`, `draweeName`).
5. **State Update**: `setUploadingDoc(true)` marks component dirty.
6. **Virtual DOM Rerender**: React re-renders modal UI showing loading spinner.
7. **API Call Dispatch**: `api.post('/bills?clientId=1', newBill)` invoked in `axios.ts`.
8. **Request Interceptor Execution**: Interceptor retrieves `tv_token` from `localStorage`.
9. **Header Injection**: Appends `Authorization: Bearer eyJhbGci...` to HTTP headers.
10. **HTTP Transmission**: Browser sends HTTP POST request over network to `http://localhost:8080/api/v1/bills`.
11. **Tomcat Packet Reception**: Embedded Tomcat receives HTTP payload on TCP port 8080.
12. **Spring Security Processing**: `SecurityFilterChain` routes request through `JwtAuthenticationFilter`.
13. **JWT Authentication**: `JwtTokenProvider.validateToken()` verifies JWT signature and extracts username & role (`ROLE_CLIENT`).
14. **SecurityContext Population**: User principal stored in `SecurityContextHolder`.
15. **Controller Routing**: `DispatcherServlet` routes request to `ExportBillController.createBill()`.
16. **Access Control Check**: `@PreAuthorize("hasAnyRole('CLIENT','OPERATIONS',...)")` verifies permissions.
17. **Service Delegation**: Controller calls `ExportBillServiceImpl.createBill(bill, clientId, username)`.
18. **Compliance Check**: Service invokes `SanctionsScreeningService.screenTransaction()`. If clear, status set to `INITIATED`.
19. **JPA Repository Persistence**: `ExportBillRepository.save(bill)` transfers entity to Hibernate persistence context.
20. **SQL Database Commit**: Hibernate issues `INSERT INTO export_bills ...`; PostgreSQL commits row and assigns auto-increment ID `1042`.
21. **Response Packaging**: Controller wraps saved entity in `ResponseEntity.ok(ApiResponse.success(..., createdBill))`.
22. **JSON Serialization**: Jackson serializes Java object into JSON string.
23. **Axios Promise Resolution**: Client Axios instance receives HTTP 200 response, unwraps data payload, and returns resolved Promise.
24. **UI Update & Toast**: `setBills(prev => [created, ...prev])` updates React state, triggering Virtual DOM diffing, real DOM update, and toast notification (`Export Bill registered successfully`).

---

# SECTION 9: FILE UPLOAD & MULTIPART HANDLING

## 9.1 PDF Document Upload Architecture

```
[ User Selects PDF File ]
          │
          ▼
   Browser HTML5 File API (e.target.files[0])
          │
          ▼
   React State Storage (setSelectedPdfFile(file))
          │
          ▼
   Upload Submission: Construct JavaScript FormData Object
   const formData = new FormData();
   formData.append('file', selectedPdfFile);
   formData.append('documentType', 'Commercial Invoice');
          │
          ▼
   Axios Dispatch with Header: 'Content-Type': 'multipart/form-data'
          │
          ▼
   HTTP Multipart POST Packet Sent
          │
          ▼
   Spring Boot MultiPartResolver parses incoming stream
          │
          ▼
   DocumentController.uploadDocument(@RequestParam("file") MultipartFile file)
          │
          ▼
   ExportBillDocumentServiceImpl.uploadDocument()
   - Generates unique filename UUID
   - Writes file bytes to disk storage directory (`/uploads/documents/`)
   - Creates ExportBillDocument metadata record in PostgreSQL DB
          │
          ▼
   Returns Saved Metadata Entity as JSON Response
```

## 9.2 Multipart Security & Storage Strategy
- **Format Validation**: Client and server enforce strict extension checks (`.pdf`, `.png`, `.jpg`, `.jpeg`).
- **Disk Storage Strategy**: Files are stored outside the web root directory with randomized UUID filenames to prevent path traversal attacks (`../../etc/passwd`). Metadata (original filename, relative path, MIME type, size, upload timestamp, reviewer status) is stored in the `export_bill_documents` database table.

---

# SECTION 10: ROLE-BASED ACCESS CONTROL (RBAC) & JWT SECURITY

## 10.1 Authentication Lifecycle

```
[ User Credentials (User / Pass) ]
                │
                ▼
  POST /api/v1/auth/login
                │
                ▼
  AuthController.login() -> AuthenticationManager.authenticate()
                │
                ▼
  CustomUserDetailsService fetches User from Database & checks BCrypt password hash
                │
                ▼
  JwtTokenProvider generates JWT Signed with HMAC-SHA512 Key:
  Payload: { "sub": "john_doe", "role": "OPERATIONS", "iat": 1721910000, "exp": 1721996400 }
                │
                ▼
  Response returns JWT Token string to React
                │
                ▼
  React stores token in localStorage ('tv_token') & updates AuthContext
```

## 10.2 Security Context Authorization (`SecurityConfig.java`)
```java
@Bean
public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
    http
        .csrf(csrf -> csrf.disable())
        .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/auth/**").permitAll()
            .requestMatchers("/documents/**").authenticated()
            .requestMatchers("/bills/**").authenticated()
            .anyRequest().authenticated()
        )
        .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

    return http.build();
}
```

Method-level security is enforced on controllers using `@PreAuthorize`:
```java
@PutMapping("/{id}/review")
@PreAuthorize("hasAnyRole('OPERATIONS', 'TRADE_OFFICER', 'RELATIONSHIP_MANAGER', 'ADMIN')")
public ResponseEntity<ApiResponse<ExportBillDocument>> reviewDocument(...)
```

---

# SECTION 11: GLOBAL ERROR HANDLING & COMPLIANCE HOLDS

## 11.1 Backend Exception Architecture (`GlobalExceptionHandler.java`)
The application implements centralized exception translation via `@RestControllerAdvice`.

```java
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleResourceNotFound(ResourceNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ApiResponse.error(ex.getMessage()));
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<ApiResponse<Void>> handleIllegalState(IllegalStateException ex) {
        // Triggers for Compliance / Sanctions Holds
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ApiResponse.error(ex.getMessage()));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiResponse<Void>> handleDataIntegrity(DataIntegrityViolationException ex) {
        // Prevents SQL database schema leakage to client
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ApiResponse.error("Operation failed due to database constraint violation."));
    }
}
```

## 11.2 Compliance Hold Workflow Flowchart
```
[ Action Triggered (e.g. Issue Collection) ]
                     │
                     ▼
       Sanctions Screening Execution
                     │
         ┌───────────┴───────────┐
         │ Hit Detected          │ No Hit
         ▼                       ▼
  Throw IllegalStateException   Proceed to Update Status
  ("COMPLIANCE_HOLD: ...")               │
         │                               ▼
         ▼                      Return HTTP 200 OK
  GlobalExceptionHandler
  catches exception & returns
  HTTP 403 Forbidden + Error JSON
         │
         ▼
  React Axios Interceptor rejects promise
         │
         ▼
  BillsCollections.tsx catches error:
  Renders <ComplianceHoldPanel /> UI Banner
```

---

# SECTION 12: MERMAID SEQUENCE DIAGRAMS

## 12.1 Export Bill Creation & PDF Upload Sequence
```mermaid
sequenceDiagram
    autonumber
    actor Client as Corporate Client
    participant React as React Frontend (BillsCollections)
    participant Axios as Axios Interceptor
    participant Gate as Spring Security (JwtFilter)
    participant Ctrl as ExportBillController
    participant Svc as ExportBillServiceImpl
    participant DocSvc as ExportBillDocumentServiceImpl
    participant DB as PostgreSQL Database

    Client->>React: Click 'Register Export Bill' & attach PDF
    React->>Axios: POST /api/v1/bills?clientId=1 (JSON body)
    Axios->>Gate: HTTP Request + Bearer JWT Header
    Gate->>Gate: Validate JWT & Populate SecurityContext
    Gate->>Ctrl: Forward request to createBill()
    Ctrl->>Svc: createBill(bill, clientId, username)
    Svc->>DB: INSERT INTO export_bills ...
    DB-->>Svc: Bill entity persisted (ID: 1042)
    Svc-->>Ctrl: ExportBill created
    Ctrl-->>React: 200 OK (ExportBill JSON)

    React->>Axios: POST /api/v1/bills/1042/documents (FormData PDF)
    Axios->>Gate: HTTP Request (multipart/form-data)
    Gate->>Ctrl: Forward to uploadDocument()
    Ctrl->>DocSvc: uploadDocument(1042, file, docType, username)
    DocSvc->>DocSvc: Write file bytes to disk (/uploads/)
    DocSvc->>DB: INSERT INTO export_bill_documents ...
    DB-->>DocSvc: Document entity saved
    DocSvc-->>Ctrl: ExportBillDocument entity
    Ctrl-->>React: 200 OK (Document JSON)
    React->>Client: Render success toast & refresh document table
```

## 12.2 Compliance & Sanctions Review Sequence
```mermaid
sequenceDiagram
    autonumber
    actor Officer as Compliance Officer
    participant React as ComplianceCases UI
    participant Axios as Axios Interceptor
    participant Ctrl as ComplianceController
    participant Svc as SanctionsScreeningServiceImpl
    participant DB as PostgreSQL Database

    Officer->>React: Select Case & Click 'Approve / Override Hold'
    React->>Axios: PUT /api/v1/compliance/cases/55/resolve
    Axios->>Ctrl: HTTP Request + Bearer JWT
    Ctrl->>Svc: resolveComplianceCase(caseId, resolutionNotes)
    Svc->>DB: UPDATE compliance_cases SET status='RESOLVED' WHERE id=55
    Svc->>DB: UPDATE export_bills SET status='INITIATED' WHERE id=1042
    DB-->>Svc: Transaction Committed
    Svc-->>Ctrl: Resolution Summary DTO
    Ctrl-->>React: 200 OK Response
    React->>Officer: Clear Hold Banner & Display Resolution Status
```

---

# SECTION 13: SYSTEM FLOWCHARTS

## 13.1 User Authentication Flowchart
```mermaid
flowchart TD
    A[Start: User Enters Credentials] --> B[React Login Component Submitted]
    B --> C[POST /api/v1/auth/login]
    C --> D{Credentials Valid?}
    D -- No --> E[Return HTTP 401 Unauthorized]
    E --> F[Display Error Toast on UI]
    D -- Yes --> G[Generate JWT with HMAC-SHA512 Signature]
    G --> H[Return Token & User Info JSON]
    H --> I[Store Token in localStorage 'tv_token']
    I --> J[Update AuthContext State]
    J --> K[Redirect User to /dashboard]
```

## 13.2 Document Review & Status Update Flowchart
```mermaid
flowchart TD
    A[Start: Trade Officer Selects Document] --> B[Click 'View Document']
    B --> C[Fetch GET /documents/id/view]
    C --> D[Render Document in PdfViewerModal]
    D --> E{Officer Action}
    E -- Accept Document --> F[PUT /documents/id/review status='REVIEWED']
    E -- Request Clarification --> G[PUT /documents/id/review status='CLARIFICATION_REQUIRED']
    F --> H[Update DB Record in export_bill_documents]
    G --> H
    H --> I[Notify Corporate Client]
    I --> J[Refresh UI Status Badges]
```

---

# SECTION 14: ARCHITECTURAL EVALUATION & BEST PRACTICES

## 14.1 Architectural Rationale & Trade-offs

| Dimension | Architectural Choice | Advantages | Disadvantages / Mitigation |
| :--- | :--- | :--- | :--- |
| **Separation of Concerns** | Decoupled React Single Page Application (SPA) + Spring Boot REST APIs | Independent deployment pipelines; clear operational boundary between front-end UI and core banking engine. | Requires handling CORS policy configurations and client-side token management. |
| **Security Standard** | Stateless JWT (JSON Web Token) Authentication | Scalable, sessionless backend infrastructure; horizontal scaling without session-stickiness constraints. | Tokens cannot be revoked server-side before expiration unless a token blocklist (Redis) is implemented. |
| **Persistence Engine** | Spring Data JPA + Hibernate ORM + HikariCP | Rapid development, built-in SQL injection prevention via prepared statements, object-relational mapping. | Risk of N+1 query performance traps if `FetchType.LAZY` joins are not optimized. |
| **Type Safety** | TypeScript (Frontend) + Java 17 (Backend) | End-to-end static typing reduces runtime `TypeError` / `NullPointerException` bugs across enterprise teams. | Requires maintaining synchronized DTO interfaces across both Java and TypeScript codebases. |

## 14.2 Enterprise Scalability & Security Best Practices
1. **Stateless Scale-Out**: Because authentication relies on signed JWTs,Spring Boot instances can be horizontally scaled behind a Round-Robin Load Balancer (AWS ALB / NGINX) without shared session state.
2. **Database Connection Pooling**: HikariCP is pre-configured with optimized pool sizing, leak detection, and aggressive connection validation timeouts.
3. **Database Injection Protection**: JPA Repositories enforce positional parameterized queries, preventing SQL injection vulnerabilities.
4. **XSS & OWASP Mitigation**: React automatically escapes strings rendered in HTML JSX templates, neutralizing Cross-Site Scripting (XSS) risks.

---

# SECTION 15: 100 TECHNICAL INTERVIEW QUESTIONS & ANSWERS

### 1. High-Level Architecture & System Design (Questions 1–15)

#### Q1: Describe the overall architecture of TradeVault.
**Answer**: TradeVault is built as a multi-tier enterprise architecture consisting of a React 18 SPA frontend, a Spring Boot 3 RESTful microservice backend, and a PostgreSQL database. The frontend handles presentation and state management, communicating over HTTPS using JSON APIs and JWT Bearer tokens, while Spring Boot enforces security filters, business logic, transaction management, and JPA persistence.

#### Q2: How does data flow from a user click on the frontend to the database and back?
**Answer**: User interaction triggers a React SyntheticEvent handler $\rightarrow$ Component updates local state $\rightarrow$ API call dispatched via Axios $\rightarrow$ Request interceptor attaches JWT header $\rightarrow$ Packet traverses network to Tomcat $\rightarrow$ Spring Security `JwtAuthenticationFilter` validates token $\rightarrow$ `DispatcherServlet` routes request to Controller $\rightarrow$ Service executes business rules $\rightarrow$ JPA Repository issues parameterized SQL via Hibernate $\rightarrow$ PostgreSQL commits transaction $\rightarrow$ Response serialized to JSON $\rightarrow$ Axios unwraps data $\rightarrow$ React state setter updates state $\rightarrow$ Virtual DOM reconciles and updates DOM.

#### Q3: Why is stateless JWT authentication preferred over HTTP Session cookies for this banking app?
**Answer**: Stateless JWT authentication eliminates the need for server-side session storage, allowing the backend application nodes to scale horizontally behind a load balancer without requiring sticky sessions or distributed session stores like Redis.

#### Q4: How is CORS configured in Spring Security for TradeVault?
**Answer**: CORS is configured via `CorsConfigurationSource` Bean in `SecurityConfig.java`, explicitly specifying allowed origins (e.g., `http://localhost:5173`), allowed HTTP methods (`GET`, `POST`, `PUT`, `DELETE`, `OPTIONS`), allowed headers (`Authorization`, `Content-Type`), and exposed headers.

#### Q5: What is the role of `DispatcherServlet` in Spring Boot?
**Answer**: `DispatcherServlet` acts as the Front Controller pattern implementation in Spring MVC. It intercepts all incoming HTTP requests, queries `HandlerMapping` to locate the target Controller, delegates execution to `HandlerAdapter`, and passes the return object to Jackson for JSON conversion.

#### Q6: Explain the responsibility of the Service layer versus Controller layer.
**Answer**: Controllers handle HTTP protocol concerns (request mapping, path variables, query params, HTTP status codes, DTO validation). Service layers encapsulate core banking domain rules, compliance checks, transaction boundaries (`@Transactional`), and cross-module workflows.

#### Q7: How does TradeVault handle database schema seeding on application startup?
**Answer**: TradeVault uses a `DatabaseSeedInitializer` bean (`@Component`) implementing `CommandLineRunner` or `ApplicationRunner` to verify entity presence and insert demo records (users, corporate clients, initial bills) if the database tables are empty upon container launch.

#### Q8: What build tools are utilized in the frontend and backend?
**Answer**: Vite is used on the frontend for lightning-fast bundling, ES modules HMR (Hot Module Replacement), and TypeScript compilation. Maven (`pom.xml`) is used on the backend for dependency resolution, compilation, testing, and packaging the JAR artifact.

#### Q9: How are environment variables managed across development and production?
**Answer**: Frontend uses Vite environment variables (`import.meta.env.VITE_API_BASE_URL`) stored in `.env` files. Backend uses `application.properties` or system environment variables (`SPRING_DATASOURCE_URL`, `JWT_SECRET`).

#### Q10: What is the purpose of `@EnableMethodSecurity(prePostEnabled = true)`?
**Answer**: It enables Spring Security annotation-based authorization (such as `@PreAuthorize` and `@PostAuthorize`) directly on controller methods and service functions.

#### Q11: Explain how TradeVault ensures sensitive database credentials are not checked into source control.
**Answer**: Credentials are read from external environment variables or externalized property files referenced in `application.properties` via syntax such as `${DB_PASSWORD:default_dev_pass}`.

#### Q12: How does the application maintain audit trails for sensitive trade operations?
**Answer**: TradeVault maintains an `audit_logs` database table managed by `AuditLogService`. Key operations (bill creation, payment recordings, status advances, sanctions overrides) trigger explicit logging calls storing timestamp, actor username, action, and target entity ID.

#### Q13: What is the function of `OpenApiConfig.java`?
**Answer**: It configures Swagger/OpenAPI 3 documentation generation, allowing interactive API inspection and testing at `/swagger-ui.html`.

#### Q14: How does TradeVault enforce corporate client data isolation?
**Answer**: `TradeSecurityService.checkClientAccess()` checks if the authenticated user has role `CLIENT`. If so, it verifies that the client ID associated with the user matches the entity being accessed, throwing `AccessDeniedException` if a mismatch occurs.

#### Q15: What layout framework is used for styling the web application?
**Answer**: Tailwind CSS is used alongside custom CSS classes in `index.css`, implementing a responsive glassmorphism dark-mode theme.

---

### 2. Frontend & React Core Deep Dive (Questions 16–35)

#### Q16: What is the difference between Virtual DOM and Real DOM?
**Answer**: Real DOM is the browser's actual HTML node tree; modifying it triggers layout reflows and repaints, which are expensive. Virtual DOM is a lightweight JavaScript object representation of the UI. React performs diffing in memory on the Virtual DOM and updates only modified elements in the Real DOM in a single pass.

#### Q17: Explain the React 18 Fiber Architecture.
**Answer**: Fiber is React's core reconciliation engine rewrite. It represents every component as a Fiber node unit of work in a linked list tree. It enables incremental rendering, allowing React to pause, reuse, or abort rendering work based on priority lanes (e.g., user input has higher priority than background data fetching).

#### Q18: How does `useState` preserve state values across component re-renders?
**Answer**: State is stored on a linked list attached to the component's Fiber node (`fiber.memoizedState`). On re-render, React traverses the hook linked list in exact order, reading existing values from the fiber memoized state node instead of re-initializing them.

#### Q19: What rule governs React Hook call placement?
**Answer**: Hooks must only be called at the top level of React function components. They must never be invoked inside loops, conditions, or nested functions to ensure React reads hook values in the exact same sequence on every render.

#### Q20: Explain the cleanup function in `useEffect`.
**Answer**: A cleanup function returned from `useEffect` runs before the component unmounts or before the effect is re-executed on a dependency change. It is used to cancel HTTP requests, clear timers, or unsubscribe from WebSockets.

#### Q21: What causes an infinite loop in `useEffect` and how is it prevented?
**Answer**: Updating state inside an effect without specifying a dependency array or including the updated state variable inside the dependency array causes `Render -> Effect -> State Update -> Render`. It is prevented by passing correct dependency arrays or using functional state updates (`setCount(prev => prev + 1)`).

#### Q22: What is the difference between `useMemo` and `useCallback`?
**Answer**: `useMemo` caches the calculated *result* of a function execution, while `useCallback` caches the *function reference* itself to maintain reference equality across renders.

#### Q23: Why would changing a `useRef.current` value NOT trigger a component re-render?
**Answer**: React hooks trigger re-renders by enqueueing update lanes on the Fiber node. `useRef` returns a plain JavaScript object `{ current: value }` whose property mutation does not mark the Fiber node as dirty or request a render frame.

#### Q24: What is React SyntheticEvent?
**Answer**: SyntheticEvent is React's cross-browser wrapper around native browser events. It normalizes event properties across different browsers and implements event delegation at the root root element for performance optimization.

#### Q25: Explain React 18 Automatic Batching.
**Answer**: In React 18, state updates triggered inside promises, setTimeout, native event handlers, or async/await functions are automatically batched together into a single re-render cycle, reducing unnecessary rendering passes.

#### Q26: How does `React.memo` optimize performance?
**Answer**: `React.memo` is a higher-order component that memoizes a component. It performs a shallow comparison of current and next props; if props have not changed, React skips rendering that component subtree.

#### Q27: What is the Context API and when should it be used?
**Answer**: Context API provides a way to pass data through the component tree without manually passing props at every level (prop drilling). It is ideal for global application state like user authentication (`AuthContext`) or theme configuration.

#### Q28: How does `useAuth` custom hook work in TradeVault?
**Answer**: `useAuth` calls `useContext(AuthContext)`. It exposes the current user object, token state, `login()`, and `logout()` helper functions to any component wrapped inside `<AuthProvider>`.

#### Q29: What is the purpose of `key` prop in React lists?
**Answer**: `key` props give React list elements a stable identity. During reconciliation, React uses keys to match children in the old tree with children in the new tree, preventing unnecessary DOM element destructions and state bugs.

#### Q30: What is the difference between controlled and uncontrolled components?
**Answer**: In controlled components, form data is handled by React state (`value={state}` and `onChange={setter}`). In uncontrolled components, form data is handled directly by the DOM via `useRef`.

#### Q31: How does `AnimatePresence` from Framer Motion work?
**Answer**: `AnimatePresence` allows components to animate out when they are removed from the React component tree by deferring DOM unmounting until exit animations complete.

#### Q32: Explain the lifecycle of a React functional component.
**Answer**: 
1. **Mount**: Function executes $\rightarrow$ Return JSX $\rightarrow$ DOM painted $\rightarrow$ `useEffect` callbacks run.
2. **Update**: State/Props change $\rightarrow$ Function re-executes $\rightarrow$ VDOM reconciled $\rightarrow$ DOM updated $\rightarrow$ Effect cleanups run $\rightarrow$ New effects run.
3. **Unmount**: Effect cleanups run $\rightarrow$ DOM node removed.

#### Q33: Why should state never be mutated directly (`state.bills.push(newBill)`)?
**Answer**: Direct state mutation alters object references in place. React checks whether state has changed using shallow equality checks (`Object.is`). If the reference is unchanged, React assumes state hasn't changed and skips re-rendering.

#### Q34: What is code splitting in React?
**Answer**: Code splitting breaks large bundle files into smaller chunks loaded on demand using dynamic `import()` statements and `React.lazy()` / `<Suspense>`, improving initial page load performance.

#### Q35: How does Lucide React handle icons in TradeVault?
**Answer**: Lucide React provides modular SVG components (`FileText`, `CheckCircle`) that render light SVG nodes directly into the DOM tree with configurable sizes and stroke colors via CSS props.

---

### 3. API Integration & Axios Interceptors (Questions 36–50)

#### Q36: How does Axios handle HTTP request interceptors?
**Answer**: Axios interceptors run custom code before a request is sent over the network. In TradeVault, the request interceptor intercepts every outbound HTTP request, reads `tv_token` from `localStorage`, and appends the `Authorization: Bearer <token>` header.

#### Q37: What happens when an API call receives a 401 Unauthorized response?
**Answer**: The Axios response interceptor catches the 401 status error, clears `tv_token` and `tv_user` from `localStorage`, and forces browser navigation to `/login`.

#### Q38: How do you configure base URL dynamically in Axios with Vite?
**Answer**: By passing `import.meta.env.VITE_API_BASE_URL` into `axios.create({ baseURL: ... })`, allowing environment-specific base URLs during build or runtime execution.

#### Q39: What is the difference between `params` and `data` in Axios request configuration?
**Answer**: `params` appends key-value pairs to the URL query string (`/bills?clientId=1`), whereas `data` sends the object payload serialized in the HTTP request body (`POST`/`PUT`).

#### Q40: How are file uploads sent using Axios?
**Answer**: By constructing a native `FormData` instance, appending the file object (`formData.append('file', file)`), and passing the `FormData` as the data payload. Axios automatically sets `Content-Type: multipart/form-data` with the appropriate boundary string.

#### Q41: How do you cancel an active Axios HTTP request?
**Answer**: By creating an `AbortController` instance, passing its signal to the Axios config (`{ signal: controller.signal }`), and calling `controller.abort()` when necessary.

#### Q42: What is the default timeout configured in TradeVault's Axios instance?
**Answer**: 20,000 milliseconds (20 seconds), defined in `axios.ts` to prevent UI hanging indefinitely on network timeout issues.

#### Q43: How is document binary download handled in `documentApi`?
**Answer**: Axios requests the document endpoint with `responseType: 'blob'`. Upon receiving the binary byte array, it creates a temporary Blob URL (`URL.createObjectURL(blob)`), attaches it to an invisible dynamic `<a>` element, and triggers programmatic click download.

#### Q44: What is the advantage of centralizing API calls into `src/api/index.ts`?
**Answer**: Centralization decouples component code from raw endpoints, standardizes type definitions, simplifies mocking for unit tests, and allows global endpoint URL modifications in a single file.

#### Q45: How does Axios handle JSON deserialization?
**Answer**: Axios automatically parses incoming JSON HTTP response bodies into native JavaScript objects using `JSON.parse()`.

#### Q46: What is HTTP Request Header `Accept`?
**Answer**: It informs the server about the MIME types the client is capable of processing in response (e.g., `application/json` or `application/pdf`).

#### Q47: What is the purpose of HTTP status code 403 Forbidden vs 401 Unauthorized?
**Answer**: 401 Unauthorized indicates authentication credentials are missing or invalid. 403 Forbidden indicates the user is authenticated, but lacks permission for the resource (e.g., CLIENT accessing Compliance Officer endpoints).

#### Q48: How does Axios propagate errors to the component catch block?
**Answer**: Axios returns a rejected Promise (`Promise.reject(error)`). In components using `async/await`, the error is caught inside `try { ... } catch (e) { ... }` blocks.

#### Q49: What is Preflight Request (`OPTIONS`) in CORS?
**Answer**: A CORS preflight request is an HTTP `OPTIONS` request sent automatically by the browser prior to non-simple HTTP requests (e.g., headers containing `Authorization` or `PUT`/`DELETE` methods) to verify if the server permits the actual request.

#### Q50: How do you handle multiple concurrent API requests in React?
**Answer**: By executing `Promise.all([ api.get('/bills'), api.get('/collections') ])`, which runs network calls in parallel and resolves once all promises succeed.

---

### 4. Backend Spring Boot & Security (Questions 51–70)

#### Q51: Explain the Spring Boot auto-configuration mechanism.
**Answer**: `@SpringBootApplication` enables `@EnableAutoConfiguration`, which inspects the classpath for present libraries (e.g., `spring-boot-starter-web`, `postgresql`) and automatically configures pre-defined Beans (Tomcat, DataSource, TransactionManager) unless overridden.

#### Q52: What is `JwtAuthenticationFilter` and where does it sit in the chain?
**Answer**: It is a custom filter extending `OncePerRequestFilter`. It executes once per incoming HTTP request, positioned before `UsernamePasswordAuthenticationFilter` in the Spring Security filter chain to extract and validate Bearer tokens.

#### Q53: How does `JwtTokenProvider` validate a token?
**Answer**: It parses the JWT string using JJWT library's `Jwts.parserBuilder()`, signing key, and checks if the token signature matches and whether the expiration timestamp (`exp`) is after the current time.

#### Q54: What is `SecurityContextHolder` in Spring Security?
**Answer**: It is a thread-local container that stores details of the currently authenticated user principal (`Authentication` object containing username, credentials, and granted authorities).

#### Q55: Explain BCrypt Password Hashing.
**Answer**: `BCryptPasswordEncoder` implements a salt-based, slow hashing algorithm. It automatically generates a unique salt for each password and performs key-stretching iterations, preventing rainbow table and brute-force dictionary attacks.

#### Q56: What is the purpose of `@RestController Advice`?
**Answer**: It provides global exception handling across all `@RestController` components, capturing thrown exceptions and translating them into structured JSON error responses.

#### Q57: Difference between `@Component`, `@Service`, and `@Repository`?
**Answer**: All three are stereotypes for Spring Beans:
- `@Component`: Generic stereotype for any Spring-managed component.
- `@Service`: Denotes service layer classes containing business logic.
- `@Repository`: Denotes data access components and enables automatic exception translation from JDBC to Spring DataExceptions.

#### Q58: What is `@Transactional` propagation?
**Answer**: `@Transactional` propagation defines how transaction boundaries behave when a transactional method calls another method. Default `REQUIRED` joins an existing transaction or creates a new one if none exists.

#### Q59: How does Spring Boot handle multipart file uploads internally?
**Answer**: Spring uses `StandardServletMultipartResolver` to parse incoming `multipart/form-data` HTTP requests into `MultipartFile` objects exposed in controller parameter signatures.

#### Q60: Explain Spring Bean scopes.
**Answer**:
- `singleton` (default): Single instance per Spring IoC container.
- `prototype`: New instance created every time requested.
- `request`: Single instance per HTTP request lifecycle.
- `session`: Single instance per HTTP session lifecycle.

#### Q61: What is the role of `pom.xml` in Spring Boot Maven projects?
**Answer**: It specifies project object model metadata, parent starter POMs (`spring-boot-starter-parent`), dependencies, plugin build goals (e.g., `spring-boot-maven-plugin`), and Java compiler versions.

#### Q62: How does Spring resolve method authorization with `@PreAuthorize`?
**Answer**: Spring creates a Spring AOP proxy around the controller Bean. Before invoking the target method, the proxy evaluates the SpEL expression (e.g. `hasAnyRole('ADMIN')`) against `SecurityContextHolder`. If false, `AccessDeniedException` is thrown.

#### Q63: What is Dependency Injection (DI) and what are its benefits?
**Answer**: DI is a design pattern where the container supplies dependencies to an object rather than the object creating them itself. Benefits include high testability (easy mocking), loose coupling, and maintainability.

#### Q64: Why is Constructor Injection preferred over Field Injection (`@Autowired`)?
**Answer**: Constructor injection ensures required dependencies cannot be `null`, allows dependencies to be marked `final` (immutability), and allows easy instantiation in unit tests without starting a Spring Context.

#### Q65: What is `ResponseEntity` in Spring MVC?
**Answer**: `ResponseEntity` represents the complete HTTP response package, allowing explicit customization of HTTP status code, headers, and response body payload.

#### Q66: How does Spring Boot parse JSON request bodies?
**Answer**: Jackson's `ObjectMapper` deserializes incoming JSON payloads into Java target DTOs annotated with `@RequestBody`.

#### Q67: What is `CommandLineRunner` in Spring Boot?
**Answer**: An interface used to execute code blocks immediately after the Spring Boot application context initialization has completed.

#### Q68: How do you enable CORS globally in Spring Security 6?
**Answer**: By declaring a `CorsConfigurationSource` Bean and configuring `http.cors(cors -> cors.configurationSource(...))` inside `SecurityFilterChain`.

#### Q69: What is `OncePerRequestFilter`?
**Answer**: A base class guarantee that a filter's `doFilterInternal` method will execute exactly once per client HTTP request dispatch cycle.

#### Q70: What is the difference between `@PathVariable` and `@RequestParam`?
**Answer**: `@PathVariable` extracts values embedded directly inside the URI path pattern (`/bills/{id}` $\rightarrow$ `/bills/10`), whereas `@RequestParam` extracts query string parameters (`/bills?clientId=1`).

---

### 5. Database, JPA & Hibernate (Questions 71–85)

#### Q71: What is JPA (Java Persistence API)?
**Answer**: JPA is a standard Java specification for Object-Relational Mapping (ORM). It defines interfaces and annotations (`@Entity`, `@Table`) for managing relational data in Java applications, with Hibernate acting as the underlying implementation engine.

#### Q72: What is the difference between `FetchType.LAZY` and `FetchType.EAGER`?
**Answer**: `LAZY` defers loading associated entities from the database until explicitly accessed via getter methods, whereas `EAGER` fetches associated entities immediately via SQL JOINs upon parent entity loading.

#### Q73: What is the N+1 SELECT problem in JPA and how is it solved?
**Answer**: It occurs when executing a query to fetch $N$ parent records results in issuing $N$ additional separate SELECT queries to fetch associated child entities. It is solved using `JOIN FETCH` JPQL queries or `@EntityGraph`.

#### Q74: What is HikariCP?
**Answer**: HikariCP is a high-performance JDBC connection pool library integrated by default in Spring Boot. It maintains pre-allocated physical database connections to minimize overhead caused by frequently opening and closing database sockets.

#### Q75: How does Hibernate Dirty Checking work?
**Answer**: When an entity is loaded within a `@Transactional` context, Hibernate stores an initial state snapshot. Upon transaction commit, Hibernate compares current field values against the snapshot and automatically issues `UPDATE` SQL queries for mutated fields.

#### Q76: Difference between `save()` and `saveAndFlush()` in Spring Data JPA?
**Answer**: `save()` holds changes in the Hibernate first-level cache until transaction commit, whereas `saveAndFlush()` flushes changes to the database immediately within the current transaction.

#### Q77: What is CascadeType in JPA relationships?
**Answer**: `CascadeType` specifies how operations performed on a parent entity propagate to child entities (e.g. `CascadeType.ALL` propagates persist, merge, remove operations).

#### Q78: What is an Entity Lifecycle in Hibernate?
**Answer**:
- **Transient**: Entity instantiated in Java memory, not associated with a Session or DB.
- **Persistent/Managed**: Entity associated with an active Session and mapped to a DB row.
- **Detached**: Session closed; entity retains ID but is no longer tracked.
- **Removed**: Entity marked for deletion upon transaction flush.

#### Q79: How does PostgreSQL process an incoming SQL INSERT query?
**Answer**: PostgreSQL parses the SQL syntax $\rightarrow$ Generates execution plan $\rightarrow$ Checks table constraints/indexes $\rightarrow$ Writes changes to Write-Ahead Log (WAL) $\rightarrow$ Updates heap table page in shared buffer memory $\rightarrow$ Returns success confirmation.

#### Q80: What is the purpose of `@Enumerated(EnumType.STRING)`?
**Answer**: It instructs Hibernate to persist Java enum values in the database as string names (e.g. `'INITIATED'`) rather than zero-based ordinal integers (`0`), preventing data corruption if enum list order changes.

#### Q81: What is a Database Index and why is it used?
**Answer**: A database index is a B-tree data structure that speeds up data retrieval operations on indexed columns at the cost of additional storage and slightly slower write operations.

#### Q82: Explain ACiD properties in relational databases.
**Answer**:
- **Atomicity**: Entire transaction succeeds or completely rolls back.
- **Consistency**: Database transitions from one valid state to another.
- **Isolation**: Concurrent transactions execute without cross-contamination.
- **Durability**: Committed data survives system crashes.

#### Q83: How does Spring Data JPA derive query implementation from method names?
**Answer**: Spring Data JPA parses method signatures (e.g., `findByClientIdAndStatus`) and automatically constructs corresponding JPQL / SQL queries at startup.

#### Q84: What is `@JoinColumn` used for?
**Answer**: It specifies the foreign key column name in the database table that establishes an entity relationship mapping.

#### Q85: What is Optimistic Locking in JPA?
**Answer**: Optimistic locking uses a `@Version` field column on entities. When updating a row, Hibernate checks if the version number matches; if another transaction updated the row in the interim, an `OptimisticLockException` is thrown.

---

### 6. End-to-End Workflows & Best Practices (Questions 86–100)

#### Q86: How does TradeVault handle Compliance & Sanctions Screening?
**Answer**: When a bill status advances, `SanctionsScreeningService` screens drawer/drawee names against sanctions list rules. If a match occurs, a `ComplianceCase` is opened and the transaction status updates to `COMPLIANCE_HOLD`, preventing further status advances until a Compliance Officer resolves the case.

#### Q87: Explain the Document Review Workflow in TradeVault.
**Answer**: Corporate clients upload PDF supporting documents linked to an Export Bill. Trade Officers view documents in `PdfViewerModal` and invoke `PUT /documents/{id}/review`, updating status to `REVIEWED` or `CLARIFICATION_REQUIRED`.

#### Q88: What happens during a payment settlement of an Export Bill?
**Answer**: An authorized user calls `POST /bills/{id}/payments`. `ExportBillServiceImpl.recordPayment()` creates a `BillPayment` record, updates `paidAmount` on `ExportBill`, and sets status to `PARTIALLY_PAID` or `PAID`.

#### Q89: How does the PDF viewer work in the browser without external plugins?
**Answer**: `PdfViewerModal.tsx` renders documents using HTML `<iframe>` or dynamic object blobs pointing to `GET /documents/{id}/view`, enabling native browser PDF rendering capabilities.

#### Q90: How are audit trails maintained for Export Bill status modifications?
**Answer**: Each status transition invokes `auditLogService.logAction(username, action, entityId)`, creating an immutable audit log record containing timestamp, actor, action detail, and client IP metadata.

#### Q91: Explain how role-based routing prevents non-admin users from accessing restricted tabs.
**Answer**: Client-side `<ProtectedRoute>` components inspect `user.role`. If unauthorized, the component blocks rendering and redirects the user or displays an authorization alert.

#### Q92: What security measures prevent unauthorized users from downloading sensitive PDFs?
**Answer**: Document endpoints require JWT authentication. In addition, `DocumentController` verifies if the user is a `CLIENT` and enforces client ID checks to ensure users can only view documents belonging to their corporate entity.

#### Q93: How does TradeVault prevent SQL Injection attacks?
**Answer**: All database interactions use Spring Data JPA repositories and Hibernate parameterized queries, ensuring user inputs are treated strictly as data literals rather than executable SQL statements.

#### Q94: How does TradeVault prevent Cross-Site Scripting (XSS) attacks?
**Answer**: React automatically escapes values injected into JSX templates, neutralizing `<script>` tag injections before rendering them into the browser DOM.

#### Q95: What is the purpose of `DatabaseSeedInitializer.java`?
**Answer**: It automates environment initialization during development and testing by seeding default user accounts (`admin`, `client_user`, `ops_user`) and baseline corporate clients into PostgreSQL upon startup.

#### Q96: How would you scale TradeVault to process 1,000,000 daily trade transactions?
**Answer**: Deploy Spring Boot nodes as stateless container pods on Kubernetes behind an AWS ALB, implement Redis caching for reference metadata and JWT blocklists, configure database read-replicas, and process heavy compliance screenings asynchronously using RabbitMQ or Apache Kafka message queues.

#### Q97: What testing strategies would you apply to TradeVault?
**Answer**: Unit testing with JUnit 5 and Mockito for service logic; Integration testing with `@SpringBootTest` and Testcontainers for PostgreSQL database interactions; End-to-End testing with Playwright or Cypress for React user workflows.

#### Q98: Explain how `GlobalExceptionHandler` handles unexpected generic exceptions.
**Answer**: Generic `Exception.class` handlers catch unhandled runtime errors, log complete stack trace logs internally for backend debugging, and return a clean HTTP 500 error response to the client without exposing internal system details.

#### Q99: Why is standardizing API response wrappers (`ApiResponse<T>`) beneficial?
**Answer**: It enforces consistent client-side response parsing. Every API call returns a predictable JSON structure (`{ success: boolean, message: string, data: T }`), simplifying frontend handling.

#### Q100: What key takeaways make TradeVault an enterprise-grade banking application?
**Answer**: Strict multi-tier separation of concerns, robust JWT authentication and role-based access control, transaction-safe JPA database operations, automated compliance sanctions hold workflows, audit trail logging, robust exception translation, and responsive React frontend state management.

---
**End of Official TradeVault Technical Execution Documentation**
