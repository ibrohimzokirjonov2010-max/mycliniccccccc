import { decodeExt, encodeExt } from './clinicExt.js';
import { tashkentToday } from './dates.js';
import { consumeDbLimit } from './rateLimit.js';
import { cancelExt, resumeExt, accessUntilRaw } from '../../src/lib/subscriptionCancel.js';

const CLINIC_COLS = 'id,name,logo,plan,status,expires_at,monthly_fee,last_payment_date';

function denied(actor) {
  if (!actor) return [401, { ok: false, error: 'unauthorized' }];
  if (actor.platform || !actor.admin) return [403, { ok: false, error: 'forbidden' }];
  if (!String(actor.clinicId || '').trim()) return [403, { ok: false, error: 'forbidden' }];
  return null;
}

function viewOf(clinic, ext) {
  return {
    ok: true,
    clinic_id: clinic.id,
    subscription_status: ext.subscription_status || '',
    canceled_at: ext.canceled_at || null,
    cancel_at_period_end: ext.cancel_at_period_end === true,
    canceled_by: ext.canceled_by || null,
    access_until: accessUntilRaw({ ...clinic, ext, ...ext }),
  };
}

/**
 * POST /api/auth?action=cancel-subscription
 * POST /api/auth?action=resume-subscription
 * Clinic id comes from the session, never from the body.
 * Repeat calls keep the first canceled_at.
 */
export async function cancelOrResumeSubscription(sb, actor, mode, { now = new Date(), today = tashkentToday(now) } = {}) {
  const block = denied(actor);
  if (block) return block;
  if (mode !== 'cancel' && mode !== 'resume') return [400, { ok: false, error: 'bad_request' }];

  const limited = await consumeDbLimit(sb, {
    bucket: mode === 'cancel' ? 'cancel_subscription' : 'resume_subscription',
    subject: `${actor.clinicId}:${actor.userId}`,
    limit: 8,
    windowSeconds: 600,
  });
  if (!limited?.ok) {
    if (limited?.unavailable) return [503, { ok: false, error: 'rate_limit_unavailable' }];
    return [429, { ok: false, error: 'too_many_requests' }];
  }

  const clinicId = String(actor.clinicId).trim();
  const { data: clinic, error } = await sb.from('clinics').select(CLINIC_COLS).eq('id', clinicId).maybeSingle();
  if (error) return [500, { ok: false, error: 'db_error' }];
  if (!clinic) return [404, { ok: false, error: 'clinic_not_found' }];

  const { ext, rawLogo } = decodeExt(clinic.logo);
  const at = now instanceof Date ? now.toISOString() : new Date(now).toISOString();
  const result = mode === 'cancel'
    ? cancelExt(ext, { userId: actor.userId, role: actor.role, at })
    : resumeExt(ext, clinic, today);
  if (result.error) return [409, { ok: false, error: result.error, access_until: accessUntilRaw({ ...clinic, ext }) }];
  if (result.changed) {
    const updated = await sb.from('clinics').update({ logo: encodeExt(result.ext, rawLogo) }).eq('id', clinic.id);
    if (updated.error) return [500, { ok: false, error: 'db_error' }];
  }
  return [200, { ...viewOf(clinic, result.ext), idempotent: !result.changed }];
}
