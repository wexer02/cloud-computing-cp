-- 02_auth_functions.sql
--
-- Pre-auth lookups (login, invite redemption) run BEFORE any tenant context
-- exists: the caller doesn't know their tenant_id yet — that's what the login
-- or invite lookup must *discover*. But every tenant-scoped table has
-- FORCE ROW LEVEL SECURITY and the app connects as `app_user`, so a plain
-- `SELECT ... FROM users WHERE email = $1` executed with no
-- `app.current_tenant` set silently returns zero rows.
--
-- The sanctioned escape hatch is a pair of SECURITY DEFINER functions owned by
-- a dedicated `auth_lookup` role:
--
--   - `auth_lookup` is NOLOGIN, NOINHERIT, BYPASSRLS, and has SELECT on ONLY
--     the two tables auth genuinely needs to read pre-auth (`users`,
--     `invites`). BYPASSRLS is required because FORCE ROW LEVEL SECURITY
--     applies to ordinary owners too; this role exists solely so these two
--     functions can see all rows regardless of tenant.
--   - Each function is SECURITY DEFINER, so it executes with `auth_lookup`'s
--     privileges even though `app_user` invokes it. `app_user` is granted only
--     EXECUTE on the functions — it gains no table-level access it didn't
--     already have.
--
-- The results are used by the API to (a) verify credentials and (b) read the
-- discovered tenant_id, which then becomes the JWT claim that drives RLS for
-- every subsequent request. Nothing tenant-scoped is written without going
-- through runWithTenantContext().
--
-- NOTE for existing volumes: auth_get_user_by_email references
-- users.password_hash, which only exists after the migration in
-- db/migrations/20260803_password_hash.sql. Apply that migration BEFORE
-- (re)applying this file on a database that predates the password_hash column.

-- 1. Dedicated auth-lookup role: can read ONLY the two pre-auth tables.
DO $$
BEGIN
   IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'auth_lookup') THEN
      CREATE ROLE auth_lookup WITH NOLOGIN NOINHERIT NOSUPERUSER BYPASSRLS;
   END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO auth_lookup;
GRANT SELECT ON users, invites TO auth_lookup;

-- 2. Look up a user by email (login). Returns all matching rows; the route
--    decides which to use. Columns mirror the `users` table. password_hash is
--    returned to the route so it can verify credentials — it is never sent
--    back to the client.
CREATE OR REPLACE FUNCTION auth_get_user_by_email(p_email TEXT)
RETURNS TABLE (
    id UUID,
    tenant_id UUID,
    firebase_uid TEXT,
    password_hash TEXT,
    name TEXT,
    email TEXT,
    role TEXT,
    created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT u.id, u.tenant_id, u.firebase_uid, u.password_hash, u.name,
           u.email, u.role, u.created_at
    FROM users u
    WHERE u.email = p_email
    ORDER BY u.created_at ASC;  -- deterministic pick when emails repeat across tenants
$$;

-- 3. Look up a valid, unaccepted, non-expired invite by its stored hash
--    (invite redemption). Same Bypass-RLS reasoning as above.
CREATE OR REPLACE FUNCTION auth_get_invite_by_token_hash(p_token_hash TEXT)
RETURNS TABLE (
    id UUID,
    tenant_id UUID,
    team_id UUID,
    email TEXT,
    token_hash TEXT,
    role TEXT,
    expires_at TIMESTAMPTZ,
    accepted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT i.id, i.tenant_id, i.team_id, i.email, i.token_hash, i.role,
           i.expires_at, i.accepted_at, i.created_at
    FROM invites i
    WHERE i.token_hash = p_token_hash
      AND i.accepted_at IS NULL
      AND i.expires_at > NOW();
$$;

-- 4. Only app_user (and by extension no one) may EXECUTE these; the functions
--    themselves run with the elevated auth_lookup privileges internally.
ALTER FUNCTION auth_get_user_by_email(TEXT) OWNER TO auth_lookup;
ALTER FUNCTION auth_get_invite_by_token_hash(TEXT) OWNER TO auth_lookup;

REVOKE ALL ON FUNCTION auth_get_user_by_email(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION auth_get_invite_by_token_hash(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_get_user_by_email(TEXT) TO app_user;
GRANT EXECUTE ON FUNCTION auth_get_invite_by_token_hash(TEXT) TO app_user;
