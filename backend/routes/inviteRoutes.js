const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { runWithTenantContext, pool } = require('../db');
const { authenticateToken, requireRole, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/invites
 * Create an invite token (Admin only). Token stored as SHA-256 hash.
 */
router.post('/', authenticateToken, requireRole(['Admin']), async (req, res) => {
  try {
    const { email, role, team_id } = req.body;
    if (!email || !role) {
      return res.status(400).json({ error: 'email and role are required' });
    }

    if (!['Admin', 'Manager', 'Employee'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    const invite = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query(
        `INSERT INTO invites (tenant_id, team_id, email, token_hash, role, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, team_id, email, role, expires_at`,
        [req.user.tenant_id, team_id || null, email, tokenHash, role, expiresAt]
      );
      return result.rows[0];
    });

    const inviteLink = `http://localhost:5173/accept-invite?token=${rawToken}`;
    console.log(`[STUB EMAIL] Invite link generated for ${email}: ${inviteLink}`);

    return res.status(201).json({
      message: 'Invite generated successfully',
      invite_id: invite.id,
      email: invite.email,
      invite_link: inviteLink,
    });
  } catch (err) {
    console.error('Create invite error:', err);
    return res.status(500).json({ error: 'Failed to create invite', details: err.message });
  }
});

/**
 * POST /api/invites/accept
 * Redeem invite token to join tenant.
 */
router.post('/accept', async (req, res) => {
  try {
    const { token, name, password } = req.body;
    if (!token || !name || !password) {
      return res.status(400).json({ error: 'token, name, and password are required' });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    // Auth lookup runs BEFORE a tenant context exists (the token is what
    // reveals which tenant the invite belongs to), so it uses the SECURITY
    // DEFINER function — see db/init/02_auth_functions.sql.
    const inviteRes = await pool.query('SELECT * FROM auth_get_invite_by_token_hash($1)', [tokenHash]);

    if (inviteRes.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired invite token' });
    }

    const invite = inviteRes.rows[0];
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await runWithTenantContext(invite.tenant_id, async (client) => {
      // Create user. firebase_uid stays NULL for local accounts — credentials
      // live in password_hash (see ADR-013).
      const userRes = await client.query(
        `INSERT INTO users (tenant_id, firebase_uid, name, email, role, password_hash)
         VALUES ($1, NULL, $2, $3, $4, $5) RETURNING id, name, email, role, tenant_id`,
        [invite.tenant_id, name, invite.email, invite.role, passwordHash]
      );
      const newUser = userRes.rows[0];

      // If invite had a target team, add user to that team
      if (invite.team_id) {
        await client.query(
          `INSERT INTO team_members (team_id, user_id, tenant_id) VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING`,
          [invite.team_id, newUser.id, invite.tenant_id]
        );
      }

      // Mark invite accepted
      await client.query('UPDATE invites SET accepted_at = NOW() WHERE id = $1', [invite.id]);

      return newUser;
    });

    const authToken = jwt.sign(
      {
        user_id: user.id,
        tenant_id: user.tenant_id,
        role: user.role,
        email: user.email,
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.status(201).json({
      message: 'Invite accepted successfully',
      token: authToken,
      user,
    });
  } catch (err) {
    console.error('Accept invite error:', err);
    return res.status(500).json({ error: 'Failed to accept invite', details: err.message });
  }
});

/**
 * GET /api/invites
 * List invites for the caller's tenant (Admin only). token_hash is never
 * returned — a stored hash is only ever compared against, never exposed.
 */
router.get('/', authenticateToken, requireRole(['Admin']), async (req, res) => {
  try {
    const invites = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query(
        `SELECT id, email, role, expires_at, accepted_at, created_at
         FROM invites ORDER BY created_at DESC`
      );
      return result.rows;
    });
    return res.json(invites);
  } catch (err) {
    console.error('Fetch invites error:', err);
    return res.status(500).json({ error: 'Failed to fetch invites', details: err.message });
  }
});

/**
 * GET /api/invites/:id
 * Single invite by ID (Admin only). An invite belonging to another tenant is
 * filtered out by RLS and surfaces as 404.
 */
router.get('/:id', authenticateToken, requireRole(['Admin']), async (req, res) => {
  try {
    const invite = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query(
        `SELECT id, email, role, expires_at, accepted_at, created_at
         FROM invites WHERE id = $1`,
        [req.params.id]
      );
      return result.rows[0];
    });

    if (!invite) {
      return res.status(404).json({ error: 'Invite not found' });
    }

    return res.json(invite);
  } catch (err) {
    console.error('Fetch invite error:', err);
    return res.status(500).json({ error: 'Failed to fetch invite', details: err.message });
  }
});

/**
 * DELETE /api/invites/:id
 * Revoke an invite (Admin only). An invite belonging to another tenant is
 * filtered out by RLS and surfaces as 404.
 */
router.delete('/:id', authenticateToken, requireRole(['Admin']), async (req, res) => {
  try {
    const deleted = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query('DELETE FROM invites WHERE id = $1 RETURNING id', [
        req.params.id,
      ]);
      return result.rows[0];
    });

    if (!deleted) {
      return res.status(404).json({ error: 'Invite not found' });
    }

    return res.json({ message: 'Invite deleted successfully' });
  } catch (err) {
    console.error('Delete invite error:', err);
    return res.status(500).json({ error: 'Failed to delete invite', details: err.message });
  }
});

module.exports = router;
