import { useCallback, useEffect, useRef, useState } from 'react';
import '../team.css';
import type { DashboardData, Team } from '../lib/types';
import { initials, shortDate } from '../lib/format';
import { addTeamMember, createInvite, createTeam, getTeams } from '../lib/api';
import { ProjectStatusChip, RoleChip } from '../components/StatusChip';
import {
  IconArrowRight,
  IconCalendar,
  IconMail,
  IconUsers,
  IconX,
} from '../lib/icons';

interface TeamPageProps {
  data: DashboardData | null;
  query: string;
}

export function TeamPage({ data, query }: TeamPageProps) {
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [selected, setSelected] = useState<Team | null>(null);
  const [activeModal, setActiveModal] = useState<'none' | 'invite' | 'create_team'>('none');

  // Form states for Invite Modal
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'Admin' | 'Manager' | 'Employee'>('Employee');
  const [inviteTeamId, setInviteTeamId] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [inviteCopied, setInviteCopied] = useState(false);

  // Form states for Create Team Modal
  const [teamName, setTeamName] = useState('');
  const [teamDesc, setTeamDesc] = useState('');
  const [teamLeadName, setTeamLeadName] = useState('');

  const triggerRef = useRef<HTMLElement | null>(null);

  const load = useCallback(() => {
    let alive = true;
    getTeams().then((list) => {
      if (alive) setTeams(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => load(), [load]);

  // Escape closes any active modal.
  useEffect(() => {
    if (!selected && activeModal === 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeDetail();
        setActiveModal('none');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, activeModal]);

  const openDetail = (team: Team) => {
    triggerRef.current = document.activeElement as HTMLElement | null;
    setSelected(team);
  };

  const closeDetail = () => {
    setSelected(null);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;
    try {
      const res = await createInvite(inviteEmail, inviteRole, inviteTeamId || undefined);
      setInviteLink(res.invite_link);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to generate invite');
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(inviteLink);
    setInviteCopied(true);
    setTimeout(() => setInviteCopied(false), 2500);
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName) return;

    try {
      const currentUserId = data?.currentUser.id || '';
      const created = await createTeam(teamName, teamDesc, currentUserId);
      setTeams((prev) => (prev ? [created, ...prev] : [created]));
      setTeamName('');
      setTeamDesc('');
      setTeamLeadName('');
      setActiveModal('none');
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to create team');
    }
  };

  if (!teams) return <TeamSkeleton />;

  const workspace = data?.workspace ?? 'this workspace';
  const isDemo = data?.isDemo ?? true;

  const totalMembers = teams.reduce((n, t) => n + t.members.length, 0);

  const term = query.trim().toLowerCase();
  const visible = teams.filter((t) => {
    if (!term) return true;
    const haystack = [
      t.name,
      t.description,
      t.lead.name,
      t.lead.email,
      ...t.members.map((m) => `${m.name} ${m.email}`),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(term);
  });

  return (
    <section className="page" aria-labelledby="team-title">
      <header className="page-head team-head" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <p className="page-head-eyebrow">People</p>
          <h1 id="team-title">Team</h1>
          <p className="page-head-sub">
            {teams.length} team{teams.length === 1 ? '' : 's'} · {totalMembers} members across{' '}
            {workspace}. Select a team to see its lead, members, and projects.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="team-dialog-btn team-dialog-btn-secondary"
            onClick={() => {
              setSelected(null);
              setInviteLink('');
              setInviteEmail('');
              setActiveModal('invite');
            }}
          >
            + Invite Member
          </button>
          <button
            type="button"
            className="team-dialog-btn"
            onClick={() => {
              setSelected(null);
              setActiveModal('create_team');
            }}
          >
            + Create Team
          </button>
        </div>
      </header>

      {visible.length === 0 ? (
        <div className="table-empty team-empty">
          <div className="empty-state-icon">
            <IconUsers width={22} height={22} />
          </div>
          <p className="table-empty-title">{term ? 'No teams match' : 'No teams yet'}</p>
          <p className="table-empty-sub">
            {term
              ? `Nothing matches \u201c${query}\u201d. Try a different search.`
              : 'Create the first team to organize this workspace.'}
          </p>
        </div>
      ) : (
        <div className="team-bars" role="list" aria-label="Teams">
          {visible.map((t) => (
            <TeamBar key={t.id} team={t} onOpen={() => openDetail(t)} />
          ))}
        </div>
      )}

      {isDemo && (
        <p className="demo-footnote">
          Showing synthetic sample data — connect the backend to see your real workspace.
        </p>
      )}

      {selected && (
        <TeamDetail
          team={selected}
          workspaceUsers={data?.team || []}
          onClose={closeDetail}
          onReload={load}
          onInviteForTeam={(teamId) => {
            setInviteTeamId(teamId);
            setInviteLink('');
            setInviteEmail('');
            setActiveModal('invite');
          }}
        />
      )}

      {/* ── Invite Member Modal ── */}
      {activeModal === 'invite' && (
        <div className="team-dialog-overlay" onClick={() => setActiveModal('none')}>
          <div className="team-dialog-card" onClick={(e) => e.stopPropagation()}>
            <header className="team-dialog-head">
              <span className="team-dialog-title">Invite Team Member</span>
              <button
                type="button"
                className="icon-btn modal-close"
                aria-label="Close"
                onClick={() => setActiveModal('none')}
              >
                <IconX width={16} height={16} />
              </button>
            </header>

            {!inviteLink ? (
              <form className="team-dialog-form" onSubmit={handleCreateInvite}>
                <div className="team-form-field">
                  <label className="team-form-label" htmlFor="inv-email">Work Email</label>
                  <input
                    id="inv-email"
                    type="email"
                    className="team-form-input"
                    placeholder="colleague@acme.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="team-form-field">
                  <label className="team-form-label" htmlFor="inv-role">Assigned Role</label>
                  <select
                    id="inv-role"
                    className="team-form-input"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as 'Admin' | 'Manager' | 'Employee')}
                  >
                    <option value="Employee">Employee (Standard Access)</option>
                    <option value="Manager">Manager (Project Lead)</option>
                    <option value="Admin">Admin (Full Control)</option>
                  </select>
                </div>

                <div className="team-form-field">
                  <label className="team-form-label" htmlFor="inv-team">Target Team</label>
                  <select
                    id="inv-team"
                    className="team-form-input"
                    value={inviteTeamId}
                    onChange={(e) => setInviteTeamId(e.target.value)}
                  >
                    <option value="">(None - Workspace Only)</option>
                    {teams?.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="team-dialog-actions">
                  <button type="submit" className="team-dialog-btn" style={{ width: '100%' }}>
                    Generate Invite Link
                  </button>
                </div>
              </form>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <p style={{ fontSize: 13.5, color: 'var(--ink)' }}>
                  Invite generated for <strong>{inviteEmail}</strong> ({inviteRole} role).
                </p>
                <div className="team-form-field">
                  <label className="team-form-label">Unique Invite Link</label>
                  <input type="text" className="team-form-input" value={inviteLink} readOnly />
                </div>
                <div className="team-dialog-actions">
                  <button type="button" className="team-dialog-btn" onClick={handleCopyLink} style={{ flex: 1 }}>
                    {inviteCopied ? '✓ Link Copied!' : 'Copy Link'}
                  </button>
                  <button type="button" className="team-dialog-btn team-dialog-btn-secondary" onClick={() => setActiveModal('none')}>
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Create Team Modal ── */}
      {activeModal === 'create_team' && (
        <div className="team-dialog-overlay" onClick={() => setActiveModal('none')}>
          <div className="team-dialog-card" onClick={(e) => e.stopPropagation()}>
            <header className="team-dialog-head">
              <span className="team-dialog-title">Create New Team</span>
              <button
                type="button"
                className="icon-btn modal-close"
                aria-label="Close"
                onClick={() => setActiveModal('none')}
              >
                <IconX width={16} height={16} />
              </button>
            </header>

            <form className="team-dialog-form" onSubmit={handleCreateTeam}>
              <div className="team-form-field">
                <label className="team-form-label" htmlFor="tm-name">Team Name</label>
                <input
                  id="tm-name"
                  type="text"
                  className="team-form-input"
                  placeholder="e.g. Infrastructure & DevOps"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  required
                />
              </div>

              <div className="team-form-field">
                <label className="team-form-label" htmlFor="tm-desc">Description</label>
                <input
                  id="tm-desc"
                  type="text"
                  className="team-form-input"
                  placeholder="Focus area or mission"
                  value={teamDesc}
                  onChange={(e) => setTeamDesc(e.target.value)}
                />
              </div>

              <div className="team-form-field">
                <label className="team-form-label" htmlFor="tm-lead">Team Lead Name</label>
                <input
                  id="tm-lead"
                  type="text"
                  className="team-form-input"
                  placeholder="e.g. Alex Rivera"
                  value={teamLeadName}
                  onChange={(e) => setTeamLeadName(e.target.value)}
                  required
                />
              </div>

              <div className="team-dialog-actions">
                <button type="submit" className="team-dialog-btn" style={{ width: '100%' }}>
                  Create Team
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

/* ============================================================
   Team bar — one horizontal card per team: name + description,
   the lead (name + role), the lead's contact, member count.
   ============================================================ */

function TeamBar({ team, onOpen }: { team: Team; onOpen: () => void }) {
  const { lead, members } = team;
  const stack = members.slice(0, 3);
  const overflow = members.length - stack.length;

  return (
    <button type="button" className="team-bar" onClick={onOpen} role="listitem">
      <span className="team-bar-tile" aria-hidden="true">
        {initials(team.name)}
      </span>

      <span className="team-bar-id">
        <span className="team-bar-name">{team.name}</span>
        <span className="team-bar-desc">{team.description}</span>
      </span>

      <span className="team-bar-lead">
        <span className="team-bar-label">Lead</span>
        <span className="team-bar-lead-person">
          <span className="avatar avatar--sm">{initials(lead.name)}</span>
          <span className="team-bar-lead-info">
            <span className="team-bar-lead-name">{lead.name}</span>
            <span className="team-bar-lead-role">{lead.role}</span>
          </span>
        </span>
      </span>

      <span className="team-bar-contact" title={lead.email}>
        <IconMail width={14} height={14} />
        <span>{lead.email}</span>
      </span>

      <span className="team-bar-members">
        <span className="avatar-stack" aria-hidden="true">
          {stack.map((m) => (
            <span className="avatar avatar--xs avatar--stacked" key={m.id}>
              {initials(m.name)}
            </span>
          ))}
          {overflow > 0 && (
            <span className="avatar avatar--xs avatar--stacked avatar--stacked-more">
              +{overflow}
            </span>
          )}
        </span>
        <span className="team-bar-count">
          <span className="team-bar-count-num">{members.length}</span>
          <span className="team-bar-count-label">
            member{members.length === 1 ? '' : 's'}
          </span>
        </span>
      </span>

      <IconArrowRight width={17} height={17} className="team-bar-arrow" aria-hidden="true" />
    </button>
  );
}

/* ============================================================
   Team detail — glassmorphism panel over a blurred backdrop:
   lead card, quick stats, member list, and project list.
   ============================================================ */

function TeamDetail({
  team,
  workspaceUsers = [],
  onClose,
  onReload,
  onInviteForTeam,
}: {
  team: Team;
  workspaceUsers?: Member[];
  onClose: () => void;
  onReload?: () => void;
  onInviteForTeam?: (teamId: string) => void;
}) {
  const { lead, members, projects } = team;
  const [selectedUserToAdd, setSelectedUserToAdd] = useState('');
  const [adding, setAdding] = useState(false);

  const tasksTotal = projects.reduce((n, p) => n + p.tasksTotal, 0);
  const tasksDone = projects.reduce((n, p) => n + p.tasksDone, 0);

  const availableToAdd = workspaceUsers.filter(
    (wu) => !members.some((m) => m.id === wu.id || m.email === wu.email)
  );

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserToAdd) return;
    setAdding(true);
    try {
      await addTeamMember(team.id, selectedUserToAdd);
      setSelectedUserToAdd('');
      if (onReload) onReload();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to add member');
    } finally {
      setAdding(false);
    }
  };

  const stats = [
    { label: 'Members', value: members.length },
    { label: 'Projects', value: projects.length },
    { label: 'Tasks done', value: tasksTotal ? `${tasksDone}/${tasksTotal}` : '0' },
  ];

  return (
    <div className="team-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="team-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="team-modal-title"
      >
        <header className="team-modal-head">
          <span className="team-bar-tile team-bar-tile--lg" aria-hidden="true">
            {initials(team.name)}
          </span>
          <div className="team-modal-title-wrap">
            <h2 id="team-modal-title">{team.name}</h2>
            <p className="team-modal-desc">{team.description}</p>
          </div>
          <button
            type="button"
            className="icon-btn modal-close"
            aria-label="Close"
            onClick={onClose}
          >
            <IconX width={16} height={16} />
          </button>
        </header>

        <section className="team-modal-lead" aria-label="Team lead">
          <span className="avatar avatar--md">{initials(lead.name)}</span>
          <span className="team-modal-lead-info">
            <span className="team-modal-lead-name">
              {lead.name}
              <RoleChip role={lead.role} />
            </span>
            <a className="team-modal-lead-mail" href={`mailto:${lead.email}`}>
              <IconMail width={14} height={14} />
              {lead.email}
            </a>
          </span>
        </section>

        <section className="team-modal-stats" aria-label="Team summary">
          {stats.map((s) => (
            <span className="team-modal-stat" key={s.label}>
              <span className="team-modal-stat-value">{s.value}</span>
              <span className="team-modal-stat-label">{s.label}</span>
            </span>
          ))}
        </section>

        <section className="team-modal-section" aria-labelledby="team-members-title">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h3 id="team-members-title" style={{ margin: 0 }}>
              Members <span className="team-modal-section-count">{members.length}</span>
            </h3>
            {onInviteForTeam && (
              <button
                type="button"
                className="settings-btn-primary"
                style={{ fontSize: 12, padding: '5px 12px', borderRadius: 6 }}
                onClick={() => {
                  onClose();
                  onInviteForTeam(team.id);
                }}
              >
                + Invite to {team.name}
              </button>
            )}
          </div>

          {availableToAdd.length > 0 && (
            <form onSubmit={handleAddMember} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <select
                className="team-form-input"
                style={{ fontSize: 13, padding: '6px 10px', flex: 1 }}
                value={selectedUserToAdd}
                onChange={(e) => setSelectedUserToAdd(e.target.value)}
              >
                <option value="">-- Add existing workspace member to team --</option>
                {availableToAdd.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email} · {u.role})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="team-dialog-btn"
                disabled={!selectedUserToAdd || adding}
                style={{ fontSize: 13, padding: '6px 14px' }}
              >
                {adding ? 'Adding...' : 'Add Member'}
              </button>
            </form>
          )}

          <ul className="team-member-list">
            {members.map((m) => (
              <li className="team-member-row" key={m.id}>
                <span className="avatar avatar--sm">{initials(m.name)}</span>
                <span className="team-member-info">
                  <span className="team-member-name">
                    {m.name}
                    {m.id === lead.id && <span className="team-lead-tag">Lead</span>}
                  </span>
                  <span className="team-member-mail">{m.email}</span>
                </span>
                <RoleChip role={m.role} />
              </li>
            ))}
          </ul>
        </section>
        <section className="team-modal-section" aria-labelledby="team-projects-title">
          <h3 id="team-projects-title">
            Projects <span className="team-modal-section-count">{projects.length}</span>
          </h3>
          {projects.length === 0 ? (
            <p className="team-modal-empty">No projects assigned to this team yet.</p>
          ) : (
            <ul className="team-project-list">
              {projects.map((p) => {
                const pct = p.tasksTotal > 0 ? Math.round((p.tasksDone / p.tasksTotal) * 100) : 0;
                return (
                  <li className="team-project-row" key={p.id}>
                    <span className="team-project-info">
                      <span className="team-project-name">{p.name}</span>
                      <span className="team-project-desc">{p.description}</span>
                    </span>
                    <ProjectStatusChip status={p.status} />
                    <span className="team-project-meta">
                      <span className="deadline">
                        <IconCalendar width={14} height={14} />
                        <span>{shortDate(p.deadline)}</span>
                      </span>
                    </span>
                    <span className="team-project-progress">
                      <span className="progress">
                        <span className="progress-track" aria-hidden="true">
                          <span className="progress-fill" style={{ width: `${pct}%` }} />
                        </span>
                        <span className="progress-label">
                          {p.tasksDone}/{p.tasksTotal}
                        </span>
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/* ============================================================
   Loading skeleton
   ============================================================ */

function TeamSkeleton() {
  return (
    <section className="page" aria-busy="true" aria-label="Loading teams">
      <div className="page-head">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-sub" />
      </div>
      <div className="skeleton skeleton-panel" />
    </section>
  );
}
