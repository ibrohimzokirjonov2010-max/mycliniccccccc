/**
 * Implant extra-service categories.
 *
 * Built-in ids stay fixed. Custom names and the extra-services catalog are
 * clinic data in browser storage, keyed by clinic id. There is no extra-services
 * table, so this avoids a schema change.
 */

export const LEGACY_EXTRA_SERVICE_CATALOG_KEY = 'clinic_extra_services_catalog_v2';
export const EXTRA_SERVICE_CATALOG_KEY_PREFIX = 'clinic_extra_services_catalog_v3';
export const EXTRA_SERVICE_CATALOG_MIGRATION_KEY = 'clinic_extra_services_catalog_v3_migrated';
export const EXTRA_SERVICE_CATEGORY_KEY_PREFIX = 'clinic_extra_service_categories_v1';
export const ALL_EXTRA_CATEGORY = 'Barchasi'; // i18n-allow: stored catalog category id
export const FALLBACK_EXTRA_CATEGORY = 'Boshqa'; // i18n-allow: stored catalog category id
export const ADD_EXTRA_CATEGORY_VALUE = '__add_extra_category__';
export const MAX_EXTRA_CATEGORY_LENGTH = 40;

export const BUILTIN_EXTRA_CATEGORIES = [
  'Ortopediya', // i18n-allow: stored catalog category id
  'Komponent', // i18n-allow: stored catalog category id
  'Jarrohlik', // i18n-allow: stored catalog category id
  'Regeneratsiya', // i18n-allow: stored catalog category id
  'Boshqa', // i18n-allow: stored catalog category id
];

const BUILTIN_CATEGORY_ALIASES = [
  ALL_EXTRA_CATEGORY,
  ...BUILTIN_EXTRA_CATEGORIES,
  'All',
  'Все',
  'Orthopedics',
  'Ортопедия',
  'Component',
  'Компонент',
  'Surgery',
  'Хирургия',
  'Regeneration',
  'Регенерация',
  'Other',
  'Другое',
];

const APOSTROPHE_VARIANTS = /['\u2018\u2019\u02BB\u02BC\u0060\u00B4]/g;

function defaultStore() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function scopedClinicId(clinicId) {
  return String(clinicId || '').trim();
}

export function readClinicId(store = defaultStore()) {
  try {
    return scopedClinicId(store?.getItem?.('current_clinic_id') || store?.getItem?.('clinic_id') || '');
  } catch {
    return '';
  }
}

export function extraServiceCatalogStorageKey(clinicId) {
  const id = scopedClinicId(clinicId);
  return id ? `${EXTRA_SERVICE_CATALOG_KEY_PREFIX}:${id}` : '';
}

export function extraServiceCategoryStorageKey(clinicId) {
  const id = scopedClinicId(clinicId);
  return id ? `${EXTRA_SERVICE_CATEGORY_KEY_PREFIX}:${id}` : '';
}

export function normalizeExtraCategoryName(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

export function extraCategoryKey(value) {
  return normalizeExtraCategoryName(value)
    .replace(APOSTROPHE_VARIANTS, "'")
    .toLocaleLowerCase('en-US');
}

export function isBuiltinExtraCategory(value) {
  const key = extraCategoryKey(value);
  if (!key) return false;
  return BUILTIN_CATEGORY_ALIASES.some((name) => extraCategoryKey(name) === key);
}

export function isCustomExtraCategory(value, customCategories = []) {
  const key = extraCategoryKey(value);
  if (!key || isBuiltinExtraCategory(value)) return false;
  return (customCategories || []).some((name) => extraCategoryKey(name) === key);
}

function uniqueCustomNames(names) {
  const seen = new Set();
  const out = [];
  for (const raw of names || []) {
    const name = normalizeExtraCategoryName(raw);
    const key = extraCategoryKey(name);
    if (!name || isBuiltinExtraCategory(name) || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

function parseCatalog(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Copy the old shared v2 catalog into the current clinic once.
 * The legacy key stays in place so a failed write or a rollback still has the
 * original prices. A migration marker stops any later clinic from inheriting it.
 */
export function migrateLegacyExtraServiceCatalog(store = defaultStore(), clinicId = readClinicId(store)) {
  const id = scopedClinicId(clinicId);
  if (!store || !id) return false;
  const scopedKey = extraServiceCatalogStorageKey(id);
  if (store.getItem(scopedKey)) return false;
  if (store.getItem(EXTRA_SERVICE_CATALOG_MIGRATION_KEY)) return false;
  const legacy = store.getItem(LEGACY_EXTRA_SERVICE_CATALOG_KEY);
  if (!legacy) return false;
  store.setItem(scopedKey, legacy);
  store.setItem(EXTRA_SERVICE_CATALOG_MIGRATION_KEY, id);
  return true;
}

export function readCustomExtraCategories(store = defaultStore(), clinicId = readClinicId(store)) {
  const key = extraServiceCategoryStorageKey(clinicId);
  if (!store || !key) return [];
  try {
    const raw = store.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return uniqueCustomNames(Array.isArray(parsed) ? parsed : parsed?.categories);
  } catch {
    return [];
  }
}

export function writeCustomExtraCategories(categories, store = defaultStore(), clinicId = readClinicId(store)) {
  const next = uniqueCustomNames(categories);
  const key = extraServiceCategoryStorageKey(clinicId);
  if (!store || !key) return next;
  store.setItem(key, JSON.stringify(next));
  return next;
}

export function readExtraServiceCatalog(store = defaultStore(), clinicId = readClinicId(store)) {
  const id = scopedClinicId(clinicId);
  if (!store || !id) return [];
  migrateLegacyExtraServiceCatalog(store, id);
  return parseCatalog(store.getItem(extraServiceCatalogStorageKey(id)));
}

export function writeExtraServiceCatalog(services, store = defaultStore(), clinicId = readClinicId(store)) {
  const list = Array.isArray(services) ? services : [];
  const key = extraServiceCatalogStorageKey(clinicId);
  if (!store || !key) return list;
  store.setItem(key, JSON.stringify(list));
  return list;
}

export function getOrSeedExtraServiceCatalog({
  store = defaultStore(),
  clinicId = readClinicId(store),
  defaults = [],
} = {}) {
  const id = scopedClinicId(clinicId);
  const seed = Array.isArray(defaults) ? defaults : [];
  if (!store || !id) return seed;
  const existing = readExtraServiceCatalog(store, id);
  if (existing.length > 0) return existing;
  if (seed.length > 0) writeExtraServiceCatalog(seed, store, id);
  return seed;
}

export function categoriesUsedByServices(services = []) {
  return uniqueCustomNames((services || []).map((row) => row?.category));
}

export function listCustomExtraCategories({
  store = defaultStore(),
  clinicId = readClinicId(store),
  services,
} = {}) {
  const id = scopedClinicId(clinicId);
  if (!id) return [];
  const catalog = Array.isArray(services) ? services : readExtraServiceCatalog(store, id);
  return uniqueCustomNames([
    ...readCustomExtraCategories(store, id),
    ...categoriesUsedByServices(catalog),
  ]);
}

export function listExtraCategoryFilters(customCategories = []) {
  return [ALL_EXTRA_CATEGORY, ...BUILTIN_EXTRA_CATEGORIES, ...uniqueCustomNames(customCategories)];
}

export function listExtraCategorySelectOptions(customCategories = []) {
  return [...BUILTIN_EXTRA_CATEGORIES, ...uniqueCustomNames(customCategories)];
}

export function extraCategoryLabel(category, t) {
  const name = normalizeExtraCategoryName(category) || BUILTIN_EXTRA_CATEGORIES[0];
  if (typeof t === 'function' && (name === ALL_EXTRA_CATEGORY || isBuiltinExtraCategory(name) || BUILTIN_EXTRA_CATEGORIES.includes(name))) {
    return t(`remaining.implants.extra.cat.${name}`, name);
  }
  return name;
}

export function validateExtraCategoryName(raw, existingCustom = [], { ignoreName } = {}) {
  const name = normalizeExtraCategoryName(raw);
  if (!name) return { ok: false, error: 'empty' };
  if (name.length > MAX_EXTRA_CATEGORY_LENGTH) return { ok: false, error: 'tooLong' };
  if (isBuiltinExtraCategory(name)) return { ok: false, error: 'duplicate' };
  const ignoreKey = extraCategoryKey(ignoreName);
  const taken = uniqueCustomNames(existingCustom).some((item) => {
    const key = extraCategoryKey(item);
    return key === extraCategoryKey(name) && key !== ignoreKey;
  });
  if (taken) return { ok: false, error: 'duplicate' };
  return { ok: true, name };
}

export function addCustomExtraCategory(raw, options = {}) {
  const store = options.store || defaultStore();
  const clinicId = scopedClinicId(options.clinicId ?? readClinicId(store));
  if (!clinicId) return { ok: false, error: 'noClinic' };
  const existing = listCustomExtraCategories({ store, clinicId, services: options.services });
  const checked = validateExtraCategoryName(raw, existing);
  if (!checked.ok) return checked;
  const next = writeCustomExtraCategories([...readCustomExtraCategories(store, clinicId), checked.name], store, clinicId);
  return { ok: true, name: checked.name, categories: next };
}

export function renameCustomExtraCategory(fromName, toName, options = {}) {
  const store = options.store || defaultStore();
  const clinicId = scopedClinicId(options.clinicId ?? readClinicId(store));
  if (!clinicId) return { ok: false, error: 'noClinic' };
  const current = normalizeExtraCategoryName(fromName);
  if (!current || isBuiltinExtraCategory(current)) return { ok: false, error: 'builtin' };
  const existing = listCustomExtraCategories({ store, clinicId, services: options.services });
  if (!existing.some((name) => extraCategoryKey(name) === extraCategoryKey(current))) {
    return { ok: false, error: 'missing' };
  }
  const checked = validateExtraCategoryName(toName, existing, { ignoreName: current });
  if (!checked.ok) return checked;

  const stored = readCustomExtraCategories(store, clinicId).map((name) => (
    extraCategoryKey(name) === extraCategoryKey(current) ? checked.name : name
  ));
  if (!stored.some((name) => extraCategoryKey(name) === extraCategoryKey(checked.name))) {
    stored.push(checked.name);
  }
  const categories = writeCustomExtraCategories(stored, store, clinicId);

  const services = Array.isArray(options.services) ? options.services : readExtraServiceCatalog(store, clinicId);
  const nextServices = services.map((row) => (
    extraCategoryKey(row?.category) === extraCategoryKey(current)
      ? { ...row, category: checked.name }
      : row
  ));
  if (options.persistServices !== false) writeExtraServiceCatalog(nextServices, store, clinicId);
  return { ok: true, name: checked.name, categories, services: nextServices };
}

export function deleteCustomExtraCategory(rawName, options = {}) {
  const store = options.store || defaultStore();
  const clinicId = scopedClinicId(options.clinicId ?? readClinicId(store));
  if (!clinicId) return { ok: false, error: 'noClinic' };
  const current = normalizeExtraCategoryName(rawName);
  if (!current || isBuiltinExtraCategory(current)) return { ok: false, error: 'builtin' };

  const stored = readCustomExtraCategories(store, clinicId).filter(
    (name) => extraCategoryKey(name) !== extraCategoryKey(current),
  );
  const categories = writeCustomExtraCategories(stored, store, clinicId);

  const services = Array.isArray(options.services) ? options.services : readExtraServiceCatalog(store, clinicId);
  let moved = 0;
  const nextServices = services.map((row) => {
    if (extraCategoryKey(row?.category) !== extraCategoryKey(current)) return row;
    moved += 1;
    return { ...row, category: FALLBACK_EXTRA_CATEGORY };
  });
  if (options.persistServices !== false) writeExtraServiceCatalog(nextServices, store, clinicId);
  return {
    ok: true,
    name: current,
    moved,
    categories: listCustomExtraCategories({ store, clinicId, services: nextServices }),
    storedCategories: categories,
    services: nextServices,
  };
}

export function countServicesInExtraCategory(services, category) {
  const key = extraCategoryKey(category);
  return (services || []).filter((row) => extraCategoryKey(row?.category) === key).length;
}
