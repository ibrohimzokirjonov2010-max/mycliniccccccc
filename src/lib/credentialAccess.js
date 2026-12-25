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

/**
 * AuthContext.isAdmin stays `role === 'admin'`. Owner accounts still need the
 * Settings staff/credential sections (Mavjud shifokorlar, Xodimlar boshqaruvi).
 * Use this flag only for those sections. Do not treat it as a general admin grant.
 */
export function canSeeStaffCredentialSections(user) {
  const role = String(user?.role || '').toLowerCase();
  return role === 'admin' || role === 'owner';
}

/** The signed-in user may read their own credentials. */
export function canRevealOwnCredentials(actor) {
  return !!(actor && actor.userId && actor.clinicId && !actor.platform);
}

/**
 * Clinic owner/admin of the SAME clinic may list staff login metadata in that clinic.
 * Password reveal is narrower: see canRevealTargetCredentials.
 * Doctors, receptionists, and staff-page grants cannot. Platform superadmin is excluded
 * so this path stays clinic-scoped.
 */
export function canRevealClinicStaffCredentials(actor) {
  if (!actor || actor.platform) return false;
  if (!actor.userId || !actor.clinicId) return false;
  return actor.admin === true || isClinicOwnerRole(actor.role);
}

function roleOf(value) {
  return String(value || '').toLowerCase();
}

/**
 * Reveal matches password-change privilege, plus self-reveal.
 * Owner may reveal anyone in the same clinic. Admin may reveal only
 * non-owner, non-admin users of the same clinic. Everyone may reveal self.
 */
export function canRevealTargetCredentials(actor, target) {
  if (!actor || !target) return false;
  if (!clinicIdsMatch(actor.clinicId, target.clinic_id)) return false;
  if (String(actor.userId) === String(target.id)) return canRevealOwnCredentials(actor);
  if (!canRevealClinicStaffCredentials(actor)) return false;
  if (roleOf(actor.role) === 'owner') return true;
  if (roleOf(actor.role) !== 'admin' && actor.admin !== true) return false;
  const targetRole = roleOf(target.role);
  return targetRole !== 'owner' && targetRole !== 'admin';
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
