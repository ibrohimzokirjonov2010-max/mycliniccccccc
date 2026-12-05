import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canonicalImplantPrice,
  normalizeImplantRead,
  prepareImplantWrite,
} from './implantRecord.js';
import { normalizeInventoryRead, prepareInventoryWrite } from './inventoryPrice.js';
import { accessDecision, doctorMaySeeNav } from './roleNav.js';
import { errorBoundaryShouldReset } from './errorBoundaryReset.js';
import { missingColumnMustSurface, surfacedMissingColumnError } from '../api/missingColumn.js';

test('implant price is one number: price, then narxi, then a non-zero legacy cost', () => {
  assert.equal(canonicalImplantPrice({ price: 3000000, narxi: 1500000, cost: 900000 }), 3000000);
  assert.equal(canonicalImplantPrice({ narxi: '1 500 000', cost: 900000 }), 1500000);
  assert.equal(canonicalImplantPrice({ cost: 900000 }), 900000);
  assert.equal(canonicalImplantPrice({ cost: 0 }), null);
  assert.equal(canonicalImplantPrice({}), null);
});

test('implant writes store narxi in price and do not send narxi', () => {
  const row = prepareImplantWrite({
    narxi: 2500000,
    service_name: 'Implant',
    tooth_data_map: { 36: { price: 2500000 } },
  });
  assert.equal(row.price, 2500000);
  assert.equal('narxi' in row, false);
  assert.equal(row.service_name, 'Implant');
  const read = normalizeImplantRead({ price: 2500000, cost: 1 });
  assert.equal(read.price, 2500000);
  assert.equal(read.narxi, 2500000);
});

test('inventory price_per_unit is stored as price and read back under both names', () => {
  const written = prepareInventoryWrite({ name: 'Filtek', price_per_unit: 450000, quantity: 2 });
  assert.equal(written.price, 450000);
  assert.equal('price_per_unit' in written, false);
  const read = normalizeInventoryRead({ name: 'Filtek', price: 450000, quantity: 2 });
  assert.equal(read.price, 450000);
  assert.equal(read.price_per_unit, 450000);
  assert.equal(canonicalFromZero(read), 450000);
});

function canonicalFromZero(row) {
  return row.price_per_unit;
}

test('a missing implant or inventory price column is reported instead of dropped', () => {
  assert.equal(missingColumnMustSurface('Implant', 'price'), true);
  assert.equal(missingColumnMustSurface('Implant', 'tooth_data_map'), true);
  assert.equal(missingColumnMustSurface('Implant', 'factura'), false);
  assert.equal(missingColumnMustSurface('Inventory', 'price_per_unit'), true);
  assert.equal(missingColumnMustSurface('Patient', 'price'), false);
  const error = surfacedMissingColumnError('Implant', 'price');
  assert.equal(error.code, 'PGRST204');
  assert.match(error.message, /price/);
  assert.match(error.message, /tashlab yuborilmadi/);
});

test('a doctor does not open clinic finance, and a denied page is not a login redirect', () => {
  const doctor = { role: 'doctor' };
  assert.equal(accessDecision({ user: doctor, pageKey: 'payments' }), 'denied');
  assert.equal(accessDecision({ user: doctor, pageKey: 'debts' }), 'denied');
  assert.equal(accessDecision({ user: doctor, pageKey: 'expenses' }), 'denied');
  assert.equal(accessDecision({ user: doctor, pageKey: 'reports' }), 'denied');
  assert.equal(accessDecision({ user: doctor, pageKey: 'staff' }), 'denied');
  assert.equal(accessDecision({ user: doctor, pageKey: 'patients' }), 'allow');
  assert.equal(accessDecision({ user: null, pageKey: 'expenses' }), 'login');
  assert.equal(doctorMaySeeNav(doctor, '/payments'), false);
  assert.equal(doctorMaySeeNav(doctor, '/debts'), false);
  assert.equal(doctorMaySeeNav(doctor, '/patients'), true);
  const granted = { role: 'doctor', page_access: { payments: true } };
  assert.equal(accessDecision({ user: granted, pageKey: 'payments' }), 'allow');
  assert.equal(doctorMaySeeNav(granted, '/payments'), true);
  assert.equal(accessDecision({ user: { role: 'receptionist' }, pageKey: 'payments' }), 'allow');
  assert.equal(accessDecision({ user: { role: 'receptionist' }, pageKey: 'expenses' }), 'denied');
  assert.equal(accessDecision({ user: { role: 'admin' }, pageKey: 'staff' }), 'allow');
});

test('the page error clears when the path changes and retry is a new mount key', () => {
  assert.equal(errorBoundaryShouldReset('/services', '/staff', true), true);
  assert.equal(errorBoundaryShouldReset('/services', '/services', true), false);
  assert.equal(errorBoundaryShouldReset('/services', '/staff', false), false);
});
