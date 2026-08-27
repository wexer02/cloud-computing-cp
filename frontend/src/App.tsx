import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import './App.css';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DashboardPage } from './pages/DashboardPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { TasksPage } from './pages/TasksPage';
import { TeamPage } from './pages/TeamPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { AcceptInvitePage } from './pages/AcceptInvitePage';
import { SettingsPage } from './pages/SettingsPage';
import { getDashboard, isLoggedIn, logoutUser } from './lib/api';
import { useHashRoute, navigate } from './lib/router';
import type { DashboardData } from './lib/types';
// The three.js orb is decorative; loads lazily so it never blocks first paint.
const AmbientBackground = lazy(() =>
  import('./components/AmbientBackground').then((m) => ({ default: m.AmbientBackground })),
);


export default function App() {
  const route = useHashRoute();
  const [authed, setAuthed] = useState(isLoggedIn);
  const [data, setData] = useState<DashboardData | null>(null);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  // Keep authed state in sync with localStorage (e.g. logout in another tab).
  useEffect(() => {
    const onStorage = () => setAuthed(isLoggedIn());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Re-sync after hash navigation (covers same-tab login/logout).
  useEffect(() => {
    setAuthed(isLoggedIn());
  }, [route]);

  // Load shell data (workspace name + current user). Falls back to clearly
  // labeled demo data when the backend isn't reachable yet.
  useEffect(() => {
    let alive = true;
    getDashboard().then((d) => {
      if (alive) setData(d);
    });
    return () => {
      alive = false;
    };
  }, [authed]);

  // Exposed to child pages so any mutation (task created/updated/deleted,
  // project created/updated) can trigger a fresh dashboard pull.
  const refreshDashboard = useCallback(() => {
    getDashboard().then(setData);
  }, []);

  // "/" focuses search from anywhere — unless the user is already typing
  // (or composing text via an IME, where "/" may be a transient keystroke).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Auth gate: show login/register/accept-invite pages before the main shell.
  if (!authed) {
    if (route === 'register') return <RegisterPage />;
    if (route === 'accept-invite') return <AcceptInvitePage />;
    return <LoginPage />;
  }

  function handleLogout() {
    logoutUser();
    setAuthed(false);
    setData(null);
    navigate('login');
  }

  return (
    <div className="shell">
      <Suspense fallback={null}>
        <AmbientBackground />
      </Suspense>
      <Sidebar
        current={route}
        userName={data?.currentUser.name ?? 'Team member'}
        onLogout={handleLogout}
      />

      <div className="shell-main">
        <TopBar data={data} query={query} onQuery={setQuery} inputRef={searchRef} />

        <main className="shell-content" id="main">
          {/* key={route} remounts so each route gets its enter animation */}
          {route === 'dashboard' ? (
            <DashboardPage key="dashboard" data={data} query={query} />
          ) : route === 'projects' ? (
            <ProjectsPage key="projects" data={data} query={query} onRefresh={refreshDashboard} />
          ) : route === 'tasks' ? (
            <TasksPage key="tasks" data={data} query={query} onRefresh={refreshDashboard} />
          ) : route === 'team' ? (
            <TeamPage key="team" data={data} query={query} />
          ) : (
            <SettingsPage key="settings" data={data} onRefresh={refreshDashboard} />
          )}
        </main>
      </div>
    </div>
  );
}
