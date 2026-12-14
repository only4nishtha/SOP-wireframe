import { Role } from '../types';

export const ROUTES = {
  LOGIN: '/login',
  ROOT: '/',
  SUMMARY: '/summary',
  DASHBOARD: '/dashboard',
  LEADERSHIP: '/leadership',
  DATA_REVIEW: '/data-review',
  MASTER_DATA: '/master-data',
  NOT_FOUND: '/404',
} as const;

export const LAST_PAGE_STORAGE_KEY = 'unilever_last_page';

const REDIRECT_SESSION_KEYS = ['from', 'returnTo', 'redirect'] as const;

export function roleHomeRoute(role?: Role | null): string {
  return role === 'leadership' ? ROUTES.LEADERSHIP : ROUTES.SUMMARY;
}

export function clearSavedRedirectState(): void {
  try {
    localStorage.removeItem(LAST_PAGE_STORAGE_KEY);
  } catch {}
  try {
    for (const key of REDIRECT_SESSION_KEYS) {
      sessionStorage.removeItem(key);
    }
  } catch {}
}
