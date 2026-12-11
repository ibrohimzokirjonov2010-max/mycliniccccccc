/**
 * Server-side clinic id. Existing ids (demo_clinic, ava-dent, qa_test_1811)
 * are never rewritten. New ids are a latin slug of the clinic name.
 * Uniqueness is on the normalized form: "-" and "_" compare equal (api/auth.js norm()).
 */

export const CLINIC_ID_MAX = 40;
export const CLINIC_ID_FALLBACK = 'clinic';

export const RESERVED_CLINIC_IDS = new Set([
  'admin', 'api', 'www', 'login', 'register', 'superadmin',
]);

const CYRILLIC = {
  а: 'a', б: 'b', в: 'v', г: 'g', ғ: 'g', д: 'd', е: 'e', ё: 'yo',
  ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', қ: 'q', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ў: 'o',
  ф: 'f', х: 'x', ҳ: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh',
  ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

const APOSTROPHES = /[ʻʼ'`‘’´ʹ]/g;

export function normClinicId(id) {
  return String(id || '').toLowerCase().trim().replace(/-/g, '_');
}

function transliterate(value) {
  let out = '';
  for (const ch of value) out += CYRILLIC[ch] !== undefined ? CYRILLIC[ch] : ch;
  return out;
}

export function slugifyClinicName(name) {
  let slug = transliterate(String(name || '').toLowerCase());
  slug = slug.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  slug = slug.replace(APOSTROPHES, '');
  slug = slug.replace(/[^a-z0-9]+/g, '-').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '');
  if (slug.length > CLINIC_ID_MAX) slug = slug.slice(0, CLINIC_ID_MAX).replace(/-+$/g, '');
  return slug || CLINIC_ID_FALLBACK;
}

function withSuffix(root, n) {
  const suffix = n === 1 ? '' : `-${n}`;
  let stem = root;
  if (suffix && stem.length + suffix.length > CLINIC_ID_MAX) {
    stem = stem.slice(0, CLINIC_ID_MAX - suffix.length).replace(/-+$/g, '');
  }
  const id = `${stem}${suffix}`;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) return '';
  return id;
}

/** Next free id. `takenNorms` holds normClinicId() values, including underscore variants. */
export function nextClinicId(name, takenNorms) {
  const root = slugifyClinicName(name);
  const taken = takenNorms instanceof Set ? takenNorms : new Set(takenNorms || []);
  for (let n = 1; n <= 500; n += 1) {
    const id = withSuffix(root, n);
    if (!id || RESERVED_CLINIC_IDS.has(id)) continue;
    if (taken.has(normClinicId(id))) continue;
    return id;
  }
  return withSuffix(CLINIC_ID_FALLBACK, 500);
}
