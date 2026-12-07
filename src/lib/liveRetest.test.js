import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareImplantWrite, stripImplantGhostColumns } from './implantRecord.js';
import { prepareToothRecordWrite } from './toothRecord.js';
import { debtForPatient } from './paymentDebt.js';
import { bookingTimeWarning } from './bookingHours.js';
import { formatClinicTime, parseClinicValue } from './clinicTime.js';

test('implant writes keep the typed unit price and the extra-service columns', () => {
  const prepared = prepareImplantWrite({
    narxi: 1200000,
    hizmat_turi: 'Implant',
    factura: { grandTotal: 1600000 },
    extra_service_prices: { healing_abutment: 100000 },
  });
  assert.equal(prepared.price, 1200000);
  assert.equal(prepared.service_name, 'Implant');
  assert.equal(prepared.hizmat_turi, 'Implant');
  assert.equal('narxi' in prepared, false);
  assert.notEqual(prepared.price, prepared.factura.grandTotal);
  const body = stripImplantGhostColumns({
    ...prepared,
    notes: '[TECH_DATA]{"price":1200000}[END_TECH]',
  });
  assert.equal(body.price, 1200000);
  assert.equal(body.factura.grandTotal, 1600000);
  assert.equal(body.extra_service_prices.healing_abutment, 100000);
  assert.equal(body.hizmat_turi, 'Implant');
  assert.equal('narxi' in body, false);
  assert.match(body.notes, /1200000/);
});

test('tooth chart doctor is stored on the doctor column', () => {
  const row = prepareToothRecordWrite({
    tooth_number: '16',
    condition: 'Missing tooth',
    doctor_name: 'Dr Kamron',
    notes: 'Implant uchun tish olindi',
  });
  assert.equal(row.doctor, 'Dr Kamron');
  assert.equal('doctor_name' in row, false);
  assert.match(row.notes, /tish olindi/);
});

test('the payment dialog and the patient list share one debt figure', () => {
  const plans = [
    { id: 'a', patient_id: 'pat', total_price: 150000, status: 'In Progress' },
    { id: 'b', patient_id: 'pat', total_price: 100000, status: 'In Progress' },
  ];
  const pays = [{ id: 'p', patient_id: 'pat', type: 'Income', amount: 150000, date: '2026-12-01' }];
  assert.equal(debtForPatient(pays, plans, 'pat'), 100000);
});

test('a date-only midnight is not shown as 05:00, and 17:15 Tashkent stays 17:15', () => {
  const midnight = parseClinicValue('2026-12-05T00:00:00.000Z');
  assert.equal(midnight.dateOnly, '2026-12-05');
  assert.equal(formatClinicTime('2026-12-05T00:00:00.000Z'), '');
  assert.equal(formatClinicTime('2026-12-05T12:15:00.000Z'), '17:15');
});

test('a doctor cannot be booked on Saturday or after 18:00 when that is the schedule', () => {
  const hours = {
    1: { active: true, start: '09:00', end: '18:00' },
    2: { active: true, start: '09:00', end: '18:00' },
    3: { active: true, start: '09:00', end: '18:00' },
    4: { active: true, start: '09:00', end: '18:00' },
    5: { active: true, start: '09:00', end: '18:00' },
  };
  assert.match(bookingTimeWarning(hours, '2026-12-05', '10:00'), /dam/);
  assert.match(bookingTimeWarning(hours, '2026-12-07', '18:30'), /Ish vaqti/);
  assert.equal(bookingTimeWarning(hours, '2026-12-07', '10:00'), '');
});

