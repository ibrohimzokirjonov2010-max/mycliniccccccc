import { buildNotesWithClinical, parseClinicalChart } from '../utils/clinicalChart.js';

export const CONSENT_HISTORY_LIMIT = 20;

export function isMissingRelationError(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || error || '');
  return code === '42P01'
    || code === 'PGRST205'
    || /does not exist|schema cache|could not find the table/i.test(message);
}

export function consentEntryFrom(consent, extra = {}) {
  const createdAt = extra.created_at || consent?.updated_at || consent?.created_at || new Date().toISOString();
  return {
    id: String(extra.id || consent?.id || `consent-${createdAt}`),
    given: true,
    date: consent?.date || null,
    date_display: consent?.date_display || '',
    template_id: consent?.template_id || 'general',
    template_title: consent?.template_title || '',
    text: consent?.text || '',
    note: consent?.note || '',
    patient_signature: consent?.patient_signature || '',
    doctor_signature: consent?.doctor_signature || '',
    doctor_name: extra.doctor_name || consent?.doctor_name || '',
    created_at: createdAt,
  };
}

export function mergeConsentHistory(lists, limit = CONSENT_HISTORY_LIMIT) {
  const map = new Map();
  for (const list of lists) {
    for (const raw of list || []) {
      if (!raw) continue;
      const entry = consentEntryFrom(raw, {
        id: raw.id,
        created_at: raw.created_at || raw.updated_at,
        doctor_name: raw.doctor_name,
      });
      if (!entry.patient_signature && !entry.text && !entry.doctor_signature) continue;
      map.set(entry.id, { ...map.get(entry.id), ...entry });
    }
  }
  return [...map.values()]
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .slice(0, limit);
}

export function visibleConsentHistory(consent) {
  const current = consent?.patient_signature
    ? [consentEntryFrom(consent, { id: consent.id, created_at: consent.updated_at || consent.created_at })]
    : [];
  return mergeConsentHistory([consent?.history, current]);
}

/**
 * Save the signed consent into patient notes and, when the table exists, the archive.
 * A missing table does not fail the save: the notes copy remains the record.
 */
export async function persistSignedConsent({ patient, consent, doctorName, updatePatient, insertRow }) {
  const entry = consentEntryFrom({ ...consent, doctor_name: doctorName }, { doctor_name: doctorName });
  const history = mergeConsentHistory([consent?.history, [entry]]);
  const next = {
    ...consent,
    ...entry,
    given: true,
    history,
    updated_at: entry.created_at,
  };
  const notes = buildNotesWithClinical(patient?.notes, parseClinicalChart(patient?.notes), next);
  const updated = await updatePatient(patient.id, { notes });
  let storedInTable = false;
  let missingTable = false;
  let tableError = null;
  if (insertRow) {
    try {
      await insertRow(entry, patient);
      storedInTable = true;
    } catch (error) {
      if (isMissingRelationError(error)) missingTable = true;
      else tableError = error;
    }
  }
  return {
    consent: next,
    patient: updated || { ...patient, notes },
    storedInTable,
    missingTable,
    tableError,
  };
}
