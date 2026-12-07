/** Lead delete is owner/admin only. Doctors may still edit. */
export function canDeleteLead(user) {
  const role = String(user?.role || '').toLowerCase();
  return role === 'admin' || role === 'owner';
}

export function isClinicManager(user) {
  return canDeleteLead(user);
}
