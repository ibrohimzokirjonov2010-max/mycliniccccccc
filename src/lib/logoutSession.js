import { SIGNOUT_TIMEOUT_MS, withTimeout } from './authGuard.js';

/**
 * End a clinic session.
 *
 * The Supabase client stores the JWT under `myclinic-crm-auth` (and may also
 * write `myclinic-crm-auth-code-verifier` or an `sb-` key). Sign-out is async.
 * Navigating before it finishes leaves the token in place, and the login page
 * then follows `?next=` straight back to the dashboard.
 *
 * signOut waits on the same auth lock as a session refresh. On a phone that
 * lock can sit on a fetch that never returns, so sign-out itself is capped.
 */

const EXACT_KEYS = new Set([
  'auth_token',
  'token',
  'is_authenticated',
  'user_id',
  'user_name',
  'user_role',
  'clinic_id',
  'current_clinic_id',
  'clinic_plan',
  'clinic_settings',
  'is_super_admin',
  'user_data',
  'crm_auth_mode',
  'crm_remember',
  'crm_billing_only',
  'crm_billing_token',
  'crm_billing_clinic',
]);

export function isSessionKey(key) {
  const name = String(key || '');
  return EXACT_KEYS.has(name) || name.startsWith('myclinic-crm') || name.startsWith('sb-');
}

function storeKeys(store) {
  if (!store || typeof store.key !== 'function') return [];
  const keys = [];
  const count = Number(store.length) || 0;
  for (let i = 0; i < count; i += 1) {
    const key = store.key(i);
    if (key) keys.push(key);
  }
  return keys;
}

export function clearSessionStores(localStore, sessionStore) {
  for (const store of [localStore, sessionStore]) {
    if (!store || typeof store.removeItem !== 'function') continue;
    for (const key of storeKeys(store)) {
      if (isSessionKey(key)) store.removeItem(key);
    }
  }
}

/** Always /login, with no ?next=, so a leftover token cannot reopen the dashboard. */
export function logoutTarget() {
  return '/login';
}

export async function endClinicSession({
  localStore,
  sessionStore,
  signOut,
  replace,
  blockPersist,
  signOutTimeoutMs = SIGNOUT_TIMEOUT_MS,
} = {}) {
  if (blockPersist) blockPersist(true);
  clearSessionStores(localStore, sessionStore);
  try {
    if (signOut) await withTimeout(signOut(), signOutTimeoutMs, 'signout_timeout');
  } catch {
    /* the stores are already cleared; a hung sign-out must not block /login */
  }
  // A refresh that raced with sign-out can write the token back. Clear it again.
  clearSessionStores(localStore, sessionStore);
  const target = logoutTarget();
  if (replace) replace(target);
  return target;
}
