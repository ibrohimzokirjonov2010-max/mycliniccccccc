import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADD_EXTRA_CATEGORY_VALUE,
  ALL_EXTRA_CATEGORY,
  BUILTIN_EXTRA_CATEGORIES,
  EXTRA_CATEGORY_STATE_VERSION,
  EXTRA_SERVICE_CATALOG_MIGRATION_KEY,
  FALLBACK_EXTRA_CATEGORY,
  LEGACY_EXTRA_SERVICE_CATALOG_KEY,
  MAX_EXTRA_CATEGORY_LENGTH,
  addCustomExtraCategory,
  deleteCustomExtraCategory,
  extraCategoryKey,
  extraServiceCatalogStorageKey,
  extraServiceCategoryStorageKey,
  extraServiceMatchesCategory,
  getOrSeedExtraServiceCatalog,
  listClinicExtraCategories,
  listCustomExtraCategories,
  listExtraCategoryFilters,
  listExtraCategorySelectOptions,
  readClinicExtraCategoryState,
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
  assert.deepEqual(listClinicExtraCategories({ store, clinicId: 'clinic-a' }), [...BUILTIN_EXTRA_CATEGORIES, 'Lazer']);
  const stored = JSON.parse(store.getItem(extraServiceCategoryStorageKey('clinic-a')));
  assert.equal(stored.version, EXTRA_CATEGORY_STATE_VERSION);
  assert.equal(stored.categories.includes('Lazer'), true);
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

test('clinic categories appear in select options and filter chips', () => {
  const clinic = [...BUILTIN_EXTRA_CATEGORIES, 'Lazer'];
  assert.deepEqual(listExtraCategorySelectOptions(clinic), clinic);
  assert.deepEqual(listExtraCategoryFilters(clinic), [ALL_EXTRA_CATEGORY, ...clinic]);
  assert.equal(ADD_EXTRA_CATEGORY_VALUE.startsWith('__'), true);
});

test('legacy custom-only arrays still load with the built-in defaults', () => {
  const store = memoryStore({
    [extraServiceCategoryStorageKey('c1')]: JSON.stringify(['Lazer']),
  });
  assert.deepEqual(listClinicExtraCategories({ store, clinicId: 'c1' }), [...BUILTIN_EXTRA_CATEGORIES, 'Lazer']);
  assert.deepEqual(readCustomExtraCategories(store, 'c1'), ['Lazer']);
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
  assert.equal(deleted.fallback, FALLBACK_EXTRA_CATEGORY);
  assert.equal(deleted.services[0].price, 1500000);
  assert.equal(deleted.services[0].category, 'Ortopediya');
  assert.equal(deleted.services[1].price, 250000);
  assert.equal(deleted.services[1].category, FALLBACK_EXTRA_CATEGORY);
  assert.deepEqual(readCustomExtraCategories(store, 'c1'), []);
  assert.equal(JSON.parse(store.getItem(extraServiceCatalogStorageKey('c1')))[1].price, 250000);
});

test('built-in categories can be renamed and matching services follow the new name', () => {
  const store = memoryStore();
  const services = [
    { id: 'zirkon_crown', name: 'Zirkon Karonka', price: 1500000, category: 'Ortopediya' },
    { id: 'en_crown', name: 'English crown', price: 900000, category: 'Orthopedics' },
    { id: 'ru_crown', name: 'Russian crown', price: 800000, category: 'Ортопедия' },
  ];
  writeExtraServiceCatalog(services, store, 'c1');
  const renamed = renameCustomExtraCategory('Ortopediya', 'Tojlar', { store, clinicId: 'c1', services });
  assert.equal(renamed.ok, true);
  assert.equal(renamed.name, 'Tojlar');
  assert.deepEqual(renamed.services.map((row) => row.category), ['Tojlar', 'Tojlar', 'Tojlar']);
  assert.equal(renamed.services[0].price, 1500000);
  assert.equal(listClinicExtraCategories({ store, clinicId: 'c1', services: renamed.services }).includes('Ortopediya'), false);
  assert.equal(listClinicExtraCategories({ store, clinicId: 'c1', services: renamed.services }).includes('Tojlar'), true);
});

test('renamed and deleted built-in categories stay that way after reload', () => {
  const store = memoryStore();
  const services = [
    { id: 'zirkon_crown', name: 'Zirkon Karonka', price: 1500000, category: 'Ortopediya' },
    { id: 'open_sinus', name: 'Ochiq sinus-lifting', price: 2500000, category: 'Jarrohlik' },
  ];
  writeExtraServiceCatalog(services, store, 'c1');
  const renamed = renameCustomExtraCategory('Jarrohlik', 'Operatsiya', { store, clinicId: 'c1', services });
  assert.equal(renamed.ok, true);

  const reloadedAfterRename = readClinicExtraCategoryState(store, 'c1');
  assert.equal(reloadedAfterRename.categories.includes('Jarrohlik'), false);
  assert.equal(reloadedAfterRename.categories.includes('Operatsiya'), true);
  assert.equal(readExtraServiceCatalog(store, 'c1')[1].category, 'Operatsiya');

  const deleted = deleteCustomExtraCategory('Ortopediya', {
    store,
    clinicId: 'c1',
    services: readExtraServiceCatalog(store, 'c1'),
  });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.services[0].category, FALLBACK_EXTRA_CATEGORY);

  const reloadedAfterDelete = listClinicExtraCategories({
    store,
    clinicId: 'c1',
    services: readExtraServiceCatalog(store, 'c1'),
  });
  assert.equal(reloadedAfterDelete.includes('Ortopediya'), false);
  assert.equal(reloadedAfterDelete.includes('Operatsiya'), true);
  assert.equal(reloadedAfterDelete.includes('Boshqa'), true);
});

test('deleting a built-in category with services reassigns them and keeps prices', () => {
  const store = memoryStore();
  const services = [
    { id: 'zirkon_crown', name: 'Zirkon Karonka', price: 1500000, category: 'Orthopedics' },
    { id: 'standard_abutment', name: 'Standart Abutment', price: 300000, category: 'Komponent' },
  ];
  writeExtraServiceCatalog(services, store, 'c1');
  const deleted = deleteCustomExtraCategory('Ortopediya', { store, clinicId: 'c1', services });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.moved, 1);
  assert.equal(deleted.services[0].category, FALLBACK_EXTRA_CATEGORY);
  assert.equal(deleted.services[0].price, 1500000);
  assert.equal(deleted.services[1].category, 'Komponent');
});

test('deleting Boshqa moves its services to a remaining category', () => {
  const store = memoryStore();
  const services = [{ id: 'other_1', name: 'Boshqa ish', price: 100000, category: 'Boshqa' }];
  writeExtraServiceCatalog(services, store, 'c1');
  const deleted = deleteCustomExtraCategory('Boshqa', { store, clinicId: 'c1', services });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.fallback, 'Ortopediya');
  assert.equal(deleted.services[0].category, 'Ortopediya');
  assert.equal(listClinicExtraCategories({ store, clinicId: 'c1' }).includes('Boshqa'), false);
});

test('the last remaining category cannot be deleted', () => {
  const store = memoryStore();
  for (const name of ['Komponent', 'Jarrohlik', 'Regeneratsiya', 'Boshqa']) {
    assert.equal(deleteCustomExtraCategory(name, { store, clinicId: 'c1' }).ok, true);
  }
  assert.deepEqual(listClinicExtraCategories({ store, clinicId: 'c1' }), ['Ortopediya']);
  assert.equal(deleteCustomExtraCategory('Ortopediya', { store, clinicId: 'c1' }).error, 'last');
  assert.deepEqual(listClinicExtraCategories({ store, clinicId: 'c1' }), ['Ortopediya']);
});

test('rename rejects duplicate names case-insensitively, including uz/ru/en aliases', () => {
  const store = memoryStore();
  addCustomExtraCategory('Lazer', { store, clinicId: 'c1' });
  assert.equal(renameCustomExtraCategory('Lazer', 'ortopediya', { store, clinicId: 'c1' }).error, 'duplicate');
  assert.equal(renameCustomExtraCategory('Ortopediya', 'Surgery', { store, clinicId: 'c1' }).error, 'duplicate');
  assert.equal(renameCustomExtraCategory('Lazer', 'LAZER', { store, clinicId: 'c1' }).ok, true);
});

test('uz/ru/en category aliases match the same built-in filter', () => {
  assert.equal(extraServiceMatchesCategory({ category: 'Orthopedics' }, 'Ortopediya'), true);
  assert.equal(extraServiceMatchesCategory({ category: 'Ортопедия' }, 'Ortopediya'), true);
  assert.equal(extraServiceMatchesCategory({ category: 'Component' }, 'Komponent'), true);
  assert.equal(extraServiceMatchesCategory({ category: 'Хирургия' }, 'Jarrohlik'), true);
  assert.equal(extraServiceMatchesCategory({ category: 'Regeneration' }, 'Regeneratsiya'), true);
  assert.equal(extraServiceMatchesCategory({ category: 'Other' }, 'Boshqa'), true);
  assert.equal(extraServiceMatchesCategory({ category: 'Lazer' }, 'Ortopediya'), false);
});

test('catalog load normalizes mismatched uz/ru/en category names', () => {
  const store = memoryStore();
  writeExtraServiceCatalog([
    { id: 'zirkon_crown', name: 'Zirkon Karonka', price: 1500000, category: 'Orthopedics' },
    { id: 'metal_crown', name: 'Metallokeramika Karonka', price: 800000, category: 'Ортопедия' },
  ], store, 'c1');
  const loaded = getOrSeedExtraServiceCatalog({ store, clinicId: 'c1' });
  assert.deepEqual(loaded.map((row) => row.category), ['Ortopediya', 'Ortopediya']);
  assert.equal(readExtraServiceCatalog(store, 'c1')[0].category, 'Ortopediya');
});

test('rename updates the custom name and matching services', () => {
  const store = memoryStore();
  const services = [{ id: 'laser_1', name: 'Lazer', price: 250000, category: 'Lazer' }];
  addCustomExtraCategory('Lazer', { store, clinicId: 'c1', services });
  const renamed = renameCustomExtraCategory('Lazer', 'Lazer terapiya', { store, clinicId: 'c1', services });
  assert.equal(renamed.ok, true);
  assert.equal(renamed.services[0].category, 'Lazer terapiya');
  assert.equal(renamed.services[0].price, 250000);
  assert.equal(listCustomExtraCategories({ store, clinicId: 'c1', services: renamed.services }).includes('Lazer terapiya'), true);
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

  assert.deepEqual(
    listClinicExtraCategories({ store, clinicId: 'clinic-a' }).filter((name) => !BUILTIN_EXTRA_CATEGORIES.includes(name)).slice().sort(),
    ['Ko\'prik', 'Lazer'],
  );
  assert.deepEqual(
    listClinicExtraCategories({ store, clinicId: 'clinic-b' }).filter((name) => !BUILTIN_EXTRA_CATEGORIES.includes(name)),
    ['Implantologiya'],
  );
  assert.equal(readExtraServiceCatalog(store, 'clinic-a')[0].price, 1500000);
  assert.equal(readExtraServiceCatalog(store, 'clinic-b')[0].price, 1800000);

  const renamed = renameCustomExtraCategory('Lazer', 'Lazer terapiya', {
    store,
    clinicId: 'clinic-a',
    services: readExtraServiceCatalog(store, 'clinic-a'),
  });
  assert.equal(renamed.ok, true);
  assert.equal(listClinicExtraCategories({ store, clinicId: 'clinic-b' }).includes('Implantologiya'), true);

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
  assert.equal(listCustomExtraCategories({ store, clinicId: 'clinic-a' }).includes('Lazer'), true);

  store.setItem('current_clinic_id', 'clinic-b');
  assert.deepEqual(readExtraServiceCatalog(store, 'clinic-b'), []);
  assert.deepEqual(listCustomExtraCategories({ store, clinicId: 'clinic-b' }), BUILTIN_EXTRA_CATEGORIES);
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
