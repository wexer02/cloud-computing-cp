const express = require('express');
const { runWithTenantContext } = require('../db');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// All user routes require a valid tenant-authenticated JWT.
router.use(authenticateToken);

/**
 * GET /api/users
 * List users in the caller's tenant (RLS-scoped — no WHERE clause needed).
 * password_hash and firebase_uid are never selected, so they can't leak.
 */
router.get('/', async (req, res) => {
  try {
    const users = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query(
        `SELECT id, tenant_id, name, email, role, created_at
         FROM users ORDER BY created_at ASC`
      );
      return result.rows;
    });
    return res.json(users);
  } catch (err) {
    console.error('Fetch users error:', err);
    return res.status(500).json({ error: 'Failed to fetch users', details: err.message });
  }
});

/**
 * GET /api/users/:id
 * Single user by ID within the caller's tenant. A user belonging to another
 * tenant is filtered out by RLS and surfaces as 404.
 */
router.get('/:id', async (req, res) => {
  try {
    const user = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query(
        `SELECT id, tenant_id, name, email, role, created_at
         FROM users WHERE id = $1`,
        [req.params.id]
      );
      return result.rows[0];
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.json(user);
  } catch (err) {
    console.error('Fetch user error:', err);
    return res.status(500).json({ error: 'Failed to fetch user', details: err.message });
  }
});

/**
 * PUT /api/users/me
 * Update the authenticated user's own display name.
 * email and role are intentionally not editable here:
 *  - email is the login identity (changing it without reverification is a security risk)
 *  - role is admin-controlled, not self-assigned
 */
router.put('/me', async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'name is required' });
    }

    const user = await runWithTenantContext(req.user.tenant_id, async (client) => {
      // WHERE id = $2 is redundant with RLS (which already scopes to the tenant)
      // but we also gate on user_id so someone can't update another user's name.
      const result = await client.query(
        `UPDATE users SET name = $1
         WHERE id = $2
         RETURNING id, tenant_id, name, email, role, created_at`,
        [name.trim(), req.user.user_id]
      );
      return result.rows[0];
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.json(user);
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Failed to update profile', details: err.message });
  }
});

module.exports = router;

