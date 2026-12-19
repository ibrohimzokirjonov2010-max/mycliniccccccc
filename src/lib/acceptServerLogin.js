import { applyServerSession } from '@/api/supabaseClient';
import { applyClinicSession } from '@/lib/clinicPlan';
import { sanitizeUser } from '@/utils/password';

const BILLING_TOKEN_KEY = 'crm_billing_token';
const BILLING_CLINIC_KEY = 'crm_billing_clinic';

export function readBillingToken() {
  try { return localStorage.getItem(BILLING_TOKEN_KEY) || ''; } catch { return ''; }
}

export function readBillingClinic() {
  try { return JSON.parse(localStorage.getItem(BILLING_CLINIC_KEY) || 'null'); } catch { return null; }
}

export function clearBillingSession() {
  localStorage.removeItem(BILLING_TOKEN_KEY);
  localStorage.removeItem(BILLING_CLINIC_KEY);
  localStorage.removeItem('crm_billing_only');
}

/** Store the same session a password login stores. The caller still calls setAuthData. */
export async function acceptServerLogin(payload) {
  const user = sanitizeUser(payload.user || {});
  const clinic = payload.clinic || {};
  if (payload?.billing_only && payload?.billing_token) {
    localStorage.setItem(BILLING_TOKEN_KEY, payload.billing_token);
    localStorage.setItem(BILLING_CLINIC_KEY, JSON.stringify(clinic));
    localStorage.setItem('crm_billing_only', '1');
    localStorage.setItem('crm_auth_mode', 'billing');
    localStorage.setItem('is_authenticated', 'true');
    localStorage.setItem('user_id', user.id || '');
    localStorage.setItem('user_name', user.name || '');
    localStorage.setItem('user_role', user.role || '');
    localStorage.setItem('clinic_id', user.clinic_id || clinic.id || '');
    localStorage.setItem('current_clinic_id', user.clinic_id || clinic.id || '');
    localStorage.setItem('user_data', JSON.stringify(user));
    if (clinic.id) localStorage.setItem('clinic_plan', applyClinicSession(clinic));
    return { success: true, user, billing_only: true };
  }
  const sessionOk = await applyServerSession(payload?.session);
  if (!sessionOk) return { success: false, error: 'session' };
  clearBillingSession();
  localStorage.setItem('crm_auth_mode', 'server');
  localStorage.setItem('is_authenticated', 'true');
  localStorage.setItem('user_id', user.id || '');
  localStorage.setItem('user_name', user.name || '');
  localStorage.setItem('user_role', user.role || '');
  localStorage.setItem('clinic_id', user.clinic_id || clinic.id || '');
  localStorage.setItem('current_clinic_id', user.clinic_id || clinic.id || '');
  localStorage.setItem('user_data', JSON.stringify(user));
  if (clinic.id) localStorage.setItem('clinic_plan', applyClinicSession(clinic));
  return { success: true, user };
}
