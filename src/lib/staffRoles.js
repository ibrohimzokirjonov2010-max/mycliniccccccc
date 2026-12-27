/** Staff roles the clinic owner can assign. Internal ids stay unchanged. */

export const STAFF_ROLES = ['admin', 'doctor', 'receptionist', 'assistant'];

export const ASSISTANT_DEFAULT_PAGE_ACCESS = Object.freeze({
  patients: true,
  appointments: true,
  debts: false,
  inventory: false,
  payments: false,
  reports: false,
  expenses: false,
  staff: false,
});

export function isStaffRole(role) {
  return STAFF_ROLES.includes(String(role || '').toLowerCase());
}

export function defaultPageAccessForRole(role) {
  if (String(role || '').toLowerCase() === 'assistant') {
    return { ...ASSISTANT_DEFAULT_PAGE_ACCESS };
  }
  return null;
}
