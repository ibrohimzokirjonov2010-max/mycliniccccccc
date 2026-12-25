const TECH_RE = /\[TECH_DATA\]([\s\S]*?)\[END_TECH\]\n?/g;
const PAID_RE = /\[PAID_SERVICES\][\s\S]*?\[END_PAID_SERVICES\]\n?/g;
const PLAN_RE = /\[\[plan_id:[^\]]+\]\]/g;
const ALLOCATED_RE = /\[ALLOCATED\]/gi;
const LINKED_RE = /Linked to Plan:\s*\S+/gi;

function parseTech(raw) {
  const match = String(raw || '').match(/\[TECH_DATA\]([\s\S]*?)\[END_TECH\]/);
  if (!match) return null;
  try {
    const value = JSON.parse(match[1]);
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

function looksLikeInternal(text) {
  return /\[TECH_DATA\]|"patient_name"|"doctor_id"|"plan_id"|\[ALLOCATED\]|\[\[plan_id:/.test(String(text || ''));
}

/** User note only. Internal JSON never reaches the screen. */
export function noteForDisplay(notes) {
  const raw = String(notes || '');
  const tech = parseTech(raw);
  const user = raw
    .replace(TECH_RE, '')
    .replace(PAID_RE, '')
    .replace(PLAN_RE, '')
    .replace(ALLOCATED_RE, '')
    .replace(LINKED_RE, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (user && !looksLikeInternal(user)) return user;
  if (!tech) return '';
  const bits = [
    tech.plan_name || '',
    tech.tooth ? `${tech.tooth}-tish` : '',
    tech.service_name || '',
  ].map((bit) => String(bit || '').trim()).filter(Boolean);
  return bits.join(' · ');
}

export function namesFromPayment(payment, { patients = [], doctors = [] } = {}) {
  const tech = parseTech(payment?.notes) || {};
  const patient = patients.find((row) => String(row?.id) === String(payment?.patient_id));
  const doctorId = payment?.doctor_id || tech.doctor_id;
  const doctor = doctors.find((row) => String(row?.id) === String(doctorId));
  const patientName = [payment?.patient_name, patient?.full_name, patient?.name, tech.patient_name]
    .map((value) => String(value || '').trim())
    .find((value) => value && value !== 'Bemor' && !looksLikeInternal(value)) || ''; // i18n-allow: stored placeholder patient name
  const doctorName = [doctor?.full_name, doctor?.name, payment?.doctor_name, tech.doctor_name]
    .map((value) => String(value || '').trim())
    .find((value) => value && !looksLikeInternal(value)) || '';
  return { patientName, doctorName };
}
