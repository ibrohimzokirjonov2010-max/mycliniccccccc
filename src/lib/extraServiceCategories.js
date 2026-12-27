/**
 * Implant extra-service categories.
 *
 * Built-in names are the seed list. Each clinic can rename or delete any
 * category, including those defaults. The clinic list and extra-services
 * catalog live in browser storage, keyed by clinic id. There is no
 * extra-services table, so this avoids a schema change.
 */

export const LEGACY_EXTRA_SERVICE_CATALOG_KEY = 'clinic_extra_services_catalog_v2';
export const EXTRA_SERVICE_CATALOG_KEY_PREFIX = 'clinic_extra_services_catalog_v3';
export const EXTRA_SERVICE_CATALOG_MIGRATION_KEY = 'clinic_extra_services_catalog_v3_migrated';
export const EXTRA_SERVICE_CATEGORY_KEY_PREFIX = 'clinic_extra_service_categories_v1';
export const ALL_EXTRA_CATEGORY = 'Barchasi'; // i18n-allow: stored catalog category id
export const FALLBACK_EXTRA_CATEGORY = 'Boshqa'; // i18n-allow: stored catalog category id
export const ADD_EXTRA_CATEGORY_VALUE = '__add_extra_category__';
export const MAX_EXTRA_CATEGORY_LENGTH = 40;
export const EXTRA_CATEGORY_STATE_VERSION = 2;

export const BUILTIN_EXTRA_CATEGORIES = [
  'Ortopediya', // i18n-allow: stored catalog category id
  'Komponent', // i18n-allow: stored catalog category id
  'Jarrohlik', // i18n-allow: stored catalog category id
  'Regeneratsiya', // i18n-allow: stored catalog category id
  'Boshqa', // i18n-allow: stored catalog category id
];

const ALL_CATEGORY_ALIASES = [
  ALL_EXTRA_CATEGORY,
  'All',
  'Все',
];

const BUILTIN_ALIAS_GROUPS = [
  { canonical: 'Ortopediya', aliases: ['Ortopediya', 'Orthopedics', 'Ортопедия'] }, // i18n-allow: stored catalog category id
  { canonical: 'Komponent', aliases: ['Komponent', 'Component', 'Компонент'] }, // i18n-allow: stored catalog category id
  { canonical: 'Jarrohlik', aliases: ['Jarrohlik', 'Surgery', 'Хирургия'] }, // i18n-allow: stored catalog category id
  { canonical: 'Regeneratsiya', aliases: ['Regeneratsiya', 'Regeneration', 'Регенерация'] }, // i18n-allow: stored catalog category id
  { canonical: 'Boshqa', aliases: ['Boshqa', 'Other', 'Другое'] }, // i18n-allow: stored catalog category id
];

const BUILTIN_CATEGORY_ALIASES = [
  ...ALL_CATEGORY_ALIASES,
  ...BUILTIN_ALIAS_GROUPS.flatMap((group) => group.aliases),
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

export function isAllExtraCategory(value) {
  const key = extraCategoryKey(value);
  if (!key) return false;
  return ALL_CATEGORY_ALIASES.some((name) => extraCategoryKey(name) === key);
}

export function builtinCanonicalExtraCategory(value) {
  const key = extraCategoryKey(value);
  if (!key) return '';
  const group = BUILTIN_ALIAS_GROUPS.find((item) => (
    item.aliases.some((alias) => extraCategoryKey(alias) === key)
  ));
  return group?.canonical || '';
}

export function isBuiltinExtraCategory(value) {
  const key = extraCategoryKey(value);
  if (!key) return false;
  return BUILTIN_CATEGORY_ALIASES.some((name) => extraCategoryKey(name) === key);
}

function aliasesForBuiltin(canonical) {
  const group = BUILTIN_ALIAS_GROUPS.find((item) => item.canonical === canonical);
  return group ? group.aliases : [canonical];
}

function defaultAliasMap(categories = BUILTIN_EXTRA_CATEGORIES) {
  const aliases = {};
  for (const name of categories) {
    aliases[extraCategoryKey(name)] = name;
  }
  for (const builtin of BUILTIN_EXTRA_CATEGORIES) {
    const current = categories.find((name) => extraCategoryKey(name) === extraCategoryKey(builtin));
    if (!current) continue;
    for (const alias of aliasesForBuiltin(builtin)) {
      aliases[extraCategoryKey(alias)] = current;
    }
  }
  return aliases;
}

function defaultClinicCategoryState() {
  return {
    version: EXTRA_CATEGORY_STATE_VERSION,
    categories: [...BUILTIN_EXTRA_CATEGORIES],
    aliases: defaultAliasMap(BUILTIN_EXTRA_CATEGORIES),
  };
}

function uniqueClinicCategoryNames(names) {
  const seen = new Set();
  const out = [];
  for (const raw of names || []) {
    const name = normalizeExtraCategoryName(raw);
    const key = extraCategoryKey(name);
    if (!name || isAllExtraCategory(name) || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

function uniqueCustomNames(names) {
  return uniqueClinicCategoryNames(names).filter((name) => !isBuiltinExtraCategory(name));
}

function hydrateAliases(categories, storedAliases = {}) {
  const aliases = defaultAliasMap(categories);
  for (const [rawKey, rawValue] of Object.entries(storedAliases || {})) {
    const key = extraCategoryKey(rawKey);
    const value = normalizeExtraCategoryName(rawValue);
    if (!key || !value) continue;
    aliases[key] = value;
  }
  for (const name of categories) {
    aliases[extraCategoryKey(name)] = name;
  }
  for (const [key, value] of Object.entries(aliases)) {
    if (!categories.some((name) => extraCategoryKey(name) === extraCategoryKey(value))) {
      delete aliases[key];
    }
  }
  return aliases;
}

function clinicStateFromCategories(categories, storedAliases = {}) {
  const next = uniqueClinicCategoryNames(categories);
  const safe = next.length > 0 ? next : [FALLBACK_EXTRA_CATEGORY];
  return {
    version: EXTRA_CATEGORY_STATE_VERSION,
    categories: safe,
    aliases: hydrateAliases(safe, storedAliases),
  };
}

export function resolveExtraCategoryName(value, state = defaultClinicCategoryState()) {
  const name = normalizeExtraCategoryName(value);
  if (!name || isAllExtraCategory(name)) return name;
  const categories = state?.categories || [];
  const aliases = state?.aliases || {};
  const key = extraCategoryKey(name);
  const byName = categories.find((item) => extraCategoryKey(item) === key);
  if (byName) return byName;
  const aliased = aliases[key];
  if (aliased) {
    const match = categories.find((item) => extraCategoryKey(item) === extraCategoryKey(aliased));
    if (match) return match;
  }
  const builtin = builtinCanonicalExtraCategory(name);
  if (builtin) {
    const current = categories.find((item) => extraCategoryKey(item) === extraCategoryKey(builtin));
    if (current) return current;
    const renamed = aliases[extraCategoryKey(builtin)];
    if (renamed) {
      const match = categories.find((item) => extraCategoryKey(item) === extraCategoryKey(renamed));
      if (match) return match;
    }
  }
  return name;
}

export function extraCategoriesMatch(left, right, state) {
  if (isAllExtraCategory(left) || isAllExtraCategory(right)) {
    return isAllExtraCategory(left) && isAllExtraCategory(right);
  }
  const resolvedState = state || defaultClinicCategoryState();
  const a = extraCategoryKey(resolveExtraCategoryName(left, resolvedState) || left);
  const b = extraCategoryKey(resolveExtraCategoryName(right, resolvedState) || right);
  return Boolean(a) && a === b;
}

export function extraServiceMatchesCategory(service, selectedCategory, state) {
  if (isAllExtraCategory(selectedCategory)) return true;
  return extraCategoriesMatch(service?.category, selectedCategory, state);
}

export function isCustomExtraCategory(value, customCategories = []) {
  const key = extraCategoryKey(value);
  if (!key || isBuiltinExtraCategory(value)) return false;
  return (customCategories || []).some((name) => extraCategoryKey(name) === key);
}

export function isEditableExtraCategory(value, clinicCategories = []) {
  if (!value || isAllExtraCategory(value)) return false;
  const key = extraCategoryKey(value);
  if (!key) return false;
  return (clinicCategories || []).some((name) => extraCategoriesMatch(name, value));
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

function parseCategoryState(raw) {
  if (!raw) return defaultClinicCategoryState();
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return clinicStateFromCategories([...BUILTIN_EXTRA_CATEGORIES, ...uniqueCustomNames(parsed)]);
    }
    if (parsed && typeof parsed === 'object') {
      const stored = Array.isArray(parsed.categories) ? parsed.categories : [];
      if (parsed.version === EXTRA_CATEGORY_STATE_VERSION || stored.length > 0) {
        return clinicStateFromCategories(stored, parsed.aliases || {});
      }
    }
    return defaultClinicCategoryState();
  } catch {
    return defaultClinicCategoryState();
  }
}

export function readClinicExtraCategoryState(store = defaultStore(), clinicId = readClinicId(store)) {
  const key = extraServiceCategoryStorageKey(clinicId);
  if (!store || !key) return defaultClinicCategoryState();
  try {
    return parseCategoryState(store.getItem(key));
  } catch {
    return defaultClinicCategoryState();
  }
}

export function writeClinicExtraCategoryState(state, store = defaultStore(), clinicId = readClinicId(store)) {
  const next = clinicStateFromCategories(state?.categories || [], state?.aliases || {});
  const key = extraServiceCategoryStorageKey(clinicId);
  if (!store || !key) return next;
  store.setItem(key, JSON.stringify(next));
  return next;
}

export function readCustomExtraCategories(store = defaultStore(), clinicId = readClinicId(store)) {
  const key = extraServiceCategoryStorageKey(clinicId);
  if (!store || !key) return [];
  try {
    const raw = store.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return uniqueCustomNames(parsed);
    const state = parseCategoryState(raw);
    return uniqueClinicCategoryNames(state.categories).filter((name) => (
      !BUILTIN_EXTRA_CATEGORIES.some((builtin) => extraCategoryKey(builtin) === extraCategoryKey(name))
    ));
  } catch {
    return [];
  }
}

export function writeCustomExtraCategories(categories, store = defaultStore(), clinicId = readClinicId(store)) {
  const current = readClinicExtraCategoryState(store, clinicId);
  const custom = uniqueCustomNames(categories);
  const kept = current.categories.filter((name) => (
    !custom.some((item) => extraCategoryKey(item) === extraCategoryKey(name))
    && !uniqueCustomNames(current.categories).some((item) => extraCategoryKey(item) === extraCategoryKey(name))
  ));
  const next = writeClinicExtraCategoryState({
    categories: uniqueClinicCategoryNames([...kept, ...custom]),
    aliases: current.aliases,
  }, store, clinicId);
  return readCustomExtraCategories(store, clinicId) || uniqueCustomNames(next.categories);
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

export function normalizeExtraServiceCatalog(services, store = defaultStore(), clinicId = readClinicId(store)) {
  const state = readClinicExtraCategoryState(store, clinicId);
  let changed = false;
  const next = (Array.isArray(services) ? services : []).map((row) => {
    if (!row || typeof row !== 'object') return row;
    const resolved = resolveExtraCategoryName(row.category, state)
      || (state.categories.includes(FALLBACK_EXTRA_CATEGORY) ? FALLBACK_EXTRA_CATEGORY : state.categories[0]);
    if (!resolved || resolved === row.category) return row;
    changed = true;
    return { ...row, category: resolved };
  });
  return { services: next, changed, state };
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
  const source = existing.length > 0 ? existing : seed;
  if (source.length === 0) return source;
  const normalized = normalizeExtraServiceCatalog(source, store, id);
  if (existing.length === 0 || normalized.changed) {
    writeExtraServiceCatalog(normalized.services, store, id);
  }
  return normalized.services;
}

export function categoriesUsedByServices(services = [], state = defaultClinicCategoryState()) {
  return uniqueClinicCategoryNames((services || []).map((row) => (
    resolveExtraCategoryName(row?.category, state) || row?.category
  )));
}

export function listClinicExtraCategories({
  store = defaultStore(),
  clinicId = readClinicId(store),
  services,
} = {}) {
  const id = scopedClinicId(clinicId);
  if (!id) return [];
  const state = readClinicExtraCategoryState(store, id);
  const catalog = Array.isArray(services) ? services : readExtraServiceCatalog(store, id);
  return uniqueClinicCategoryNames([
    ...state.categories,
    ...categoriesUsedByServices(catalog, state),
  ]);
}

export function listCustomExtraCategories(options = {}) {
  return listClinicExtraCategories(options);
}

export function listExtraCategoryFilters(clinicCategories = []) {
  const categories = uniqueClinicCategoryNames(
    clinicCategories.length > 0 ? clinicCategories : BUILTIN_EXTRA_CATEGORIES,
  );
  return [ALL_EXTRA_CATEGORY, ...categories];
}

export function listExtraCategorySelectOptions(clinicCategories = []) {
  return uniqueClinicCategoryNames(
    clinicCategories.length > 0 ? clinicCategories : BUILTIN_EXTRA_CATEGORIES,
  );
}

export function defaultAssignableExtraCategory(clinicCategories = []) {
  const categories = listExtraCategorySelectOptions(clinicCategories);
  const orthopedics = categories.find((name) => extraCategoryKey(name) === extraCategoryKey('Ortopediya'));
  return orthopedics || categories[0] || FALLBACK_EXTRA_CATEGORY;
}

export function extraCategoryLabel(category, t) {
  const name = normalizeExtraCategoryName(category) || BUILTIN_EXTRA_CATEGORIES[0];
  if (typeof t === 'function' && (isAllExtraCategory(name) || BUILTIN_EXTRA_CATEGORIES.includes(name))) {
    const keyName = isAllExtraCategory(name) ? ALL_EXTRA_CATEGORY : name;
    return t(`remaining.implants.extra.cat.${keyName}`, name);
  }
  if (typeof t === 'function' && isBuiltinExtraCategory(name)) {
    const canonical = builtinCanonicalExtraCategory(name);
    if (canonical) return t(`remaining.implants.extra.cat.${canonical}`, name);
  }
  return name;
}

function categoryTaken(name, existingCategories, ignoreName, state) {
  const resolvedState = state || clinicStateFromCategories(existingCategories);
  const key = extraCategoryKey(resolveExtraCategoryName(name, resolvedState) || name);
  const ignoreKey = extraCategoryKey(resolveExtraCategoryName(ignoreName, resolvedState) || ignoreName);
  return uniqueClinicCategoryNames(existingCategories).some((item) => {
    const itemKey = extraCategoryKey(resolveExtraCategoryName(item, resolvedState) || item);
    return itemKey === key && itemKey !== ignoreKey;
  });
}

export function validateExtraCategoryName(raw, existingCategories = [], { ignoreName, state } = {}) {
  const name = normalizeExtraCategoryName(raw);
  if (!name) return { ok: false, error: 'empty' };
  if (name.length > MAX_EXTRA_CATEGORY_LENGTH) return { ok: false, error: 'tooLong' };
  if (isAllExtraCategory(name)) return { ok: false, error: 'duplicate' };
  if (categoryTaken(name, existingCategories, ignoreName, state)) {
    return { ok: false, error: 'duplicate' };
  }
  return { ok: true, name };
}

function persistNormalizedCatalog(services, store, clinicId) {
  const normalized = normalizeExtraServiceCatalog(services, store, clinicId);
  writeExtraServiceCatalog(normalized.services, store, clinicId);
  return normalized.services;
}

export function addCustomExtraCategory(raw, options = {}) {
  const store = options.store || defaultStore();
  const clinicId = scopedClinicId(options.clinicId ?? readClinicId(store));
  if (!clinicId) return { ok: false, error: 'noClinic' };
  const existing = listClinicExtraCategories({ store, clinicId, services: options.services });
  const state = readClinicExtraCategoryState(store, clinicId);
  const checked = validateExtraCategoryName(raw, existing, { state });
  if (!checked.ok) return checked;
  const nextState = writeClinicExtraCategoryState({
    categories: [...state.categories, checked.name],
    aliases: { ...state.aliases, [extraCategoryKey(checked.name)]: checked.name },
  }, store, clinicId);
  return {
    ok: true,
    name: checked.name,
    categories: listClinicExtraCategories({ store, clinicId, services: options.services }),
    storedCategories: nextState.categories,
  };
}

function retargetAliases(aliases, fromName, toName) {
  const fromKey = extraCategoryKey(fromName);
  const next = { ...(aliases || {}) };
  for (const [key, value] of Object.entries(next)) {
    if (extraCategoryKey(value) === fromKey) next[key] = toName;
  }
  next[fromKey] = toName;
  next[extraCategoryKey(toName)] = toName;
  const builtin = builtinCanonicalExtraCategory(fromName);
  if (builtin) {
    for (const alias of aliasesForBuiltin(builtin)) {
      next[extraCategoryKey(alias)] = toName;
    }
    next[extraCategoryKey(builtin)] = toName;
  }
  return next;
}

export function renameExtraCategory(fromName, toName, options = {}) {
  const store = options.store || defaultStore();
  const clinicId = scopedClinicId(options.clinicId ?? readClinicId(store));
  if (!clinicId) return { ok: false, error: 'noClinic' };
  const state = readClinicExtraCategoryState(store, clinicId);
  const current = resolveExtraCategoryName(fromName, state);
  if (!current) return { ok: false, error: 'missing' };
  const existing = listClinicExtraCategories({ store, clinicId, services: options.services });
  if (!existing.some((name) => extraCategoryKey(name) === extraCategoryKey(current))) {
    return { ok: false, error: 'missing' };
  }
  const checked = validateExtraCategoryName(toName, existing, { ignoreName: current, state });
  if (!checked.ok) return checked;

  const nextState = writeClinicExtraCategoryState({
    categories: state.categories.map((name) => (
      extraCategoryKey(name) === extraCategoryKey(current) ? checked.name : name
    )),
    aliases: retargetAliases(state.aliases, current, checked.name),
  }, store, clinicId);

  const services = Array.isArray(options.services) ? options.services : readExtraServiceCatalog(store, clinicId);
  const nextServices = services.map((row) => (
    extraCategoriesMatch(row?.category, current, state)
      ? { ...row, category: checked.name }
      : row
  ));
  if (options.persistServices !== false) writeExtraServiceCatalog(nextServices, store, clinicId);
  return {
    ok: true,
    name: checked.name,
    categories: listClinicExtraCategories({ store, clinicId, services: nextServices }),
    storedCategories: nextState.categories,
    services: nextServices,
  };
}

export function renameCustomExtraCategory(fromName, toName, options = {}) {
  return renameExtraCategory(fromName, toName, options);
}

export function fallbackExtraCategoryAfterDelete(deletedName, clinicCategories = []) {
  const remaining = uniqueClinicCategoryNames(clinicCategories).filter(
    (name) => extraCategoryKey(name) !== extraCategoryKey(deletedName),
  );
  const fallback = remaining.find((name) => extraCategoryKey(name) === extraCategoryKey(FALLBACK_EXTRA_CATEGORY));
  return fallback || remaining[0] || '';
}

export function deleteExtraCategory(rawName, options = {}) {
  const store = options.store || defaultStore();
  const clinicId = scopedClinicId(options.clinicId ?? readClinicId(store));
  if (!clinicId) return { ok: false, error: 'noClinic' };
  const state = readClinicExtraCategoryState(store, clinicId);
  const current = resolveExtraCategoryName(rawName, state);
  if (!current) return { ok: false, error: 'missing' };

  const existing = listClinicExtraCategories({ store, clinicId, services: options.services });
  if (!existing.some((name) => extraCategoryKey(name) === extraCategoryKey(current))) {
    return { ok: false, error: 'missing' };
  }
  if (existing.length <= 1) return { ok: false, error: 'last' };

  const remaining = state.categories.filter((name) => extraCategoryKey(name) !== extraCategoryKey(current));
  const fallback = fallbackExtraCategoryAfterDelete(current, remaining.length ? remaining : existing);
  if (!fallback) return { ok: false, error: 'last' };

  const nextAliases = { ...state.aliases };
  for (const [key, value] of Object.entries(nextAliases)) {
    if (extraCategoryKey(value) === extraCategoryKey(current) || key === extraCategoryKey(current)) {
      delete nextAliases[key];
    }
  }

  const nextState = writeClinicExtraCategoryState({
    categories: remaining.length ? remaining : existing.filter((name) => extraCategoryKey(name) !== extraCategoryKey(current)),
    aliases: nextAliases,
  }, store, clinicId);

  const services = Array.isArray(options.services) ? options.services : readExtraServiceCatalog(store, clinicId);
  let moved = 0;
  const nextServices = services.map((row) => {
    if (!extraCategoriesMatch(row?.category, current, state)) return row;
    moved += 1;
    return { ...row, category: fallback };
  });
  if (options.persistServices !== false) writeExtraServiceCatalog(nextServices, store, clinicId);
  return {
    ok: true,
    name: current,
    moved,
    fallback,
    categories: listClinicExtraCategories({ store, clinicId, services: nextServices }),
    storedCategories: nextState.categories,
    services: nextServices,
  };
}

export function deleteCustomExtraCategory(rawName, options = {}) {
  return deleteExtraCategory(rawName, options);
}

export function countServicesInExtraCategory(services, category, state) {
  return (services || []).filter((row) => extraServiceMatchesCategory(row, category, state)).length;
}

export function persistNormalizedExtraServiceCatalog(store = defaultStore(), clinicId = readClinicId(store)) {
  const catalog = readExtraServiceCatalog(store, clinicId);
  if (!catalog.length) return catalog;
  return persistNormalizedCatalog(catalog, store, clinicId);
}
