import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildAppointmentWritePayload } from './appointmentWrite.js';
import { appointmentNoteDisplay } from './appointmentNotes.js';
import { jawCatalogSpecs, ensureJawCatalog } from './jawServices.js';
import { isSeedableService, seedableServices } from './serviceSeed.js';
import { messagingUrl, resolveMessagingBaseUrl, sentMessagesFromResponse } from './messagingBackend.js';
import { treatmentPlanCount, uniqueTreatmentPlans } from './treatmentPlanCount.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('edit appointment writes the chosen status and the select sits above the dialog', () => {
  const payload = buildAppointmentWritePayload({
    patient_id: 'p1',
    doctor_id: 'd1',
    date: '23.12.2026',
    time: '10:00',
    duration: 30,
    status: 'Waiting',
    notes: 'Keldi',
  });
  assert.equal(payload.status, 'Waiting');
  assert.equal(payload.date, '2026-12-23');
  assert.equal(buildAppointmentWritePayload({ status: 'Keldi' }).status, 'Waiting');
  assert.equal(buildAppointmentWritePayload({ status: 'Qabulda' }).status, 'In Progress');

  const notes = '[TECH_DATA]{"status":"Scheduled"}[END_TECH]\nIzoh';
  assert.equal(appointmentNoteDisplay(notes), 'Izoh');

  const select = read('../components/ui/select.jsx');
  const dialog = read('../components/ui/dialog.jsx');
  const modal = read('../components/appointments/AppointmentModal.jsx');
  assert.match(dialog, /z-\[120\]/);
  assert.match(select, /z-\[220\]/);
  assert.doesNotMatch(select, /z-\[110\]/);
  assert.match(modal, /buildAppointmentPayload\(form\)/);
  assert.match(modal, /z-\[220\]/);
  assert.match(modal, /status: normalizeAppointmentStatus/);

  const client = read('../api/base44Client.jsx');
  assert.match(client, /tableName === 'appointments'/);
  assert.match(client, /normalizeAppointmentStatus\(cleanPayload\.status\)/);
  assert.match(client, /enriched = \{ \.\.\.enriched, status: r\.status \}/);
});

test('default catalog seeding skips price 0 so Babochka does not 400', async () => {
  const defaults = [
    { name: "Babochka protez — tepa jag'", price: 0 },
    { name: "Protez — tepa jag'", price: 1200000 },
  ];
  assert.equal(isSeedableService(defaults[0]), false);
  assert.deepEqual(seedableServices(defaults).map((row) => row.name), ["Protez — tepa jag'"]);

  const specs = jawCatalogSpecs([]);
  const babochka = specs.filter((row) => /Babochka/.test(row.name));
  assert.equal(babochka.length, 2);
  assert.equal(babochka.every((row) => Number(row.price) === 0), true);

  const created = [];
  await ensureJawCatalog({
    create: async (spec) => {
      created.push(spec);
      return spec;
    },
  }, []);
  assert.equal(created.some((row) => /Babochka/.test(row.name)), false);
  assert.equal(created.every((row) => Number(row.price) > 0), true);

  const client = read('../api/base44Client.jsx');
  const services = read('../pages/Services.jsx');
  assert.match(client, /seedableServices\(DEFAULT_SERVICES_DATA\)/);
  assert.match(services, /isSeedableService\(defaultSvc\)/);
  assert.match(services, /isSeedableService\(svc\)/);
});

test('sent-messages never calls localhost from a production host', () => {
  assert.equal(resolveMessagingBaseUrl({ backendUrl: '', hostname: 'myclinic.uz' }), '');
  assert.equal(resolveMessagingBaseUrl({ backendUrl: 'http://localhost:3000', hostname: 'myclinic.uz' }), '');
  assert.equal(
    resolveMessagingBaseUrl({ backendUrl: 'https://sms.example.com/', hostname: 'myclinic.uz' }),
    'https://sms.example.com',
  );
  assert.equal(
    messagingUrl('/notifications/sent-messages?date=2026-12-23', { backendUrl: '', hostname: 'myclinic.uz' }),
    '/notifications/sent-messages?date=2026-12-23',
  );
  assert.doesNotMatch(
    messagingUrl('/notifications/sent-messages', { backendUrl: '', hostname: 'app.example.com' }),
    /localhost:3000/,
  );
  assert.deepEqual(sentMessagesFromResponse(true, [{ id: 1 }]), [{ id: 1 }]);
  assert.deepEqual(sentMessagesFromResponse(true, '<html>'), []);
  assert.deepEqual(sentMessagesFromResponse(false, { messages: [{ id: 1 }] }), []);

  const page = read('../pages/MobileSentMessages.jsx');
  const sms = read('../pages/MobileSmsSettings.jsx');
  assert.doesNotMatch(page, /localhost:3000/);
  assert.doesNotMatch(sms, /localhost:3000/);
  assert.match(page, /messagingUrl/);
  assert.match(sms, /messagingUrl/);
});

test('patient card counts treatment plans, not duplicate rows or service lines', () => {
  const one = { id: 'plan-1', name: 'Kanal', total_price: 200000, services: [{ service_name: 'Kanal' }, { service_name: 'Plomba' }] };
  assert.equal(treatmentPlanCount([one]), 1);
  assert.equal(treatmentPlanCount([one, { ...one }]), 1);
  assert.equal(treatmentPlanCount([
    one,
    { id: 'svc-line', service_name: 'Plomba', plan_id: 'plan-1' },
  ]), 1);
  assert.equal(uniqueTreatmentPlans([one, { ...one, id: 'plan-1' }]).length, 1);
  assert.equal(treatmentPlanCount([]), 0);

  const profile = read('../pages/PatientProfile.jsx');
  const mobile = read('../pages/MobilePatientProfile.jsx');
  assert.match(profile, /count: treatmentPlanCount\(plans\)/);
  assert.match(profile, /uniqueTreatmentPlans\(rawPlans\)/);
  assert.match(mobile, /uniqueTreatmentPlans\(plansRes/);
  assert.match(mobile, /treatmentPlanCount\(plans\)/);
});
