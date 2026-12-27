import { isPageGranted, readPageAccess } from './pageAccess.js';

/** Pages a doctor may open when no explicit page_access flag is stored. */
export const DOCTOR_OPEN_PAGES = new Set(['patients', 'appointments', 'inventory']);

/** Least-privilege pages for an assistant when no explicit page_access flag is stored. */
export const ASSISTANT_OPEN_PAGES = new Set(['patients', 'appointments']);

/** Clinic-wide pages. A missing flag does not open these for non-admins. */
export const ADMIN_ONLY_PAGES = new Set(['expenses', 'reports', 'staff', 'payroll']);

/**
 * Paths in the doctor menu. Payments, debts, and the branch switcher are not
 * here: those are clinic-wide unless an admin turns the page on.
 */
export const DOCTOR_NAV_PATHS = new Set([
  '/chairside',
  '/patients',
  '/appointments',
  '/treatment-plans',
  '/implants',
  '/',
  '/leads',
  '/recall',
  '/recalls',
  '/no-show',
  '/treatment-tracking',
  '/cases',
  '/settings',
]);

export function doctorMaySeeNav(user, path) {
  if (!user || user.role !== 'doctor') return true;
  if (DOCTOR_NAV_PATHS.has(path)) return true;
  return isPageGranted(user, path);
}

const ASSISTANT_NAV_PATHS = new Set([
  '/chairside',
  '/patients',
  '/appointments',
  '/settings',
]);

export function assistantMaySeeNav(user, path) {
  if (!user || user.role !== 'assistant') return true;
  if (ASSISTANT_NAV_PATHS.has(path)) return true;
  return isPageGranted(user, path);
}

export function staffMaySeeNav(user, path) {
  if (!user) return true;
  if (user.role === 'doctor') return doctorMaySeeNav(user, path);
  if (user.role === 'assistant') return assistantMaySeeNav(user, path);
  return true;
}

/**
 * Route result for a signed-in page.
 * `login` — no session. `denied` — show the no-access page. `allow` — render it.
 * Doctors are denied clinic finance unless page_access says true.
 */
export function accessDecision({ user, pageKey }) {
  if (!user) return 'login';
  if (user.role === 'admin' || user.role === 'owner') return 'allow';

  const explicit = pageKey ? readPageAccess(user)[pageKey] : undefined;
  if (explicit === true) return 'allow';
  if (explicit === false) return 'denied';

  if (user.role === 'doctor') {
    if (pageKey && DOCTOR_OPEN_PAGES.has(pageKey)) return 'allow';
    return 'denied';
  }

  if (user.role === 'assistant') {
    if (pageKey && ASSISTANT_OPEN_PAGES.has(pageKey)) return 'allow';
    return 'denied';
  }

  if (!pageKey || ADMIN_ONLY_PAGES.has(pageKey)) return 'denied';
  return 'allow';
}
