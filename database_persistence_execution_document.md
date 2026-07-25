# TradeVault Database Architecture & Persistence Execution Document
**Data Transport Pipeline, Hibernate ORM Mechanics, HikariCP Connection Pooling & Transaction Management**

---

# SECTION 1: EIGHTEEN-STEP DATA TRANSPORT PIPELINE

Every database operation in TradeVault (e.g. creating an `ExportBill`, reviewing an `ExportBillDocument`, or recording a `BillPayment`) travels through an 18-stage data persistence and retrieval pipeline.

```
STAGE 1  │ Entity Instantiation          │ New domain object created in JVM heap
STAGE 2  │ Repository Method Call        │ Invokes Spring Data JpaRepository method (.save / .findById)
STAGE 3  │ PersistenceContext Attachment │ Entity attached to Hibernate Session / First-Level Cache
STAGE 4  │ Entity State Determination    │ Hibernate checks state: TRANSIENT vs MANAGED vs DETACHED
STAGE 5  │ Dirty Checking Engine         │ Compares current entity state against initial snapshot
STAGE 6  │ JPA Metamodel Parsing         │ Reads @Entity, @Table, @Column, @ManyToOne annotations
STAGE 7  │ SQL Abstract Syntax Tree (AST)│ Translates HQL/JPQL or Entity mutation to SQL AST
STAGE 8  │ Parameterized SQL Generation  │ Generates database dialect SQL with ? placeholders
STAGE 9  │ HikariCP Pool Acquisition     │ Borrows active JDBC Connection from HikariCP pool
STAGE 10 │ JDBC PreparedStatement        │ Binds parameters securely to avoid SQL Injection
STAGE 11 │ Database Engine Transmission  │ Transmits SQL packet over TCP socket (Port 3306 / 5432)
STAGE 12 │ Storage Engine Execution     │ MySQL (InnoDB) / PostgreSQL executes query on table
STAGE 13 │ Transaction Commit / Rollback │ JpaTransactionManager issues COMMIT or ROLLBACK
STAGE 14 │ JDBC Connection Release       │ Resets session properties and returns connection to HikariCP
STAGE 15 │ Result Set Entity Mapping     │ Converts JDBC ResultSet rows into Java Entity graphs
STAGE 16 │ DTO Conversion Layer         │ Maps persistent entities to clean DTO response objects
STAGE 17 │ Jackson JSON Serialization    │ Serializes DTO objects into UTF-8 JSON response payload
STAGE 18 │ HTTP Transmission to Frontend │ Transmits 200 OK JSON response to React client
```

---

# SECTION 2: STEP-BY-STEP DATA TRAVERSAL TRACE

To demonstrate this architecture in practice, we trace **Export Bill Registration** (`POST /api/v1/bills?clientId=1`).

## 2.1 Stage 1 to 5: Memory to Persistence Context

1. **Entity Instantiation (Stage 1)**:
   In [ExportBillServiceImpl.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/service/ExportBillServiceImpl.java#L96-L151), a new `ExportBill` entity is initialized:
   ```java
   ExportBill bill = new ExportBill();
   bill.setClient(client);
   bill.setBillNumber("EXP-BILL-4821");
   bill.setAmount(new BigDecimal("150000.00"));
   bill.setStatus(ExportBillStatus.INITIATED);
   ```
2. **Repository Invocation (Stage 2)**:
   Service calls `billRepository.save(bill)`. `ExportBillRepository` extends `JpaRepository<ExportBill, Long>`. Under the hood, Spring Data delegates to `SimpleJpaRepository.save(entity)`.
3. **Persistence Context Attachment (Stage 3 & 4)**:
   `EntityManager.persist(entity)` attaches `bill` to Hibernate's **First-Level Cache** (`PersistenceContext`).
   Hibernate checks the primary key (`id`). Since `@Id @GeneratedValue(strategy = GenerationType.IDENTITY)` is null, Hibernate determines the entity state is **TRANSIENT**.
4. **Dirty Checking Engine (Stage 5)**:
   For existing managed entities loaded during the transaction, Hibernate maintains a snapshot of original property values. When transaction flush occurs, Hibernate performs a property-by-property comparison to detect modifications ("dirty fields") automatically.

---

## 2.2 Stage 6 to 11: SQL Generation, HikariCP & Database Engine

5. **JPA Metamodel Parsing (Stage 6)**:
   Hibernate reads annotations defined on [ExportBill.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/entity/ExportBill.java):
   * `@Table(name = "export_bills")` -> Target database table.
   * `@Column(name = "bill_number", unique = true, nullable = false)` -> Column constraints.
   * `@Enumerated(EnumType.STRING) @JdbcTypeCode(SqlTypes.VARCHAR)` -> Enum string mapping.
   * `@ManyToOne(fetch = FetchType.EAGER) @JoinColumn(name = "client_id")` -> Foreign key column `client_id`.

6. **Parameterized SQL Generation (Stage 7 & 8)**:
   Hibernate translates entity state changes into dialect-specific SQL:
   ```sql
   INSERT INTO export_bills 
   (amount, bill_date, bill_number, bill_type, buyer_country, collection_bank, 
    created_at, currency, drawee_name, drawer_name, maturity_date, paid_amount, 
    status, tracking_status, client_id, lc_id) 
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
   ```

7. **HikariCP Connection Pool Acquisition (Stage 9)**:
   * HikariCP manages a pool of pre-allocated JDBC physical connections (`Connection` objects).
   * The transaction requests a connection: `HikariPool.getConnection()`.
   * If a connection is available, HikariCP hands it over in under 1 millisecond.
   * Connection auto-commit is turned off: `connection.setAutoCommit(false)`.

8. **JDBC PreparedStatement Execution (Stage 10 & 11)**:
   * JDBC driver creates a `PreparedStatement`.
   * Binds positional parameters:
     * `stmt.setBigDecimal(1, new BigDecimal("150000.00"))`
     * `stmt.setString(3, "EXP-BILL-4821")`
     * `stmt.setString(13, "INITIATED")`
     * `stmt.setLong(15, 1L)` (Foreign key `client_id`)
   * Transmits query over TCP socket connection to database engine (MySQL/PostgreSQL).

---

## 2.3 Stage 12 to 18: Commit, Entity/DTO Mapping & JSON Response

9. **Database Execution & Primary Key Generation (Stage 12)**:
   * Database engine executes SQL insert into `export_bills` table.
   * InnoDB generates `id = 1042` via auto-increment primary key index.
   * Database returns generated key back to JDBC driver.

10. **Transaction Commit & HikariCP Release (Stage 13 & 14)**:
    * `JpaTransactionManager` triggers `connection.commit()`.
    * All changes are made permanent in the database tables.
    * Connection properties are reset, and the physical connection is returned to HikariCP pool.

11. **ResultSet Entity & DTO Mapping (Stage 15 & 16)**:
    * For query operations (`SELECT`), `ResultSet` columns are mapped into Java objects field-by-field.
    * Service layer maps persistent domain entities to response DTOs (`AuthResponse`, `ApiResponse<T>`, etc.) to prevent exposing internal database structure.

12. **Jackson JSON Serialization (Stage 17 & 18)**:
    * Spring's `MappingJackson2HttpMessageConverter` converts Java DTOs into JSON string payloads.
    * HTTP header set to `Content-Type: application/json;charset=UTF-8`.
    * Network buffer flushed -> 200 OK returned to React frontend.

---

# SECTION 3: TRANSACTION MANAGEMENT & ROLLBACK MECHANICS

## 3.1 ACID Properties in TradeVault

1. **Atomicity**: Every operations inside `@Transactional` succeeds, or **all** changes are reverted. (e.g. In `recordPayment()`, inserting a `BillPayment` record and updating `ExportBill.paidAmount` happen together or not at all).
2. **Consistency**: Database invariants (foreign keys, `unique = true` constraints on `bill_number` or `username`) are strictly maintained.
3. **Isolation**: Concurrent transactions cannot read uncommitted data. Default isolation level: `READ_COMMITTED`.
4. **Durability**: Once `connection.commit()` returns, data is flushed to transaction log (`ib_logfile` in MySQL / WAL in PostgreSQL) and survives server crashes.

## 3.2 Rollback Protocol & Exception Behavior

Spring's `@Transactional` manages rollbacks based on exception types:

```
                  ┌──────────────────────────────────────────┐
                  │       Exception Thrown in Service        │
                  └────────────────────┬─────────────────────┘
                                       │
                    ┌──────────────────┴──────────────────┐
                    ▼                                     ▼
        Unchecked Exceptions                   Checked Exceptions
     (RuntimeException / Error)               (Exception / IOException)
                    │                                     │
                    ▼                                     ▼
            Automatic ROLLBACK                     Default COMMIT
        (Transaction Reverted)                (Must specify rollbackFor)
```

### Rollback Code Example in TradeVault:
In [ExportBillServiceImpl.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/service/ExportBillServiceImpl.java#L168-L170):
```java
if (hasComplianceHold) {
    throw new IllegalStateException("COMPLIANCE_HOLD: Unresolved sanctions screening flag exists.");
}
```
* `IllegalStateException` extends `RuntimeException` (Unchecked).
* Spring's `TransactionInterceptor` catches this exception, halts execution, and calls `PlatformTransactionManager.rollback(status)`.
* Database connection executes `ROLLBACK`. Any pending entity inserts or status updates in the transaction are immediately discarded.

---

# SECTION 4: LAZY LOADING vs. EAGER LOADING

Hibernate supports two loading strategies for entity relationships (`@ManyToOne`, `@OneToMany`, `@ManyToMany`).

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ LOADING STRATEGIES COMPARISON                                                          │
├───────────────────────────────┬────────────────────────────────────────────────────────┤
│ Feature                       │ EAGER Loading (FetchType.EAGER)                        │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ Fetch Timing                  │ Loaded immediately in same SQL query via JOIN          │
│ Default For                   │ @ManyToOne, @OneToOne                                  │
│ Performance Impact            │ High risk of loading unnecessary memory graphs         │
│ SQL Generated                 │ SELECT ... FROM export_bills LEFT JOIN corporate_clients│
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ Feature                       │ LAZY Loading (FetchType.LAZY)                          │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ Fetch Timing                  │ Loaded on-demand when relation getter is first called   │
│ Default For                   │ @OneToMany, @ManyToMany                                │
│ Performance Impact            │ Optimized initial memory footprint                     │
│ Risk                          │ Throws LazyInitializationException if session closed   │
└───────────────────────────────┴────────────────────────────────────────────────────────┘
```

## 4.1 Eager Loading Strategy

Configured in [ExportBill.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/entity/ExportBill.java#L25-L27):
```java
@ManyToOne(fetch = FetchType.EAGER)
@JoinColumn(name = "client_id", nullable = false)
private CorporateClient client;
```
### Execution Result:
When `exportBillRepository.findById(1L)` is executed, Hibernate generates a single JOIN query:
```sql
SELECT 
    b.id, b.amount, b.bill_number, b.status, 
    c.id AS client_id, c.company_name, c.country 
FROM export_bills b 
LEFT OUTER JOIN corporate_clients c ON b.client_id = c.id 
WHERE b.id = 1;
```

## 4.2 Lazy Loading & Proxy Objects

If `client` was mapped with `FetchType.LAZY`:
```java
@ManyToOne(fetch = FetchType.LAZY)
@JoinColumn(name = "client_id")
private CorporateClient client;
```
1. When `exportBillRepository.findById(1L)` runs, Hibernate populates `ExportBill`, but places a **CGLIB Proxy** in `bill.getClient()`.
2. Initial SQL query fetches *only* `export_bills` columns.
3. The secondary query is triggered **only** when code calls `bill.getClient().getCompanyName()`.

### The N+1 Query Problem & Resolution:
If loading 100 Export Bills with LAZY relationships in a loop, Hibernate issues 1 initial query + 100 separate secondary queries (101 SQL queries total).
* **Resolution**: Use JPQL **JOIN FETCH** in repository:
  ```java
  @Query("SELECT b FROM ExportBill b JOIN FETCH b.client WHERE b.status = :status")
  List<ExportBill> findAllWithClientCustom(@Param("status") ExportBillStatus status);
  ```

---

# SECTION 5: TRADEVAULT ENTITY ANNOTATIONS QUICK REFERENCE

| Annotation | Purpose | Example File |
|:---|:---|:---|
| `@Entity` | Marks class as persistent JPA domain model | [User.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/entity/User.java#L11) |
| `@Table(name = "users")` | Maps entity to database table name | [User.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/entity/User.java#L12) |
| `@Id` | Specifies primary key field | [ExportBill.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/entity/ExportBill.java#L21) |
| `@GeneratedValue(strategy = GenerationType.IDENTITY)` | Uses database auto-increment identity column | [ExportBill.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/entity/ExportBill.java#L22) |
| `@Column(precision = 15, scale = 2)` | Defines SQL column precision for monetary values | [ExportBill.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/entity/ExportBill.java#L36) |
| `@Enumerated(EnumType.STRING)` | Stores enum values as VARCHAR strings in database | [ExportBill.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/entity/ExportBill.java#L45) |
| `@JdbcTypeCode(SqlTypes.VARCHAR)` | Ensures Hibernate 6 maps enums cleanly to VARCHAR | [ExportBill.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/entity/ExportBill.java#L46) |
| `@Transient` | Excludes calculated fields from database persistence | [ExportBill.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/entity/ExportBill.java#L82) |
| `@Lob` / `LONGBLOB` | Maps binary document storage (PDF files) | [ExportBillDocument.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/entity/ExportBillDocument.java) |

---
**End of Official TradeVault Database Architecture & Persistence Execution Document**
