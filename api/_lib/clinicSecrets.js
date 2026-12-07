/**
 * Webhook and payment secrets live in crm_private.clinic_secrets.
 * PostgREST does not expose that schema. The server calls public RPCs
 * (service_role only). If those functions are not installed yet, callers
 * fall back to the copy still stored in clinics.logo, so the app can ship
 * before or after the migration.
 */

export function secretText(value) {
  const text = String(value ?? '').trim();
  return text || '';
}

/** Private table wins. Logo is only the fallback. */
export function resolveClinicApiKey({ privateSecret, keyLookup, clinicId, logoApiKey } = {}) {
  const hidden = secretText(privateSecret?.api_key);
  if (hidden) return hidden;
  if (keyLookup && clinicId && String(keyLookup.id) === String(clinicId)) {
    const fromKey = secretText(keyLookup.api_key);
    if (fromKey) return fromKey;
  }
  return secretText(logoApiKey);
}

function asObject(data) {
  if (data == null || data === '') return null;
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }
  return typeof data === 'object' ? data : null;
}

async function rpc(sb, name, args) {
  if (!sb || typeof sb.rpc !== 'function') return null;
  try {
    const { data, error } = await sb.rpc(name, args);
    if (error) return null;
    return asObject(data);
  } catch {
    return null;
  }
}

export function readClinicSecret(sb, clinicId) {
  const id = secretText(clinicId);
  if (!id) return Promise.resolve(null);
  return rpc(sb, 'get_clinic_secret', { clinic_id: id });
}

export function readClinicByWebhookKey(sb, key) {
  const given = secretText(key);
  if (!given) return Promise.resolve(null);
  return rpc(sb, 'get_clinic_by_webhook_key', { key: given });
}

export async function clinicApiKey(sb, { clinicId, logoApiKey, presentedKey } = {}) {
  const privateSecret = await readClinicSecret(sb, clinicId);
  let keyLookup = null;
  if (!secretText(privateSecret?.api_key) && presentedKey) {
    keyLookup = await readClinicByWebhookKey(sb, presentedKey);
  }
  return resolveClinicApiKey({ privateSecret, keyLookup, clinicId, logoApiKey });
}

/** True only when the private RPC stored the key. */
export async function storeClinicWebhookKey(sb, clinicId, apiKey) {
  const id = secretText(clinicId);
  const key = secretText(apiKey);
  if (!id || !key || !sb || typeof sb.rpc !== 'function') return false;
  try {
    const { data, error } = await sb.rpc('set_clinic_webhook_key', { clinic_id: id, api_key: key });
    return !error && data !== false;
  } catch {
    return false;
  }
}
