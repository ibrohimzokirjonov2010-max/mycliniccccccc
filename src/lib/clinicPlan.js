import { ensureClinicSession, supabase } from '@/api/supabaseClient';
import { clinicIdFromAccessToken } from '@/lib/authSession';
import { assertClinicNotExpired } from '@/lib/clinicExpiry';
import { safeLocalStorage as localStorage } from '@/utils/safeStorage';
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

export const FEATURE_LABELS = {
  patients: 'Bemorlar',
  appointments: 'Uchrashuvlar',
  payments: "To'lovlar",
  recalls: 'Qayta chaqirish',
  leads: 'Lidlar',
  settings: 'Sozlamalar',
  expenses: 'Xarajatlar',
  payroll: 'Ish haqi',
  services: 'Xizmatlar',
  inventory: 'Ombor',
  reports: 'Hisobotlar',
  treatment_plans: 'Davolash rejalari',
  no_show: 'Kelmaganlar',
  treatment_tracking: 'Davolash kuzatuvi',
  debts: 'Qarzlar',
  technicians: 'Laboratoriya',
  staff: 'Xodimlar',
  implants: 'Implantlar',
  marketing: 'Marketing',
  cases: 'Davolash natijalari',
  doctor_accounts: 'Shifokor hisobi',
  branches: 'Filiallar',
};

export const PRO_EXTRA_LABELS = [
  'Implantlar va PDF pasport',
  'Xodimlar, ish haqi, xarajatlar',
  'Ombor va hisobotlar',
  'Lidlar, kelmaganlar, kuzatuv',
  'Marketing va Mening keyslarim',
  'Shifokor uchun alohida kirish',
];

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
  const status = Number(error?.status || error?.code || 0);
  const message = String(error?.message || '').toLowerCase();
  if (status === 401 || message.includes('jwt') || message.includes('session')) throw sessionExpired();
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
    const error = new Error(`Bu moduldan foydalanish uchun ${needed} ta'rifiga o'ting!`);
    error.code = 403;
    throw error;
  }
  return plan;
}
