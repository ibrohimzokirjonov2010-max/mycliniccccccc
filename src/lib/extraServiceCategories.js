/**
 * Implant extra-service categories.
 *
 * Built-in ids stay fixed. Custom names are clinic data stored next to the
 * existing extra-services catalog (browser storage, keyed by clinic id).
 * There is no extra-services table, so this avoids a schema change.
 */

export const EXTRA_SERVICE_CATALOG_KEY = 'clinic_extra_services_catalog_v2';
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

function defaultStore() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function readClinicId(store = defaultStore()) {
  try {
    return String(store?.getItem?.('current_clinic_id') || store?.getItem?.('clinic_id') || '').trim();
  } catch {
    return '';
  }
}

export function extraServiceCategoryStorageKey(clinicId = readClinicId()) {
  const id = String(clinicId || '').trim() || 'default_clinic';
  return `${EXTRA_SERVICE_CATEGORY_KEY_PREFIX}:${id}`;
}

export function normalizeExtraCategoryName(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

export function extraCategoryKey(value) {
  return normalizeExtraCategoryName(value).toLocaleLowerCase('en-US');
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

export function readCustomExtraCategories(store = defaultStore(), clinicId = readClinicId(store)) {
  try {
    const raw = store?.getItem?.(extraServiceCategoryStorageKey(clinicId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return uniqueCustomNames(Array.isArray(parsed) ? parsed : parsed?.categories);
  } catch {
    return [];
  }
}

export function writeCustomExtraCategories(categories, store = defaultStore(), clinicId = readClinicId(store)) {
  const next = uniqueCustomNames(categories);
  store?.setItem?.(extraServiceCategoryStorageKey(clinicId), JSON.stringify(next));
  return next;
}

export function readExtraServiceCatalog(store = defaultStore()) {
  try {
    const raw = store?.getItem?.(EXTRA_SERVICE_CATALOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeExtraServiceCatalog(services, store = defaultStore()) {
  const list = Array.isArray(services) ? services : [];
  store?.setItem?.(EXTRA_SERVICE_CATALOG_KEY, JSON.stringify(list));
  return list;
}

export function categoriesUsedByServices(services = []) {
  return uniqueCustomNames((services || []).map((row) => row?.category));
}

export function listCustomExtraCategories({
  store = defaultStore(),
  clinicId = readClinicId(store),
  services = readExtraServiceCatalog(store),
} = {}) {
  return uniqueCustomNames([
    ...readCustomExtraCategories(store, clinicId),
    ...categoriesUsedByServices(services),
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
  const clinicId = options.clinicId ?? readClinicId(store);
  const existing = listCustomExtraCategories({ store, clinicId, services: options.services });
  const checked = validateExtraCategoryName(raw, existing);
  if (!checked.ok) return checked;
  const next = writeCustomExtraCategories([...readCustomExtraCategories(store, clinicId), checked.name], store, clinicId);
  return { ok: true, name: checked.name, categories: next };
}

export function renameCustomExtraCategory(fromName, toName, options = {}) {
  const store = options.store || defaultStore();
  const clinicId = options.clinicId ?? readClinicId(store);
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

  const services = Array.isArray(options.services) ? options.services : readExtraServiceCatalog(store);
  const nextServices = services.map((row) => (
    extraCategoryKey(row?.category) === extraCategoryKey(current)
      ? { ...row, category: checked.name }
      : row
  ));
  if (options.persistServices !== false) writeExtraServiceCatalog(nextServices, store);
  return { ok: true, name: checked.name, categories, services: nextServices };
}

export function deleteCustomExtraCategory(rawName, options = {}) {
  const store = options.store || defaultStore();
  const clinicId = options.clinicId ?? readClinicId(store);
  const current = normalizeExtraCategoryName(rawName);
  if (!current || isBuiltinExtraCategory(current)) return { ok: false, error: 'builtin' };

  const stored = readCustomExtraCategories(store, clinicId).filter(
    (name) => extraCategoryKey(name) !== extraCategoryKey(current),
  );
  const categories = writeCustomExtraCategories(stored, store, clinicId);

  const services = Array.isArray(options.services) ? options.services : readExtraServiceCatalog(store);
  let moved = 0;
  const nextServices = services.map((row) => {
    if (extraCategoryKey(row?.category) !== extraCategoryKey(current)) return row;
    moved += 1;
    return { ...row, category: FALLBACK_EXTRA_CATEGORY };
  });
  if (options.persistServices !== false) writeExtraServiceCatalog(nextServices, store);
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
