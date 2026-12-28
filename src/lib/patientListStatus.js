/** Patients list status pills and search matching. */

const WAITING = new Set(['waiting', 'kutilmoqda', 'kutmoqda', 'pending']);
const INACTIVE = new Set(['inactive', 'faol emas', 'nofaol']);
const TREATMENT = new Set(['davolanishda', 'in_treatment', 'in treatment', 'in_progress', 'jarayonda']);
const NEW = new Set(['new', 'yangi']);

export function resolvePatientListStatus(patient, { isNew = false } = {}) {
  const raw = String(patient?.status || '').trim().toLowerCase();
  if (WAITING.has(raw)) return 'waiting';
  if (INACTIVE.has(raw)) return 'inactive';
  if (TREATMENT.has(raw)) return 'treatment';
  if (isNew || NEW.has(raw)) return 'new';
  return 'active';
}

export function patientListStatusLabelKey(statusKey) {
  switch (statusKey) {
    case 'new':
      return 'patients.statusNewPatient';
    case 'treatment':
      return 'patients.statusInTreatment';
    case 'waiting':
      return 'patients.statusWaiting';
    case 'inactive':
      return 'patients.inactive';
    case 'active':
    default:
      return 'patients.statusActivePatient';
  }
}

export function patientMatchesQuery(patient, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  const name = String(patient?.full_name || '').toLowerCase();
  const phone = String(patient?.phone || '');
  const id = String(patient?.id || '').toLowerCase();
  const digits = q.replace(/\D/g, '');
  const phoneDigits = phone.replace(/\D/g, '');
  return name.includes(q)
    || phone.toLowerCase().includes(q)
    || (digits.length >= 3 && phoneDigits.includes(digits))
    || id.includes(q);
}
