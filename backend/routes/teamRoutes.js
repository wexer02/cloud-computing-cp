const express = require('express');
const { runWithTenantContext } = require('../db');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

// All team routes require valid tenant authentication.
router.use(authenticateToken);

/** Error carrying an HTTP status so handlers can return 404 vs 500 cleanly. */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * Compose a teams row (as returned by teamWithLead) into the frontend's
 * resolved shape: { id, name, description, lead, members, projects }.
 * Projects carry tasks_total/tasks_done so the Team page can render progress
 * without a second round-trip.
 */
async function composeTeam(client, team) {
  const [membersRes, projectsRes] = await Promise.all([
    client.query(
      `SELECT u.id, u.name, u.email, u.role
         FROM team_members tm
         JOIN users u ON u.id = tm.user_id
        WHERE tm.team_id = $1
        ORDER BY u.created_at ASC`,
      [team.id]
    ),
    client.query(
      `SELECT p.id, p.name, p.description, p.status, p.deadline, p.created_at,
              COUNT(t.id) AS tasks_total,
              COUNT(t.id) FILTER (WHERE t.status = 'completed') AS tasks_done
         FROM projects p
         LEFT JOIN tasks t ON t.project_id = p.id
        WHERE p.team_id = $1
        GROUP BY p.id
        ORDER BY p.created_at DESC`,
      [team.id]
    ),
  ]);

  const members = membersRes.rows;
  const lead = team.lead_id
    ? { id: team.lead_id, name: team.lead_name, email: team.lead_email, role: team.lead_role }
    : // Lead user was deleted (ON DELETE SET NULL) — fall back to the first
      // member so the page never renders a broken lead card.
      members[0] || { id: '', name: 'Unassigned', email: '', role: 'Employee' };

  return {
    id: team.id,
    name: team.name,
    description: team.description,
    lead,
    members,
    projects: projectsRes.rows.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      status: p.status,
      deadline: p.deadline,
      tasksTotal: Number(p.tasks_total),
      tasksDone: Number(p.tasks_done),
    })),
  };
}

/** Fetch one team with its lead user joined (feeds composeTeam). */
async function teamWithLead(client, teamId) {
  const result = await client.query(
    `SELECT t.id, t.name, t.description, t.created_at,
            u.id AS lead_id, u.name AS lead_name, u.email AS lead_email, u.role AS lead_role
       FROM teams t
       LEFT JOIN users u ON u.id = t.lead_id
      WHERE t.id = $1`,
    [teamId]
  );
  return result.rows[0];
}

/** Verify a user id exists in the caller's tenant (RLS keeps it scoped). */
async function userExists(client, userId) {
  const result = await client.query('SELECT id FROM users WHERE id = $1', [userId]);
  return result.rows[0];
}

/**
 * GET /api/teams
 * List teams in the caller's tenant, each composed with its lead, members,
 * and projects (with task progress).
 */
router.get('/', async (req, res) => {
  try {
    const teams = await runWithTenantContext(req.user.tenant_id, async (client) => {
      let result = await client.query(
        `SELECT t.id, t.name, t.description, t.created_at,
                u.id AS lead_id, u.name AS lead_name, u.email AS lead_email, u.role AS lead_role
           FROM teams t
           LEFT JOIN users u ON u.id = t.lead_id
          ORDER BY t.created_at ASC`
      );

      // Auto-seed initial default workspace teams if none exist yet for this tenant
      if (result.rows.length === 0) {
        // Find tenant owner / caller to set as lead
        const userRes = await client.query(
          `SELECT id FROM users ORDER BY created_at ASC LIMIT 1`
        );
        const defaultLeadId = userRes.rows[0]?.id || req.user.user_id;

        const seeded1 = await client.query(
          `INSERT INTO teams (tenant_id, name, description, lead_id)
           VALUES ($1, 'Infrastructure & Cloud Ops', 'Core cloud architecture, security, and DevOps automation.', $2)
           RETURNING id`,
          [req.user.tenant_id, defaultLeadId]
        );
        await client.query(
          `INSERT INTO team_members (team_id, user_id, tenant_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [seeded1.rows[0].id, req.user.user_id, req.user.tenant_id]
        );

        const seeded2 = await client.query(
          `INSERT INTO teams (tenant_id, name, description, lead_id)
           VALUES ($1, 'Product Engineering', 'Frontend, backend API services, and client applications.', $2)
           RETURNING id`,
          [req.user.tenant_id, defaultLeadId]
        );
        await client.query(
          `INSERT INTO team_members (team_id, user_id, tenant_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [seeded2.rows[0].id, req.user.user_id, req.user.tenant_id]
        );

        // Re-query after seeding
        result = await client.query(
          `SELECT t.id, t.name, t.description, t.created_at,
                  u.id AS lead_id, u.name AS lead_name, u.email AS lead_email, u.role AS lead_role
             FROM teams t
             LEFT JOIN users u ON u.id = t.lead_id
            ORDER BY t.created_at ASC`
        );
      }

      const composed = [];
      for (const row of result.rows) {
        composed.push(await composeTeam(client, row));
      }
      return composed;
    });
    return res.json(teams);
  } catch (err) {
    console.error('Fetch teams error:', err);
    return res.status(500).json({ error: 'Failed to fetch teams', details: err.message });
  }
});

/**
 * GET /api/teams/:id
 * Single team by ID within the caller's tenant. A team belonging to another
 * tenant is filtered out by RLS and surfaces as 404.
 */
router.get('/:id', async (req, res) => {
  try {
    const team = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const row = await teamWithLead(client, req.params.id);
      if (!row) return null;
      return composeTeam(client, row);
    });

    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }
    return res.json(team);
  } catch (err) {
    console.error('Fetch team error:', err);
    return res.status(500).json({ error: 'Failed to fetch team', details: err.message });
  }
});

/**
 * POST /api/teams
 * Create a team (Admin or Manager). The lead must be an existing user in the
 * caller's tenant; the lead is added to the team's members automatically.
 */
router.post('/', requireRole(['Admin', 'Manager']), async (req, res) => {
  const { name, description, lead_id, member_ids } = req.body;
  if (!name || !lead_id) {
    return res.status(400).json({ error: 'name and lead_id are required' });
  }

  try {
    const team = await runWithTenantContext(req.user.tenant_id, async (client) => {
      if (!(await userExists(client, lead_id))) {
        throw new HttpError(404, 'Lead user not found in this workspace');
      }

      const result = await client.query(
        `INSERT INTO teams (tenant_id, name, description, lead_id)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [req.user.tenant_id, name, description || null, lead_id]
      );
      const teamId = result.rows[0].id;

      // The lead is a member by definition.
      await client.query(
        `INSERT INTO team_members (team_id, user_id, tenant_id) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [teamId, lead_id, req.user.tenant_id]
      );

      // Optional extra members; ids that aren't in this tenant are skipped
      // (RLS would reject them anyway — this just avoids a noisy error).
      for (const userId of member_ids || []) {
        if (userId === lead_id) continue;
        if (await userExists(client, userId)) {
          await client.query(
            `INSERT INTO team_members (team_id, user_id, tenant_id) VALUES ($1, $2, $3)
             ON CONFLICT DO NOTHING`,
            [teamId, userId, req.user.tenant_id]
          );
        }
      }

      return composeTeam(client, await teamWithLead(client, teamId));
    });

    return res.status(201).json(team);
  } catch (err) {
    const status = err.status || 500;
    if (status === 500) console.error('Create team error:', err);
    return res
      .status(status)
      .json(status === 500 ? { error: 'Failed to create team', details: err.message } : { error: err.message });
  }
});

/**
 * PUT /api/teams/:id
 * Update name, description, or lead (Admin or Manager). A changed lead is
 * added to the team's members automatically.
 */
router.put('/:id', requireRole(['Admin', 'Manager']), async (req, res) => {
  const { name, description, lead_id } = req.body;

  try {
    const team = await runWithTenantContext(req.user.tenant_id, async (client) => {
      if (lead_id !== undefined && !(await userExists(client, lead_id))) {
        throw new HttpError(404, 'Lead user not found in this workspace');
      }

      const result = await client.query(
        `UPDATE teams
            SET name = COALESCE($1, name),
                description = COALESCE($2, description),
                lead_id = COALESCE($3, lead_id)
          WHERE id = $4 RETURNING id`,
        [name, description, lead_id, req.params.id]
      );
      if (!result.rows[0]) {
        throw new HttpError(404, 'Team not found or unauthorized');
      }

      if (lead_id !== undefined) {
        await client.query(
          `INSERT INTO team_members (team_id, user_id, tenant_id) VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING`,
          [req.params.id, lead_id, req.user.tenant_id]
        );
      }

      return composeTeam(client, await teamWithLead(client, req.params.id));
    });

    return res.json(team);  } catch (err) {
    const status = err.status || 500;
    if (status === 500) console.error('Update team error:', err);
    return res
      .status(status)
      .json(status === 500 ? { error: 'Failed to update team', details: err.message } : { error: err.message });
  }
});

/**
 * DELETE /api/teams/:id
 * Delete a team (Admin or Manager). Project links are set to NULL by the FK,
 * so no project work is ever deleted with the team.
 */
router.delete('/:id', requireRole(['Admin', 'Manager']), async (req, res) => {
  try {
    const deleted = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query('DELETE FROM teams WHERE id = $1 RETURNING id', [
        req.params.id,
      ]);
      return result.rows[0];
    });

    if (!deleted) {
      return res.status(404).json({ error: 'Team not found or unauthorized' });
    }
    return res.json({ message: 'Team deleted successfully' });
  } catch (err) {
    console.error('Delete team error:', err);
    return res.status(500).json({ error: 'Failed to delete team', details: err.message });
  }
});

/**
 * POST /api/teams/:id/members
 * Add a member to a team (Admin or Manager). Idempotent (ON CONFLICT DO
 * NOTHING) — adding an existing member is a no-op, not an error.
 */
router.post('/:id/members', requireRole(['Admin', 'Manager']), async (req, res) => {
  const { user_id } = req.body;
  if (!user_id) {
    return res.status(400).json({ error: 'user_id is required' });
  }

  try {
    const member = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const teamRes = await client.query('SELECT id FROM teams WHERE id = $1', [req.params.id]);
      if (!teamRes.rows[0]) {
        throw new HttpError(404, 'Team not found or unauthorized');
      }
      if (!(await userExists(client, user_id))) {
        throw new HttpError(404, 'User not found in this workspace');
      }

      await client.query(
        `INSERT INTO team_members (team_id, user_id, tenant_id) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [req.params.id, user_id, req.user.tenant_id]
      );

      const result = await client.query('SELECT id, name, email, role FROM users WHERE id = $1', [
        user_id,
      ]);
      return result.rows[0];
    });

    return res.status(201).json(member);
  } catch (err) {
    const status = err.status || 500;
    if (status === 500) console.error('Add team member error:', err);
    return res
      .status(status)
      .json(status === 500 ? { error: 'Failed to add member', details: err.message } : { error: err.message });
  }
});
/**
 * DELETE /api/teams/:id/members/:userId
 * Remove a member from a team (Admin or Manager).
 */
router.delete('/:id/members/:userId', requireRole(['Admin', 'Manager']), async (req, res) => {
  try {
    const removed = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const teamRes = await client.query('SELECT id FROM teams WHERE id = $1', [req.params.id]);
      if (!teamRes.rows[0]) {
        throw new HttpError(404, 'Team not found or unauthorized');
      }

      const result = await client.query(
        'DELETE FROM team_members WHERE team_id = $1 AND user_id = $2 RETURNING user_id',
        [req.params.id, req.params.userId]
      );
      return result.rows[0];
    });

    if (!removed) {
      return res.status(404).json({ error: 'Member not found in this team' });
    }
    return res.json({ message: 'Member removed from team' });
  } catch (err) {
    const status = err.status || 500;
    if (status === 500) console.error('Remove team member error:', err);
    return res
      .status(status)
      .json(status === 500 ? { error: 'Failed to remove member', details: err.message } : { error: err.message });
  }
});

module.exports = router;
