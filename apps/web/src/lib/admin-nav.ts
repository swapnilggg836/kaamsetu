export type AdminTabKey =
  | 'OVERVIEW'
  | 'USERS'
  | 'SHOPS'
  | 'VERIFICATION'
  | 'JOBS'
  | 'CATEGORIES'
  | 'VILLAGES'
  | 'COMPLAINTS'
  | 'AUDIT';

export const ADMIN_TAB_KEYS: readonly AdminTabKey[] = [
  'OVERVIEW',
  'USERS',
  'SHOPS',
  'VERIFICATION',
  'JOBS',
  'CATEGORIES',
  'VILLAGES',
  'COMPLAINTS',
  'AUDIT',
];

export const ADMIN_TAB_EVENT = 'kaamsetu:admin-tab';

export function parseAdminTab(raw?: string | null): AdminTabKey {
  if (raw && (ADMIN_TAB_KEYS as readonly string[]).includes(raw)) {
    return raw as AdminTabKey;
  }
  return 'OVERVIEW';
}

export function dispatchAdminTab(next: AdminTabKey): void {
  if (typeof window === 'undefined') return;
  const targetUrl = next === 'OVERVIEW' ? '/admin' : `/admin?tab=${next}`;
  if (window.location.pathname === '/admin') {
    window.history.replaceState(null, '', targetUrl);
    window.dispatchEvent(new CustomEvent<AdminTabKey>(ADMIN_TAB_EVENT, { detail: next }));
  }
}
