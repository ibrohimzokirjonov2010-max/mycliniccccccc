import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  clinicDateError,
  INVALID_CLINIC_DATE_MESSAGE,
  invalidClinicDateMessage,
  patientDatePayload,
  prepareEntityDateWrites,
  serializeDateOnly,
  serializePatientDateFields,
  toDisplayDateOnly,
  toIsoDateOnly,
} from './clinicDate.js';

test('day after the 12th stays a December day, never a Postgres range error', () => {
  assert.equal(toIsoDateOnly('23.12.2026'), '2026-12-23');
  assert.equal(toDisplayDateOnly('2026-12-23'), '23.12.2026');
  assert.equal(toDisplayDateOnly('23.12.2026'), '23.12.2026');
});

test('day on or before the 12th stays day-first, never month-first', () => {
  assert.equal(toIsoDateOnly('05.12.2026'), '2026-12-05');
  assert.equal(toIsoDateOnly('5.12.2026'), '2026-12-05');
  assert.notEqual(toIsoDateOnly('05.12.2026'), '2026-05-12');
  assert.equal(toDisplayDateOnly('2026-12-05'), '05.12.2026');
});

test('already-ISO dates and ISO timestamps keep the calendar day', () => {
  assert.equal(toIsoDateOnly('2026-12-23'), '2026-12-23');
  assert.equal(toIsoDateOnly('2026-12-05'), '2026-12-05');
  assert.equal(toIsoDateOnly('2026-12-23T00:00:00.000Z'), '2026-12-23');
  assert.equal(toDisplayDateOnly('2026-12-23T19:00:00+00:00'), '23.12.2026');
});

test('empty optional birth date becomes null', () => {
  assert.equal(toIsoDateOnly(''), null);
  assert.equal(toIsoDateOnly('   '), null);
  assert.equal(toIsoDateOnly(null), null);
  assert.equal(serializeDateOnly(''), null);
  assert.equal(serializeDateOnly(null), null);
});

test('invalid date message follows the language at call time', () => {
  const previous = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  try {
    store.set('app_language', 'uz');
    assert.equal(String(INVALID_CLINIC_DATE_MESSAGE), "Sana noto'g'ri. Masalan: 23.12.2026");
    store.set('app_language', 'ru');
    assert.equal(invalidClinicDateMessage(), 'Неверная дата. Например: 23.12.2026');
    assert.equal(`${INVALID_CLINIC_DATE_MESSAGE}`, 'Неверная дата. Например: 23.12.2026');
    store.set('app_language', 'en');
    assert.equal(String(INVALID_CLINIC_DATE_MESSAGE), 'Invalid date. Example: 23.12.2026');
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test('impossible calendar dates are rejected with an Uzbek message', () => {
  assert.equal(toIsoDateOnly('31.02.2026'), '');
  assert.equal(toIsoDateOnly('2026-02-31'), '');
  assert.match(clinicDateError('31.02.2026', { label: "Tug'ilgan sana" }), /noto'g'ri/);
  assert.match(clinicDateError('31.02.2026'), /23\.12\.2026/);
  assert.throws(() => serializeDateOnly('31.02.2026', { label: "Ro'yxat sanasi" }), /noto'g'ri/);
});

test('patient save payload always sends ISO dates or null', () => {
  assert.deepEqual(
    patientDatePayload({ birthDate: '', registrationDate: '23.12.2026' }),
    { birth_date: null, registration_date: '2026-12-23' },
  );
  assert.deepEqual(
    patientDatePayload({ birthDate: '05.12.1990', registrationDate: '2026-12-23' }),
    { birth_date: '1990-12-05', registration_date: '2026-12-23' },
  );
  assert.deepEqual(
    serializePatientDateFields({
      first_name: 'Dentist',
      birth_date: '',
      registration_date: '05.12.2026',
    }),
    { first_name: 'Dentist', birth_date: null, registration_date: '2026-12-05' },
  );
  assert.throws(
    () => patientDatePayload({ birthDate: '31.02.2026', registrationDate: '23.12.2026' }),
    /Tug'ilgan sana noto'g'ri/,
  );
});

test('write guard converts display dates and leaves payment clocks alone', () => {
  const patient = prepareEntityDateWrites('Patient', {
    birth_date: '',
    registration_date: '23.12.2026',
  });
  assert.equal(patient.birth_date, null);
  assert.equal(patient.registration_date, '2026-12-23');

  const appointment = prepareEntityDateWrites('Appointment', { date: '05.12.2026' });
  assert.equal(appointment.date, '2026-12-05');

  const payment = prepareEntityDateWrites('Payment', { date: '2026-12-23T13:13:00.000Z' });
  assert.equal(payment.date, '2026-12-23T13:13:00.000Z');

  assert.throws(
    () => prepareEntityDateWrites('Patient', { registration_date: '31.02.2026' }),
    /noto'g'ri/,
  );
});

test('patient create and edit forms keep registration and birth dates on the ISO path', () => {
  const flow = readFileSync(new URL('../components/patients/NewPatientFlow.jsx', import.meta.url), 'utf8');
  const quick = readFileSync(new URL('../components/patients/QuickPatientModal.jsx', import.meta.url), 'utf8');
  const modal = readFileSync(new URL('../components/patients/PatientModal.jsx', import.meta.url), 'utf8');
  const field = readFileSync(new URL('../components/ui/ClinicDateField.jsx', import.meta.url), 'utf8');
  const api = readFileSync(new URL('../api/base44Client.jsx', import.meta.url), 'utf8');

  assert.match(flow, /registration_date: tashkentToday\(\)/);
  assert.doesNotMatch(flow, /todayDisplayDate/);
  assert.match(flow, /id="new_patient_registration_date"/);
  assert.match(flow, /patientDatePayload/);
  assert.match(quick, /NewPatientFlow/);
  assert.match(quick, /isWalkIn/);
  assert.doesNotMatch(quick, /todayDisplayDate/);
  assert.match(modal, /serializeDateOnly/);
  assert.match(field, /toIsoDateOnly/);
  assert.match(field, /toDisplayDateOnly/);
  assert.match(api, /prepareEntityDateWrites/);
});
