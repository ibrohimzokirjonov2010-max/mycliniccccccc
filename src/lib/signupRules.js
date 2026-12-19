import crypto from 'node:crypto';

/** Attempt caps for card request, SMS verify, and clinic-name lookup. */
export const CARD_LIMITS = {
  request: {
    ip: { limit: 10, windowSeconds: 10 * 60, minGapSeconds: 0 },
    phone: { limit: 5, windowSeconds: 60 * 60, minGapSeconds: 60 },
    card: { limit: 5, windowSeconds: 60 * 60, minGapSeconds: 0 },
    session: { limit: 8, windowSeconds: 60 * 60, minGapSeconds: 60 },
  },
  verify: {
    ip: { limit: 20, windowSeconds: 10 * 60, minGapSeconds: 0 },
    phone: { limit: 8, windowSeconds: 60 * 60, minGapSeconds: 0 },
    card: { limit: 8, windowSeconds: 60 * 60, minGapSeconds: 0 },
    session: { limit: 8, windowSeconds: 10 * 60, minGapSeconds: 0 },
  },
  lookup: {
    ip: { limit: 30, windowSeconds: 10 * 60, minGapSeconds: 0 },
  },
  attach: {
    ip: { limit: 10, windowSeconds: 10 * 60, minGapSeconds: 0 },
    session: { limit: 8, windowSeconds: 60 * 60, minGapSeconds: 5 },
  },
};

export const SIGNUP_TTL_MS = 2 * 60 * 60 * 1000;
export const TERMS_VERSION_RE = /^[\w.-]{1,40}$/;

const CARD_ERROR_CODES = new Set([
  'invalid_card_number',
  'invalid_expiry',
  'invalid_sms_code',
  'invalid_token',
  'too_many_requests',
  'unauthorized',
  'card_rejected',
  'click_unavailable',
]);

export function cardFingerprint(pan, pepper) {
  const digits = String(pan || '').replace(/\D/g, '');
  return crypto.createHash('sha256').update(`${String(pepper || 'signup-v3')}:card:${digits}`).digest('hex');
}

export function subjectHash(kind, value, pepper) {
  return crypto.createHash('sha256').update(`${String(pepper || 'signup-v3')}:${kind}:${String(value || '')}`).digest('hex');
}

export function containsPan(value, pan) {
  const digits = String(pan || '').replace(/\D/g, '');
  if (digits.length < 12) return false;
  const blob = typeof value === 'string' ? value : JSON.stringify(value);
  return blob.includes(digits);
}

/** Click notes and the test SMS code stay off the wire when the flag is on. */
export function publicCardError(code) {
  return CARD_ERROR_CODES.has(code) ? code : 'card_rejected';
}

export function cardActor({ signup, owner, allowConsumed = false }) {
  const signupOpen = signup && signup.id && !signup.expired && (allowConsumed || !signup.consumed);
  if (signupOpen) {
    return { kind: 'signup', id: String(signup.id), phone: String(signup.phone || '') };
  }
  const role = String(owner?.role || '').toLowerCase();
  if (owner?.userId && (role === 'owner' || role === 'admin' || owner.admin === true)) {
    return { kind: 'owner', id: String(owner.userId), phone: String(owner.phone || '') };
  }
  return null;
}

/**
 * Trial clinic creation. A verified proof bound to this signup session is required.
 * The client cannot set "card on file" by itself.
 */
export function trialCardDecision({ proof, sessionId, clickConfigured }) {
  if (!proof || typeof proof !== 'object') return { ok: false, error: 'card_required' };
  if (!proof.ct || !proof.mp) return { ok: false, error: 'card_required' };
  if (String(proof.sid || '') !== String(sessionId || '')) return { ok: false, error: 'card_required' };
  if (clickConfigured && proof.mock) return { ok: false, error: 'card_required' };
  return { ok: true };
}

/** Password login must not answer 404 clinic_not_found. 402 stays after a correct password. */
export function concealLoginBlock(blocked) {
  if (!blocked) return null;
  if (blocked[1]?.error === 'clinic_not_found') {
    return [401, { ok: false, error: 'invalid_credentials' }];
  }
  return blocked;
}

export function consentRow({ userId, clinicId, termsVersion, autoCharge, ip, userAgent, source, now = new Date() }) {
  const at = now.toISOString();
  return {
    user_id: String(userId || ''),
    clinic_id: String(clinicId || ''),
    terms_version: String(termsVersion || ''),
    consent_at: at,
    auto_charge_consent_at: autoCharge ? at : null,
    ip: String(ip || '').slice(0, 64) || null,
    user_agent: String(userAgent || '').slice(0, 300) || null,
    source: source === 'google' ? 'google' : 'register',
  };
}

export function consentRowError(row) {
  if (!row?.user_id || !row?.clinic_id) return 'consent_required';
  if (!TERMS_VERSION_RE.test(String(row.terms_version || ''))) return 'consent_required';
  if (!row.consent_at) return 'consent_required';
  return '';
}

/** Pure mirror of the SQL window + gap decision, for tests. */
export function rateDecision({ hits, limit, withinGap }) {
  const count = Number(hits) || 0;
  if (withinGap) return { ok: false, reason: 'gap' };
  if (count > Number(limit)) return { ok: false, reason: 'limit' };
  return { ok: true, hits: count };
}

export async function enforceLimits(consume, kind, subjects) {
  const rules = CARD_LIMITS[kind];
  if (!rules) return { ok: false, status: 400, error: 'bad_request' };
  for (const [name, rule] of Object.entries(rules)) {
    const subject = subjects?.[name];
    if (!subject) continue;
    const result = await consume({
      bucket: `card_${kind}_${name}`,
      subject: String(subject).slice(0, 200),
      limit: rule.limit,
      windowSeconds: rule.windowSeconds,
      minGapSeconds: rule.minGapSeconds,
    });
    if (!result?.ok) {
      if (result?.unavailable) return { ok: false, status: 503, error: 'card_rejected' };
      return { ok: false, status: 429, error: 'too_many_requests' };
    }
  }
  return { ok: true };
}
