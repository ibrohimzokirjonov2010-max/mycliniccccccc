import assert from 'node:assert/strict';
import test from 'node:test';
import { supabaseUserHeaders } from './supabaseUserHeaders.js';

test('appointment reads do not use the anon key as the bearer token', () => {
  const anon = 'anon-key';
  assert.equal(supabaseUserHeaders(anon, ''), null);
  assert.equal(supabaseUserHeaders(anon, anon), null);
  const headers = supabaseUserHeaders(anon, 'user-access-token');
  assert.equal(headers.apikey, anon);
  assert.equal(headers.Authorization, 'Bearer user-access-token');
  assert.doesNotMatch(headers.Authorization, /anon-key/);
});
