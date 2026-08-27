import type { DashboardData, Member, Project, Subtask, Task, TaskSummary, Team } from './types';

/**
 * SYNTHETIC SAMPLE DATA — clearly labeled in the UI via `isDemo`.
 * Rendered only when the backend isn't reachable yet, so the app shell and
 * dashboard can be built and reviewed before the API is wired. Every value
 * here is illustrative; nothing is a real claim about a real tenant.
 */

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

const team: Member[] = [
  { id: 'u-alice', name: 'Alice Chen', email: 'alice@halcyon.example', role: 'Admin' },
  { id: 'u-marcus', name: 'Marcus Webb', email: 'marcus@halcyon.example', role: 'Manager' },
  { id: 'u-maya', name: 'Maya Patel', email: 'maya@halcyon.example', role: 'Manager' },
  { id: 'u-priya', name: 'Priya Nair', email: 'priya@halcyon.example', role: 'Employee' },
  { id: 'u-tomas', name: 'Tomás Ruiz', email: 'tomas@halcyon.example', role: 'Employee' },
  { id: 'u-jonas', name: 'Jonas Lindqvist', email: 'jonas@halcyon.example', role: 'Employee' },
  { id: 'u-emma', name: 'Emma Sato', email: 'emma@halcyon.example', role: 'Employee' },
  { id: 'u-diego', name: 'Diego Morales', email: 'diego@halcyon.example', role: 'Employee' },
];

/**
 * Demo teams — a thin, clearly-labeled layer on top of the demo store, used
 * only when there's no token (or the backend is unreachable). The real data
 * path is /api/teams (see backend/routes/teamRoutes.js). Each def references
 * members and projects by id so nothing drifts from the store the rest of
 * the app renders.
 */
interface TeamDef {
  id: string;
  name: string;
  description: string;
  leadId: string;
  memberIds: string[];
  projectIds: string[];
}

const teamDefs: TeamDef[] = [
  {
    id: 'team-product',
    name: 'Product',
    description: 'Owns the roadmap, launches, and customer onboarding.',
    leadId: 'u-alice',
    memberIds: ['u-alice', 'u-priya', 'u-maya'],
    projectIds: ['p-1', 'p-6'],
  },
  {
    id: 'team-engineering',
    name: 'Engineering',
    description: 'Builds and ships the platform — apps, APIs, and analytics.',
    leadId: 'u-marcus',
    memberIds: ['u-marcus', 'u-tomas', 'u-jonas', 'u-diego'],
    projectIds: ['p-2', 'p-5'],
  },
  {
    id: 'team-design',
    name: 'Design',
    description: 'Craft, brand, and the details customers feel.',
    leadId: 'u-maya',
    memberIds: ['u-maya', 'u-emma'],
    projectIds: ['p-3', 'p-4'],
  },
];

/** Resolve team defs against the demo store so ids can't drift. */
export function demoTeams(): Team[] {
  const member = (id: string) => team.find((m) => m.id === id);
  const project = (id: string) => demoStore.projects.find((p) => p.id === id);
  return teamDefs.map((def) => ({
    id: def.id,
    name: def.name,
    description: def.description,
    lead: member(def.leadId) ?? team[0],
    members: def.memberIds.map(member).filter((m): m is Member => m !== undefined),
    projects: def.projectIds.map(project).filter((p): p is Project => p !== undefined),
  }));
}

function sub(id: string, title: string, done: boolean): Subtask {
  return { id, title, done };
}

/**
 * Mutable demo store — the single source of truth for synthetic projects AND
 * tasks. The dashboard, Projects page, and Tasks page all read from it, so a
 * create/edit/delete anywhere is reflected everywhere.
 */
export const demoStore: { projects: Project[]; tasks: Task[] } = {
  projects: [
    {
      id: 'p-1',
      name: 'Website Redesign',
      description: 'Rebuild marketing site around the new brand system.',
      status: 'active',
      deadline: daysFromNow(12),
      tasksTotal: 14,
      tasksDone: 9,
    },
    {
      id: 'p-2',
      name: 'Mobile App MVP',
      description: 'First public release of the iOS + Android client.',
      status: 'active',
      deadline: daysFromNow(34),
      tasksTotal: 22,
      tasksDone: 7,
    },
    {
      id: 'p-3',
      name: 'Q3 Marketing Campaign',
      description: 'Launch push across paid, email, and events.',
      status: 'active',
      deadline: daysFromNow(5),
      tasksTotal: 9,
      tasksDone: 3,
    },
    {
      id: 'p-4',
      name: 'Billing Portal',
      description: 'Self-serve invoicing and plan management.',
      status: 'completed',
      deadline: daysFromNow(-6),
      tasksTotal: 18,
      tasksDone: 18,
    },
    {
      id: 'p-5',
      name: 'Analytics Dashboard v1',
      description: 'Core metrics views for workspace leads.',
      status: 'archived',
      deadline: daysFromNow(-30),
      tasksTotal: 16,
      tasksDone: 12,
    },
    {
      id: 'p-6',
      name: 'Client Onboarding Suite',
      description: 'Guided setup flow for new workspace customers.',
      status: 'active',
      deadline: daysFromNow(21),
      tasksTotal: 11,
      tasksDone: 4,
    },
  ],
  tasks: [
    {
      id: 't-1',
      project_id: 'p-3',
      assigned_to: 'u-alice',
      name: 'Finalize hotel block for launch offsite',
      priority: 'high',
      deadline: daysFromNow(0),
      status: 'in_progress',
      labels: ['Ops'],
      estimate: 8,
      subtasks: [
        sub('s-1', 'Research hotels', true),
        sub('s-2', 'Book team travel', true),
        sub('s-3', 'Finalize hotel block for guests', false),
        sub('s-4', 'T-shirts', false),
        sub('s-5', 'Signage', false),
        sub('s-6', 'Schedule event naming brainstorm', false),
      ],
    },
    {
      id: 't-2',
      project_id: 'p-3',
      assigned_to: 'u-marcus',
      name: 'Research competitor overview and summarize key info',
      priority: 'medium',
      deadline: daysFromNow(1),
      status: 'pending',
      labels: ['Research'],
      estimate: 4,
      subtasks: [
        sub('s-7', 'Research company overview and summarize key info', true),
        sub('s-8', 'Identify key decision makers and their roles', false),
        sub('s-9', 'Find company website and social media links', false),
        sub('s-10', 'Analyze recent news or product updates', false),
        sub('s-11', 'Identify potential pain points or needs', false),
      ],
    },
    {
      id: 't-3',
      project_id: 'p-6',
      assigned_to: 'u-priya',
      name: 'Audit signup flow on staging',
      priority: 'low',
      deadline: daysFromNow(3),
      status: 'pending',
      labels: ['Ops'],
      estimate: 2,
      subtasks: [],
    },
    {
      id: 't-4',
      project_id: 'p-4',
      assigned_to: 'u-tomas',
      name: 'Design empty states for billing portal',
      priority: 'medium',
      deadline: daysFromNow(-2),
      status: 'in_progress',
      labels: ['Design'],
      estimate: 4,
      subtasks: [
        sub('s-12', 'Inventory existing empty states', true),
        sub('s-13', 'Draft empty-state copy', true),
        sub('s-14', 'Finalize illustration direction', false),
      ],
    },
    {
      id: 't-5',
      project_id: 'p-1',
      assigned_to: 'u-marcus',
      name: 'Cut hero imagery for Q3 landing',
      priority: 'high',
      deadline: daysFromNow(-6),
      status: 'completed',
      labels: ['Design', 'Marketing'],
      estimate: 8,
      subtasks: [],
    },
    {
      id: 't-6',
      project_id: 'p-2',
      assigned_to: 'u-priya',
      name: 'Ship push notification opt-in sheet',
      priority: 'medium',
      deadline: daysFromNow(9),
      status: 'pending',
      labels: [],
      estimate: 4,
      subtasks: [],
    },
    {
      id: 't-7',
      project_id: 'p-2',
      assigned_to: 'u-tomas',
      name: 'Write API docs for public webhooks',
      priority: 'low',
      deadline: null,
      status: 'pending',
      labels: ['Research'],
      estimate: null,
      subtasks: [],
    },
    {
      id: 't-8',
      project_id: 'p-1',
      assigned_to: 'u-alice',
      name: 'Quarterly security review',
      priority: 'high',
      deadline: daysFromNow(-12),
      status: 'completed',
      labels: ['Ops'],
      estimate: 4,
      subtasks: [
        sub('s-15', 'Inventory access tokens', true),
        sub('s-16', 'Rotate stale credentials', true),
        sub('s-17', 'Document incident runbook', true),
      ],
    },
    {
      id: 't-9',
      project_id: 'p-5',
      assigned_to: 'u-tomas',
      name: 'Migrate analytics events to new schema',
      priority: 'medium',
      deadline: daysFromNow(-3),
      status: 'completed',
      labels: [],
      estimate: 8,
      subtasks: [],
    },
    {
      id: 't-10',
      project_id: 'p-4',
      assigned_to: 'u-priya',
      name: 'Update invoice templates',
      priority: 'low',
      deadline: daysFromNow(5),
      status: 'pending',
      labels: ['Design'],
      estimate: 2,
      subtasks: [
        sub('s-18', 'Collect feedback from support', true),
        sub('s-19', 'Redesign template', false),
      ],
    },
  ],
};

/** Live task-status rollup — derived so every surface stays in sync. */
export function demoTaskSummary(): TaskSummary {
  const pending = demoStore.tasks.filter((t) => t.status === 'pending').length;
  const completed = demoStore.tasks.filter((t) => t.status === 'completed').length;
  return {
    pending,
    in_progress: demoStore.tasks.length - pending - completed,
    completed,
  };
}

export const demoDashboard: DashboardData = {
  workspace: 'Halcyon Labs',
  currentUser: team[0],
  metrics: {
    projects: demoStore.projects.length,
    pendingTasks: demoTaskSummary().pending,
    completedTasks: demoTaskSummary().completed,
    teamSize: team.length,
  },
  recentProjects: demoStore.projects,
  taskSummary: demoTaskSummary(),
  team,
  isDemo: true,
};
