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

const DOCTOR_BLOCKED = new Set(['/services', '/inventory', '/payments', '/debts']);

export function doctorBlockedPath(path) {
  const clean = String(path || '').split('?')[0];
  return DOCTOR_BLOCKED.has(clean);
}

export function homePathForRole(user) {
  const role = effectiveRole(user);
  if (role === 'doctor') return '/doctor/dashboard';
  if (role === 'receptionist') return '/appointments';
  if (role === 'viewer') return '/patients';
  if (role === 'admin') return '/admin/dashboard';
  return '/login';
}
