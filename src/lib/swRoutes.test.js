import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SUPABASE_PATIENTS_URL,
  matchRuntimeRoute,
  navigationFallbackApplies,
  swReloadFlag,
} from './swRoutes.js';

test('the service worker does not handle the patient POST', () => {
  assert.equal(matchRuntimeRoute(SUPABASE_PATIENTS_URL), null);
  assert.equal(matchRuntimeRoute('https://zvyggjldzkxwufpnaatr.supabase.co/rest/v1/patients?on_conflict=id'), null);
  assert.equal(navigationFallbackApplies('cors'), false);
  assert.equal(navigationFallbackApplies('POST'), false);
  assert.equal(navigationFallbackApplies('navigate'), true);
  assert.equal(matchRuntimeRoute('https://app-shahobidin-4.vercel.app/assets/app-abc.js'), 'assets-cache');
  assert.equal(matchRuntimeRoute('https://fonts.googleapis.com/css?family=Inter'), 'google-fonts');
});

test('each build token has its own reload-guard URL', () => {
  const first = swReloadFlag('build-a');
  const second = swReloadFlag('build-b');
  assert.notEqual(first, second);
  assert.match(first, /^https:\/\/sw-reload\.local\/build-a$/);
  assert.equal(swReloadFlag(''), null);
  assert.equal(swReloadFlag('   '), null);
});
