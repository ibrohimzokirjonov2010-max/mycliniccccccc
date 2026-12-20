import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { signupDraftError } from '../../api/_lib/signupSession.js';
import { RESERVED_USERNAMES, signupPasswordRejected, signupPhoneRejected, signupUsernameProblem } from '../lib/signupAccount.js';
import { passwordError, phoneError, usernameError } from './validate.js';
import { SIGNUP_SESSION_ERRORS, sessionErrorPresentation, sessionStillValid, signupSessionFailure } from './sessionErrors.js';

const CODES = [
  'bad_username', 'weak_password', 'phone_format', 'phone_taken', 'consent_required',
  'invalid_payload', 'too_many_requests', 'forbidden_origin', 'method_not_allowed',
  'bad_request', 'db_error', 'server_error', 'server_not_configured', 'unavailable',
  'session_unavailable',
];

test('each signup-session error stays on the owner form with its own message', () => {
  for (const code of CODES) {
    const failure = signupSessionFailure({ status: 400, data: { error: code } });
    assert.equal(failure.screen, 'owner');
    assert.equal(failure.message, SIGNUP_SESSION_ERRORS[code].message);
    assert.ok(failure.message.length > 8);
  }
  assert.match(signupSessionFailure({ status: 400, data: { error: 'bad_username' } }).message, /admin, root/);
  assert.match(signupSessionFailure({ status: 429, data: { error: 'too_many_requests' } }).message, /10 daqiqa/);
  assert.equal(signupSessionFailure({ status: 403, data: { error: 'forbidden_origin' } }).message, 'Saytni rasmiy manzildan oching.');
  assert.match(signupSessionFailure({ status: 0, data: null }).message, /aloqa yo'q/);
  assert.match(signupSessionFailure({ status: 500, data: { error: 'server_error' } }).message, /aloqa yo'q/);
  assert.equal(signupSessionFailure({ status: 200, data: { signup_token: 'su_x' } }), null);
  assert.equal(signupSessionFailure({ status: 200, data: { ok: true, session: { access_token: 'tok' } } }), null);
  const fieldError = sessionErrorPresentation(signupSessionFailure({ status: 400, data: { error: 'bad_username' } }));
  assert.equal(fieldError.banner, '');
  assert.match(fieldError.errors.username, /admin, root/);
  const bannerError = sessionErrorPresentation(signupSessionFailure({ status: 429, data: { error: 'too_many_requests' } }));
  assert.equal(bannerError.errors && Object.keys(bannerError.errors).length, 0);
  assert.match(bannerError.banner, /10 daqiqa/);
});

test('admin is blocked on the client and the server uses the same username, password and phone rules', () => {
  assert.equal(signupUsernameProblem('admin'), 'reserved');
  assert.match(usernameError('admin'), /ishlatib bo'lmaydi/);
  assert.match(usernameError('root'), /ishlatib bo'lmaydi/);
  assert.match(usernameError('administrator'), /ishlatib bo'lmaydi/);
  assert.equal(usernameError('dilshod.k'), '');
  for (const name of ['dilshod.k', 'ab', 'Admin', 'bad name', 'a'.repeat(40)]) {
    const client = usernameError(name);
    const server = signupUsernameProblem(name);
    assert.equal(Boolean(client), Boolean(server), name);
  }
  assert.deepEqual([...RESERVED_USERNAMES], ['admin', 'root', 'administrator']);
  for (const password of ['short', 'abcdefgh', 'abcdefg1', 'a'.repeat(73), 'okpass12']) {
    assert.equal(Boolean(passwordError(password)), Boolean(signupPasswordRejected(password)), password);
  }
  for (const phone of ['+998901234567', '+998 90', 'abc', '']) {
    assert.equal(Boolean(phoneError(phone)), Boolean(signupPhoneRejected(phone.startsWith('+') || !phone ? phone : `+998${phone}`)), phone);
  }
  const draft = signupDraftError({
    role: 'owner', clinic_name: 'Smile Dent', name: 'Dilshod Karimov', username: 'admin',
    password: 'secret12', phone: '+998901234567', consent: true, auto_charge_consent: true, terms_version: 'v1',
  });
  assert.equal(draft, 'bad_username');
});

test('the owner form opens a cardless trial and a failed session never creates a clinic', () => {
  const flow = readFileSync(new URL('./SignupV3Flow.jsx', import.meta.url), 'utf8');
  const owner = flow.slice(flow.indexOf("screen === 'owner'"), flow.indexOf("screen === 'doctor'"));
  assert.match(owner, /openSession\(/);
  assert.match(owner, /crmAuthApi\('register'/);
  assert.match(owner, /crmAuthApi\('google-complete'/);
  assert.match(owner, /finishLogin\(/);
  assert.equal(owner.includes("setScreen('tariff')"), false);
  assert.equal(owner.includes("setScreen('created')") && owner.includes('if (mock)'), true);
  assert.equal(flow.includes('auto_charge_consent: true'), false);
  assert.equal(owner.includes("requestCard("), false);
  assert.equal(sessionStillValid('su_x', Date.now() + 60_000, Date.now()), true);
  assert.equal(sessionStillValid('su_x', Date.now() + 1000, Date.now()), false);
});
