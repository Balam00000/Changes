# TradeVault Enterprise Architecture Documentation
**System Architecture, Component Topology, Data Models & Execution Flows**

---

## Executive Summary
TradeVault is an enterprise-grade Trade Finance and Corporate Banking application designed to manage complex trade operations, including Letters of Credit (LC), Bank Guarantees (BG), Export Bills Collections, Document Verifications, and Automated Compliance & Sanctions Screening. 

This document details the software architecture, folder responsibilities, file topologies, communication protocols, state management models, and data persistence design across the entire application ecosystem.

---

# SECTION 1: SYSTEM TOPOLOGY & HIGH-LEVEL ARCHITECTURE

TradeVault employs a decoupled, multi-tier architecture dividing concerns between a modern Single Page Application (SPA) client and a stateless, transaction-managed microservice backend.

## 1.1 High-Level Enterprise Topology ASCII Diagram

```
+-------------------------------------------------------------------------------------------------------+
|                                         PRESENTATION TIER                                             |
|                                       Browser Client (React)                                          |
|                                                                                                       |
|  [ Client UI Pages ] ---> [ React Context State ] ---> [ Axios Client Layer ]                         |
+---------------------------------------------------------------|---------------------------------------+
                                                                |
                                                                | HTTPS REST / JSON + Bearer JWT
                                                                v
+-------------------------------------------------------------------------------------------------------+
|                                         APPLICATION TIER                                              |
|                                      Spring Boot Application                                          |
|                                                                                                       |
|  +-------------------------------------------------------------------------------------------------+  |
|  | Security & Filter Layer                                                                         |  |
|  |   CorsFilter ---> JwtAuthenticationFilter ---> SecurityContextHolder                             |  |
|  +---------------------------------------------------|---------------------------------------------+  |
|                                                      v                                                |
|  +-------------------------------------------------------------------------------------------------+  |
|  | Presentation & REST Controller Layer                                                            |  |
|  |   AuthController, ExportBillController, DocumentController, ComplianceController, etc.           |  |
|  +---------------------------------------------------|---------------------------------------------+  |
|                                                      v                                                |
|  +-------------------------------------------------------------------------------------------------+  |
|  | Domain Business Logic Layer                                                                     |  |
|  |   ExportBillServiceImpl, SanctionsScreeningServiceImpl, TradeAnalyticsServiceImpl, etc.          |  |
|  +---------------------------------------------------|---------------------------------------------+  |
|                                                      v                                                |
|  +-------------------------------------------------------------------------------------------------+  |
|  | Data Access & Persistence Layer (ORM)                                                           |  |
|  |   Spring Data JPA Repositories ---> Hibernate ORM ---> HikariCP Connection Pool                 |  |
|  +---------------------------------------------------|---------------------------------------------+  |
+------------------------------------------------------|------------------------------------------------+
                                                       |
                                                       | Parameterized SQL Queries / JDBC
                                                       v
+-------------------------------------------------------------------------------------------------------+
|                                          DATA TIER                                                    |
|                                PostgreSQL Relational Database                                         |
|                                                                                                       |
|  Tables: users, corporate_clients, export_bills, export_bill_documents, compliance_cases, etc.        |
+-------------------------------------------------------------------------------------------------------+
```

## 1.2 Multi-Tier Layered Architecture Diagram

```
+-------------------------------------------------------------------------------------------------------+
|                                    LAYERED ARCHITECTURE REPRESENTATION                                |
+-------------------------------------------------------------------------------------------------------+
| LAYER 1: CLIENT PRESENTATION (React 18 SPA)                                                          |
|   - Entry Point: index.html -> main.tsx -> App.tsx                                                    |
|   - State Management: AuthContext + React Hook state                                                  |
|   - Client Routing: React Router v6 (Protected & Role-based routes)                                   |
|   - Network Adapter: Centralized Axios Instance with Request/Response Interceptors                     |
+-------------------------------------------------------------------------------------------------------+
                                                   |
                                                   v  (REST APIs over HTTP/HTTPS)
+-------------------------------------------------------------------------------------------------------+
| LAYER 2: SECURITY & API GATEWAY FILTERS (Spring Security 6)                                           |
|   - CORS Configuration Source (Port matching & origin white-listing)                                  |
|   - Stateless Session Management (STATELESS)                                                          |
|   - JWT Authentication Filter (Token extraction, validation, authority mapping)                      |
+-------------------------------------------------------------------------------------------------------+
                                                   |
                                                   v  (SecurityContext authenticated principal)
+-------------------------------------------------------------------------------------------------------+
| LAYER 3: CONTROLLER & API EXPOSURE LAYER (Spring MVC Controllers)                                     |
|   - Exposes RESTful JSON Endpoints                                                                    |
|   - Handles Request Body Deserialization & Response Packaging via ResponseEntity                       |
|   - Method Security Enforcement via @PreAuthorize annotations                                         |
+-------------------------------------------------------------------------------------------------------+
                                                   |
                                                   v  (DTOs / Domain Entities)
+-------------------------------------------------------------------------------------------------------+
| LAYER 4: SERVICE & BUSINESS DOMAIN LAYER (Spring Services)                                            |
|   - Encapsulates Core Banking & Trade Finance Rules                                                   |
|   - Manages Transaction Boundaries (@Transactional)                                                   |
|   - Executes Automated Compliance Sanctions Screening & Audit Logging                                 |
+-------------------------------------------------------------------------------------------------------+
                                                   |
                                                   v  (JPA Entity Instances)
+-------------------------------------------------------------------------------------------------------+
| LAYER 5: PERSISTENCE & ORM LAYER (Spring Data JPA / Hibernate)                                        |
|   - Maps Java Objects to PostgreSQL Relational Tables                                                 |
|   - Manages Entity Lifecycles (Transient, Managed, Detached)                                         |
|   - Executes HikariCP Connection Pooling & Parameterized SQL Query Generation                         |
+-------------------------------------------------------------------------------------------------------+
                                                   |
                                                   v  (SQL Statements over JDBC)
+-------------------------------------------------------------------------------------------------------+
| LAYER 6: RELATIONAL STORAGE (PostgreSQL DB)                                                           |
|   - Enforces Foreign Key Constraints, Unique Indices, and Data Integrity                              |
+-------------------------------------------------------------------------------------------------------+
```

---

# SECTION 2: PROJECT FOLDER STRUCTURE & FOLDER RESPONSIBILITIES

The project is structured as a mono-repository containing two distinct software projects: `Sample/` (Frontend React Client) and `backend/` (Spring Boot API Engine).

```
d:\Final_Application\
├── Sample/                     # React Frontend Single Page Application
│   ├── public/                 # Static web assets (icons, public images)
│   ├── src/                    # Primary TypeScript React source code
│   │   ├── api/                # API client configuration and modularized endpoint calls
│   │   ├── assets/             # Images, static media, and styling resources
│   │   ├── components/         # Reusable presentation and UI components
│   │   ├── context/            # Global React Context state providers
│   │   ├── pages/              # View/Page components associated with routes
│   │   ├── services/           # Auxiliary web service helpers
│   │   └── types.ts            # Global TypeScript interface and type definitions
│   ├── eslint.config.js        # Code quality and linting configuration
│   ├── index.html              # Single Page Application HTML root template
│   ├── package.json            # NPM dependencies, scripts, and package metadata
│   ├── postcss.config.js       # PostCSS plugin configurations (Tailwind CSS parsing)
│   ├── tailwind.config.js      # Tailwind CSS design system tokens and color themes
│   ├── tsconfig.json           # TypeScript compiler configuration
│   └── vite.config.js          # Vite build tool and development server configuration
│
└── backend/                    # Spring Boot Application Backend
    ├── pom.xml                 # Maven build descriptor and dependency manager
    └── src/
        └── main/
            ├── java/com/tradevault/
            │   ├── config/     # Spring Security, CORS, OpenAPI, and startup seed configs
            │   ├── controller/ # REST API Controllers (Request handlers)
            │   ├── dto/        # Data Transfer Objects for network payloads
            │   ├── entity/     # JPA ORM Entities mapped to PostgreSQL tables
            │   ├── exception/  # Global exception handlers and custom error definitions
            │   ├── repository/ # Spring Data JPA repositories (Data Access Objects)
            │   ├── security/   # Authorization verification and access evaluation services
            │   └── service/    # Business logic interfaces and service implementations
            └── resources/      # Application properties and database configuration resources
```

---

# SECTION 3: EXPLANATION OF EVERY FOLDER AND IMPORTANT FILE

## 3.1 Frontend Files and Folders (`Sample/`)

### Folders Architecture
- **`Sample/public/`**: Contains unbundled static assets served directly by the web server (e.g., favicons).
- **`Sample/src/api/`**: Architecture boundary for HTTP network communication. Isolates network implementation details from UI components.
- **`Sample/src/components/`**: Reusable UI presentation elements that do not control routing (e.g., modals, alert banners, navigational bars).
- **`Sample/src/context/`**: Global state containers built on React Context API.
- **`Sample/src/pages/`**: View components mapped directly to application routes. Orchestrates UI components, local state, and API service calls.
- **`Sample/src/types.ts`**: Centralized type safety contract defining TypeScript interfaces for domain entities, API payloads, and enum types.

### Key Frontend Files
- **`Sample/src/main.tsx`**: Application entry point. Mounts the React component tree into the DOM root element (`<div id="root">`) and wraps the application with `<AuthProvider>`.
- **`Sample/src/App.tsx`**: Root routing architecture configuration. Declares `<BrowserRouter>`, defines page routes, and enforces `<ProtectedRoute>` guards based on user authentication status and roles.
- **`Sample/src/api/axios.ts`**: Configures the central Axios HTTP client. Contains the Request Interceptor that automatically attaches Bearer JWT tokens to outbound headers, and the Response Interceptor that handles HTTP 401 Unauthorized redirects.
- **`Sample/src/api/index.ts`**: Modularized collection of API invocation functions (e.g., `exportBillApi`, `documentApi`, `complianceApi`).
- **`Sample/src/context/AuthContext.tsx`**: Manages global authentication state, token persistence in `localStorage`, user session deserialization, and authentication helper methods (`login`, `logout`).
- **`Sample/src/pages/BillsCollections.tsx`**: Main UI page for the Export Bills Collection module. Orchestrates bill registrations, status advances, payment processing, and document attachments.
- **`Sample/src/pages/ComplianceCases.tsx`**: Management dashboard for Compliance Officers to inspect and resolve automated sanctions screening holds.
- **`Sample/src/pages/Dashboard.tsx`**: Executive overview presenting key metrics, transaction analytics, and trade portfolio summaries.
- **`Sample/src/components/PdfViewerModal.tsx`**: Specialized in-browser document viewer component capable of displaying uploaded PDF files and supporting officer review status updates.
- **`Sample/vite.config.js`**: Build configuration file defining Vite server ports, compilation targets, and development proxies.

---

## 3.2 Backend Files and Folders (`backend/`)

### Folders Architecture
- **`com.tradevault.config`**: Central configuration package containing Spring Security filters, CORS rules, database initializers, and OpenAPI definitions.
- **`com.tradevault.controller`**: Controller layer exposing REST endpoints. Translates incoming HTTP requests into service calls and returns structured HTTP responses.
- **`com.tradevault.dto`**: Data Transfer Objects used to structure API requests and responses, isolating database entities from external API contracts.
- **`com.tradevault.entity`**: Domain entities mapped to relational database tables using JPA and Hibernate annotations.
- **`com.tradevault.exception`**: Global exception handling package using Spring `@RestControllerAdvice` to convert Java exceptions into standardized JSON responses.
- **`com.tradevault.repository`**: Data access layer extending Spring Data JPA interfaces for database operations.
- **`com.tradevault.security`**: Security service package containing custom access control logic for multi-tenant and corporate client data isolation.
- **`com.tradevault.service`**: Service layer interface definitions and implementation classes containing application business logic and transaction boundaries.

### Key Backend Files
- **`TradeVaultApplication.java`**: Main Spring Boot entry point annotated with `@SpringBootApplication`. Launches embedded Tomcat and initializes the Spring IoC container.
- **`config/SecurityConfig.java`**: Main security architecture configuration. Defines the `SecurityFilterChain`, disables CSRF for stateless REST execution, configures CORS rules, enforces stateless session policy, and registers the custom JWT filter.
- **`config/JwtAuthenticationFilter.java`**: Request filter extending `OncePerRequestFilter`. Intercepts incoming HTTP requests, extracts the JWT Bearer token, validates token signatures, builds authority lists, and populates `SecurityContextHolder`.
- **`config/JwtTokenProvider.java`**: Utility component responsible for generating, signing, parsing, and validating JWT tokens using secret keys and HMAC algorithms.
- **`config/DatabaseSeedInitializer.java`**: Startup initialization bean that populates baseline database records (default administrative users, corporate clients, initial bills) upon container boot.
- **`controller/ExportBillController.java`**: REST controller exposing endpoints for Export Bills lifecycle operations, payment recording, and document uploads.
- **`controller/DocumentController.java`**: REST controller managing binary document retrieval, inline PDF preview streaming, file downloads, and review status updates.
- **`controller/ComplianceController.java`**: REST controller handling compliance case management, sanctions hit reviews, and hold override resolutions.
- **`service/ExportBillServiceImpl.java`**: Core business service implementing Export Bill business rules, compliance sanctions integration, payment settlements, and transaction management.
- **`service/SanctionsScreeningServiceImpl.java`**: Compliance service executing automated sanctions screening against trade parties and managing compliance case creation.
- **`service/ExportBillDocumentServiceImpl.java`**: Document management service handling disk-based binary file storage, UUID generation, MIME type evaluation, and document metadata persistence.
- **`exception/GlobalExceptionHandler.java`**: Controller advice handling application exceptions (`ResourceNotFoundException`, `AccessDeniedException`, `IllegalStateException`), converting them into clean HTTP status codes and structured error payloads.

---

# SECTION 4: FRONTEND ARCHITECTURE

The frontend is designed as a modular, component-based Single Page Application (SPA) leveraging React 18, TypeScript, and Vite.

```
+-------------------------------------------------------------------------------------------------------+
|                                        FRONTEND ARCHITECTURE                                          |
+-------------------------------------------------------------------------------------------------------+
|                                           HTML5 ENTRY POINT                                           |
|                                              index.html                                               |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
|                                           REACT DOM MOUNT                                             |
|                                              main.tsx                                                 |
|                                (Wraps tree in AuthProvider context)                                   |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
|                                         ROUTING & SECURITY                                            |
|                                              App.tsx                                                  |
|                                 (BrowserRouter + ProtectedRoute)                                      |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                         +--------------------------+--------------------------+
                         |                                                     |
                         v                                                     v
+---------------------------------------------------+     +---------------------------------------------+
|               UNAUTHENTICATED ROUTES              |     |              PROTECTED ROUTES               |
|  - /login (Login Page Component)                  |     |  - /dashboard (Dashboard Page)              |
|  - /register (Register Page Component)            |     |  - /bills (Bills & Collections Page)        |
|                                                   |     |  - /compliance (Compliance Cases Page)      |
+---------------------------------------------------+     +---------------------------------------------+
                                                                               |
                                                                               v
                                                          +---------------------------------------------+
                                                          |              PAGE COMPONENTS                |
                                                          |  (State, API dispatchers, Modal controls)   |
                                                          +--------------------+------------------------+
                                                                               |
                                                                               v
                                                          +---------------------------------------------+
                                                          |           REUSABLE UI COMPONENTS            |
                                                          |  (PdfViewerModal, ComplianceHoldPanel)      |
                                                          +---------------------------------------------+
```

## 4.1 Component Architecture & Layout Strategy
1. **Entry Point Layer**: `index.html` provides the DOM anchor (`#root`). `main.tsx` mounts the application and provides global contexts.
2. **Routing Layer**: `App.tsx` configures routes using React Router v6. It utilizes a custom `<ProtectedRoute>` component to verify token presence and role entitlements before rendering protected page layouts.
3. **Page Layer**: Located in `src/pages/`. Pages act as container components responsible for fetching domain data via API services, maintaining view-level state, and orchestrating presentation components.
4. **Component Layer**: Reusable presentational components located in `src/components/`. Components receive data and callback handlers via typed TypeScript props.

---

# SECTION 5: BACKEND ARCHITECTURE

The backend is built on Spring Boot 3 using a classic 4-Tier Layered Architecture model.

```
+-------------------------------------------------------------------------------------------------------+
|                                         BACKEND ARCHITECTURE                                          |
+-------------------------------------------------------------------------------------------------------+
| INCOMING HTTP REST REQUEST                                                                            |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
| 1. SECURITY & FILTER LAYER (SecurityConfig, JwtAuthenticationFilter)                                  |
|    - Validates Bearer JWT Token signature & expiration                                               |
|    - Populates SecurityContextHolder with User Principal & Roles                                      |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
| 2. CONTROLLER LAYER (ExportBillController, AuthController, etc.)                                      |
|    - Handles HTTP Protocol, Path Mapping, and Request Deserialization                                 |
|    - Enforces Method Security (@PreAuthorize)                                                        |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
| 3. SERVICE LAYER (ExportBillServiceImpl, SanctionsScreeningServiceImpl)                               |
|    - Implements Banking Rules, Workflow Logic, and Compliance Checks                                 |
|    - Controls Transaction Boundaries (@Transactional)                                                 |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    v
+-------------------------------------------------------------------------------------------------------+
| 4. PERSISTENCE LAYER (ExportBillRepository, Hibernate ORM, HikariCP)                                  |
|    - Maps Objects to Database Relational Tables                                                       |
|    - Generates & Executes Parameterized SQL Queries against PostgreSQL                                |
+-------------------------------------------------------------------------------------------------------+
```

## 5.1 Layer Responsibilities & Isolation
- **Security Layer**: Intercepts requests before reaching controllers. Rejects unauthorized requests early at the filter chain level.
- **Controller Layer**: Decoupled from core business rules. Responsible solely for protocol processing, request validation, and HTTP response formatting.
- **Service Layer**: Contains domain logic. Independent of HTTP protocols, allowing methods to be reused across different entry points (e.g., REST controllers, scheduled background tasks).
- **Persistence Layer**: Abstracts SQL database queries using Spring Data JPA interfaces, maintaining data access separation from business services.

---

# SECTION 6: DATABASE ARCHITECTURE

TradeVault relies on a PostgreSQL relational database system managed through JPA entity mappings.

## 6.1 Database Entity-Relationship Topology Diagram

```
+---------------------------+             +---------------------------+
|    corporate_clients      |             |           users           |
+---------------------------+             +---------------------------+
| PK  id                    | <---------+ | PK  id                    |
|     company_name          | 1       * | |     username              |
|     registration_number   |           | |     password (BCrypt)     |
|     country               |           | |     role                  |
+---------------------------+           | | FK  corporate_client_id   |
              | 1                       +---------------------------+
              |                                       | 1
              | *                                     |
              v                                       v *
+---------------------------+             +---------------------------+
|       export_bills        |             |        audit_logs         |
+---------------------------+             +---------------------------+
| PK  id                    |             | PK  id                    |
|     bill_number (Unique)  |             |     action                |
|     amount                |             |     username              |
|     status (Enum)         |             |     timestamp             |
| FK  client_id             |             +---------------------------+
+---------------------------+
       | 1             | 1
       |               |
       | *             | *
       v               v
+------------------+ +------------------+ +---------------------------+
| export_bill_docs | |  bill_payments   | |     compliance_cases      |
+------------------+ +------------------+ +---------------------------+
| PK  id           | | PK  id           | | PK  id                    |
|     file_name    | |     payment_amt  | |     case_number           |
|     file_path    | |     settlement   | |     sanctions_status      |
|     review_status| | FK  export_bill_id| | FK  export_bill_id        |
| FK  export_bill_id| +------------------+ +---------------------------+
+------------------+
```

## 6.2 Relational Entity Mappings & Strategies
1. **`User` Entity**: Mapped to `users` table. Holds user credentials, assigned roles (`CLIENT`, `OPERATIONS`, `TRADE_OFFICER`, `RELATIONSHIP_MANAGER`, `ADMIN`), and an optional `@ManyToOne` reference to a `CorporateClient`.
2. **`CorporateClient` Entity**: Mapped to `corporate_clients` table. Represents corporate entities engaging in trade activities.
3. **`ExportBill` Entity**: Mapped to `export_bills` table. Core trade finance entity tracking financial amounts, maturity dates, and workflow statuses using `@Enumerated(EnumType.STRING)`.
4. **`ExportBillDocument` Entity**: Mapped to `export_bill_documents` table. Stores metadata for uploaded physical trade documents (commercial invoices, bills of lading), linked to `ExportBill` via foreign keys.
5. **`ComplianceCase` Entity**: Mapped to `compliance_cases` table. Manages sanctions screening holds and review audit records linked to trade transactions.

---

# SECTION 7: FRONTEND-BACKEND COMMUNICATION & API ARCHITECTURE

Communication between the React client and Spring Boot backend is strictly asynchronous over RESTful HTTP/HTTPS interfaces using JSON formatting and Multipart form streams.

```
+-------------------------------------------------------------------------------------------------------+
|                                    COMMUNICATION ARCHITECTURE                                         |
+-------------------------------------------------------------------------------------------------------+
| REACT CLIENT (BROWSER)                                                                                |
|   1. User action triggers event in Page Component                                                     |
|   2. Invokes API method in src/api/index.ts                                                           |
|   3. Central Axios instance (src/api/axios.ts) intercepts outbound request                             |
|   4. Reads 'tv_token' from localStorage & sets header: "Authorization: Bearer <JWT>"                   |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    | HTTP REST Request (JSON Payload / Multipart Stream)
                                                    v
+-------------------------------------------------------------------------------------------------------+
| SPRING BOOT BACKEND (TOMCAT)                                                                          |
|   1. JwtAuthenticationFilter intercepts request                                                       |
|   2. Validates Bearer token & sets SecurityContext                                                    |
|   3. DispatcherServlet routes request to target Controller                                           |
|   4. Jackson ObjectMapper deserializes JSON payload into Java objects                                 |
|   5. Service Layer processes request & returns result                                                 |
|   6. Controller wraps result in ResponseEntity<ApiResponse<T>>                                         |
+---------------------------------------------------|---------------------------------------------------+
                                                    |
                                                    | HTTP Response (JSON Payload: 200 OK / 4xx / 5xx)
                                                    v
+-------------------------------------------------------------------------------------------------------+
| REACT CLIENT (RESPONSE PROCESSING)                                                                    |
|   1. Axios Response Interceptor receives HTTP packet                                                  |
|   2. Checks status code (If 401: clears storage & redirects to /login)                                |
|   3. Unwraps data payload and resolves JS Promise                                                     |
|   4. Component receives data, updates local state, and triggers React DOM re-render                   |
+-------------------------------------------------------------------------------------------------------+
```

## 7.1 Standard API Response Wrapper Structure
All REST API endpoints return a standardized, uniform response wrapper structure (`ApiResponse<T>`) to simplify client-side handling:

```typescript
// Standardized API Structure
{
  "success": true,
  "message": "Export Bill initiated successfully",
  "data": {
    "id": 1042,
    "billNumber": "EXP-BILL-8821",
    "amount": 150000.00,
    "status": "INITIATED"
  }
}
```

---

# SECTION 8: AUTHENTICATION & AUTHORIZATION ARCHITECTURE

TradeVault implements a stateless, token-based authentication and Role-Based Access Control (RBAC) architecture using JSON Web Tokens (JWT) and Spring Security 6.

```
+-------------------------------------------------------------------------------------------------------+
|                                    AUTHENTICATION ARCHITECTURE                                        |
+-------------------------------------------------------------------------------------------------------+
| CLIENT                                                                   BACKEND                      |
|   │                                                                         │                         |
|   ├─── 1. POST /api/v1/auth/login { username, password } ------------------►│                         |
|   │                                                                         ├── 2. AuthController     |
|   │                                                                         ├── 3. AuthenticationManager|
|   │                                                                         │    verifies BCrypt hash |
|   │                                                                         ├── 4. JwtTokenProvider   |
|   │                                                                         │    generates Signed JWT |
|   │◄── 5. Returns { token: "eyJhbG...", user: {...} } ----------------------┤                         |
|   │                                                                         │                         |
|   ├─── 6. Stores token in localStorage ('tv_token')                         │                         |
|   ├─── 7. Stores user state in AuthContext                                  │                         |
|   │                                                                         │                         |
|   │                                                                         │                         |
|   │    AUTHENTICATED REQUEST EXECUTION                                      │                         |
|   │                                                                         │                         |
|   ├─── 8. GET /api/v1/bills                                                 │                         |
|   │    Header: "Authorization: Bearer eyJhbG..." --------------------------►│                         |
|   │                                                                         ├── 9. JwtAuthFilter      |
|   │                                                                         │    validates signature  |
|   │                                                                         ├── 10. SecurityContext   |
|   │                                                                         │     populated           |
|   │                                                                         ├── 11. Controller executes|
|   │◄── 12. Returns HTTP 200 OK + JSON Payload ------------------------------┤                         |
+-------------------------------------------------------------------------------------------------------+
```

## 8.1 Role-Based Access Control Matrix

| System Role | Granted Permissions & Module Access |
| :--- | :--- |
| **`CLIENT`** | Register Export Bills, upload trade documents, view own corporate client trade records and status trackers. Restricted from compliance management. |
| **`OPERATIONS`** / **`TRADE_OFFICER`** | Review and verify uploaded trade documents, issue collection orders, advance trade bill workflow statuses, inspect compliance holds. |
| **`RELATIONSHIP_MANAGER`** | Inspect and manage trade pipelines assigned to corporate clients under their portfolio. |
| **`TREASURY`** | Record trade bill settlements, payment receipts, and manage financial liquidations. |
| **`ADMIN`** | Full platform access, user management, global system configuration, audit ledger inspection, compliance hold overrides. |

---

# SECTION 9: STATE MANAGEMENT ARCHITECTURE

State management in TradeVault is partitioned into two main tiers: **Global Application State** and **Local Component State**.

```
+-------------------------------------------------------------------------------------------------------+
|                                    STATE MANAGEMENT ARCHITECTURE                                      |
+-------------------------------------------------------------------------------------------------------+
| GLOBAL APPLICATION STATE (React Context API)                                                          |
|   - Container: AuthContext.tsx                                                                        |
|   - Managed Data: Authenticated User Principal, Role details, JWT Token string, Authentication status |
|   - Lifecycle: Persists across route navigation, synchronized with browser localStorage                |
+-------------------------------------------------------------------------------------------------------+
                                                   │
                                                   ▼ Provides Auth State & Token
+-------------------------------------------------------------------------------------------------------+
| LOCAL VIEW COMPONENT STATE (React useState / useEffect Hooks)                                         |
|   - Containers: Page Components (e.g. BillsCollections.tsx, ComplianceCases.tsx)                       |
|   - Managed Data: Page Data Collections (bills, documents), Active Modals, Form Inputs, Loading flags |
|   - Lifecycle: Instantiated on page mount, destroyed on page unmount                                  |
+-------------------------------------------------------------------------------------------------------+
                                                   │
                                                   ▼ Triggers React Re-render
+-------------------------------------------------------------------------------------------------------+
| REACT VIRTUAL DOM RECONCILIATION & DOM COMMIT                                                         |
|   - Compares Virtual DOM fiber trees, computes minimal diffs, flushes layout updates to Real DOM       |
+-------------------------------------------------------------------------------------------------------+
```

---

# SECTION 10: ARCHITECTURAL EXECUTION FLOWS

## 10.1 Trade Document Upload Architectural Execution Flow

```
[ USER (BROWSER) ]
       │
       ├── 1. Selects PDF file in BillsCollections.tsx UI
       ├── 2. React state stores File object (selectedPdfFile)
       ├── 3. User submits upload form
       ├── 4. Handler constructs JavaScript FormData object:
       │      formData.append('file', selectedPdfFile)
       │      formData.append('documentType', 'Commercial Invoice')
       │
       ▼
[ AXIOS CLIENT LAYER ]
       │
       ├── 5. Dispatches POST to /api/v1/bills/1042/documents
       ├── 6. Interceptor attaches "Authorization: Bearer <token>"
       ├── 7. Browser sends multipart/form-data HTTP packet
       │
       ▼
[ SPRING SECURITY FILTER CHAIN ]
       │
       ├── 8. JwtAuthenticationFilter validates Bearer token
       ├── 9. Establishes SecurityContext principal
       │
       ▼
[ REST CONTROLLER (ExportBillController) ]
       │
       ├── 10. @PreAuthorize evaluates user role (OPERATIONS/CLIENT/ADMIN)
       ├── 11. Spring MultipartResolver receives file binary stream
       ├── 12. Delegates to ExportBillDocumentServiceImpl
       │
       ▼
[ SERVICE LAYER (ExportBillDocumentServiceImpl) ]
       │
       ├── 13. Generates unique filename (UUID + extension)
       ├── 14. Writes file bytes to disk storage directory (/uploads/documents/)
       ├── 15. Instantiates ExportBillDocument JPA entity with metadata
       ├── 16. Invokes ExportBillDocumentRepository.save()
       │
       ▼
[ PERSISTENCE LAYER (JPA / HIBERNATE / POSTGRESQL) ]
       │
       ├── 17. Hibernate generates parameterized SQL INSERT statement
       ├── 18. HikariCP connection executes query in PostgreSQL DB
       ├── 19. DB commits transaction & returns generated primary key
       │
       ▼
[ RESPONSE RETURN & UI RE-RENDER ]
       │
       ├── 20. Service returns persisted entity to Controller
       ├── 21. Controller wraps entity in ResponseEntity.ok(ApiResponse)
       ├── 22. Jackson serializes response into JSON payload
       ├── 23. Axios receives 200 OK, unwraps payload, and resolves Promise
       ├── 24. React updates local state (setDocuments), triggers Virtual DOM diffing,
       │       renders new document row in UI, and displays success toast
```

## 10.2 Automated Sanctions Screening & Compliance Hold Execution Flow

```
[ STATUS ADVANCE INITIATED ]
       │
       ├── 1. Trade Officer clicks 'Advance Status' on Export Bill
       ├── 2. API issues PUT /api/v1/bills/1042/status { status: "SENT_FOR_COLLECTION" }
       │
       ▼
[ SPRING BOOT SERVICE LAYER ]
       │
       ├── 3. ExportBillServiceImpl.updateBillStatus() executes
       ├── 4. Invokes SanctionsScreeningService.screenTransaction()
       │
       ▼
[ COMPLIANCE EVALUATION ]
       │
       ├── 5. Screen drawer and drawee names against Sanctions Rules
       │
       ├─────────────────────────────────┐
       │ Hit Detected                    │ No Hit
       ▼                                 ▼
[ COMPLIANCE HOLD TRIGGERED ]     [ WORKFLOW ADVANCES ]
       │                                 │
       ├── 6. Create ComplianceCase      ├── 6. Update ExportBill status
       │      record in DB               │      to SENT_FOR_COLLECTION
       ├── 7. Throw IllegalStateException├── 7. Commit Transaction
       │      ("COMPLIANCE_HOLD: ...")   │
       │                                 ▼
       ▼                          Return HTTP 200 OK
[ GLOBAL EXCEPTION HANDLER ]
       │
       ├── 8. Catches IllegalStateException
       ├── 9. Returns HTTP 403 Forbidden + JSON Error Payload
       │
       ▼
[ REACT CLIENT RESPONSE ]
       │
       ├── 10. Axios interceptor catches HTTP 403 error
       ├── 11. Page component catches rejected Promise
       ├── 12. Stores compliance hold error message in state
       ├── 13. React re-renders view displaying <ComplianceHoldPanel /> UI Banner
```

---
**End of Official TradeVault Enterprise Architecture Documentation**
