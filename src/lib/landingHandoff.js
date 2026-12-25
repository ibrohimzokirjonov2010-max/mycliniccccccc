import { applyRememberPreference } from './sessionPersist.js';
import { translate } from '../i18n/translate.js';

/** Landing → CRM `#handoff=` login. The token is read once, then wiped from the URL. */

export function handoffDisabledMessage() {
  return translate('remaining.register.handoffDisabled');
}
export function handoffFailedMessage() {
  return translate('remaining.register.handoffFailed');
}
export function handoffExpiredMessage() {
  return translate('remaining.register.handoffExpired');
}

export const HANDOFF_DISABLED = {
  toString() { return handoffDisabledMessage(); },
  valueOf() { return handoffDisabledMessage(); },
};
export const HANDOFF_FAILED = {
  toString() { return handoffFailedMessage(); },
  valueOf() { return handoffFailedMessage(); },
};
export const HANDOFF_EXPIRED = {
  toString() { return handoffExpiredMessage(); },
  valueOf() { return handoffExpiredMessage(); },
};

const SESSION_KEYS = [
  'auth_token', 'is_authenticated', 'user_id', 'user_name', 'user_role',
  'clinic_id', 'current_clinic_id', 'clinic_plan', 'user_data',
];

export function parseLandingHandoff(hash) {
  const raw = String(hash || '');
  if (!raw || raw === '#') return null;
  const params = new URLSearchParams(raw.startsWith('#') ? raw.slice(1) : raw);
  const token = String(params.get('handoff') || '').trim();
  if (!token) return null;
  return {
    token,
    from: String(params.get('from') || '').trim(),
  };
}

export function landingHandoffPath(locationLike = {}) {
  const pathname = locationLike.pathname || '/login';
  const search = locationLike.search || '';
  return `${pathname}${search}`;
}

/** Drop `#handoff=` immediately so the token never stays in history. */
export function clearLandingHandoffHash(win) {
  if (!win?.history?.replaceState || !win.location) return '';
  const next = landingHandoffPath(win.location);
  win.history.replaceState(null, '', next);
  return next;
}

export function landingOriginOf(from) {
  try {
    return new URL(String(from || '')).origin;
  } catch {
    return '';
  }
}

export function landingHandoffAllowed(from, configuredUrl) {
  const configured = String(configuredUrl || '').trim().replace(/\/$/, '');
  const origin = landingOriginOf(from);
  return Boolean(configured && origin && origin === configured);
}

export function dashboardPathForRole(role) {
  return role === 'doctor' ? '/doctor/dashboard' : '/admin/dashboard';
}

function memoryStore(storage) {
  if (storage) return storage;
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function writeSession(storage, user, extras = {}) {
  const store = memoryStore(storage);
  if (!store) return;
  applyRememberPreference(store, true);
  store.setItem('crm_auth_mode', extras.billingOnly ? 'billing' : 'server');
  store.removeItem('auth_token');
  store.setItem('is_authenticated', 'true');
  store.setItem('user_id', user.id);
  store.setItem('user_name', user.name || '');
  store.setItem('user_role', user.role || 'admin');
  store.removeItem('clinic_settings');
  store.setItem('clinic_id', user.clinic_id);
  store.setItem('current_clinic_id', user.clinic_id);
  if (extras.billingOnly) store.setItem('crm_billing_only', '1');
  if (extras.clinicPlan) store.setItem('clinic_plan', extras.clinicPlan);
  store.setItem('user_data', JSON.stringify({
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    clinic_id: user.clinic_id,
  }));
}

function clearSession(storage) {
  const store = memoryStore(storage);
  if (!store) return;
  SESSION_KEYS.forEach((key) => store.removeItem(key));
}

/**
 * Redeem a landing handoff token and persist the same clinic session as Login.jsx.
 * Callers clear the hash before this runs.
 */
export async function redeemLandingHandoff({
  token,
  from,
  landingUrl,
  crmAuthApi,
  applyServerSession,
  acceptServerLogin,
  loadClinic,
  clinicAccessClosed,
  applyClinicSession,
  resolveClinicPlan,
  storage,
} = {}) {
  if (!token || !from) return { ok: false, error: handoffFailedMessage() };
  if (!landingHandoffAllowed(from, landingUrl)) {
    return { ok: false, error: handoffDisabledMessage() };
  }

  const viaServer = await crmAuthApi('handoff', { method: 'POST', body: { token } });
  if (!(viaServer?.status === 200 && viaServer.data?.user && (viaServer.data?.session || viaServer.data?.billing_token))) {
    return { ok: false, error: handoffFailedMessage() };
  }

  const store = memoryStore(storage);
  applyRememberPreference(store, true);

  if (viaServer.data.billing_only && viaServer.data.billing_token) {
    const accepted = await acceptServerLogin(viaServer.data);
    if (!accepted?.success) return { ok: false, error: handoffFailedMessage() };
  } else {
    const sessionOk = await applyServerSession(viaServer.data.session);
    if (!sessionOk) return { ok: false, error: handoffFailedMessage() };
  }

  const user = viaServer.data.user;
  writeSession(store, user, { billingOnly: !!viaServer.data.billing_only });

  let clinic = null;
  try {
    clinic = user.clinic_id && loadClinic ? await loadClinic(user.clinic_id) : null;
  } catch {
    clinic = null;
  }

  if (clinic && clinicAccessClosed?.(clinic) && String(clinic.subscription_status || '') !== 'trialing') {
    clearSession(store);
    return { ok: false, error: handoffExpiredMessage() };
  }

  const clinicPlan = clinic
    ? applyClinicSession?.(clinic)
    : resolveClinicPlan?.({ id: user.clinic_id, plan: user.plan });
  writeSession(store, user, {
    billingOnly: !!viaServer.data.billing_only,
    clinicPlan,
  });

  return {
    ok: true,
    user,
    path: dashboardPathForRole(user.role),
  };
}

/**
 * Read `#handoff=`, wipe it from the URL, then redeem. Returns null when the
 * current location has no handoff token.
 */
export async function consumeLandingHandoff(win, deps) {
  const parsed = parseLandingHandoff(win?.location?.hash);
  if (!parsed) return null;
  clearLandingHandoffHash(win);
  const result = await redeemLandingHandoff({ ...deps, token: parsed.token, from: parsed.from });
  return { ...parsed, ...result };
}
