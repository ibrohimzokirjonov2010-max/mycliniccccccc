import { translate, currentLanguage } from '../i18n/translate.js';

/**
 * Clinical chart + informed consent helpers stored inside existing patient.notes JSON markers.
 * Does NOT add DB columns — packs into notes with reversible markers.
 *
 * Markers used:
 *   [CLINICAL_CHART_V1]{...json...}[/CLINICAL_CHART_V1]
 *   [CONSENT_V1]{...json...}[/CONSENT_V1]
 *
 * JSON shapes:
 *   clinical: { entries: [{ id, diagnosis, code, procedure, materials, complications, tooth, created_at }] }
 *   consent:  {
 *     given, date: 'YYYY-MM-DD'|null, date_display: 'dd.mm.yyyy',
 *     template_id, template_title, text, note,
 *     patient_signature, doctor_signature, updated_at
 *   }
 */


const CONSENT_TEMPLATE_IDS = ['general', 'implant', 'extraction', 'endo', 'anesthesia'];

function localizedTemplateField(id, field) {
  return {
    get uz() { return translate(`consent.templates.${id}.${field}`, undefined, 'uz'); },
    get ru() { return translate(`consent.templates.${id}.${field}`, undefined, 'ru'); },
    get en() { return translate(`consent.templates.${id}.${field}`, undefined, 'en'); },
  };
}

export const CONSENT_TEMPLATES = CONSENT_TEMPLATE_IDS.map((id) => ({
  id,
  title: localizedTemplateField(id, 'title'),
  text: localizedTemplateField(id, 'text'),
}));

export function consentTemplateById(id) {
  return CONSENT_TEMPLATES.find((row) => row.id === id) || CONSENT_TEMPLATES[0];
}

export function consentTemplateTitle(id, language = currentLanguage()) {
  const row = consentTemplateById(id);
  return translate(`consent.templates.${row.id}.title`, undefined, language);
}

export function consentTemplateText(id, language = currentLanguage()) {
  const row = consentTemplateById(id);
  return translate(`consent.templates.${row.id}.text`, undefined, language);
}

/** A stored title that is still an i18n key is shown in the active language. */
export function displayConsentTitle(entry, language = currentLanguage()) {
  const title = String(entry?.template_title || '').trim();
  const looksLikeKey = /^[a-z0-9_.]+$/i.test(title) && title.includes('.');
  if (title && !looksLikeKey) return title;
  return consentTemplateTitle(entry?.template_id || 'general', language);
}

export function toDisplayDate(value) {
  if (!value) return '';
  const raw = String(value).trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;
  const dmy = raw.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  return dmy ? raw : '';
}

export function toIsoDate(display) {
  const dmy = String(display || '').trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!dmy) return null;
  const day = Number(dmy[1]);
  const month = Number(dmy[2]);
  const year = Number(dmy[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) return null;
  const probe = new Date(year, month - 1, day);
  if (probe.getFullYear() !== year || probe.getMonth() !== month - 1 || probe.getDate() !== day) return null;
  return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
}

export function maskDisplayDate(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean);
  return parts.join('.');
}

const CLINICAL_RE = /\[CLINICAL_CHART_V1\]([\s\S]*?)\[\/CLINICAL_CHART_V1\]/;
const CONSENT_RE = /\[CONSENT_V1\]([\s\S]*?)\[\/CONSENT_V1\]/;

function safeParse(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function parseClinicalChart(notes = '') {
  const m = String(notes || '').match(CLINICAL_RE);
  if (!m) return { entries: [] };
  const data = safeParse(m[1], { entries: [] });
  return { entries: Array.isArray(data.entries) ? data.entries : [] };
}

function historyForStorage(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 20).map((row) => ({
    id: row?.id || '',
    date: row?.date || null,
    date_display: row?.date_display || '',
    template_id: row?.template_id || 'general',
    template_title: row?.template_title || '',
    text: row?.text || '',
    note: row?.note || '',
    patient_signature: row?.patient_signature || '',
    doctor_signature: row?.doctor_signature || '',
    doctor_name: row?.doctor_name || '',
    created_at: row?.created_at || row?.updated_at || null,
  })).filter((row) => row.id || row.patient_signature || row.text);
}

export function emptyConsent() {
  return {
    given: false,
    date: null,
    date_display: '',
    template_id: 'general',
    template_title: '',
    text: '',
    note: '',
    patient_signature: '',
    doctor_signature: '',
    doctor_name: '',
    id: '',
    history: [],
    updated_at: null,
  };
}

export function parseConsent(notes = '') {
  const m = String(notes || '').match(CONSENT_RE);
  if (!m) return emptyConsent();
  const data = safeParse(m[1], {});
  const dateDisplay = data.date_display || toDisplayDate(data.date);
  return {
    given: !!data.given,
    date: data.date || toIsoDate(dateDisplay),
    date_display: dateDisplay,
    template_id: data.template_id || 'general',
    template_title: data.template_title || '',
    text: data.text || '',
    note: data.note || '',
    patient_signature: data.patient_signature || '',
    doctor_signature: data.doctor_signature || '',
    doctor_name: data.doctor_name || '',
    id: data.id || '',
    history: historyForStorage(data.history),
    updated_at: data.updated_at || null,
  };
}

export function stripClinicalMarkers(notes = '') {
  return String(notes || '')
    .replace(CLINICAL_RE, '')
    .replace(CONSENT_RE, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildNotesWithClinical(notes, clinical, consent) {
  const base = stripClinicalMarkers(notes);
  const parts = [];
  if (base) parts.push(base);
  parts.push(`[CLINICAL_CHART_V1]${JSON.stringify({ entries: clinical?.entries || [] })}[/CLINICAL_CHART_V1]`);
  parts.push(`[CONSENT_V1]${JSON.stringify({
    given: !!consent?.given,
    date: consent?.date || null,
    date_display: consent?.date_display || toDisplayDate(consent?.date) || '',
    template_id: consent?.template_id || 'general',
    template_title: consent?.template_title || '',
    text: consent?.text || '',
    note: consent?.note || '',
    patient_signature: consent?.patient_signature || '',
    doctor_signature: consent?.doctor_signature || '',
    doctor_name: consent?.doctor_name || '',
    id: consent?.id || '',
    history: historyForStorage(consent?.history),
    updated_at: consent?.updated_at || new Date().toISOString(),
  })}[/CONSENT_V1]`);
  return parts.join('\n\n');
}

export function createClinicalEntry(partial = {}) {
  return {
    id: `clin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    diagnosis: partial.diagnosis || '',
    prescription: partial.prescription || '',
    code: partial.code || '',
    procedure: partial.procedure || '',
    materials: partial.materials || '',
    complications: partial.complications || '',
    tooth: partial.tooth || null,
    created_at: new Date().toISOString(),
  };
}

export default {
  parseClinicalChart,
  parseConsent,
  stripClinicalMarkers,
  buildNotesWithClinical,
  createClinicalEntry,
  CONSENT_TEMPLATES,
};
