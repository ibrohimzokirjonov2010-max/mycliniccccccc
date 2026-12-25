import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canRevealClinicStaffCredentials,
  canRevealOwnCredentials,
  canRevealTargetCredentials,
  canShowStaffTablePasswords,
  canSeeStaffCredentialSections,
} from './credentialAccess.js';
import {
  canChangeOtherUserPassword,
} from './credentialAccess.js';
import { credentialStepUp, ownCredentials, revealCredential, staffCredentials } from '../../api/_lib/credentials.js';
import { encryptPassword, rememberPassword } from '../../api/_lib/passwordVault.js';
import bcrypt from 'bcryptjs';

const KEY = 'a'.repeat(64);

function actor(overrides = {}) {
  return {
    userId: 'user-owner',
    clinicId: 'smile-dent',
    role: 'admin',
    admin: true,
    platform: false,
    ...overrides,
  };
}

test('doctor can read own credentials and cannot read the clinic list', () => {
  const doctor = actor({ userId: 'user-doc', role: 'doctor', admin: false });
  assert.equal(canRevealOwnCredentials(doctor), true);
  assert.equal(canRevealClinicStaffCredentials(doctor), false);
  assert.equal(canRevealTargetCredentials(doctor, { id: 'user-doc', clinic_id: 'smile-dent' }), true);
  assert.equal(canRevealTargetCredentials(doctor, { id: 'user-other', clinic_id: 'smile-dent' }), false);
});

test('owner of the same clinic can read staff credentials; another clinic cannot', () => {
  const owner = actor();
  assert.equal(canRevealClinicStaffCredentials(owner), true);
  assert.equal(canRevealTargetCredentials(owner, { id: 'user-doc', clinic_id: 'smile-dent' }), true);
  assert.equal(canRevealTargetCredentials(owner, { id: 'user-doc', clinic_id: 'other-clinic' }), false);
  const foreign = actor({ clinicId: 'other-clinic' });
  assert.equal(canRevealTargetCredentials(foreign, { id: 'user-doc', clinic_id: 'smile-dent' }), false);
});

test('staff-page grant does not widen password reads', () => {
  const reception = actor({ userId: 'user-rec', role: 'receptionist', admin: false });
  assert.equal(canRevealClinicStaffCredentials(reception), false);
});

test('settings doctors table password controls stay owner or admin only', () => {
  assert.equal(canShowStaffTablePasswords({ role: 'admin' }), true);
  assert.equal(canShowStaffTablePasswords({ role: 'owner' }), true);
  assert.equal(canShowStaffTablePasswords({ role: 'doctor' }), false);
  assert.equal(canShowStaffTablePasswords({ role: 'receptionist' }), false);
  assert.equal(canShowStaffTablePasswords(null), false);
  assert.equal(canSeeStaffCredentialSections({ role: 'owner' }), true);
  assert.equal(canSeeStaffCredentialSections({ role: 'admin' }), true);
  assert.equal(canSeeStaffCredentialSections({ role: 'doctor' }), false);
});

test('reveal privilege matches password-change rules', () => {
  const admin = actor({ userId: 'user-admin', role: 'admin', admin: true });
  const owner = actor({ userId: 'user-boss', role: 'owner', admin: true });
  const doctor = { id: 'user-doc', clinic_id: 'smile-dent', role: 'doctor' };
  const ownerRow = { id: 'user-boss', clinic_id: 'smile-dent', role: 'owner' };
  const adminRow = { id: 'user-admin-2', clinic_id: 'smile-dent', role: 'admin' };
  assert.equal(canRevealTargetCredentials(admin, ownerRow), false);
  assert.equal(canRevealTargetCredentials(admin, adminRow), false);
  assert.equal(canRevealTargetCredentials(admin, doctor), true);
  assert.equal(canRevealTargetCredentials(owner, adminRow), true);
  assert.equal(canRevealTargetCredentials(owner, ownerRow), true);
  assert.equal(canRevealTargetCredentials(actor({ userId: 'user-doc', role: 'doctor', admin: false }), doctor), true);
  assert.equal(canRevealTargetCredentials(admin, { id: 'user-doc', clinic_id: 'other-clinic', role: 'doctor' }), false);
});

function memorySb({ users, vault }) {
  return {
    from(table) {
      const rows = table === 'users' ? users : [];
      const state = { filters: [], single: false };
      const api = {
        select() { return api; },
        eq(key, value) { state.filters.push([key, value]); return api; },
        limit() { return api; },
        maybeSingle() { state.single = true; return api; },
        then(resolve, reject) {
          const found = rows.filter((row) => state.filters.every(([key, value]) => row[key] === value));
          const result = state.single
            ? { data: found[0] || null, error: null }
            : { data: found, error: null };
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return api;
    },
    async rpc(name, args) {
      if (name === 'get_user_password_vault') {
        return { data: vault[args.p_user_id] || null, error: null };
      }
      if (name === 'list_clinic_password_vault') {
        return {
          data: Object.values(vault)
            .filter((row) => row.clinic_id === args.p_clinic_id)
            .map((row) => ({ user_id: row.user_id, clinic_id: row.clinic_id })),
          error: null,
        };
      }
      if (name === 'crm_user_password_hash') {
        const user = users.find((row) => row.id === args.p_user_id);
        return { data: user?.password || null, error: null };
      }
      if (name === 'log_credential_reveal') return { data: true, error: null };
      if (name === 'set_user_password_vault') {
        vault[args.p_user_id] = {
          user_id: args.p_user_id,
          clinic_id: args.p_clinic_id,
          ciphertext: args.p_ciphertext,
        };
        return { data: true, error: null };
      }
      return { data: null, error: { message: 'unknown' } };
    },
  };
}

test('own-credentials returns the caller password and staff-credentials stays clinic scoped', async () => {
  const previous = process.env.CRM_PASSWORD_VAULT_KEY;
  process.env.CRM_PASSWORD_VAULT_KEY = KEY;
  try {
    const vault = {};
    const users = [
      { id: 'user-owner', clinic_id: 'smile-dent', username: 'boss', name: 'Owner', full_name: 'Owner', role: 'admin' },
      { id: 'user-doc', clinic_id: 'smile-dent', username: 'dr_ali', name: 'Ali', full_name: 'Ali', role: 'doctor' },
      { id: 'user-foreign', clinic_id: 'other-clinic', username: 'dr_x', name: 'X', full_name: 'X', role: 'doctor' },
    ];
    const sb = memorySb({ users, vault });
    await rememberPassword(sb, { userId: 'user-owner', clinicId: 'smile-dent', password: 'OwnerPass1' });
    await rememberPassword(sb, { userId: 'user-doc', clinicId: 'smile-dent', password: 'DoctorPass1' });
    await rememberPassword(sb, { userId: 'user-foreign', clinicId: 'other-clinic', password: 'ForeignPass1' });

    const own = await ownCredentials(sb, actor({ userId: 'user-doc', role: 'doctor', admin: false }));
    assert.equal(own[0], 200);
    assert.equal(own[1].username, 'dr_ali');
    assert.equal(own[1].password, undefined);
    assert.equal(own[1].hasRecoverablePassword, true);
    assert.equal(own[1].clinic_id, 'smile-dent');
    assert.equal(own[1].login_url, 'https://evrodent.uz/login');

    const denied = await staffCredentials(sb, actor({ userId: 'user-doc', role: 'doctor', admin: false }));
    assert.equal(denied[0], 403);

    const listed = await staffCredentials(sb, actor());
    assert.equal(listed[0], 200);
    assert.equal(listed[1].staff.length, 2);
    assert.equal(listed[1].staff.some((row) => row.user_id === 'user-foreign'), false);
    assert.equal(listed[1].staff.find((row) => row.user_id === 'user-doc').password, undefined);
    assert.equal(listed[1].staff.find((row) => row.user_id === 'user-doc').hasRecoverablePassword, true);
    assert.equal(JSON.stringify(listed[1]).includes('DoctorPass1'), false);

    const otherClinic = await staffCredentials(sb, actor({ clinicId: 'other-clinic', userId: 'user-foreign' }));
    assert.equal(otherClinic[0], 200);
    assert.equal(otherClinic[1].staff.length, 1);
    assert.equal(otherClinic[1].staff[0].password, undefined);
    assert.equal(encryptPassword('DoctorPass1') === 'DoctorPass1', false);
  } finally {
    if (previous == null) delete process.env.CRM_PASSWORD_VAULT_KEY;
    else process.env.CRM_PASSWORD_VAULT_KEY = previous;
  }
});

test('accounts without a vault row report that the password is not recoverable', async () => {
  const previous = process.env.CRM_PASSWORD_VAULT_KEY;
  process.env.CRM_PASSWORD_VAULT_KEY = KEY;
  try {
    const sb = memorySb({
      users: [{ id: 'user-doc', clinic_id: 'smile-dent', username: 'dr_ali', name: 'Ali', role: 'doctor' }],
      vault: {},
    });
    const own = await ownCredentials(sb, actor({ userId: 'user-doc', role: 'doctor', admin: false }));
    assert.equal(own[0], 200);
    assert.equal(own[1].password, undefined);
    assert.equal(own[1].recoverable, false);
    assert.equal(own[1].hasRecoverablePassword, false);
  } finally {
    if (previous == null) delete process.env.CRM_PASSWORD_VAULT_KEY;
    else process.env.CRM_PASSWORD_VAULT_KEY = previous;
  }
});

test('staff password reveal needs owner step-up; own reveal does not', async () => {
  const previous = process.env.CRM_PASSWORD_VAULT_KEY;
  process.env.CRM_PASSWORD_VAULT_KEY = KEY;
  try {
    const hash = await bcrypt.hash('OwnerPass1', 4);
    const vault = {};
    const users = [
      { id: 'user-owner', clinic_id: 'smile-dent', username: 'boss', name: 'Owner', role: 'admin', password: hash },
      { id: 'user-doc', clinic_id: 'smile-dent', username: 'dr_ali', name: 'Ali', role: 'doctor', password: hash },
    ];
    const sb = memorySb({ users, vault });
    await rememberPassword(sb, { userId: 'user-doc', clinicId: 'smile-dent', password: 'DoctorPass1' });

    const own = await revealCredential(sb, actor({ userId: 'user-doc', role: 'doctor', admin: false }), {});
    assert.equal(own[0], 200);
    assert.equal(own[1].password, 'DoctorPass1');

    const blocked = await revealCredential(sb, actor(), { user_id: 'user-doc' });
    assert.equal(blocked[0], 401);
    assert.equal(blocked[1].error, 'step_up_required');

    const bad = await credentialStepUp(sb, actor(), { password: 'wrong-password' });
    assert.equal(bad[0], 401);

    const stepped = await credentialStepUp(sb, actor(), { password: 'OwnerPass1' });
    assert.equal(stepped[0], 200);
    const revealed = await revealCredential(sb, actor(), { user_id: 'user-doc', step_up_token: stepped[1].step_up_token });
    assert.equal(revealed[0], 200);
    assert.equal(revealed[1].password, 'DoctorPass1');

    const foreign = await revealCredential(sb, actor({ clinicId: 'other-clinic', userId: 'user-foreign' }), {
      user_id: 'user-doc',
      step_up_token: stepped[1].step_up_token,
    });
    assert.equal(foreign[0], 404);
  } finally {
    if (previous == null) delete process.env.CRM_PASSWORD_VAULT_KEY;
    else process.env.CRM_PASSWORD_VAULT_KEY = previous;
  }
});

test('reveal-credential enforces owner/admin privilege and hides other-clinic users', async () => {
  const previous = process.env.CRM_PASSWORD_VAULT_KEY;
  process.env.CRM_PASSWORD_VAULT_KEY = KEY;
  try {
    const hash = await bcrypt.hash('OwnerPass1', 4);
    const vault = {};
    const users = [
      { id: 'user-boss', clinic_id: 'smile-dent', username: 'boss', name: 'Boss', role: 'owner', password: hash },
      { id: 'user-admin', clinic_id: 'smile-dent', username: 'admin', name: 'Admin', role: 'admin', password: hash },
      { id: 'user-admin-2', clinic_id: 'smile-dent', username: 'admin2', name: 'Admin Two', role: 'admin', password: hash },
      { id: 'user-doc', clinic_id: 'smile-dent', username: 'dr_ali', name: 'Ali', role: 'doctor', password: hash },
      { id: 'user-foreign', clinic_id: 'other-clinic', username: 'dr_x', name: 'X', role: 'doctor', password: hash },
    ];
    const sb = memorySb({ users, vault });
    await rememberPassword(sb, { userId: 'user-boss', clinicId: 'smile-dent', password: 'BossPass1' });
    await rememberPassword(sb, { userId: 'user-admin', clinicId: 'smile-dent', password: 'AdminPass1' });
    await rememberPassword(sb, { userId: 'user-admin-2', clinicId: 'smile-dent', password: 'AdminTwo1' });
    await rememberPassword(sb, { userId: 'user-doc', clinicId: 'smile-dent', password: 'DoctorPass1' });

    const adminActor = actor({ userId: 'user-admin', role: 'admin', admin: true });
    const ownerActor = actor({ userId: 'user-boss', role: 'owner', admin: true });
    const adminStep = await credentialStepUp(sb, adminActor, { password: 'OwnerPass1' });
    const ownerStep = await credentialStepUp(sb, ownerActor, { password: 'OwnerPass1' });
    assert.equal(adminStep[0], 200);
    assert.equal(ownerStep[0], 200);

    const listed = await staffCredentials(sb, adminActor);
    assert.equal(listed[0], 200);
    assert.equal(listed[1].staff.find((row) => row.user_id === 'user-boss').canReveal, false);
    assert.equal(listed[1].staff.find((row) => row.user_id === 'user-admin-2').canReveal, false);
    assert.equal(listed[1].staff.find((row) => row.user_id === 'user-doc').canReveal, true);
    assert.equal(listed[1].staff.find((row) => row.user_id === 'user-admin').canReveal, true);

    assert.equal((await revealCredential(sb, adminActor, { user_id: 'user-boss', step_up_token: adminStep[1].step_up_token }))[0], 403);
    assert.equal((await revealCredential(sb, adminActor, { user_id: 'user-admin-2', step_up_token: adminStep[1].step_up_token }))[0], 403);
    const adminDoctor = await revealCredential(sb, adminActor, { user_id: 'user-doc', step_up_token: adminStep[1].step_up_token });
    assert.equal(adminDoctor[0], 200);
    assert.equal(adminDoctor[1].password, 'DoctorPass1');
    const ownerAdmin = await revealCredential(sb, ownerActor, { user_id: 'user-admin', step_up_token: ownerStep[1].step_up_token });
    assert.equal(ownerAdmin[0], 200);
    assert.equal(ownerAdmin[1].password, 'AdminPass1');
    const self = await revealCredential(sb, actor({ userId: 'user-doc', role: 'doctor', admin: false }), {});
    assert.equal(self[0], 200);
    assert.equal(self[1].password, 'DoctorPass1');
    const otherClinic = await revealCredential(sb, adminActor, {
      user_id: 'user-foreign',
      step_up_token: adminStep[1].step_up_token,
    });
    assert.equal(otherClinic[0], 404);
  } finally {
    if (previous == null) delete process.env.CRM_PASSWORD_VAULT_KEY;
    else process.env.CRM_PASSWORD_VAULT_KEY = previous;
  }
});

test('staff-page employees cannot change another password; admin cannot change owner or admin', () => {
  const reception = actor({ userId: 'user-rec', role: 'receptionist', admin: false });
  const doctor = { id: 'user-doc', clinic_id: 'smile-dent', role: 'doctor' };
  const owner = { id: 'user-owner', clinic_id: 'smile-dent', role: 'owner' };
  const adminUser = { id: 'user-admin', clinic_id: 'smile-dent', role: 'admin' };
  assert.equal(canChangeOtherUserPassword(reception, doctor), false);
  assert.equal(canChangeOtherUserPassword(actor({ role: 'admin' }), doctor), true);
  assert.equal(canChangeOtherUserPassword(actor({ role: 'admin' }), owner), false);
  assert.equal(canChangeOtherUserPassword(actor({ role: 'admin', userId: 'user-admin-2' }), adminUser), false);
  assert.equal(canChangeOtherUserPassword(actor({ role: 'owner', userId: 'user-boss' }), adminUser), true);
  assert.equal(canChangeOtherUserPassword(actor({ clinicId: 'other' }), doctor), false);
});
