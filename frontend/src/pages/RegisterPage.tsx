import { useState } from 'react';
import { registerUser } from '../lib/api';
import { navigate } from '../lib/router';
import './auth.css';

export function RegisterPage() {
  const [companyName, setCompanyName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'Admin' | 'Manager' | 'Employee'>('Admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    setLoading(true);
    try {
      await registerUser(companyName, name, email, password);
      navigate('dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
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
            Built for<br /><span>serious teams.</span>
          </p>
          <p className="auth-panel-tagline">
            Create your workspace and invite your entire team. Every tenant's data stays completely isolated — by design, not by accident.
          </p>
          <div className="auth-panel-chips">
            <span className="auth-panel-chip">
              <span className="auth-panel-chip-dot" />
              Instant Setup
            </span>
            <span className="auth-panel-chip">
              <span className="auth-panel-chip-dot" />
              Admin Controls
            </span>
            <span className="auth-panel-chip">
              <span className="auth-panel-chip-dot" />
              Team Invite Flow
            </span>
          </div>
        </div>
      </aside>

      {/* ── Right form panel ── */}
      <div className="auth-panel-right">
        <div className="auth-card auth-card--wide">
          {/* Brand shown only on mobile when left panel is hidden */}
          <div className="auth-card-brand">
            <div className="auth-card-brand-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M3 10h14M10 3v14" stroke="#111" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </div>
            <span className="auth-card-brand-name">Cloud Workspace</span>
          </div>

          <h1 className="auth-title">Create your workspace</h1>
          <p className="auth-sub">Set up your team in seconds</p>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="auth-field">
              <label htmlFor="reg-company" className="auth-label">Company name</label>
              <input
                id="reg-company"
                type="text"
                className="auth-input"
                placeholder="Acme Inc."
                autoComplete="organization"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="reg-name" className="auth-label">Your name</label>
              <input
                id="reg-name"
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
              <label htmlFor="reg-email" className="auth-label">Work email</label>
              <input
                id="reg-email"
                type="email"
                className="auth-input"
                placeholder="jane@acme.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="reg-role" className="auth-label">Role</label>
              <select
                id="reg-role"
                className="auth-input"
                value={role}
                onChange={(e) => setRole(e.target.value as 'Admin' | 'Manager' | 'Employee')}
              >
                <option value="Admin">Admin (Workspace Owner)</option>
                <option value="Manager">Manager (Project Lead)</option>
                <option value="Employee">Employee (Team Member)</option>
              </select>
            </div>

            <div className="auth-field">
              <label htmlFor="reg-password" className="auth-label">
                Password <span className="auth-label-hint">(min. 8 characters)</span>
              </label>
              <input
                id="reg-password"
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
              id="register-submit"
              type="submit"
              className="auth-btn"
              disabled={loading}
            >
              {loading ? <span className="auth-spinner" /> : 'Create workspace'}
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
