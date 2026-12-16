import crypto from 'node:crypto';
import { nextClinicId, normClinicId, slugifyClinicName } from '../../src/lib/clinicSlug.js';
import { consentRow, consentRowError, trialCardDecision } from '../../src/lib/signupRules.js';
import { missingColumnFromError } from '../../src/api/missingColumn.js';
import { decodeExt, encodeExt } from './clinicExt.js';
import { trialEndDate } from './dates.js';
import { clickConfig } from './click.js';
import { planPrice, normalizePlan } from './plans.js';
import { verifyProof } from './proof.js';
import { claimSignupSession, readOpenSignup } from './signupSession.js';

const BILLING_EXT = new Set([
  'tariff', 'subscription_status', 'trial_ends_at', 'payment_ledger', 'pending_order', 'billing_status',
  'billing_cycle', 'payment_provider', 'charge_failures', 'card_token', 'masked_pan', 'payment_method_id',
  'period_ends_at', 'first_charge_date', 'last_payment_date', 'expires_at', 'monthly_fee', 'plan', 'status',
  'api_key', 'license_key', 'canceled_at', 'cancelled_at', 'cancel_at_period_end', 'canceled_by',
  'canceled_by_role', 'canceled_from_status',
]);
const PRIVATE_EXT = new Set([
  'api_key', 'license_key', 'payme_merchant_id', 'click_service_id', 'click_merchant_id',
  'payment_ledger', 'pending_order', 'owner_email', 'owner_phone', 'webhook_status', 'last_webhook_at',
  'billing_status', 'payment_provider', 'billing_cycle',
]);
const USER_KEEP = new Set(['id', 'clinic_id', 'username', 'password', 'role']);

async function takenNorms(sb, name) {
  const prefix = normClinicId(slugifyClinicName(name)).replace(/[%\\]/g, '');
  const { data, error } = await sb.rpc('clinic_norm_ids', { p_prefix: prefix });
  const taken = new Set();
  if (!error && Array.isArray(data)) {
    for (const id of data) taken.add(normClinicId(id));
  }
  return taken;
}

async function insertUser(sb, record) {
  let payload = { ...record };
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const result = await sb.from('users').insert(payload);
    if (!result.error) return null;
    const column = missingColumnFromError(result.error);
    if (!column || USER_KEEP.has(column) || !Object.prototype.hasOwnProperty.call(payload, column)) return result.error;
    delete payload[column];
  }
  return { code: 'db_error' };
}

/**
 * Flag-on registration. The clinic row is inserted only after a verified card proof
 * that belongs to this signup session. The id is generated here and is not taken from the client.
 */
export async function registerV3(sb, body, ctx = {}, now = new Date()) {
  const open = await readOpenSignup(sb, body?.signup_token, now);
  if (!open || open.expired) return [400, { ok: false, error: 'signup_expired' }];

  const proof = verifyProof(body?.proof);
  const card = trialCardDecision({
    proof,
    sessionId: open.id,
    clickConfigured: clickConfig().configured,
  });
  if (!card.ok) return [400, card];
  if (open.external_sub && ctx.source !== 'google') return [400, { ok: false, error: 'signup_expired' }];

  const session = await claimSignupSession(sb, body?.signup_token);
  if (!session || session.id !== open.id) return [400, { ok: false, error: 'signup_expired' }];

  const plan = normalizePlan(session.plan);
  const trialEnd = trialEndDate(now);
  const { ext: clientExt, rawLogo } = decodeExt(body?.clinic?.logo);
  const ext = {};
  Object.entries(clientExt).forEach(([key, value]) => {
    if (!BILLING_EXT.has(key) && !PRIVATE_EXT.has(key)) ext[key] = value;
  });
  ext.signup_source = ctx.source === 'google' ? 'google' : 'manual';
  ext.subscription_status = 'trialing';
  ext.trial_ends_at = trialEnd;
  ext.tariff = plan;
  ext.payment_provider = proof.mock ? 'mock' : 'click';

  const taken = await takenNorms(sb, session.clinic_name);
  let clinicId = '';
  let inserted = false;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    clinicId = nextClinicId(session.clinic_name, taken);
    const row = {
      id: clinicId,
      name: String(session.clinic_name).slice(0, 200),
      status: 'Active',
      created_at: now.toISOString(),
      expires_at: trialEnd,
      monthly_fee: planPrice(plan),
      plan,
      logo: encodeExt(ext, rawLogo),
      password: `sealed-${crypto.randomBytes(9).toString('hex')}`,
    };
    const ins = await sb.from('clinics').insert(row);
    if (!ins.error) { inserted = true; break; }
    if (ins.error.code === '23505') {
      taken.add(normClinicId(clinicId));
      continue;
    }
    return [500, { ok: false, error: 'db_error' }];
  }
  if (!inserted) return [409, { ok: false, error: 'clinic_taken' }];

  const userId = `user-${crypto.randomBytes(6).toString('hex')}`;
  const userError = await insertUser(sb, {
    id: userId,
    clinic_id: clinicId,
    username: String(session.username).toLowerCase(),
    password: session.password_hash,
    role: 'admin',
    name: session.owner_name,
    full_name: session.owner_name,
    phone: session.phone || null,
    city: session.city || null,
    commission_rate: 0,
    created_at: now.toISOString(),
  });
  if (userError) {
    await sb.from('clinics').delete().eq('id', clinicId);
    return [userError.code === '23505' ? 409 : 500, { ok: false, error: userError.code === '23505' ? 'username_taken' : 'db_error' }];
  }

  const consent = consentRow({
    userId,
    clinicId,
    termsVersion: session.terms_version,
    autoCharge: Boolean(session.auto_charge_consent_at),
    ip: ctx.ip || session.ip,
    userAgent: ctx.userAgent || session.user_agent,
    source: ctx.source === 'google' ? 'google' : 'register',
    now,
  });
  if (consentRowError(consent)) {
    await sb.from('users').delete().eq('id', userId);
    await sb.from('clinics').delete().eq('id', clinicId);
    return [400, { ok: false, error: 'consent_required' }];
  }
  const consentWrite = await sb.from('legal_consents').insert(consent);
  if (consentWrite.error) {
    await sb.from('users').delete().eq('id', userId);
    await sb.from('clinics').delete().eq('id', clinicId);
    return [500, { ok: false, error: 'db_error' }];
  }

  return [200, { ok: true, clinic_id: clinicId, user_id: userId }];
}
