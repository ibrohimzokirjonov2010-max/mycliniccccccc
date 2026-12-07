import assert from 'node:assert/strict';
import test from 'node:test';
import { canonicalLeadStatus, leadMatchesStatus, leadStatusChips } from './leadStatus.js';
import { newVisitDateError, visitDateError } from './dateSanity.js';
import { patientBelongsToDoctor, recallDateKey, recallIsOverdue, recallPatientOptions, recallPriority, sortRecalls } from './recallList.js';
import { excludeTestRecords, isTestRecord } from './testRecords.js';
import { isWebsiteSource, websiteActivity } from './websiteSource.js';
import { publicPagePrefix, publicPageUrl } from './publicPageUrl.js';
import { preferClinicAddress, visibleClinicAddress } from './clinicAddress.js';
import { duplicateMatchKey, duplicatePatientLabel, uniquePatientMatches } from './duplicatePatients.js';
import { consentDoctorName } from './consentDoctor.js';
import { branchComparisonRows } from './branchComparison.js';
import { canonicalPhone } from './phoneNumber.js';
import { formatClinicDate } from './clinicTime.js';

test('lead status chips cover every status and sum to the total', () => {
  const leads = [
    ...Array.from({ length: 4 }, () => ({ status: 'new' })),
    ...Array.from({ length: 9 }, () => ({ status: 'converted' })),
    { status: 'Rad etildi' },
  ];
  const { chips, covered, total } = leadStatusChips(leads);
  assert.equal(total, 14);
  assert.equal(covered, 14);
  assert.equal(chips.find((chip) => chip.id === 'lost').count, 1);
  assert.equal(chips.find((chip) => chip.id === 'new').count, 4);
  assert.equal(chips.find((chip) => chip.id === 'contacted').count, 0);
  assert.equal(canonicalLeadStatus('rad etilgan'), 'lost');
  assert.equal(leadMatchesStatus({ status: 'Yo\'qotildi' }, 'lost'), true);
});

test('visit date sanity applies to new input only', () => {
  assert.equal(visitDateError('12.02.2000', '2026-12-07'), 'range');
  assert.equal(visitDateError('2026-12-10', '2026-12-07'), '');
  assert.equal(newVisitDateError('12.02.2000', '12.02.2000', '2026-12-07'), '');
  assert.equal(newVisitDateError('12.02.2000', '', '2026-12-07'), 'range');
  assert.equal(newVisitDateError('2026-12-20', '2026-12-10', '2026-12-07'), '');
});

test('recall picker dedupes by id, shows a phone, and hides another doctor', () => {
  const doctor = { id: 'doc-1', name: 'Malika' };
  const rows = recallPatientOptions([
    { id: 'p1', full_name: 'Odilbek Panda', phone: '998901112233', doctor_id: 'doc-1' },
    { id: 'p1', full_name: 'Odilbek Panda', phone: '998901112233', doctor_id: 'doc-1' },
    { id: 'p2', full_name: 'Odilbek Panda', phone: '998907778899', main_treatment_provider: 'Malika' },
    { id: 'p3', full_name: 'Boshqa', phone: '998900000000', doctor_id: 'doc-2' },
    { id: 'p4', full_name: 'Biriktirilmagan', phone: '' },
  ], doctor);
  assert.deepEqual(rows.map((row) => row.id), ['p1', 'p2', 'p4']);
  assert.match(rows[0].optionLabel, /Odilbek Panda · \+998 90 111 22 33/);
  assert.match(rows[1].optionLabel, /90 777 88 99/);
  assert.equal(patientBelongsToDoctor({ doctor_id: 'doc-2' }, doctor), false);
});

test('overdue recalls use day-month dates and sort first', () => {
  const today = '2026-12-07';
  assert.equal(recallDateKey('22.11.2026', today), '2026-11-22');
  assert.equal(recallDateKey('25.11', today), '2026-11-25');
  const early = { recall_date: '22.11.2026', status: 'Pending', priority: 'medium' };
  const later = { recall_date: '2026-12-20', status: 'Pending', priority: 'low' };
  assert.equal(recallIsOverdue(early, today), true);
  assert.equal(recallPriority(early, today), 'overdue');
  assert.equal(recallIsOverdue({ ...early, status: 'Completed' }, today), false);
  const sorted = sortRecalls([later, early], { field: 'date', order: 'asc', today });
  assert.equal(sorted[0].recall_date, '22.11.2026');
});

test('no-show values use the shared date and phone format', () => {
  assert.equal(formatClinicDate('2026-11-09'), '09.11.2026');
  assert.equal(canonicalPhone('998900001102'), '+998 90 000 11 02');
});

test('website source matches Veb-sayt leads and ignores a bare appointment id', () => {
  assert.equal(isWebsiteSource('Veb-sayt'), true);
  assert.equal(isWebsiteSource('website_template'), true);
  assert.equal(isWebsiteSource('Telefon'), false);
  const activity = websiteActivity({
    leads: [
      { id: 'l1', name: 'Ali', source: 'Veb-sayt', created_date: '2026-12-02' },
      { id: 'l2', name: 'Vali', source: 'Instagram', created_date: '2026-12-03' },
    ],
    appointments: [{ id: 'a1', patient_name: 'Kim', source: 'clinic', appointment_id: 'APT-1' }],
  });
  assert.equal(activity.leadCount, 1);
  assert.equal(activity.bookings, 0);
  assert.equal(activity.lastLead.name, 'Ali');
});

test('TEST rows and is_test stay out of statistics only', () => {
  const rows = [
    { name: 'TEST Lid', source: 'Facebook' },
    { name: 'test bemor' },
    { name: 'Ali', is_test: true },
    { name: 'Contest', source: 'Call' },
    { name: 'Malika' },
  ];
  assert.equal(isTestRecord(rows[0]), true);
  assert.equal(isTestRecord(rows[3]), false);
  assert.deepEqual(excludeTestRecords(rows).map((row) => row.name), ['Contest', 'Malika']);
});

test('duplicate warning lists one patient and keeps a stable key', () => {
  const rows = [
    { id: 'p1', full_name: 'Odilbek Panda', phone: '998901112233' },
    { id: 'p1', full_name: 'Odilbek Panda', phone: '+998 90 111 22 33' },
    { id: 'p9', full_name: 'Odilbek Panda', phone: '998901112233' },
  ];
  assert.equal(uniquePatientMatches(rows).length, 1);
  assert.equal(duplicatePatientLabel(rows), 'Odilbek Panda (+998 90 111 22 33)');
  assert.equal(duplicateMatchKey(rows), duplicateMatchKey([rows[0]]));
});

test('public page uses one origin for the slug and the preview', () => {
  const previous = globalThis.window;
  globalThis.window = { location: { origin: 'https://app-shahobidin-4.vercel.app' } };
  assert.equal(publicPageUrl('klinika'), 'https://app-shahobidin-4.vercel.app/p/klinika');
  assert.equal(publicPagePrefix(), 'app-shahobidin-4.vercel.app/p/');
  globalThis.window = previous;
});

test('clinic address ignores a value that is only the clinic name', () => {
  assert.equal(visibleClinicAddress({ name: 'Ibrohim Dent', address: 'Ibrohim Dent' }), '');
  assert.equal(visibleClinicAddress({ name: 'Ibrohim Dent', address: 'Yunusobod 12' }), 'Yunusobod 12');
  assert.equal(preferClinicAddress('Yunusobod 12', 'Ibrohim Dent', 'Ibrohim Dent'), 'Yunusobod 12');
});

test('e-consent uses the patient doctor instead of Demo Admin', () => {
  const name = consentDoctorName({
    patient: { main_treatment_provider: 'doc-2' },
    user: { name: 'Demo Admin', role: 'admin' },
    doctors: [{ id: 'doc-2', name: 'Malika Karimova' }],
  });
  assert.equal(name, 'Malika Karimova');
  assert.equal(consentDoctorName({
    patient: {},
    user: { name: 'Demo Admin', role: 'admin' },
  }), '');
});

test('branch comparison needs more than one real branch and keeps unassigned on the primary', () => {
  assert.equal(branchComparisonRows({
    branches: [{ id: '1', name: 'Asosiy', is_primary: true }],
    payments: [],
    patients: [],
    appointments: [],
    monthKey: '2026-12',
  }).length, 0);
  const rows = branchComparisonRows({
    branches: [
      { id: '1', name: 'Asosiy', is_primary: true },
      { id: '2', name: 'Chilonzor' },
      { id: 'primary-x', name: 'Ghost' },
    ],
    payments: [
      { branch_id: '2', type: 'income', amount: 100000, date: '2026-12-02' },
      { type: 'income', amount: 50000, date: '2026-12-03' },
    ],
    patients: [{ branch_id: '2' }, {}],
    appointments: [{ branch_id: '1', date: '2026-12-01' }, { date: '2026-12-04' }],
    monthKey: '2026-12',
  });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].revenue, 50000);
  assert.equal(rows[0].patients, 1);
  assert.equal(rows[0].appointments, 2);
  assert.equal(rows[1].revenue, 100000);
  assert.equal(rows[1].appointments, 0);
});
