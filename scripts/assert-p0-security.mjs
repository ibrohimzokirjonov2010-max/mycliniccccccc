// node scripts/assert-p0-security.mjs — password scrub, webhook gate, login path. No network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sanitizeUser, scrubTechNotes } from '../src/utils/password.js';
import { claimsFromAccessToken, pathAfterLogin, safeInternalPath } from '../src/lib/authSession.js';
import { leadWebhookUrl } from '../src/lib/leadWebhook.js';
import { secretsEqual, webhookDecision } from '../api/_lib/leadWebhook.js';

const notes = '[TECH_DATA]{"password":"doctor-secret","workingHours":{"1":{"active":true}},"parol":"yana"}[END_TECH]\nhello';
const clean = scrubTechNotes(notes);
assert.equal(clean.includes('doctor-secret'), false);
assert.equal(clean.includes('yana'), false);
assert.equal(clean.includes('workingHours'), true);
assert.equal(clean.includes('hello'), true);

const user = sanitizeUser({ id: 'u1', username: 'ali', password: 'doctor-secret', password_hash: 'hash', notes });
assert.equal(user.password, undefined);
assert.equal(user.password_hash, undefined);
assert.equal(JSON.stringify(user).includes('doctor-secret'), false);
assert.equal(user.username, 'ali');

assert.equal(safeInternalPath('/services'), '/services');
assert.equal(safeInternalPath('/expenses?tab=1'), '/expenses?tab=1');
assert.equal(safeInternalPath('/login'), '');
assert.equal(safeInternalPath('//evil'), '');
assert.equal(safeInternalPath('https://evil.example/services'), '');
assert.equal(pathAfterLogin('/services', '', 'admin'), '/services');
assert.equal(pathAfterLogin('/login', '', 'doctor'), '/doctor/dashboard');
assert.equal(pathAfterLogin('/login', '', 'admin'), '/admin/dashboard');

const header = Buffer.from(JSON.stringify({ alg: 'ES256' })).toString('base64url');
const body = Buffer.from(JSON.stringify({
  app_metadata: { crm_user_id: 'user-1', crm_role: 'admin', clinic_id: 'smile' },
})).toString('base64url');
const claims = claimsFromAccessToken(`${header}.${body}.sig`);
assert.equal(claims.id, 'user-1');
assert.equal(claims.role, 'admin');
assert.equal(claims.clinic_id, 'smile');

const url = leadWebhookUrl('https://app.example');
assert.equal(url, 'https://app.example/api/webhooks/leads');
assert.equal(url.includes('supabase.co'), false);
assert.equal(url.includes('/rest/v1'), false);

const clinic = { id: 'smile', status: 'Active', plan: 'pro', api_key: 'whsec_test_key', logo: '' };
const ok = webhookDecision({
  clinic,
  headers: { 'x-api-key': 'whsec_test_key' },
  body: { clinic_id: 'smile', full_name: 'Ali', phone_number: '+998901112233', source: 'Instagram' },
});
assert.equal(ok.status, 200);
assert.equal(ok.row.name, 'Ali');
assert.equal(ok.row.phone, '+998901112233');
assert.equal(ok.row.clinic_id, 'smile');
assert.equal(Object.prototype.hasOwnProperty.call(ok.row, 'password'), false);

assert.equal(webhookDecision({
  clinic,
  headers: { 'x-api-key': 'wrong' },
  body: { name: 'Ali', phone: '901112233' },
}).status, 401);
assert.equal(secretsEqual('same', 'same'), true);
assert.equal(secretsEqual('same', 'other'), false);

assert.equal(webhookDecision({
  clinic: { ...clinic, plan: 'basic', logo: '' },
  headers: { authorization: 'Bearer whsec_test_key' },
  body: { name: 'Ali', phone: '901112233' },
}).status, 403);

const settings = fs.readFileSync('src/pages/Settings.jsx', 'utf8');
assert.equal(settings.includes('doctor.password'), false);
assert.equal(settings.includes('{doctor.password}'), false);
const marketing = fs.readFileSync('src/pages/Marketing.jsx', 'utf8');
const mobileMarketing = fs.readFileSync('src/pages/MobileMarketing.jsx', 'utf8');
for (const source of [marketing, mobileMarketing]) {
  assert.equal(source.includes('/rest/v1/leads'), false);
  assert.equal(source.includes('VITE_SUPABASE_ANON_KEY'), false);
  assert.equal(source.includes('VITE_SUPABASE_URL'), false);
}

const authClient = fs.readFileSync('src/api/supabaseClient.js', 'utf8');
assert.equal(authClient.includes('lock: authLock'), true);
assert.equal(authClient.includes('window.sessionStorage'), true);
assert.equal(authClient.includes('window.localStorage'), true);
const authContext = fs.readFileSync('src/lib/AuthContext.jsx', 'utf8');
assert.equal(authContext.includes('supabase.auth.getSession()'), true);
assert.equal(authContext.includes('profileFromSession'), true);

const appointmentsSql = fs.readFileSync('supabase/migrations/20261203190100_appointments_authenticated_grant.sql', 'utf8');
assert.equal(/DISABLE ROW LEVEL SECURITY/i.test(appointmentsSql), false);
assert.equal(appointmentsSql.includes('TO anon'), false);
assert.equal(appointmentsSql.includes('TO authenticated'), true);

console.log('p0 security assertions passed');
