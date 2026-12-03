import crypto from 'node:crypto';
import { accessPlan, planAllows } from './plans.js';

const str = (value, max = 300) => String(value ?? '').trim().slice(0, max);

export function readWebhookSecret(headers) {
  const h = headers || {};
  const pick = (name) => h[name] || h[name.toLowerCase()] || '';
  const direct = str(pick('x-api-key') || pick('x-webhook-key'), 200);
  if (direct) return direct;
  const auth = String(pick('authorization') || '');
  const match = auth.match(/^Bearer\s+(\S+)$/i);
  return match ? str(match[1], 200) : '';
}

export function secretsEqual(given, expected) {
  if (!given || !expected) return false;
  const a = crypto.createHash('sha256').update(String(given)).digest();
  const b = crypto.createHash('sha256').update(String(expected)).digest();
  return crypto.timingSafeEqual(a, b);
}

export function leadFromBody(body, clinicId) {
  const sourceBody = body && typeof body === 'object' ? body : {};
  const name = str(sourceBody.name || sourceBody.full_name, 200);
  const phone = str(sourceBody.phone || sourceBody.phone_number, 40);
  if (!name || !phone) return { error: 'missing_fields' };
  const email = str(sourceBody.email, 200);
  const note = str(sourceBody.notes || sourceBody.message || '', 2000);
  const notes = [note, email ? `email: ${email}` : ''].filter(Boolean).join('\n');
  return {
    row: {
      id: `lead-${crypto.randomBytes(6).toString('hex')}`,
      clinic_id: clinicId,
      name,
      phone,
      source: str(sourceBody.source || 'Webhook', 80) || 'Webhook',
      status: 'new',
      notes: notes || null,
      created_date: new Date().toISOString(),
    },
  };
}

/**
 * Decide whether a lead webhook may be stored.
 * clinic.api_key is the clinic webhook secret, never a database key.
 */
export function webhookDecision({ clinic, headers, body }) {
  if (!clinic?.id || String(clinic.status || '') !== 'Active') return { status: 401, error: 'unauthorized' };
  const expected = clinic.api_key || clinic.ext?.api_key || '';
  if (!secretsEqual(readWebhookSecret(headers), expected)) return { status: 401, error: 'unauthorized' };
  if (!planAllows(accessPlan(clinic), 'marketing')) return { status: 403, error: 'plan_required' };
  const built = leadFromBody(body, clinic.id);
  if (built.error) return { status: 400, error: built.error };
  return { status: 200, row: built.row };
}
