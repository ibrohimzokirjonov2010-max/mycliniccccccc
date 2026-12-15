/** Timeouts and persist guards for clinic auth. No network, no secrets. */

let persistBlocked = false;

export const AUTH_FETCH_TIMEOUT_MS = 8000;
export const AUTH_READ_TIMEOUT_MS = 10000;
export const LOGIN_TIMEOUT_MS = 15000;
export const SIGNOUT_TIMEOUT_MS = 4000;

export function blockAuthPersist(value) {
  persistBlocked = !!value;
}

export function authPersistBlocked() {
  return persistBlocked;
}

export function isAuthStorageKey(key) {
  const name = String(key || '');
  return name.startsWith('myclinic-crm') || name.startsWith('sb-');
}

/** A late refresh must not write the session back after logout or a timed-out read. */
export function shouldWriteAuthStorage(key) {
  return !(authPersistBlocked() && isAuthStorageKey(key));
}

export function withTimeout(work, ms, label = 'timeout') {
  const promise = typeof work === 'function' ? work() : work;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const error = new Error(label);
      error.code = 'timeout';
      reject(error);
    }, ms);
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Network and abort failures can be retried. A rejected credential cannot. */
export function sessionFailureIsRetryable(error) {
  const name = String(error?.name || '');
  const message = String(error?.message || error?.code || '').toLowerCase();
  if (error?.code === 'timeout' || name === 'AbortError') return true;
  return /timeout|abort|failed to fetch|network|load failed/.test(message);
}

/**
 * Shape supabase-js accepts from storage: access token, refresh token, expires_at.
 * Used when setSession never returns because a refresh is holding the auth lock.
 */
export function storedSessionRecord(session, nowSec = Math.floor(Date.now() / 1000)) {
  if (!session?.access_token || !session?.refresh_token) return '';
  const expiresAt = Number(session.expires_at) || nowSec + Number(session.expires_in || 3600);
  return JSON.stringify({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: expiresAt,
    expires_in: Number(session.expires_in) || Math.max(1, expiresAt - nowSec),
    token_type: session.token_type || 'bearer',
    user: session.user && typeof session.user === 'object' ? session.user : { id: 'pending' },
  });
}
