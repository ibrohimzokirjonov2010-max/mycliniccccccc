import { canonicalPhone } from './phoneNumber.js';
import { clinicParts, parseClinicValue, tashkentToday } from './clinicTime.js';
import { translate } from './appTranslate.js';

const DONE = new Set([
  'completed', 'bajarildi', 'yakunlangan', 'cancelled', 'canceled', 'bekor', 'bekor qilingan', // i18n-allow: stored status alias
]);

export function recallDateKey(value, today = tashkentToday()) {
  const parsed = parseClinicValue(value);
  if (parsed?.dateOnly) return parsed.dateOnly;
  if (parsed instanceof Date) {
    const parts = clinicParts(parsed);
    return parts ? `${parts.year}-${parts.month}-${parts.day}` : '';
  }
  const short = String(value || '').trim().match(/^(\d{1,2})[./](\d{1,2})$/);
  if (!short) return '';
  const day = short[1].padStart(2, '0');
  const month = short[2].padStart(2, '0');
  return `${String(today).slice(0, 4)}-${month}-${day}`;
}

export function recallIsOverdue(recall, today = tashkentToday()) {
  const status = String(recall?.status || '').trim().toLowerCase();
  if (DONE.has(status)) return false;
  const key = recallDateKey(recall?.recall_date, today);
  if (!key) return false;
  return key < today;
}

/** Date wins over a stored "medium" priority, so 22.11 and 25.11 show as overdue. */
export function recallPriority(recall, today = tashkentToday()) {
  if (recallIsOverdue(recall, today)) return 'overdue';
  const stored = String(recall?.priority || '').trim().toLowerCase();
  if (['urgent', 'high', 'medium', 'low'].includes(stored)) return stored;
  const key = recallDateKey(recall?.recall_date, today);
  if (!key) return 'low';
  if (key === today) return 'urgent';
  const soon = recallDateKey(today, today);
  if (!soon) return 'low';
  const [y1, m1, d1] = key.split('-').map(Number);
  const [y2, m2, d2] = soon.split('-').map(Number);
  const days = Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86400000);
  if (days <= 3) return 'high';
  if (days <= 7) return 'medium';
  return 'low';
}

export function patientBelongsToDoctor(patient, doctor) {
  if (!doctor?.id) return true;
  const id = String(doctor.id);
  const name = String(doctor.name || doctor.full_name || '').trim().toLowerCase();
  const fields = [patient?.doctor_id, patient?.main_treatment_provider, patient?.created_by_id, patient?.doctor_name]
    .map((value) => String(value || '').trim())
    .filter(Boolean);
  if (!fields.length) return true;
  return fields.some((value) => value === id || (name && value.toLowerCase() === name));
}

/** One row per id. A doctor sees their own patients and unassigned rows, with a phone to tell names apart. */
export function recallPatientOptions(patients, doctor) {
  const seen = new Set();
  const rows = [];
  for (const patient of patients || []) {
    const id = String(patient?.id || '');
    if (!id || seen.has(id)) continue;
    if (doctor?.id && !patientBelongsToDoctor(patient, doctor)) continue;
    seen.add(id);
    const phone = patient?.phone ? canonicalPhone(patient.phone) : '';
    const name = String(patient.full_name || patient.name || '').trim() || translate('remaining.telegram.defaultPatient');
    rows.push({
      ...patient,
      id,
      optionLabel: phone && phone !== name ? `${name} · ${phone}` : name,
    });
  }
  return rows;
}

export function sortRecalls(rows, { field = 'date', order = 'asc', today = tashkentToday() } = {}) {
  const list = [...(rows || [])];
  const dir = order === 'desc' ? -1 : 1;
  list.sort((a, b) => {
    if (field === 'date') {
      const overdueA = recallIsOverdue(a, today) ? 0 : 1;
      const overdueB = recallIsOverdue(b, today) ? 0 : 1;
      if (overdueA !== overdueB) return overdueA - overdueB;
      const keyA = recallDateKey(a?.recall_date, today) || '9999-99-99';
      const keyB = recallDateKey(b?.recall_date, today) || '9999-99-99';
      if (keyA !== keyB) return keyA < keyB ? -dir : dir;
    }
    if (field === 'priority') {
      const rank = { overdue: 0, urgent: 1, high: 2, medium: 3, low: 4 };
      const left = rank[recallPriority(a, today)] ?? 5;
      const right = rank[recallPriority(b, today)] ?? 5;
      if (left !== right) return order === 'desc' ? right - left : left - right;
    }
    return 0;
  });
  return list;
}
