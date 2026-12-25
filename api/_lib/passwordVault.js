/**
 * Recoverable CRM passwords. The bcrypt hash used at login is never reversed.
 * A separate AES-256-GCM copy is written whenever a password is set, and
 * decrypted only on the server. CRM_PASSWORD_VAULT_KEY stays in the function
 * environment and is never sent to the browser.
 */

import crypto from 'node:crypto';

const PREFIX = 'v1';

export function vaultKeyFromEnv(env = process.env) {
  const raw = String(env?.CRM_PASSWORD_VAULT_KEY || '').trim();
  if (!raw) return null;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex');
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

export function encryptPassword(plain, env = process.env) {
  const key = vaultKeyFromEnv(env);
  const text = String(plain ?? '');
  if (!key || !text) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  if (iv.length !== 12 || tag.length !== 16) return null;
  return `${PREFIX}.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptPassword(blob, env = process.env) {
  const key = vaultKeyFromEnv(env);
  const parts = String(blob || '').split('.');
  if (!key || parts.length !== 4 || parts[0] !== PREFIX) return null;
  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const encrypted = Buffer.from(parts[3], 'base64url');
    if (iv.length !== 12 || tag.length !== 16 || encrypted.length < 1) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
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

function asList(data) {
  if (Array.isArray(data)) return data;
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

async function rpc(sb, name, args) {
  if (!sb || typeof sb.rpc !== 'function') return { data: null, error: { message: 'no_rpc' } };
  try {
    return await sb.rpc(name, args);
  } catch (error) {
    return { data: null, error };
  }
}

/** Store ciphertext. Missing key, table, or RPC is ignored so login hashing still succeeds. */
export async function rememberPassword(sb, { userId, clinicId, password } = {}, env = process.env) {
  const uid = String(userId || '').trim();
  const cid = String(clinicId || '').trim();
  const blob = encryptPassword(password, env);
  if (!uid || !cid || !blob) return false;
  const result = await rpc(sb, 'set_user_password_vault', {
    p_user_id: uid,
    p_clinic_id: cid,
    p_ciphertext: blob,
  });
  return !result.error && result.data !== false;
}

export async function readVaultRow(sb, userId) {
  const uid = String(userId || '').trim();
  if (!uid) return null;
  const result = await rpc(sb, 'get_user_password_vault', { p_user_id: uid });
  if (result.error) return null;
  return asObject(result.data);
}

export async function listClinicVault(sb, clinicId) {
  const cid = String(clinicId || '').trim();
  if (!cid) return [];
  const result = await rpc(sb, 'list_clinic_password_vault', { p_clinic_id: cid });
  if (result.error) return [];
  return asList(result.data);
}

export async function forgetPassword(sb, userId) {
  const uid = String(userId || '').trim();
  if (!uid) return false;
  const result = await rpc(sb, 'delete_user_password_vault', { p_user_id: uid });
  return !result.error;
}

export async function logReveal(sb, { actorUserId, actorClinicId, targetUserId, scope } = {}) {
  await rpc(sb, 'log_credential_reveal', {
    p_actor_user_id: String(actorUserId || ''),
    p_actor_clinic_id: String(actorClinicId || ''),
    p_target_user_id: targetUserId ? String(targetUserId) : '',
    p_scope: String(scope || ''),
  });
}

export function passwordFromVaultRow(row, env = process.env) {
  if (!row?.ciphertext) return null;
  return decryptPassword(row.ciphertext, env);
}
