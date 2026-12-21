/**
 * Conversions API payload for CompleteRegistration.
 *
 * Sends no email, phone, name, clinic, or doctor fields, and does not hash
 * any identifier. client_ip_address is omitted on purpose: it would improve
 * Meta's match quality, and it is also a network identifier we do not need
 * to forward. fbp/fbc plus the user agent are the only match keys.
 * META_PIXEL_ID and META_CAPI_ACCESS_TOKEN are server env vars. If either is
 * missing the handler returns 204 and does not call Meta.
 * META_TEST_EVENT_CODE is also server-only. Set it only on the Vercel Preview
 * environment. A TEST… code is added as test_event_code; otherwise the field
 * is omitted. A client-supplied code is never copied.
 */
import { bodyOf, guard, send } from './http.js';
import {
  EVENT_ID_RE,
  forbiddenPiiKeys,
  readCookie,
  signupCustomData,
  validFbc,
  validFbp,
} from '../../src/lib/metaPixel.js';

const GRAPH_VERSION = 'v19.0';
const TEST_EVENT_CODE_RE = /^TEST[A-Z0-9]{3,24}$/;
const seenEventIds = new Set();

/** Preview-only Meta test code. Empty, or anything that is not TEST…, is omitted. */
export function readTestEventCode(env = process.env) {
  const code = String(env?.META_TEST_EVENT_CODE || '').trim();
  if (!code || !TEST_EVENT_CODE_RE.test(code)) return '';
  return code;
}

export function resetMetaCapiForTests() {
  seenEventIds.clear();
}

export function capiCredentials(env = process.env) {
  const pixelId = String(env?.META_PIXEL_ID || '').trim();
  const accessToken = String(env?.META_CAPI_ACCESS_TOKEN || '').trim();
  if (!/^\d{8,20}$/.test(pixelId) || !accessToken) return null;
  return { pixelId, accessToken };
}

/** Origin + path only. Query strings and hashes are never forwarded. */
export function stripEventSourceUrl(href) {
  try {
    const url = new URL(String(href || ''));
    if (url.username || url.password) return '';
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    return `${url.origin}${url.pathname || '/'}`;
  } catch {
    return '';
  }
}

export function eventSourceFromRequest(req) {
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  if (!host || /[\s/@]/.test(host)) return '';
  const proto = String(req?.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim() === 'http' ? 'http' : 'https';
  return stripEventSourceUrl(`${proto}://${host}/register`);
}

export function buildCapiPayload({
  eventId,
  eventTime,
  eventSourceUrl,
  userAgent,
  fbp,
  fbc,
  plan,
  testEventCode,
} = {}) {
  const userData = {};
  const agent = String(userAgent || '').replace(/[\r\n]/g, '').trim().slice(0, 512);
  if (agent) userData.client_user_agent = agent;
  const browserFbp = validFbp(fbp);
  const browserFbc = validFbc(fbc);
  if (browserFbp) userData.fbp = browserFbp;
  if (browserFbc) userData.fbc = browserFbc;

  const event = {
    event_name: 'CompleteRegistration',
    event_time: eventTime,
    event_id: eventId,
    action_source: 'website',
    user_data: userData,
    custom_data: signupCustomData(plan),
  };
  const source = stripEventSourceUrl(eventSourceUrl);
  if (source) event.event_source_url = source;
  const payload = { data: [event] };
  const code = readTestEventCode({ META_TEST_EVENT_CODE: testEventCode });
  if (code) payload.test_event_code = code;
  return payload;
}

function rememberEvent(eventId) {
  if (seenEventIds.has(eventId)) return false;
  seenEventIds.add(eventId);
  if (seenEventIds.size > 1000) seenEventIds.delete(seenEventIds.values().next().value);
  return true;
}

function noContent(res) {
  if (typeof res.status === 'function') {
    const chained = res.status(204);
    if (chained && typeof chained.end === 'function') chained.end();
    else if (typeof res.end === 'function') res.end();
    return;
  }
  res.statusCode = 204;
  if (typeof res.end === 'function') res.end();
}

function planFromBody(body) {
  const custom = body?.custom_data;
  if (!custom || typeof custom !== 'object') return '';
  return custom.content_category || '';
}

/**
 * POST /api/agent?action=meta-registration
 * Served by the existing agent function so the Hobby plan stays at 12 functions.
 * Accepts only CompleteRegistration plus a UUID v4 event_id. Missing server
 * secrets are a 204 no-op. Does not read or write the database.
 */
export async function handleCompleteRegistration(req, res, deps = {}) {
  if (req.method === 'OPTIONS') {
    noContent(res);
    return;
  }
  if (!guard(req, res, { method: 'POST', limit: deps.limit ?? 8 })) return;

  const env = deps.env || process.env;
  const creds = capiCredentials(env);
  if (!creds) {
    noContent(res);
    return;
  }

  const body = bodyOf(req);
  const eventId = String(body?.event_id || '');
  if (body?.event_name !== 'CompleteRegistration' || !EVENT_ID_RE.test(eventId)) {
    send(res, 400, { ok: false, error: 'invalid_event' });
    return;
  }

  const cookie = req.headers?.cookie || req.headers?.Cookie || '';
  const payload = buildCapiPayload({
    eventId,
    eventTime: Math.floor(Date.now() / 1000),
    eventSourceUrl: eventSourceFromRequest(req),
    userAgent: req.headers?.['user-agent'] || '',
    fbp: validFbp(readCookie(cookie, '_fbp')) || body?.fbp,
    fbc: validFbc(readCookie(cookie, '_fbc')) || body?.fbc,
    plan: planFromBody(body),
    testEventCode: env.META_TEST_EVENT_CODE,
  });
  if (forbiddenPiiKeys(payload).length || payload.data[0].user_data.client_ip_address) {
    send(res, 400, { ok: false, error: 'invalid_event' });
    return;
  }
  if (!rememberEvent(eventId)) {
    noContent(res);
    return;
  }

  const fetchImpl = deps.fetch || fetch;
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${creds.pixelId}/events?access_token=${encodeURIComponent(creds.accessToken)}`;
  const timeoutMs = Number(deps.timeoutMs) > 0 ? Number(deps.timeoutMs) : 3000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch {
    /* Signup already succeeded. A Meta timeout or outage must not surface here. */
  } finally {
    clearTimeout(timer);
  }
  noContent(res);
}
