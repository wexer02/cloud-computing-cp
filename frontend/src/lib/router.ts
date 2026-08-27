import { useEffect, useState } from 'react';

export type RouteId =
  | 'dashboard'
  | 'projects'
  | 'tasks'
  | 'team'
  | 'settings'
  | 'login'
  | 'register'
  | 'accept-invite';

const KNOWN: RouteId[] = [
  'dashboard',
  'projects',
  'tasks',
  'team',
  'settings',
  'login',
  'register',
  'accept-invite',
];

export function parseHash(): RouteId {
  // Check the hash fragment first — this is the canonical routing mechanism.
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  if ((KNOWN as string[]).includes(raw)) return raw as RouteId;

  // Fallback: if we're on the /accept-invite pathname with no hash, treat it as accept-invite.
  // Once navigate() is called it will push a hash and this branch won't fire again.
  const pathname = window.location.pathname.toLowerCase();
  if (pathname.includes('accept-invite')) return 'accept-invite';

  return 'dashboard';
}

export function getInviteToken(): string {
  const search = new URLSearchParams(window.location.search);
  if (search.has('token')) return search.get('token') || '';

  const hashQuery = window.location.hash.split('?')[1];
  if (hashQuery) {
    const hashParams = new URLSearchParams(hashQuery);
    if (hashParams.has('token')) return hashParams.get('token') || '';
  }
  return '';
}

/** Subscribe to hash changes; returns the active route id. */
export function useHashRoute(): RouteId {
  const [route, setRoute] = useState<RouteId>(parseHash);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return route;
}

/**
 * Navigate to a route. When coming from a non-hash URL (e.g. /accept-invite?token=...)
 * we use replaceState to normalise to the root path first so the pathname check
 * in parseHash() no longer interferes with routing.
 */
export function navigate(path: RouteId): void {
  // If the current pathname isn't just '/', move back to root before pushing the hash.
  // This ensures parseHash() uses the hash, not the old pathname.
  if (window.location.pathname !== '/') {
    window.history.replaceState(null, '', `/#/${path}`);
    // Manually dispatch hashchange so useHashRoute() picks up the new route.
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = `/${path}`;
  }
}
