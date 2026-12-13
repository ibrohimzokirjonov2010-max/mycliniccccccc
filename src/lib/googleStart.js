/**
 * Google sign-in for the clinic app uses a Google ID token, posted to
 * /api/auth?action=google-auth. There is no Supabase OAuth redirect.
 *
 * Installed iOS PWAs (display-mode: standalone) cannot use the GIS popup:
 * it opens outside the app and never returns. Those clients use a same-window
 * OpenID redirect back to /login#id_token=... The hash is not sent to the
 * server and is not part of the service-worker request.
 */

export const GOOGLE_NONCE_KEY = 'shifo_google_nonce';
export const GOOGLE_STATE_KEY = 'shifo_google_state';

export const GOOGLE_FAIL = 'Google orqali kirib bo‘lmadi. Qayta urinib ko‘ring.';
export const STAFF_GOOGLE_NOTE = 'Shifokor yoki xodim Google orqali yangi klinika ochmaydi. Mavjud klinikaga qo‘shilish formasidan davom eting.';

const INTENTS = new Set(['login', 'signup-owner', 'signup-staff']);

export function prefersSameWindowGoogle({ displayModeStandalone = false, navigatorStandalone = false } = {}) {
  return displayModeStandalone === true || navigatorStandalone === true;
}

export function readStandaloneFlags(win) {
  if (!win) return { displayModeStandalone: false, navigatorStandalone: false };
  let displayModeStandalone = false;
  try {
    displayModeStandalone = win.matchMedia?.('(display-mode: standalone)')?.matches === true;
  } catch { /* ignore */ }
  return {
    displayModeStandalone,
    navigatorStandalone: win.navigator?.standalone === true,
  };
}

export function googleRedirectUri(origin) {
  return `${String(origin || '').replace(/\/$/, '')}/login`;
}

export function googleIntent({ screen, role } = {}) {
  if (screen === 'login') return 'login';
  if (role === 'staff') return 'signup-staff';
  if (role === 'owner') return 'signup-owner';
  return '';
}

export function buildGoogleIdTokenUrl({ clientId, redirectUri, nonce, state }) {
  const params = new URLSearchParams({
    client_id: String(clientId || ''),
    redirect_uri: String(redirectUri || ''),
    response_type: 'id_token',
    scope: 'openid email profile',
    nonce: String(nonce || ''),
    prompt: 'select_account',
  });
  if (state) params.set('state', String(state));
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function parseGoogleReturn(hash) {
  const raw = String(hash || '');
  if (!raw || raw === '#') return null;
  const params = new URLSearchParams(raw.startsWith('#') ? raw.slice(1) : raw);
  if (!params.has('id_token') && !params.has('error')) return null;
  const state = params.get('state') || '';
  return {
    credential: params.get('id_token') || '',
    error: params.get('error') || '',
    state: INTENTS.has(state) ? state : '',
  };
}

/** Linked accounts sign in. Staff cannot open a clinic. Everyone else finishes as owner. */
export function googleOutcome({ intent, linked } = {}) {
  if (linked) return { action: 'login' };
  if (intent === 'signup-staff') return { action: 'stay', screen: 'role' };
  return { action: 'owner', screen: 'owner' };
}
