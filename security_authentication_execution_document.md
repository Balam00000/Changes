# TradeVault Security Architecture & Authentication Execution Document
**Stateless JWT Authentication Pipeline, Spring Security Filter Chain & Access Control Engine**

---

# SECTION 1: END-TO-END SECURITY LIFECYCLE

Every authenticated request in TradeVault traverses a strict 12-layer security pipeline split across the React frontend and Spring Boot backend.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ FRONTEND AUTHENTICATION & TOKEN INJECTION                                              │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Layer 1: User Login Input          │ User enters credentials in Login.tsx              │
│ Layer 2: API Invocation            │ authApi.login() calls Axios instance              │
│ Layer 3: Response Persistence      │ Token stored in localStorage ('tv_token')          │
│ Layer 4: React State Synchronization│ AuthContext dispatches LOGIN action                │
│ Layer 5: Request Interception      │ Axios Interceptor injects Authorization Header     │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ NETWORK TRANSMISSION (HTTPS / TCP)                                                     │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Layer 6: Bearer Transport          │ HTTP Header: Authorization: Bearer <JWT>           │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ BACKEND SPRING SECURITY FILTER CHAIN                                                   │
│ Layer 7: SecurityFilterChain Entry  │ CORS Filter -> CSRF Bypass -> Session Policy       │
│ Layer 8: JwtAuthenticationFilter   │ Extracts token, validates HMAC signature & claims  │
│ Layer 9: SecurityContextHolder     │ Instantiates UsernamePasswordAuthenticationToken   │
│ Layer 10: Role Security (@PreAuthorize) │ MethodSecurityInterceptor checks ROLE_XXX     │
│ Layer 11: Business Security Check  │ TradeSecurityService checks client/resource scope │
│ Layer 12: Controller Execution     │ Request granted; target @RestController method runs│
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

# SECTION 2: STEP-BY-STEP SECURITY LAYER TRACE

## 2.1 Layer 1: Login Submission & Credential Payload
* **Component**: [Login.tsx](file:///d:/Final_Application/Sample/src/pages/Login.tsx)
* User enters `username` and `password`.
* Submits form triggering `handleSubmit(e: FormEvent)`.
* Calls `authApi.login({ username, password })`.

## 2.2 Layer 2 & 3: Credential Validation & BCrypt Hashing (Backend)
When `POST /api/v1/auth/login` hits [AuthController.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/controller/AuthController.java#L21-L25):
1. **AuthenticationManager Entry**: Calls `authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(username, password))`.
2. **User Lookup**: `CustomUserDetailsService.loadUserByUsername(username)` executes `userRepository.findByUsername(username)`.
3. **Password Match**: `BCryptPasswordEncoder.matches(rawPassword, encodedHash)` verifies the password hash against the stored hash in the `users` table.
4. **Account Status Verification**: [AuthServiceImpl.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/service/AuthServiceImpl.java#L58-L65) checks status:
   * If `UserStatus.PENDING`: Throws `AccessDeniedException("Registration is pending admin approval")`.
   * If `UserStatus.SUSPENDED`: Throws `AccessDeniedException("Account has been suspended")`.

---

## 2.3 Layer 4: JWT Generation (Backend Cryptographic Engine)
* **File**: [JwtTokenProvider.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/config/JwtTokenProvider.java#L53-L70)
* Upon successful authentication, `generateToken(...)` creates a compact, cryptographically signed JSON Web Token using **HMAC-SHA512 (HS512)**.

```
                          ┌──────────────────────────────┐
                          │   Header (Algorithm & Type)  │
                          │   {"alg": "HS512", "typ": "JWT"} │
                          └──────────────┬───────────────┘
                                         │
                                         ▼
                          ┌──────────────────────────────┐
                          │       Payload (Claims)       │
                          │  sub: "ops_user"             │
                          │  role: "OPERATIONS"          │
                          │  userId: 2                   │
                          │  email: "ops@tradevault.com" │
                          │  iat: 1774425600             │
                          │  exp: 1774512000 (24 hours)  │
                          └──────────────┬───────────────┘
                                         │
                                         ▼
                          ┌──────────────────────────────┐
                          │     Cryptographic Signature  │
                          │     HMAC-SHA512(             │
                          │       base64Url(Header) + "."│
                          │       base64Url(Payload),    │
                          │       jwtSecretKey           │
                          │     )                        │
                          └──────────────────────────────┘
```

* Secret configuration from [application.properties](file:///d:/Final_Application/backend/src/main/resources/application.properties#L25):
  `tradevault.jwt.secret=9a611c3c-8b83-4aef-ba9c-73a7c645e546-4c4f346e-1d57-418f-a9cb-d1a1005a96d1-tradevault-secure-jwt-key`

---

## 2.4 Layer 5 & 6: Token Storage & Axios Header Injection
1. **Frontend Storage**: React receives JSON response and executes [AuthContext.tsx](file:///d:/Final_Application/Sample/src/context/AuthContext.tsx#L52-L56):
   ```typescript
   localStorage.setItem('tv_token', token);
   localStorage.setItem('tv_user', JSON.stringify(user));
   ```
2. **Axios Interceptor Injection**: [axios.ts](file:///d:/Final_Application/Sample/src/api/axios.ts) intercepts every outgoing HTTP request:
   ```typescript
   api.interceptors.request.use((config) => {
     const token = localStorage.getItem('tv_token');
     if (token) {
       config.headers.Authorization = `Bearer ${token}`;
     }
     return config;
   });
   ```

---

## 2.5 Layer 7 to 9: Spring Security Filter Chain & JWT Validation

When an HTTP request hits the backend:

1. **SecurityFilterChain Execution**: Configured in [SecurityConfig.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/config/SecurityConfig.java#L64-L78):
   * `csrf.disable()`: CSRF protection disabled because authentication is stateless via JWT headers (no session cookies).
   * `sessionCreationPolicy(SessionCreationPolicy.STATELESS)`: Prevents Spring Security from creating HTTP sessions.
   * `addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)`: Forces JWT validation *before* standard username/password authentication filters run.

2. **JwtAuthenticationFilter Execution**:
   Defined in [JwtAuthenticationFilter.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/config/JwtAuthenticationFilter.java#L31-L57):
   * Extracts token from `Authorization: Bearer <token>` header or `?token=` parameter.
   * Validates token using `tokenProvider.validateToken(jwt)`:
     * Checks signature integrity.
     * Checks expiration timestamp (`exp`).
     * Catches `ExpiredJwtException`, `SignatureException`, `MalformedJwtException`.
   * Extracts `username` and `role`.
   * Formats role to Spring Security standard (`ROLE_OPERATIONS`, `ROLE_CLIENT`, etc.).
   * Constructs `UsernamePasswordAuthenticationToken(username, null, authorities)`.
   * Registers authentication object into thread-local context:
     ```java
     SecurityContextHolder.getContext().setAuthentication(authentication);
     ```

---

## 2.6 Layer 10 & 11: Role Authorization & Business Access Control

1. **Method Level Security (@PreAuthorize)**:
   Enabled via `@EnableMethodSecurity(prePostEnabled = true)` in `SecurityConfig`.
   Annotated on Controller methods (e.g. [ExportBillController.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/controller/ExportBillController.java#L90)):
   ```java
   @PostMapping
   @PreAuthorize("hasAnyRole('CLIENT','OPERATIONS','RELATIONSHIP_MANAGER', 'ADMIN')")
   public ResponseEntity<ApiResponse<ExportBill>> createBill(...)
   ```
   If the user's authority set does not match, `AccessDeniedException` is thrown (HTTP 403 Forbidden).

2. **Fine-Grained Scope Ownership Security**:
   Executed via [TradeSecurityService.java](file:///d:/Final_Application/backend/src/main/java/com/tradevault/security/TradeSecurityService.java#L28-L42):
   ```java
   public void checkClientAccess(Long clientId, Principal principal) {
       User user = userRepository.findByUsername(principal.getName()).orElseThrow();
       if ("CLIENT".equals(user.getRole())) {
           if (user.getCorporateClient() == null || !user.getCorporateClient().getId().equals(clientId)) {
               throw new AccessDeniedException("You do not have permission to access this client's data");
           }
       } else if ("RELATIONSHIP_MANAGER".equals(user.getRole())) {
           CorporateClient client = corporateClientRepository.findById(clientId).orElseThrow();
           if (client.getRelationshipManagerId() == null || !client.getRelationshipManagerId().equals(user.getId())) {
               throw new AccessDeniedException("You do not have permission to access this client's data (not assigned to you)");
           }
       }
   }
   ```

---

# SECTION 3: SECURITY CLASSES & RESPONSIBILITIES MATRIX

| Class Name | Layer | Responsibility |
|:---|:---|:---|
| `SecurityConfig` | Backend Config | Central security policy, CORS policy, public route whitelist, Stateless session policy |
| `JwtAuthenticationFilter` | Security Filter | Intercepts HTTP requests, validates JWT tokens, populates SecurityContextHolder |
| `JwtTokenProvider` | Security Service | Generates HS512 HMAC signed JWT tokens, parses claims, validates token expiration |
| `CustomUserDetailsService` | Spring Security | Loads user entities from DB by username and converts roles to `GrantedAuthority` lists |
| `TradeSecurityService` | Access Control | Enforces fine-grained data ownership (Client-to-Corporate, RM-to-Client isolation) |
| `AuthController` | REST Controller | Exposes `/auth/login`, `/auth/register`, `/auth/me`, and `/auth/profile` endpoints |
| `AuthServiceImpl` | Service Layer | Coordinates authentication flow, password verification, audit logging, profile updates |
| `GlobalExceptionHandler` | Error Handling | Intercepts `BadCredentialsException` (401) and `AccessDeniedException` (403) |
| `AuthContext.tsx` | React Context | Manages client-side authentication state, token persistence, and login/logout handlers |
| `axios.ts` | Frontend API | Injects `Authorization: Bearer <token>` into HTTP headers; handles global 401 unauth redirects |

---
**End of Official TradeVault Security Architecture & Authentication Execution Document**
