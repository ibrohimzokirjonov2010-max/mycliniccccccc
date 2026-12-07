import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeLike, findLoginCandidates, LOGIN_USER_SELECT } from '../../api/_lib/loginLookup.js';

// Columns public.users really has in production (07.12.2026). The #90 login
// query asked for seven more and PostgREST answered 42703 -> 500 db_error.
const PROD_USER_COLUMNS = new Set(['id', 'username', 'clinic_id', 'role', 'name', 'full_name', 'phone', 'password', 'specialty', 'commission_rate', 'notes']);

function fakeSupabase() {
  const calls = [];
  const builder = {
    select(cols) { calls.push(['select', cols]); return builder; },
    ilike(col, val) { calls.push(['ilike', col, val]); return builder; },
    limit(n) {
      calls.push(['limit', n]);
      const cols = calls.find((c) => c[0] === 'select')[1];
      const missing = cols === '*' ? [] : cols.split(',').filter((c) => !PROD_USER_COLUMNS.has(c));
      if (missing.length) return Promise.resolve({ data: null, error: { code: '42703', message: `column users.${missing[0]} does not exist` } });
      return Promise.resolve({ data: [{ id: 'u1', username: 'admin', clinic_id: 'default_clinic' }], error: null });
    },
  };
  return { calls, from(table) { calls.push(['from', table]); return builder; } };
}

test('owner login lookup does not select columns missing from users (07.12 500 db_error)', async () => {
  const sb = fakeSupabase();
  const { data, error } = await findLoginCandidates(sb, 'default_clinic', 'admin');
  assert.equal(error, null);
  assert.equal(data.length, 1);
  assert.equal(LOGIN_USER_SELECT, '*');
});

test('the #90 explicit column list reproduces the 42703 error', async () => {
  const sb = fakeSupabase();
  const r = await sb.from('users').select('id,username,clinic_id,role,name,full_name,phone,password,avatar_url,photo_url,status,page_access,specialty,commission_rate,working_hours,email,is_active').ilike('clinic_id', 'x').limit(5);
  assert.equal(r.error.code, '42703');
});

test('username filter escapes LIKE wildcards instead of stripping them', async () => {
  assert.equal(escapeLike('test_mob_dr'), 'test\\_mob\\_dr');
  assert.equal(escapeLike('a%b\\c'), 'a\\%b\\\\c');
  const sb = fakeSupabase();
  await findLoginCandidates(sb, 'default_clinic', 'test_mob_dr');
  assert.deepEqual(sb.calls.find((c) => c[0] === 'ilike' && c[1] === 'username'), ['ilike', 'username', 'test\\_mob\\_dr']);
});
