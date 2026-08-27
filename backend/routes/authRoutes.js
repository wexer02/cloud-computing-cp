const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { runWithTenantContext, pool } = require('../db');
const { JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/auth/register
 * Tenant onboarding endpoint.
 * Creates tenant + initial Admin user atomically.
 */
router.post('/register', async (req, res) => {
  try {
    const { company_name, name, email, password } = req.body;

    if (!company_name || !name || !email || !password) {
      return res.status(400).json({ error: 'company_name, name, email, and password are required' });
    }

    const tenantId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);

    const result = await runWithTenantContext(tenantId, async (client) => {
      // Insert tenant
      const tenantRes = await client.query(
        'INSERT INTO tenants (id, company_name) VALUES ($1, $2) RETURNING *',
        [tenantId, company_name]
      );
      const tenant = tenantRes.rows[0];

      // Insert admin user. firebase_uid stays NULL for local accounts —
      // credentials live in password_hash (see ADR-013).
      const userRes = await client.query(
        `INSERT INTO users (tenant_id, firebase_uid, name, email, role, password_hash)
         VALUES ($1, NULL, $2, $3, 'Admin', $4) RETURNING id, name, email, role, tenant_id`,
        [tenantId, name, email, passwordHash]
      );
      const user = userRes.rows[0];

      return { tenant, user };
    });

    const token = jwt.sign(
      {
        user_id: result.user.id,
        tenant_id: result.user.tenant_id,
        role: result.user.role,
        email: result.user.email,
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.status(201).json({
      message: 'Tenant and Admin created successfully',
      token,
      user: result.user,
      tenant: result.tenant,
    });
  } catch (err) {
    console.error('Registration error:', err);
    return res.status(500).json({ error: 'Registration failed', details: err.message });
  }
});

/**
 * POST /api/auth/login
 * User login endpoint.
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    // Auth lookup runs BEFORE a tenant context exists, so it uses the
    // SECURITY DEFINER function (see db/init/02_auth_functions.sql) — a plain
    // SELECT here would be silently filtered to zero rows by RLS.
    const userRes = await pool.query('SELECT * FROM auth_get_user_by_email($1)', [email]);

    if (userRes.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = userRes.rows[0];

    // Only local password accounts are supported today. If a row has no
    // password_hash (e.g. a future Firebase-only identity), reject the login
    // instead of silently accepting any password.
    if (!user.password_hash) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign(
      {
        user_id: user.id,
        tenant_id: user.tenant_id,
        role: user.role,
        email: user.email,
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        tenant_id: user.tenant_id,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Login failed', details: err.message });
  }
});

/**
 * PUT /api/auth/password
 * Change the authenticated user's password.
 * Requires the current password for verification (bcrypt compare) before
 * hashing and storing the new one. Never logs or returns any password value.
 */
const { authenticateToken } = require('../middleware/auth');

router.put('/password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'currentPassword and newPassword are required' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }

    // Fetch the row including password_hash. We use the same SECURITY DEFINER
    // function as login so the lookup works without an active tenant context
    // (the token already proves who the user is).
    const userRes = await pool.query('SELECT * FROM auth_get_user_by_email($1)', [req.user.email]);
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const user = userRes.rows[0];

    // Verify the current password before allowing the change.
    const valid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const newHash = await bcrypt.hash(newPassword, 10);

    // Update inside the tenant context so RLS + app_user privileges apply.
    await runWithTenantContext(req.user.tenant_id, async (client) => {
      await client.query(
        'UPDATE users SET password_hash = $1 WHERE id = $2',
        [newHash, req.user.user_id]
      );
    });

    // Don't return the hash or any password-related field.
    return res.json({ message: 'Password updated successfully' });
  } catch (err) {
    console.error('Password change error:', err);
    return res.status(500).json({ error: 'Failed to update password', details: err.message });
  }
});

module.exports = router;

