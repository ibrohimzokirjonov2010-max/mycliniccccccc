import { clinicApiKey } from '../_lib/clinicSecrets.js';
import { decodeExt } from '../_lib/clinicExt.js';
import { bodyOf, send } from '../_lib/http.js';
import { readWebhookSecret, webhookDecision } from '../_lib/leadWebhook.js';
import { supabaseAdmin } from '../_lib/supabaseAdmin.js';

/**
 * POST /api/webhooks/leads
 * Make.com / Facebook lead ads call this. The clinic webhook key is checked
 * on the server. The Supabase REST URL and anon key are not part of this flow.
 *
 * Header: x-api-key: <clinic webhook key>
 * Body: { clinic_id, name, phone, source? }
 */
const hits = new Map();

function limited(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'ip').split(',')[0].trim();
  const key = `leads|${ip}`;
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (recent.length >= 60) return true;
  recent.push(now);
  hits.set(key, recent);
  return false;
}

function likeId(id) {
  return String(id || '').toLowerCase().trim().replace(/[%\\]/g, '').replace(/[-_]/g, '_');
}

async function findClinic(sb, clinicId, presentedKey) {
  const id = String(clinicId || '').trim().slice(0, 80);
  if (!id) return null;
  const { data } = await sb.from('clinics').select('id,logo,plan,status').ilike('id', likeId(id)).limit(1);
  const row = data && data[0];
  if (!row) return null;
  const { ext } = decodeExt(row.logo);
  const api_key = await clinicApiKey(sb, {
    clinicId: row.id,
    logoApiKey: ext.api_key || '',
    presentedKey,
  });
  return { id: row.id, status: row.status, plan: row.plan, logo: row.logo, api_key, ext };
}

function missingColumn(error) {
  const message = String(error?.message || '');
  const match = message.match(/column "([A-Za-z_][A-Za-z0-9_]*)"/)
    || message.match(/the '([A-Za-z_][A-Za-z0-9_]*)' column/);
  return match ? match[1] : '';
}

async function insertLead(sb, row) {
  let payload = { ...row };
  for (let attempt = 0; attempt < 8; attempt++) {
    const result = await sb.from('leads').insert(payload).select('id').maybeSingle();
    if (!result.error) return result.data?.id || payload.id;
    const column = missingColumn(result.error);
    if (column && Object.prototype.hasOwnProperty.call(payload, column) && column !== 'clinic_id' && column !== 'id') {
      delete payload[column];
      continue;
    }
    if (result.error.code === '23514' && payload.status && payload.status !== 'New') {
      payload = { ...payload, status: 'New' };
      continue;
    }
    return null;
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { ok: false, error: 'method_not_allowed' });
  }
  if (limited(req)) return send(res, 429, { ok: false, error: 'too_many_requests' });
  const sb = supabaseAdmin();
  if (!sb) return send(res, 503, { ok: false, error: 'server_not_configured' });
  try {
    const body = bodyOf(req);
    const clinic = await findClinic(sb, body.clinic_id, readWebhookSecret(req.headers));
    const decision = webhookDecision({ clinic, headers: req.headers, body });
    if (decision.status !== 200) return send(res, decision.status, { ok: false, error: decision.error });
    const id = await insertLead(sb, decision.row);
    if (!id) return send(res, 500, { ok: false, error: 'db_error' });
    return send(res, 200, { ok: true, id });
  } catch {
    return send(res, 500, { ok: false, error: 'server_error' });
  }
}
