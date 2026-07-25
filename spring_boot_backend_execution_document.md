# TradeVault Spring Boot Backend Execution Document
**Enterprise Architecture, Framework Internals & Request Execution Lifecycle**

---

# SECTION 1: END-TO-END SPRING BOOT REQUEST PIPELINE

Every HTTP request that hits the TradeVault backend (`http://localhost:8300/api/v1/...`) passes through an identical 16-stage Spring Boot execution pipeline. This section details every internal component involved in processing requests.

```
                  ┌─────────────────────────────────────────┐
                  │          1. HTTP Request (TCP)          │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │    2. Embedded Tomcat Connector Pool    │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │     3. SecurityFilterChain Execution    │
                  │  (CorsFilter -> JwtAuthFilter -> ...)   │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │ 4. JwtAuthenticationFilter (OncePerReq) │
                  │  -> Validates JWT Signature & Claims    │
                  │  -> Populates SecurityContextHolder     │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │ 5. DispatcherServlet (Front Controller) │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │   6. HandlerMapping & HandlerAdapter   │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │ 7. Method PreAuthorize Check (@PreAuth) │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │  8. Jackson JSON Deserialization & DTO   │
                  │             Validation (@Valid)         │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │ 9. Controller Invocation (@RestController)│
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │10. Transactional AOP Proxy (@Transactional)│
                  │  -> Opens Connection & Starts Tx        │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │11. Service Layer Logic (@Service)       │
                  │  -> Sanctions, Business Rules, Auditing │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │12. JPA Repository Call (@Repository)    │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │13. Hibernate Orm Engine & Persistence Ctx│
                  │  -> Dirty Checking & Pre-Flush Sync     │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │14. SQL Generation & HikariCP JDBC Call  │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │  15. MySQL Database Execution Engine    │
                  └────────────────────┬────────────────────┘
                                       │
                                       ▼
                  ┌─────────────────────────────────────────┐
                  │16. Response Serialization & HTTP 200    │
                  │  -> Entity -> DTO -> Jackson JSON -> Net│
                  └─────────────────────────────────────────┘
```

---

## 1.1 Deep Dive: Step-by-Step Internal Execution

### Step 1: HTTP Request Transmission
* **Protocol**: HTTP 1.1 over TCP socket connection on port `8300`.
* **URL Structure**: `http://localhost:8300/api/v1/bills?clientId=1`
* **Context Path**: `/api/v1` (configured via `server.servlet.context-path=/api/v1` in [application.properties](file:///d:/Final_Application/backend/src/main/resources/application.properties#L3)).

### Step 2: Embedded Tomcat Container & Thread Pool Execution
* Spring Boot boots an embedded Tomcat web server.
* Tomcat assigns an active `Http11NioProtocol` worker thread from its worker pool (`exec-1`, `exec-2`, etc.) to service the socket connection.
* Tomcat wraps the incoming socket byte stream into a `jakarta.servlet.http.HttpServletRequest` and creates a clean `jakarta.servlet.http.HttpServletResponse`.

### Step 3: Spring Security Filter Chain Entry
* The request is intercepted by Spring Security's `DelegatingFilterProxy`, which delegates to the `FilterChainProxy`.
* The `SecurityFilterChain` bean defined in [SecurityConfig.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/config/SecurityConfig.java#L64-L78) evaluates the configured security rules:
  1. **CSRF**: Disabled (`csrf.disable()`) for stateless REST execution.
  2. **CORS Filter**: Evaluates `CorsConfigurationSource` (allowing `http://localhost:5173`).
  3. **Session Policy**: Enforces `SessionCreationPolicy.STATELESS` (no `JSESSIONID` cookie generated).
  4. **Url Authorization Rules**:
     * `/auth/**`, `/swagger-ui/**`, `/v3/api-docs/**` -> `permitAll()`
     * `anyRequest()` -> `.authenticated()`

### Step 4: JWT Filter & Security Context Population
* **Filter File**: [JwtAuthenticationFilter.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/config/JwtAuthenticationFilter.java#L23-L70)
* Extends `OncePerRequestFilter`, guaranteeing execution exactly once per request thread.
* **Execution Flow**:
  1. `getJwtFromRequest(request)` reads `Authorization: Bearer <token>` header or `?token=` parameter.
  2. Parses and verifies signature using `JwtTokenProvider.validateToken(jwt)` via HMAC-SHA512 (`Keys.hmacShaKeyFor(secret.getBytes())`).
  3. Extracts `username` and `role` claims from JWT.
  4. Formats role into standard granted authority (`ROLE_OPERATIONS`, `ROLE_CLIENT`, etc.).
  5. Instantiates `UsernamePasswordAuthenticationToken(username, null, authorities)` and attaches web details.
  6. **SecurityContext Registration**: Sets authentication object in thread-local storage:
     ```java
     SecurityContextHolder.getContext().setAuthentication(authentication);
     ```

### Step 5: DispatcherServlet Execution (Front Controller Pattern)
* After traversing all security filters, the request reaches `DispatcherServlet.doDispatch(request, response)`.
* `DispatcherServlet` is the centralized core controller of Spring Web MVC that coordinates request handling, handler selection, parameter binding, and response rendering.

### Step 6: HandlerMapping & HandlerAdapter Resolution
1. `RequestMappingHandlerMapping` scans all `@RestController` annotated classes and matches URL `/bills` + HTTP Method `POST` to `ExportBillController.createBill(...)`.
2. `RequestMappingHandlerAdapter` is invoked to handle the method parameter preparation and invocation.

### Step 7: Method Level Access Control (@PreAuthorize)
* Before executing the controller method, Spring Security's AOP interceptor (`MethodSecurityInterceptor`) intercepts the call.
* Evaluates `@PreAuthorize("hasAnyRole('CLIENT','OPERATIONS','RELATIONSHIP_MANAGER', 'ADMIN')")`.
* Checks `SecurityContextHolder.getContext().getAuthentication().getAuthorities()`. If role check fails, throws `AccessDeniedException` (caught by `GlobalExceptionHandler`).

### Step 8: JSON Deserialization & DTO Validation
1. `HttpMessageConverter` (`MappingJackson2HttpMessageConverter`) reads HTTP request body JSON and deserializes it into Java object targets (`ExportBill` entity or DTO).
2. If `@Valid` is present on the controller signature, `LocalValidatorFactoryBean` validates constraints (`@NotBlank`, `@Size`, `@Email`, etc.).
3. If validation fails, `MethodArgumentNotValidException` is thrown and processed by `GlobalExceptionHandler.handleValidationExceptions(...)`.

### Step 9: Controller Handler Execution
* [ExportBillController.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/controller/ExportBillController.java#L91-L100) receives control.
* Performs security access assertion via `TradeSecurityService.checkClientAccess(clientId, principal)`.
* Calls `billService.createBill(bill, clientId, principal.getName())`.

### Step 10: Transactional AOP Proxy Boundary (@Transactional)
* `ExportBillServiceImpl` is wrapped by a Spring CGLIB AOP Proxy.
* `TransactionInterceptor` catches the method execution:
  1. Calls `PlatformTransactionManager` (`JpaTransactionManager`).
  2. Borrows a JDBC `java.sql.Connection` from HikariCP pool.
  3. Disables auto-commit (`connection.setAutoCommit(false)`).
  4. Binds connection to current thread (`TransactionSynchronizationManager`).

### Step 11: Service Layer Business Logic
* [ExportBillServiceImpl.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/service/ExportBillServiceImpl.java#L96-L151) executes business rules:
  1. Resolves `CorporateClient` entity via `clientRepository.findById(clientId)`.
  2. Validates referenced `LetterOfCredit` status (must be `ACTIVE`).
  3. Sets bill status to `INITIATED` and tracking status to `DOCUMENTS_PREPARED`.
  4. Generates unique bill number `EXP-BILL-XXXX` if absent.
  5. Triggers automated sanctions screening via `SanctionsScreeningService.screenEntity(...)`.
  6. Dispatches notification via `NotificationService`.
  7. Records audit trail via `AuditLogService.log(...)`.

### Step 12: JPA Repository Call
* Service calls `billRepository.save(bill)`.
* `ExportBillRepository` extends `JpaRepository<ExportBill, Long>` provided by Spring Data JPA.
* Spring Data JPA routes call to `SimpleJpaRepository.save(entity)`.

### Step 13: Hibernate ORM Engine & Persistence Context
1. Entity is attached to Hibernate `PersistenceContext` (First-Level Cache).
2. Hibernate determines entity state (`NEW` vs `MANAGED`).
3. Generates primary key using MySQL identity strategy (`GenerationType.IDENTITY`).
4. **Flush Synchronization**: Before transaction commit, Hibernate flushes pending state changes to the database.

### Step 14: SQL Generation & HikariCP JDBC Transmission
* Hibernate engine translates entity mapping to parameterized SQL statement:
  ```sql
  INSERT INTO export_bills 
  (amount, bill_date, bill_number, bill_type, buyer_country, collection_bank, 
   created_at, currency, drawee_name, drawer_name, maturity_date, paid_amount, 
   status, tracking_status, client_id, lc_id) 
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
  ```
* Prepared statement parameters are bound securely to prevent SQL injection.
* Sent to MySQL server over TCP via HikariCP connection wrapper.

### Step 15: MySQL Database Execution Engine
* Database engine parses SQL, checks table indexes (`PRIMARY`, `bill_number` UNIQUE index).
* Inserts row into `tradevault.export_bills` table.
* Returns generated AUTO_INCREMENT ID back to Hibernate.
* Transaction commits (`connection.commit()`), releasing connection back to HikariCP pool.

### Step 16: Response Serialization & JSON Transmission
1. Controller wraps return payload in `ResponseEntity.ok(ApiResponse.success("...", created))`.
2. Jackson `ObjectMapper` serializes `ApiResponse<ExportBill>` Java object hierarchy into JSON string representation.
3. Servlet container writes HTTP header `Content-Type: application/json` and status `200 OK`.
4. Response byte buffer transmitted over network to React client.

---

# SECTION 2: SPRING CORE ARCHITECTURE & INTERNALS

## 2.1 Inversion of Control (IoC) & ApplicationContext

Inversion of Control (IoC) is the foundational architectural principle of Spring. Instead of application components directly instantiating dependencies using `new`, control over object creation, configuration, and lifecycle management is inverted to the Spring IoC Container (`ApplicationContext`).

```
                ┌──────────────────────────────────────────────┐
                │          Spring IoC Container                │
                │        (AnnotationConfigServlet              │
                │           WebServerApplicationContext)       │
                │                                              │
                │  ┌────────────────────────────────────────┐  │
                │  │            Bean Definition             │  │
                │  │                Registry                │  │
                │  └───────────────────┬────────────────────┘  │
                │                      │                       │
                │                      ▼                       │
                │  ┌────────────────────────────────────────┐  │
                │  │            Singleton Bean              │  │
                │  │               Factory                  │  │
                │  │  (UserRepository, AuthServiceImpl...)  │  │
                │  └────────────────────────────────────────┘  │
                └──────────────────────────────────────────────┘
```

In TradeVault:
* `TradeVaultApplication` boots the `AnnotationConfigServletWebServerApplicationContext`.
* The container acts as a central registry holding all managed objects (**Spring Beans**).

## 2.2 Dependency Injection (DI) Mechanisms

Spring Boot injects managed dependencies into components using three supported mechanisms. TradeVault enforces **Constructor Injection** as the recommended enterprise design pattern.

### 1. Constructor Injection (Preferred Standard)
Used throughout TradeVault's controllers and services (e.g., [ExportBillController.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/controller/ExportBillController.java#L41-L50)):
```java
@RestController
public class ExportBillController {
    private final ExportBillService billService;
    private final ExportBillDocumentService documentService;
    private final UserRepository userRepository;
    private final TradeSecurityService tradeSecurityService;

    // Direct Constructor Injection — immutability guaranteed by final fields
    public ExportBillController(
            ExportBillService billService,
            ExportBillDocumentService documentService,
            UserRepository userRepository,
            TradeSecurityService tradeSecurityService) {
        this.billService = billService;
        this.documentService = documentService;
        this.userRepository = userRepository;
        this.tradeSecurityService = tradeSecurityService;
    }
}
```
**Benefits**:
* Guarantees immutability (`final` references).
* Prevents `NullPointerException` by ensuring components cannot be instantiated without required dependencies.
* Facilitates unit testing without requiring Spring test runner reflection.

### 2. Setter / Field Injection (@Autowired)
Used in utility configuration classes (e.g., [SecurityConfig.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/config/SecurityConfig.java#L28-L29)):
```java
@Autowired
private JwtAuthenticationFilter jwtAuthenticationFilter;
```

---

## 2.3 Spring Bean Lifecycle

Every Spring Bean managed within TradeVault undergoes a strict, deterministic lifecycle from application startup to shutdown:

```
  ┌─────────────────────────────────────────────────────────────┐
  │ 1. Bean Definition Loading & Metadata Registration          │
  └──────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
  ┌─────────────────────────────────────────────────────────────┐
  │ 2. Bean Instantiation (Constructor Invocation)              │
  └──────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
  ┌─────────────────────────────────────────────────────────────┐
  │ 3. Dependency Injection (Populate Bean Properties)          │
  └──────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
  ┌─────────────────────────────────────────────────────────────┐
  │ 4. Aware Interfaces Execution (BeanNameAware, ApplicationContextAware)│
  └──────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
  ┌─────────────────────────────────────────────────────────────┐
  │ 5. BeanPostProcessor Pre-Initialization (postProcessBeforeInitialization)│
  └──────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
  ┌─────────────────────────────────────────────────────────────┐
  │ 6. Initialization Callback (@PostConstruct / InitializingBean)│
  │    Example: CommandLineRunner (DatabaseSeedInitializer)     │
  └──────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
  ┌─────────────────────────────────────────────────────────────┐
  │ 7. BeanPostProcessor Post-Initialization & AOP Proxy Wrapping│
  │    (Wraps @Transactional services into CGLIB proxies)       │
  └──────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
  ┌─────────────────────────────────────────────────────────────┐
  │ 8. Ready for Request Execution (Servicing Requests)         │
  └──────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
  ┌─────────────────────────────────────────────────────────────┐
  │ 9. Destruction Callback (@PreDestroy / DisposableBean)      │
  └─────────────────────────────────────────────────────────────┘
```

---

## 2.4 Component Scanning Architecture

The component scanning mechanism automatically detects and registers Spring components into the IoC container.

* **Root Annotation**: `@SpringBootApplication` placed on [TradeVaultApplication.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/TradeVaultApplication.java#L9).
* Meta-annotated with `@ComponentScan(basePackages = "com.tradevault")`.
* **Discovered Stereotypes**:
  * `@Controller` / `@RestController`: Handles REST endpoints (`com.tradevault.controller`).
  * `@Service`: Contains core enterprise logic (`com.tradevault.service`).
  * `@Repository`: Data access abstraction (`com.tradevault.repository`).
  * `@Component`: Generic managed bean (`DatabaseSeedInitializer`, `JwtAuthenticationFilter`).
  * `@Configuration`: Defines programmatic `@Bean` methods (`SecurityConfig`).
* **Entity & Repository Extensions**:
  * `@EntityScan("com.tradevault.entity")`: Scans JPA domain entities.
  * `@EnableJpaRepositories("com.tradevault.repository")`: Scans Spring Data JPA repository interfaces.

---

# SECTION 3: TRANSACTION MANAGEMENT & AOP PROXIES

## 3.1 Declarative Transaction Management (@Transactional)

Transaction management in TradeVault uses Spring's Aspect-Oriented Programming (AOP) infrastructure.

```
Caller (Controller) ──> [ Service CGLIB Proxy ] ──> TransactionInterceptor ──> Real Service Implementation
                                                            │
                                         ┌──────────────────┴──────────────────┐
                                         ▼                                     ▼
                               TransactionManager                     EntityManager / JDBC
                             (Begin / Commit / Rollback)              (SQL Execution)
```

### Execution Protocol:
1. When `@Transactional` is declared on a service method (e.g., `ExportBillServiceImpl.createBill(...)`), Spring does not expose the raw target instance directly to callers. Instead, it injects a **CGLIB Dynamic Proxy**.
2. When a controller invokes `createBill(...)`, the call is intercepted by `TransactionInterceptor`.
3. `TransactionInterceptor` delegates to `JpaTransactionManager`:
   * Obtains a database connection from HikariCP.
   * Sets `connection.setAutoCommit(false)`.
   * Binds the connection to thread-local storage (`TransactionSynchronizationManager`).
4. Invokes the actual target method business logic.
5. **Success Completion**: If the target method completes normally, `TransactionInterceptor` triggers `commit()`.
6. **Exception Rollback**: If an unhandled `RuntimeException` or `Error` occurs, `TransactionInterceptor` triggers `rollback()` automatically.

```java
// Example from AuthServiceImpl.java
@Override
@Transactional
public AuthResponse authenticateUser(LoginRequest loginRequest) {
    // Executes inside atomic database transaction boundary
}

@Override
@Transactional(readOnly = true) // Optimizes Hibernate session — disables dirty checking overhead
public AuthResponse getCurrentUser(Authentication authentication) {
    // Read-only database transaction
}
```

---

# SECTION 4: JPA, HIBERNATE ORM & SQL GENERATION

## 4.1 Persistence Layer Architecture

TradeVault utilizes **Spring Data JPA** as an abstraction layer over **Hibernate ORM** (v6.x) with a **MySQL 8.0** database.

```
   ┌─────────────────────────────────────────────────────────┐
   │                  Spring Data JPA                        │
   │      (JpaRepository<ExportBill, Long> Interfaces)       │
   └────────────────────────────┬────────────────────────────┘
                                │
                                ▼
   ┌─────────────────────────────────────────────────────────┐
   │                   Hibernate 6 ORM                       │
   │   (EntityManager, PersistenceContext, Dirty Checking)   │
   └────────────────────────────┬────────────────────────────┘
                                │
                                ▼
   ┌─────────────────────────────────────────────────────────┐
   │               HikariCP Connection Pool                  │
   │               (JDBC Transport Layer)                    │
   └────────────────────────────┬────────────────────────────┘
                                │
                                ▼
   ┌─────────────────────────────────────────────────────────┐
   │                   MySQL Database                        │
   │               (InnoDB Storage Engine)                   │
   └─────────────────────────────────────────────────────────┘
```

## 4.2 Entity State Transitions & Dirty Checking

Hibernate manages domain objects through distinct persistence states:

1. **Transient**: Object created via `new ExportBill()`. Not associated with Hibernate `PersistenceContext`; no database row exists.
2. **Persistent (Managed)**: Object associated with active `PersistenceContext` (retrieved via repository or passed to `.save()`).
3. **Detached**: Session closed; entity exists in memory but is no longer tracked.
4. **Removed**: Scheduled for database deletion.

### Automatic Dirty Checking:
When a managed entity property is modified inside a `@Transactional` boundary:
```java
ExportBill bill = billRepository.findById(id).orElseThrow();
bill.setStatus(ExportBillStatus.PAID); // Modifying managed entity field
// No explicit repository.save() required!
```
During transaction flush, Hibernate compares the entity's current state with its initial snapshot taken when loaded into the `PersistenceContext`. If changes are detected, Hibernate automatically generates and executes an `UPDATE` SQL statement.

---

## 4.3 Dynamic SQL Generation & Execution Examples

### Example 1: Spring Data JPA Derived Method Query
Method declared in [ExportBillRepository.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/repository/ExportBillRepository.java#L14):
```java
List<ExportBill> findAllByOrderByCreatedAtDesc();
```
**Generated SQL**:
```sql
SELECT 
    eb.id AS id1_8_,
    eb.amount AS amount2_8_,
    eb.bill_date AS bill_dat3_8_,
    eb.bill_number AS bill_num4_8_,
    eb.bill_type AS bill_typ5_8_,
    eb.buyer_country AS buyer_co6_8_,
    eb.collection_bank AS collecti7_8_,
    eb.created_at AS created_8_8_,
    eb.currency AS currency9_8_,
    eb.drawee_name AS drawee_10_8_,
    eb.drawer_name AS drawer_11_8_,
    eb.maturity_date AS maturit12_8_,
    eb.paid_amount AS paid_am13_8_,
    eb.status AS status14_8_,
    eb.tracking_status AS trackin15_8_,
    eb.client_id AS client_16_8_,
    eb.lc_id AS lc_id17_8_
FROM export_bills eb
ORDER BY eb.created_at DESC;
```

### Example 2: Relationship Joins & EAGER Fetching
Entity mapping in [ExportBill.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/entity/ExportBill.java#L25-L27):
```java
@ManyToOne(fetch = FetchType.EAGER)
@JoinColumn(name = "client_id", nullable = false)
private CorporateClient client;
```
When loading an `ExportBill`, Hibernate automatically generates an SQL `LEFT OUTER JOIN` or secondary fetch to retrieve the associated `CorporateClient` record in a single database round-trip.

---

# SECTION 5: EXCEPTION HANDLING & ERROR RESPONSES

All application exceptions are centralized via Spring's `@RestControllerAdvice` in [GlobalExceptionHandler.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/exception/GlobalExceptionHandler.java).

```
Exception Thrown in Service / Controller
                   │
                   ▼
       GlobalExceptionHandler
                   │
  ┌────────────────┼────────────────┐
  ▼                ▼                ▼
ResourceNotFound  BadRequest     MethodArgument
 Exception        Exception      NotValidException
  (HTTP 404)       (HTTP 400)       (HTTP 400)
```

### Error Response Schema:
```json
{
  "success": false,
  "message": "Validation failed",
  "data": {
    "username": "Username is required",
    "email": "Email must be valid"
  },
  "timestamp": "2026-07-25T13:28:46.123"
}
```

---

# SECTION 6: SUMMARY TABLE — BACKEND COMPONENT MAP

| Component Type | Class / Interface | Responsibility |
|:---|:---|:---|
| **Application Boot** | `TradeVaultApplication` | Enables Spring Boot, Entity Scanning, JPA Repositories, & Scheduling |
| **Security Config** | `SecurityConfig` | Defines SecurityFilterChain, CORS, Session Policy, & Password Encoder |
| **JWT Filter** | `JwtAuthenticationFilter` | Intercepts requests, validates token signature, sets SecurityContext |
| **Token Engine** | `JwtTokenProvider` | Generates and parses HS512 HMAC signed JWT tokens |
| **REST Controller** | `ExportBillController` | Handles REST endpoints for export bills & document collection workflow |
| **Service Interface** | `ExportBillService` | Defines business operation contract |
| **Service Implementation** | `ExportBillServiceImpl` | Implements business logic, status state transitions, sanctions checks |
| **Repository** | `ExportBillRepository` | Data access interface extending Spring Data JpaRepository |
| **Domain Entity** | `ExportBill` | JPA mapped domain object corresponding to MySQL `export_bills` table |
| **Exception Handler** | `GlobalExceptionHandler` | Intercepts exceptions across controllers and formats JSON API errors |

---
**End of Official TradeVault Spring Boot Backend Request Execution Document**
