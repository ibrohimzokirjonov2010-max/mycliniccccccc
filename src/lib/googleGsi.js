/**
 * Google Identity Services session helpers for SignupV3.
 *
 * GIS must be initialized once per page. Remounting the button updates the
 * credential handler and reuses the stored nonce instead of calling
 * initialize() again.
 */

import { GOOGLE_NONCE_KEY } from './googleStart.js';
import { translate } from './appTranslate.js';

export const GOOGLE_UNAVAILABLE = translate('remaining.lib.googleUnavailable');
export const GOOGLE_ROLE_FIRST = translate('remaining.lib.googleRoleFirst');
export const GOOGLE_ROLE_HINT = translate('remaining.lib.googleRoleHint');
export const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client?hl=uz';
export const GSI_SCRIPT_TIMEOUT_MS = 8000;
export const GSI_IFRAME_TIMEOUT_MS = 2500;

const gsiSession = {
  initialized: false,
  clientId: '',
  nonce: '',
  initializeCount: 0,
  handler: null,
  intent: 'login',
};

export function resetGoogleGsiForTests() {
  gsiSession.initialized = false;
  gsiSession.clientId = '';
  gsiSession.nonce = '';
  gsiSession.initializeCount = 0;
  gsiSession.handler = null;
  gsiSession.intent = 'login';
}

export function googleGsiSnapshot() {
  return {
    initialized: gsiSession.initialized,
    clientId: gsiSession.clientId,
    nonce: gsiSession.nonce,
    initializeCount: gsiSession.initializeCount,
    intent: gsiSession.intent,
  };
}

export function createGoogleNonce(cryptoObj = globalThis.crypto) {
  const bytes = new Uint8Array(16);
  cryptoObj.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function readStoredGoogleNonce(storage) {
  try {
    return String(storage?.getItem?.(GOOGLE_NONCE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function writeStoredGoogleNonce(storage, nonce) {
  const value = String(nonce || '').trim();
  if (!value) return '';
  try { storage?.setItem?.(GOOGLE_NONCE_KEY, value); } catch { /* ignore */ }
  return value;
}

/** Reuse an in-flight nonce. Pass replace:true only when starting a new redirect. */
export function ensureGoogleNonce(storage, { replace = false, cryptoObj = globalThis.crypto } = {}) {
  if (!replace) {
    const existing = readStoredGoogleNonce(storage);
    if (existing) return existing;
  }
  return writeStoredGoogleNonce(storage, createGoogleNonce(cryptoObj));
}

export function setGoogleCredentialHandler(handler) {
  gsiSession.handler = typeof handler === 'function' ? handler : null;
}

export function setGoogleIntent(intent) {
  gsiSession.intent = String(intent || 'login');
}

export function deliverGoogleCredential(response) {
  gsiSession.handler?.(response, { nonce: gsiSession.nonce, intent: gsiSession.intent });
}

export function initializeGoogleIdentity({ google, clientId, nonce } = {}) {
  const idApi = google?.accounts?.id;
  const nextClientId = String(clientId || '').trim();
  const nextNonce = String(nonce || '').trim();
  if (!idApi?.initialize || !nextClientId || !nextNonce) return false;
  if (gsiSession.initialized && gsiSession.clientId === nextClientId && gsiSession.nonce === nextNonce) {
    return true;
  }
  idApi.initialize({
    client_id: nextClientId,
    nonce: nextNonce,
    callback: (response) => deliverGoogleCredential(response),
  });
  gsiSession.initialized = true;
  gsiSession.clientId = nextClientId;
  gsiSession.nonce = nextNonce;
  gsiSession.initializeCount += 1;
  return true;
}

export function gsiIframeSize(iframe) {
  if (!iframe) return { width: 0, height: 0 };
  const width = Number(iframe.offsetWidth || iframe.clientWidth || iframe.getAttribute?.('width') || 0);
  const height = Number(iframe.offsetHeight || iframe.clientHeight || iframe.getAttribute?.('height') || 0);
  return { width, height };
}

export function gsiButtonLooksReady(host) {
  const iframe = host?.querySelector?.('iframe') || null;
  const { width, height } = gsiIframeSize(iframe);
  return width > 0 && height > 0;
}

export function googleButtonClickPlan({
  disabled = false,
  needsRole = false,
  sameWindow = false,
  gsiStatus = 'loading',
} = {}) {
  if (disabled) return { action: 'ignore' };
  if (needsRole) return { action: 'need-role' };
  if (sameWindow) return { action: 'redirect' };
  if (gsiStatus === 'ready') return { action: 'fallback-redirect' };
  return { action: 'redirect' };
}

export function findGsiScript(doc) {
  return doc?.querySelector?.('script[src*="accounts.google.com/gsi/client"]') || null;
}
