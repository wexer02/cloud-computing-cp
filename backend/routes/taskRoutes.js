const express = require('express');
const { runWithTenantContext } = require('../db');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken);

/**
 * GET /api/tasks
 * List tasks for current tenant.
 */
router.get('/', async (req, res) => {
  try {
    const tasks = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query('SELECT * FROM tasks ORDER BY created_at DESC');
      return result.rows;
    });
    return res.json(tasks);
  } catch (err) {
    console.error('Fetch tasks error:', err);
    return res.status(500).json({ error: 'Failed to fetch tasks', details: err.message });
  }
});

/**
 * POST /api/tasks
 * Create task for current tenant.
 */
router.post('/', requireRole(['Admin', 'Manager']), async (req, res) => {
  try {
    const { project_id, name, assigned_to, priority, deadline, status, labels } = req.body;
    if (!project_id || !name) {
      return res.status(400).json({ error: 'project_id and name are required' });
    }

    const task = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query(
        `INSERT INTO tasks (tenant_id, project_id, assigned_to, name, priority, deadline, status, labels)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [
          req.user.tenant_id,
          project_id,
          assigned_to || null,
          name,
          priority || 'medium',
          deadline || null,
          status || 'pending',
          labels && Array.isArray(labels) ? labels : [],
        ]
      );
      return result.rows[0];
    });

    return res.status(201).json(task);
  } catch (err) {
    console.error('Create task error:', err);
    return res.status(500).json({ error: 'Failed to create task', details: err.message });
  }
});

/**
 * PUT /api/tasks/:id
 * Update task.
 */
router.put('/:id', async (req, res) => {
  try {
    const { name, assigned_to, priority, deadline, status, labels } = req.body;

    const task = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query(
        `UPDATE tasks
         SET name = COALESCE($1, name),
             assigned_to = COALESCE($2, assigned_to),
             priority = COALESCE($3, priority),
             deadline = COALESCE($4, deadline),
             status = COALESCE($5, status),
             labels = COALESCE($6, labels)
         WHERE id = $7 RETURNING *`,
        [name, assigned_to, priority, deadline, status,
         labels !== undefined ? labels : null,
         req.params.id]
      );
      return result.rows[0];
    });

    if (!task) {
      return res.status(404).json({ error: 'Task not found or unauthorized' });
    }

    return res.json(task);
  } catch (err) {
    console.error('Update task error:', err);
    return res.status(500).json({ error: 'Failed to update task', details: err.message });
  }
});

/**
 * DELETE /api/tasks/:id
 * Delete task (Admin or Manager).
 */
router.delete('/:id', requireRole(['Admin', 'Manager']), async (req, res) => {
  try {
    const deleted = await runWithTenantContext(req.user.tenant_id, async (client) => {
      const result = await client.query('DELETE FROM tasks WHERE id = $1 RETURNING id', [
        req.params.id,
      ]);
      return result.rows[0];
    });

    if (!deleted) {
      return res.status(404).json({ error: 'Task not found or unauthorized' });
    }

    return res.json({ message: 'Task deleted successfully' });
  } catch (err) {
    console.error('Delete task error:', err);
    return res.status(500).json({ error: 'Failed to delete task', details: err.message });
  }
});

module.exports = router;
