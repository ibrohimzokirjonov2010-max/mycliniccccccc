import { applyServerSession } from '@/api/supabaseClient';
import { applyClinicSession } from '@/lib/clinicPlan';
import { sanitizeUser } from '@/utils/password';

/** Store the same session a password login stores. The caller still calls setAuthData. */
export async function acceptServerLogin(payload) {
  const sessionOk = await applyServerSession(payload?.session);
  if (!sessionOk) return { success: false, error: 'session' };
  const user = sanitizeUser(payload.user || {});
  const clinic = payload.clinic || {};
  localStorage.setItem('crm_auth_mode', 'server');
  localStorage.setItem('is_authenticated', 'true');
  localStorage.setItem('user_id', user.id || '');
  localStorage.setItem('user_name', user.name || '');
  localStorage.setItem('user_role', user.role || '');
  localStorage.setItem('clinic_id', user.clinic_id || clinic.id || '');
  localStorage.setItem('current_clinic_id', user.clinic_id || clinic.id || '');
  localStorage.setItem('user_data', JSON.stringify(user));
  if (clinic.id) localStorage.setItem('clinic_plan', applyClinicSession(clinic));
  if (payload?.billing_only) localStorage.setItem('crm_billing_only', '1');
  else localStorage.removeItem('crm_billing_only');
  return { success: true, user };
}
