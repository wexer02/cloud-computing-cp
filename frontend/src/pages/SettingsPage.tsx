import { useState } from 'react';
import '../settings.css';
import type { DashboardData, Role } from '../lib/types';
import { getStoredUser, updateProfile, updatePassword, updateTenantName } from '../lib/api';
import { RoleChip } from '../components/StatusChip';
import {
  IconCheck,
  IconFolder,
  IconSettings,
  IconUsers,
} from '../lib/icons';

interface SettingsPageProps {
  data: DashboardData | null;
  onRefresh?: () => void;
}

type SettingsTab = 'general' | 'account' | 'security';

export function SettingsPage({ data, onRefresh }: SettingsPageProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');

  // Read authenticated user info or demo defaults
  const storedUser = getStoredUser();
  const currentUser = data?.currentUser ?? {
    id: storedUser?.id ?? 'demo-user',
    name: storedUser?.name ?? 'Admin User',
    email: storedUser?.email ?? 'admin@acme.com',
    role: storedUser?.role ?? 'Admin',
  };

  const userRole: Role = (currentUser.role as Role) || 'Admin';

  const workspaceName = data?.workspace ?? 'Acme Corp Workspace';
  const isDemo = data?.isDemo ?? true;
  const tenantId = storedUser?.tenant_id ?? (isDemo ? 'demo-tenant-uuid-1049-acme' : 'active-tenant-uuid');

  // Form states for general settings
  const [nameInput, setNameInput] = useState(workspaceName);
  const [generalBusy, setGeneralBusy] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [generalToast, setGeneralToast] = useState('');

  // Form states for profile / security settings
  const [userName, setUserName] = useState(currentUser.name);
  const [userEmail] = useState(currentUser.email);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileToast, setProfileToast] = useState('');

  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passBusy, setPassBusy] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [passToast, setPassToast] = useState('');

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralBusy(true);
    setGeneralError(null);
    try {
      await updateTenantName(nameInput);
      onRefresh?.();
      setGeneralToast('Workspace name updated successfully!');
      setTimeout(() => setGeneralToast(''), 3000);
    } catch (err) {
      setGeneralError(err instanceof Error ? err.message : 'Failed to update workspace name.');
    } finally {
      setGeneralBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileBusy(true);
    setProfileError(null);
    try {
      await updateProfile(userName);
      onRefresh?.(); // re-fetch dashboard so sidebar greeting refreshes
      setProfileToast('Profile updated successfully!');
      setTimeout(() => setProfileToast(''), 3000);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setProfileBusy(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPass || !newPass) return;
    setPassBusy(true);
    setPassError(null);
    try {
      await updatePassword(currentPass, newPass);
      setPassToast('Password updated successfully!');
      setCurrentPass('');
      setNewPass('');
      setTimeout(() => setPassToast(''), 3000);
    } catch (err) {
      setPassError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setPassBusy(false);
    }
  };

  return (
    <section className="page" aria-labelledby="page-title">
      <header className="page-head">
        <p className="page-head-eyebrow">Workspace Settings · Security & Preferences</p>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <h1 id="page-title">Settings</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="security-status-badge active">
              <IconCheck width={14} height={14} /> RLS Active
            </span>
            <RoleChip role={userRole} />
          </div>
        </div>
        <p className="page-head-sub">
          Manage tenant configuration, user profile credentials, role permissions, and database isolation standards.
        </p>
      </header>

      {/* Navigation tabs matching app aesthetic */}
      <nav className="settings-tabs" aria-label="Settings sections">
        <button
          type="button"
          className="settings-tab"
          data-active={activeTab === 'general'}
          onClick={() => setActiveTab('general')}
        >
          <IconFolder width={16} height={16} />
          General & Workspace
        </button>
        <button
          type="button"
          className="settings-tab"
          data-active={activeTab === 'account'}
          onClick={() => setActiveTab('account')}
        >
          <IconUsers width={16} height={16} />
          Account & Profile
        </button>
        <button
          type="button"
          className="settings-tab"
          data-active={activeTab === 'security'}
          onClick={() => setActiveTab('security')}
        >
          <IconSettings width={16} height={16} />
          Tenant Security Audit
        </button>
      </nav>

      {/* Tab Content 1: General & Workspace */}
      {activeTab === 'general' && (
        <div className="settings-grid">
          <div className="settings-single-col">
            <div className="settings-card">
              <div className="settings-card-head">
                <h2 className="settings-card-title">Workspace Configuration</h2>
                <p className="settings-card-desc">
                  Update primary organization metadata and view tenant isolation credentials.
                </p>
              </div>

              <form className="settings-form" onSubmit={handleSaveGeneral}>
                <div className="settings-field">
                  <label className="settings-label" htmlFor="ws-name">Workspace Name</label>
                  <input
                    id="ws-name"
                    type="text"
                    className="settings-input"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    required
                  />
                </div>

                <div className="settings-field">
                  <label className="settings-label" htmlFor="ws-tenant-id">Tenant ID (Immutable UUID)</label>
                  <input
                    id="ws-tenant-id"
                    type="text"
                    className="settings-input"
                    value={tenantId}
                    readOnly
                  />
                </div>

                <div className="settings-actions">
                  <button type="submit" className="settings-btn-primary" disabled={generalBusy || !nameInput.trim() || userRole !== 'Admin'}>
                    {generalBusy ? 'Saving…' : 'Save Changes'}
                  </button>
                  {generalToast && <span className="settings-toast"><IconCheck width={14} height={14} /> {generalToast}</span>}
                  {generalError && <span className="settings-toast" style={{ color: 'var(--warn)' }}>{generalError}</span>}
                </div>
              </form>
            </div>
          </div>

          <div className="settings-single-col">
            <div className="settings-card">
              <div className="settings-card-head">
                <h2 className="settings-card-title">Workspace Overview</h2>
                <p className="settings-card-desc">Summary of active resources under this tenant.</p>
              </div>

              <div className="settings-kv-list">
                <div className="settings-kv-item">
                  <span className="settings-kv-key">Mode</span>
                  <span className="settings-kv-val" style={{ color: isDemo ? 'var(--warn)' : 'var(--accent-deep)' }}>
                    {isDemo ? 'Demo Mode' : 'Authenticated Backend'}
                  </span>
                </div>
                <div className="settings-kv-item">
                  <span className="settings-kv-key">Total Projects</span>
                  <span className="settings-kv-val">{data?.metrics.projects ?? 0}</span>
                </div>
                <div className="settings-kv-item">
                  <span className="settings-kv-key">Pending Tasks</span>
                  <span className="settings-kv-val">{data?.metrics.pendingTasks ?? 0}</span>
                </div>
                <div className="settings-kv-item">
                  <span className="settings-kv-key">Team Size</span>
                  <span className="settings-kv-val">{data?.metrics.teamSize ?? 1} members</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab Content 2: Account & Profile */}
      {activeTab === 'account' && (
        <div className="settings-grid">
          <div className="settings-single-col">
            <div className="settings-card">
              <div className="settings-card-head">
                <h2 className="settings-card-title">User Profile</h2>
                <p className="settings-card-desc">Manage your identity and authentication details.</p>
              </div>

              <form className="settings-form" onSubmit={handleSaveProfile}>
                <div className="settings-row">
                  <div className="settings-field">
                    <label className="settings-label" htmlFor="user-name">Full Name</label>
                    <input
                      id="user-name"
                      type="text"
                      className="settings-input"
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                    />
                  </div>
                  <div className="settings-field">
                    <label className="settings-label" htmlFor="user-email">Email Address</label>
                    <input
                      id="user-email"
                      type="email"
                      className="settings-input"
                      value={userEmail}
                      readOnly
                    />
                  </div>
                </div>

                <div className="settings-field">
                  <label className="settings-label">Assigned Role</label>
                  <div style={{ marginTop: 4 }}>
                    <RoleChip role={userRole} />
                  </div>
                </div>

                <div className="settings-actions">
                  <button type="submit" className="settings-btn-primary" disabled={profileBusy || !userName.trim()}>
                    {profileBusy ? 'Saving…' : 'Save Profile'}
                  </button>
                  {profileToast && <span className="settings-toast"><IconCheck width={14} height={14} /> {profileToast}</span>}
                  {profileError && <span className="settings-toast" style={{ color: 'var(--warn)' }}>{profileError}</span>}
                </div>
              </form>
            </div>

            <div className="settings-card">
              <div className="settings-card-head">
                <h2 className="settings-card-title">Security & Password</h2>
                <p className="settings-card-desc">Update your password (hashed securely via bcrypt).</p>
              </div>

              <form className="settings-form" onSubmit={handleSavePassword}>
                <div className="settings-row">
                  <div className="settings-field">
                    <label className="settings-label" htmlFor="curr-pass">Current Password</label>
                    <input
                      id="curr-pass"
                      type="password"
                      className="settings-input"
                      placeholder="••••••••"
                      value={currentPass}
                      onChange={(e) => setCurrentPass(e.target.value)}
                    />
                  </div>
                  <div className="settings-field">
                    <label className="settings-label" htmlFor="new-pass">New Password</label>
                    <input
                      id="new-pass"
                      type="password"
                      className="settings-input"
                      placeholder="At least 8 characters"
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                    />
                  </div>
                </div>

                <div className="settings-actions">
                  <button type="submit" className="settings-btn-primary" disabled={passBusy || !currentPass || !newPass}>
                    {passBusy ? 'Updating…' : 'Update Password'}
                  </button>
                  {passToast && <span className="settings-toast"><IconCheck width={14} height={14} /> {passToast}</span>}
                  {passError && <span className="settings-toast" style={{ color: 'var(--warn)' }}>{passError}</span>}
                </div>
              </form>
            </div>
          </div>

          <div className="settings-single-col">
            <div className="settings-card">
              <div className="settings-card-head">
                <h2 className="settings-card-title">Session Metadata</h2>
                <p className="settings-card-desc">Verified JWT session details.</p>
              </div>

              <div className="settings-kv-list">
                <div className="settings-kv-item">
                  <span className="settings-kv-key">Role Claim</span>
                  <span className="settings-kv-val">{currentUser.role}</span>
                </div>
                <div className="settings-kv-item">
                  <span className="settings-kv-key">Auth Source</span>
                  <span className="settings-kv-val">Signed JWT</span>
                </div>
                <div className="settings-kv-item">
                  <span className="settings-kv-key">Token Expiry</span>
                  <span className="settings-kv-val">24 Hours</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab Content 3: Tenant Security Audit */}
      {activeTab === 'security' && (
        <div className="settings-grid">
          <div className="settings-single-col">
            <div className="settings-card">
              <div className="settings-card-head">
                <h2 className="settings-card-title">Database Row-Level Security (RLS) Status</h2>
                <p className="settings-card-desc">
                  Compliance and tenant isolation integrity specs derived from AGENTS.md rules.
                </p>
              </div>

              <div className="security-checklist">
                <div className="security-check-item">
                  <div className="security-check-icon"><IconCheck width={14} height={14} /></div>
                  <div className="security-check-text">
                    <span className="security-check-title">FORCE ROW LEVEL SECURITY</span>
                    <span className="security-check-desc">
                      Every tenant-scoped table (tenants, users, projects, tasks, teams, invites) enforces RLS explicitly.
                    </span>
                  </div>
                </div>

                <div className="security-check-item">
                  <div className="security-check-icon"><IconCheck width={14} height={14} /></div>
                  <div className="security-check-text">
                    <span className="security-check-title">Restricted DB Role (app_user)</span>
                    <span className="security-check-desc">
                      The backend pool connects as app_user (NOSUPERUSER NOBYPASSRLS) preventing superuser RLS bypass.
                    </span>
                  </div>
                </div>

                <div className="security-check-item">
                  <div className="security-check-icon"><IconCheck width={14} height={14} /></div>
                  <div className="security-check-text">
                    <span className="security-check-title">Atomic Transaction Context</span>
                    <span className="security-check-desc">
                      Requests set SET LOCAL app.current_tenant inside transaction boundaries without pool leakage.
                    </span>
                  </div>
                </div>

                <div className="security-check-item">
                  <div className="security-check-icon"><IconCheck width={14} height={14} /></div>
                  <div className="security-check-text">
                    <span className="security-check-title">Hashed Passwords & Invite Tokens</span>
                    <span className="security-check-desc">
                      No raw passwords or invite tokens are logged, stored, or transmitted in plaintext.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="settings-single-col">
            <div className="settings-card">
              <div className="settings-card-head">
                <h2 className="settings-card-title">Server-Side Role Matrix</h2>
                <p className="settings-card-desc">Privilege hierarchy enforced by backend API middleware.</p>
              </div>

              <table className="matrix-table">
                <thead>
                  <tr>
                    <th>Capability</th>
                    <th>Admin</th>
                    <th>Manager</th>
                    <th>Employee</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>View Projects & Tasks</td>
                    <td>✓</td>
                    <td>✓</td>
                    <td>✓</td>
                  </tr>
                  <tr>
                    <td>Create & Edit Tasks</td>
                    <td>✓</td>
                    <td>✓</td>
                    <td>✓</td>
                  </tr>
                  <tr>
                    <td>Delete Projects</td>
                    <td>✓</td>
                    <td>✓</td>
                    <td>—</td>
                  </tr>
                  <tr>
                    <td>Invite Workspace Users</td>
                    <td>✓</td>
                    <td>—</td>
                    <td>—</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
