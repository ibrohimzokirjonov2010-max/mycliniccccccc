import crypto from 'node:crypto';
import { bodyOf, guard, send } from './_lib/http.js';
import { clinicExpired, loadClinic, PAY_TABLE } from './_lib/payments.js';
import { supabaseAdmin } from './_lib/supabaseAdmin.js';
import { mintSession } from './_lib/crmSession.js';
import { reusePackedSession, revokeAccessToken } from './_lib/reuseAdminSession.js';
import { consumeDbLimit } from './_lib/rateLimit.js';
import { subjectHash } from '../src/lib/signupRules.js';
import { verifyTotp } from '../src/lib/totp.js';
import {
  resolveSessionSecret,
  signAdminToken,
  signConfirmToken,
  verifyAdminToken,
} from '../src/lib/superadminSession.js';
import { stripBackupValue } from '../src/utils/superAdminBilling.js';

/**
 * SuperAdmin (platforma egasi) server endpointi.
 *   GET  /api/admin?action=config      -> { totp_enabled }
 *   POST /api/admin?action=login       { username, password, totp? }
 *   GET  /api/admin?action=me
 *   GET  /api/admin?action=session     qayta yuklash: login paytida berilgan sessiyani qaytaradi, yangisini yaratmaydi
 *   POST /api/admin?action=logout      auth.admin.signOut(..., 'global')
 *   POST /api/admin?action=confirm     { password, totp?, purpose }
 *   POST /api/admin?action=export      parol (+ TOTP) dan keyin PII siz zaxira
 *   POST /api/admin?action=record-payment  provider=manual, monthly_fee ga tegmaydi
 *   GET  /api/admin?action=payments
 * Env: SUPERADMIN_USERNAME, SUPERADMIN_PASSWORD (majburiy).
 * SUPERADMIN_SESSION_SECRET qo'yilmaguncha eski kalit saqlanadi va ogohlantirish yoziladi.
 * SUPERADMIN_TOTP_SECRET bo'lsa login va xavfli amallar TOTP so'raydi.
 */
let secretWarned = false;

function creds() {
  const username = String(process.env.SUPERADMIN_USERNAME || '').trim();
  const password = String(process.env.SUPERADMIN_PASSWORD || '');
  return username && password ? { username, password } : null;
}

function signing(c) {
  return resolveSessionSecret(process.env.SUPERADMIN_SESSION_SECRET, c, (message) => {
    if (secretWarned) return;
    secretWarned = true;
    console.warn(`[admin] ${message}`);
  });
}

function totpOn() {
  return Boolean(String(process.env.SUPERADMIN_TOTP_SECRET || '').trim());
}

function sha(value) {
  return crypto.createHash('sha256').update(String(value ?? '')).digest();
}

function same(a, b) {
  return crypto.timingSafeEqual(sha(a), sha(b));
}

function bearer(req) {
  return String(req.headers?.authorization || '');
}

function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'ip').split(',')[0].trim();
}

async function loginAllowed(req, sb) {
  const pepper = process.env.SUPERADMIN_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'superadmin-login';
  return consumeDbLimit(sb, {
    bucket: 'superadmin_login',
    subject: subjectHash('ip', clientIp(req), pepper),
    limit: 10,
    windowSeconds: 10 * 60,
  });
}

function stepUpOk(c, body) {
  if (!same(String(body?.password || ''), c.password)) return false;
  if (!totpOn()) return true;
  return verifyTotp(process.env.SUPERADMIN_TOTP_SECRET, body?.totp);
}

async function mintOnce() {
  const sb = supabaseAdmin();
  if (!sb) return null;
  try {
    return await mintSession(sb, { key: 'superadmin', clinicId: null, role: 'superadmin', userId: 'superadmin' });
  } catch {
    return null;
  }
}

function capSession(session, exp) {
  if (!session?.access_token || !session?.refresh_token) return null;
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: Math.min(Number(session.expires_at) || exp, exp),
    expires_in: session.expires_in,
    token_type: session.token_type || 'bearer',
  };
}

export function signSession(c, now = Date.now(), session = null, exp = null) {
  return signAdminToken(signing(c).key, { username: c.username, now, session, exp });
}

export function verifySession(header, c = creds(), now = Date.now(), options = {}) {
  if (!c) return null;
  return verifyAdminToken(header, signing(c).key, now, options);
}

export default async function handler(req, res) {
  const action = String(req.query?.action || '');
  if (action === 'config') {
    if (!guard(req, res, { method: 'GET' })) return;
    return send(res, 200, { ok: true, totp_enabled: totpOn() });
  }
  if (action === 'access') {
    if (!guard(req, res, { method: 'GET' })) return;
    const sb = supabaseAdmin();
    if (!sb) return send(res, 503, { ok: false, error: 'server_not_configured' });
    const clinic = await loadClinic(sb, req.query?.clinic_id);
    if (!clinic) return send(res, 404, { ok: false, error: 'clinic_not_found' });
    if (clinicExpired(clinic)) return send(res, 402, { ok: false, error: 'subscription_expired', expires_at: clinic.expires_at });
    return send(res, 200, { ok: true, expires_at: clinic.expires_at });
  }

  const c = creds();
  if (action === 'login') {
    if (!guard(req, res, { method: 'POST' })) return;
    if (!c) return send(res, 503, { ok: false, error: 'not_configured', message: 'SUPERADMIN_USERNAME / SUPERADMIN_PASSWORD sozlanmagan' });
    const sb = supabaseAdmin();
    if (!sb) return send(res, 503, { ok: false, error: 'server_not_configured' });
    const limited = await loginAllowed(req, sb);
    if (!limited?.ok) {
      if (limited?.unavailable) return send(res, 503, { ok: false, error: 'rate_limit_unavailable', message: 'Kirish cheklovi bazada ishlamayapti' });
      return send(res, 429, { ok: false, error: 'too_many_requests' });
    }
    const body = bodyOf(req);
    const userOk = same(String(body.username || '').trim(), c.username);
    const passOk = same(String(body.password || ''), c.password);
    if (!(userOk && passOk)) return send(res, 401, { ok: false, error: 'invalid_credentials' });
    if (totpOn() && !verifyTotp(process.env.SUPERADMIN_TOTP_SECRET, body.totp)) {
      return send(res, 401, { ok: false, error: body.totp ? 'invalid_totp' : 'totp_required', totp_enabled: true });
    }
    const minted = await mintOnce();
    const horizon = Math.floor(Date.now() / 1000) + (12 * 60 * 60);
    const session = capSession(minted, horizon);
    const packed = signSession(c, Date.now(), session);
    return send(res, 200, {
      ok: true,
      token: packed.token,
      expires_at: packed.exp,
      session: session ? { ...session, expires_at: Math.min(session.expires_at, packed.exp) } : null,
      username: c.username,
      totp_enabled: totpOn(),
    });
  }

  const method = req.method === 'POST' ? 'POST' : 'GET';
  if (!guard(req, res, { method })) return;
  if (!c) return send(res, 503, { ok: false, error: 'not_configured' });
  const allowExpired = action === 'logout';
  const payload = verifySession(bearer(req), c, Date.now(), { allowExpired });
  if (!payload) return send(res, 401, { ok: false, error: 'unauthorized' });

  if (action === 'logout') {
    const sb = supabaseAdmin();
    const access = payload.sb?.access_token || bodyOf(req).access_token;
    if (sb && access) await revokeAccessToken(sb, access);
    return send(res, 200, { ok: true });
  }
  if (action === 'me') return send(res, 200, { ok: true, username: payload.sub, totp_enabled: totpOn(), expires_at: payload.exp });
  if (action === 'session') {
    if (!payload.sb?.refresh_token) {
      return send(res, 401, { ok: false, error: 'session_relogin', message: 'Sessiya qayta yaratilmaydi. Qayta kiring.' });
    }
    const reused = await reusePackedSession(payload.sb, payload.exp);
    if (reused.expired) {
      const sb = supabaseAdmin();
      if (sb && payload.sb.access_token) await revokeAccessToken(sb, payload.sb.access_token);
      return send(res, 401, { ok: false, error: 'session_expired' });
    }
    if (!reused.session) return send(res, 401, { ok: false, error: 'session_relogin' });
    const rotated = reused.rotated ? signSession(c, Date.now(), reused.session, payload.exp) : null;
    return send(res, 200, {
      ok: true,
      session: reused.session,
      token: rotated?.token || null,
      expires_at: payload.exp,
      username: payload.sub,
      totp_enabled: totpOn(),
    });
  }
  if (action === 'confirm') {
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method_not_allowed' });
    const body = bodyOf(req);
    const purpose = String(body.purpose || '');
    if (purpose !== 'backup' && purpose !== 'credentials') return send(res, 400, { ok: false, error: 'bad_request' });
    if (!stepUpOk(c, body)) return send(res, 401, { ok: false, error: totpOn() ? 'step_up_failed' : 'bad_password', totp_enabled: totpOn() });
    const confirm = signConfirmToken(signing(c).key, { username: c.username, purpose });
    return send(res, 200, { ok: true, confirm_token: confirm.token, expires_at: confirm.exp, purpose });
  }
  if (action === 'export') {
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method_not_allowed' });
    const body = bodyOf(req);
    if (!stepUpOk(c, body)) return send(res, 401, { ok: false, error: 'step_up_failed', totp_enabled: totpOn() });
    const backup = stripBackupValue({
      appName: 'EvroDent CRM',
      exportDate: new Date().toISOString(),
      version: '2.6.0',
      clinics: Array.isArray(body.clinics) ? body.clinics : [],
      users: Array.isArray(body.users) ? body.users : [],
      ads: Array.isArray(body.ads) ? body.ads : [],
    });
    return send(res, 200, { ok: true, backup });
  }
  if (action === 'record-payment') {
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method_not_allowed' });
    const sb = supabaseAdmin();
    if (!sb) return send(res, 503, { ok: false, error: 'server_not_configured' });
    const body = bodyOf(req);
    const clinicId = String(body.clinic_id || '').trim();
    const amount = Math.round(Number(body.amount));
    const months = Math.max(1, Math.min(12, Number(body.months) || 1));
    if (!clinicId || !Number.isFinite(amount) || amount < 0) return send(res, 400, { ok: false, error: 'invalid_payload' });
    const provider = ['manual', 'payme', 'click'].includes(body.provider) ? body.provider : 'manual';
    const paidAt = new Date().toISOString();
    const day = paidAt.slice(0, 10);
    const inserted = await sb.from(PAY_TABLE).insert({
      clinic_id: clinicId,
      amount,
      months,
      provider,
      status: 'paid',
      provider_txn_id: `manual_${clinicId}_${Date.now()}`,
      note: String(body.note || 'Qo\'lda to\'lov').slice(0, 300),
      paid_at: paidAt,
    }).select('id,clinic_id,amount,months,provider,status,provider_txn_id,paid_at,created_at,note').single();
    if (inserted.error) return send(res, 500, { ok: false, error: 'payment_not_recorded' });
    const patch = { last_payment_date: day };
    if (body.expires_at) patch.expires_at = String(body.expires_at).slice(0, 10);
    await sb.from('clinics').update(patch).eq('id', clinicId);
    return send(res, 200, { ok: true, payment: inserted.data, last_payment_date: day });
  }
  if (action === 'payments') {
    const sb = supabaseAdmin();
    if (!sb) return send(res, 503, { ok: false, error: 'server_not_configured' });
    const { data, error } = await sb.from(PAY_TABLE)
      .select('id,clinic_id,amount,months,provider,status,provider_txn_id,paid_at,created_at,note')
      .order('created_at', { ascending: false }).limit(1000);
    if (error) return send(res, 200, { ok: true, payments: [], table_missing: true });
    return send(res, 200, { ok: true, payments: data || [] });
  }
  return send(res, 400, { ok: false, error: 'bad_request' });
}
