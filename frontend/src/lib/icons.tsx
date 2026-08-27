import type { ReactNode, SVGProps } from 'react';

/**
 * Authored icon set — one grammar across the app: 24px grid, 1.6px stroke,
 * round caps/joins, stroke = currentColor. No emoji, no third-party set.
 */

type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function IconDashboard(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </Icon>
  );
}

export function IconFolder(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M3.5 8.5a2 2 0 0 1 2-2h3.6a2 2 0 0 1 1.6.8l.9 1.2h7.4a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13.5a2 2 0 0 1-2-2v-9.5Z" />
    </Icon>
  );
}

export function IconTasks(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="3.5" y="4" width="17" height="16" rx="3" />
      <path d="m8.5 12 2.2 2.2 4.8-5" />
    </Icon>
  );
}

export function IconUsers(p: IconProps) {
  return (
    <Icon {...p}>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.8 19c.6-3.2 2.9-4.8 5.2-4.8s4.6 1.6 5.2 4.8" />
      <circle cx="16.5" cy="9" r="2.4" />
      <path d="M16.6 14.3c2.2.4 3.6 2 3.9 4.7" />
    </Icon>
  );
}

export function IconSettings(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M4 7h9.2" />
      <circle cx="16.3" cy="7" r="2.4" />
      <path d="M20 7h-1.3" />
      <path d="M4 12h1.3" />
      <circle cx="8.2" cy="12" r="2.4" />
      <path d="M10.6 12H20" />
      <path d="M4 17h9.2" />
      <circle cx="16.3" cy="17" r="2.4" />
      <path d="M20 17h-1.3" />
    </Icon>
  );
}

export function IconSearch(p: IconProps) {
  return (
    <Icon {...p}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </Icon>
  );
}

export function IconBell(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M6 9.6a6 6 0 0 1 12 0c0 4 1.4 5.4 1.4 5.4H4.6S6 13.6 6 9.6Z" />
      <path d="M10.2 18.4a2 2 0 0 0 3.6 0" />
    </Icon>
  );
}

export function IconChevronDown(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />
    </Icon>
  );
}

export function IconPlus(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M12 5.5v13M5.5 12h13" />
    </Icon>
  );
}

export function IconEdit(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M4.5 19.5h15" />
      <path d="m14.6 5.4 4 4" />
      <path d="M13.5 6.5a2.4 2.4 0 0 1 4 4L8.5 19.5l-4.6 1 1-4.6 8.6-9.4Z" />
    </Icon>
  );
}

export function IconTrash(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M4.5 6.5h15" />
      <path d="M9 6.5V4.8A1.3 1.3 0 0 1 10.3 3.5h3.4A1.3 1.3 0 0 1 15 4.8v1.7" />
      <path d="M6.5 6.5 7.3 19a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9l.8-12.5" />
      <path d="M10 10.5v6M14 10.5v6" />
    </Icon>
  );
}

export function IconX(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
    </Icon>
  );
}

export function IconClock(p: IconProps) {
  return (
    <Icon {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </Icon>
  );
}

export function IconCalendar(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="4" y="5.5" width="16" height="15" rx="2.5" />
      <path d="M8 3.5v4M16 3.5v4M4 10.5h16" />
    </Icon>
  );
}

export function IconCheck(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="m5.5 12.5 4.2 4.2L18.5 7" />
    </Icon>
  );
}

export function IconMail(p: IconProps) {
  return (
    <Icon {...p}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="m4.5 7.5 7.5 5.5 7.5-5.5" />
    </Icon>
  );
}

export function IconArrowRight(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M4.5 12h15M13.5 6l6 6-6 6" />
    </Icon>
  );
}

export function IconFlag(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M6.5 21V4" />
      <path d="M6.5 4.5H17l-2.4 3.2 2.4 3.3H6.5" />
    </Icon>
  );
}

export function IconShield(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M12 3.5 5 6.2v5.1c0 4.4 3 7.5 7 9.2 4-1.7 7-4.8 7-9.2V6.2l-7-2.7Z" />
      <path d="m9 12 2.1 2.1L15.5 10" />
    </Icon>
  );
}

/** Hollow circle — “to do” status, subtask affordance. */
export function IconCircle(p: IconProps) {
  return (
    <Icon {...p}>
      <circle cx="12" cy="12" r="8.2" />
    </Icon>
  );
}

/** Tag — task label affordance. */
export function IconTag(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M3.5 12.5V5.5A2 2 0 0 1 5.5 3.5h7l8 8-8 8-9-7Z" />
      <circle cx="7.8" cy="8.2" r="0.5" fill="currentColor" />
    </Icon>
  );
}

/** Three ascending signal bars — priority affordance. */
export function IconPriority(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M6 17v-4M12 17V9M18 17V5" />
    </Icon>
  );
}

/** Hourglass — time estimate affordance. */
export function IconHourglass(p: IconProps) {
  return (
    <Icon {...p}>
      <path d="M6.5 3.5h11M6.5 20.5h11" />
      <path d="M7 3.5v3.8a3 3 0 0 0 1 2.2l3.4 2.5-3.4 2.5a3 3 0 0 0-1 2.2v3.8M17 3.5v3.8a3 3 0 0 1-1 2.2l-3.4 2.5 3.4 2.5a3 3 0 0 1 1 2.2v3.8" />
    </Icon>
  );
}

/** Brand mark — three tenant nodes on a lime tile (multi-tenancy). */
export function IconLogo(p: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="30"
      height="30"
      fill="none"
      aria-hidden="true"
      {...p}
    >
      <rect x="1.5" y="1.5" width="21" height="21" rx="6.5" fill="#7edb3a" />
      <g stroke="#111" strokeWidth="2" strokeLinecap="round">
        <circle cx="8" cy="12" r="2.4" fill="#111" />
        <circle cx="15.5" cy="8.4" r="2.4" fill="#111" />
        <circle cx="15.5" cy="15.6" r="2.4" fill="#111" />
        <path d="M10 11.2 13.8 8.8M10 12.8 13.8 15.2" />
      </g>
    </svg>
  );
}
