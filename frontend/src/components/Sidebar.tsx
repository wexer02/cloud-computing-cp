import type { RouteId } from '../lib/router';
import { navigate } from '../lib/router';
import { initials } from '../lib/format';
import {
  IconDashboard,
  IconFolder,
  IconLogo,
  IconSettings,
  IconTasks,
  IconUsers,
} from '../lib/icons';

interface NavItem {
  id: RouteId;
  label: string;
  Icon: typeof IconDashboard;
}

const NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: IconDashboard },
  { id: 'projects', label: 'Projects', Icon: IconFolder },
  { id: 'tasks', label: 'Tasks', Icon: IconTasks },
  { id: 'team', label: 'Team', Icon: IconUsers },
  { id: 'settings', label: 'Settings', Icon: IconSettings },
];

export function Sidebar({
  current,
  userName,
  onLogout,
}: {
  current: RouteId;
  userName: string;
  onLogout?: () => void;
}) {
  return (
    <aside className="rail" aria-label="Primary navigation">
      <button
        type="button"
        className="rail-brand"
        onClick={() => navigate('dashboard')}
        aria-label="Go to dashboard"
        data-tooltip="Dashboard"
      >
        <IconLogo width={32} height={32} />
      </button>

      <nav className="rail-nav" aria-label="Workspace">
        {NAV.map(({ id, label, Icon }) => {
          const active = current === id;
          return (
            <button
              key={id}
              type="button"
              className="rail-item"
              data-active={active || undefined}
              onClick={() => navigate(id)}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              data-tooltip={label}
            >
              <Icon width={20} height={20} />
            </button>
          );
        })}
      </nav>

      <div className="rail-foot">
        <button
          type="button"
          className="rail-avatar"
          onClick={() => navigate('settings')}
          aria-label="Open account settings"
          data-tooltip="Account"
        >
          <span>{initials(userName)}</span>
        </button>
        {onLogout && (
          <button
            id="sidebar-logout"
            type="button"
            className="rail-item rail-logout"
            onClick={onLogout}
            aria-label="Sign out"
            data-tooltip="Sign out"
            title="Sign out"
          >
            {/* Simple logout arrow icon */}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
          </button>
        )}
      </div>
    </aside>
  );
}
