import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { bodyOf, guard, send } from './_lib/http.js';
import { clinicExpired, loadClinic, PAY_TABLE } from './_lib/payments.js';
import { normalizePlan } from './_lib/plans.js';
import {
  storedMonthlyFee,
  calendarExpiry,
  MAX_MANUAL_MONTHS,
  normalizeSalesStatus,
  ownerNameFallback,
  ownerPhoneFallback,
  remainingTrialDays,
  salesNoteOf,
  salesStatusOf,
} from './_lib/trialAccess.js';
import { tashkentToday } from './_lib/dates.js';
import { supabaseAdmin } from './_lib/supabaseAdmin.js';
import { mintSession } from './_lib/crmSession.js';
import { rememberPassword } from './_lib/passwordVault.js';
import { reusePackedSession, revokeAccessToken } from './_lib/reuseAdminSession.js';
import { consumeDbLimit } from './_lib/rateLimit.js';
import { subjectHash } from '../src/lib/signupRules.js';
import { verifyTotp } from '../src/lib/totp.js';
import {
  resolveSessionSecret,
  signAdminToken,
  signConfirmToken,
  verifyAdminToken,
  verifyConfirmToken,
  confirmConsumeArgs,
} from '../src/lib/superadminSession.js';
import { stripBackupValue } from '../src/utils/superAdminBilling.js';
import { passwordError } from '../src/lib/passwordPolicy.js';
import { decodeExt, encodeExt } from './_lib/clinicExt.js';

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

const CONFIRM_PURPOSES = new Set(['backup', 'credentials', 'delete']);
const PROTECTED_CLINICS = new Set(['default_clinic', 'ava-dent']);

/** One successful consume per token. The rate-limit table already exists; this is not a new migration. */
async function consumeConfirmToken(sb, c, token, purpose) {
  if (!CONFIRM_PURPOSES.has(purpose)) return { ok: false, status: 400, error: 'bad_request' };
  const payload = verifyConfirmToken(token, signing(c).key, purpose);
  if (!payload?.jti) return { ok: false, status: 401, error: 'confirm_required' };
  const args = confirmConsumeArgs(payload.jti);
  if (!args) return { ok: false, status: 401, error: 'confirm_required' };
  if (!sb) return { ok: false, status: 503, error: 'server_not_configured' };
  const used = await consumeDbLimit(sb, args);
  if (!used?.ok) {
    if (used?.unavailable) return { ok: false, status: 503, error: 'confirm_unavailable' };
    return { ok: false, status: 401, error: 'confirm_used' };
  }
  return { ok: true, payload };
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
    if (!CONFIRM_PURPOSES.has(purpose)) return send(res, 400, { ok: false, error: 'bad_request' });
    if (!stepUpOk(c, body)) return send(res, 401, { ok: false, error: totpOn() ? 'step_up_failed' : 'bad_password', totp_enabled: totpOn() });
    const confirm = signConfirmToken(signing(c).key, { username: c.username, purpose });
    return send(res, 200, { ok: true, confirm_token: confirm.token, expires_at: confirm.exp, purpose });
  }
  if (action === 'export') {
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method_not_allowed' });
    const body = bodyOf(req);
    const sb = supabaseAdmin();
    const gate = await consumeConfirmToken(sb, c, body.confirm_token, 'backup');
    if (!gate.ok) return send(res, gate.status, { ok: false, error: gate.error, totp_enabled: totpOn() });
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
    const monthsRaw = Math.round(Number(body.months) || 1);
    const months = Math.max(1, Math.min(MAX_MANUAL_MONTHS, monthsRaw));
    if (!clinicId || !Number.isFinite(amount) || amount < 0) return send(res, 400, { ok: false, error: 'invalid_payload' });
    if (body.months != null && (!Number.isFinite(Number(body.months)) || Number(body.months) < 1)) {
      return send(res, 400, { ok: false, error: 'invalid_payload' });
    }
    const provider = ['manual', 'payme', 'click'].includes(body.provider) ? body.provider : 'manual';
    const paidAt = new Date().toISOString();
    const day = tashkentToday();
    const clinic = await loadClinic(sb, clinicId);
    if (!clinic) return send(res, 404, { ok: false, error: 'clinic_not_found' });
    const plan = body.plan ? normalizePlan(body.plan) : normalizePlan(clinic.ext?.tariff || clinic.plan);
    const expiresAt = body.plan || body.months
      ? calendarExpiry(clinic.expires_at, months, day)
      : (body.expires_at ? String(body.expires_at).slice(0, 10) : calendarExpiry(clinic.expires_at, months, day));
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
    const nextExt = {
      ...clinic.ext,
      tariff: plan,
      subscription_status: 'active',
      billing_status: 'paid',
      billing_cycle: months >= 12 ? 'year' : (clinic.ext.billing_cycle || 'month'),
      billing_period: months >= 12 ? 'annual' : 'monthly',
      period_ends_at: expiresAt,
      access_unlocked: true,
      sales_status: "To'ladi",
    };
    delete nextExt.canceled_at;
    delete nextExt.cancelled_at;
    delete nextExt.cancel_at_period_end;
    await sb.from('clinics').update({
      last_payment_date: day,
      expires_at: expiresAt,
      status: 'Active',
      plan,
      monthly_fee: storedMonthlyFee(plan, months >= 12 ? 'year' : 'month'),
      logo: encodeExt(nextExt, clinic.rawLogo),
    }).eq('id', clinic.id);
    return send(res, 200, { ok: true, payment: inserted.data, last_payment_date: day, expires_at: expiresAt, plan });
  }
  if (action === 'sales-leads') {
    const sb = supabaseAdmin();
    if (!sb) return send(res, 503, { ok: false, error: 'server_not_configured' });
    const [{ data: clinics }, { data: users }, { data: methods }] = await Promise.all([
      sb.from('clinics').select('id,name,logo,plan,status,expires_at,created_at,last_payment_date').limit(5000),
      sb.from('users').select('id,clinic_id,name,full_name,phone,role').limit(8000),
      sb.from('clinic_payment_methods').select('clinic_id,status').eq('status', 'active').limit(5000),
    ]);
    const cards = new Set((methods || []).map((row) => String(row.clinic_id)));
    const owners = new Map();
    for (const user of users || []) {
      const key = String(user.clinic_id || '');
      const role = String(user.role || '').toLowerCase();
      if (!owners.has(key) || role === 'admin' || role === 'owner') owners.set(key, user);
    }
    const today = tashkentToday();
    const leads = (clinics || []).map((clinic) => {
      const owner = owners.get(String(clinic.id)) || {};
      const ext = decodeExt(clinic.logo).ext || {};
      return {
        clinic_id: clinic.id,
        clinic_name: clinic.name,
        created_at: clinic.created_at,
        owner_name: ownerNameFallback({ userName: owner.full_name || owner.name, clinic }),
        phone: ownerPhoneFallback({ userPhone: owner.phone, clinic }),
        signup_source: String(ext.signup_source || ''),
        remaining_trial_days: remainingTrialDays(clinic, today),
        card_bound: cards.has(String(clinic.id)),
        sales_status: salesStatusOf(clinic),
        sales_note: salesNoteOf(clinic),
        status: clinic.status,
        expires_at: clinic.expires_at,
        plan: clinic.plan,
      };
    }).sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    return send(res, 200, { ok: true, leads });
  }
  if (action === 'update-sales-lead') {
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method_not_allowed' });
    const sb = supabaseAdmin();
    if (!sb) return send(res, 503, { ok: false, error: 'server_not_configured' });
    const body = bodyOf(req);
    const clinic = await loadClinic(sb, body.clinic_id);
    if (!clinic) return send(res, 404, { ok: false, error: 'clinic_not_found' });
    const status = body.sales_status != null ? normalizeSalesStatus(body.sales_status) : salesStatusOf(clinic);
    if (body.sales_status != null && !status) return send(res, 400, { ok: false, error: 'invalid_payload' });
    const note = body.sales_note != null ? String(body.sales_note).trim().slice(0, 300) : salesNoteOf(clinic);
    const nextExt = { ...clinic.ext, sales_status: status || 'Yangi', sales_note: note };
    const saved = await sb.from('clinics').update({ logo: encodeExt(nextExt, clinic.rawLogo) }).eq('id', clinic.id);
    if (saved.error) return send(res, 500, { ok: false, error: 'db_error' });
    return send(res, 200, { ok: true, clinic_id: clinic.id, sales_status: nextExt.sales_status, sales_note: nextExt.sales_note });
  }
  if (action === 'set-user-password' || action === 'set-clinic-password' || action === 'create-user' || action === 'create-clinic' || action === 'delete-clinic') {
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method_not_allowed' });
    const sb = supabaseAdmin();
    const body = bodyOf(req);
    const purpose = action === 'delete-clinic' ? 'delete' : 'credentials';
    const gate = await consumeConfirmToken(sb, c, body.confirm_token, purpose);
    if (!gate.ok) return send(res, gate.status, { ok: false, error: gate.error, totp_enabled: totpOn() });

    if (action === 'set-user-password') {
      const userId = String(body.user_id || '').trim();
      const password = String(body.password || '');
      if (!userId || passwordError(password, { requireDigit: true })) return send(res, 400, { ok: false, error: 'weak_password' });
      const hash = await bcrypt.hash(password, 10);
      const updated = await sb.from('users').update({ password: hash }).eq('id', userId).select('id,clinic_id');
      if (updated.error || !updated.data?.length) return send(res, 404, { ok: false, error: 'user_not_found' });
      await rememberPassword(sb, { userId, clinicId: updated.data[0].clinic_id, password });
      return send(res, 200, { ok: true, user_id: userId });
    }

    if (action === 'set-clinic-password') {
      const clinicId = String(body.clinic_id || '').trim();
      const password = String(body.password || '');
      if (!clinicId || passwordError(password, { requireDigit: true })) return send(res, 400, { ok: false, error: 'weak_password' });
      const hash = await bcrypt.hash(password, 10);
      const updated = await sb.from('clinics').update({ password: hash }).eq('id', clinicId).select('id');
      if (updated.error || !updated.data?.length) return send(res, 404, { ok: false, error: 'clinic_not_found' });
      return send(res, 200, { ok: true, clinic_id: clinicId });
    }

    if (action === 'create-user') {
      const user = body.user && typeof body.user === 'object' ? body.user : {};
      const clinicId = String(user.clinic_id || '').trim();
      const username = String(user.username || '').trim().toLowerCase();
      const name = String(user.name || '').trim().slice(0, 120);
      const password = String(user.password || '');
      const role = ['admin', 'doctor', 'receptionist'].includes(user.role) ? user.role : 'doctor';
      if (!clinicId || !username || !name || passwordError(password, { requireDigit: true })) {
        return send(res, 400, { ok: false, error: 'weak_password' });
      }
      const hash = await bcrypt.hash(password, 10);
      const row = {
        id: String(user.id || `user-${crypto.randomBytes(6).toString('hex')}`).slice(0, 60),
        clinic_id: clinicId,
        username,
        password: hash,
        role,
        name,
        full_name: name,
        commission_rate: Math.min(100, Math.max(0, Number(user.commission_rate) || 0)),
        created_at: new Date().toISOString(),
      };
      const inserted = await sb.from('users').insert(row).select('id');
      if (inserted.error) return send(res, inserted.error.code === '23505' ? 409 : 500, { ok: false, error: 'db_error' });
      await rememberPassword(sb, { userId: row.id, clinicId, password });
      return send(res, 200, { ok: true, user_id: row.id });
    }

    if (action === 'create-clinic') {
      const clinic = body.clinic && typeof body.clinic === 'object' ? body.clinic : {};
      const adminUser = body.admin && typeof body.admin === 'object' ? body.admin : {};
      const clinicId = String(clinic.id || '').trim();
      const name = String(clinic.name || '').trim().slice(0, 200);
      const password = String(adminUser.password || clinic.password || '');
      if (!/^[a-zA-Z0-9_]+$/.test(clinicId) || !name || passwordError(password, { requireDigit: true })) {
        return send(res, 400, { ok: false, error: 'invalid_payload' });
      }
      const existing = await sb.from('clinics').select('id').eq('id', clinicId).maybeSingle();
      if (existing.data) return send(res, 409, { ok: false, error: 'clinic_taken' });
      const fee = Number(clinic.monthly_fee);
      const plan = ['basic', 'pro', 'premium'].includes(clinic.plan) ? clinic.plan : 'pro';
      const extra = { ...clinic };
      ['id', 'name', 'password', 'status', 'created_at', 'expires_at', 'monthly_fee', 'last_payment_date', 'plan', 'logo', 'admin_password', 'admin_username', 'admin_name'].forEach((key) => { delete extra[key]; });
      const row = {
        id: clinicId,
        name,
        status: clinic.status === 'Inactive' ? 'Inactive' : 'Active',
        created_at: new Date().toISOString(),
        expires_at: String(clinic.expires_at || '').slice(0, 10) || null,
        monthly_fee: Number.isFinite(fee) && fee >= 0 ? Math.round(fee) : 0,
        last_payment_date: String(clinic.last_payment_date || '').slice(0, 10) || null,
        plan,
        password: await bcrypt.hash(password, 10),
        logo: encodeExt(extra, ''),
      };
      if (!row.expires_at) delete row.expires_at;
      if (!row.last_payment_date) delete row.last_payment_date;
      const inserted = await sb.from('clinics').insert(row).select('id');
      if (inserted.error) return send(res, 500, { ok: false, error: 'db_error' });
      const adminName = String(adminUser.name || `${name} Admin`).slice(0, 120);
      const username = String(adminUser.username || clinicId).trim().toLowerCase();
      const userRow = {
        id: String(adminUser.id || `user-${crypto.randomBytes(6).toString('hex')}`).slice(0, 60),
        clinic_id: clinicId,
        username,
        password: row.password,
        role: 'admin',
        name: adminName,
        full_name: adminName,
        commission_rate: 0,
        created_at: new Date().toISOString(),
      };
      const userInsert = await sb.from('users').insert(userRow).select('id');
      if (userInsert.error) {
        await sb.from('clinics').delete().eq('id', clinicId);
        return send(res, 500, { ok: false, error: 'db_error' });
      }
      await rememberPassword(sb, { userId: userRow.id, clinicId, password });
      return send(res, 200, { ok: true, clinic_id: clinicId, user_id: userRow.id });
    }

    const clinicId = String(body.clinic_id || '').trim();
    const key = clinicId.toLowerCase();
    if (!clinicId || PROTECTED_CLINICS.has(key)) return send(res, 403, { ok: false, error: 'protected_clinic' });
    const tables = [
      'payments', 'appointments', 'leads', 'treatment_plans', 'recalls',
      'expenses', 'implants', 'implant_brands', 'xrays', 'cases',
      'services', 'inventory', 'technicians', 'technician_jobs', 'notes',
      'tooth_records', 'service_categories', 'case_categories', 'patients',
    ];
    for (const table of tables) {
      let query = sb.from(table).delete().eq('clinic_id', clinicId);
      if (table === 'patients') query = query.neq('id', 'patient-y2ii8ynf2');
      const removed = await query;
      if (removed.error && removed.error.code !== '42P01' && removed.error.code !== 'PGRST205') {
        return send(res, 500, { ok: false, error: 'db_error' });
      }
    }
    const removedClinic = await sb.from('clinics').delete().eq('id', clinicId).select('id');
    if (removedClinic.error || !removedClinic.data?.length) return send(res, 404, { ok: false, error: 'clinic_not_found' });
    const staff = await sb.from('users').select('id').eq('clinic_id', clinicId);
    for (const user of staff.data || []) {
      if (user?.id) await sb.from('users').delete().eq('id', user.id);
    }
    return send(res, 200, { ok: true, clinic_id: clinicId });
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
