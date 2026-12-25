import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADD_EXTRA_CATEGORY_VALUE,
  ALL_EXTRA_CATEGORY,
  BUILTIN_EXTRA_CATEGORIES,
  EXTRA_SERVICE_CATALOG_KEY,
  FALLBACK_EXTRA_CATEGORY,
  MAX_EXTRA_CATEGORY_LENGTH,
  addCustomExtraCategory,
  deleteCustomExtraCategory,
  extraServiceCategoryStorageKey,
  listCustomExtraCategories,
  listExtraCategoryFilters,
  listExtraCategorySelectOptions,
  readCustomExtraCategories,
  renameCustomExtraCategory,
  validateExtraCategoryName,
  writeExtraServiceCatalog,
} from './extraServiceCategories.js';

function memoryStore(seed = {}) {
  const data = { ...seed };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    removeItem(key) {
      delete data[key];
    },
    dump() {
      return { ...data };
    },
  };
}

test('custom extra categories are stored under the clinic id', () => {
  const store = memoryStore({ current_clinic_id: 'clinic-a' });
  const added = addCustomExtraCategory('  Lazer  ', { store, clinicId: 'clinic-a' });
  assert.equal(added.ok, true);
  assert.equal(added.name, 'Lazer');
  assert.deepEqual(readCustomExtraCategories(store, 'clinic-a'), ['Lazer']);
  assert.deepEqual(readCustomExtraCategories(store, 'clinic-b'), []);
  assert.equal(store.getItem(extraServiceCategoryStorageKey('clinic-a')), JSON.stringify(['Lazer']));
});

test('add rejects blanks, long names, and duplicates of custom or built-in categories', () => {
  const store = memoryStore();
  assert.equal(validateExtraCategoryName('   ', []).error, 'empty');
  assert.equal(validateExtraCategoryName('x'.repeat(MAX_EXTRA_CATEGORY_LENGTH + 1), []).error, 'tooLong');
  assert.equal(addCustomExtraCategory('ortopediya', { store, clinicId: 'c1' }).error, 'duplicate');
  assert.equal(addCustomExtraCategory('Orthopedics', { store, clinicId: 'c1' }).error, 'duplicate');
  assert.equal(addCustomExtraCategory('Barchasi', { store, clinicId: 'c1' }).error, 'duplicate');
  assert.equal(addCustomExtraCategory('Lazer', { store, clinicId: 'c1' }).ok, true);
  assert.equal(addCustomExtraCategory('  lazer ', { store, clinicId: 'c1' }).error, 'duplicate');
  assert.deepEqual(readCustomExtraCategories(store, 'c1'), ['Lazer']);
});

test('custom categories appear in select options and filter chips', () => {
  const custom = ['Lazer', 'Ortopediya'];
  assert.deepEqual(listExtraCategorySelectOptions(custom), [...BUILTIN_EXTRA_CATEGORIES, 'Lazer']);
  assert.deepEqual(listExtraCategoryFilters(custom), [ALL_EXTRA_CATEGORY, ...BUILTIN_EXTRA_CATEGORIES, 'Lazer']);
  assert.equal(ADD_EXTRA_CATEGORY_VALUE.startsWith('__'), true);
});

test('delete moves services in that custom category to Boshqa and leaves prices unchanged', () => {
  const store = memoryStore();
  const services = [
    { id: 'zirkon_crown', name: 'Zirkon Karonka', price: 1500000, category: 'Ortopediya' },
    { id: 'laser_1', name: 'Lazer tozalash', price: 250000, category: 'Lazer' },
  ];
  writeExtraServiceCatalog(services, store);
  addCustomExtraCategory('Lazer', { store, clinicId: 'c1', services });
  const deleted = deleteCustomExtraCategory('Lazer', { store, clinicId: 'c1', services });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.moved, 1);
  assert.equal(deleted.services[0].price, 1500000);
  assert.equal(deleted.services[0].category, 'Ortopediya');
  assert.equal(deleted.services[1].price, 250000);
  assert.equal(deleted.services[1].category, FALLBACK_EXTRA_CATEGORY);
  assert.deepEqual(readCustomExtraCategories(store, 'c1'), []);
  assert.equal(JSON.parse(store.getItem(EXTRA_SERVICE_CATALOG_KEY))[1].price, 250000);
});

test('built-in categories cannot be renamed or deleted', () => {
  const store = memoryStore();
  assert.equal(renameCustomExtraCategory('Ortopediya', 'Tojlar', { store, clinicId: 'c1' }).error, 'builtin');
  assert.equal(deleteCustomExtraCategory('Boshqa', { store, clinicId: 'c1' }).error, 'builtin');
});

test('rename updates the custom name and matching services', () => {
  const store = memoryStore();
  const services = [{ id: 'laser_1', name: 'Lazer', price: 250000, category: 'Lazer' }];
  addCustomExtraCategory('Lazer', { store, clinicId: 'c1', services });
  const renamed = renameCustomExtraCategory('Lazer', 'Lazer terapiya', { store, clinicId: 'c1', services });
  assert.equal(renamed.ok, true);
  assert.equal(renamed.services[0].category, 'Lazer terapiya');
  assert.equal(renamed.services[0].price, 250000);
  assert.deepEqual(listCustomExtraCategories({ store, clinicId: 'c1', services: renamed.services }), ['Lazer terapiya']);
});
