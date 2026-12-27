import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import handler from '../../api/auth.js';
import { guard } from '../../api/_lib/http.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(key, value) {
      this.headers[key] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function mockReq(method) {
  return {
    method,
    query: { action: 'clinic-staff' },
    headers: {},
    body: method === 'POST' ? {} : undefined,
  };
}

test('frontend clinic-staff listing uses GET without a POST body', () => {
  const client = read('src/api/base44Client.jsx');
  const helper = client.slice(client.indexOf('async function fetchServerClinicStaff'), client.indexOf('let staffListUnavailable'));
  assert.match(helper, /crmAuthApi\('clinic-staff', \{ method: 'GET', auth: true \}\)/);
  assert.doesNotMatch(helper, /body:/);
  const api = read('src/api/supabaseClient.js');
  assert.match(api, /method = 'POST'/);
  assert.match(api, /fetch\(`\/api\/auth\?\$\{qs\}`/);
});

test('clinic-staff guard accepts GET and POST and rejects DELETE or PUT', () => {
  for (const method of ['GET', 'POST']) {
    const res = mockRes();
    assert.equal(guard(mockReq(method), res, { method: ['GET', 'POST'] }), true);
    assert.equal(res.statusCode, 200);
  }
  for (const method of ['DELETE', 'PUT', 'PATCH']) {
    const res = mockRes();
    assert.equal(guard(mockReq(method), res, { method: ['GET', 'POST'] }), false);
    assert.equal(res.statusCode, 405);
    assert.equal(res.headers.Allow, 'GET, POST');
    assert.equal(res.body.error, 'method_not_allowed');
  }
});

test('api/auth clinic-staff accepts GET and POST and rejects other methods', async () => {
  const auth = read('api/auth.js');
  assert.match(auth, /action === 'clinic-staff' \? \['GET', 'POST'\]/);
  assert.match(auth, /projectStaffListForActor/);
  assert.match(auth, /staffProjectionActor\(actor\)/);

  for (const method of ['GET', 'POST']) {
    const res = mockRes();
    await handler(mockReq(method), res);
    assert.notEqual(res.statusCode, 405, `${method} clinic-staff must not be 405`);
    assert.notEqual(res.body?.error, 'method_not_allowed');
  }

  for (const method of ['DELETE', 'PUT']) {
    const res = mockRes();
    await handler(mockReq(method), res);
    assert.equal(res.statusCode, 405);
    assert.equal(res.headers.Allow, 'GET, POST');
    assert.equal(res.body.error, 'method_not_allowed');
  }
});
