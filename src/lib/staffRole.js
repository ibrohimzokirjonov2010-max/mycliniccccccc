/** Effective clinic role. staff_role wins when the users.role check cannot store viewer. */

export function effectiveRole(user) {
  const raw = String(user?.staff_role || user?.role || '').trim().toLowerCase();
  if (raw === 'owner' || raw === 'egasi') return 'admin';
  if (raw === 'nazoratchi') return 'viewer';
  if (raw === 'qabulxona' || raw === 'reception') return 'receptionist';
  return raw;
}

export function isClinicAdmin(user) {
  return effectiveRole(user) === 'admin';
}

export function isViewer(user) {
  return effectiveRole(user) === 'viewer';
}

export function isReceptionist(user) {
  return effectiveRole(user) === 'receptionist';
}

export function isDoctorRole(user) {
  return effectiveRole(user) === 'doctor';
}

/** Payroll and doctor reports: only a real doctor, never admin or receptionist. */
export function isPayrollDoctor(user) {
  return effectiveRole(user) === 'doctor';
}

export const ROLE_LABEL = {
  admin: 'Egasi',
  doctor: 'Shifokor',
  receptionist: 'Qabulxona',
  viewer: 'Nazoratchi',
};

export function roleLabel(user) {
  return ROLE_LABEL[effectiveRole(user)] || '—';
}

/** One matrix for the permissions page, the menu, and the route guard. */
export const NAV_ACCESS = [
  { label: 'Bemorlar', path: '/patients', roles: ['admin', 'doctor', 'receptionist', 'viewer'] },
  { label: 'Uchrashuvlar', path: '/appointments', roles: ['admin', 'doctor', 'receptionist', 'viewer'] },
  { label: 'Xizmatlar', path: '/services', roles: ['admin', 'receptionist'] },
  { label: 'Ombor', path: '/inventory', roles: ['admin', 'receptionist'] },
  { label: "To'lovlar", path: '/payments', roles: ['admin', 'receptionist'] },
  { label: 'Qarzlar', path: '/debts', roles: ['admin', 'receptionist'] },
  { label: 'Hisobot', path: '/reports', roles: ['admin', 'viewer'] },
  { label: 'Xodimlar', path: '/staff', roles: ['admin'] },
  { label: 'Xarajat', path: '/expenses', roles: ['admin'] },
  { label: 'Ish haqi', path: '/payroll', roles: ['admin'] },
  { label: 'Audit', path: '/audit', roles: ['admin', 'viewer'] },
  { label: 'Kassa yopish', path: '/cash', roles: ['admin', 'viewer'] },
  { label: 'Huquqlar', path: '/permissions', roles: ['admin', 'viewer'] },
];

const DOCTOR_EXTRA = new Set([
  '/chairside', '/', '/patients', '/appointments', '/treatment-plans', '/implants',
  '/leads', '/recall', '/no-show', '/treatment-tracking', '/cases', '/settings',
]);
const VIEWER_EXTRA = new Set(['/chairside', '/settings']);

export function pathAllowedForRole(user, path) {
  const clean = String(path || '').split('?')[0];
  const role = effectiveRole(user);
  const row = NAV_ACCESS.find((item) => clean === item.path || clean.startsWith(`${item.path}/`));
  if (!row) return true;
  return row.roles.includes(role);
}

export function doctorBlockedPath(path) {
  return !pathAllowedForRole({ role: 'doctor' }, path);
}

export function canWrite(user) {
  const role = effectiveRole(user);
  return role === 'admin' || role === 'doctor' || role === 'receptionist';
}

export function menuVisible(user, path) {
  const clean = String(path || '').split('?')[0];
  const role = effectiveRole(user);
  if (!pathAllowedForRole(user, path)) return false;
  if (role === 'doctor') {
    const listed = NAV_ACCESS.some((item) => clean === item.path || clean.startsWith(`${item.path}/`));
    if (listed) return true;
    return DOCTOR_EXTRA.has(clean);
  }
  if (role === 'viewer') {
    const listed = NAV_ACCESS.some((item) => clean === item.path || clean.startsWith(`${item.path}/`));
    if (listed) return true;
    return VIEWER_EXTRA.has(clean);
  }
  return true;
}

export function homePathForRole(user) {
  const role = effectiveRole(user);
  if (role === 'doctor') return '/doctor/dashboard';
  if (role === 'receptionist') return '/appointments';
  if (role === 'viewer') return '/patients';
  if (role === 'admin') return '/admin/dashboard';
  return '/login';
}
