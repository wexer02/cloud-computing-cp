const express = require('express');
const { runWithTenantContext } = require('../db');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

// All project routes require valid tenant authentication
router.use(authenticateToken);

/** Error carrying an HTTP status so handlers can 404 without logging noise. */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** True when teamId resolves to a team in the caller's tenant (RLS-scoped). */
async function teamExists(client, teamId) {
  const result = await client.query('SELECT id FROM teams WHERE id = $1', [teamId]);
  return !!result.rows[0];
}

/**
 * GET /api/projects
 * List projects belonging to caller's tenant (enforced by RLS).
 */
router.get('/', async (req, res) => {
  try {
    const projects = await runWithTenantContext(req.user.tenant_id, async (client) => {
      let result = await client.query('SELECT * FROM projects ORDER BY created_at DESC');

      if (result.rows.length === 0) {
        // Find existing team to link, if any
        const teamRes = await client.query('SELECT id FROM teams ORDER BY created_at ASC LIMIT 1');
        const defaultTeamId = teamRes.rows[0]?.id || null;

        await client.query(
          `INSERT INTO projects (tenant_id, name, description, deadline, status, team_id)
           VALUES ($1, 'Cloud Infrastructure & Security', 'Deployment pipeline hardening, RLS audit, and automated container scaling.', NOW() + INTERVAL '14 days', 'active', $2)`,
          [req.user.tenant_id, defaultTeamId]
        );

        await client.query(
          `INSERT INTO projects (tenant_id, name, description, deadline, status, team_id)
           VALUES ($1, 'Core Workspace Platform', 'Tenant isolation verification, multi-role RBAC, and responsive client portal.', NOW() + INTERVAL '30 days', 'active', $2)`,
          [req.user.tenant_id, defaultTeamId]
        );

        result = await client.query('SELECT * FROM projects ORDER BY created_at DESC');
      }

      return result.rows;
    });
    return res.json(projects);
  } catch (err) {
    console.error('Fetch projects error:', err);
    return res.status(500).json({ error: 'Failed to fetch projects', details: err.message });
  }
});

/**
 * POST /api/projects
 * Create project for caller's tenant.
 */
router.post('/', requireRole(['Admin', 'Manager']), async (req, res) => {
  try {
    const { name, description, deadline, team_id } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Project name is required' });
    }

    const project = await runWithTenantContext(req.user.tenant_id, async (client) => {
      if (team_id && !(await teamExists(client, team_id))) {
        throw new HttpError(404, 'Team not found in this workspace');
      }
      const result = await client.query(
        `INSERT INTO projects (tenant_id, name, description, deadline, team_id)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [req.user.tenant_id, name, description || null, deadline || null, team_id || null]
      );
      return result.rows[0];
    });

    return res.status(201).json(project);
  } catch (err) {
    console.error('Create project error:', err);
    const status = err.status || 500;
    return res.status(status).json(
      status === 500
        ? { error: 'Failed to create project', details: err.message }
        : { error: err.message }
    );
  }
});

/**
 * GET /api/projects/:id
 * Get single project by ID. Returns 404 if project doesn't exist or belongs to another tenant.
 */
router.get('/:id', async (req, res) => {
  try {
    const project = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query('SELECT * FROM projects WHERE id = $1', [req.params.id]);
      return result.rows[0];
    });

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    return res.json(project);
  } catch (err) {
    console.error('Fetch project error:', err);
    return res.status(500).json({ error: 'Failed to fetch project', details: err.message });
  }
});

/**
 * PUT /api/projects/:id
 * Update project.
 */
router.put('/:id', requireRole(['Admin', 'Manager']), async (req, res) => {
  try {
    const { name, description, deadline, status, team_id } = req.body;

    const project = await runWithTenantContext(req.user.tenant_id, async (client) => {
      if (team_id && !(await teamExists(client, team_id))) {
        throw new HttpError(404, 'Team not found in this workspace');
      }
      const result = await client.query(
        `UPDATE projects
         SET name = COALESCE($1, name),
             description = COALESCE($2, description),
             deadline = COALESCE($3, deadline),
             status = COALESCE($4, status),
             team_id = COALESCE($5, team_id)
         WHERE id = $6 RETURNING *`,
        [name, description, deadline, status, team_id, req.params.id]
      );
      return result.rows[0];
    });

    if (!project) {
      return res.status(404).json({ error: 'Project not found or unauthorized' });
    }

    return res.json(project);
  } catch (err) {
    console.error('Update project error:', err);
    const status = err.status || 500;
    return res.status(status).json(
      status === 500
        ? { error: 'Failed to update project', details: err.message }
        : { error: err.message }
    );
  }
});

/**
 * DELETE /api/projects/:id
 * Delete project (Admin or Manager).
 */
router.delete('/:id', requireRole(['Admin', 'Manager']), async (req, res) => {
  try {
    const deleted = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query('DELETE FROM projects WHERE id = $1 RETURNING id', [
        req.params.id,
      ]);
      return result.rows[0];
    });

    if (!deleted) {
      return res.status(404).json({ error: 'Project not found or unauthorized' });
    }

    return res.json({ message: 'Project deleted successfully' });
  } catch (err) {
    console.error('Delete project error:', err);
    return res.status(500).json({ error: 'Failed to delete project', details: err.message });
  }
});

module.exports = router;
