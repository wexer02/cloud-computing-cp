# Graph Report - cloud-computing  (2026-08-24)

## Corpus Check
- 56 files · ~36,326 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 511 nodes · 817 edges · 37 communities (34 shown, 3 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 15 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e3cc6b2c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- icons.tsx
- api.ts
- Backend Dependencies & Auth Libraries
- Frontend Dependencies & 3D Libraries
- UX Workflows & User Journey Specs
- App.tsx
- App TypeScript Configuration
- Node TypeScript Configuration
- Auth Middleware & Project Routes
- Architecture Decision Records (ADRs)
- Product Requirements & Isolation Goals
- Implementation Plan & Environment Setup
- Brand Commitments & Product Design
- Backend Express Server Entrypoint
- Bug Hunt Swarm Skill
- System Architecture & Request Lifecycle
- Team Management Routes & Helpers
- Authentication Routes & Hashing
- Invite System Routes & Tokens
- Oxlint Linter Configuration
- Development Phases & Isolation Strategy
- Development Roadmap Tasks
- Database Connection Pool & Isolation Tests
- User Routes & Tenant Context Execution
- Agent Rules & Tenant Isolation Standards
- Frontend README & Vite Docs
- Root TypeScript Configuration
- Graphify Knowledge Graph Rule
- Graphify Workflow Specification

## God Nodes (most connected - your core abstractions)
1. `navigate()` - 18 edges
2. `compilerOptions` - 18 edges
3. `react` - 16 edges
4. `DashboardData` - 15 edges
5. `compilerOptions` - 15 edges
6. `delay()` - 12 edges
7. `initials()` - 11 edges
8. `DashboardPage()` - 10 edges
9. `shortDate()` - 9 edges
10. `ProjectsPage()` - 9 edges

## Surprising Connections (you probably didn't know these)
- `App()` --indirect_call--> `isLoggedIn()`  [INFERRED]
  frontend/src/App.tsx → frontend/src/lib/api.ts
- `EmptyStateProps` --references--> `RouteId`  [EXTRACTED]
  frontend/src/components/EmptyState.tsx → frontend/src/lib/router.ts
- `NavItem` --references--> `RouteId`  [EXTRACTED]
  frontend/src/components/Sidebar.tsx → frontend/src/lib/router.ts
- `Sidebar()` --calls--> `navigate()`  [EXTRACTED]
  frontend/src/components/Sidebar.tsx → frontend/src/lib/router.ts
- `TopBarProps` --references--> `DashboardData`  [EXTRACTED]
  frontend/src/components/TopBar.tsx → frontend/src/lib/types.ts

## Import Cycles
- None detected.

## Communities (37 total, 3 thin omitted)

### Community 0 - "icons.tsx"
Cohesion: 0.06
Nodes (55): NAV, NavItem, Sidebar(), PROJECT_STATUS_LABEL, ProjectStatusChip(), ROLE_TONE, RoleChip(), TopBar() (+47 more)

### Community 1 - "api.ts"
Cohesion: 0.07
Nodes (56): addSubtask(), api(), apiMutate(), AuthResult, AuthUser, createProject(), createTask(), delay() (+48 more)

### Community 2 - "Backend Dependencies & Auth Libraries"
Cohesion: 0.06
Nodes (33): author, dependencies, bcryptjs, cors, crypto, dotenv, express, firebase-admin (+25 more)

### Community 3 - "Frontend Dependencies & 3D Libraries"
Cohesion: 0.06
Nodes (33): dependencies, react, react-dom, three, @types/three, devDependencies, oxlint, @types/node (+25 more)

### Community 4 - "UX Workflows & User Journey Specs"
Cohesion: 0.07
Nodes (29): 10 Accept Invite, 11 Minimal Settings  Account, 1 Signup  Company Registration, 2 Login, 3 Main Dashboard, 3D Background Direction, 4 Projects List, 5 Create  Edit Project (+21 more)

### Community 5 - "App.tsx"
Cohesion: 0.11
Nodes (29): AmbientBackground, App(), handleLogout(), EmptyState(), EmptyStateProps, acceptInvite(), getDashboard(), getStoredUser() (+21 more)

### Community 6 - "App TypeScript Configuration"
Cohesion: 0.08
Nodes (23): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+15 more)

### Community 7 - "Node TypeScript Configuration"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+11 more)

### Community 8 - "Auth Middleware & Project Routes"
Cohesion: 0.15
Nodes (12): authenticateToken(), jwt, requireRole(), { authenticateToken, requireRole }, express, HttpError, router, { runWithTenantContext } (+4 more)

### Community 9 - "Architecture Decision Records (ADRs)"
Cohesion: 0.12
Nodes (15): ADR001 Postgres  RowLevel Security not Firestore, ADR002 tenant_id on every table including children like tasks, ADR003 tenant_id comes only from the JWT never from client input, ADR004 Database hosting  undecided needs a decision before deploy, ADR005 Auth  Firebase Auth vs selfissued JWT, ADR006 File uploads and dashboard activity timeline deferred to v2, ADR007 Separate app_user role distinct from the tableowningmigration role, ADR008 RLS policies require both USING and WITH CHECK (+7 more)

### Community 10 - "Product Requirements & Isolation Goals"
Cohesion: 0.13
Nodes (14): 1 Problem, 2 Goals in priority order, 3 Nongoals v1, 4 Users  Roles, 51 Tenant onboarding, 52 Auth, 53 Projects, 54 Tasks (+6 more)

### Community 11 - "Implementation Plan & Environment Setup"
Cohesion: 0.15
Nodes (12): Automated Tests, Chosen Technology Stack, Manual Verification, MultiTenant SaaS Project Management System, Phase 0 Environment Setup, Phase 1 Core Isolation Data Layer  Backend API, Phase 2 Usable Application Frontend, Phase 3 Local Dev Polish (+4 more)

### Community 12 - "Brand Commitments & Product Design"
Cohesion: 0.17
Nodes (11): Accessibility  Inclusion, Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Positioning, Product (+3 more)

### Community 13 - "Backend Express Server Entrypoint"
Cohesion: 0.18
Nodes (10): app, authRoutes, cors, dotenv, express, inviteRoutes, projectRoutes, taskRoutes (+2 more)

### Community 14 - "Bug Hunt Swarm Skill"
Cohesion: 0.18
Nodes (10): Bug Hunt Swarm, Step 1 Build the Bug Packet, Step 2 Bound the Investigation, Step 3 Launch Four ReadOnly Investigators in Parallel, Step 4 Synthesize Ranked Hypotheses, Step 5 Output a Clear Diagnosis Path, SubAgent 1 Reproduction and Scope Investigation, SubAgent 2 Code Path and Failure Seam Investigation (+2 more)

### Community 15 - "System Architecture & Request Lifecycle"
Cohesion: 0.20
Nodes (9): 1 Highlevel shape, 2 Why this shape short version  full reasoning in DECISIONSmd, 3 Request lifecycle this is the part that matters most, 3a Roles the guarantee only holds if the app isnt the table owner, 4 Data model, 5 Local dev environment, 6 Deployment target, 7 Whats deliberately NOT here (+1 more)

### Community 16 - "Team Management Routes & Helpers"
Cohesion: 0.20
Nodes (5): { authenticateToken, requireRole }, express, HttpError, router, { runWithTenantContext }

### Community 17 - "Authentication Routes & Hashing"
Cohesion: 0.22
Nodes (8): bcrypt, crypto, express, ADR-0013, jwt, { JWT_SECRET }, router, { runWithTenantContext, pool }

### Community 18 - "Invite System Routes & Tokens"
Cohesion: 0.22
Nodes (8): { authenticateToken, requireRole, JWT_SECRET }, bcrypt, crypto, express, ADR-0013, jwt, router, { runWithTenantContext, pool }

### Community 19 - "Oxlint Linter Configuration"
Cohesion: 0.22
Nodes (8): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema, oxc, typescript, warn

### Community 20 - "Development Phases & Isolation Strategy"
Cohesion: 0.22
Nodes (8): Phase 0  Environment setup do this first before writing app code, Phase 1  Core isolation this is the actual project  everything else is polish, Phase 2  Usable app only after Phase 1s test passes, Phase 3  Local dev polish, Phase 4  Deploy do this last once Phase 13 work locally, Phase 5  v2  stretch only if time remains, TASKSmd  Phased Build Order, Things to not do at any phase

### Community 21 - "Development Roadmap Tasks"
Cohesion: 0.25
Nodes (7): Phase 0  Environment setup, Phase 1  Core isolation, Phase 2  Usable app, Phase 3  Local dev polish, Phase 4  Deploy, Phase 5  v2  stretch, Task List

### Community 22 - "Database Connection Pool & Isolation Tests"
Cohesion: 0.38
Nodes (5): { Pool }, app, { pool }, request, runIsolationTest()

### Community 23 - "User Routes & Tenant Context Execution"
Cohesion: 0.33
Nodes (5): runWithTenantContext(), { authenticateToken }, express, router, { runWithTenantContext }

### Community 24 - "Agent Rules & Tenant Isolation Standards"
Cohesion: 0.40
Nodes (4): AGENTSmd, Definition of done for any PRchange in this repo, Nonnegotiable rules, Working style for this project

### Community 25 - "Frontend README & Vite Docs"
Cohesion: 0.50
Nodes (3): Expanding the Oxlint configuration, React  TypeScript  Vite, React Compiler

## Knowledge Gaps
- **274 isolated node(s):** `express`, `cors`, `dotenv`, `authRoutes`, `projectRoutes` (+269 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `App.tsx` to `icons.tsx`, `api.ts`, `Oxlint Linter Configuration`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Why does `plugins` connect `Oxlint Linter Configuration` to `App.tsx`?**
  _High betweenness centrality (0.011) - this node is a cross-community bridge._
- **Why does `DashboardData` connect `icons.tsx` to `api.ts`, `App.tsx`?**
  _High betweenness centrality (0.006) - this node is a cross-community bridge._
- **What connects `express`, `cors`, `dotenv` to the rest of the system?**
  _274 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `icons.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06151062867480778 - nodes in this community are weakly interconnected._
- **Should `api.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06853146853146853 - nodes in this community are weakly interconnected._
- **Should `Backend Dependencies & Auth Libraries` be split into smaller, more focused modules?**
  _Cohesion score 0.058823529411764705 - nodes in this community are weakly interconnected._