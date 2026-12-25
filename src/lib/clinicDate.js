/** Date-only values for clinic forms. UI shows dd.mm.yyyy; the API stores YYYY-MM-DD. */
import { translate } from './appTranslate.js';

export function invalidClinicDateMessage() {
  return translate('remaining.lib.invalidDate');
}

/** Resolves when read, so a language switch updates the message. */
export const INVALID_CLINIC_DATE_MESSAGE = {
  toString() { return invalidClinicDateMessage(); },
  valueOf() { return invalidClinicDateMessage(); },
  [Symbol.toPrimitive]() { return invalidClinicDateMessage(); },
};

const DATE_ONLY_KEYS = new Set([
  'birth_date',
  'registration_date',
  'last_visit',
  'last_payment_date',
  'expires_at',
  'start_date',
  'end_date',
  'reminder_date',
  'placement_date',
  'placed_date',
  'visit_date',
  'recall_date',
  'due_date',
  'date',
  'taken_date',
  'preferred_date',
  'expiry_date',
  'deadline',
  'impression_date',
  'expense_date',
  'attempt_date',
]);

const PATIENT_DATE_KEYS = ['birth_date', 'registration_date', 'last_visit'];

function pad2(value) {
  return String(value).padStart(2, '0');
}

function invalidDateError(label) {
  const err = new Error(label ? translate('remaining.lib.invalidDateLabeled', { label }) : translate('remaining.lib.invalidDate'));
  err.code = 'invalid_date';
  return err;
}

/** True only for a real calendar day in 1900–2100. 31.02.2026 is false. */
export function isRealCalendarDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return probe.getUTCFullYear() === year
    && probe.getUTCMonth() === month - 1
    && probe.getUTCDate() === day;
}

function isoFromParts(year, month, day) {
  if (!isRealCalendarDate(year, month, day)) return '';
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Parse a clinic date to YYYY-MM-DD.
 * Empty / null -> null. Unreadable or impossible -> ''.
 * Day-first display dates stay day-first: 05.12.2026 is 5 December, never 12 May.
 */
export function toIsoDateOnly(value) {
  if (value == null) return null;
  const raw = String(value).trim();
  if (!raw) return null;

  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
  if (iso) return isoFromParts(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const ymdDots = raw.match(/^(\d{4})[./](\d{2})[./](\d{2})$/);
  if (ymdDots) return isoFromParts(Number(ymdDots[1]), Number(ymdDots[2]), Number(ymdDots[3]));

  const dmy = raw.match(/^(\d{1,2})[./\-](\d{1,2})[./\-](\d{4})$/);
  if (dmy) return isoFromParts(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));

  return '';
}

/** ISO or display date -> dd.mm.yyyy. Empty / invalid -> ''. */
export function toDisplayDateOnly(value) {
  const iso = toIsoDateOnly(value);
  if (!iso) return '';
  const [year, month, day] = iso.split('-');
  return `${day}.${month}.${year}`;
}

export function clinicDateError(value, { required = false, label = translate('common.date') } = {}) {
  if (value == null || String(value).trim() === '') {
    return required ? translate('remaining.lib.requiredDateLabeled', { label }) : '';
  }
  return toIsoDateOnly(value) ? '' : translate('remaining.lib.invalidDateLabeled', { label });
}

/** Empty optional -> null. Invalid dates throw an Uzbek error instead of a Postgres message. */
export function serializeDateOnly(value, { required = false, label = translate('common.date') } = {}) {
  const error = clinicDateError(value, { required, label });
  if (error) throw invalidDateError(label);
  return toIsoDateOnly(value);
}

/** Patient DATE columns: ISO or null. */
export function serializePatientDateFields(payload) {
  const next = { ...(payload || {}) };
  if (Object.prototype.hasOwnProperty.call(next, 'birth_date')) {
    next.birth_date = serializeDateOnly(next.birth_date, { label: translate('newPatient.birthDate') });
  }
  if (Object.prototype.hasOwnProperty.call(next, 'registration_date')) {
    next.registration_date = serializeDateOnly(next.registration_date, { label: translate('patients.wizard.registrationDate') });
  }
  if (Object.prototype.hasOwnProperty.call(next, 'last_visit')) {
    next.last_visit = serializeDateOnly(next.last_visit, { label: translate('patients.lastVisit') });
  }
  return next;
}

/**
 * Convert display dates on known DATE columns before a write.
 * ISO datetimes on `date` (payments keep a clock) stay unchanged.
 */
export function serializeDateColumns(payload) {
  const next = { ...(payload || {}) };
  for (const key of Object.keys(next)) {
    if (!DATE_ONLY_KEYS.has(key)) continue;
    const value = next[key];
    if (value == null) continue;
    if (value === '') {
      next[key] = null;
      continue;
    }
    const raw = String(value).trim();
    const looksDisplay = /^\d{1,2}[./\-]\d{1,2}[./\-]\d{2,4}$/.test(raw);
    const looksIsoDate = /^\d{4}-\d{2}-\d{2}$/.test(raw);
    if (!looksDisplay && !looksIsoDate) continue;
    const iso = toIsoDateOnly(raw);
    if (!iso) throw invalidDateError();
    next[key] = iso;
  }
  return next;
}

/** Last write-path guard: display dates never reach Postgres DATE columns. */
export function prepareEntityDateWrites(entityName, payload) {
  let next = serializeDateColumns(payload);
  if (entityName === 'Patient') next = serializePatientDateFields(next);
  return next;
}

export function patientDatePayload({ birthDate = '', registrationDate = '' } = {}) {
  return {
    birth_date: serializeDateOnly(birthDate, { label: translate('newPatient.birthDate') }),
    registration_date: serializeDateOnly(registrationDate, { required: true, label: translate('patients.wizard.registrationDate') }),
  };
}

export { PATIENT_DATE_KEYS };
