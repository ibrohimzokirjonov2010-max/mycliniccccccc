import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { signupPasswordRejected, signupPhoneRejected, signupUsernameProblem } from '../../src/lib/signupAccount.js';
import { SIGNUP_TTL_MS, TERMS_VERSION_RE } from '../../src/lib/signupRules.js';
import { UZ_CITIES } from '../../src/lib/uzCities.js';
import { phoneTaken } from './phoneTaken.js';
import { normalizePlan } from './plans.js';

export function newSignupToken() {
  return `su_${crypto.randomBytes(32).toString('base64url')}`;
}

export function hashSignupToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

export function generatedPassword() {
  return `A1${crypto.randomBytes(24).toString('base64url')}`;
}

function str(value, max) {
  return String(value ?? '').trim().slice(0, max);
}

export function signupDraftError(body) {
  const role = str(body?.role || 'owner', 20).toLowerCase();
  if (role !== 'owner') return 'invalid_payload';
  const clinicName = str(body?.clinic_name, 80);
  const name = str(body?.name, 60);
  const username = str(body?.username, 30).toLowerCase();
  if (clinicName.length < 2 || name.length < 2) return 'invalid_payload';
  if (signupUsernameProblem(username)) return 'bad_username';
  if (signupPasswordRejected(body?.password)) return 'weak_password';
  if (signupPhoneRejected(body?.phone)) return 'phone_format';
  const city = str(body?.city, 80);
  if (city && !UZ_CITIES.includes(city)) return 'invalid_payload';
  if (body?.consent !== true) return 'consent_required';
  if (!TERMS_VERSION_RE.test(str(body?.terms_version, 40))) return 'consent_required';
  return '';
}

export async function createSignupSession(sb, body, ctx = {}, now = new Date()) {
  const error = signupDraftError(body);
  if (error) return [400, { ok: false, error }];
  const phone = await phoneTaken(sb, body?.phone);
  if (phone.error) return [500, { ok: false, error: 'db_error' }];
  if (phone.taken) return [409, { ok: false, error: 'phone_taken' }];
  const token = newSignupToken();
  const row = {
    id: crypto.randomUUID(),
    token_hash: hashSignupToken(token),
    role: 'owner',
    clinic_name: str(body.clinic_name, 80),
    owner_name: str(body.name, 60),
    username: str(body.username, 30).toLowerCase(),
    phone: str(body.phone, 40),
    city: str(body.city, 80) || null,
    password_hash: await bcrypt.hash(String(body.password), 10),
    plan: normalizePlan(body.plan),
    terms_version: str(body.terms_version, 40),
    consent_at: now.toISOString(),
    auto_charge_consent_at: null,
    external_sub: str(body.external_sub, 80) || null,
    ip: str(ctx.ip, 64) || null,
    user_agent: str(ctx.userAgent, 300) || null,
    expires_at: new Date(now.getTime() + SIGNUP_TTL_MS).toISOString(),
    consumed_at: null,
    created_at: now.toISOString(),
  };
  const ins = await sb.from('signup_sessions').insert(row);
  if (ins.error) return [500, { ok: false, error: 'db_error' }];
  return [200, {
    ok: true,
    signup_token: token,
    expires_at: row.expires_at,
  }];
}

/** One-shot claim. The password hash stays on the server. */
export async function claimSignupSession(sb, token) {
  if (!String(token || '').startsWith('su_')) return null;
  const { data, error } = await sb.rpc('consume_signup_session', { p_token_hash: hashSignupToken(token) });
  if (error || !data?.ok || !data.session) return null;
  const session = data.session;
  if (!session.password_hash || !session.clinic_name || !session.username) return null;
  return session;
}

export async function readOpenSignup(sb, token, now = new Date(), { allowConsumed = false } = {}) {
  if (!String(token || '').startsWith('su_')) return null;
  const { data, error } = await sb.from('signup_sessions')
    .select('id,phone,expires_at,consumed_at,external_sub')
    .eq('token_hash', hashSignupToken(token))
    .maybeSingle();
  if (error || !data?.id) return null;
  if (data.consumed_at && !allowConsumed) return null;
  const expired = new Date(data.expires_at).getTime() <= now.getTime();
  return {
    id: data.id,
    phone: data.phone || '',
    external_sub: data.external_sub || '',
    expired,
    consumed: Boolean(data.consumed_at),
  };
}
