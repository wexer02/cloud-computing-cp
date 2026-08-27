# DECISIONS.md — Architecture Decision Log

Format: what was decided, why, what it costs you. Add new entries at the
bottom, don't edit old ones — if a decision changes, add a new entry that
supersedes it and say so.

---

## ADR-001: Postgres + Row-Level Security, not Firestore

**Decision:** Use Postgres with RLS policies enforcing tenant isolation at
the database layer.

**Why:** Firestore isolation depends on every query in the app remembering
to filter by tenant — a missed filter leaks data with no safety net. RLS
means the database itself refuses cross-tenant rows regardless of what the
application code does. This is the single most important decision in the
project because it's what the whole thing is meant to demonstrate.

**Cost:** More setup than Firestore (writing SQL policies, understanding
`SET LOCAL`/session variables). Steeper learning curve if this is your
first time with Postgres.

---

## ADR-002: `tenant_id` on every table, including children like `tasks`

**Decision:** Add `tenant_id` directly to `tasks` and `files`, not just
`projects`, even though it's technically derivable via a join.

**Why:** Keeps every RLS policy a simple one-column check. A policy that
depends on a join being correct is a second place isolation can silently
break.

**Cost:** Denormalized — `tenant_id` is duplicated data. Acceptable
tradeoff for isolation guarantees in a project this size.

---

## ADR-003: tenant_id comes only from the JWT, never from client input

**Decision:** The server derives `tenant_id` exclusively from the verified
JWT on every request. Client-supplied tenant IDs (URL, body, query) are
never trusted.

**Why:** Otherwise a Tenant A user can craft a request claiming to be
Tenant B and there's nothing stopping it except the honesty of the client.

**Cost:** None really — this is close to free once auth middleware is
written once, correctly.

---

## ADR-004: Database hosting — undecided, needs a decision before deploy

**Options:**
- **Cloud SQL (Postgres)** — GCP-native, fits "deploy on GCP" cleanly, but
  bills hourly even when idle. Will burn free-trial credit sitting there
  doing nothing between work sessions.
- **Supabase or Neon (free-tier Postgres)** — zero idle cost, not
  GCP-native, but Cloud Run can connect to it over the network with SSL
  with no real functional difference for this project.

**Status:** Decided. We will use Postgres (Cloud SQL / free-tier Postgres) as specified.

---

## ADR-005: Auth — Firebase Auth vs. self-issued JWT

**Options:**
- **Firebase Auth** — handles password reset, email verification, etc.
  for free, less code to write.
- **Self-issued JWT** (roll your own login endpoint, sign JWTs with a
  secret) — more code, but you fully understand and control exactly what
  claims go in the token, which matters here since `tenant_id` and `role`
  as JWT claims are core to how isolation works.

**Status:** Superseded by ADR-013 — v1 ships with local email/password auth
and self-issued JWTs instead. Firebase Auth remains possible future work;
`users.firebase_uid` is kept (nullable) for that migration.

---

## ADR-006: File uploads and dashboard activity timeline deferred to v2

**Decision:** Not building file storage or activity timeline in v1.

**Why:** Neither demonstrates anything new about multi-tenancy — they're
feature breadth, not isolation depth. Building them before the core
isolation test (PRD.md §6) passes risks ending up with a polished UI on
top of a leaky data layer.

**Cost:** Feature list looks thinner if someone judges the project on
checklist completeness rather than correctness. Worth flagging to whoever
is grading/reviewing this, if that's a concern.

---

## ADR-007: Separate `app_user` role, distinct from the table-owning/migration role

**Decision:** The application never connects to Postgres as the role that
created the tables. A dedicated `app_user` role (`NOSUPERUSER
NOBYPASSRLS`, minimal grants) is created in `db/init/*.sql` and used
exclusively by the backend's `DATABASE_URL`. `FORCE ROW LEVEL SECURITY` is
set on every tenant-scoped table.

**Why:** Postgres table owners bypass RLS by default, regardless of what
policies exist on the table, unless `FORCE ROW LEVEL SECURITY` is
explicitly set. Without this decision, ADR-001's entire premise — "RLS
means the database refuses cross-tenant rows regardless of app code" — is
false in practice, because the obvious default (one role does migrations
and runs the app) silently bypasses every policy you write. This failure
mode produces no error; the app just works, and isolation is fiction.

**Cost:** One more role to create and grant correctly, and a second
`DATABASE_URL` (owner, for migrations; app_user, for the running app) to
keep straight in `.env` and CI. Small ongoing cost, large correctness gap
if skipped.

---

## ADR-008: RLS policies require both `USING` and `WITH CHECK`

**Decision:** Every tenant-isolation policy specifies both clauses:
```sql
USING (tenant_id = current_setting('app.current_tenant')::uuid)
WITH CHECK (tenant_id = current_setting('app.current_tenant')::uuid)
```

**Why:** `USING` alone governs what existing rows are visible to
SELECT/UPDATE/DELETE. It does not constrain what `tenant_id` a new or
modified row can be written with. A policy missing `WITH CHECK` lets a
bug elsewhere in the app write a row tagged to the wrong tenant; depending
on policy structure that row is then either invisible to everyone (a
silent data-loss bug) or, worse, readable under the wrong tenant's
context.

**Cost:** None — this is the same amount of SQL, just complete instead of
partial. The risk of omitting it outweighs any argument for leaving it out.

---

## ADR-009: `SET LOCAL` tenant context must be scoped to one atomic transaction per request

**Decision:** Every request that touches the database acquires a pool
connection and performs `BEGIN` → `SET LOCAL app.current_tenant` →
queries → `COMMIT`/`ROLLBACK` → release, as a single indivisible unit.
This pattern is enforced in the DB-access layer (e.g. a wrapper/middleware
function), not left to be repeated correctly by hand in every route
handler.

**Why:** `SET LOCAL` only holds for the current transaction. With
connection pooling (`pg.Pool` or equivalent), a connection can be released
back to the pool and handed to a different request. If `SET LOCAL` and
the queries that depend on it aren't wrapped in one transaction that's
held for the connection's entire checkout, a request can run with stale
tenant context from a previous request, or with none set at all — either
of which either leaks data or breaks in a way that looks like an
unrelated bug.

**Cost:** Requires a shared helper/middleware rather than ad hoc query
calls scattered through route handlers. Worth the discipline given what's
at stake.

---

## ADR-010: Invite tokens are hashed at rest

**Decision:** `invites.token_hash` stores a hash of the invite token, not
the raw token. The raw token is only ever in the generated link (logged
per ADR/PRD's stub-email approach) and in the redemption request; it's
hashed before comparison against the stored value.

**Why:** Same reasoning as password hashing (AGENTS.md rule 6). A
plaintext token in the `invites` table is a working, unauthenticated
signup credential for anyone who can read that table — a DB backup, a
misconfigured admin view, or any future SQL access bug exposes live
invite links, not just data.

**Cost:** Minor — one hash call on generation, one comparison on
redemption. No functional change to the invite flow itself.

---

## ADR-011: Separate dev and prod Docker configurations for the backend

**Decision:** During Phase 1–3, the backend runs in Docker Compose with a
bind-mounted source directory and `nodemon` for hot reload. The
multi-stage, no-dev-deps production Dockerfile referenced in TASKS.md
Phase 4 is a distinct file/target used only for deployment.

**Why:** Phase 1 involves constant iteration on RLS policies and the
backend code that depends on them. Rebuilding a production-style image on
every change would slow that iteration for no benefit — the two
Dockerfiles solve different problems (fast feedback vs. small, secure
deploy artifact) and conflating them serves neither well.

**Cost:** Two Dockerfiles (or one multi-stage file with a `dev` and
`prod` target) to maintain instead of one. Standard practice, low
overhead.

---

## ADR-012: Pre-auth lookups use SECURITY DEFINER functions owned by a minimal `auth_lookup` role

**Decision:** Login and invite redemption discover the user/invite (and
hence the tenant) through two `SECURITY DEFINER` SQL functions —
`auth_get_user_by_email(email)` and `auth_get_invite_by_token_hash(hash)` —
in `db/init/02_auth_functions.sql`. The functions are owned by a dedicated
`auth_lookup` role (`NOLOGIN NOINHERIT NOSUPERUSER BYPASSRLS`) that has
`SELECT` on only `users` and `invites`. `app_user` gets `EXECUTE` on the
functions and nothing more.

**Why:** These lookups run before any tenant context exists — discovering
the tenant is their whole job — so RLS (`FORCE ROW LEVEL SECURITY` plus no
`app.current_tenant` set) silently filters every row out, breaking login
and invite acceptance. `BYPASSRLS` is required because `FORCE ROW LEVEL
SECURITY` subjects even table owners to policies; the role is locked down
to `SELECT` on exactly the two pre-auth tables so the bypass is as narrow
as possible, and it can't be used to write or read anything else.

**Cost:** Two SQL functions plus one role to maintain in `db/init/*.sql`
(and to apply to an existing volume once — see ARCHITECTURE.md §5). The
app still never connects as a role that can write outside RLS, and every
tenant-scoped write still goes through `runWithTenantContext()`.

---

## ADR-013: v1 uses local email/password auth with self-issued JWTs (supersedes ADR-005)

**Decision:** v1 authenticates with email/password credentials stored as
bcrypt hashes in a dedicated `users.password_hash` column (migration in
`db/migrations/20260803_password_hash.sql`), and signs its own JWTs with
`JWT_SECRET` containing `user_id`, `tenant_id`, and `role` claims. Firebase
Auth is not wired up in v1 — `firebase-admin` is installed but unused.
`users.firebase_uid` is kept as a nullable column reserved for a future
Firebase migration. This supersedes ADR-005.

**Why:** Self-issued JWTs make the `tenant_id`/`role` claims — the exact
mechanism tenant isolation depends on — fully visible, verifiable, and
under our control, which matches the project's learning goal. It also
removes the dependency on Firebase project setup before the app can run
locally with `docker-compose up`. Passwords are still hashed (bcrypt,
AGENTS.md rule 6), never logged or returned.

**Cost:** No password-reset or email-verification flows (out of v1 scope
anyway). If Firebase is adopted later, users migrate by backfilling
`firebase_uid` and switching the login flow; `password_hash` can then be
nulled or dropped.

---

## ADR-014: Teams as first-class tenant-scoped tables (`teams` + `team_members`)

**Decision:** Teams get their own tables — `teams` (name, description,
`lead_id` → users) and a `team_members` join table — plus a nullable
`projects.team_id` so a project can belong to a team. Both new tables carry
`tenant_id` directly and get the same RLS treatment as every other table
(`USING` + `WITH CHECK`, `FORCE ROW LEVEL SECURITY`, `app_user` grants),
consistent with ADR-002/007/008. The API composes each team response with
its lead, members, and projects (with task progress) server-side in
`backend/routes/teamRoutes.js`.

**Why:** The Team page needs real, user-defined teams rather than the
demo-layer's role-group stand-in ("all Admins are one team"). Real teams
are a natural v1 feature (invites already exist, so team membership has a
creation path), and modeling them as RLS'd tables keeps the isolation
guarantee uniform — a team is just another tenant-scoped resource, and the
isolation test covers it like projects/tasks/invites.

**Cost:** Two new tables + one column to maintain across `db/init` and the
idempotent migration; `projects.team_id` is denormalized organizational
metadata (not isolation metadata), so it needs the FK to stay consistent
with the project's tenant. Migration applies via the usual
`db/migrations/20260817_teams.sql` on existing volumes.
