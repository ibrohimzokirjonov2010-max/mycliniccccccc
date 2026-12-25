import { ensureClinicSession, supabase } from '@/api/supabaseClient';
import { shouldAbandonSession } from '@/lib/authSession';
import { clinicIdFromAccessToken } from '@/lib/authSession';
import { assertClinicNotExpired } from '@/lib/clinicExpiry';
import { safeLocalStorage as localStorage } from '@/utils/safeStorage';
import { translate } from '@/i18n/translate';
import {
  PLAN_FEATURES,
  decodeClinicExtras,
  isPathLocked as pathLocked,
  normalizePlan,
  planAfterServerFetch,
  planAllows,
  planFromStorage,
  planRequiredFor,
  resolveClinicPlan,
} from '@/lib/planAccess';

export {
  PLAN_FEATURES,
  decodeClinicExtras,
  normalizePlan,
  planAfterServerFetch,
  planAllows,
  planFromStorage,
  planRequiredFor,
  resolveClinicPlan,
};

export const CLINIC_SESSION_EVENT = 'shifo:clinic-session';

const FEATURE_LABEL_KEYS = {
  patients: 'navigation.patients',
  appointments: 'navigation.appointments',
  payments: 'navigation.payments',
  recalls: 'navigation.recalls',
  leads: 'navigation.leads',
  settings: 'navigation.settings',
  expenses: 'navigation.expenses',
  payroll: 'navigation.payroll',
  services: 'navigation.services',
  inventory: 'navigation.inventory',
  reports: 'navigation.reports',
  treatment_plans: 'navigation.treatmentPlans',
  no_show: 'navigation.noShow',
  treatment_tracking: 'navigation.treatmentTracking',
  debts: 'navigation.debts',
  technicians: 'navigation.technicians',
  staff: 'navigation.staff',
  implants: 'navigation.implants',
  marketing: 'navigation.marketing',
  cases: 'navigation.cases',
  doctor_accounts: 'remaining.register.doctorAccounts',
  branches: 'settings.tabs.branches',
};

export const FEATURE_LABELS = {};
for (const feature of Object.keys(FEATURE_LABEL_KEYS)) {
  Object.defineProperty(FEATURE_LABELS, feature, {
    enumerable: true,
    configurable: true,
    get() { return translate(FEATURE_LABEL_KEYS[feature]); },
  });
}

const PRO_EXTRA_KEYS = [
  'remaining.register.proImplants',
  'remaining.register.proStaff',
  'remaining.register.proInventory',
  'remaining.register.proLeads',
  'remaining.register.proMarketing',
  'remaining.register.proDoctorAccess',
];

function proExtraLabels() {
  return PRO_EXTRA_KEYS.map((key) => translate(key));
}

export const PRO_EXTRA_LABELS = {
  map(fn, thisArg) { return proExtraLabels().map(fn, thisArg); },
  forEach(fn, thisArg) { return proExtraLabels().forEach(fn, thisArg); },
  [Symbol.iterator]() { return proExtraLabels()[Symbol.iterator](); },
  get length() { return PRO_EXTRA_KEYS.length; },
};

export const PATH_FEATURES = {
  '/implants': 'implants',
  '/marketing': 'marketing',
  '/cases': 'cases',
  '/technicians': 'technicians',
  '/expenses': 'expenses',
  '/payroll': 'payroll',
  '/inventory': 'inventory',
  '/reports': 'reports',
  '/no-show': 'no_show',
  '/treatment-tracking': 'treatment_tracking',
  '/staff': 'staff',
  '/leads': 'leads',
};

const SERVER_PLAN_CACHE = new Map();

export function isPathLocked(plan, path) {
  return pathLocked(plan, path, PATH_FEATURES);
}

export function readClinicPlan() {
  return planFromStorage((key) => localStorage.getItem(key));
}

export function subscribeClinicPlan(listener) {
  const handler = () => listener(readClinicPlan());
  window.addEventListener(CLINIC_SESSION_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(CLINIC_SESSION_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function clearClinicSessionCache() {
  localStorage.removeItem('clinic_settings');
  localStorage.removeItem('clinic_plan');
  window.dispatchEvent(new CustomEvent(CLINIC_SESSION_EVENT, { detail: { clinic: null, plan: 'basic' } }));
}

export function applyClinicSession(clinic) {
  if (!clinic?.id) return 'basic';
  const plan = resolveClinicPlan(clinic);
  SERVER_PLAN_CACHE.set(String(clinic.id).toLowerCase(), { plan, at: Date.now() });
  localStorage.setItem('clinic_id', clinic.id);
  localStorage.setItem('current_clinic_id', clinic.id);
  localStorage.setItem('clinic_plan', plan);
  try {
    const previous = JSON.parse(localStorage.getItem('clinic_settings') || '{}');
    const sameClinic = previous?.id && String(previous.id).toLowerCase() === String(clinic.id).toLowerCase();
    localStorage.setItem('clinic_settings', JSON.stringify({
      id: clinic.id,
      name: clinic.name || '',
      phone: clinic.phone || '',
      address: clinic.address || '',
      logo: sameClinic ? (clinic.logo || previous.logo || null) : (clinic.logo || null),
      subtitle: clinic.subtitle || '',
      plan,
      monthly_fee: clinic.monthly_fee,
      expires_at: clinic.expires_at || '',
    }));
  } catch { /* ignore quota */ }
  window.dispatchEvent(new CustomEvent(CLINIC_SESSION_EVENT, { detail: { clinic, plan } }));
  return plan;
}

function sessionExpired() {
  const error = new Error('session_expired');
  error.code = 'session_expired';
  return error;
}

export async function fetchServerPlan(clinicId) {
  const requested = String(clinicId || localStorage.getItem('current_clinic_id') || localStorage.getItem('clinic_id') || '').trim();
  const session = await ensureClinicSession();
  if (!session?.access_token) throw sessionExpired();
  const claim = clinicIdFromAccessToken(session.access_token);
  const id = claim || requested;
  if (!id) return readClinicPlan();
  const key = id.toLowerCase();
  const hit = SERVER_PLAN_CACHE.get(key);
  if (hit && Date.now() - hit.at < 15000) return hit.plan;

  const { data, error } = await supabase.from('clinics').select('id,plan,logo').eq('id', id).maybeSingle();
  const status = Number(error?.status || 0);
  if (shouldAbandonSession({ status, code: error?.code, message: error?.message })) throw sessionExpired();
  if (error || !data) {
    // The row was not readable. Keep the stored tariff and refuse to grant from it.
    const denied = new Error('clinic_unreadable');
    denied.code = 'clinic_unreadable';
    throw denied;
  }
  const plan = planAfterServerFetch(data, null, readClinicPlan());
  SERVER_PLAN_CACHE.set(key, { plan, at: Date.now() });
  localStorage.setItem('clinic_id', data.id);
  localStorage.setItem('current_clinic_id', data.id);
  const current = localStorage.getItem('clinic_plan');
  if (current !== plan) {
    localStorage.setItem('clinic_plan', plan);
    window.dispatchEvent(new CustomEvent(CLINIC_SESSION_EVENT, { detail: { plan } }));
  }
  return plan;
}

export async function assertServerFeature(feature) {
  await assertClinicNotExpired();
  const plan = await fetchServerPlan();
  if (!planAllows(plan, feature)) {
    const needed = planRequiredFor(feature) === 'premium' ? 'PREMIUM' : 'PRO';
    const error = new Error(translate('remaining.register.upgradePlan', { plan: needed }));
    error.code = 403;
    throw error;
  }
  return plan;
}
