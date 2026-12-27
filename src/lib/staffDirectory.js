/** Role-scoped clinic staff listing. Doctors never receive raw users.notes. */

import { sanitizeUser, scrubTechNotes } from '../utils/password.js';

const SECRET_TECH_KEYS = new Set(['password', 'password_hash', 'parol', 'pwd']);

const USER_TECH_FIELDS = [
  'phone',
  'specialty',
  'commission_rate',
  'base_salary',
  'full_name',
  'name',
  'role',
  'workingHours',
  'page_access',
  'show_on_schedule',
  'avatar_url',
  'photo_url',
  'photo',
  'avatar',
  'image',
  'salary_type',
  'is_active',
  'color',
  'telegram_chat_id',
];

const DOCTOR_LIST_FIELDS = [
  'id',
  'clinic_id',
  'name',
  'full_name',
  'role',
  'specialty',
  'color',
  'workingHours',
  'is_active',
  'show_on_schedule',
];

const DOCTOR_OWN_FIELDS = [
  ...DOCTOR_LIST_FIELDS,
  'username',
  'phone',
  'page_access',
  'avatar_url',
  'photo_url',
  'show_on_schedule',
];

const PUBLIC_LIST_FIELDS = ['id', 'clinic_id', 'name', 'full_name', 'role', 'specialty'];

export function isClinicManagerRole(role) {
  const value = String(role || '').toLowerCase();
  return value === 'owner' || value === 'admin' || value === 'superadmin';
}

function parseTech(notes) {
  if (typeof notes !== 'string' || !notes.startsWith('[TECH_DATA]')) return null;
  const end = notes.indexOf('[END_TECH]');
  if (end < 12) return null;
  try {
    const data = JSON.parse(notes.substring(11, end));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    return { data, rest: notes.substring(end + 10).replace(/^\n/, '') };
  } catch {
    return null;
  }
}

/** Decode packed staff fields the same way the CRM user loader does. */
export function decodeStaffRecord(record) {
  if (!record || typeof record !== 'object') return record;
  const safe = sanitizeUser(record);
  const parsed = parseTech(safe.notes);
  if (!parsed) return safe;
  const merged = { ...safe, notes: scrubTechNotes(parsed.rest) };
  Object.entries(parsed.data).forEach(([key, value]) => {
    if (SECRET_TECH_KEYS.has(key)) return;
    if (!USER_TECH_FIELDS.includes(key) && merged[key] != null && merged[key] !== '') return;
    if (merged[key] == null || merged[key] === '') merged[key] = value;
  });
  return merged;
}

function pick(record, keys) {
  const out = {};
  keys.forEach((key) => {
    if (record[key] !== undefined) out[key] = record[key];
  });
  return out;
}

function workingHoursOf(record) {
  if (record?.workingHours) return record.workingHours;
  const parsed = parseTech(record?.notes);
  return parsed?.data?.workingHours;
}

/**
 * Project one staff row for the signed-in actor.
 * Owners/admins keep decoded staff fields, including password-scrubbed notes.
 * Doctors receive calendar fields, plus their own profile fields. Raw notes stay off.
 */
export function projectStaffForActor(record, actor) {
  if (!record || typeof record !== 'object') return record;
  const decoded = decodeStaffRecord(record);
  if (!actor) return pick(decoded, PUBLIC_LIST_FIELDS);
  if (actor.platform || isClinicManagerRole(actor.role)) return decoded;

  const own = actor.userId && String(decoded.id) === String(actor.userId);
  const projected = pick(decoded, own ? DOCTOR_OWN_FIELDS : DOCTOR_LIST_FIELDS);
  if (projected.workingHours == null) {
    const hours = workingHoursOf(record) || workingHoursOf(decoded);
    if (hours != null) projected.workingHours = hours;
  }
  if (projected.show_on_schedule == null) {
    const parsed = parseTech(record?.notes) || parseTech(decoded?.notes);
    const flag = decoded?.show_on_schedule ?? parsed?.data?.show_on_schedule;
    if (flag !== undefined) projected.show_on_schedule = flag;
  }
  delete projected.notes;
  delete projected.password;
  delete projected.password_hash;
  delete projected.commission_rate;
  delete projected.base_salary;
  delete projected.telegram_chat_id;
  delete projected.salary_type;
  if (!own) delete projected.page_access;
  return projected;
}

export function projectStaffListForActor(users, actor) {
  if (!Array.isArray(users)) return [];
  return users.map((row) => projectStaffForActor(row, actor));
}

export function actorFromBrowserStorage(storage) {
  if (!storage) return null;
  const userId = storage.getItem('user_id') || '';
  const role = storage.getItem('user_role') || '';
  const clinicId = storage.getItem('current_clinic_id') || storage.getItem('clinic_id') || '';
  if (!userId && !role) return null;
  return { userId, role, clinicId, platform: String(role).toLowerCase() === 'superadmin' };
}
