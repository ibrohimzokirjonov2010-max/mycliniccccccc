import test from 'node:test';
import assert from 'node:assert/strict';
import { filterAppointmentServices, autoCategorizeAppointmentService } from './appointmentServiceFilter.js';

const catalog = [
  { id: '1', name: 'Kanal davolash (3 kanal)', price: 400000, category: 'TERAPIYA( ENDO +PLOMBA)' },
  { id: '1b', name: 'Kanal davolash (3 kanal)', price: 400000, category: 'TERAPIYA( ENDO +PLOMBA)' },
  { id: '2', name: '4 kanalli tish davolash', price: 340000, category: 'TERAPIYA( ENDO +PLOMBA)' },
  { id: '3', name: 'Pulpotomiya', price: 450000, category: 'TERAPIYA( ENDO +PLOMBA)' },
  { id: '4', name: 'Tish sug\'urish', price: 180000 },
  { id: '5', name: '', price: 10 },
];

test('dedupes the same name and price and skips a blank name', () => {
  const { groups, categories } = filterAppointmentServices(catalog);
  const items = groups.flatMap(([, rows]) => rows);
  assert.equal(items.length, 4);
  assert.deepEqual(categories, ['TERAPIYA( ENDO +PLOMBA)', 'XIRURGIYA']);
  assert.equal(autoCategorizeAppointmentService('Tish sug\'urish'), 'XIRURGIYA');
});

test('search matches the service name only', () => {
  const { groups } = filterAppointmentServices(catalog, { query: 'kanal' });
  const names = groups.flatMap(([, rows]) => rows.map((row) => row.name));
  assert.deepEqual(names, ['Kanal davolash (3 kanal)', '4 kanalli tish davolash']);
});

test('category chip keeps the search inside that category', () => {
  const { groups, categories } = filterAppointmentServices(catalog, {
    query: 'tish',
    category: 'XIRURGIYA',
  });
  assert.deepEqual(categories, ['TERAPIYA( ENDO +PLOMBA)', 'XIRURGIYA']);
  assert.deepEqual(groups.map(([cat]) => cat), ['XIRURGIYA']);
  assert.equal(groups[0][1][0].name, 'Tish sug\'urish');
});

test('an unknown category yields an empty list and keeps the chip set', () => {
  const { groups, categories } = filterAppointmentServices(catalog, { category: 'ORTODONTIYA' });
  assert.equal(groups.length, 0);
  assert.equal(categories.length, 2);
});
