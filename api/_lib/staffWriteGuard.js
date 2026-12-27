/** Server-side guards for save-staff. Service-role writes bypass RLS and the #154 trigger. */

const MANAGER_ROLES = new Set(['admin', 'owner']);
const NON_ADMIN_CREATE_ROLES = new Set(['doctor', 'receptionist', 'assistant']);
export const NON_ADMIN_STAFF_FIELDS = ['name', 'full_name', 'phone', 'specialty', 'color', 'username', 'is_active'];
const ALLOWED_NOTE_KEYS = new Set(['name', 'full_name', 'phone', 'specialty', 'color', 'username', 'is_active']);
const SENSITIVE_NOTE_KEYS = [
  'workingHours',
  'page_access',
  'commission_rate',
  'base_salary',
  'salary_type',
  'telegram_chat_id',
  'role',
];

export function isManagerActor(actor) {
  return !!(actor && (actor.platform || actor.admin));
}

function roleOf(value) {
  return String(value || '').trim().toLowerCase();
}

function parseTech(notes) {
  if (typeof notes !== 'string' || !notes.startsWith('[TECH_DATA]')) {
    return { data: {}, rest: typeof notes === 'string' ? notes : '' };
  }
  const end = notes.indexOf('[END_TECH]');
  if (end < 12) return { data: {}, rest: notes };
  try {
    const data = JSON.parse(notes.substring(11, end));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { data: {}, rest: notes };
    return { data, rest: notes.substring(end + 10).replace(/^\n/, '') };
  } catch {
    return { data: {}, rest: notes };
  }
}

function sameJson(left, right) {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
}

export function workingHoursOfNotes(notes) {
  return parseTech(notes).data.workingHours ?? null;
}

/** Same rule as crm_reject_employee_schedule_change, using the DB actor instead of jwt_user_id(). */
export function scheduleChangeAllowed(actor, target, clinicUsers, oldNotes, newNotes) {
  if (sameJson(workingHoursOfNotes(oldNotes), workingHoursOfNotes(newNotes))) return true;
  if (isManagerActor(actor)) return true;
  if (!actor?.userId || !target?.id) return false;
  if (String(target.id) !== String(actor.userId)) return false;
  if (roleOf(actor.role) !== 'doctor') return false;
  const others = (clinicUsers || []).filter((row) => String(row?.id) !== String(target.id));
  return !others.some((row) => MANAGER_ROLES.has(roleOf(row?.role)));
}

export function staffDeleteDenied(actor, target) {
  if (!actor || !target) return 'forbidden';
  if (!isManagerActor(actor) && MANAGER_ROLES.has(roleOf(target.role))) return 'staff_delete_manager_forbidden';
  if (!isManagerActor(actor) && String(target.id) === String(actor.userId || '')) return 'staff_delete_self_forbidden';
  return '';
}

export function forceNonAdminCreateRole(role) {
  const value = roleOf(role) || 'doctor';
  return NON_ADMIN_CREATE_ROLES.has(value) ? value : 'doctor';
}

export function stripNonAdminCreateSecrets(input = {}) {
  const next = { ...input };
  delete next.commission_rate;
  delete next.base_salary;
  delete next.salary_type;
  delete next.page_access;
  delete next.workingHours;
  delete next.telegram_chat_id;
  if (typeof next.notes === 'string' && next.notes.startsWith('[TECH_DATA]')) {
    const parsed = parseTech(next.notes);
    SENSITIVE_NOTE_KEYS.forEach((key) => { delete parsed.data[key]; });
    next.notes = `[TECH_DATA]${JSON.stringify(parsed.data)}[END_TECH]${parsed.rest ? `\n${parsed.rest}` : ''}`;
  } else {
    delete next.notes;
  }
  return next;
}

export function nonAdminSensitiveChange(existing, input, nextNotes) {
  if (!existing) return '';
  if (input?.clinic_id != null && String(input.clinic_id) !== String(existing.clinic_id || '')) {
    return 'staff_field_forbidden';
  }
  if (input?.role != null && roleOf(input.role) !== roleOf(existing.role)) return 'staff_field_forbidden';
  if (input?.commission_rate != null && input.commission_rate !== '' && Number(input.commission_rate) !== Number(existing.commission_rate || 0)) {
    return 'staff_field_forbidden';
  }
  if (input?.base_salary != null && input.base_salary !== '' && Number(input.base_salary) !== Number(existing.base_salary || 0)) {
    return 'staff_field_forbidden';
  }

  const before = parseTech(existing.notes);
  const after = parseTech(nextNotes);
  if (String(before.rest || '') !== String(after.rest || '')) return 'staff_field_forbidden';
  if (!sameJson(before.data.workingHours ?? null, after.data.workingHours ?? null)) return 'staff_field_forbidden';
  if (!sameJson(before.data.page_access ?? null, after.data.page_access ?? null)) return 'staff_field_forbidden';

  const keys = new Set([...Object.keys(before.data), ...Object.keys(after.data)]);
  for (const key of keys) {
    if (ALLOWED_NOTE_KEYS.has(key)) continue;
    if (!sameJson(before.data[key] ?? null, after.data[key] ?? null)) return 'staff_field_forbidden';
  }
  if (input?.page_access != null && !sameJson(input.page_access, before.data.page_access ?? null)) {
    return 'staff_field_forbidden';
  }
  if (input?.workingHours != null && !sameJson(input.workingHours, before.data.workingHours ?? null)) {
    return 'staff_field_forbidden';
  }
  return '';
}
