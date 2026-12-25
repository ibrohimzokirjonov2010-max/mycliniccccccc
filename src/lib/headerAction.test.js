import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

test('HeaderAction is a compact title-row control and icon-only below 360px', () => {
  const source = read('../components/layout/PageHeader.jsx');
  assert.match(source, /export const HeaderAction/);
  assert.match(source, /h-10/);
  assert.match(source, /max-\[359px\]:w-10/);
  assert.match(source, /max-\[359px\]:sr-only/);
  assert.match(source, /aria-label=\{name\}/);
  assert.match(source, /bg-\[#1499AD\]/);
  const header = source.slice(source.indexOf('export function PageHeader'), source.indexOf('export const HeaderAction'));
  assert.match(header, /flex-row/);
  assert.match(header, /truncate/);
  assert.doesNotMatch(header, /flex-col/);
});

test('calendar, patients, payments, services and inventory use the shared header action', () => {
  const pages = [
    ['../pages/MobileAppointmentsV2.jsx', 'appointments.addNew'],
    ['../pages/Appointments.jsx', 'appointments.addNew'],
    ['../pages/MobilePatientsV2.jsx', 'patients.addNew'],
    ['../pages/Patients.jsx', 'patients.addNew'],
    ['../pages/MobilePaymentsV2.jsx', 'payments.addPayment'],
    ['../pages/Payments.jsx', 'payments.addNew'],
    ['../pages/MobileServicesV2.jsx', 'services.mobile.addService'],
    ['../pages/Services.jsx', 'services.newService'],
    ['../pages/MobileInventoryV2.jsx', 'inventory.addNew'],
    ['../pages/Inventory.jsx', 'inventory.addNew'],
    ['../pages/MobileExpenses.jsx', 'expenses.add'],
    ['../pages/Expenses.jsx', 'expenses.add'],
    ['../pages/Staff.jsx', 'staff.addNew'],
    ['../pages/MobileImplants.jsx', 'implants.addNew'],
    ['../pages/Implants.jsx', 'implants.desktop.add'],
  ];
  for (const [file, label] of pages) {
    const source = read(file);
    assert.match(source, /HeaderAction/, file);
    assert.match(source, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), file);
  }
  const calendar = read('../pages/MobileAppointmentsV2.jsx');
  assert.doesNotMatch(calendar, /w-full min-\[480px\]:w-auto/);
  assert.match(calendar, /<PageHeader/);
});
