import crypto from 'node:crypto';
import { verifyGoogleIdToken } from './googleToken.js';
import { mintSession } from './crmSession.js';
import { readGoogleProof, signGoogleProof } from './googleProof.js';
import {
  canonicalGooglePhone,
  googleClinicIdError,
  googleLoginDecision,
  googleNameError,
  googlePhoneError,
  usernameFromGoogleEmail,
} from '../../src/lib/googleSignup.js';
import { phoneKey as phoneKeyOf } from '../../src/lib/phoneNumber.js';
import { resolveGoogleClientId } from '../../src/lib/googleClientId.js';

const USER_COLS = 'id,clinic_id,username,name,full_name,phone,role,notes,login_disabled,specialty';

function secret() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}

function clientId() {
  return resolveGoogleClientId(process.env.GOOGLE_CLIENT_ID);
}

async function phoneTaken(sb, phone) {
  const canonical = canonicalGooglePhone(phone);
  const key = phoneKeyOf(phone);
  const { data, error } = await sb.from('users').select('id,phone').ilike('phone', `%${key.slice(3, 12)}%`).limit(30);
  if (error) return { error };
  const hit = (data || []).find((row) => phoneKeyOf(row.phone) === key || row.phone === canonical);
  return { taken: !!hit };
}

function pickUsername(email) {
  const base = usernameFromGoogleEmail(email) || `g${crypto.randomBytes(4).toString('hex')}`;
  return base.slice(0, 40);
}

export async function googleSignIn(sb, body, deps = {}) {
  const verify = deps.verify || verifyGoogleIdToken;
  const issue = deps.mint || mintSession;
  const id = clientId();
  const key = secret();
  if (!id || !key) return [503, { ok: false, error: 'google_not_configured' }];
  let profile;
  try {
    profile = await verify(body.credential, { clientId: id, nonce: String(body.nonce || '') });
  } catch (error) {
    const code = String(error?.message || '');
    if (code === 'email_unverified') return [401, { ok: false, error: 'email_unverified' }];
    if (code === 'bad_nonce') return [401, { ok: false, error: 'bad_nonce' }];
    return [401, { ok: false, error: 'invalid_token' }];
  }
  const lookup = await sb.rpc('crm_google_identity_lookup', { p_sub: profile.sub });
  if (lookup.error) return [503, { ok: false, error: 'google_not_ready' }];
  const decision = googleLoginDecision({ emailVerified: true, linkedUserId: lookup.data || '' });
  if (decision.action === 'login') {
    const { data: user, error } = await sb.from('users').select(USER_COLS).eq('id', decision.userId).maybeSingle();
    if (error || !user) return [404, { ok: false, error: 'user_not_found' }];
    if (user.login_disabled) return [403, { ok: false, error: 'account_disabled' }];
    const { data: clinic } = await sb.from('clinics').select('id,name,status,expires_at,monthly_fee,last_payment_date,plan,logo').eq('id', user.clinic_id).maybeSingle();
    if (!clinic) return [404, { ok: false, error: 'clinic_not_found' }];
    if (clinic.status !== 'Active') return [403, { ok: false, error: 'clinic_inactive' }];
    const session = await issue(sb, { key: `user:${user.id}`, clinicId: clinic.id, role: String(user.role || 'admin'), userId: user.id });
    return [200, { ok: true, linked: true, user, clinic, session }];
  }
  return [200, {
    ok: true,
    linked: false,
    proof: signGoogleProof(key, profile),
    profile: { email: profile.email, name: profile.name },
  }];
}

export async function googleFinish(sb, body, deps = {}) {
  const issue = deps.mint || mintSession;
  const registerOwner = deps.register;
  if (!registerOwner) return [500, { ok: false, error: 'server_error' }];
  const key = secret();
  if (!key) return [503, { ok: false, error: 'google_not_configured' }];
  const proof = readGoogleProof(key, body.proof);
  if (!proof) return [401, { ok: false, error: 'invalid_token' }];
  const name = String(body.name || proof.name || '').trim();
  if (googleNameError(name)) return [400, { ok: false, error: 'name_required' }];
  if (googlePhoneError(body.phone)) return [400, { ok: false, error: 'phone_format' }];
  const clinic = body.clinic && typeof body.clinic === 'object' ? body.clinic : {};
  if (googleClinicIdError(clinic.id) || !String(clinic.name || '').trim()) return [400, { ok: false, error: 'invalid_payload' }];
  const phone = await phoneTaken(sb, body.phone);
  if (phone.error) return [500, { ok: false, error: 'db_error' }];
  if (phone.taken) return [409, { ok: false, error: 'phone_taken' }];
  const username = pickUsername(proof.email);
  const password = crypto.randomBytes(24).toString('base64url');
  const admin = { username, password, name, full_name: name };
  let created = await registerOwner(sb, {
    clinic: { id: String(clinic.id).toLowerCase(), name: clinic.name, plan: clinic.plan },
    admin,
  });
  if (created[1]?.error === 'username_taken') {
    admin.username = `${username.slice(0, 18)}${crypto.randomBytes(2).toString('hex')}`;
    created = await registerOwner(sb, {
      clinic: { id: String(clinic.id).toLowerCase(), name: clinic.name, plan: clinic.plan },
      admin,
    });
  }
  if (created[0] !== 200) return created;
  const userId = created[1].user_id;
  const clinicId = created[1].clinic_id;
  const phoneWrite = await sb.from('users').update({ phone: canonicalGooglePhone(body.phone) }).eq('id', userId).select('id');
  if (phoneWrite.error) {
    await sb.from('users').delete().eq('id', userId);
    await sb.from('clinics').delete().eq('id', clinicId);
    return [phoneWrite.error.code === '23505' ? 409 : 500, { ok: false, error: phoneWrite.error.code === '23505' ? 'phone_taken' : 'db_error' }];
  }
  const link = await sb.rpc('crm_google_identity_link', { p_sub: proof.sub, p_user_id: userId, p_email: proof.email });
  if (link.error) {
    await sb.from('users').delete().eq('id', userId);
    await sb.from('clinics').delete().eq('id', clinicId);
    return [link.error.code === '23505' ? 409 : 503, { ok: false, error: link.error.code === '23505' ? 'google_taken' : 'google_not_ready' }];
  }
  const { data: user } = await sb.from('users').select(USER_COLS).eq('id', userId).maybeSingle();
  const { data: clinicRow } = await sb.from('clinics').select('id,name,status,expires_at,monthly_fee,last_payment_date,plan,logo').eq('id', clinicId).maybeSingle();
  const session = await issue(sb, { key: `user:${userId}`, clinicId, role: 'admin', userId });
  return [200, { ok: true, linked: true, user, clinic: clinicRow, session }];
}
