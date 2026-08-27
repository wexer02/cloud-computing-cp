import { lazy, Suspense, useState } from 'react';
import { loginUser } from '../lib/api';
import { navigate } from '../lib/router';
import './auth.css';

const AmbientBackground = lazy(() =>
  import('../components/AmbientBackground').then((m) => ({ default: m.AmbientBackground }))
);

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await loginUser(email, password);
      navigate('dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      {/* ── Left brand panel ── */}
      <aside className="auth-panel-left">
        <Suspense fallback={null}>
          <AmbientBackground />
        </Suspense>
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
            Your team's<br /><span>command center.</span>
          </p>
          <p className="auth-panel-tagline">
            Projects, tasks, and team management — all in one multi-tenant workspace with strict data isolation.
          </p>
          <div className="auth-panel-chips">
            <span className="auth-panel-chip">
              <span className="auth-panel-chip-dot" />
              Row-Level Security
            </span>
            <span className="auth-panel-chip">
              <span className="auth-panel-chip-dot" />
              Multi-Tenant
            </span>
            <span className="auth-panel-chip">
              <span className="auth-panel-chip-dot" />
              Role Enforcement
            </span>
          </div>
        </div>
      </aside>

      {/* ── Right form panel ── */}
      <div className="auth-panel-right">
        <div className="auth-card">
          {/* Brand shown only on mobile when left panel is hidden */}
          <div className="auth-card-brand">
            <div className="auth-card-brand-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M3 10h14M10 3v14" stroke="#111" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </div>
            <span className="auth-card-brand-name">Cloud Workspace</span>
          </div>

          <h1 className="auth-title">Welcome back</h1>
          <p className="auth-sub">Sign in to your workspace</p>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="auth-field">
              <label htmlFor="login-email" className="auth-label">Email</label>
              <input
                id="login-email"
                type="email"
                className="auth-input"
                placeholder="you@company.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="login-password" className="auth-label">Password</label>
              <input
                id="login-password"
                type="password"
                className="auth-input"
                placeholder="••••••••"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {error && <p className="auth-error" role="alert">{error}</p>}

            <button
              id="login-submit"
              type="submit"
              className="auth-btn"
              disabled={loading}
            >
              {loading ? <span className="auth-spinner" /> : 'Sign in'}
            </button>
          </form>

          <p className="auth-switch">
            Don't have an account?{' '}
            <button
              id="goto-register"
              className="auth-link"
              onClick={() => navigate('register')}
            >
              Create workspace
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
