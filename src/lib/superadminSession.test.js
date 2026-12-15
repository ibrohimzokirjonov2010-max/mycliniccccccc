import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMIN_TTL_SEC,
  CONFIRM_REUSE_GAP_SEC,
  CONFIRM_TTL_SEC,
  applyConsumeRateLimit,
  applyConsumeRateLimitAtomic,
  confirmConsumeArgs,
  createRateLimitStore,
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
  const payload = verifyConfirmToken(confirm.token, secret, 'backup', now);
  assert.equal(payload?.purpose, 'backup');
  assert.equal(payload?.jti, confirm.jti);
  assert.equal(confirm.jti.length, 32);
  assert.equal(verifyConfirmToken(confirm.token, secret, 'credentials', now), null);
  assert.equal(confirmConsumeArgs(''), null);
  assert.equal(confirmConsumeArgs(confirm.jti).minGapSeconds > CONFIRM_TTL_SEC, true);
  assert.equal(CONFIRM_REUSE_GAP_SEC, CONFIRM_TTL_SEC + 60);
});

test('one confirm id is refused again after the rate-limit window rolls', () => {
  const args = confirmConsumeArgs('jti-boundary');
  const open = { ...args, minGapSeconds: 0 };
  const bare = createRateLimitStore();
  assert.equal(applyConsumeRateLimit(bare, open, 290_000).ok, true);
  assert.equal(applyConsumeRateLimit(bare, open, 310_000).ok, true);

  const guarded = createRateLimitStore();
  assert.equal(applyConsumeRateLimit(guarded, args, 290_000).ok, true);
  const again = applyConsumeRateLimit(guarded, args, 310_000);
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'gap');
});

test('two concurrent uses of one confirm id let only the first through', async () => {
  const store = createRateLimitStore();
  const args = confirmConsumeArgs('jti-race');
  const now = 1_700_000_000_000;
  const [first, second] = await Promise.all([
    applyConsumeRateLimitAtomic(store, args, now),
    applyConsumeRateLimitAtomic(store, args, now),
  ]);
  const passed = [first, second].filter((row) => row.ok);
  assert.equal(passed.length, 1);
  assert.equal([first, second].some((row) => row.reason === 'gap'), true);
});
