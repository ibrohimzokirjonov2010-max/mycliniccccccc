import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { verifyGoogleIdToken } from '../../api/_lib/googleToken.js';
import { googleFinish, googleSignIn } from '../../api/_lib/googleAuth.js';
import { clinicSignInBlock } from '../../api/_lib/payments.js';
import { readGoogleProof, signGoogleProof } from '../../api/_lib/googleProof.js';
import {
  googleLoginDecision,
  googlePhoneError,
} from './googleSignup.js';

function tokenFor(privateKey, payload, kid = 'test-key') {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const data = `${header}.${body}`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url');
  return `${data}.${sig}`;
}

test('a Google ID token is accepted only for our client, a fresh expiry, and a verified email', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' });
  jwk.kid = 'test-key';
  const now = Date.now();
  const good = tokenFor(privateKey, {
    aud: 'client-id',
    iss: 'https://accounts.google.com',
    exp: Math.floor(now / 1000) + 300,
    iat: Math.floor(now / 1000),
    email: 'owner@gmail.com',
    email_verified: true,
    sub: 'sub-1',
    name: 'Malika',
    nonce: 'nonce-1',
  });
  const profile = await verifyGoogleIdToken(good, {
    clientId: 'client-id',
    nonce: 'nonce-1',
    now,
    fetchJwks: async () => ({ keys: [jwk] }),
  });
  assert.equal(profile.email, 'owner@gmail.com');
  assert.equal(profile.sub, 'sub-1');

  const wrongAud = tokenFor(privateKey, {
    aud: 'other',
    iss: 'https://accounts.google.com',
    exp: Math.floor(now / 1000) + 300,
    iat: Math.floor(now / 1000),
    email: 'owner@gmail.com',
    email_verified: true,
    sub: 'sub-2',
    nonce: 'nonce-2',
  });
  await assert.rejects(() => verifyGoogleIdToken(wrongAud, {
    clientId: 'client-id',
    nonce: 'nonce-2',
    now,
    fetchJwks: async () => ({ keys: [jwk] }),
  }));
});

test('an existing password account is not taken over by a matching email', () => {
  assert.deepEqual(googleLoginDecision({ emailVerified: true, linkedUserId: '' }), { action: 'complete' });
  assert.equal(googleLoginDecision({ emailVerified: true, linkedUserId: 'user-1' }).action, 'login');
  assert.equal(googleLoginDecision({ emailVerified: false, linkedUserId: '' }).error, 'email_unverified');
});

test('the completion step requires a Uzbek phone and a signed proof', async () => {
  assert.equal(googlePhoneError('abc'), 'phone_letters');
  assert.equal(googlePhoneError('+998 90 123 45 67'), '');
  assert.equal(googlePhoneError('+1 202 555 0100'), 'phone_format');
  const proof = signGoogleProof('secret', { sub: 'sub-1', email: 'owner@gmail.com', name: 'Malika' });
  assert.equal(readGoogleProof('secret', proof).email, 'owner@gmail.com');
  assert.equal(readGoogleProof('other', proof, 1_000), null);

  process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret';
  const calls = [];
  const sb = {
    from() {
      return {
        select() { return this; },
        ilike() { return this; },
        eq() { return this; },
        update() { return this; },
        delete() { return Promise.resolve({ error: null }); },
        limit: async () => ({ data: [], error: null }),
        maybeSingle: async () => ({ data: { id: 'user-1', clinic_id: 'grand', role: 'admin', name: 'Malika' }, error: null }),
      };
    },
    rpc: async () => ({ error: null }),
  };
  const missingPhone = await googleFinish(sb, {
    proof,
    name: 'Malika',
    phone: '123',
    clinic: { id: 'grand-dental', name: 'Grand' },
  }, { register: async () => { throw new Error('should not create'); } });
  assert.equal(missingPhone[0], 400);
  assert.equal(missingPhone[1].error, 'phone_format');

  const taken = await googleFinish({
    ...sb,
    from() {
      return {
        select() { return this; },
        ilike() { return this; },
        eq() { return this; },
        limit: async () => ({ data: [{ id: 'other', phone: '+998 90 123 45 67' }], error: null }),
      };
    },
  }, {
    proof,
    name: 'Malika',
    phone: '+998 90 123 45 67',
    clinic: { id: 'grand-dental', name: 'Grand' },
  }, { register: async () => { throw new Error('should not create'); } });
  assert.equal(taken[1].error, 'phone_taken');

  const created = await googleFinish(sb, {
    proof,
    name: 'Malika',
    phone: '+998 90 123 45 67',
    clinic: { id: 'grand-dental', name: 'Grand' },
  }, {
    register: async (_db, body) => {
      calls.push(body.admin.username);
      assert.ok(body.admin.password);
      assert.equal(body.admin.password.length >= 8, true);
      return [200, { ok: true, clinic_id: 'grand-dental', user_id: 'user-1' }];
    },
    mint: async () => ({ access_token: 'a', refresh_token: 'b' }),
  });
  assert.equal(created[0], 200);
  assert.equal(created[1].linked, true);
  assert.equal(calls[0], 'owner');
});

test('a linked Google account logs in and an unknown one is sent to completion', async () => {
  process.env.GOOGLE_CLIENT_ID = 'client-id';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret';
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' });
  jwk.kid = 'linked-key';
  const now = Date.now();
  const credential = tokenFor(privateKey, {
    aud: 'client-id',
    iss: 'https://accounts.google.com',
    exp: Math.floor(now / 1000) + 300,
    iat: Math.floor(now / 1000),
    email: 'owner@gmail.com',
    email_verified: true,
    sub: 'sub-linked',
    name: 'Malika',
    nonce: 'nonce-linked',
  }, 'linked-key');
  const verify = (token, opts) => verifyGoogleIdToken(token, { ...opts, now, fetchJwks: async () => ({ keys: [jwk] }) });
  const linked = await googleSignIn({
    rpc: async () => ({ data: 'user-9', error: null }),
    from() {
      return {
        select() { return this; },
        eq() { return this; },
        maybeSingle: async () => ({ data: { id: 'user-9', clinic_id: 'grand', role: 'admin', name: 'Malika', login_disabled: false, status: 'Active' }, error: null }),
      };
    },
  }, { credential, nonce: 'nonce-linked' }, {
    verify,
    mint: async () => ({ access_token: 'tok', refresh_token: 'ref' }),
  });
  assert.equal(linked[1].linked, true);
  assert.equal(linked[1].session.access_token, 'tok');

  const fresh = tokenFor(privateKey, {
    aud: 'client-id',
    iss: 'https://accounts.google.com',
    exp: Math.floor(now / 1000) + 300,
    iat: Math.floor(now / 1000),
    email: 'new@gmail.com',
    email_verified: true,
    sub: 'sub-new',
    name: 'Ali',
    nonce: 'nonce-new',
  }, 'linked-key');
  const complete = await googleSignIn({
    rpc: async () => ({ data: null, error: null }),
    from() { return {}; },
  }, { credential: fresh, nonce: 'nonce-new' }, { verify });
  assert.equal(complete[1].linked, false);
  assert.equal(readGoogleProof('secret', complete[1].proof, now).sub, 'sub-new');
});

test('Google sign-in uses the same clinic gate as password login', async () => {
  process.env.GOOGLE_CLIENT_ID = 'client-id';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret';
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' });
  jwk.kid = 'clinic-key';
  const user = { id: 'user-9', clinic_id: 'grand', role: 'admin', name: 'Malika', login_disabled: false };
  const signIn = (clinic, sub) => {
    const now = Date.now();
    const credential = tokenFor(privateKey, {
      aud: 'client-id',
      iss: 'https://accounts.google.com',
      exp: Math.floor(now / 1000) + 300,
      iat: Math.floor(now / 1000),
      email: 'owner@gmail.com',
      email_verified: true,
      sub,
      name: 'Malika',
      nonce: sub,
    }, 'clinic-key');
    return googleSignIn({
      rpc: async () => ({ data: user.id, error: null }),
      from(table) {
        const row = table === 'clinics' ? clinic : user;
        return {
          select() { return this; },
          eq() { return this; },
          maybeSingle: async () => ({ data: row, error: null }),
        };
      },
    }, { credential, nonce: sub }, {
      verify: (token, opts) => verifyGoogleIdToken(token, { ...opts, now, fetchJwks: async () => ({ keys: [jwk] }) }),
      mint: async () => ({ access_token: 'tok', refresh_token: 'ref' }),
    });
  };

  const expired = { id: 'grand', status: 'Active', expires_at: '2000-01-01' };
  const inactive = { id: 'grand', status: 'Inactive', expires_at: '2099-01-01' };
  const open = { id: 'grand', status: 'Active', expires_at: '2099-01-01' };
  assert.deepEqual(await signIn(expired, 'sub-expired'), clinicSignInBlock(expired));
  assert.deepEqual(await signIn(inactive, 'sub-inactive'), clinicSignInBlock(inactive));
  const ok = await signIn(open, 'sub-open');
  assert.equal(clinicSignInBlock(open), null);
  assert.equal(ok[0], 200);
  assert.equal(ok[1].linked, true);
});
