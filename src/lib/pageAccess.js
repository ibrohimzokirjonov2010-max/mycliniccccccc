// Per-user page access (Staff drawer → "Kirish huquqlari").
// user.page_access = { patients?: boolean, ... }. A missing key keeps the legacy role behaviour,
// false hides the page and blocks its URL, true shows it (also for the admin-only pages).

import { translate } from './appTranslate.js';

const PAGE_LABEL_KEYS = {
  patients: 'settings.access.patients',
  debts: 'settings.access.debts',
  inventory: 'settings.access.inventory',
  payments: 'settings.access.payments',
  appointments: 'settings.access.appointments',
  reports: 'settings.access.reports',
  expenses: 'settings.access.expenses',
  staff: 'settings.access.staff',
};

export const PAGE_ACCESS = [
  { key: 'patients', path: '/patients', get label() { return translate(PAGE_LABEL_KEYS.patients); } },
  { key: 'debts', path: '/debts', get label() { return translate(PAGE_LABEL_KEYS.debts); } },
  { key: 'inventory', path: '/inventory', get label() { return translate(PAGE_LABEL_KEYS.inventory); } },
  { key: 'payments', path: '/payments', get label() { return translate(PAGE_LABEL_KEYS.payments); } },
  { key: 'appointments', path: '/appointments', get label() { return translate(PAGE_LABEL_KEYS.appointments); } },
  { key: 'reports', path: '/reports', get label() { return translate(PAGE_LABEL_KEYS.reports); } },
  { key: 'expenses', path: '/expenses', get label() { return translate(PAGE_LABEL_KEYS.expenses); } },
  { key: 'staff', path: '/staff', get label() { return translate(PAGE_LABEL_KEYS.staff); } },
];

export const PAGE_KEY_BY_LABEL = new Proxy({}, {
  get(_target, prop) {
    if (typeof prop !== 'string') return undefined;
    const hit = PAGE_ACCESS.find((page) => page.label === prop || page.key === prop);
    return hit ? hit.key : undefined;
  },
});

export function readPageAccess(user) {
  let raw = user?.page_access;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { raw = null; }
  }
  return raw && typeof raw === 'object' ? raw : {};
}

export function pageKeyForPath(pathname) {
  const path = String(pathname || '');
  const hit = PAGE_ACCESS.find((p) => path === p.path || path.startsWith(`${p.path}/`));
  return hit ? hit.key : null;
}

export function isPageBlocked(user, pathname) {
  if (!user || user.role === 'admin' || user.role === 'owner') return false;
  const key = pageKeyForPath(pathname);
  if (!key) return false;
  const flag = readPageAccess(user)[key];
  if (flag === false) return true;
  if (flag === true) return false;
  if (user.role === 'assistant') {
    return key !== 'patients' && key !== 'appointments';
  }
  return false;
}

export function isPageGranted(user, pathname) {
  if (!user) return false;
  const key = pageKeyForPath(pathname);
  return !!key && readPageAccess(user)[key] === true;
}

export function firstAllowedPath(user) {
  const candidates = ['/chairside', '/appointments', '/patients', '/payments', '/settings'];
  return candidates.find((p) => !isPageBlocked(user, p)) || '/settings';
}
