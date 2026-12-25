import {
  canRevealClinicStaffCredentials,
  canRevealOwnCredentials,
  canRevealTargetCredentials,
  clinicIdsMatch,
} from '../../src/lib/credentialAccess.js';
import { checkPassword } from '../../src/lib/passwordCheck.js';
import { mintCredentialStepUp, verifyCredentialStepUp } from './credentialStepUp.js';
import {
  listClinicVault,
  logReveal,
  passwordFromVaultRow,
  readVaultRow,
  vaultKeyFromEnv,
} from './passwordVault.js';

export const CLINIC_LOGIN_URL = 'https://evrodent.uz/login';

function str(value, max = 80) {
  return String(value ?? '').trim().slice(0, max);
}

function vaultReady(row, clinicId) {
  return !!(row?.user_id && clinicIdsMatch(row.clinic_id, clinicId) && vaultKeyFromEnv());
}

function publicMember(user, recoverable, canReveal) {
  return {
    user_id: String(user.id),
    name: String(user.full_name || user.name || user.username || ''),
    username: String(user.username || ''),
    role: String(user.role || ''),
    clinic_id: String(user.clinic_id || ''),
    login_url: CLINIC_LOGIN_URL,
    hasRecoverablePassword: !!recoverable,
    recoverable: !!recoverable,
    canReveal: !!canReveal,
  };
}

async function loadUser(sb, userId) {
  const { data } = await sb.from('users').select('id,clinic_id,username,name,full_name,role,password').eq('id', userId).maybeSingle();
  return data || null;
}

async function storedHash(sb, user) {
  try {
    const { data, error } = await sb.rpc('crm_user_password_hash', { p_user_id: String(user.id) });
    if (!error && typeof data === 'string' && data) return data;
  } catch { /* hash RPC may be absent */ }
  return user?.password;
}

export async function ownCredentials(sb, actor) {
  if (!canRevealOwnCredentials(actor)) return [401, { ok: false, error: 'unauthorized' }];
  const user = await loadUser(sb, actor.userId);
  if (!user || !clinicIdsMatch(user.clinic_id, actor.clinicId)) return [403, { ok: false, error: 'forbidden' }];
  const vault = await readVaultRow(sb, user.id);
  if (vault && !clinicIdsMatch(vault.clinic_id, actor.clinicId)) {
    return [403, { ok: false, error: 'forbidden' }];
  }
  const recoverable = vaultReady(vault, actor.clinicId);
  return [200, {
    ok: true,
    login_url: CLINIC_LOGIN_URL,
    clinic_id: String(user.clinic_id || actor.clinicId),
    username: String(user.username || ''),
    hasRecoverablePassword: recoverable,
    recoverable,
  }];
}

export async function staffCredentials(sb, actor) {
  if (!actor) return [401, { ok: false, error: 'unauthorized' }];
  if (!canRevealClinicStaffCredentials(actor)) return [403, { ok: false, error: 'forbidden' }];
  const clinicId = str(actor.clinicId, 80);
  const { data: users, error } = await sb.from('users')
    .select('id,clinic_id,username,name,full_name,role')
    .eq('clinic_id', clinicId)
    .limit(2000);
  if (error) return [500, { ok: false, error: 'db_error' }];
  const vaultRows = await listClinicVault(sb, clinicId);
  const recoverableIds = new Set();
  vaultRows.forEach((row) => {
    if (vaultReady(row, clinicId)) recoverableIds.add(String(row.user_id));
  });
  const staff = (users || [])
    .filter((user) => clinicIdsMatch(user.clinic_id, clinicId))
    .map((user) => publicMember(
      user,
      recoverableIds.has(String(user.id)),
      canRevealTargetCredentials(actor, user),
    ));
  return [200, {
    ok: true,
    login_url: CLINIC_LOGIN_URL,
    clinic_id: clinicId,
    staff,
  }];
}

export async function credentialStepUp(sb, actor, body) {
  if (!canRevealClinicStaffCredentials(actor)) return [actor ? 403 : 401, { ok: false, error: actor ? 'forbidden' : 'unauthorized' }];
  const password = String(body?.password || '');
  if (!password) return [400, { ok: false, error: 'missing_fields' }];
  const user = await loadUser(sb, actor.userId);
  if (!user || !clinicIdsMatch(user.clinic_id, actor.clinicId)) return [404, { ok: false, error: 'not_found' }];
  const hash = await storedHash(sb, user);
  if (!(await checkPassword(password, hash))) return [401, { ok: false, error: 'bad_password' }];
  const minted = mintCredentialStepUp(actor);
  if (!minted) return [503, { ok: false, error: 'step_up_unavailable' }];
  return [200, { ok: true, step_up_token: minted.token, expires_at: minted.expires_at }];
}

export async function revealCredential(sb, actor, body) {
  if (!actor) return [401, { ok: false, error: 'unauthorized' }];
  const targetId = str(body?.user_id || actor.userId, 80);
  const user = await loadUser(sb, targetId);
  if (!user || !clinicIdsMatch(user.clinic_id, actor.clinicId)) {
    return [404, { ok: false, error: 'not_found' }];
  }
  if (!canRevealTargetCredentials(actor, user)) return [403, { ok: false, error: 'forbidden' }];
  const own = String(actor.userId) === String(user.id);
  if (!own && !canRevealClinicStaffCredentials(actor)) {
    return [403, { ok: false, error: 'forbidden' }];
  }
  if (!own && !verifyCredentialStepUp(body?.step_up_token, actor)) {
    return [401, { ok: false, error: 'step_up_required' }];
  }
  const vault = await readVaultRow(sb, user.id);
  if (vault && !clinicIdsMatch(vault.clinic_id, actor.clinicId)) {
    return [403, { ok: false, error: 'forbidden' }];
  }
  const password = passwordFromVaultRow(vault);
  await logReveal(sb, {
    actorUserId: actor.userId,
    actorClinicId: actor.clinicId,
    targetUserId: user.id,
    scope: own ? 'own' : 'staff',
  });
  return [200, {
    ok: true,
    user_id: String(user.id),
    password: password || null,
    recoverable: !!password,
    hasRecoverablePassword: !!password,
  }];
}
