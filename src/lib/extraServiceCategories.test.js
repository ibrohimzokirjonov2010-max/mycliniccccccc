import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADD_EXTRA_CATEGORY_VALUE,
  ALL_EXTRA_CATEGORY,
  BUILTIN_EXTRA_CATEGORIES,
  EXTRA_SERVICE_CATALOG_MIGRATION_KEY,
  FALLBACK_EXTRA_CATEGORY,
  LEGACY_EXTRA_SERVICE_CATALOG_KEY,
  MAX_EXTRA_CATEGORY_LENGTH,
  addCustomExtraCategory,
  deleteCustomExtraCategory,
  extraCategoryKey,
  extraServiceCatalogStorageKey,
  extraServiceCategoryStorageKey,
  getOrSeedExtraServiceCatalog,
  listCustomExtraCategories,
  listExtraCategoryFilters,
  listExtraCategorySelectOptions,
  readCustomExtraCategories,
  readExtraServiceCatalog,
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

test('apostrophe variants count as the same category name', () => {
  const store = memoryStore();
  assert.equal(extraCategoryKey("Ko'prik"), extraCategoryKey('Ko‘prik'));
  assert.equal(extraCategoryKey('Ko’prik'), extraCategoryKey('Koʻprik'));
  assert.equal(extraCategoryKey('Ko`prik'), extraCategoryKey("Ko'prik"));
  assert.equal(addCustomExtraCategory("Ko'prik", { store, clinicId: 'c1' }).ok, true);
  assert.equal(addCustomExtraCategory('Ko‘prik', { store, clinicId: 'c1' }).error, 'duplicate');
  assert.equal(validateExtraCategoryName('Ko’prik', ["Ko'prik"]).error, 'duplicate');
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
  writeExtraServiceCatalog(services, store, 'c1');
  addCustomExtraCategory('Lazer', { store, clinicId: 'c1', services });
  const deleted = deleteCustomExtraCategory('Lazer', { store, clinicId: 'c1', services });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.moved, 1);
  assert.equal(deleted.services[0].price, 1500000);
  assert.equal(deleted.services[0].category, 'Ortopediya');
  assert.equal(deleted.services[1].price, 250000);
  assert.equal(deleted.services[1].category, FALLBACK_EXTRA_CATEGORY);
  assert.deepEqual(readCustomExtraCategories(store, 'c1'), []);
  assert.equal(JSON.parse(store.getItem(extraServiceCatalogStorageKey('c1')))[1].price, 250000);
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

test('two clinics in one browser stay isolated for catalog and categories', () => {
  const store = memoryStore();
  const clinicAServices = [
    { id: 'zirkon_crown', name: 'Zirkon Karonka', price: 1500000, category: 'Ortopediya' },
    { id: 'bridge_a', name: 'Ko\'prik', price: 900000, category: 'Ko\'prik' },
  ];
  writeExtraServiceCatalog(clinicAServices, store, 'clinic-a');
  addCustomExtraCategory('Lazer', { store, clinicId: 'clinic-a', services: clinicAServices });

  writeExtraServiceCatalog([
    { id: 'zirkon_crown', name: 'Zirkon Karonka', price: 1800000, category: 'Ortopediya' },
  ], store, 'clinic-b');
  addCustomExtraCategory('Implantologiya', { store, clinicId: 'clinic-b' });

  assert.deepEqual(listCustomExtraCategories({ store, clinicId: 'clinic-a' }).slice().sort(), ['Ko\'prik', 'Lazer']);
  assert.deepEqual(listCustomExtraCategories({ store, clinicId: 'clinic-b' }), ['Implantologiya']);
  assert.equal(readExtraServiceCatalog(store, 'clinic-a')[0].price, 1500000);
  assert.equal(readExtraServiceCatalog(store, 'clinic-b')[0].price, 1800000);

  const renamed = renameCustomExtraCategory('Lazer', 'Lazer terapiya', {
    store,
    clinicId: 'clinic-a',
    services: readExtraServiceCatalog(store, 'clinic-a'),
  });
  assert.equal(renamed.ok, true);
  assert.deepEqual(listCustomExtraCategories({ store, clinicId: 'clinic-b' }), ['Implantologiya']);

  const deleted = deleteCustomExtraCategory('Ko\'prik', {
    store,
    clinicId: 'clinic-a',
    services: readExtraServiceCatalog(store, 'clinic-a'),
  });
  assert.equal(deleted.ok, true);
  assert.equal(readExtraServiceCatalog(store, 'clinic-a')[1].category, FALLBACK_EXTRA_CATEGORY);
  assert.equal(readExtraServiceCatalog(store, 'clinic-a')[1].price, 900000);
  assert.equal(readExtraServiceCatalog(store, 'clinic-b')[0].price, 1800000);
  assert.deepEqual(readCustomExtraCategories(store, 'clinic-b'), ['Implantologiya']);
});

test('legacy shared catalog migrates once into the current clinic and stays untouched', () => {
  const legacy = [
    { id: 'zirkon_crown', name: 'Zirkon Karonka', price: 1500000, category: 'Lazer' },
  ];
  const store = memoryStore({
    current_clinic_id: 'clinic-a',
    [LEGACY_EXTRA_SERVICE_CATALOG_KEY]: JSON.stringify(legacy),
  });

  const first = readExtraServiceCatalog(store, 'clinic-a');
  assert.equal(first[0].price, 1500000);
  assert.equal(store.getItem(LEGACY_EXTRA_SERVICE_CATALOG_KEY), JSON.stringify(legacy));
  assert.equal(store.getItem(EXTRA_SERVICE_CATALOG_MIGRATION_KEY), 'clinic-a');
  assert.deepEqual(listCustomExtraCategories({ store, clinicId: 'clinic-a' }), ['Lazer']);

  store.setItem('current_clinic_id', 'clinic-b');
  assert.deepEqual(readExtraServiceCatalog(store, 'clinic-b'), []);
  assert.deepEqual(listCustomExtraCategories({ store, clinicId: 'clinic-b' }), []);
  const seeded = getOrSeedExtraServiceCatalog({
    store,
    clinicId: 'clinic-b',
    defaults: [{ id: 'zirkon_crown', name: 'Zirkon Karonka', price: 1500000, category: 'Ortopediya' }],
  });
  assert.equal(seeded[0].category, 'Ortopediya');
  assert.equal(readExtraServiceCatalog(store, 'clinic-a')[0].category, 'Lazer');
});

test('catalog and category storage refuse to read or write without a clinic id', () => {
  const store = memoryStore({
    [LEGACY_EXTRA_SERVICE_CATALOG_KEY]: JSON.stringify([{ id: 'x', price: 1, category: 'Lazer' }]),
  });
  assert.deepEqual(readExtraServiceCatalog(store, ''), []);
  writeExtraServiceCatalog([{ id: 'y', price: 2 }], store, '');
  assert.equal(store.getItem(extraServiceCatalogStorageKey('clinic-a')), null);
  assert.equal(addCustomExtraCategory('Lazer', { store, clinicId: '' }).error, 'noClinic');
  assert.deepEqual(listCustomExtraCategories({ store, clinicId: '' }), []);
  assert.equal(store.getItem(LEGACY_EXTRA_SERVICE_CATALOG_KEY) != null, true);
});
