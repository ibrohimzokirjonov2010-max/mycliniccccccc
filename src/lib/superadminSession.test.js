import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMIN_TTL_SEC,
  legacySessionSecret,
  resolveSessionSecret,
  signAdminToken,
  signConfirmToken,
  verifyAdminToken,
  verifyConfirmToken,
} from './superadminSession.js';

const secret = 'test-secret-at-least-16';
const now = Date.UTC(2026, 11, 14, 12, 0, 0);

test('a missing session secret keeps the legacy key and warns', () => {
  const warnings = [];
  const legacy = resolveSessionSecret('', { username: 'root', password: 'pw' }, (message) => warnings.push(message));
  assert.equal(legacy.source, 'legacy');
  assert.equal(legacy.key, legacySessionSecret('root', 'pw'));
  assert.match(warnings[0], /SUPERADMIN_SESSION_SECRET/);
  const configured = resolveSessionSecret('  superadmin-session-secret  ', { username: 'root', password: 'pw' });
  assert.equal(configured.source, 'env');
  assert.equal(configured.key, 'superadmin-session-secret');
});

test('admin token lasts 12 hours and packs one supabase session capped to that expiry', () => {
  const signed = signAdminToken(secret, {
    username: 'root',
    now,
    session: { access_token: 'access', refresh_token: 'refresh', expires_at: Math.floor(now / 1000) + ADMIN_TTL_SEC + 999 },
  });
  const payload = verifyAdminToken(signed.token, secret, now + 1000);
  assert.equal(payload.sub, 'root');
  assert.equal(payload.sb.access_token, 'access');
  assert.equal(payload.sb.expires_at, signed.exp);
  assert.equal(signed.exp - Math.floor(now / 1000), ADMIN_TTL_SEC);
  assert.equal(verifyAdminToken(signed.token, secret, now + (ADMIN_TTL_SEC + 5) * 1000), null);
  const expired = verifyAdminToken(signed.token, secret, now + (ADMIN_TTL_SEC + 5) * 1000, { allowExpired: true });
  assert.equal(expired.sb.refresh_token, 'refresh');
});

test('a refreshed token keeps the original expiry', () => {
  const first = signAdminToken(secret, { username: 'root', now, session: { access_token: 'a', refresh_token: 'r', expires_at: Math.floor(now / 1000) + 3600 } });
  const rotated = signAdminToken(secret, {
    username: 'root',
    now: now + 3600 * 1000,
    exp: first.exp,
    session: { access_token: 'a2', refresh_token: 'r2', expires_at: Math.floor(now / 1000) + 7200 },
  });
  assert.equal(rotated.exp, first.exp);
  assert.equal(verifyAdminToken(rotated.token, secret, now + 4000 * 1000).sb.access_token, 'a2');
});

test('confirm tokens are not accepted as a session', () => {
  const confirm = signConfirmToken(secret, { username: 'root', purpose: 'backup', now });
  assert.equal(verifyAdminToken(confirm.token, secret, now), null);
  assert.equal(verifyConfirmToken(confirm.token, secret, 'backup', now)?.purpose, 'backup');
  assert.equal(verifyConfirmToken(confirm.token, secret, 'credentials', now), null);
});
