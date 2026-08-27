import { useState } from 'react';
import { acceptInvite } from '../lib/api';
import { getInviteToken, navigate } from '../lib/router';
import './auth.css';

export function AcceptInvitePage() {
  const tokenFromUrl = getInviteToken();
  const [token, setToken] = useState(tokenFromUrl);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!token) {
      setError('Invite token is missing from the link');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    setLoading(true);
    try {
      await acceptInvite(token, name, password);
      navigate('dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to accept invite');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">

      {/* ── Left brand panel ── */}
      <aside className="auth-panel-left">
        <div className="auth-brand">
          <div className="auth-brand-icon" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
              <path d="M5 13h16M13 5v16" stroke="#111" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
          <span className="auth-brand-name">Cloud Workspace</span>
        </div>

        <div className="auth-panel-copy">
          <p className="auth-panel-headline">
            Welcome to the<br /><span>workspace team.</span>
          </p>
          <p className="auth-panel-tagline">
            Accept your invitation to collaborate on projects, track tasks, and work securely with your team.
          </p>
          <div className="auth-panel-chips">
            <span className="auth-panel-chip">
              <span className="auth-panel-chip-dot" />
              Role Assigned
            </span>
            <span className="auth-panel-chip">
              <span className="auth-panel-chip-dot" />
              Tenant Isolated
            </span>
            <span className="auth-panel-chip">
              <span className="auth-panel-chip-dot" />
              Secure Login
            </span>
          </div>
        </div>
      </aside>

      {/* ── Right form panel ── */}
      <div className="auth-panel-right">
        <div className="auth-card auth-card--wide">
          <div className="auth-card-brand">
            <div className="auth-card-brand-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M3 10h14M10 3v14" stroke="#111" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </div>
            <span className="auth-card-brand-name">Cloud Workspace</span>
          </div>

          <h1 className="auth-title">Accept Invitation</h1>
          <p className="auth-sub">Set up your credentials to join your team</p>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="auth-field">
              <label htmlFor="inv-token" className="auth-label">Invite Token</label>
              <input
                id="inv-token"
                type="text"
                className="auth-input"
                placeholder="Token from invite link"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="inv-name" className="auth-label">Your Name</label>
              <input
                id="inv-name"
                type="text"
                className="auth-input"
                placeholder="Jane Smith"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="inv-password" className="auth-label">
                Set Password <span className="auth-label-hint">(min. 8 characters)</span>
              </label>
              <input
                id="inv-password"
                type="password"
                className="auth-input"
                placeholder="••••••••"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {error && <p className="auth-error" role="alert">{error}</p>}

            <button
              id="accept-invite-submit"
              type="submit"
              className="auth-btn"
              disabled={loading || !token}
            >
              {loading ? <span className="auth-spinner" /> : 'Join Workspace'}
            </button>
          </form>

          <p className="auth-switch">
            Already have an account?{' '}
            <button
              id="goto-login"
              className="auth-link"
              onClick={() => navigate('login')}
            >
              Sign in
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
