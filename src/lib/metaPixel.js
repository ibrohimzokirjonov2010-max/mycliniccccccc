/**
 * Meta Pixel for the public clinic sign-up page only.
 *
 * No script is inserted unless the browser is on /register and VITE_META_PIXEL_ID
 * is a numeric pixel id. Authenticated CRM routes never load fbevents.js.
 * Leaving /register sets a stopped flag so a later SPA navigation cannot emit
 * another PageView. The pixel is initialized with autoConfig off and without
 * advanced matching, so it does not collect form fields, button text, email,
 * phone, name, or clinic identifiers.
 */

export const FBEVENTS_SRC = 'https://connect.facebook.net/en_US/fbevents.js';
export const SIGNUP_PATH = '/register';
export const PUBLIC_PLANS = new Set(['basic', 'pro', 'premium']);
/** Public query keys kept on /register so plan choice and ad click id still work. */
export const PUBLIC_QUERY_KEYS = ['plan', 'from', 'google', 'card_demo', 'fbclid'];
export const EVENT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const FBP_RE = /^fb\.1\.\d{10,13}\.\d{5,20}$/;
export const FBC_RE = /^fb\.1\.\d{10,13}\.[A-Za-z0-9_-]{5,200}$/;

/** Keys that must never appear in a browser or CAPI payload. */
export const FORBIDDEN_PII_KEYS = [
  'email', 'e-mail', 'phone', 'telephone', 'tel', 'name', 'firstname', 'lastname',
  'first_name', 'last_name', 'full_name', 'fn', 'ln', 'em', 'ph', 'external_id',
  'clinic', 'clinic_id', 'clinic_name', 'clinicname', 'doctor', 'doctor_id', 'doctor_name',
  'patient', 'patient_id', 'username', 'password', 'address', 'city', 'country', 'zip',
  'db', 'ge', 'ct', 'st', 'zp', 'client_ip_address', 'ip_address', 'ip', 'madid',
  'subscription_id', 'fb_login_id', 'id',
];

const PAGEVIEW_GAP_MS = 2000;

const pixelState = {
  stopped: false,
  completed: false,
  lastPageView: 0,
  scriptSrc: '',
  initedId: '',
};

export function resetSignupPixelForTests() {
  pixelState.stopped = false;
  pixelState.completed = false;
  pixelState.lastPageView = 0;
  pixelState.scriptSrc = '';
  pixelState.initedId = '';
}

/** v3 screens that are part of sign-up. Login, splash, reset, and support are not. */
export const V3_SIGNUP_SCREENS = new Set([
  'role', 'owner', 'doctor', 'tariff', 'order', 'card', 'sms', 'trial', 'cardError', 'created', 'pending',
]);

export function isV3SignupScreen(screen) {
  return V3_SIGNUP_SCREENS.has(String(screen || ''));
}

export function isSignupRoute(pathname) {
  const path = String(pathname || '').split('?')[0].split('#')[0];
  const clean = path.replace(/\/+$/, '') || '/';
  return clean.toLowerCase() === SIGNUP_PATH;
}

/**
 * Google returns signup-owner to /login#id_token=... Replace the address with
 * /register and drop the hash. replaceState keeps the mounted SignupV3Flow, so
 * the in-memory Google proof is not reset. navigate() would remount the other route.
 */
export function moveGoogleOwnerReturnToRegister(win, intent) {
  if (intent !== 'signup-owner' || !win?.location || typeof win.history?.replaceState !== 'function') return false;
  const search = String(win.location.search || '');
  win.history.replaceState(win.history.state ?? null, '', `/register${search}`);
  return win.location.pathname === '/register' && !win.location.hash;
}

export function normalizePixelId(value) {
  const id = String(value ?? '').trim();
  return /^\d{8,20}$/.test(id) ? id : '';
}

export function readPixelId(env) {
  if (env) return normalizePixelId(env.VITE_META_PIXEL_ID);
  const viteEnv = import.meta.env;
  return normalizePixelId(viteEnv ? viteEnv.VITE_META_PIXEL_ID : '');
}

export function signupCustomData(plan) {
  const data = { content_name: 'signup' };
  const tier = String(plan || '').trim().toLowerCase();
  if (PUBLIC_PLANS.has(tier)) data.content_category = tier;
  return data;
}

export function createEventId(randomUUID = globalThis.crypto?.randomUUID?.bind(globalThis.crypto)) {
  if (typeof randomUUID === 'function') {
    const id = randomUUID();
    if (EVENT_ID_RE.test(id)) return id;
  }
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Drop tokens, emails, and hashes. Keep only the public sign-up query allowlist. */
export function publicSignupUrl(href) {
  const url = new URL(String(href || ''), 'https://placeholder.local');
  const kept = new URLSearchParams();
  for (const key of PUBLIC_QUERY_KEYS) {
    const value = url.searchParams.get(key);
    if (!value || value.includes('@') || value.length > 256) continue;
    if (!/^[A-Za-z0-9_-]{1,256}$/.test(value)) continue;
    kept.set(key, value);
  }
  const search = kept.toString();
  const path = url.pathname || SIGNUP_PATH;
  const origin = url.origin === 'https://placeholder.local' ? '' : url.origin;
  return `${origin}${path}${search ? `?${search}` : ''}`;
}

export function readCookie(cookieHeader, name) {
  const source = String(cookieHeader || '');
  for (const part of source.split(';')) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    if (trimmed.slice(0, eq) !== name) continue;
    try {
      return decodeURIComponent(trimmed.slice(eq + 1));
    } catch {
      return '';
    }
  }
  return '';
}

export function validFbp(value) {
  const token = String(value || '').trim();
  return FBP_RE.test(token) ? token : '';
}

export function validFbc(value) {
  const token = String(value || '').trim();
  return FBC_RE.test(token) ? token : '';
}

export function registrationRequestBody({ eventId, plan, fbp, fbc } = {}) {
  const body = {
    event_name: 'CompleteRegistration',
    event_id: eventId,
    custom_data: signupCustomData(plan),
  };
  const browserFbp = validFbp(fbp);
  const browserFbc = validFbc(fbc);
  if (browserFbp) body.fbp = browserFbp;
  if (browserFbc) body.fbc = browserFbc;
  return body;
}

export function forbiddenPiiKeys(value, found = []) {
  const banned = new Set(FORBIDDEN_PII_KEYS);
  if (!value || typeof value !== 'object') return found;
  if (Array.isArray(value)) {
    value.forEach((item) => forbiddenPiiKeys(item, found));
    return found;
  }
  for (const key of Object.keys(value)) {
    if (banned.has(String(key).toLowerCase())) found.push(String(key));
    forbiddenPiiKeys(value[key], found);
  }
  return found;
}

function currentPath(win, pathname) {
  if (pathname) return pathname;
  return win?.location?.pathname || '';
}

function installStub(target) {
  if (typeof target.fbq === 'function') {
    target.fbq.disablePushState = true;
    return target.fbq;
  }
  const fbq = function fbq() {
    if (typeof fbq.callMethod === 'function') fbq.callMethod.apply(fbq, arguments);
    else fbq.queue.push(arguments);
  };
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = '2.0';
  fbq.queue = [];
  fbq.disablePushState = true;
  target.fbq = fbq;
  if (!target._fbq) target._fbq = fbq;
  return fbq;
}

function sanitizeAddressBar(win) {
  if (!win?.location || typeof win.history?.replaceState !== 'function') return;
  const next = publicSignupUrl(win.location.href);
  const current = String(win.location.href || '').split('#')[0];
  if (!next || current === next) return;
  win.history.replaceState(win.history.state, '', next);
}

function loadFbevents(win, loadScript) {
  if (pixelState.scriptSrc === FBEVENTS_SRC) return false;
  pixelState.scriptSrc = FBEVENTS_SRC;
  if (typeof loadScript === 'function') {
    loadScript(FBEVENTS_SRC);
    return true;
  }
  const doc = win?.document;
  if (!doc?.createElement) return false;
  const script = doc.createElement('script');
  script.async = true;
  script.src = FBEVENTS_SRC;
  script.onload = () => {
    if (typeof win.fbq === 'function') win.fbq.disablePushState = true;
  };
  const first = doc.getElementsByTagName?.('script')?.[0];
  if (first?.parentNode) first.parentNode.insertBefore(script, first);
  else (doc.head || doc.body)?.appendChild(script);
  return true;
}

function configurePixel(fbq, pixelId) {
  fbq.disablePushState = true;
  fbq('set', 'autoConfig', false, pixelId);
  if (pixelState.initedId !== pixelId) {
    fbq('init', pixelId);
    pixelState.initedId = pixelId;
  }
}

/**
 * PageView for /register. No-op without a pixel id, off the sign-up route,
 * or after stopSignupPixel().
 */
export function activateSignupPixel(options = {}) {
  const win = options.window ?? (typeof window !== 'undefined' ? window : undefined);
  const pathname = currentPath(win, options.pathname);
  const pixelId = normalizePixelId(options.pixelId ?? readPixelId(options.env));
  if (options.stopped || pixelState.stopped) return { fired: false, loaded: false, reason: 'stopped' };
  if (!pixelId) return { fired: false, loaded: false, reason: 'no_pixel_id' };
  if (!isSignupRoute(pathname)) return { fired: false, loaded: false, reason: 'not_signup' };

  const now = options.now ?? Date.now();
  sanitizeAddressBar(win);
  const fbq = win ? installStub(win) : null;
  if (fbq) configurePixel(fbq, pixelId);
  const deduped = now - pixelState.lastPageView < PAGEVIEW_GAP_MS;
  if (!deduped) {
    pixelState.lastPageView = now;
    if (fbq) fbq('track', 'PageView');
  }
  const loaded = Boolean(win) && loadFbevents(win, options.loadScript);
  if (deduped) return { fired: false, loaded: loaded || pixelState.scriptSrc === FBEVENTS_SRC, reason: 'deduped' };
  return { fired: true, loaded: loaded || Boolean(fbq), reason: 'pageview', pixelId };
}

/** Mount helper. The returned function stops tracking when /register unmounts. */
export function startSignupPixel(options = {}) {
  if (pixelState.stopped) pixelState.completed = false;
  pixelState.stopped = false;
  try {
    activateSignupPixel(options);
  } catch {
    /* A blocked third-party script must not break registration. */
  }
  return stopSignupPixel;
}

export function stopSignupPixel() {
  pixelState.stopped = true;
  if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
    window.fbq.disablePushState = true;
  }
}

/**
 * CompleteRegistration once, after the account or clinic exists.
 * The same event id is sent to the pixel (eventID) and to CAPI (event_id).
 */
export function reportSignupComplete(options = {}) {
  try {
    const win = options.window ?? (typeof window !== 'undefined' ? window : undefined);
    const pathname = currentPath(win, options.pathname);
    const pixelId = normalizePixelId(options.pixelId ?? readPixelId(options.env));
    if (options.stopped || pixelState.stopped) return { fired: false, reason: 'stopped' };
    if (!pixelId) return { fired: false, reason: 'no_pixel_id' };
    if (!isSignupRoute(pathname)) return { fired: false, reason: 'not_signup' };
    if (pixelState.completed) return { fired: false, reason: 'duplicate' };

    const eventId = options.eventId && EVENT_ID_RE.test(options.eventId) ? options.eventId : createEventId();
    const customData = signupCustomData(options.plan);
    const fbp = validFbp(options.fbp ?? readCookie(win?.document?.cookie, '_fbp'));
    const fbc = validFbc(options.fbc ?? readCookie(win?.document?.cookie, '_fbc'));
    const body = registrationRequestBody({ eventId, plan: options.plan, fbp, fbc });
    if (forbiddenPiiKeys(body).length || forbiddenPiiKeys(customData).length) {
      return { fired: false, reason: 'pii' };
    }

    pixelState.completed = true;
    sanitizeAddressBar(win);
    if (win) {
      const fbq = installStub(win);
      configurePixel(fbq, pixelId);
      fbq('track', 'CompleteRegistration', customData, { eventID: eventId });
      loadFbevents(win, options.loadScript);
    }
    const send = options.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (send && options.skipCapi !== true) {
      Promise.resolve(send('/api/agent?action=meta-registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        keepalive: true,
        body: JSON.stringify(body),
      })).catch(() => {});
    }
    return { fired: true, eventId, body, reason: 'complete' };
  } catch {
    return { fired: false, reason: 'error' };
  }
}

/**
 * CompleteRegistration for the v3 owner flow only, after the server created the clinic.
 * A doctor joining an existing clinic, or a failed register call, does not send anything.
 */
export function reportV3Registration(options = {}) {
  const role = String(options.role || '');
  if (role === 'doctor' || role === 'staff') return { fired: false, reason: 'doctor_join' };
  if (Number(options.status) !== 200 || !options.clinicId) return { fired: false, reason: 'not_success' };
  return reportSignupComplete({
    plan: options.plan,
    v3: true,
    eventId: options.eventId,
    pathname: options.pathname,
    pixelId: options.pixelId,
    env: options.env,
    window: options.window,
    fetchImpl: options.fetchImpl,
    loadScript: options.loadScript,
    fbp: options.fbp,
    fbc: options.fbc,
    stopped: options.stopped,
    skipCapi: options.skipCapi,
  });
}
