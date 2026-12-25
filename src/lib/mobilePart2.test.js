import test from 'node:test';
import assert from 'node:assert/strict';
import { cliniciansForActor, doctorCanSeeLead } from './leadAccess.js';
import { financeExpenseTotal, recordInFinancePeriod } from './clinicFinance.js';
import { slotsForDoctors } from './bookingHours.js';
import { buildVisitIndex, lastVisitKey } from './patientVisits.js';
import { dashboardGreetName } from './clinicTime.js';

const doctor = { id: 'doc-1', role: 'doctor', name: 'TEST Kamolov', full_name: 'TEST Kamolov' };
const owner = { id: 'own-1', role: 'owner', name: 'Owner' };

test('a doctor only sees a lead assigned to their id or name', () => {
  assert.equal(doctorCanSeeLead({ assigned_to: 'doc-1', phone: '+998 90 111 22 33' }, doctor), true);
  assert.equal(doctorCanSeeLead({ assigned_to: 'TEST Kamolov', phone: '+998 90 111 22 33' }, doctor), true);
  assert.equal(doctorCanSeeLead({ phone: '+998 90 000 00 00' }, doctor), false);
  assert.equal(doctorCanSeeLead({ assigned_to: 'doc-2', phone: '+998 90 000 00 00' }, doctor), false);
  assert.equal(doctorCanSeeLead({ phone: '+998 90 000 00 00' }, owner), true);
});

test('add-patient doctor list is only the signed-in doctor', () => {
  const list = [{ id: 'doc-1', name: 'A' }, { id: 'doc-2', name: 'B' }];
  assert.deepEqual(cliniciansForActor(list, doctor).map((row) => row.id), ['doc-1']);
  assert.equal(cliniciansForActor(list, owner).length, 2);
});

test('dotted expense dates land in the same month on both finance pages', () => {
  const rows = [
    { date: '2026-12-01', amount: 1000, category: 'rent' },
    { date: '07.12.2026', amount: 491800, category: 'supplies' },
    { date: '2026-11-02', amount: 50, category: 'rent' },
  ];
  const december = rows.filter((row) => recordInFinancePeriod(row, { period: 'month', monthKey: '2026-12' }));
  const figures = financeExpenseTotal(december, { leads: [], hideEstimate: true });
  assert.equal(december.length, 2);
  assert.equal(figures.totalExpense, 492800);
  assert.equal(figures.extraAd, 0);
});

test('doctor grid uses working hours instead of 08:00-00:00', () => {
  const clinic = ['08:00', '09:00', '18:00', '19:00', '00:00'];
  const hours = { 1: { active: true, start: '09:00', end: '18:00' } };
  const monday = '2026-12-07';
  assert.deepEqual(slotsForDoctors([{ workingHours: hours }], monday, clinic), [
    '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00',
  ]);
  assert.deepEqual(slotsForDoctors([{ workingHours: null }], monday, clinic), clinic);
});

test('a patient with no completed visit has no last-visit day', () => {
  const index = buildVisitIndex([
    { patient_id: 'p1', date: '2026-12-07', status: 'scheduled' },
  ], [
    { patient_id: 'p1', created_date: '2026-12-07', status: 'draft' },
  ]);
  assert.equal(lastVisitKey({ id: 'p1', last_visit: '2026-12-07' }, index), '');
  const done = buildVisitIndex([
    { patient_id: 'p1', date: '2026-11-02', status: 'completed' },
  ], []);
  assert.equal(lastVisitKey({ id: 'p1', last_visit: '2026-12-07' }, done), '2026-11-02');
});

test('doctor greeting keeps the full name', () => {
  assert.equal(dashboardGreetName('TEST Kamolov', { doctor: true }), 'Dr. TEST Kamolov');
  assert.equal(dashboardGreetName('Dr. TEST Kamolov', { doctor: true }), 'Dr. TEST Kamolov');
});
