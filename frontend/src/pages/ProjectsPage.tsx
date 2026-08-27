import { useCallback, useEffect, useRef, useState } from 'react';
import '../projects.css';
import type { DashboardData, Project, ProjectStatus, Team } from '../lib/types';
import { fromDateInput, relativeDay, shortDate, toDateInput } from '../lib/format';
import {
  createProject,
  deleteProject,
  getProjects,
  getTeams,
  updateProject,
  type ProjectInput,
} from '../lib/api';
import { ProjectStatusChip } from '../components/StatusChip';
import {
  IconCalendar,
  IconEdit,
  IconFolder,
  IconPlus,
  IconTrash,
  IconX,
} from '../lib/icons';

type Filter = 'all' | ProjectStatus;
type ModalState = { mode: 'create' } | { mode: 'edit'; project: Project } | null;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'archived', label: 'Archived' },
];

interface ProjectsPageProps {
  data: DashboardData | null;
  query: string;
  onRefresh?: () => void;
}

export function ProjectsPage({ data, query, onRefresh }: ProjectsPageProps) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [modal, setModal] = useState<ModalState>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const newButtonRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const load = useCallback(() => {
    let alive = true;
    Promise.all([getProjects(), getTeams()]).then(([pList, tList]) => {
      if (alive) {
        setProjects(pList);
        setTeams(tList);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => load(), [load]);

  // Escape closes any open dialog.
  useEffect(() => {
    if (!modal && !deleting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (modal) closeModal();
        if (deleting) setDeleting(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal, deleting]);

  const openCreate = () => {
    triggerRef.current = newButtonRef.current;
    setError(null);
    setModal({ mode: 'create' });
  };

  const openEdit = (project: Project) => {
    triggerRef.current = document.activeElement as HTMLElement | null;
    setError(null);
    setModal({ mode: 'edit', project });
  };

  const closeModal = () => {
    setModal(null);
    // Return focus to whatever opened the dialog.
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const handleSave = async (input: ProjectInput, id?: string) => {
    setBusy(true);
    setError(null);
    try {
      if (id) {
        await updateProject(id, input);
      } else {
        await createProject(input);
      }
      setProjects(await getProjects());
      onRefresh?.();
      closeModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    setError(null);
    try {
      await deleteProject(deleting.id);
      setProjects(await getProjects());
      onRefresh?.();
      setDeleting(null);
      // The trigger row is gone; land focus somewhere stable.
      requestAnimationFrame(() => newButtonRef.current?.focus());
    } catch (err) {
      // Keep the dialog open so the failure is visible, not swallowed.
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  if (!projects) return <ProjectsSkeleton />;

  const workspace = data?.workspace ?? 'this workspace';
  const isDemo = data?.isDemo ?? true;

  const counts = {
    all: projects.length,
    active: projects.filter((p) => p.status === 'active').length,
    completed: projects.filter((p) => p.status === 'completed').length,
    archived: projects.filter((p) => p.status === 'archived').length,
  };

  const term = query.trim().toLowerCase();
  const visible = projects.filter((p) => {
    if (filter !== 'all' && p.status !== filter) return false;
    if (!term) return true;
    return (
      p.name.toLowerCase().includes(term) || p.description.toLowerCase().includes(term)
    );
  });

  return (
    <section className="page" aria-labelledby="projects-title">
      <header className="page-head projects-head">
        <div>
          <p className="page-head-eyebrow">Projects</p>
          <h1 id="projects-title">Projects</h1>
          <p className="page-head-sub">
            Everything running in {workspace} — {counts.active} active,{' '}
            {counts.completed} completed.
          </p>
        </div>
        <button ref={newButtonRef} type="button" className="btn" onClick={openCreate}>
          <IconPlus width={15} height={15} />
          New project
        </button>
      </header>

      <div className="projects-toolbar">
        <div className="filter-tabs" role="group" aria-label="Filter projects by status">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className="filter-tab"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
              <span className="filter-count">{counts[f.id]}</span>
            </button>
          ))}
        </div>
        {term && (
          <span className="projects-match">
            {visible.length} match{visible.length === 1 ? '' : 'es'} &ldquo;{query}&rdquo;
          </span>
        )}
      </div>

      <section className="card card-table" aria-labelledby="projects-table-title">
        <span id="projects-table-title" className="visually-hidden">
          Projects
        </span>

        {visible.length === 0 ? (
          projects.length === 0 ? (
            <div className="table-empty">
              <div className="empty-state-icon">
                <IconFolder width={22} height={22} />
              </div>
              <p className="table-empty-title">No projects yet</p>
              <p className="table-empty-sub">
                Create the first project for this workspace to get moving.
              </p>
              <button type="button" className="btn table-empty-cta" onClick={openCreate}>
                <IconPlus width={15} height={15} />
                Create your first project
              </button>
            </div>
          ) : (
            <div className="table-empty">
              <p className="table-empty-title">No projects match</p>
              <p className="table-empty-sub">
                {term
                  ? `Nothing matches \u201c${query}\u201d in ${filter}.`
                  : `No ${filter} projects right now.`}{' '}
                Try a different filter or search.
              </p>
            </div>
          )
        ) : (
          <div className="table-wrap">
            <table className="table projects-table">
              <thead>
                <tr>
                  <th scope="col">Project</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="deadline-col">Deadline</th>
                  <th scope="col" className="progress-col">Progress</th>
                  <th scope="col" className="actions-col">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => {
                  const pct =
                    p.tasksTotal > 0 ? Math.round((p.tasksDone / p.tasksTotal) * 100) : 0;
                  return (
                    <tr key={p.id}>
                      <td>
                        <span className="project-name">{p.name}</span>
                        <span className="project-desc">{p.description}</span>
                      </td>
                      <td>
                        <ProjectStatusChip status={p.status} />
                      </td>
                      <td className="deadline-col">
                        <span className="deadline">
                          <IconCalendar width={14} height={14} />
                          <span>{shortDate(p.deadline)}</span>
                        </span>
                        <span className="deadline-relative">{relativeDay(p.deadline)}</span>
                      </td>
                      <td className="progress-col">
                        <div className="progress">
                          <div className="progress-track" aria-hidden="true">
                            <div className="progress-fill" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="progress-label">
                            {p.tasksDone}/{p.tasksTotal}
                          </span>
                        </div>
                      </td>
                      <td className="actions-col">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-btn row-action"
                            aria-label={`Edit ${p.name}`}
                            onClick={() => openEdit(p)}
                          >
                            <IconEdit width={16} height={16} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn row-action row-action--danger"
                            aria-label={`Delete ${p.name}`}
                            onClick={() => {
                              triggerRef.current = document.activeElement as HTMLElement | null;
                              setError(null);
                              setDeleting(p);
                            }}
                          >
                            <IconTrash width={16} height={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {isDemo && (
        <p className="demo-footnote">
          Showing synthetic sample data — connect the backend to see your real workspace.
        </p>
      )}

      {modal && (
        <ProjectModal
          key={modal.mode === 'edit' ? modal.project.id : 'create'}
          state={modal}
          teams={teams}
          busy={busy}
          error={error}
          onCancel={closeModal}
          onSave={handleSave}
        />
      )}

      {/* Create/edit failures surface inside ProjectModal; this banner catches
          any stray page-level error so nothing fails silently. */}
      {error && !modal && !deleting && (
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

      {deleting && (
        <DeleteModal
          project={deleting}
          busy={busy}
          error={error}
          onCancel={() => setDeleting(null)}
          onConfirm={confirmDelete}
        />
      )}
    </section>
  );
}

/* ============================================================
   Create / edit dialog
   ============================================================ */

interface ProjectModalProps {
  state: Exclude<ModalState, null>;
  teams?: Team[];
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: (input: ProjectInput, id?: string) => void;
}

function ProjectModal({ state, teams = [], busy, error, onCancel, onSave }: ProjectModalProps) {
  const editing = state.mode === 'edit' ? state.project : null;
  const [name, setName] = useState(editing?.name ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [status, setStatus] = useState<ProjectStatus>(editing?.status ?? 'active');
  const [deadline, setDeadline] = useState(toDateInput(editing?.deadline));
  const [teamId, setTeamId] = useState<string>(editing?.team_id ?? '');
  const [touched, setTouched] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setTouched(true);
      return;
    }
    onSave(
      {
        name: name.trim(),
        description: description.trim(),
        status,
        deadline: fromDateInput(deadline),
        team_id: teamId || null,
      },
      editing?.id,
    );
  };

  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-modal-title"
      >
        <header className="modal-head">
          <h2 id="project-modal-title">{editing ? 'Edit project' : 'New project'}</h2>
          <button type="button" className="icon-btn modal-close" aria-label="Close" onClick={onCancel}>
            <IconX width={16} height={16} />
          </button>
        </header>

        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="project-name">Name</label>
            <input
              id="project-name"
              type="text"
              value={name}
              placeholder="e.g. Spring Release"
              autoFocus
              aria-invalid={touched && !name.trim()}
              onChange={(e) => setName(e.target.value)}
            />
            {touched && !name.trim() && (
              <p className="field-error" role="alert">
                A project name is required.
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="project-desc">
              Description <span className="field-opt">Optional</span>
            </label>
            <textarea
              id="project-desc"
              rows={3}
              value={description}
              placeholder="What is this project about?"
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {teams.length > 0 && (
            <div className="field">
              <label htmlFor="project-team">
                Assigned Team <span className="field-opt">Optional</span>
              </label>
              <select
                id="project-team"
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
              >
                <option value="">(None - Workspace Only)</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field-row">
            <div className="field">
              <label htmlFor="project-status">Status</label>
              <select
                id="project-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              >
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="project-deadline">
                Deadline <span className="field-opt">Optional</span>
              </label>
              <input
                id="project-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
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
              {busy ? (editing ? 'Saving…' : 'Creating…') : editing ? 'Save changes' : 'Create project'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}

/* ============================================================
   Delete confirmation dialog
   ============================================================ */

function DeleteModal({
  project,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  project: Project;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div
        className="modal modal--sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-modal-title"
        aria-describedby="delete-copy"
      >
        <header className="modal-head">
          <h2 id="delete-modal-title">Delete project?</h2>
          <button type="button" className="icon-btn modal-close" aria-label="Close" onClick={onCancel}>
            <IconX width={16} height={16} />
          </button>
        </header>

        <div className="delete-copy" id="delete-copy">
          <p>
            <strong>{project.name}</strong> will be permanently removed from the workspace.
          </p>
          <p>Tasks inside it won&rsquo;t be recoverable. This can&rsquo;t be undone.</p>
        </div>

        {error && (
          <p className="modal-error delete-error" role="alert">
            {error}
          </p>
        )}

        <footer className="modal-foot">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onCancel}
            disabled={busy}
            autoFocus
          >
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={busy}>
            <IconTrash width={15} height={15} />
            {busy ? 'Deleting…' : 'Delete project'}
          </button>
        </footer>
      </div>
    </div>
  );
}

/* ============================================================
   Loading skeleton
   ============================================================ */

function ProjectsSkeleton() {
  return (
    <section className="page" aria-busy="true" aria-label="Loading projects">
      <div className="page-head projects-head">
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
