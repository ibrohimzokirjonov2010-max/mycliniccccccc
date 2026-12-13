import assert from 'node:assert/strict';
import test from 'node:test';
import {
  authPersistBlocked,
  blockAuthPersist,
  sessionFailureIsRetryable,
  shouldWriteAuthStorage,
  storedSessionRecord,
  withTimeout,
} from './authGuard.js';

test('a timed-out auth call rejects and a fast one still resolves', async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 20, 'session_timeout'), (error) => {
    assert.equal(error.code, 'timeout');
    assert.equal(error.message, 'session_timeout');
    return true;
  });
  assert.equal(await withTimeout(Promise.resolve('ok'), 50), 'ok');
});

test('logout blocks a late refresh from writing the session back', () => {
  blockAuthPersist(false);
  assert.equal(shouldWriteAuthStorage('myclinic-crm-auth'), true);
  blockAuthPersist(true);
  assert.equal(authPersistBlocked(), true);
  assert.equal(shouldWriteAuthStorage('myclinic-crm-auth'), false);
  assert.equal(shouldWriteAuthStorage('sb-project-auth-token'), false);
  assert.equal(shouldWriteAuthStorage('myclinic-crm:remember-login'), false);
  assert.equal(shouldWriteAuthStorage('notes'), true);
  blockAuthPersist(false);
  assert.equal(shouldWriteAuthStorage('myclinic-crm-auth'), true);
});

test('only a network failure is retried; a bad credential is not', () => {
  assert.equal(sessionFailureIsRetryable({ code: 'timeout' }), true);
  assert.equal(sessionFailureIsRetryable({ name: 'AbortError' }), true);
  assert.equal(sessionFailureIsRetryable({ message: 'Failed to fetch' }), true);
  assert.equal(sessionFailureIsRetryable({ message: 'Invalid login' }), false);
});

test('a minted session can be stored without waiting for setSession', () => {
  const raw = storedSessionRecord({
    access_token: 'access',
    refresh_token: 'refresh',
    expires_in: 3600,
    token_type: 'bearer',
  }, 1_700_000_000);
  const parsed = JSON.parse(raw);
  assert.equal(parsed.access_token, 'access');
  assert.equal(parsed.refresh_token, 'refresh');
  assert.equal(parsed.expires_at, 1_700_003_600);
  assert.equal(storedSessionRecord({ access_token: 'only' }), '');
});
