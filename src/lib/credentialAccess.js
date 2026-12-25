/** Who may see a recoverable CRM password. Role gating is not widened. */

export function clinicIdsMatch(a, b) {
  const norm = (id) => String(id || '').toLowerCase().trim().replace(/-/g, '_');
  return !!norm(a) && norm(a) === norm(b);
}

export function isClinicOwnerRole(role) {
  const value = String(role || '').toLowerCase();
  return value === 'admin' || value === 'owner';
}

/** Settings staff table may show password controls only to the clinic owner or admin. */
export function canShowStaffTablePasswords(user) {
  const role = String(user?.role || '').toLowerCase();
  return role === 'admin' || role === 'owner';
}

/** The signed-in user may read their own credentials. */
export function canRevealOwnCredentials(actor) {
  return !!(actor && actor.userId && actor.clinicId && !actor.platform);
}

/**
 * Clinic owner/admin of the SAME clinic may read every staff login in that clinic.
 * Doctors, receptionists, and staff-page grants cannot. Platform superadmin is excluded
 * so this path stays clinic-scoped.
 */
export function canRevealClinicStaffCredentials(actor) {
  if (!actor || actor.platform) return false;
  if (!actor.userId || !actor.clinicId) return false;
  return actor.admin === true || isClinicOwnerRole(actor.role);
}

export function canRevealTargetCredentials(actor, target) {
  if (!actor || !target) return false;
  if (!clinicIdsMatch(actor.clinicId, target.clinic_id)) return false;
  if (String(actor.userId) === String(target.id)) return canRevealOwnCredentials(actor);
  return canRevealClinicStaffCredentials(actor);
}

function roleOf(value) {
  return String(value || '').toLowerCase();
}

function isPrivilegedRole(role) {
  const value = roleOf(role);
  return value === 'admin' || value === 'owner';
}

/**
 * Changing another user's password is limited to the same clinic's owner/admin.
 * Staff-page grants do not qualify. An admin cannot change an owner or another admin.
 * A user with role owner may change an admin. Nobody except the owner themself
 * may change an owner password.
 */
export function canChangeOtherUserPassword(actor, target) {
  if (!actor || !target || actor.platform) return false;
  if (!actor.admin && !isClinicOwnerRole(actor.role)) return false;
  if (!clinicIdsMatch(actor.clinicId, target.clinic_id)) return false;
  if (String(actor.userId) === String(target.id)) return false;
  const targetRole = roleOf(target.role);
  if (targetRole === 'owner') return false;
  if (targetRole === 'admin' && roleOf(actor.role) !== 'owner') return false;
  return true;
}
