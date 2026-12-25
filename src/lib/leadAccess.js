import { translate } from './appTranslate.js';

/** Lead delete is owner/admin only. Doctors may still edit a lead they can see. */
export function canDeleteLead(user) {
  const role = String(user?.role || '').toLowerCase();
  return role === 'admin' || role === 'owner';
}

export function isDoctorUser(user) {
  return String(user?.role || '').toLowerCase() === 'doctor';
}

/**
 * A doctor sees a lead only when assigned_to is their id or their name.
 * Unassigned leads stay with the clinic (crm_private.doctor_sees_lead).
 */
export function doctorLeadEmptyCopy(user) {
  const doctor = isDoctorUser(user);
  if (!doctor) {
    return { title: translate('leads.noLeadsFound'), detail: translate('remaining.lib.leadsEmptyDetail'), canAdd: true };
  }
  return {
    title: translate('remaining.lib.doctorLeadsEmpty'),
    detail: translate('remaining.lib.doctorLeadsEmptyDetail'),
    canAdd: true,
  };
}

/** A doctor sees a lead only when assigned_to is their id or their name. Unassigned leads stay with the clinic. */
export function doctorCanSeeLead(lead, user) {
  if (!isDoctorUser(user)) return true;
  const assigned = String(lead?.assigned_to || lead?.assigned_doctor_id || '').trim().toLowerCase();
  if (!assigned) return false;
  const keys = [user?.id, user?.name, user?.full_name]
    .map((value) => String(value || '').trim().toLowerCase())
    .filter(Boolean);
  return keys.includes(assigned);
}

/** Doctor add-patient lists only that doctor. Other roles keep the full clinician list. */
export function cliniciansForActor(list, user) {
  const rows = Array.isArray(list) ? list : [];
  if (!isDoctorUser(user) || !user?.id) return rows;
  const mine = rows.filter((row) => String(row?.id) === String(user.id));
  return mine.length ? mine : [{ ...user, role: user.role || 'doctor' }];
}

export function isClinicManager(user) {
  return canDeleteLead(user);
}
