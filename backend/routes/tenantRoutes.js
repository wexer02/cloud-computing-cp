const express = require('express');
const { runWithTenantContext } = require('../db');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken);

/**
 * GET /api/tenants/me
 * Returns the current tenant's public info (id + company_name).
 * RLS ensures this can only ever return the caller's own tenant row.
 */
router.get('/me', async (req, res) => {
  try {
    const tenant = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query(
        'SELECT id, company_name, subscription, created_at FROM tenants WHERE id = $1',
        [req.user.tenant_id]
      );
      return result.rows[0];
    });

    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    return res.json(tenant);
  } catch (err) {
    console.error('Fetch tenant error:', err);
    return res.status(500).json({ error: 'Failed to fetch tenant', details: err.message });
  }
});

/**
 * PUT /api/tenants/me
 * Update the workspace (company) name. Admin-only — employees and managers
 * cannot rename the workspace they belong to.
 */
router.put('/me', requireRole(['Admin']), async (req, res) => {
  try {
    const { company_name } = req.body;
    if (!company_name || typeof company_name !== 'string' || !company_name.trim()) {
      return res.status(400).json({ error: 'company_name is required' });
    }

    const tenant = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query(
        `UPDATE tenants SET company_name = $1
         WHERE id = $2
         RETURNING id, company_name, subscription, created_at`,
        [company_name.trim(), req.user.tenant_id]
      );
      return result.rows[0];
    });

    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    return res.json(tenant);
  } catch (err) {
    console.error('Update tenant error:', err);
    return res.status(500).json({ error: 'Failed to update workspace name', details: err.message });
  }
});

module.exports = router;
