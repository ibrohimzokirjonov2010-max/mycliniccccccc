/**
 * Single source of truth for clinic tariff checks.
 * Used by desktop and mobile (PlanRoute, nav locks, entity access).
 * Keep this file free of app/alias imports so unit tests can load it in Node.
 */

export const BASIC_FEATURES = [
  'patients', 'appointments', 'payments', 'recalls', 'settings',
  'services', 'treatment_plans', 'debts',
];

export const PRO_FEATURES = [
  ...BASIC_FEATURES,
  'leads', 'expenses', 'payroll', 'inventory', 'reports',
  'no_show', 'treatment_tracking', 'technicians', 'staff',
  'implants', 'marketing', 'cases', 'doctor_accounts',
];

export const PLAN_FEATURES = {
  basic: BASIC_FEATURES,
  pro: PRO_FEATURES,
  premium: [...PRO_FEATURES, 'branches'],
};

export function normalizePlan(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (raw === 'premium' || raw === 'klinika') return 'premium';
  if (raw === 'pro') return 'pro';
  if (raw === 'basic' || raw === 'start') return 'basic';
  return '';
}

export function decodeClinicExtras(clinic) {
  if (!clinic || typeof clinic.logo !== 'string' || !clinic.logo.startsWith('[EXT]')) return clinic;
  const end = clinic.logo.indexOf('[/EXT]');
  if (end < 5) return clinic;
  try {
    const extra = JSON.parse(clinic.logo.slice(5, end));
    return { ...clinic, ...extra };
  } catch {
    return clinic;
  }
}

/** Tariff in the logo wins when the plan column cannot store PREMIUM. */
export function resolveClinicPlan(clinic) {
  const decoded = decodeClinicExtras(clinic);
  const tariff = normalizePlan(decoded?.tariff);
  const column = normalizePlan(decoded?.plan);
  if (tariff) return tariff;
  if (column) return column;
  return 'basic';
}

export function planAllows(plan, feature) {
  const features = PLAN_FEATURES[plan] || PLAN_FEATURES.basic;
  return features.includes(feature);
}

export function planRequiredFor(feature) {
  if (planAllows('basic', feature)) return 'basic';
  if (planAllows('pro', feature)) return 'pro';
  return 'premium';
}

/**
 * A failed or empty clinics SELECT must not downgrade a known plan to basic.
 * Only a successfully read clinic row may change the stored tariff.
 */
export function planAfterServerFetch(data, error, fallback) {
  if (!error && data) return resolveClinicPlan(data);
  return normalizePlan(fallback) || 'basic';
}

/** Prefer a non-basic clinic_plan, then clinic_settings.plan (login cache). */
export function planFromStorage(getItem) {
  const read = typeof getItem === 'function' ? getItem : () => null;
  const stored = normalizePlan(read('clinic_plan'));
  if (stored && stored !== 'basic') return stored;
  try {
    const settings = JSON.parse(read('clinic_settings') || '{}');
    const fromSettings = normalizePlan(settings?.plan);
    if (fromSettings) return fromSettings;
  } catch { /* ignore */ }
  return stored || 'basic';
}

export function isPathLocked(plan, path, pathFeatures) {
  const feature = pathFeatures?.[path];
  if (!feature) return false;
  return !planAllows(plan, feature);
}
