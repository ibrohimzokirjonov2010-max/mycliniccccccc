import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canRevealClinicStaffCredentials,
  canRevealOwnCredentials,
  canRevealTargetCredentials,
} from './credentialAccess.js';
import { ownCredentials, staffCredentials } from '../../api/_lib/credentials.js';
import { encryptPassword, rememberPassword } from '../../api/_lib/passwordVault.js';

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
          data: Object.values(vault).filter((row) => row.clinic_id === args.p_clinic_id),
          error: null,
        };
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
    assert.equal(own[1].password, 'DoctorPass1');
    assert.equal(own[1].clinic_id, 'smile-dent');
    assert.equal(own[1].login_url, 'https://evrodent.uz/login');

    const denied = await staffCredentials(sb, actor({ userId: 'user-doc', role: 'doctor', admin: false }));
    assert.equal(denied[0], 403);

    const listed = await staffCredentials(sb, actor());
    assert.equal(listed[0], 200);
    assert.equal(listed[1].staff.length, 2);
    assert.equal(listed[1].staff.some((row) => row.user_id === 'user-foreign'), false);
    assert.equal(listed[1].staff.find((row) => row.user_id === 'user-doc').password, 'DoctorPass1');

    const otherClinic = await staffCredentials(sb, actor({ clinicId: 'other-clinic', userId: 'user-foreign' }));
    assert.equal(otherClinic[0], 200);
    assert.equal(otherClinic[1].staff.length, 1);
    assert.equal(otherClinic[1].staff[0].password, 'ForeignPass1');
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
    assert.equal(own[1].password, null);
    assert.equal(own[1].recoverable, false);
  } finally {
    if (previous == null) delete process.env.CRM_PASSWORD_VAULT_KEY;
    else process.env.CRM_PASSWORD_VAULT_KEY = previous;
  }
});
