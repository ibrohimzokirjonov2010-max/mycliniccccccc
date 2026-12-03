import assert from 'node:assert/strict';
import test from 'node:test';
import { parseConsent } from '../utils/clinicalChart.js';
import { mergeConsentHistory, persistSignedConsent, visibleConsentHistory } from './patientConsent.js';

test('signed consent history round-trips through patient notes', async () => {
  const patient = { id: 'patient-1', notes: 'Allergiya: penitsillin' };
  let saved = null;
  const result = await persistSignedConsent({
    patient,
    consent: {
      template_id: 'general',
      template_title: 'Umumiy davolash',
      text: 'Roziman',
      date: '2026-12-03',
      date_display: '03.12.2026',
      patient_signature: 'data:image/png;base64,patient',
      doctor_signature: 'data:image/png;base64,doctor',
      history: [],
    },
    doctorName: 'Dr. Ali',
    updatePatient: async (_id, patch) => {
      saved = patch;
      return { ...patient, ...patch };
    },
    insertRow: async () => {
      const error = new Error('Could not find the table public.patient_consents in the schema cache');
      error.code = 'PGRST205';
      throw error;
    },
  });

  assert.equal(result.missingTable, true);
  assert.equal(result.storedInTable, false);
  assert.match(saved.notes, /Allergiya: penitsillin/);
  assert.match(saved.notes, /\[CONSENT_V1\]/);
  const parsed = parseConsent(saved.notes);
  assert.equal(parsed.given, true);
  assert.equal(parsed.doctor_name, 'Dr. Ali');
  assert.equal(parsed.history.length, 1);
  assert.equal(visibleConsentHistory(parsed).length, 1);
  assert.equal(mergeConsentHistory([parsed.history, parsed.history]).length, 1);
});
