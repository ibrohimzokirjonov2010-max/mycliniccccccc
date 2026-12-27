import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { checkPassword } from '../src/lib/passwordCheck.js';
import { passwordError } from '../src/lib/passwordPolicy.js';
import { concealLoginBlock, enforceLimits, subjectHash } from '../src/lib/signupRules.js';
import { sanitizeUser as toPublicUser, scrubTechNotes } from '../src/utils/password.js';
import { decodeExt, encodeExt, publicLogo } from './_lib/clinicExt.js';
import { clinicApiKey, storeClinicWebhookKey } from './_lib/clinicSecrets.js';
import { accessPlan, normalizePlan, planAllows, planPrice } from './_lib/plans.js';
import { botToken } from './_lib/telegram.js';
import { bodyOf, guard, send } from './_lib/http.js';
import { clinicSignInBlock } from './_lib/payments.js';
import { clinicBillingOnly } from './_lib/trialAccess.js';
import { signBillingToken } from './_lib/billingToken.js';
import { mintSession } from './_lib/crmSession.js';
import { supabaseAdmin } from './_lib/supabaseAdmin.js';
import { accountLoginBlocked, readSession } from './_lib/crmActor.js';
import { deleteAccount } from './_lib/deleteAccount.js';
import { findLoginCandidates } from './_lib/loginLookup.js';
import { googleFinish, googleSignIn } from './_lib/googleAuth.js';
import { trialEndDate } from './_lib/dates.js';
import { signupV3Enabled, requestContext } from './_lib/signupFlag.js';
import { registerV3 } from './_lib/registerV3.js';
import { sendSalesAlert } from './_lib/salesAlert.js';
import { createSignupSession } from './_lib/signupSession.js';
import { consumeDbLimit } from './_lib/rateLimit.js';
import { cancelOrResumeSubscription } from './_lib/cancelSubscription.js';
import { rememberPassword } from './_lib/passwordVault.js';
import { credentialStepUp, ownCredentials, revealCredential, staffCredentials } from './_lib/credentials.js';
import { canChangeOtherUserPassword } from '../src/lib/credentialAccess.js';
import { mergeStaffNotes, projectStaffForActor, projectStaffListForActor } from '../src/lib/staffDirectory.js';
import { appearsOnSchedule } from '../src/lib/scheduleDoctors.js';
import { defaultPageAccessForRole } from '../src/lib/staffRoles.js';
import {
  forceNonAdminCreateRole,
  isManagerActor,
  nonAdminSensitiveChange,
  scheduleChangeAllowed,
  staffDeleteDenied,
  stripNonAdminCreateSecrets,
} from './_lib/staffWriteGuard.js';
import { shadowId } from './_lib/crmSession.js';

/**
 * Klinika foydalanuvchilari uchun server auth + RLS yoqilganda kerak bo'ladigan ochiq (public) amallar.
 *   POST /api/auth?action=login     { clinic_id, username, password } -> { user, clinic, session }
 *   POST /api/auth?action=register  { clinic, admin:{ username, password, name } } -> { clinic_id }
 *   GET  /api/auth?action=clinic-available&id=..       -> { available }
 *   POST /api/auth?action=doctor-register { clinic_id, name, username, password, phone, specialty, commission_rate }
 *   POST /api/auth?action=handoff { token } -> landing token server tomonda tekshiriladi -> { user, clinic, session }
 *   GET  /api/auth?action=public-clinic&slug=..        -> { clinic, doctors }   (faqat xavfsiz maydonlar)
 *   GET  /api/auth?action=public-slots&clinic_id=..    -> { appointments }      (faqat band vaqtlar)
 *   POST /api/auth?action=public-book { clinic_id, doctor_id, name, phone, notes, date, time }
 *   POST /api/auth?action=delete-account   Authorization: Bearer <session>  { confirm: true }
 *   GET|POST /api/auth?action=clinic-staff Authorization: Bearer <session>  -> { staff } scoped to the actor clinic
 * session = Supabase Auth sessiyasi (Supabase ES256 bilan imzolagan), app_metadata.clinic_id bilan.
 * Parollar/hashlar hech qachon javobga qo'shilmaydi.
 */
const PRIVATE_EXT = new Set(['api_key', 'license_key', 'payme_merchant_id', 'click_service_id', 'click_merchant_id',
  'payment_ledger', 'pending_order', 'owner_email', 'owner_phone', 'webhook_status', 'last_webhook_at', 'billing_status',
  'payment_provider', 'billing_cycle']);
const TRIAL_DAYS = 14; // src/config/landingPricing.js va api/_lib/dates.js bilan bir xil
const BILLING_EXT = new Set(['tariff', 'subscription_status', 'trial_ends_at', 'payment_ledger', 'pending_order', 'billing_status',
  'billing_cycle', 'payment_provider', 'charge_failures', 'card_token', 'masked_pan', 'payment_method_id', 'period_ends_at',
  'first_charge_date', 'last_payment_date', 'expires_at', 'monthly_fee', 'plan', 'status', 'api_key', 'license_key',
  'canceled_at', 'cancelled_at', 'cancel_at_period_end', 'canceled_by', 'canceled_by_role', 'canceled_from_status']);
const CLINIC_COLS = ['id', 'name', 'password', 'status', 'created_at', 'expires_at', 'monthly_fee', 'last_payment_date', 'plan', 'logo'];

const loginHits = new Map();
function loginLookupAllowed(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'ip').split(',')[0].trim();
  const now = Date.now();
  const arr = (loginHits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (arr.length >= 20) return false;
  arr.push(now);
  loginHits.set(ip, arr);
  return true;
}

const norm = (id) => String(id || '').toLowerCase().trim().replace(/-/g, '_');
const likeId = (id) => String(id || '').toLowerCase().trim().replace(/[%\\]/g, '').replace(/[-_]/g, '_');
const str = (v, max = 300) => String(v ?? '').trim().slice(0, max);

function sanitizeUser(u) {
  return toPublicUser(u);
}

function safeClinic(row, { full = false } = {}) {
  if (!row) return null;
  const { password, ...rest } = row;
  const logo = publicLogo(row.logo);
  if (full) return { ...rest, logo };
  const { ext, rawLogo } = decodeExt(logo);
  const pub = {};
  Object.entries(ext).forEach(([k, v]) => { if (!PRIVATE_EXT.has(k)) pub[k] = v; });
  return { ...rest, ...pub, logo: rawLogo };
}

async function revealClinicKey(sb, req, body) {
  const actor = await actorFrom(req, sb);
  if (!actor) return [401, { ok: false, error: 'unauthorized' }];
  const role = String(actor.role || '').toLowerCase();
  if (role !== 'owner' && role !== 'admin') return [403, { ok: false, error: 'forbidden' }];
  const password = String(body.password || '');
  if (!password) return [400, { ok: false, error: 'missing_fields' }];
  const { data: user } = await sb.from('users').select('*').eq('id', actor.userId).maybeSingle();
  if (!user || norm(user.clinic_id) !== norm(actor.clinicId)) return [403, { ok: false, error: 'forbidden' }];
  const hash = await storedHash(sb, user);
  if (!(await checkPassword(password, hash))) return [401, { ok: false, error: 'bad_password' }];
  const { data: clinic } = await sb.from('clinics').select('id,logo').ilike('id', likeId(actor.clinicId)).limit(1).maybeSingle();
  const clinicId = clinic?.id || actor.clinicId;
  const logoKey = String(decodeExt(clinic?.logo).ext.api_key || '');
  let apiKey = await clinicApiKey(sb, { clinicId, logoApiKey: logoKey });
  if (body.rotate) {
    apiKey = `whsec_${crypto.randomBytes(18).toString('hex')}`;
    const storedPrivately = await storeClinicWebhookKey(sb, clinicId, apiKey);
    const { ext, rawLogo } = decodeExt(clinic?.logo);
    if (storedPrivately) delete ext.api_key;
    else ext.api_key = apiKey;
    await sb.from('clinics').update({ logo: encodeExt(ext, rawLogo) }).eq('id', clinicId);
  }
  return [200, { ok: true, api_key: apiKey }];
}

async function findClinicBySlug(sb, slug) {
  const s = str(slug, 80).toLowerCase();
  if (!s) return null;
  const { data: direct } = await sb.from('clinics').select('*').ilike('id', likeId(s)).limit(1);
  if (direct && direct[0]) return direct[0];
  const { data: all } = await sb.from('clinics').select('*').ilike('logo', '[EXT]%').limit(5000);
  return (all || []).find((c) => {
    const { ext } = decodeExt(c.logo);
    return String(ext.slug || '').toLowerCase() === s || String(c.id).replace(/-/g, '') === s.replace(/-/g, '');
  }) || null;
}

/** RLS SQL'dan keyin hash crm_private.user_passwords'da (faqat service_role RPC). Undan oldin users.password. */
async function storedHash(sb, u) {
  try {
    const { data, error } = await sb.rpc('crm_user_password_hash', { p_user_id: String(u.id) });
    if (!error && typeof data === 'string' && data) return data;
  } catch { /* RPC hali yo'q */ }
  return u.password;
}

function decodeTech(notes) {
  const n = typeof notes === 'string' ? notes : '';
  if (!n.startsWith('[TECH_DATA]')) return {};
  const end = n.indexOf('[END_TECH]');
  if (end === -1) return {};
  try { return JSON.parse(n.substring(11, end)) || {}; } catch { return {}; }
}

const esc = (v) => String(v ?? '').replace(/[<>&]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[ch]));

/** Klinika lead chatiga Telegram xabari (bot token faqat serverda). Xato bo'lsa jim o'tadi. */
async function notifyClinic(sb, clinicId, clinicName, text) {
  try {
    const { data: rows } = await sb.from('botconfigs').select('*').eq('clinic_id', clinicId).limit(20);
    const cfg = (rows || []).map((r) => ({ ...r, ...decodeTech(r.notes) }))
      .find((r) => r.isActive !== false && (r.leadChatId || r.lead_chat_id));
    if (!cfg) return false;
    const chatId = String(cfg.leadChatId || cfg.lead_chat_id).trim();
    const token = String(cfg.botToken || '').trim() || botToken();
    if (!token || !/^-?\d{3,20}$/.test(chatId)) return false;
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: `🧾 <b>Nomi:</b> ${esc(clinicName)}\n${text}`.slice(0, 4000), parse_mode: 'HTML' }),
      signal: AbortSignal.timeout(5000),
    });
    return r.ok;
  } catch { return false; }
}

async function login(sb, body) {
  const clinicId = str(body.clinic_id, 80);
  const username = str(body.username, 80).toLowerCase();
  const password = String(body.password || '');
  if (!clinicId || !username || !password) return [400, { ok: false, error: 'missing_fields' }];

  const { data: users, error } = await findLoginCandidates(sb, likeId(clinicId), username);
  if (error) return [500, { ok: false, error: 'db_error' }];
  let user = null;
  for (const u of users || []) {
    if (!u?.username || norm(u.clinic_id) !== norm(clinicId)) continue;
    if (String(u.username).toLowerCase().trim() !== username) continue;
    if (await checkPassword(password, await storedHash(sb, u))) { user = u; break; }
  }
  if (!user) return [401, { ok: false, error: 'invalid_credentials' }];
  if (accountLoginBlocked(user)) return [403, { ok: false, error: 'account_disabled' }];
  await rememberPassword(sb, { userId: user.id, clinicId: user.clinic_id, password });

  const { data: clinic } = await sb.from('clinics').select(CLINIC_COLS.join(',')).ilike('id', likeId(user.clinic_id)).limit(1).maybeSingle();
  const blocked = clinicSignInBlock(clinic);
  if (blocked) return signupV3Enabled() ? concealLoginBlock(blocked) : blocked;

  if (clinicBillingOnly(clinic)) {
    return [200, {
      ok: true,
      user: sanitizeUser(user),
      clinic: safeClinic(clinic, { full: true }),
      session: null,
      billing_only: true,
      billing_token: signBillingToken({ clinicId: clinic.id, userId: user.id, role: user.role || '' }),
    }];
  }

  const session = await mintSession(sb, { key: `user:${user.id}`, clinicId: clinic.id, role: String(user.role || 'staff'), userId: user.id });
  return [200, {
    ok: true,
    user: sanitizeUser(user),
    clinic: safeClinic(clinic, { full: true }),
    session,
    billing_only: false,
  }];
}

export async function register(sb, body, ctx) {
  if (signupV3Enabled()) return registerV3(sb, body, ctx);
  const c = body.clinic && typeof body.clinic === 'object' ? body.clinic : null;
  const a = body.admin && typeof body.admin === 'object' ? body.admin : null;
  const id = str(c?.id, 60).toLowerCase();
  if (!c || !a || !/^[a-z0-9]+([_-][a-z0-9]+)*$/.test(id) || !str(c.name) || !str(a.username, 80) || !a.password) {
    return [400, { ok: false, error: 'invalid_payload' }];
  }
  if (passwordError(a.password)) return [400, { ok: false, error: 'weak_password' }];
  const username = str(a.username, 80).toLowerCase();
  if (username === 'admin' || username === 'root' || username === 'administrator') {
    return [409, { ok: false, error: 'username_taken' }];
  }
  const { data: sameName } = await sb.from('users').select('id').ilike('username', username).limit(1);
  if (sameName && sameName.length) return [409, { ok: false, error: 'username_taken' }];
  const { data: taken } = await sb.from('clinics').select('id').ilike('id', likeId(id)).limit(1);
  if (taken && taken.length) return [409, { ok: false, error: 'clinic_taken' }];

  // Tarif/sinov/billing maydonlari FAQAT serverda belgilanadi (klientdan kelgani e'tiborsiz).
  const plan = normalizePlan(c.plan);
  const now = new Date();
  const trialEnd = trialEndDate(now, TRIAL_DAYS);
  const { ext: clientExt, rawLogo } = decodeExt(c.logo);
  const ext = {};
  Object.entries(clientExt).forEach(([k, v]) => { if (!BILLING_EXT.has(k) && !PRIVATE_EXT.has(k)) ext[k] = v; });
  ext.signup_source = clientExt.signup_source === 'landing' ? 'landing' : 'manual';
  ext.subscription_status = 'trialing';
  ext.trial_ends_at = trialEnd;
  ext.tariff = plan;
  if (['click', 'mock'].includes(clientExt.payment_provider)) ext.payment_provider = clientExt.payment_provider;
  const row = {
    id,
    name: str(c.name, 200),
    status: 'Active',
    created_at: now.toISOString(),
    expires_at: trialEnd,
    monthly_fee: planPrice(plan),
    plan,
    logo: encodeExt(ext, rawLogo),
  };
  const passHash = await bcrypt.hash(String(a.password), 10);
  // clinics.password is NOT NULL for landing upserts. It is not a login secret.
  row.password = `sealed-${crypto.randomBytes(9).toString('hex')}`;
  const ins = await sb.from('clinics').insert(row);
  if (ins.error) return [ins.error.code === '23505' ? 409 : 500, { ok: false, error: ins.error.code === '23505' ? 'clinic_taken' : 'db_error' }];

  const userRow = {
    id: str(a.id, 60) || `user-${Math.random().toString(36).slice(2, 11)}`,
    clinic_id: id,
    username: username,
    password: passHash,
    role: 'admin',
    name: str(a.name || a.username, 120),
    full_name: str(a.full_name || a.name || a.username, 120),
    commission_rate: 0,
    created_at: new Date().toISOString(),
  };
  const u = await sb.from('users').insert(userRow);
  if (u.error) {
    await sb.from('clinics').delete().eq('id', id);
    return [500, { ok: false, error: 'db_error' }];
  }
  await rememberPassword(sb, { userId: userRow.id, clinicId: id, password: a.password });
  if (ctx?.source !== 'google') {
    await sendSalesAlert({
      clinicName: str(c.name, 200),
      ownerName: str(a.name || a.full_name || a.username, 120),
      phone: str(a.phone || c.phone, 40),
      city: str(a.city || c.city, 80),
      source: 'web',
      trialEnd,
      clinicId: id,
      registeredAt: now,
    });
  }
  return [200, { ok: true, clinic_id: id, user_id: userRow.id }];
}

async function clinicLookup(sb, q, req) {
  const ip = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'ip').split(',')[0].trim();
  const limited = await enforceLimits(
    (args) => consumeDbLimit(sb, args),
    'lookup',
    { ip: subjectHash('ip', ip, process.env.CARD_BINDING_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'signup-v3') },
  );
  if (!limited.ok) return [limited.status === 429 ? 429 : 503, { ok: false, error: limited.status === 429 ? 'too_many_requests' : 'unavailable' }];
  const id = str(q.id, 80);
  if (!id) return [400, { ok: false, error: 'missing_fields' }];
  const prefix = norm(id).replace(/[%\\]/g, '');
  const listed = await sb.rpc('clinic_norm_ids', { p_prefix: prefix });
  if (listed.error) return [503, { ok: false, error: 'unavailable' }];
  const exact = (listed.data || []).find((rowId) => norm(rowId) === norm(id));
  if (!exact) return [404, { ok: false, error: 'not_found' }];
  const { data, error } = await sb.from('clinics').select('name').eq('id', exact).maybeSingle();
  if (error || !data) return [404, { ok: false, error: 'not_found' }];
  return [200, { ok: true, name: String(data.name || '') }];
}

async function publicClinic(sb, q) {
  const clinic = await findClinicBySlug(sb, q.slug);
  if (!clinic) return [404, { ok: false, error: 'clinic_not_found' }];
  const packed = safeClinic(clinic);
  if (packed?.is_public === false || packed?.is_public === 'false' || packed?.is_public === 0) {
    return [404, { ok: false, error: 'clinic_not_found' }];
  }
  const { data: users } = await sb.from('users').select('id,name,full_name,role,specialty,clinic_id,notes').eq('clinic_id', clinic.id).limit(500);
  const doctors = (users || [])
    .filter((row) => appearsOnSchedule(row))
    .map(({ notes, ...row }) => row);
  return [200, { ok: true, clinic: packed, doctors }];
}

async function publicSlots(sb, q) {
  const clinicId = str(q.clinic_id, 80);
  if (!clinicId) return [400, { ok: false, error: 'missing_clinic' }];
  const { data, error } = await sb.from('appointments').select('date,time,duration,duration_minutes,doctor_id,doctor_name,status').eq('clinic_id', clinicId).limit(5000);
  if (error) return [500, { ok: false, error: 'db_error' }];
  return [200, { ok: true, appointments: data || [] }];
}

async function publicBook(sb, b) {
  const clinicId = str(b.clinic_id, 80);
  const name = str(b.name, 120);
  const phone = str(b.phone, 40);
  const date = str(b.date, 20);
  const time = str(b.time, 10);
  const note = str(b.notes, 1000);
  if (!clinicId || !name || !phone || !date || !time) return [400, { ok: false, error: 'missing_fields' }];
  const { data: clinic } = await sb.from('clinics').select('id,name,status').eq('id', clinicId).maybeSingle();
  if (!clinic || clinic.status !== 'Active') return [404, { ok: false, error: 'clinic_not_found' }];
  let doctor = null;
  if (b.doctor_id) {
    const { data } = await sb.from('users').select('id,name').eq('id', str(b.doctor_id, 80)).eq('clinic_id', clinicId).maybeSingle();
    doctor = data;
  }
  const now = new Date().toISOString();
  const rid = () => Math.random().toString(36).slice(2, 11);
  const pid = `patient-${rid()}`;
  const p = await sb.from('patients').insert({ id: pid, clinic_id: clinicId, full_name: name, phone, status: 'Active', notes: '[ONLINE YOZILISH] Public sahifa orqali', created_date: now }).select('id').single();
  if (p.error) return [500, { ok: false, error: 'db_error' }];
  await sb.from('leads').insert({ id: `lead-${rid()}`, clinic_id: clinicId, name, phone, notes: `Shifokor: ${doctor?.name || ''}. Xabar: ${note}`, status: 'new', source: 'Website', created_date: now });
  const ap = await sb.from('appointments').insert({
    id: `appointment-${rid()}${rid()}`.slice(0, 24), clinic_id: clinicId, doctor_id: doctor ? String(doctor.id) : null, doctor_name: doctor?.name || null,
    patient_id: p.data.id, patient_name: name, patient_phone: phone, date, time, status: 'Scheduled',
    service_name: 'Online yozilish', price: 0, duration: 30, notes: `ONLINE YOZILISH. Izoh: ${note}`, created_date: now,
  });
  if (ap.error) return [500, { ok: false, error: 'db_error' }];
  await notifyClinic(sb, clinicId, clinic.name || clinicId,
    `🥳 <b>Online yozilish:</b>\n1. Ismi: ${esc(name)}\n2. Telefon: ${esc(phone)}\n📅 ${esc(date)} ${esc(time)}${doctor?.name ? `\n👨‍⚕️ ${esc(doctor.name)}` : ''}${note ? `\nℹ️ ${esc(note)}` : ''}\nℹ️ <b>Manba:</b> Website`);
  return [200, { ok: true, patient_id: p.data.id }];
}

async function doctorRegister(sb, b) {
  const clinicId = str(b.clinic_id, 80).toLowerCase();
  const name = str(b.name, 120);
  const username = str(b.username, 60);
  const password = String(b.password || '');
  if (!clinicId || !name || !username || !password) return [400, { ok: false, error: 'missing_fields' }];
  if (!/^[A-Za-z0-9._@-]{3,60}$/.test(username)) return [400, { ok: false, error: 'bad_username' }];
  if (passwordError(password, { requireDigit: signupV3Enabled() })) return [400, { ok: false, error: 'weak_password' }];
  const { data: clinic } = await sb.from('clinics').select('id,name,status,expires_at,plan,logo').ilike('id', likeId(clinicId)).limit(1).maybeSingle();
  const blocked = clinicSignInBlock(clinic);
  if (blocked) return blocked;
  if (!planAllows(accessPlan(clinic), 'doctor_accounts')) return [403, { ok: false, error: 'plan_required' }];
  const { data: staff, error: se } = await sb.from('users').select('id,username').eq('clinic_id', clinic.id).limit(2000);
  if (se) return [500, { ok: false, error: 'db_error' }];
  if ((staff || []).some((u) => String(u.username || '').toLowerCase().trim() === username.toLowerCase())) return [409, { ok: false, error: 'username_taken' }];
  const commission = Math.min(100, Math.max(0, Number(b.commission_rate) || 0));
  const row = {
    id: `user-${Math.random().toString(36).slice(2, 11)}`,
    clinic_id: clinic.id,
    username,
    password: await bcrypt.hash(password, 10),
    role: 'doctor', // klient roli e'tiborsiz: o'zi ro'yxatdan o'tgan faqat shifokor bo'ladi
    name,
    full_name: name,
    phone: str(b.phone, 40) || null,
    specialty: str(b.specialty, 80) || null,
    commission_rate: commission,
    created_at: new Date().toISOString(),
  };
  const ins = await sb.from('users').insert(row);
  if (ins.error) return [ins.error.code === '23505' ? 409 : 500, { ok: false, error: ins.error.code === '23505' ? 'username_taken' : 'db_error' }];
  await rememberPassword(sb, { userId: row.id, clinicId: clinic.id, password });
  await notifyClinic(sb, clinic.id, clinic.name || clinic.id,
    `👨‍⚕️ <b>Yangi shifokor o'zi ro'yxatdan o'tdi:</b> ${esc(name)} (login: ${esc(username)}). Tanimasangiz, Xodimlar bo'limidan o'chiring.`);
  return [200, { ok: true, user_id: row.id }];
}

async function reissueSession(sb, req) {
  const actor = await actorFrom(req, sb);
  if (!actor?.userId || !actor.clinicId || actor.platform) return [401, { ok: false, error: 'unauthorized' }];
  const { data: clinic } = await sb.from('clinics').select(CLINIC_COLS.join(',')).ilike('id', likeId(actor.clinicId)).limit(1).maybeSingle();
  const blocked = clinicSignInBlock(clinic);
  if (blocked) return blocked;
  if (clinicBillingOnly(clinic)) {
    return [200, {
      ok: true,
      session: null,
      billing_only: true,
      billing_token: signBillingToken({ clinicId: clinic.id, userId: actor.userId, role: actor.role || '' }),
    }];
  }
  const session = await mintSession(sb, {
    key: `user:${actor.userId}`,
    clinicId: clinic.id,
    role: String(actor.role || 'staff'),
    userId: actor.userId,
  });
  return [200, { ok: true, session, billing_only: false }];
}

async function handoff(sb, b) {
  const landing = String(process.env.LANDING_URL || process.env.VITE_LANDING_URL || '').trim().replace(/\/$/, '');
  const token = str(b.token, 4000);
  if (!landing) return [503, { ok: false, error: 'handoff_not_configured' }];
  if (!token) return [400, { ok: false, error: 'missing_token' }];
  let data = null;
  try {
    const r = await fetch(`${landing}/api/auth/handoff`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }), signal: AbortSignal.timeout(8000),
    });
    data = await r.json().catch(() => null);
    if (!r.ok || !data?.user) return [401, { ok: false, error: data?.error || 'handoff_rejected' }];
  } catch { return [502, { ok: false, error: 'handoff_upstream' }]; }
  // Landing javobidagi foydalanuvchi bizning bazada aynan shu klinikada bo'lishi shart.
  const { data: user } = await sb.from('users').select('*').eq('id', str(data.user.id, 80)).maybeSingle();
  if (!user || norm(user.clinic_id) !== norm(data.user.clinic_id)) return [401, { ok: false, error: 'handoff_user_mismatch' }];
  if (accountLoginBlocked(user)) return [403, { ok: false, error: 'account_disabled' }];
  const { data: clinic } = await sb.from('clinics').select(CLINIC_COLS.join(',')).ilike('id', likeId(user.clinic_id)).limit(1).maybeSingle();
  const blocked = clinicSignInBlock(clinic);
  if (blocked) return blocked;
  if (clinicBillingOnly(clinic)) {
    return [200, {
      ok: true,
      user: sanitizeUser(user),
      clinic: safeClinic(clinic, { full: true }),
      session: null,
      billing_only: true,
      billing_token: signBillingToken({ clinicId: clinic.id, userId: user.id, role: user.role || '' }),
    }];
  }
  const session = await mintSession(sb, { key: `user:${user.id}`, clinicId: clinic.id, role: String(user.role || 'staff'), userId: user.id });
  return [200, {
    ok: true,
    user: sanitizeUser(user),
    clinic: safeClinic(clinic, { full: true }),
    session,
    billing_only: false,
  }];
}

function pageGranted(notes, key) {
  const raw = typeof notes === 'string' ? notes : '';
  if (!raw.startsWith('[TECH_DATA]')) return false;
  const end = raw.indexOf('[END_TECH]');
  if (end < 12) return false;
  try {
    return JSON.parse(raw.slice(11, end))?.page_access?.[key] === true;
  } catch {
    return false;
  }
}

function missingColumn(error) {
  const message = String(error?.message || '');
  const code = String(error?.code || '');
  if (code !== '42703' && code !== 'PGRST204' && !/column/i.test(message)) return '';
  const match = message.match(/column "([A-Za-z_][A-Za-z0-9_]*)"/)
    || message.match(/the '([A-Za-z_][A-Za-z0-9_]*)' column/)
    || message.match(/column (?:[\w"]+\.)+([A-Za-z_][A-Za-z0-9_]*) does not exist/i);
  return match ? match[1] : '';
}

const STAFF_PROTECTED = new Set(['id', 'password', 'clinic_id', 'role', 'username']);

const STAFF_LIST_COLS = 'id,clinic_id,username,name,full_name,phone,specialty,role,commission_rate,base_salary,notes,created_at,updated_date';
// Pending CEO decision. Staff-page grants do not receive pay fields while this is false.
const STAFF_GRANTED_SEES_PAY = false;

function staffProjectionActor(actor) {
  return { ...actor, seesPay: STAFF_GRANTED_SEES_PAY };
}

async function clinicStaff(sb, actor) {
  if (!actor) return [401, { ok: false, error: 'unauthorized' }];
  if (!actor.platform && !actor.clinicId) return [403, { ok: false, error: 'forbidden' }];
  let query = sb.from('users').select(STAFF_LIST_COLS).limit(2000);
  if (!actor.platform) query = query.eq('clinic_id', actor.clinicId);
  const { data, error } = await query;
  if (error) return [500, { ok: false, error: 'db_error' }];
  return [200, { ok: true, users: projectStaffListForActor(data || [], staffProjectionActor(actor)) }];
}

async function actorFrom(req, sb) {
  const session = await readSession(sb, req);
  if (!session) return null;
  return {
    userId: session.userId,
    clinicId: session.clinicId,
    role: session.role,
    admin: session.admin,
    platform: session.platform,
    notes: session.notes,
  };
}

function canManageStaff(actor) {
  return !!(actor && (actor.platform || actor.admin || pageGranted(actor.notes, 'staff')));
}

async function writeUserRow(sb, record, existingId) {
  let payload = { ...record };
  for (let attempt = 0; attempt < 12; attempt++) {
    const result = existingId
      ? await sb.from('users').update(payload).eq('id', existingId)
      : await sb.from('users').insert(payload);
    if (!result.error) return null;
    const column = missingColumn(result.error);
    if (!column || STAFF_PROTECTED.has(column) || !Object.prototype.hasOwnProperty.call(payload, column)) {
      return result.error;
    }
    delete payload[column];
  }
  return { code: 'db_error' };
}

async function revokeOtherSessions(sb, userId) {
  const authId = shadowId(`user:${userId}`);
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !key || !authId) return false;
  try {
    const response = await fetch(`${url}/auth/v1/admin/users/${authId}/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, apikey: key },
      signal: AbortSignal.timeout(5000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function changePassword(sb, req, body) {
  const actor = await actorFrom(req, sb);
  if (!actor) return [401, { ok: false, error: 'unauthorized' }];
  const password = String(body.password || '');
  if (passwordError(password, { requireDigit: signupV3Enabled() })) return [400, { ok: false, error: 'weak_password' }];
  const userId = str(body.user_id || actor.userId, 80);
  if (!userId) return [400, { ok: false, error: 'missing_fields' }];
  let query = sb.from('users').select('id,clinic_id,role,password').eq('id', userId);
  if (!actor.platform) query = query.eq('clinic_id', actor.clinicId);
  const { data: target } = await query.maybeSingle();
  if (!target) return [404, { ok: false, error: 'user_not_found' }];
  const own = String(userId) === String(actor.userId);
  if (own) {
    const current = String(body.current_password || '');
    if (!current) return [400, { ok: false, error: 'current_password_required' }];
    if (!(await checkPassword(current, await storedHash(sb, target)))) return [401, { ok: false, error: 'bad_password' }];
  } else if (!canChangeOtherUserPassword(actor, target)) {
    return [403, { ok: false, error: 'forbidden' }];
  }
  const updated = await sb.from('users').update({ password: await bcrypt.hash(password, 10) }).eq('id', target.id);
  if (updated.error) return [500, { ok: false, error: 'db_error' }];
  await rememberPassword(sb, { userId: target.id, clinicId: target.clinic_id, password });
  if (!own) await revokeOtherSessions(sb, target.id);
  return [200, { ok: true, user_id: target.id }];
}

function staffWriteUser(actor, row) {
  const safe = sanitizeUser(row);
  if (actor.platform || actor.admin) return safe;
  return projectStaffForActor(safe, staffProjectionActor(actor));
}

async function deleteStaff(sb, actor, body) {
  if (!canManageStaff(actor)) return [403, { ok: false, error: 'forbidden' }];
  const userId = str(body.user_id || body.id || body.user?.id, 80);
  if (!userId) return [400, { ok: false, error: 'missing_fields' }];
  let query = sb.from('users').select('id,clinic_id,role').eq('id', userId);
  if (!actor.platform) query = query.eq('clinic_id', actor.clinicId);
  const { data: target } = await query.maybeSingle();
  if (!target) return [404, { ok: false, error: 'user_not_found' }];
  if (!actor.platform && norm(target.clinic_id) !== norm(actor.clinicId)) return [403, { ok: false, error: 'forbidden' }];
  const deleteDenied = staffDeleteDenied(actor, target);
  if (deleteDenied) return [403, { ok: false, error: deleteDenied }];
  const removed = await sb.from('users').delete().eq('id', target.id).eq('clinic_id', target.clinic_id);
  if (removed.error) return [500, { ok: false, error: 'db_error' }];
  return [200, { ok: true, user_id: target.id }];
}

async function saveStaff(sb, req, body) {
  const actor = await actorFrom(req, sb);
  if (!actor) return [401, { ok: false, error: 'unauthorized' }];
  if (body?.op === 'delete' || body?.delete === true) return deleteStaff(sb, actor, body);
  if (!canManageStaff(actor)) return [403, { ok: false, error: 'forbidden' }];
  let input = body.user && typeof body.user === 'object' ? body.user : body;
  const clinicId = actor.platform ? str(input.clinic_id || actor.clinicId, 80) : actor.clinicId;
  const requestedId = str(input.id, 80);
  let existing = null;
  if (requestedId) {
    const { data } = await sb.from('users').select(STAFF_LIST_COLS).eq('id', requestedId).maybeSingle();
    existing = data;
    if (existing && !actor.platform && norm(existing.clinic_id) !== norm(clinicId)) return [403, { ok: false, error: 'forbidden' }];
  }
  if (!existing && !isManagerActor(actor)) input = stripNonAdminCreateSecrets(input);
  if (existing && !isManagerActor(actor) && ['admin', 'owner'].includes(String(existing.role || '').toLowerCase())) {
    return [403, { ok: false, error: 'forbidden' }];
  }

  const username = str(input.username || existing?.username, 80);
  const name = str(input.name || input.full_name || existing?.name || existing?.full_name || username, 120);
  let role = str(input.role || existing?.role || 'doctor', 40).toLowerCase();
  if (!existing && !isManagerActor(actor)) role = forceNonAdminCreateRole(role);
  if (!clinicId || !username || !name) return [400, { ok: false, error: 'missing_fields' }];
  if (!['admin', 'owner', 'doctor', 'receptionist', 'assistant'].includes(role)) return [400, { ok: false, error: 'bad_role' }];
  if ((role === 'admin' || role === 'owner') && !actor.admin && !actor.platform) return [403, { ok: false, error: 'forbidden' }];
  if (existing && String(existing.role || '').toLowerCase() !== role && (String(existing.role || '').toLowerCase() === 'admin' || String(existing.role || '').toLowerCase() === 'owner') && !actor.admin && !actor.platform) {
    return [403, { ok: false, error: 'forbidden' }];
  }
  const password = input.password ? String(input.password) : '';
  if (password && passwordError(password, { requireDigit: signupV3Enabled() })) return [400, { ok: false, error: 'weak_password' }];
  if (!existing && role === 'doctor') {
    const { data: clinic } = await sb.from('clinics').select('id,plan,logo').eq('id', clinicId).maybeSingle();
    if (clinic && !planAllows(accessPlan(clinic), 'doctor_accounts')) return [403, { ok: false, error: 'plan_required' }];
  }
  const { data: staff } = await sb.from('users').select('id,username,role').eq('clinic_id', clinicId).limit(2000);
  const taken = (staff || []).find((u) => String(u.username || '').toLowerCase() === username.toLowerCase() && u.id !== existing?.id);
  if (taken) return [409, { ok: false, error: 'username_taken' }];

  const record = {
    clinic_id: existing ? existing.clinic_id : clinicId,
    username,
    role,
    name,
    full_name: str(input.full_name || name, 120),
  };
  if (input.phone !== undefined || !existing) record.phone = str(input.phone ?? existing?.phone, 40) || null;
  if (input.specialty !== undefined || !existing) record.specialty = str(input.specialty ?? existing?.specialty, 80) || null;
  if (isManagerActor(actor) && input.commission_rate !== undefined && input.commission_rate !== null && input.commission_rate !== '') {
    record.commission_rate = Math.min(100, Math.max(0, Number(input.commission_rate) || 0));
  } else if (!existing) {
    record.commission_rate = 0;
  }
  if (isManagerActor(actor) && input.base_salary != null && input.base_salary !== '') record.base_salary = Number(input.base_salary) || 0;
  const notesPatch = { ...input };
  if (typeof input.show_on_schedule === 'boolean') notesPatch.show_on_schedule = input.show_on_schedule;
  if (input.page_access && typeof input.page_access === 'object') notesPatch.page_access = input.page_access;
  else if (!existing && defaultPageAccessForRole(role)) notesPatch.page_access = defaultPageAccessForRole(role);
  record.notes = mergeStaffNotes(existing?.notes || '', notesPatch);
  if (existing && !isManagerActor(actor)) {
    const fieldDenied = nonAdminSensitiveChange(existing, input, record.notes);
    if (fieldDenied) return [403, { ok: false, error: fieldDenied }];
    if (!scheduleChangeAllowed(actor, existing, staff || [], existing.notes, record.notes)) {
      return [403, { ok: false, error: 'schedule_owner_set' }];
    }
  }
  if (password) record.password = await bcrypt.hash(password, 10);
  if (existing && password && String(existing.id) !== String(actor.userId) && !canChangeOtherUserPassword(actor, existing)) {
    return [403, { ok: false, error: 'forbidden' }];
  }

  if (!existing) {
    record.id = requestedId || `user-${crypto.randomBytes(6).toString('hex')}`;
    record.created_at = new Date().toISOString();
    if (!password) return [400, { ok: false, error: 'weak_password' }];
    const error = await writeUserRow(sb, record, null);
    if (error) return [error.code === '23505' ? 409 : 500, { ok: false, error: error.code === '23505' ? 'username_taken' : 'db_error' }];
    await rememberPassword(sb, { userId: record.id, clinicId, password });
    return [200, { ok: true, user: staffWriteUser(actor, { ...record, password: undefined }) }];
  }

  const error = await writeUserRow(sb, record, existing.id);
  if (error) return [500, { ok: false, error: 'db_error' }];
  if (password) {
    await rememberPassword(sb, { userId: existing.id, clinicId, password });
    if (String(existing.id) !== String(actor.userId)) await revokeOtherSessions(sb, existing.id);
  }
  return [200, { ok: true, user: staffWriteUser(actor, { ...existing, ...record, id: existing.id, password: undefined }) }];
}

export default async function handler(req, res) {
  const action = String(req.query?.action || '');
  const isGet = ['clinic-available', 'login-available', 'public-clinic', 'public-slots', 'clinic-lookup', 'clinic-staff'].includes(action);
  // Cached clinic-staff bundles still POST during rollout; GET is the current read.
  const method = action === 'clinic-staff' ? ['GET', 'POST'] : (isGet ? 'GET' : 'POST');
  // Landing registration is server-to-server, so many clinics share one egress IP.
  // Keep a per-phone / per-token cap, and a higher IP cap, instead of 5 per IP.
  const limits = { login: 20, register: 40, 'public-book': 10, 'doctor-register': 5, handoff: 20, 'save-staff': 30, 'change-password': 10, 'delete-account': 5, 'google-auth': 20, 'google-complete': 5, reissue: 20, 'reveal-clinic-key': 8, 'own-credentials': 20, 'staff-credentials': 10, 'reveal-credential': 20, 'credentials-step-up': 8, 'login-available': 20, 'signup-session': 40, 'clinic-lookup': 30, 'cancel-subscription': 8, 'resume-subscription': 8, 'clinic-staff': 240 };
  if (!guard(req, res, { method, limit: limits[action] || 0 })) {
    if (action === 'signup-session') {
      const status = res.statusCode;
      const code = status === 429 ? 'too_many_requests' : status === 403 ? 'forbidden_origin' : status === 405 ? 'method_not_allowed' : 'rejected';
      console.warn('signup-session', { code, status });
    }
    return;
  }
  const sb = supabaseAdmin();
  if (!sb) return send(res, 503, { ok: false, error: 'server_not_configured' });
  const dbLimited = {
    'change-password': 10,
    'reveal-credential': 20,
    'credentials-step-up': 8,
    'own-credentials': 30,
    'staff-credentials': 20,
  };
  if (dbLimited[action]) {
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'ip').split(',')[0].trim();
    const limited = await consumeDbLimit(sb, {
      bucket: `auth_${action}`,
      subject: ip.slice(0, 200),
      limit: dbLimited[action],
      windowSeconds: 10 * 60,
    });
    if (limited && limited.unavailable !== true && limited.ok === false) {
      return send(res, 429, { ok: false, error: 'too_many_requests' });
    }
  }
  try {
    let out;
    if (action === 'login') out = await login(sb, bodyOf(req));
    else if (action === 'register') out = await register(sb, bodyOf(req), requestContext(req));
    else if (action === 'signup-session') {
      out = signupV3Enabled()
        ? await createSignupSession(sb, bodyOf(req), requestContext(req))
        : [400, { ok: false, error: 'bad_request' }];
    } else if (action === 'clinic-lookup') {
      out = signupV3Enabled()
        ? await clinicLookup(sb, req.query || {}, req)
        : [400, { ok: false, error: 'bad_request' }];
    }
    else if (action === 'public-clinic') out = await publicClinic(sb, req.query || {});
    else if (action === 'public-slots') out = await publicSlots(sb, req.query || {});
    else if (action === 'public-book') out = await publicBook(sb, bodyOf(req));
    else if (action === 'doctor-register') out = await doctorRegister(sb, bodyOf(req));
    else if (action === 'handoff') out = await handoff(sb, bodyOf(req));
    else if (action === 'reissue') out = await reissueSession(sb, req);
    else if (action === 'change-password') out = await changePassword(sb, req, bodyOf(req));
    else if (action === 'save-staff') out = await saveStaff(sb, req, bodyOf(req));
    else if (action === 'delete-account') out = await deleteAccount(sb, req, bodyOf(req));
    else if (action === 'google-auth') out = await googleSignIn(sb, bodyOf(req));
    else if (action === 'google-complete') out = await googleFinish(sb, bodyOf(req), { register, ctx: requestContext(req) });
    else if (action === 'reveal-clinic-key') out = await revealClinicKey(sb, req, bodyOf(req));
    else if (action === 'own-credentials') out = await ownCredentials(sb, await actorFrom(req, sb));
    else if (action === 'staff-credentials') out = await staffCredentials(sb, await actorFrom(req, sb));
    else if (action === 'clinic-staff') {
      const actor = await actorFrom(req, sb);
      if (!actor) out = [401, { ok: false, error: 'unauthorized' }];
      else {
        const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'ip').split(',')[0].trim();
        const userLimited = await consumeDbLimit(sb, {
          bucket: 'auth_clinic_staff_user',
          subject: String(actor.userId || '').slice(0, 200),
          limit: 80,
          windowSeconds: 10 * 60,
        });
        const ipLimited = await consumeDbLimit(sb, {
          bucket: 'auth_clinic_staff_ip',
          subject: ip.slice(0, 200),
          limit: 240,
          windowSeconds: 10 * 60,
        });
        if ((userLimited && userLimited.unavailable !== true && userLimited.ok === false)
          || (ipLimited && ipLimited.unavailable !== true && ipLimited.ok === false)) {
          out = [429, { ok: false, error: 'too_many_requests' }];
        } else {
          out = await clinicStaff(sb, actor);
        }
      }
    }
    else if (action === 'credentials-step-up') out = await credentialStepUp(sb, await actorFrom(req, sb), bodyOf(req));
    else if (action === 'reveal-credential') out = await revealCredential(sb, await actorFrom(req, sb), bodyOf(req));
    else if (action === 'cancel-subscription') out = await cancelOrResumeSubscription(sb, await actorFrom(req, sb), 'cancel');
    else if (action === 'resume-subscription') out = await cancelOrResumeSubscription(sb, await actorFrom(req, sb), 'resume');
    else if (action === 'login-available') {
      if (req.method !== 'GET') out = [405, { ok: false, error: 'method_not_allowed' }];
      else if (!loginLookupAllowed(req)) out = [429, { ok: false, error: 'too_many_requests' }];
      else {
        const username = str(req.query?.username, 80).toLowerCase();
        if (!username) out = [400, { ok: false, error: 'missing_fields' }];
        else if (username === 'admin' || username === 'root' || username === 'administrator') {
          out = [200, { ok: true, available: false }];
        } else if (signupV3Enabled()) {
          const clinicId = str(req.query?.clinic_id, 80);
          if (!clinicId) {
            out = [200, { ok: true, available: true }];
          } else {
            const { data } = await sb.from('users').select('id,username').eq('clinic_id', clinicId).limit(2000);
            const taken = (data || []).some((row) => String(row.username || '').toLowerCase().trim() === username);
            out = [200, { ok: true, available: !taken }];
          }
        } else {
          const { data } = await sb.from('users').select('id').ilike('username', username).limit(1);
          out = [200, { ok: true, available: !(data && data.length) }];
        }
      }
    } else if (action === 'clinic-available') {
      const id = str(req.query?.id, 60);
      const { data } = await sb.from('clinics').select('id').ilike('id', likeId(id)).limit(1);
      out = [200, { ok: true, available: !(data && data.length) }];
    } else out = [400, { ok: false, error: 'bad_request' }];
    if (action === 'signup-session' && out[0] !== 200) {
      console.warn('signup-session', { code: out[1]?.error || 'unknown', status: out[0] });
    }
    return send(res, out[0], out[1]);
  } catch (e) {
    const msg = String(e?.message || '');
    return send(res, msg.startsWith('auth_') ? 503 : 500, { ok: false, error: msg.startsWith('auth_') ? 'session_unavailable' : 'server_error' });
  }
}
