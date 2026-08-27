-- db/migrations/20260817_teams.sql
--
-- Idempotent migration for volumes created BEFORE the teams feature existed.
-- Fresh installs get the same shape straight from 01_schema.sql; existing
-- databases need this applied once (e.g. via
-- `docker compose exec -T postgres psql -U root -d saas_db -f - < this-file`).
--
-- Adds: teams, team_members (both tenant-scoped with RLS, per AGENTS.md
-- rules 2-3), and projects.team_id so a project can be assigned to a team.

-- 1. teams table (lead may be SET NULL if the lead user is ever deleted).
CREATE TABLE IF NOT EXISTS teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    lead_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. team_members join table. tenant_id is denormalized onto the join row
-- (ADR-002) so RLS stays a one-column check.
CREATE TABLE IF NOT EXISTS team_members (
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (team_id, user_id)
);

-- 3. Projects can belong to a team. SET NULL so deleting a team never
-- deletes project work.
ALTER TABLE projects ADD COLUMN IF NOT EXISTS team_id UUID REFERENCES teams(id) ON DELETE SET NULL;

-- 4. RLS: both USING and WITH CHECK on tenant_id (AGENTS.md rule 3).
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON teams;
CREATE POLICY tenant_isolation_policy ON teams
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON team_members;
CREATE POLICY tenant_isolation_policy ON team_members
  USING (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid);

-- 5. Grants: app_user can read/write the new tables (RLS still filters by
-- tenant). Explicit here because this file may run against a database whose
-- ALTER DEFAULT PRIVILEGES predates these tables.
GRANT SELECT, INSERT, UPDATE, DELETE ON teams TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON team_members TO app_user;
