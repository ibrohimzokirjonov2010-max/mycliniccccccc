import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const button = readFileSync(new URL('./GoogleContinue.jsx', import.meta.url), 'utf8');
const flow = readFileSync(new URL('./SignupV3Flow.jsx', import.meta.url), 'utf8');
const screen = readFileSync(new URL('./screens.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('./ev3.css', import.meta.url), 'utf8');
const gsi = readFileSync(new URL('../lib/googleGsi.js', import.meta.url), 'utf8');

test('register Google stays gated by role but a click explains the missing choice', () => {
  const roleBlock = flow.slice(flow.indexOf("screen === 'role'"), flow.indexOf("screen === 'owner'"));
  const loginBlock = flow.slice(flow.indexOf("screen === 'login'"), flow.indexOf("screen === 'role'"));
  assert.match(roleBlock, /needsRole=\{roleControls\.googleNeedsRole\}/);
  assert.match(roleBlock, /onNeedRole=\{\(\) => \{/);
  assert.match(roleBlock, /setNotice\(GOOGLE_ROLE_FIRST\)/);
  assert.equal(loginBlock.includes('needsRole'), false);
  assert.match(loginBlock, /intent="login"/);
  assert.match(screen, /GOOGLE_ROLE_HINT/);
  assert.match(screen, /className=\{`ev3-roles\$\{roleNudge \? ' nudge' : ''\}`\}/);
  assert.match(css, /\.ev3-roles\.nudge/);
  assert.match(button, /if \(plan\.action === 'need-role'\)/);
  assert.match(button, /disabled=\{disabled\}/);
  assert.equal(button.includes('disabled={disabled || needsRole}'), false);
});

test('login Google button uses the translated continue label', () => {
  assert.match(button, /t\('signup\.google'\)/);
  assert.equal(button.includes('Google bilan davom etish'), false);
});

test('a missing or blocked GSI iframe never leaves the Google button silent', () => {
  assert.match(button, /onClick=\{onFaceClick\}/);
  assert.equal(button.includes('onClick={sameWindow ? startRedirect : undefined}'), false);
  assert.match(button, /gsiButtonLooksReady/);
  assert.match(button, /setGsiStatus\(ready \? 'ready' : 'failed'\)/);
  assert.match(button, /GOOGLE_UNAVAILABLE/);
  assert.match(button, /startRedirect\(\)/);
  assert.equal(button.includes("if (gsiStatus !== 'failed') return undefined"), false);
  assert.match(button, /googleRedirectUri\(window\.location\.origin\)/);
  assert.match(gsi, /fallback-redirect/);
  assert.match(button, /gsiStatus !== 'failed'/);
});

test('GIS initialize and nonce storage survive remounts without clobbering an active nonce', () => {
  assert.match(button, /initializeGoogleIdentity/);
  assert.match(button, /ensureGoogleNonce\(sessionStorage\)/);
  assert.match(button, /ensureGoogleNonce\(sessionStorage, \{ replace: true \}\)/);
  assert.equal(button.includes('google.accounts.id.initialize'), false);
  assert.match(button, /setGoogleCredentialHandler/);
  assert.match(gsi, /gsiSession\.initialized && gsiSession\.clientId === nextClientId && gsiSession\.nonce === nextNonce/);
  assert.match(gsi, /if \(!replace\)/);
  assert.match(flow, /sessionStorage.getItem\(GOOGLE_NONCE_KEY\)/);
  assert.match(flow, /parseLandingHandoff\(window\.location\.hash\)/);
});

test('login, owner signup, and staff Google gating stay in place', () => {
  assert.match(flow, /intent="login"/);
  assert.match(flow, /intent="signup-owner"/);
  assert.match(flow, /googleIntent\(\{ screen: 'role', role \}\)/);
  assert.match(flow, /STAFF_GOOGLE_NOTE/);
  assert.match(flow, /googleOutcome\(\{ intent, linked \}\)/);
  const ownerBlock = flow.slice(flow.indexOf("screen === 'owner'"), flow.indexOf("screen === 'doctor'"));
  assert.match(ownerBlock, /googleMode=\{\!\!googleProof\}/);
});
