import {
  canRevealClinicStaffCredentials,
  canRevealOwnCredentials,
  clinicIdsMatch,
} from '../../src/lib/credentialAccess.js';
import {
  listClinicVault,
  logReveal,
  passwordFromVaultRow,
  readVaultRow,
} from './passwordVault.js';

export const CLINIC_LOGIN_URL = 'https://evrodent.uz/login';

function str(value, max = 80) {
  return String(value ?? '').trim().slice(0, max);
}

function publicMember(user, password) {
  return {
    user_id: String(user.id),
    name: String(user.full_name || user.name || user.username || ''),
    username: String(user.username || ''),
    role: String(user.role || ''),
    clinic_id: String(user.clinic_id || ''),
    login_url: CLINIC_LOGIN_URL,
    password: password || null,
    recoverable: !!password,
  };
}

async function loadUser(sb, userId) {
  const { data } = await sb.from('users').select('id,clinic_id,username,name,full_name,role').eq('id', userId).maybeSingle();
  return data || null;
}

export async function ownCredentials(sb, actor) {
  if (!canRevealOwnCredentials(actor)) return [401, { ok: false, error: 'unauthorized' }];
  const user = await loadUser(sb, actor.userId);
  if (!user || !clinicIdsMatch(user.clinic_id, actor.clinicId)) return [403, { ok: false, error: 'forbidden' }];
  const vault = await readVaultRow(sb, user.id);
  if (vault && !clinicIdsMatch(vault.clinic_id, actor.clinicId)) {
    return [403, { ok: false, error: 'forbidden' }];
  }
  const password = passwordFromVaultRow(vault);
  await logReveal(sb, {
    actorUserId: actor.userId,
    actorClinicId: actor.clinicId,
    targetUserId: user.id,
    scope: 'own',
  });
  return [200, {
    ok: true,
    login_url: CLINIC_LOGIN_URL,
    clinic_id: String(user.clinic_id || actor.clinicId),
    username: String(user.username || ''),
    password: password || null,
    recoverable: !!password,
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
  const byUser = new Map();
  vaultRows.forEach((row) => {
    if (row?.user_id && clinicIdsMatch(row.clinic_id, clinicId)) byUser.set(String(row.user_id), row);
  });
  const staff = (users || [])
    .filter((user) => clinicIdsMatch(user.clinic_id, clinicId))
    .map((user) => publicMember(user, passwordFromVaultRow(byUser.get(String(user.id)))));
  await logReveal(sb, {
    actorUserId: actor.userId,
    actorClinicId: actor.clinicId,
    targetUserId: '',
    scope: 'clinic',
  });
  return [200, {
    ok: true,
    login_url: CLINIC_LOGIN_URL,
    clinic_id: clinicId,
    staff,
  }];
}
