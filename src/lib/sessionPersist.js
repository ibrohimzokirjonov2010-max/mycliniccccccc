/** Clinic session persistence across reloads and iPhone PWA restarts. */

import { pickStoredSession } from './authSession.js';

export const AUTH_STORAGE_KEY = 'myclinic-crm-auth';
export const REMEMBER_FLAG_KEY = 'crm_remember';

/**
 * Stay signed in unless the user explicitly turned «Meni eslab qolsin» off.
 * A missing flag is treated as persist: iOS Safari and the Home Screen PWA
 * wipe sessionStorage as soon as the window or app is closed.
 */
export function persistSessionEnabled(flag) {
  return String(flag ?? '') !== '0';
}

export function rememberFlagValue(remember) {
  return remember ? '1' : '0';
}

export function applyRememberPreference(store, remember) {
  if (!store || typeof store.setItem !== 'function') return rememberFlagValue(remember);
  const value = rememberFlagValue(!!remember);
  store.setItem(REMEMBER_FLAG_KEY, value);
  return value;
}

function readStore(store, key) {
  if (!store || typeof store.getItem !== 'function') return null;
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

function writeStore(store, key, value) {
  if (!store || typeof store.setItem !== 'function') return;
  try {
    store.setItem(key, value);
  } catch { /* private mode */ }
}

function removeStore(store, key) {
  if (!store || typeof store.removeItem !== 'function') return;
  try {
    store.removeItem(key);
  } catch { /* private mode */ }
}

/**
 * Copy a live tab session into localStorage so the next cold start still
 * finds the JWT after iOS drops sessionStorage.
 */
export function promoteSessionToPersistentStore(localStore, sessionStore, key = AUTH_STORAGE_KEY) {
  const local = readStore(localStore, key);
  const session = readStore(sessionStore, key);
  const picked = pickStoredSession(local, session);
  if (!picked) return null;
  if (picked !== local) writeStore(localStore, key, picked);
  if (session) removeStore(sessionStore, key);
  return picked;
}

function resolveStore(store) {
  return typeof store === 'function' ? store() : store;
}

export function createAuthStorage({
  localStore,
  sessionStore,
  readRememberFlag,
  canWrite = () => true,
} = {}) {
  const rememberOn = () => persistSessionEnabled(readRememberFlag?.());
  const local = () => resolveStore(localStore);
  const session = () => resolveStore(sessionStore);

  return {
    getItem(key) {
      const localRaw = readStore(local(), key);
      const sessionRaw = readStore(session(), key);
      if (key !== AUTH_STORAGE_KEY) return localRaw || sessionRaw;
      const persist = rememberOn();
      const primary = persist ? localRaw : sessionRaw;
      const secondary = persist ? sessionRaw : localRaw;
      const picked = pickStoredSession(primary, secondary);
      if (persist && picked && canWrite(key) && picked !== localRaw) {
        writeStore(local(), key, picked);
        if (sessionRaw) removeStore(session(), key);
      }
      return picked;
    },
    setItem(key, value) {
      if (!canWrite(key)) return;
      const persist = rememberOn();
      const primary = persist ? local() : session();
      const secondary = persist ? session() : local();
      writeStore(primary, key, value);
      if (key === AUTH_STORAGE_KEY) removeStore(secondary, key);
    },
    removeItem(key) {
      if (!canWrite(key)) return;
      removeStore(local(), key);
      removeStore(session(), key);
    },
  };
}
