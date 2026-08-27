import { useCallback, useEffect, useRef, useState } from 'react';
import '../tasks.css';
import type { DashboardData, Member, Priority, Project, Subtask, Task, TaskStatus } from '../lib/types';
import { daysAgo, firstName, fromDateInput, initials, relativeDay, shortDate, toDateInput } from '../lib/format';
import {
  createProject,
  createTask,
  deleteTask,
  getProjects,
  getTasks,
  updateTask,
  type TaskInput,
} from '../lib/api';
import {
  IconCalendar,
  IconCheck,
  IconChevronDown,
  IconCircle,
  IconHourglass,
  IconPlus,
  IconPriority,
  IconTag,
  IconUsers,
  IconX,
} from '../lib/icons';

type ModalState = { mode: 'create' } | { mode: 'edit'; task: Task } | null;

/* ============================================================
   Tasks page — list surface (checkboxes, due badges, delete),
   fed by the demo-data layer. The modal carries the image-3
   metadata toolbar and the image-4 subtask checklist.
   ============================================================ */

export function TasksPage({ data, query, onRefresh }: { data: DashboardData | null; query: string; onRefresh?: () => void }) {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [showCompleted, setShowCompleted] = useState(true);
  const [modal, setModal] = useState<ModalState>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const newButtonRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const load = useCallback(() => {
    let alive = true;
    getTasks().then((list) => {
      if (alive) setTasks(list);
    });
    getProjects().then((list) => {
      if (alive) setProjects(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => load(), [load]);

  // Optimistic toggle, reconciled against the store.
  const toggleDone = useCallback((task: Task) => {
    const next: TaskStatus = task.status === 'completed' ? 'pending' : 'completed';
    setTasks((prev) => prev?.map((t) => (t.id === task.id ? { ...t, status: next } : t)) ?? prev);
    updateTask(task.id, { status: next })
      .then(() => getTasks())
      .then((list) => { setTasks(list); onRefresh?.(); })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
        return getTasks().then(setTasks);
      });
  }, [onRefresh]);

  const remove = useCallback((task: Task) => {
    setTasks((prev) => prev?.filter((t) => t.id !== task.id) ?? prev);
    deleteTask(task.id)
      .then(() => getTasks())
      .then((list) => { setTasks(list); onRefresh?.(); })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
        return getTasks().then(setTasks);
      });
  }, [onRefresh]);

  const openCreate = () => {
    triggerRef.current = newButtonRef.current;
    setError(null);
    setModal({ mode: 'create' });
  };

  const openEdit = (task: Task) => {
    triggerRef.current = document.activeElement as HTMLElement | null;
    setError(null);
    setModal({ mode: 'edit', task });
  };

  const closeModal = () => {
    setModal(null);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  // Quick-create a project from inside the task modal's project picker, then
  // refresh the list so the new project is selectable immediately.
  const handleCreateProject = useCallback(async (name: string): Promise<Project> => {
    const project = await createProject({ name, description: '', status: 'active', deadline: null });
    setProjects(await getProjects());
    return project;
  }, []);

  const handleSave = async (input: TaskInput, id?: string) => {
    setBusy(true);
    setError(null);
    try {
      if (id) {
        await updateTask(id, input);
      } else {
        await createTask(input);
      }
      setTasks(await getTasks());
      onRefresh?.();
      closeModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  if (!tasks || !projects) return <TasksSkeleton />;

  const workspace = data?.workspace ?? 'this workspace';
  const team = data?.team ?? [];
  const isDemo = data?.isDemo ?? true;
  const projectName = (id: string) => projects.find((p) => p.id === id)?.name ?? 'Unknown project';

  const term = query.trim().toLowerCase();
  const matches = (t: Task) => {
    if (!term) return true;
    const assignee = team.find((m) => m.id === t.assigned_to)?.name ?? '';
    return [t.name, projectName(t.project_id), ...t.labels, assignee]
      .join(' ')
      .toLowerCase()
      .includes(term);
  };

  // Open tasks first by deadline (none last), completed at the bottom.
  const visible = tasks
    .filter(matches)
    .filter((t) => showCompleted || t.status !== 'completed')
    .sort((a, b) => {
      const aDone = a.status === 'completed' ? 1 : 0;
      const bDone = b.status === 'completed' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      const da = a.deadline ? new Date(a.deadline).getTime() : Infinity;
      const db = b.deadline ? new Date(b.deadline).getTime() : Infinity;
      return da - db;
    });

  const openCount = tasks.filter((t) => t.status !== 'completed').length;
  const doneCount = tasks.length - openCount;
  const projectCount = new Set(tasks.map((t) => t.project_id)).size;

  return (
    <section className="page" aria-labelledby="tasks-title">
      <header className="page-head tasks-head">
        <div>
          <p className="page-head-eyebrow">Tasks</p>
          <h1 id="tasks-title">Tasks</h1>
          <p className="page-head-sub">
            {openCount} open, {doneCount} completed across {projectCount} project
            {projectCount === 1 ? '' : 's'} in {workspace}.
          </p>
        </div>
        <div className="tasks-head-actions">
          <label className="switch">
            <input
              type="checkbox"
              checked={showCompleted}
              onChange={(e) => setShowCompleted(e.target.checked)}
            />
            <span className="switch-track" aria-hidden="true" />
            <span>Show completed</span>
          </label>
          <button ref={newButtonRef} type="button" className="btn" onClick={openCreate}>
            <IconPlus width={15} height={15} />
            Add task
          </button>
        </div>
      </header>

      {term && (
        <p className="tasks-match">
          {visible.length} match{visible.length === 1 ? '' : 'es'} for &ldquo;{query}&rdquo;
        </p>
      )}

      <section className="card tasks-card" aria-labelledby="tasks-list-title">
        <span id="tasks-list-title" className="visually-hidden">
          Tasks
        </span>

        {visible.length === 0 ? (
          tasks.length === 0 ? (
            <div className="table-empty">
              <div className="empty-state-icon">
                <IconCircle width={22} height={22} />
              </div>
              <p className="table-empty-title">No tasks yet</p>
              <p className="table-empty-sub">
                Create the first task to start tracking work in this workspace.
              </p>
              <button type="button" className="btn table-empty-cta" onClick={openCreate}>
                <IconPlus width={15} height={15} />
                Create your first task
              </button>
            </div>
          ) : (
            <div className="table-empty">
              <p className="table-empty-title">{term ? 'No tasks match' : 'All done'}</p>
              <p className="table-empty-sub">
                {term
                  ? `Nothing matches \u201c${query}\u201d. Try a different search.`
                  : 'Every task is complete. Nice work — or turn \u201cShow completed\u201d back on.'}
              </p>
            </div>
          )
        ) : (
          <ul className="task-list">
            {visible.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                projectName={projectName(t.project_id)}
                assignee={team.find((m) => m.id === t.assigned_to) ?? null}
                onToggle={() => toggleDone(t)}
                onOpen={() => openEdit(t)}
                onDelete={() => remove(t)}
              />
            ))}
          </ul>
        )}
      </section>

      {isDemo && (
        <p className="demo-footnote">
          Showing synthetic sample data — connect the backend to see your real workspace.
        </p>
      )}

      {error && !modal && (
        <div className="page-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="icon-btn page-error-close"
            aria-label="Dismiss"
            onClick={() => setError(null)}
          >
            <IconX width={14} height={14} />
          </button>
        </div>
      )}

      {modal && (
        <TaskModal
          key={modal.mode === 'edit' ? modal.task.id : 'create'}
          state={modal}
          projects={projects}
          team={team}
          busy={busy}
          error={error}
          onCancel={closeModal}
          onSave={handleSave}
          onCreateProject={handleCreateProject}
        />
      )}
    </section>
  );
}

/* ============================================================
   List row — checkbox, name, due badge + project + assignee
   meta, hover-revealed delete (image-5 pattern).
   ============================================================ */

function TaskRow({
  task,
  projectName,
  assignee,
  onToggle,
  onOpen,
  onDelete,
}: {
  task: Task;
  projectName: string;
  assignee: Member | null;
  onToggle: () => void;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const done = task.status === 'completed';
  const subDone = task.subtasks.filter((s) => s.done).length;

  return (
    <li className="task-row">
      <button
        type="button"
        className={`task-check${done ? ' task-check--done' : ''}`}
        aria-label={done ? `Mark \u201c${task.name}\u201d as to do` : `Mark \u201c${task.name}\u201d as done`}
        aria-pressed={done}
        onClick={onToggle}
      >
        {done && <IconCheck width={14} height={14} />}
      </button>

      <button type="button" className="task-main" onClick={onOpen}>
        <span className={`task-name${done ? ' task-name--done' : ''}`}>{task.name}</span>
        <span className="task-meta">
          <DueBadge deadline={task.deadline} done={done} />
          <span className="task-meta-sep" aria-hidden="true">
            ·
          </span>
          <span className="task-project">{projectName}</span>
          {assignee && (
            <>
              <span className="task-meta-sep" aria-hidden="true">
                ·
              </span>
              <span className="task-assignee">
                <span className="avatar avatar--mini">{initials(assignee.name)}</span>
                {firstName(assignee.name)}
              </span>
            </>
          )}
          {task.subtasks.length > 0 && (
            <>
              <span className="task-meta-sep" aria-hidden="true">
                ·
              </span>
              <span className="task-subcount">
                {subDone}/{task.subtasks.length} subtasks
              </span>
            </>
          )}
        </span>
      </button>

      <button
        type="button"
        className="icon-btn task-row-del"
        aria-label={`Delete ${task.name}`}
        title="Delete task"
        onClick={onDelete}
      >
        <IconX width={15} height={15} />
      </button>
    </li>
  );
}

/** Relative due chip: Today/Tomorrow/In N days for open tasks, N days ago for done. */
function DueBadge({ deadline, done }: { deadline: string | null; done: boolean }) {
  if (!deadline) return null;
  const label = done ? daysAgo(deadline) : relativeDay(deadline);
  const tone = done ? 'due-badge--done' : dueTone(deadline);
  return <span className={`due-badge ${tone}`}>{label}</span>;
}

function dueTone(iso: string): string {
  const days = Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (days < 0) return 'due-badge--overdue';
  if (days <= 1) return 'due-badge--soon';
  return 'due-badge--later';
}

/* ============================================================
   Task modal — name + project, the metadata toolbar (image 3),
   and the subtask checklist (image 4).
   ============================================================ */

type PopId = 'assignee' | 'due' | 'estimate' | 'label' | null;

const STATUS_ORDER: TaskStatus[] = ['pending', 'in_progress', 'completed'];
const STATUS_LABEL: Record<TaskStatus, string> = {
  pending: 'To do',
  in_progress: 'In progress',
  completed: 'Done',
};
const PRIORITY_ORDER: (Priority | null)[] = [null, 'low', 'medium', 'high'];
const PRIORITY_LABEL: Record<Priority, string> = { low: 'Low', medium: 'Medium', high: 'High' };
const PRESET_LABELS = ['Design', 'Research', 'Marketing', 'Ops'];
const ESTIMATES = [1, 2, 4, 8];

function TaskModal({
  state,
  projects,
  team,
  busy,
  error,
  onCancel,
  onSave,
  onCreateProject,
}: {
  state: Exclude<ModalState, null>;
  projects: Project[];
  team: Member[];
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: (input: TaskInput, id?: string) => void;
  onCreateProject: (name: string) => Promise<Project>;
}) {
  const editing = state.mode === 'edit' ? state.task : null;
  const [name, setName] = useState(editing?.name ?? '');
  const [projectId, setProjectId] = useState(editing?.project_id ?? projects[0]?.id ?? '');
  const [assignee, setAssignee] = useState<string | null>(editing?.assigned_to ?? null);
  const [priority, setPriority] = useState<Priority | null>(editing?.priority ?? null);
  const [deadline, setDeadline] = useState(toDateInput(editing?.deadline));
  const [status, setStatus] = useState<TaskStatus>(editing?.status ?? 'pending');
  const [estimate, setEstimate] = useState<number | null>(editing?.estimate ?? null);
  const [labels, setLabels] = useState<string[]>(editing?.labels ?? []);
  const [subtasks, setSubtasks] = useState<Subtask[]>(editing?.subtasks ?? []);
  const [newSub, setNewSub] = useState('');
  const [touched, setTouched] = useState(false);
  const [openPop, setOpenPop] = useState<PopId>(null);
  const [projectOpen, setProjectOpen] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [projectBusy, setProjectBusy] = useState(false);
  const [projectError, setProjectError] = useState<string | null>(null);
  const subInputRef = useRef<HTMLInputElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const projectRef = useRef<HTMLDivElement>(null);

  // Escape closes a popover first, then the project picker, then the dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (openPop) setOpenPop(null);
      else if (projectOpen) setProjectOpen(false);
      else onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openPop, projectOpen, onCancel]);

  // Outside click closes the open toolbar popover or the project picker.
  useEffect(() => {
    if (!openPop && !projectOpen) return;
    const onDown = (e: MouseEvent) => {
      if (openPop && toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenPop(null);
      }
      if (projectOpen && projectRef.current && !projectRef.current.contains(e.target as Node)) {
        setProjectOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [openPop, projectOpen]);

  const assigneeName = (id: string) => team.find((m) => m.id === id)?.name ?? 'Unassigned';

  const cycleStatus = () =>
    setStatus((s) => STATUS_ORDER[(STATUS_ORDER.indexOf(s) + 1) % STATUS_ORDER.length]);

  const cyclePriority = () =>
    setPriority((p) => PRIORITY_ORDER[(PRIORITY_ORDER.indexOf(p) + 1) % PRIORITY_ORDER.length]);

  const toggleSub = (id: string) =>
    setSubtasks((prev) => prev.map((s) => (s.id === id ? { ...s, done: !s.done } : s)));

  const addSub = () => {
    const title = newSub.trim();
    if (!title) return;
    setSubtasks((prev) => [...prev, { id: `s-${crypto.randomUUID().slice(0, 8)}`, title, done: false }]);
    setNewSub('');
    requestAnimationFrame(() => subInputRef.current?.focus());
  };

  const removeSub = (id: string) => setSubtasks((prev) => prev.filter((s) => s.id !== id));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setTouched(true);
      return;
    }
    onSave(
      {
        name: name.trim(),
        project_id: projectId,
        assigned_to: assignee,
        priority: priority ?? 'medium',
        deadline: fromDateInput(deadline),
        status,
        subtasks,
        labels,
        estimate,
      },
      editing?.id,
    );
  };

  const subDone = subtasks.filter((s) => s.done).length;
  const selectedProject = projects.find((p) => p.id === projectId);

  const createNewProject = async () => {
    const name = newProjectName.trim();
    if (!name || projectBusy) return;
    setProjectBusy(true);
    setProjectError(null);
    try {
      const project = await onCreateProject(name);
      setProjectId(project.id);
      setCreatingNew(false);
      setNewProjectName('');
      setProjectOpen(false);
    } catch (err) {
      setProjectError(err instanceof Error ? err.message : 'Could not create the project.');
    } finally {
      setProjectBusy(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !openPop && !projectOpen) onCancel();
      }}
    >
      <div
        className="modal task-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-modal-title"
      >
        <header className="modal-head">
          <h2 id="task-modal-title">{editing ? 'Edit task' : 'New task'}</h2>
          <button type="button" className="icon-btn modal-close" aria-label="Close" onClick={onCancel}>
            <IconX width={16} height={16} />
          </button>
        </header>

        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="task-name">Name</label>
            <input
              id="task-name"
              type="text"
              value={name}
              placeholder="e.g. Write launch announcement"
              autoFocus
              aria-invalid={touched && !name.trim()}
              onChange={(e) => setName(e.target.value)}
            />
            {touched && !name.trim() && (
              <p className="field-error" role="alert">
                A task name is required.
              </p>
            )}
          </div>

          <div className="field">
            <label id="task-project-label" htmlFor="task-project">
              Project
            </label>
            <div className="project-picker" ref={projectRef}>
              <button
                type="button"
                id="task-project"
                className="project-picker-trigger"
                aria-labelledby="task-project-label"
                aria-haspopup="listbox"
                aria-expanded={projectOpen}
                onClick={() => setProjectOpen((v) => !v)}
              >
                <span className="project-picker-value">
                  {selectedProject?.name ?? 'Select a project'}
                </span>
                <IconChevronDown width={15} height={15} className="project-picker-caret" />
              </button>

              {projectOpen && (
                <div className="project-picker-pop" role="listbox" aria-label="Project">
                  <div className="project-picker-list">
                    {projects.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        role="option"
                        aria-selected={projectId === p.id}
                        className={`project-picker-item${projectId === p.id ? ' project-picker-item--on' : ''}`}
                        onClick={() => {
                          setProjectId(p.id);
                          setProjectOpen(false);
                        }}
                      >
                        <span className="project-picker-check" aria-hidden="true">
                          {projectId === p.id && <IconCheck width={12} height={12} />}
                        </span>
                        <span className="project-picker-name">{p.name}</span>
                        <span className="project-picker-status">{p.status}</span>
                      </button>
                    ))}
                  </div>

                  <div className="project-picker-new">
                    {creatingNew ? (
                      <div className="project-picker-new-form">
                        <input
                          autoFocus
                          type="text"
                          value={newProjectName}
                          placeholder="e.g. Spring Release"
                          aria-label="New project name"
                          aria-invalid={!!projectError}
                          onChange={(e) => setNewProjectName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void createNewProject();
                            }
                            if (e.key === 'Escape') {
                              setCreatingNew(false);
                              setNewProjectName('');
                              setProjectError(null);
                            }
                          }}
                        />
                        {projectError && (
                          <p className="project-picker-error" role="alert">
                            {projectError}
                          </p>
                        )}
                        <div className="project-picker-new-actions">
                          <button
                            type="button"
                            className="btn btn--sm"
                            disabled={!newProjectName.trim() || projectBusy}
                            onClick={() => void createNewProject()}
                          >
                            {projectBusy ? 'Creating…' : 'Create'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn--sm"
                            disabled={projectBusy}
                            onClick={() => {
                              setCreatingNew(false);
                              setNewProjectName('');
                              setProjectError(null);
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="project-picker-new-btn"
                        onClick={() => setCreatingNew(true)}
                      >
                        <IconPlus width={14} height={14} />
                        New project
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ---- Metadata toolbar (image 3) ---- */}
          <div className="task-toolbar" ref={toolbarRef}>
            <div className="task-tool-item">
              <button
                type="button"
                className="task-tool-chip"
                onClick={cycleStatus}
                aria-label={`Status: ${STATUS_LABEL[status]} — click to change`}
              >
                <span className={`task-status-dot task-status-dot--${status}`} aria-hidden="true">
                  {status === 'completed' && <IconCheck width={10} height={10} />}
                </span>
                {STATUS_LABEL[status]}
              </button>
            </div>

            <div className="task-tool-item">
              <button
                type="button"
                className={`task-tool-chip${assignee ? ' task-tool-chip--set' : ''}`}
                aria-expanded={openPop === 'assignee'}
                onClick={() => setOpenPop((p) => (p === 'assignee' ? null : 'assignee'))}
              >
                {assignee ? (
                  <span className="avatar avatar--xs">{initials(assigneeName(assignee))}</span>
                ) : (
                  <IconUsers width={15} height={15} />
                )}
                {assignee ? firstName(assigneeName(assignee)) : 'Assignee'}
              </button>
              {openPop === 'assignee' && (
                <div className="task-pop" role="listbox" aria-label="Assign to">
                  <p className="task-pop-head">Assign to</p>
                  <button
                    type="button"
                    className={`task-pop-item${assignee === null ? ' task-pop-item--on' : ''}`}
                    role="option"
                    aria-selected={assignee === null}
                    onClick={() => {
                      setAssignee(null);
                      setOpenPop(null);
                    }}
                  >
                    <span className="avatar avatar--xs avatar--unset">
                      <IconX width={11} height={11} />
                    </span>
                    Unassigned
                  </button>
                  {team.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`task-pop-item${assignee === m.id ? ' task-pop-item--on' : ''}`}
                      role="option"
                      aria-selected={assignee === m.id}
                      onClick={() => {
                        setAssignee(m.id);
                        setOpenPop(null);
                      }}
                    >
                      <span className="avatar avatar--xs">{initials(m.name)}</span>
                      <span className="task-pop-name">{m.name}</span>
                      <span className="task-pop-role">{m.role}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="task-tool-item">
              <button
                type="button"
                className={`task-tool-chip${priority ? ` task-tool-chip--set task-tool-chip--pri-${priority}` : ''}`}
                onClick={cyclePriority}
                aria-label={`Priority: ${priority ? PRIORITY_LABEL[priority] : 'unset'} — click to change`}
              >
                <IconPriority
                  width={15}
                  height={15}
                  className={priority ? `task-priority-icon task-priority-icon--${priority}` : undefined}
                />
                {priority ? PRIORITY_LABEL[priority] : 'Priority'}
              </button>
            </div>

            <div className="task-tool-item">
              <button
                type="button"
                className={`task-tool-chip${deadline ? ' task-tool-chip--set' : ''}`}
                aria-expanded={openPop === 'due'}
                onClick={() => setOpenPop((p) => (p === 'due' ? null : 'due'))}
              >
                <IconCalendar width={15} height={15} />
                {deadline ? shortDate(fromDateInput(deadline)) : 'Due date'}
              </button>
              {openPop === 'due' && (
                <div className="task-pop" role="dialog" aria-label="Set due date">
                  <p className="task-pop-head">Due date</p>
                  <input
                    type="date"
                    className="task-date-input"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                  />
                  <div className="task-pop-foot">
                    <button
                      type="button"
                      className="btn btn-ghost btn--sm"
                      disabled={!deadline}
                      onClick={() => {
                        setDeadline('');
                        setOpenPop(null);
                      }}
                    >
                      Clear
                    </button>
                    <button type="button" className="btn btn--sm" onClick={() => setOpenPop(null)}>
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="task-tool-item">
              <button
                type="button"
                className={`task-tool-chip${estimate !== null ? ' task-tool-chip--set' : ''}`}
                aria-expanded={openPop === 'estimate'}
                onClick={() => setOpenPop((p) => (p === 'estimate' ? null : 'estimate'))}
              >
                <IconHourglass width={15} height={15} />
                {estimate !== null ? `${estimate}h` : 'Estimate'}
              </button>
              {openPop === 'estimate' && (
                <div className="task-pop" role="listbox" aria-label="Set estimate">
                  <p className="task-pop-head">Estimate</p>
                  <div className="task-estimate-grid">
                    {ESTIMATES.map((h) => (
                      <button
                        key={h}
                        type="button"
                        className={`task-estimate-opt${estimate === h ? ' task-estimate-opt--on' : ''}`}
                        aria-pressed={estimate === h}
                        onClick={() => {
                          setEstimate(h);
                          setOpenPop(null);
                        }}
                      >
                        {h}h
                      </button>
                    ))}
                  </div>
                  <div className="task-pop-foot">
                    <button
                      type="button"
                      className="btn btn-ghost btn--sm"
                      disabled={estimate === null}
                      onClick={() => {
                        setEstimate(null);
                        setOpenPop(null);
                      }}
                    >
                      Clear
                    </button>
                    <button type="button" className="btn btn--sm" onClick={() => setOpenPop(null)}>
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="task-tool-item">
              <button
                type="button"
                className={`task-tool-chip${labels.length ? ' task-tool-chip--set' : ''}`}
                aria-expanded={openPop === 'label'}
                onClick={() => setOpenPop((p) => (p === 'label' ? null : 'label'))}
              >
                <IconTag width={15} height={15} />
                {labels.length ? labels.join(', ') : 'Label'}
              </button>
              {openPop === 'label' && (
                <div className="task-pop" role="group" aria-label="Set labels">
                  <p className="task-pop-head">Labels</p>
                  <div className="task-label-grid">
                    {PRESET_LABELS.map((l) => {
                      const on = labels.includes(l);
                      return (
                        <button
                          key={l}
                          type="button"
                          className={`label-opt${on ? ' label-opt--on' : ''}`}
                          aria-pressed={on}
                          onClick={() =>
                            setLabels((prev) => (on ? prev.filter((x) => x !== l) : [...prev, l]))
                          }
                        >
                          <span className="label-opt-dot" aria-hidden="true" />
                          {l}
                          {on && <IconCheck width={12} height={12} />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="task-tool-item">
              <button
                type="button"
                className="task-tool-chip"
                onClick={() => subInputRef.current?.focus()}
              >
                <IconCircle width={15} height={15} />
                Subtask
              </button>
            </div>
          </div>

          {/* ---- Subtask checklist (image 4) ---- */}
          <div className="task-sub-block">
            {subtasks.length > 0 && (
              <div className="task-subtasks">
                <div className="task-subtasks-head">
                  <span>Subtasks</span>
                  <span className="task-subtasks-count">
                    {subDone} of {subtasks.length} done
                  </span>
                </div>
                <ul className="task-sub-list">
                  {subtasks.map((s) => (
                    <li key={s.id} className={`task-sub${s.done ? ' task-sub--done' : ''}`}>
                      <button
                        type="button"
                        className="task-sub-toggle"
                        aria-label={`Mark \u201c${s.title}\u201d ${s.done ? 'incomplete' : 'done'}`}
                        aria-pressed={s.done}
                        onClick={() => toggleSub(s.id)}
                      >
                        <span className="task-sub-check" aria-hidden="true">
                          {s.done && <IconCheck width={11} height={11} />}
                        </span>
                        <span className="task-sub-title">{s.title}</span>
                      </button>
                      <button
                        type="button"
                        className="icon-btn task-sub-del"
                        aria-label={`Remove ${s.title}`}
                        onClick={() => removeSub(s.id)}
                      >
                        <IconX width={13} height={13} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="task-sub-add">
              <IconPlus width={14} height={14} className="task-sub-add-icon" />
              <input
                ref={subInputRef}
                type="text"
                value={newSub}
                placeholder="Add a subtask…"
                aria-label="Add a subtask"
                onChange={(e) => setNewSub(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSub();
                  }
                }}
              />
              {newSub.trim() && (
                <button type="button" className="btn btn--sm" onClick={addSub}>
                  Add
                </button>
              )}
            </div>
          </div>

          {error && (
            <p className="modal-error" role="alert">
              {error}
            </p>
          )}

          <footer className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn" disabled={busy}>
              {busy ? (editing ? 'Saving…' : 'Creating…') : editing ? 'Save changes' : 'Create task'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}

/* ============================================================
   Loading skeleton
   ============================================================ */

function TasksSkeleton() {
  return (
    <section className="page" aria-busy="true" aria-label="Loading tasks">
      <div className="page-head tasks-head">
        <div>
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-sub" />
        </div>
        <div className="skeleton skeleton-btn" />
      </div>
      <div className="skeleton skeleton-panel" />
    </section>
  );
}
