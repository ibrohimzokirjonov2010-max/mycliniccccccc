import assert from 'node:assert/strict';
import test from 'node:test';
import { clinicApiKey, resolveClinicApiKey, storeClinicWebhookKey } from '../../api/_lib/clinicSecrets.js';

test('the private webhook key is used before the logo copy', () => {
  assert.equal(resolveClinicApiKey({
    privateSecret: { api_key: 'whsec_private' },
    logoApiKey: 'whsec_logo',
    clinicId: 'ava-dent',
  }), 'whsec_private');
});

test('a missing private function falls back to the logo key', () => {
  assert.equal(resolveClinicApiKey({
    privateSecret: null,
    keyLookup: null,
    clinicId: 'ava-dent',
    logoApiKey: 'whsec_logo',
  }), 'whsec_logo');
  assert.equal(resolveClinicApiKey({
    privateSecret: {},
    clinicId: 'doc',
    logoApiKey: 'whsec_doc',
  }), 'whsec_doc');
});

test('a webhook key lookup is used only when it is the same clinic', () => {
  assert.equal(resolveClinicApiKey({
    privateSecret: null,
    keyLookup: { id: 'ava-dent', api_key: 'whsec_ava' },
    clinicId: 'ava-dent',
    logoApiKey: '',
  }), 'whsec_ava');
  assert.equal(resolveClinicApiKey({
    privateSecret: null,
    keyLookup: { id: 'other', api_key: 'whsec_other' },
    clinicId: 'ava-dent',
    logoApiKey: '',
  }), '');
});

test('RPC errors fall back to logo, and a failed store does not pretend it saved', async () => {
  const sb = {
    async rpc(name) {
      if (name === 'get_clinic_secret') return { data: null, error: { message: 'function not found' } };
      if (name === 'get_clinic_by_webhook_key') return { data: null, error: { message: 'function not found' } };
      return { data: false, error: { message: 'function not found' } };
    },
  };
  assert.equal(await clinicApiKey(sb, {
    clinicId: 'default_clinic',
    logoApiKey: 'whsec_still_in_logo',
    presentedKey: 'whsec_header',
  }), 'whsec_still_in_logo');
  assert.equal(await storeClinicWebhookKey(sb, 'default_clinic', 'whsec_new'), false);
});

test('an installed RPC is read first, including when the logo is already empty', async () => {
  const sb = {
    async rpc(name, args) {
      if (name === 'get_clinic_secret' && args.clinic_id === 'doc') {
        return { data: { api_key: 'whsec_from_rpc' }, error: null };
      }
      return { data: null, error: null };
    },
  };
  assert.equal(await clinicApiKey(sb, {
    clinicId: 'doc',
    logoApiKey: '',
    presentedKey: 'whsec_from_rpc',
  }), 'whsec_from_rpc');
  assert.equal(await storeClinicWebhookKey({
    async rpc() { return { data: true, error: null }; },
  }, 'doc', 'whsec_rotated'), true);
});
