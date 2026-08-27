# Architecture — Multi-Tenant SaaS Project Management System

## 1. High-level shape

One application. One database. Many tenants. No per-tenant containers, no
per-tenant databases — isolation is enforced by row-level security inside a
shared schema, not by physical separation.

```
                        ┌─────────────────────┐
   Browser  ── HTTPS ──▶│  React frontend      │
                        │  (Cloud Run / static) │
                        └──────────┬───────────┘
                                   │ REST/JSON + JWT
                                   ▼
                        ┌─────────────────────┐
                        │  Node/Express API    │
                        │  (Cloud Run)         │
                        │  - validates JWT     │
                        │  - sets tenant_id    │
                        │    on the DB session │
                        │  - connects as       │
                        │    app_user (not     │
                        │    the table owner)  │
                        └──────────┬───────────┘
                                   │ SQL (session-scoped, app_user role)
                                   ▼
                        ┌─────────────────────┐
                        │  Postgres            │
                        │  - shared schema     │
                        │  - RLS policies per  │
                        │    table on tenant_id│
                        │  - FORCE ROW LEVEL   │
                        │    SECURITY set      │
                        └─────────────────────┘

        Firebase Auth (or self-issued JWT) ── for login
        Cloud Storage ── file uploads (v2)
```

## 2. Why this shape (short version — full reasoning in DECISIONS.md)

- **Shared schema + Row-Level Security**, not Firestore, not per-tenant
  databases. RLS means the database itself refuses cross-tenant reads even
  if a developer forgets a `WHERE tenant_id = ?` clause somewhere in the
  app code — **provided** the connecting role doesn't own the tables and
  doesn't have `BYPASSRLS`. See §3a — this is not automatic.
- **JWT carries tenant_id and role as claims**, signed server-side at
  login. The client never gets to say which tenant it belongs to on a
  request — it only proves who it is, and the server looks up which
  tenant that maps to.
- **One Cloud Run service for the API**, one for the frontend (or serve
  the frontend as static files from the same service — simpler for a
  solo project). No per-tenant deployments; new tenants are just new rows.

## 3. Request lifecycle (this is the part that matters most)

1. Client sends a request with `Authorization: Bearer <jwt>`.
2. API middleware verifies the JWT signature, extracts `user_id`,
   `tenant_id`, `role`.
3. API acquires a connection from the pool and, as a single atomic unit:
   `BEGIN` → `SET LOCAL app.current_tenant = '<tenant_id>';` → run the
   query/queries → `COMMIT` (or `ROLLBACK` on error) → release the
   connection back to the pool. `SET LOCAL` only holds for the current
   transaction, so this must never be split across a pool checkout — if a
   connection is released mid-context, the next request to grab it can
   inherit stale tenant context or none at all.
4. Every table's RLS policy is defined with **both** a read and a write
   check:
   ```sql
   CREATE POLICY tenant_isolation ON projects
     USING (tenant_id = current_setting('app.current_tenant')::uuid)
     WITH CHECK (tenant_id = current_setting('app.current_tenant')::uuid);
   ```
   `USING` alone only filters what's readable — it does not stop an
   INSERT/UPDATE from writing a row tagged with the wrong `tenant_id`.
   Both clauses are required on every policy.
5. Every table also has `ALTER TABLE <table> FORCE ROW LEVEL SECURITY;`
   applied. Without this, the table's **owner** role bypasses RLS
   entirely, policies or not. See §3a.
6. Any query the app runs — even a buggy one missing a `WHERE` clause —
   is filtered by Postgres itself before rows reach the app.
7. Response returned. Nothing tenant-specific ever came from client input.

## 3a. Roles: the guarantee only holds if the app isn't the table owner

Postgres RLS has a default exception that isn't obvious until it bites
you: **the role that owns a table bypasses RLS on that table regardless
of what policies exist**, unless `FORCE ROW LEVEL SECURITY` is set. And
by default, the role that runs `CREATE TABLE` (i.e., whatever ran your
migration/init SQL) owns it.

This project uses two distinct roles:

- **Owner/migration role** — runs `db/init/*.sql`, creates tables, owns
  them, applies policies. Never used by the running application.
- **`app_user`** — `NOSUPERUSER NOBYPASSRLS`, granted only `SELECT`,
  `INSERT`, `UPDATE`, `DELETE` on the tenant tables it needs. The
  backend's `DATABASE_URL` points here, always.

If the backend ever connects as the owner role — which is the default
outcome if you don't set this up deliberately — RLS policies still exist
in the schema, still look correct, and do nothing. This is the most
likely way this project's core guarantee silently fails, because nothing
errors when it happens.

## 4. Data model

```
tenants
  id (pk), company_name, subscription, created_at

users
  id (pk), tenant_id (fk), name, email, password_hash, role, created_at

teams
  id (pk), tenant_id (fk), name, description, lead_id (fk users.id)

team_members
  team_id (fk), user_id (fk), tenant_id (fk)  -- join table, PK (team_id, user_id)

projects
  id (pk), tenant_id (fk), name, description, deadline, status,
  team_id (fk teams.id, nullable)

tasks
  id (pk), tenant_id (fk), project_id (fk), assigned_to (fk users.id),
  priority, deadline, status

files (v2)
  id (pk), tenant_id (fk), project_id (fk), storage_url

invites
  id (pk), tenant_id (fk), email, token_hash, role, expires_at, accepted_at
```

Note `tenant_id` is on **every** table directly, including `tasks` and
`files` — not derived only through a join to `projects`. RLS policies stay
simple (one column check per table) and don't depend on join correctness.

`invites.token` is stored as `token_hash`, not plaintext — hash the token
before storing it and compare hashes on redemption, same reasoning as
password hashing. A plaintext token is a working signup link for anyone
who can read that row.

## 5. Local dev environment

Docker Compose, three services: `postgres`, `backend`, `frontend`.
RLS policies and schema live in `db/init/*.sql`, applied on **first**
container boot only — the official Postgres image runs
`docker-entrypoint-initdb.d/` scripts only when the data directory is
empty, not on every `docker-compose up`. During active development, when
you change schema or policies, reset with `docker-compose down -v` (the
`-v` drops the named volume) to force re-application. Forgetting the `-v`
is the most common reason a policy change appears to do nothing.

`db/init/*.sql` also creates the `app_user` role and its grants — this
runs once alongside the schema, as part of the same bootstrap.

**Volumes:** the `postgres` service must declare a named volume
(`pgdata:/var/lib/postgresql/data`) or all data — including the schema
itself — is lost on every `docker-compose down`.

**Startup ordering:** `depends_on: postgres` alone only waits for the
container to start, not for Postgres to be ready to accept connections.
Add a `healthcheck` (`pg_isready`) to the `postgres` service and use
`depends_on: postgres: condition: service_healthy` on the backend
service, or add connection-retry logic in the backend's startup code.
Without one of these, the backend can race Postgres and fail its first
connection on a cold start.

**Dev vs. prod Dockerfiles:** during Phase 1–3, the backend runs via a
dev-mode compose config that bind-mounts `./backend:/app` and runs
`nodemon`, so code changes don't require an image rebuild. The
multi-stage, no-dev-deps production Dockerfile (see Phase 4 in
TASKS.md) is a separate artifact used only for deployment — don't
conflate the two or you'll be rebuilding images constantly while
iterating on RLS-adjacent backend code.

## 6. Deployment target

- **Frontend + backend**: Cloud Run (scale-to-zero, free tier covers a
  student project's traffic)
- **Database**: either Cloud SQL (GCP-native, billed hourly even idle) or
  Supabase/Neon free-tier Postgres (zero idle cost, not GCP-native) — see
  DECISIONS.md for the tradeoff, this is not yet decided
- **Auth**: Firebase Auth, or self-issued JWT if you want one less moving
  part while learning — see DECISIONS.md
- **Storage (v2)**: Google Cloud Storage, permanent free tier is generous
  enough for a demo

## 7. What's deliberately NOT here

No message queue, no caching layer, no microservices, no per-tenant
infrastructure. Adding any of these would demonstrate nothing extra about
multi-tenancy and would only add failure surface for a first cloud project.
