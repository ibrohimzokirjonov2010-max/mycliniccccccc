import { clickConfig } from './click.js';
import { readSession } from './crmActor.js';
import { consumeDbLimit } from './rateLimit.js';
import { readOpenSignup } from './signupSession.js';
import { bearerToken } from './signupFlag.js';
import { billingActorFromToken, isBillingToken } from './billingToken.js';
import { cardActor, cardFingerprint, enforceLimits, publicCardError, subjectHash } from '../../src/lib/signupRules.js';

function pepper() {
  return process.env.CARD_BINDING_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'signup-v3';
}

export async function resolveCardActor(sb, req, { allowConsumed = false } = {}) {
  const token = bearerToken(req);
  if (!token) return null;
  if (token.startsWith('su_')) {
    const signup = await readOpenSignup(sb, token, new Date(), { allowConsumed });
    return cardActor({ signup, owner: null, allowConsumed });
  }
  if (isBillingToken(token)) return billingActorFromToken(token);
  const owner = await readSession(sb, req);
  const actor = cardActor({ signup: null, owner });
  if (actor && owner?.clinicId) actor.clinicId = owner.clinicId;
  return actor;
}

export async function guardCard(sb, req, { kind, cardNumber = '', cardToken = '', phone = '' } = {}) {
  const actor = await resolveCardActor(sb, req);
  if (!actor) return { ok: false, status: 401, error: 'unauthorized' };
  const secret = pepper();
  const ip = String(req?.headers?.['x-forwarded-for'] || req?.socket?.remoteAddress || 'ip').split(',')[0].trim();
  const subjects = {
    ip: subjectHash('ip', ip, secret),
    session: subjectHash('session', `${actor.kind}:${actor.id}`, secret),
  };
  const phoneValue = phone || actor.phone;
  if (phoneValue) subjects.phone = subjectHash('phone', phoneValue, secret);
  if (cardNumber) subjects.card = cardFingerprint(cardNumber, secret);
  else if (cardToken) subjects.card = subjectHash('token', cardToken, secret);
  const limited = await enforceLimits((args) => consumeDbLimit(sb, args), kind, subjects);
  if (!limited.ok) return { ok: false, status: limited.status, error: publicCardError(limited.error), actor };
  return { ok: true, actor };
}

export function cardFailure(status, code) {
  return { status, body: { ok: false, error: publicCardError(code) } };
}

export function clickIsConfigured() {
  return clickConfig().configured;
}
