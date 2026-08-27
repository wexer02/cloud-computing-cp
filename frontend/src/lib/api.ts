import type {
  DashboardData,
  Member,
  Priority,
  Project,
  ProjectStatus,
  Role,
  Subtask,
  Task,
  TaskStatus,
  Team,
} from './types';
import { demoDashboard, demoStore, demoTaskSummary, demoTeams } from './demo';

const API_BASE: string = import.meta.env.VITE_API_BASE ?? 'http://localhost:3000';

async function api<T>(path: string): Promise<T> {
  const token = localStorage.getItem('token');
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { headers });
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return (await res.json()) as T;
}

async function apiMutate<T>(path: string, method: 'POST' | 'PUT' | 'DELETE', body?: unknown): Promise<T> {
  const token = localStorage.getItem('token');
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return (await res.json()) as T;
}

/** Small latency so loading/saving states stay visible in demo mode. */
function delay<T>(fn: () => T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(fn()), 320));
}

/**
 * Compose the dashboard from the existing tenant-scoped endpoints.
 * When the backend (or a token) isn't available, return clearly-labeled
 * synthetic sample data so the shell and dashboard remain reviewable.
 */
export interface ProjectInput {
  name: string;
  description: string;
  status: ProjectStatus;
  deadline: string | null;
  team_id?: string | null;
}

/**
 * Tenant-scoped project CRUD. With no token (or an unreachable backend) it
 * operates on the clearly-labeled demo store; reads fall back to demo, writes
 * surface errors so the UI never silently drops a save.
 */
export async function getProjects(): Promise<Project[]> {
  if (!localStorage.getItem('token')) return delay(() => [...demoStore.projects]);
  try {
    const [rows, tasks] = await Promise.all([
      api<Project[]>('/api/projects'),
      api<Task[]>('/api/tasks'),
    ]);
    // The project list endpoint has no task join, so compose progress from the
    // tenant's tasks — same derivation getDashboard uses for recentProjects.
    return rows.map((p) => {
      const related = tasks.filter((t) => t.project_id === p.id);
      return {
        ...p,
        tasksTotal: related.length,
        tasksDone: related.filter((t) => t.status === 'completed').length,
      };
    });
  } catch {
    return [...demoStore.projects];
  }
}

export async function createProject(input: ProjectInput): Promise<Project> {
  if (!localStorage.getItem('token')) {
    return delay(() => {
      const project: Project = {
        id: `p-${crypto.randomUUID().slice(0, 8)}`,
        ...input,
        tasksTotal: 0,
        tasksDone: 0,
      };
      demoStore.projects.unshift(project);
      return project;
    });
  }
  return apiMutate<Project>('/api/projects', 'POST', input);
}

export async function updateProject(id: string, input: ProjectInput): Promise<Project> {
  if (!localStorage.getItem('token')) {
    return delay(() => {
      const found = demoStore.projects.find((p) => p.id === id);
      if (!found) throw new Error('Project not found');
      Object.assign(found, input);
      return { ...found };
    });
  }
  return apiMutate<Project>(`/api/projects/${id}`, 'PUT', input);
}

export async function deleteProject(id: string): Promise<void> {
  if (!localStorage.getItem('token')) {
    return delay(() => {
      const index = demoStore.projects.findIndex((p) => p.id === id);
      if (index === -1) throw new Error('Project not found');
      demoStore.projects.splice(index, 1);
    });
  }
  await apiMutate<{ message: string }>(`/api/projects/${id}`, 'DELETE');
}

/* ============================================================
   User profile — real backend surface
   ============================================================ */

/**
 * Update the current user's display name.
 * On success the stored user object in localStorage is patched so the
 * sidebar / greeting reflect the new name without requiring a re-login.
 */
export async function updateProfile(name: string): Promise<void> {
  if (!localStorage.getItem('token')) {
    // Demo mode: just patch the in-memory demo data — nothing to persist.
    return;
  }
  const updated = await apiMutate<{ id: string; name: string; email: string; role: string; tenant_id: string }>(
    '/api/users/me',
    'PUT',
    { name }
  );
  // Patch localStorage so getStoredUser() returns the new name immediately.
  const raw = localStorage.getItem('user');
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      localStorage.setItem('user', JSON.stringify({ ...parsed, name: updated.name }));
    } catch {
      // ignore parse errors — stale data will refresh on next login
    }
  }
}

/**
 * Change the current user's password.
 * Sends both the current password (for backend verification) and the new
 * password. Neither is logged or stored anywhere in the frontend.
 */
export async function updatePassword(currentPassword: string, newPassword: string): Promise<void> {
  if (!localStorage.getItem('token')) {
    return; // No-op in demo mode
  }
  await apiMutate<{ message: string }>('/api/auth/password', 'PUT', {
    currentPassword,
    newPassword,
  });
}

/**
 * Update the tenant/workspace company name (Admin only).
 */
export async function updateTenantName(companyName: string): Promise<void> {
  if (!localStorage.getItem('token')) return;
  await apiMutate<{ id: string; company_name: string }>('/api/tenants/me', 'PUT', {
    company_name: companyName,
  });
}

export async function getDashboard(): Promise<DashboardData> {
  const token = localStorage.getItem('token');
  if (!token) {
    // Recompute from the live store so mutations on the Projects/Tasks pages
    // are reflected on the dashboard too.
    const summary = demoTaskSummary();
    return {
      ...demoDashboard,
      metrics: {
        ...demoDashboard.metrics,
        projects: demoStore.projects.length,
        pendingTasks: summary.pending,
        completedTasks: summary.completed,
      },
      taskSummary: summary,
    };
  }

  try {
    const [projects, tasks, users, tenant] = await Promise.all([
      api<Project[]>('/api/projects'),
      api<Task[]>('/api/tasks'),
      api<Member[]>('/api/users'),
      api<{ id: string; company_name: string }>('/api/tenants/me').catch(() => null),
    ]);

    const pending = tasks.filter((t) => t.status === 'pending').length;
    const completed = tasks.filter((t) => t.status === 'completed').length;
    const inProgress = tasks.length - pending - completed;

    const recentProjects: Project[] = projects.slice(0, 5).map((p) => {
      const related = tasks.filter((t) => t.project_id === p.id);
      return {
        ...p,
        tasksTotal: related.length,
        tasksDone: related.filter((t) => t.status === 'completed').length,
      };
    });

    const storedUser = getStoredUser();
    return {
      workspace: tenant?.company_name ?? storedUser?.tenant_id ? `Workspace (${storedUser?.tenant_id.slice(0, 8)})` : 'Your workspace',
      currentUser: {
        id: storedUser?.id ?? '',
        name: storedUser?.name ?? 'Team member',
        email: storedUser?.email ?? '',
        role: (storedUser?.role ?? 'Employee') as 'Admin' | 'Manager' | 'Employee',
      },
      metrics: {
        projects: projects.length,
        pendingTasks: pending,
        completedTasks: completed,
        teamSize: users.length,
      },
      recentProjects,
      taskSummary: { pending, in_progress: inProgress, completed },
      team: users,
      isDemo: false,
    };
  } catch {
    return { ...demoDashboard, isDemo: true };
  }
}

/* ============================================================
   Teams — real backend surface
   ============================================================ */

/**
 * Teams live in the backend now (teams + team_members tables, RLS-scoped;
 * see backend/routes/teamRoutes.js). The server returns each team already
 * composed with its lead, members, and projects (with task progress), so
 * this is a plain read. Falls back to clearly-labeled demo teams only when
 * there's no token or the backend is unreachable.
 */
export async function getTeams(): Promise<Team[]> {
  if (!localStorage.getItem('token')) return delay(() => demoTeams());
  try {
    return await api<Team[]>('/api/teams');
  } catch {
    return demoTeams();
  }
}

export async function createTeam(name: string, description: string, lead_id: string): Promise<Team> {
  if (!localStorage.getItem('token')) {
    const newTeam: Team = {
      id: `team-${Date.now()}`,
      name,
      description: description || 'Workspace group',
      lead: { id: lead_id, name: 'Team Lead', email: 'lead@workspace.com', role: 'Manager' },
      members: [{ id: lead_id, name: 'Team Lead', email: 'lead@workspace.com', role: 'Manager' }],
      projects: [],
    };
    return newTeam;
  }
  return await apiMutate<Team>('/api/teams', 'POST', { name, description, lead_id });
}

export async function addTeamMember(teamId: string, userId: string): Promise<Member> {
  if (!localStorage.getItem('token')) {
    return { id: userId, name: 'Member', email: 'user@workspace.com', role: 'Employee' };
  }
  return await apiMutate<Member>(`/api/teams/${teamId}/members`, 'POST', { user_id: userId });
}

export async function removeTeamMember(teamId: string, userId: string): Promise<void> {
  if (!localStorage.getItem('token')) return;
  await apiMutate(`/api/teams/${teamId}/members/${userId}`, 'DELETE');
}

/* ============================================================
   Tasks — tenant-scoped CRUD + demo subtask ops
   ============================================================ */

export interface TaskInput {
  name: string;
  project_id: string;
  assigned_to: string | null;
  priority: Priority;
  deadline: string | null;
  status: TaskStatus;
  /** Demo-layer extras; the backend accepts and ignores unknown fields for now. */
  subtasks: Subtask[];
  labels: string[];
  estimate: number | null;
}

export type TaskPatch = Partial<TaskInput>;

/** Demo tasks always carry the full shape; backend rows need the extras defaulted. */
function withExtras(t: Task): Task {
  return { ...t, subtasks: t.subtasks ?? [], labels: t.labels ?? [], estimate: t.estimate ?? null };
}

export async function getTasks(): Promise<Task[]> {
  if (!localStorage.getItem('token')) return delay(() => [...demoStore.tasks]);
  try {
    const rows = await api<Task[]>('/api/tasks');
    return rows.map(withExtras);
  } catch {
    return [...demoStore.tasks];
  }
}

export async function createTask(input: TaskInput): Promise<Task> {
  if (!localStorage.getItem('token')) {
    return delay(() => {
      const task: Task = {
        id: `t-${crypto.randomUUID().slice(0, 8)}`,
        ...input,
      };
      demoStore.tasks.unshift(task);
      return task;
    });
  }
  return apiMutate<Task>('/api/tasks', 'POST', input);
}

export async function updateTask(id: string, patch: TaskPatch): Promise<Task> {
  if (!localStorage.getItem('token')) {
    return delay(() => {
      const found = demoStore.tasks.find((t) => t.id === id);
      if (!found) throw new Error('Task not found');
      Object.assign(found, patch);
      return { ...found };
    });
  }
  return apiMutate<Task>(`/api/tasks/${id}`, 'PUT', patch);
}

export async function deleteTask(id: string): Promise<void> {
  if (!localStorage.getItem('token')) {
    return delay(() => {
      const index = demoStore.tasks.findIndex((t) => t.id === id);
      if (index === -1) throw new Error('Task not found');
      demoStore.tasks.splice(index, 1);
    });
  }
  await apiMutate<{ message: string }>(`/api/tasks/${id}`, 'DELETE');
}

/** Toggle one subtask inside a task (demo store; backend wiring lands in Phase 5). */
export async function toggleSubtask(taskId: string, subtaskId: string): Promise<void> {
  if (localStorage.getItem('token')) {
    throw new Error('Subtasks sync with the backend in Phase 5');
  }
  return delay(() => {
    const task = demoStore.tasks.find((t) => t.id === taskId);
    const item = task?.subtasks.find((s) => s.id === subtaskId);
    if (!item) throw new Error('Subtask not found');
    item.done = !item.done;
  });
}

/** Append a subtask to a task (demo store; backend wiring lands in Phase 5). */
export async function addSubtask(taskId: string, title: string): Promise<void> {
  if (localStorage.getItem('token')) {
    throw new Error('Subtasks sync with the backend in Phase 5');
  }
  return delay(() => {
    const task = demoStore.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error('Task not found');
    task.subtasks.push({ id: `s-${crypto.randomUUID().slice(0, 8)}`, title, done: false });
  });
}

/* ============================================================
   Auth — login, register, logout, token helpers
   ============================================================ */

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  tenant_id: string;
}

export interface AuthResult {
  token: string;
  user: AuthUser;
}

/**
 * POST /api/auth/login
 * Sends credentials, stores the returned JWT in localStorage on success.
 * Throws with the server's error message on failure.
 */
export async function loginUser(email: string, password: string): Promise<AuthResult> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `Login failed (${res.status})`);

  // Store token so subsequent api() calls include it automatically.
  localStorage.setItem('token', data.token);
  localStorage.setItem('user', JSON.stringify(data.user));
  window.dispatchEvent(new Event('storage'));
  return data as AuthResult;
}

/**
 * POST /api/auth/register
 * Creates a new tenant + admin account, stores the returned JWT on success.
 */
export async function registerUser(
  company_name: string,
  name: string,
  email: string,
  password: string,
): Promise<AuthResult> {
  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ company_name, name, email, password }),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `Registration failed (${res.status})`);

  localStorage.setItem('token', data.token);
  localStorage.setItem('user', JSON.stringify(data.user));
  window.dispatchEvent(new Event('storage'));
  return data as AuthResult;
}

/**
 * POST /api/invites
 * Creates a tenant-scoped invite token in PostgreSQL database (Admin only).
 */
export interface InviteResult {
  message: string;
  invite_id: string;
  email: string;
  invite_link: string;
}

export async function createInvite(email: string, role: Role, team_id?: string): Promise<InviteResult> {
  if (!localStorage.getItem('token')) {
    const fakeToken = crypto.randomUUID().replace(/-/g, '');
    return {
      message: 'Demo invite generated',
      invite_id: `inv-${fakeToken.slice(0, 8)}`,
      email,
      invite_link: `http://localhost:5174/accept-invite?token=${fakeToken}`,
    };
  }
  const result = await apiMutate<InviteResult>('/api/invites', 'POST', { email, role, team_id });
  // Port in backend response is 5173 (default); normalize to current location origin
  if (result.invite_link) {
    const rawToken = result.invite_link.split('token=')[1];
    result.invite_link = `${window.location.origin}/accept-invite?token=${rawToken}`;
  }
  return result;
}

/**
 * POST /api/invites/accept
 * Redeems an invite token, creates the user account with assigned role, and logs them in.
 */
export async function acceptInvite(
  token: string,
  name: string,
  password: string,
): Promise<AuthResult> {
  const res = await fetch(`${API_BASE}/api/invites/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ token, name, password }),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `Accepting invite failed (${res.status})`);

  localStorage.setItem('token', data.token);
  localStorage.setItem('user', JSON.stringify(data.user));
  window.dispatchEvent(new Event('storage'));
  return data as AuthResult;
}

/** Clears the stored JWT and user info (call on logout). */
export function logoutUser(): void {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.dispatchEvent(new Event('storage'));
}

/** Returns true when a JWT token is present in localStorage. */
export function isLoggedIn(): boolean {
  return Boolean(localStorage.getItem('token'));
}

/** Returns the cached user object stored at login/register, or null. */
export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem('user');
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

