# TradeVault Dashboard & Analytics Module
## Definitive Top-to-Bottom Execution Trace
### Every Flow, Every File, Every Line — From Browser Click to Rendered Pixel

---

# PHASE 1: BROWSER NAVIGATION TO COMPONENT MOUNT

## Step 1.1 — User Clicks "Dashboard" in Sidebar
```
File: Layout.tsx (sidebar navigation)
User clicks the Dashboard link → navigates to URL: http://localhost:5173/
```

## Step 1.2 — React Router Resolution
```
File: App.tsx line 32-41

<Route
  path="/"
  element={
    <ProtectedRoute>            ← Checks if user is logged in (token exists)
      <Layout>                  ← Renders sidebar + topbar shell
        <Dashboard />           ← THIS is the component that mounts
      </Layout>
    </ProtectedRoute>
  }
/>

ProtectedRoute checks:
  → localStorage.getItem('tv_token') exists? YES → render children
  → localStorage.getItem('tv_token') missing? → Navigate to /login
```

## Step 1.3 — Dashboard Component Function Body Executes
```
File: Dashboard.tsx line 18
export default function Dashboard() {
  ← React calls this function to produce the initial VDOM tree
  ← Every line below runs TOP TO BOTTOM, synchronously
```

---

# PHASE 2: HOOKS INITIALIZATION (Top to Bottom, Exact Order)

React hooks execute in the **exact order they appear** in the source code. Here is every hook in Dashboard.tsx:

```
┌──────┬──────────────────────────────────────────────────────────────────────────────────┐
│ Hook │ Code                                                     │ Initial Value         │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│  1   │ const { user } = useAuth()                               │ { user: {id:2,        │
│      │   File: Dashboard.tsx line 19                             │   role:'OPERATIONS',  │
│      │   Reads from AuthContext via useContext internally        │   username:'ops'} }   │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│  2   │ const [stats, setStats] = useState({                     │ {totalExposure:0,     │
│      │   totalExposure:0, lcExposure:0, bgExposure:0,           │  lcExposure:0,        │
│      │   billExposure:0, totalLimit:0, totalUtilized:0,         │  bgExposure:0,        │
│      │   utilizationRate:0, activeLcsCount:0, activeBgsCount:0, │  billExposure:0,      │
│      │   activeBillsCount:0, overdueAmount:0,                   │  utilizationRate:0,   │
│      │   overdueBillsCount:0, totalScreenings:0,                │  activeLcsCount:0,    │
│      │   openComplianceCases:0 })                               │  openComplianceCases:0│
│      │   File: Dashboard.tsx line 20-35                          │  ...all zeros}        │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│  3   │ const [recentLcs, setRecentLcs] = useState<any[]>([])    │ []                    │
│      │   File: Dashboard.tsx line 36                             │                       │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│  4   │ const [recentBgs, setRecentBgs] = useState<any[]>([])    │ []                    │
│      │   File: Dashboard.tsx line 37                             │                       │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│  5   │ const [auditLogs, setAuditLogs] = useState<any[]>([])    │ []                    │
│      │   File: Dashboard.tsx line 38                             │                       │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│  6   │ const [cases, setCases] = useState<any[]>([])             │ []                    │
│      │   File: Dashboard.tsx line 39                             │                       │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│  7   │ const [loading, setLoading] = useState(true)              │ true                  │
│      │   File: Dashboard.tsx line 40                             │ (skeleton shown!)     │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│  8   │ const [portfolio, setPortfolio] = useState([...])         │ [Acme, Nexus]         │
│      │   File: Dashboard.tsx line 41-44                          │ (2 default clients)   │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│  9   │ const [isEvalOpen, setIsEvalOpen] = useState(false)       │ false                 │
│      │   File: Dashboard.tsx line 45                             │ (modal closed)        │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│ 10   │ const [evalStep, setEvalStep] = useState('review')        │ 'review'              │
│      │   File: Dashboard.tsx line 46                             │                       │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│ 11   │ const [facilities, setFacilities] = useState<any[]>([])   │ []                    │
│      │   File: Dashboard.tsx line 48                             │                       │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│ 12   │ const [exposureTrend, setExposureTrend] = useState([...]) │ [{month:'Jan',LCs:8.5,│
│      │   File: Dashboard.tsx line 49-55                          │  BGs:1.0,Bills:1.2}]  │
│      │   Pre-populated with 5 months of fallback sample data    │ ...×5 months          │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│ 13   │ const [complianceMatchStats, setComplianceMatchStats]     │ [{range:'0-20%',      │
│      │   = useState([...])                                       │  count:18,fill:green},│
│      │   File: Dashboard.tsx line 56-61                          │  ...4 buckets]        │
│      │   Pre-populated with fallback histogram data              │                       │
├──────┼──────────────────────────────────────────────────────────────────────────────────┤
│ 14   │ useEffect(() => { ... }, [user])                          │ SCHEDULED             │
│      │   File: Dashboard.tsx line 63-214                         │ (runs AFTER render)   │
│      │   Does NOT execute yet — queued for post-paint phase      │                       │
└──────┴──────────────────────────────────────────────────────────────────────────────────┘
```

---

# PHASE 3: FIRST RENDER — SKELETON LOADERS

Because `loading === true` at this point, React hits the early return:
```
File: Dashboard.tsx line 216-231

if (loading) {
  return (
    <div className="space-y-6">
      <div className="h-8 w-64 bg-slate-200 dark:bg-slate-900 rounded-lg animate-pulse"></div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {[1,2,3,4].map(n => (
          <div key={n} className="h-32 bg-slate-200 dark:bg-slate-900 rounded-3xl animate-pulse"></div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="h-96 lg:col-span-2 bg-slate-200 dark:bg-slate-900 rounded-3xl animate-pulse"></div>
        <div className="h-96 bg-slate-200 dark:bg-slate-900 rounded-3xl animate-pulse"></div>
      </div>
    </div>
  );
}

VISUAL RESULT:
┌────────────────────────────────────────────────────┐
│ ████████████████████  (pulsing header placeholder) │
│                                                    │
│ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐  │
│ │░░░░░░░░░│ │░░░░░░░░░│ │░░░░░░░░░│ │░░░░░░░░░│  │
│ │ pulsing │ │ pulsing │ │ pulsing │ │ pulsing │  │
│ └─────────┘ └─────────┘ └─────────┘ └─────────┘  │
│                                                    │
│ ┌──────────────────────────┐ ┌────────────────┐    │
│ │░░░░░░░░░░░░░░░░░░░░░░░░░│ │░░░░░░░░░░░░░░░│    │
│ │      large pulsing       │ │  side pulsing  │    │
│ │      chart area          │ │  chart area    │    │
│ └──────────────────────────┘ └────────────────┘    │
└────────────────────────────────────────────────────┘
```

React commits this DOM, browser paints the skeleton animation. Now `useEffect` fires.

---

# PHASE 4: useEffect FIRES — THE MASTER DATA FETCH

```
File: Dashboard.tsx line 63-214

useEffect(() => {
  const fetchDashboardData = async () => { ... };
  if (user) {                    ← Guard: only fetch if user context exists
    fetchDashboardData();        ← Calls the async function
  }
}, [user]);                      ← Dependency: re-runs if user object changes
```

Inside `fetchDashboardData()`, the following happens **sequentially** (each `await` pauses until response arrives):

---

## API Call #1: Analytics Summary
```
Line 68: const statsRes = await api.get('/analytics/summary');

WHAT HAPPENS UNDER THE HOOD:

1. axios.ts interceptor fires (line 10-18):
   → Reads token: localStorage.getItem('tv_token')
   → Attaches header: Authorization: Bearer eyJhbGciOiJIUzUxMiJ9...

2. HTTP Request sent:
   GET http://localhost:8300/api/v1/analytics/summary
   Headers: { Authorization: Bearer <JWT>, Content-Type: application/json }

3. BACKEND EXECUTION:
   → JwtAuthenticationFilter validates token signature (HS512)
   → Extracts role: ROLE_OPERATIONS
   → SecurityContextHolder.setAuthentication(...)
   → DispatcherServlet routes to TradeAnalyticsController.getAnalyticsSummary()
   → Controller checks user role:
     - CLIENT?  → getAnalyticsSummaryForClient(corporateClientId)
     - RM?      → getAnalyticsSummaryForRelationshipManager(userId)
     - OTHER?   → getAnalyticsSummary(null, null, null)  ← GLOBAL

4. TradeAnalyticsServiceImpl.getAnalyticsSummary() executes:

   SQL QUERY #1: SELECT * FROM letter_of_credits
   SQL QUERY #2: SELECT * FROM bank_guarantees
   SQL QUERY #3: SELECT * FROM export_bills
   SQL QUERY #4: SELECT * FROM credit_facilities
   SQL QUERY #5: SELECT COUNT(*) FROM sanctions_screenings
   SQL QUERY #6: SELECT COUNT(*) FROM compliance_cases WHERE case_status='OPEN'

   IN-MEMORY AGGREGATION:
   lcExposure  = SUM(amount) WHERE status IN ('ACTIVE','AMENDED')     → e.g. $14,500,000
   bgExposure  = SUM(amount) WHERE status = 'ACTIVE'                  → e.g. $1,500,000
   billExposure = SUM(amount) WHERE status IN ('DOCUMENTS_SENT','ACCEPTED') → e.g. $2,200,000
   totalExposure = lcExposure + bgExposure + billExposure              → $18,200,000
   totalLimit   = SUM(limitAmount) WHERE facility status = 'ACTIVE'    → $130,000,000
   totalUtilized = SUM(utilizedAmount) WHERE facility status = 'ACTIVE' → $42,500,000
   utilizationRate = (42500000/130000000) × 100 = 32.69%
   overdueAmount = SUM(amount) WHERE bill status = 'OVERDUE'           → $0

5. RESPONSE JSON:
   { success: true, message: "Analytics summary retrieved", data: {
       totalExposure: 18200000, lcExposure: 14500000, bgExposure: 1500000,
       billExposure: 2200000, utilizationRate: 32.69, activeLcsCount: 3,
       activeBgsCount: 1, activeBillsCount: 2, overdueAmount: 0,
       totalLimit: 130000000, totalUtilized: 42500000,
       totalScreenings: 25, openComplianceCases: 2
   }}

6. STATE UPDATE:
   Line 69-72: setStats(prev => ({ ...prev, ...(statsRes.data.data || {}) }))
   → Merges server data into stats state
   → React SCHEDULES a re-render (batched, not immediate)
```

---

## API Call #2: Letters of Credit
```
Line 75-77:
const lcsRes = await api.get('/lcs');
const allLcs = lcsRes.data.data || [];
setRecentLcs(allLcs.slice(0, 5));    ← Takes only the first 5 for the dashboard card

BACKEND: LetterOfCreditController.getAllLcs()
SQL: SELECT * FROM letter_of_credits (filtered by role scope)
```

---

## API Call #3: Bank Guarantees
```
Line 79-81:
const bgsRes = await api.get('/bgs');
const allBgs = bgsRes.data.data || [];
setRecentBgs(allBgs.slice(0, 4));    ← Takes only the first 4
```

---

## API Call #4: Export Bills
```
Line 83-89:
try {
  const billsRes = await api.get('/bills');
  allBills = billsRes.data.data || [];
} catch (e) { console.error(e); }   ← Wrapped in try/catch — bill failure won't crash dashboard
```

---

## API Call #5: Credit Facilities
```
Line 92-99:
const facilitiesRes = await api.get('/corporates/facilities');
allFacilities = facilitiesRes.data.data || [];
setFacilities(allFacilities);
```

---

## API Call #6 (Conditional): Corporate Clients Portfolio
```
Line 102-126:
ONLY IF user.role is RELATIONSHIP_MANAGER, ADMIN, OPERATIONS, or TREASURY:

const corporatesRes = await api.get('/corporates');
const corporates = corporatesRes.data.data || [];

→ For each corporate client, computes:
  - totalLimit = SUM of client's facility limitAmounts
  - totalUtilized = SUM of client's facility utilizedAmounts
  - Builds dynamic portfolio array

setPortfolio(dynamicPortfolio);   ← Replaces the hardcoded Acme/Nexus defaults
```

---

## API Call #7 (Conditional): Compliance Screenings Histogram
```
Line 129-150:
ONLY IF user.role is COMPLIANCE or ADMIN:

const screeningsRes = await api.get('/compliance/screenings');
const screenings = screeningsRes.data.data || [];

→ Loops through all screenings and buckets by match score:
  0-20%  → r1 counter (green, low risk)
  20-50% → r2 counter (blue, moderate)
  50-80% → r3 counter (amber, high)
  80-100% → r4 counter (red, critical)

setComplianceMatchStats([
  { range: '0-20%',   count: r1, fill: '#10b981' },
  { range: '20-50%',  count: r2, fill: '#3b82f6' },
  { range: '50-80%',  count: r3, fill: '#f59e0b' },
  { range: '80-100%', count: r4, fill: '#ef4444' },
]);
```

---

## Data Transformation: 5-Month Exposure Trend
```
Line 152-183:
Computes the last 5 calendar months dynamically:
  e.g., If current month is July 2026 → [Mar, Apr, May, Jun, Jul]

For each month, calculates CUMULATIVE exposure:
  LCs:   Sum of LC amounts where issueDate <= that month's end
  BGs:   Sum of BG amounts where issueDate <= that month's end
  Bills: Sum of Bill amounts where createdAt <= that month's end

  Divides by 1,000,000 to get values in millions (for chart Y-axis)

Result: [
  { month: 'Mar', LCs: 11.2, BGs: 1.1, Bills: 1.8 },
  { month: 'Apr', LCs: 12.5, BGs: 1.4, Bills: 2.0 },
  { month: 'May', LCs: 14.5, BGs: 1.5, Bills: 2.2 },
  { month: 'Jun', LCs: 14.5, BGs: 1.5, Bills: 2.2 },
  { month: 'Jul', LCs: 14.5, BGs: 1.5, Bills: 2.2 },
]

setExposureTrend(dynamicTrend);
```

---

## API Call #8 (Conditional): Audit Logs
```
Line 185-193:
ONLY IF user.role is ADMIN:

const auditRes = await api.get('/audit-logs');
setAuditLogs((auditRes.data.data || []).slice(0, 5));   ← Last 5 events
```

---

## API Call #9 (Conditional): Compliance Cases
```
Line 195-202:
ONLY IF user.role is COMPLIANCE or ADMIN:

const casesRes = await api.get('/compliance/cases');
setCases((casesRes.data.data || []).slice(0, 5));        ← Top 5 cases
```

---

## Final Step: Loading Complete
```
Line 207: setLoading(false);

→ loading changes from true → false
→ React schedules a FULL re-render
→ Skeleton loaders disappear
→ Real dashboard content renders
```

---

# PHASE 5: SECOND RENDER — FULL DASHBOARD WITH LIVE DATA

Now `loading === false`, so the early-return skeleton is skipped. React renders the full dashboard top-to-bottom:

## 5.1 — Header & Greeting
```
Line 248-267:
"Welcome back, Ops"
"System Status: Secured. Node Session verified. Role: OPERATIONS"
```

## 5.2 — Four Stats Metric Cards (Always Visible)
```
Line 287-355:

Card 1: Total Exposure        → formatCurrency(stats.totalExposure) → "$18,200,000"
Card 2: Facility Utilization   → stats.utilizationRate.toFixed(2) + "%" → "32.69%"
         + progress bar width: style={{ width: `${32.69}%` }}
Card 3: Active Letters of Credit → stats.activeLcsCount → "3 Active LCs"
Card 4: Compliance Registry    → stats.openComplianceCases → "2 Flagged Alerts"

Each card uses: <motion.div whileHover={{ y: -4 }}>
→ Framer Motion lifts card 4px upward on mouse hover (micro-animation)
```

## 5.3 — Role-Conditional Workspace Panels
```
React evaluates role checks. ONLY ONE panel renders based on user.role:

{user.role === 'CLIENT'}              → Credit Facilities + Quick Actions
{user.role === 'OPERATIONS'}          → Processing Queue + Quick Navigation
{user.role === 'RELATIONSHIP_MANAGER'} → Client Portfolio Table + Limit Controls
{user.role === 'COMPLIANCE'}          → Watchlist Cases + Match Score BarChart
{user.role === 'ADMIN'}               → Audit Feed Ledger + System Health
```

## 5.4 — Charts Panel (TREASURY, ADMIN, OPERATIONS)
```
Line 669-745:
Renders TWO Recharts visualizations side-by-side:

CHART 1: Active Exposure Trajectory (AreaChart)
──────────────────────────────────────────────
<ResponsiveContainer width="100%" height="100%">
  <AreaChart data={exposureTrend}>
    <defs>
      <linearGradient id="colorLcs" x1="0" y1="0" x2="0" y2="1">
        <stop offset="5%" stopColor="#4a6be9" stopOpacity={0.4} />
        <stop offset="95%" stopColor="#4a6be9" stopOpacity={0} />
      </linearGradient>
    </defs>
    <CartesianGrid strokeDasharray="3 3" />
    <XAxis dataKey="month" />
    <YAxis />
    <Tooltip />
    <Legend />
    <Area type="monotone" dataKey="LCs" stroke="#4a6be9" fill="url(#colorLcs)" />
    <Area type="monotone" dataKey="BGs" stroke="#10b981" fill="url(#colorBgs)" />
  </AreaChart>
</ResponsiveContainer>

Recharts reads exposureTrend array → generates SVG <path> elements
with smooth monotone bezier curves and gradient fills.


CHART 2: Instrument Exposure Breakdown (PieChart / Donut)
──────────────────────────────────────────────────────────
Data constructed at line 233-237:
instrumentDistribution = [
  { name: 'Letters of Credit', value: 14500000, color: '#6366f1' },
  { name: 'Bank Guarantees',   value: 1500000,  color: '#0d9488' },
  { name: 'Export Bills',      value: 2200000,  color: '#9333ea' },
]

<PieChart>
  <Pie data={instrumentDistribution}
       innerRadius={70} outerRadius={95} paddingAngle={4}
       dataKey="value">
    {instrumentDistribution.map((entry, index) => (
      <Cell key={index} fill={entry.color} />
    ))}
  </Pie>
  <Tooltip formatter={(value) => formatCurrency(value)} />
</PieChart>

Center overlay text: "$18,200,000" (total exposure)
Below chart: Legend rows with color dots and currency amounts
```

---

# PHASE 6: COMPLETE SEQUENCE DIAGRAM

```
User            Browser/React       axios.ts         Spring Boot              MySQL
 │                  │                   │                  │                     │
 │ Navigate to /    │                   │                  │                     │
 │─────────────────>│                   │                  │                     │
 │                  │ Mount Dashboard   │                  │                     │
 │                  │ 14 hooks init     │                  │                     │
 │                  │ Render skeletons  │                  │                     │
 │  See pulsing     │                   │                  │                     │
 │  skeleton cards  │                   │                  │                     │
 │<─────────────────│                   │                  │                     │
 │                  │                   │                  │                     │
 │                  │ useEffect fires   │                  │                     │
 │                  │────────────────-->│                  │                     │
 │                  │                   │ GET /analytics/  │                     │
 │                  │                   │ summary          │                     │
 │                  │                   │ +Bearer token    │                     │
 │                  │                   │─────────────────>│                     │
 │                  │                   │                  │ JWT validate        │
 │                  │                   │                  │ Role: OPERATIONS    │
 │                  │                   │                  │ SELECT * FROM lcs   │
 │                  │                   │                  │────────────────────>│
 │                  │                   │                  │ SELECT * FROM bgs   │
 │                  │                   │                  │────────────────────>│
 │                  │                   │                  │ SELECT * FROM bills │
 │                  │                   │                  │────────────────────>│
 │                  │                   │                  │ Aggregate in memory │
 │                  │                   │<─────────────────│ JSON response       │
 │                  │ setStats(data)    │                  │                     │
 │                  │<──────────────────│                  │                     │
 │                  │                   │                  │                     │
 │                  │                   │ GET /lcs         │                     │
 │                  │                   │─────────────────>│────────────────────>│
 │                  │                   │<─────────────────│                     │
 │                  │ setRecentLcs(5)   │                  │                     │
 │                  │                   │                  │                     │
 │                  │                   │ GET /bgs         │                     │
 │                  │                   │─────────────────>│────────────────────>│
 │                  │                   │<─────────────────│                     │
 │                  │ setRecentBgs(4)   │                  │                     │
 │                  │                   │                  │                     │
 │                  │                   │ GET /bills       │                     │
 │                  │                   │─────────────────>│────────────────────>│
 │                  │                   │<─────────────────│                     │
 │                  │                   │                  │                     │
 │                  │ Build trend data  │                  │                     │
 │                  │ setExposureTrend  │                  │                     │
 │                  │ setLoading(false) │                  │                     │
 │                  │                   │                  │                     │
 │                  │ RE-RENDER:        │                  │                     │
 │                  │ Skeletons vanish  │                  │                     │
 │                  │ Stats cards show  │                  │                     │
 │                  │ AreaChart renders │                  │                     │
 │                  │ PieChart renders  │                  │                     │
 │  See full        │                   │                  │                     │
 │  dashboard!      │                   │                  │                     │
 │<─────────────────│                   │                  │                     │
```

---

# PHASE 7: INTERACTIVE FLOWS AFTER LOAD

## 7.1 — Hovering a Stats Card
```
User hovers mouse over "Total Exposure" card
  → Framer Motion detects onMouseEnter
  → Applies transform: translateY(-4px) with spring animation
  → Card lifts 4 pixels — gives "floating" micro-interaction feel
User moves mouse away
  → Card animates back to translateY(0)
```

## 7.2 — Hovering AreaChart Data Point
```
User moves mouse over a month point on the AreaChart
  → Recharts <Tooltip> component activates
  → Renders floating overlay showing: { LCs: 14.5M, BGs: 1.5M }
  → Styled with dark/light background based on isDark flag
```

## 7.3 — "Run Evaluation" Button (RM Role Only)
```
Line 561: onClick={() => { setIsEvalOpen(true); setEvalStep('review'); }}

→ isEvalOpen changes false → true
→ React re-renders
→ AnimatePresence detects new child
→ Framer Motion renders modal with: scale 0.95→1, opacity 0→1, y 10→0
→ Modal shows: Collateral Risk Evaluation panel
  - Client snapshot (Nexus Electronics)
  - Cash Reserves, Accounts Receivable, Coverage Ratio
  - System Recommendation: LOW RISK

Two buttons inside modal:
  "Approve Temp 10% Increase":
    → setPortfolio(prev => prev.map(c => c.id===2 ? {...c, limit: c.limit*1.1} : c))
    → Nexus limit changes: $80M → $88M
    → setEvalStep('success-limit')
    → Modal shows success checkmark

  "Log Collateral Verified":
    → setEvalStep('success-verify')
    → Modal shows verification success

  "Done" button:
    → setIsEvalOpen(false) → modal exit animation → removed from DOM
```

---

# PHASE 8: ROLE-BASED DASHBOARD VARIANT SUMMARY

```
┌───────────────────────┬────────────────────────────────────────────────────────────┐
│ Role                  │ What Renders on Their Dashboard                            │
├───────────────────────┼────────────────────────────────────────────────────────────┤
│ CLIENT                │ 4 stats cards                                              │
│                       │ + Credit Facilities progress bars (from /corporates/facilities)│
│                       │ + Quick Actions sidebar (Apply LC, Issue BG links)          │
│                       │ + Treasury Advisory notice                                 │
├───────────────────────┼────────────────────────────────────────────────────────────┤
│ OPERATIONS            │ 4 stats cards                                              │
│                       │ + Processing Queue (hardcoded pending drawing/amendment)    │
│                       │ + Quick Navigation grid (Review LCs, Review BGs)           │
│                       │ + AreaChart (Exposure Trajectory)                          │
│                       │ + PieChart (Instrument Breakdown)                          │
├───────────────────────┼────────────────────────────────────────────────────────────┤
│ RELATIONSHIP_MANAGER  │ 4 stats cards                                              │
│                       │ + Client Portfolio Table (dynamic from /corporates)         │
│                       │ + Portfolio Controls (Run Evaluation modal)                 │
├───────────────────────┼────────────────────────────────────────────────────────────┤
│ COMPLIANCE            │ 4 stats cards                                              │
│                       │ + Active Watchlist Cases (from /compliance/cases, top 5)    │
│                       │ + BarChart: Match Score Distribution (from /screenings)     │
├───────────────────────┼────────────────────────────────────────────────────────────┤
│ TREASURY              │ 4 stats cards                                              │
│                       │ + AreaChart (Exposure Trajectory)                          │
│                       │ + PieChart (Instrument Breakdown)                          │
├───────────────────────┼────────────────────────────────────────────────────────────┤
│ ADMIN                 │ 4 stats cards                                              │
│                       │ + Audit Feed Ledger (from /audit-logs, top 5)              │
│                       │ + System Health panel (DB status, JWT status)              │
│                       │ + AreaChart (Exposure Trajectory)                          │
│                       │ + PieChart (Instrument Breakdown)                          │
│                       │ + Compliance Cases (from /compliance/cases, top 5)          │
│                       │ + BarChart: Match Score Distribution                       │
└───────────────────────┴────────────────────────────────────────────────────────────┘
```

---

# PHASE 9: COMPLETE FILE MAP

```
┌──── FRONTEND FILES ────────────────────────────────────────────────────────────────────┐
│ Dashboard.tsx (886 lines)     │ Main dashboard page — all hooks, API calls, charts     │
│ axios.ts (37 lines)           │ Axios instance + JWT interceptor + 401 auto-redirect   │
│ AuthContext.tsx                │ useAuth() hook providing user role context              │
│ App.tsx                       │ Route: "/" → ProtectedRoute → Layout → Dashboard       │
│ types.ts                      │ TypeScript interfaces for all domain objects            │
├──── BACKEND FILES ─────────────────────────────────────────────────────────────────────┤
│ TradeAnalyticsController.java │ GET /analytics/summary and /analytics/details          │
│ TradeAnalyticsServiceImpl.java│ Multi-repository aggregation, date filtering, math     │
│ LetterOfCreditRepository      │ JPA: findAll(), findByClientId(), findByClientRM()     │
│ BankGuaranteeRepository       │ JPA: findAll(), findByClientId(), findByClientRM()     │
│ ExportBillRepository          │ JPA: findAll(), findByClientId(), findByClientRM()     │
│ CreditFacilityRepository      │ JPA: findAll(), findByClientId(), findByClientRM()     │
│ SanctionsScreeningRepository  │ JPA: count(), findAllByOrderByScreenedAtDesc()         │
│ ComplianceCaseRepository      │ JPA: countByCaseStatus(OPEN)                           │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---
**End of Definitive Top-to-Bottom Dashboard & Analytics Execution Trace**
