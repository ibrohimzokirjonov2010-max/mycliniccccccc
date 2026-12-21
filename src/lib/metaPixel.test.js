import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  buildCapiPayload,
  handleCompleteRegistration,
  readTestEventCode,
  resetMetaCapiForTests,
  stripEventSourceUrl,
} from '../../api/_lib/metaCapi.js';
import {
  activateSignupPixel,
  FBEVENTS_SRC,
  forbiddenPiiKeys,
  publicSignupUrl,
  readPixelId,
  registrationRequestBody,
  isSignupRoute,
  isV3SignupScreen,
  moveGoogleOwnerReturnToRegister,
  reportSignupComplete,
  reportV3Registration,
  resetSignupPixelForTests,
  signupCustomData,
  stopSignupPixel,
} from './metaPixel.js';

const PIXEL = '123456789012345';
const EVENT = '11111111-1111-4111-8111-111111111111';

function reset() {
  resetSignupPixelForTests();
  resetMetaCapiForTests();
}

function queued(win) {
  return (win.fbq?.queue || []).map((args) => Array.from(args));
}

function fakeWindow(href) {
  let current = href;
  return {
    location: {
      get href() { return current; },
      get pathname() { return new URL(current).pathname; },
      get origin() { return new URL(current).origin; },
      get search() { return new URL(current).search; },
      get hash() { return new URL(current).hash; },
    },
    history: {
      state: null,
      replaceState(_state, _title, next) {
        current = String(next).startsWith('http') ? String(next) : `${new URL(href).origin}${next}`;
      },
    },
    document: { cookie: '' },
  };
}

function mockRes() {
  return {
    statusCode: 0,
    body: undefined,
    ended: false,
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { this.ended = true; return this; },
  };
}

function mockReq(body, extraHeaders = {}) {
  return {
    method: 'POST',
    url: `/api/meta/complete-registration?t=${Math.random()}`,
    headers: {
      host: 'app-shahobidin-4.vercel.app',
      'x-forwarded-proto': 'https',
      'user-agent': 'Mozilla/5.0 (compatible; EvroDentTest/1.0)',
      ...extraHeaders,
    },
    body,
  };
}

test('the pixel is a no-op when VITE_META_PIXEL_ID is empty or unset', () => {
  reset();
  assert.equal(readPixelId({ VITE_META_PIXEL_ID: '' }), '');
  assert.equal(readPixelId({ VITE_META_PIXEL_ID: '   ' }), '');
  assert.equal(readPixelId({}), '');
  assert.equal(readPixelId(), '');

  const loaded = [];
  const fetches = [];
  const win = fakeWindow('https://app-shahobidin-4.vercel.app/register?plan=pro');
  const page = activateSignupPixel({
    pathname: '/register',
    env: { VITE_META_PIXEL_ID: '' },
    window: win,
    loadScript: (src) => loaded.push(src),
  });
  const done = reportSignupComplete({
    pathname: '/register',
    env: { VITE_META_PIXEL_ID: '' },
    window: win,
    plan: 'pro',
    fetchImpl: () => { fetches.push('sent'); },
    loadScript: (src) => loaded.push(src),
  });
  assert.equal(page.fired, false);
  assert.equal(page.reason, 'no_pixel_id');
  assert.equal(done.fired, false);
  assert.equal(done.reason, 'no_pixel_id');
  assert.deepEqual(loaded, []);
  assert.deepEqual(fetches, []);
  assert.equal(win.fbq, undefined);
});

test('the pixel does not fire on CRM routes', () => {
  reset();
  const loaded = [];
  const fetches = [];
  const routes = ['/', '/login', '/landing', '/patients', '/admin/dashboard', '/super-admin', '/payments', '/p/demo-clinic'];
  for (const pathname of routes) {
    const win = fakeWindow(`https://app-shahobidin-4.vercel.app${pathname}`);
    const page = activateSignupPixel({
      pathname,
      pixelId: PIXEL,
      window: win,
      loadScript: (src) => loaded.push(src),
    });
    const done = reportSignupComplete({
      pathname,
      pixelId: PIXEL,
      window: win,
      plan: 'pro',
      fetchImpl: () => { fetches.push(pathname); },
      loadScript: (src) => loaded.push(src),
    });
    assert.equal(page.reason, 'not_signup', pathname);
    assert.equal(page.fired, false, pathname);
    assert.equal(done.reason, 'not_signup', pathname);
    assert.equal(done.fired, false, pathname);
    assert.equal(win.fbq, undefined, pathname);
  }
  assert.deepEqual(loaded, []);
  assert.deepEqual(fetches, []);
});

test('leaving sign-up stops later CompleteRegistration and PageView calls', () => {
  reset();
  const win = fakeWindow('https://app-shahobidin-4.vercel.app/register');
  const loaded = [];
  const page = activateSignupPixel({
    pixelId: PIXEL,
    window: win,
    loadScript: (src) => loaded.push(src),
    now: 10_000,
  });
  assert.equal(page.fired, true);
  assert.deepEqual(loaded, [FBEVENTS_SRC]);
  const before = win.fbq.queue.length;
  stopSignupPixel();
  const again = activateSignupPixel({
    pathname: '/admin/dashboard',
    pixelId: PIXEL,
    window: win,
    loadScript: (src) => loaded.push(src),
    now: 30_000,
  });
  const done = reportSignupComplete({
    pathname: '/register',
    pixelId: PIXEL,
    window: win,
    plan: 'basic',
    fetchImpl: () => { throw new Error('capi should not be called'); },
  });
  assert.equal(again.reason, 'stopped');
  assert.equal(done.reason, 'stopped');
  assert.equal(win.fbq.queue.length, before);
  assert.equal(win.fbq.disablePushState, true);
});

test('CompleteRegistration payload has no PII and shares one event id', () => {
  reset();
  const win = fakeWindow('https://app-shahobidin-4.vercel.app/register?plan=pro&email=owner@clinic.test&token=sekret&fbclid=IwAR0123456789#handoff=abc');
  win.document.cookie = '_fbp=fb.1.1596403881668.1116446470; email=owner@clinic.test';
  const fetches = [];
  const done = reportSignupComplete({
    pixelId: PIXEL,
    window: win,
    plan: 'pro',
    eventId: EVENT,
    loadScript() {},
    fetchImpl: (url, init) => {
      fetches.push({ url, body: JSON.parse(init.body) });
      return Promise.resolve({ status: 204 });
    },
  });
  assert.equal(done.fired, true);
  assert.equal(done.eventId, EVENT);
  assert.equal(win.location.href, 'https://app-shahobidin-4.vercel.app/register?plan=pro&fbclid=IwAR0123456789');
  assert.equal(win.location.href.includes('email'), false);
  assert.equal(win.location.href.includes('token'), false);
  assert.equal(win.location.href.includes('#'), false);

  const commands = queued(win);
  const init = commands.find((args) => args[0] === 'init');
  const setAuto = commands.find((args) => args[0] === 'set');
  const complete = commands.find((args) => args[1] === 'CompleteRegistration');
  assert.deepEqual(setAuto, ['set', 'autoConfig', false, PIXEL]);
  assert.equal(init.length, 2);
  assert.deepEqual(init, ['init', PIXEL]);
  assert.deepEqual(complete[2], { content_name: 'signup', content_category: 'pro' });
  assert.deepEqual(complete[3], { eventID: EVENT });
  assert.equal(fetches.length, 1);
  assert.equal(fetches[0].url, '/api/agent?action=meta-registration');
  assert.equal(fetches[0].body.event_id, EVENT);
  assert.equal(fetches[0].body.event_name, 'CompleteRegistration');
  assert.deepEqual(fetches[0].body.custom_data, { content_name: 'signup', content_category: 'pro' });
  assert.equal(fetches[0].body.fbp, 'fb.1.1596403881668.1116446470');
  assert.deepEqual(forbiddenPiiKeys(fetches[0].body), []);
  assert.deepEqual(forbiddenPiiKeys(complete[2]), []);
  assert.equal(JSON.stringify(fetches[0].body).includes('owner@clinic.test'), false);
  assert.equal(JSON.stringify(commands).includes('owner@clinic.test'), false);

  const unsafe = registrationRequestBody({
    eventId: EVENT,
    plan: 'owner@clinic.test',
    fbp: 'owner@clinic.test',
    fbc: 'not-a-cookie',
  });
  assert.deepEqual(unsafe.custom_data, { content_name: 'signup' });
  assert.equal(unsafe.fbp, undefined);
  assert.equal(unsafe.fbc, undefined);
  assert.deepEqual(forbiddenPiiKeys(unsafe), []);
  assert.deepEqual(signupCustomData('clinic-42'), { content_name: 'signup' });
});

test('CAPI payload builder omits PII, query strings, and client IP', async () => {
  reset();
  const payload = buildCapiPayload({
    eventId: EVENT,
    eventTime: 1700000000,
    eventSourceUrl: 'https://app-shahobidin-4.vercel.app/register?email=owner@clinic.test&token=sekret#handoff=abc',
    userAgent: 'Mozilla/5.0',
    fbp: 'fb.1.1596403881668.1116446470',
    fbc: 'owner@clinic.test',
    plan: 'premium',
  });
  assert.equal(stripEventSourceUrl('https://app-shahobidin-4.vercel.app/register?email=a@b.c#x'), 'https://app-shahobidin-4.vercel.app/register');
  assert.equal(publicSignupUrl('https://app-shahobidin-4.vercel.app/register?plan=basic&phone=998901112233'), 'https://app-shahobidin-4.vercel.app/register?plan=basic');
  assert.equal(payload.data[0].event_name, 'CompleteRegistration');
  assert.equal(payload.data[0].event_id, EVENT);
  assert.equal(payload.data[0].action_source, 'website');
  assert.equal(payload.data[0].event_time, 1700000000);
  assert.equal(payload.data[0].event_source_url, 'https://app-shahobidin-4.vercel.app/register');
  assert.equal(payload.data[0].event_source_url.includes('?'), false);
  assert.equal(payload.data[0].user_data.client_user_agent, 'Mozilla/5.0');
  assert.equal(payload.data[0].user_data.fbp, 'fb.1.1596403881668.1116446470');
  assert.equal(payload.data[0].user_data.fbc, undefined);
  assert.equal(Object.hasOwn(payload.data[0].user_data, 'client_ip_address'), false);
  assert.deepEqual(payload.data[0].custom_data, { content_name: 'signup', content_category: 'premium' });
  assert.equal(Object.hasOwn(payload, 'test_event_code'), false);
  assert.deepEqual(forbiddenPiiKeys(payload), []);
  assert.equal(JSON.stringify(payload).includes('owner@clinic.test'), false);

  const droppedPlan = buildCapiPayload({
    eventId: EVENT,
    eventTime: 1700000000,
    eventSourceUrl: 'https://app-shahobidin-4.vercel.app/register',
    plan: 'grand-dental',
  });
  assert.deepEqual(droppedPlan.data[0].custom_data, { content_name: 'signup' });
  assert.deepEqual(forbiddenPiiKeys(droppedPlan), []);

  const fetches = [];
  const fetchImpl = async (url, init) => {
    fetches.push({ url, body: JSON.parse(init.body) });
    return { ok: true };
  };
  const quiet = mockRes();
  await handleCompleteRegistration(mockReq({ event_name: 'CompleteRegistration', event_id: EVENT, email: 'owner@clinic.test' }), quiet, {
    env: { META_PIXEL_ID: '', META_CAPI_ACCESS_TOKEN: '' },
    fetch: fetchImpl,
    limit: 20,
  });
  assert.equal(quiet.statusCode, 204);
  assert.equal(fetches.length, 0);

  const rejected = mockRes();
  await handleCompleteRegistration(mockReq({ event_name: 'PageView', event_id: EVENT, email: 'owner@clinic.test' }), rejected, {
    env: { META_PIXEL_ID: PIXEL, META_CAPI_ACCESS_TOKEN: 'server-token' },
    fetch: fetchImpl,
    limit: 20,
  });
  assert.equal(rejected.statusCode, 400);
  assert.equal(rejected.body.error, 'invalid_event');
  assert.equal(fetches.length, 0);

  const accepted = mockRes();
  await handleCompleteRegistration(mockReq({
    event_name: 'CompleteRegistration',
    event_id: EVENT,
    email: 'owner@clinic.test',
    phone: '+998901112233',
    name: 'Malika',
    clinic_id: 'grand-dental',
    clinic_name: 'Grand Dental',
    custom_data: { content_name: 'signup', content_category: 'basic', email: 'owner@clinic.test' },
    fbp: 'fb.1.1596403881668.1116446470',
    fbc: 'owner@clinic.test',
  }, { cookie: '_fbp=fb.1.1596403881668.1116446470' }), accepted, {
    env: { META_PIXEL_ID: PIXEL, META_CAPI_ACCESS_TOKEN: 'server-token' },
    fetch: fetchImpl,
    limit: 20,
  });
  assert.equal(accepted.statusCode, 204);
  assert.equal(fetches.length, 1);
  assert.equal(fetches[0].url.startsWith(`https://graph.facebook.com/v19.0/${PIXEL}/events?access_token=`), true);
  const sent = fetches[0].body;
  assert.equal(sent.data[0].event_id, EVENT);
  assert.equal(sent.data[0].event_source_url, 'https://app-shahobidin-4.vercel.app/register');
  assert.equal(sent.data[0].user_data.client_user_agent, 'Mozilla/5.0 (compatible; EvroDentTest/1.0)');
  assert.equal(sent.data[0].user_data.fbp, 'fb.1.1596403881668.1116446470');
  assert.equal(sent.data[0].user_data.fbc, undefined);
  assert.equal(Object.hasOwn(sent.data[0].user_data, 'client_ip_address'), false);
  assert.deepEqual(sent.data[0].custom_data, { content_name: 'signup', content_category: 'basic' });
  assert.deepEqual(forbiddenPiiKeys(sent), []);
  assert.equal(JSON.stringify(sent).includes('owner@clinic.test'), false);
  assert.equal(JSON.stringify(sent).includes('Grand Dental'), false);
  assert.equal(JSON.stringify(sent).includes('998'), false);
  assert.equal(Object.hasOwn(sent, 'test_event_code'), false);

  const duplicate = mockRes();
  await handleCompleteRegistration(mockReq({ event_name: 'CompleteRegistration', event_id: EVENT }), duplicate, {
    env: { META_PIXEL_ID: PIXEL, META_CAPI_ACCESS_TOKEN: 'server-token' },
    fetch: fetchImpl,
    limit: 20,
  });
  assert.equal(duplicate.statusCode, 204);
  assert.equal(fetches.length, 1);
});

test('CompleteRegistration fires for a new clinic only, not a doctor join', () => {
  const src = readFileSync(new URL('../pages/Register.jsx', import.meta.url), 'utf8');
  const calls = src.match(/reportSignupComplete\(/g) || [];
  assert.equal(calls.length, 2);

  const doctorStart = src.indexOf('const handleDoctorRegister');
  const doctorEnd = src.indexOf('return (', doctorStart);
  const doctor = src.slice(doctorStart, doctorEnd);
  assert.equal(doctor.includes('reportSignupComplete'), false);

  const finish = src.slice(src.indexOf('const finishRegistration'), src.indexOf('const handleAdminRegister'));
  assert.match(finish, /reportSignupComplete\(\{ plan: explicitPlan \}\)/);

  const googleStart = src.indexOf('onDone={async (payload)');
  const google = src.slice(googleStart, src.indexOf("navigate('/')", googleStart));
  assert.match(google, /reportSignupComplete\(\{ plan: explicitPlan \}\)/);
  assert.ok(google.indexOf('reportSignupComplete') < google.indexOf('acceptServerLogin'));
  assert.ok(google.includes("navigate('/')") === false);
});

test('v3 CompleteRegistration fires once, only after an owner clinic is created', () => {
  reset();
  assert.equal(isV3SignupScreen('owner'), true);
  assert.equal(isV3SignupScreen('login'), false);
  assert.equal(isV3SignupScreen('splash'), false);

  const win = fakeWindow('https://app-shahobidin-4.vercel.app/register?v3=1');
  const loaded = [];
  const blocked = activateSignupPixel({
    pathname: '/patients',
    v3: true,
    pixelId: PIXEL,
    window: win,
    loadScript: (src) => loaded.push(src),
    now: 10_000,
  });
  assert.equal(blocked.reason, 'not_signup');
  assert.equal(loaded.length, 0);

  assert.equal(isSignupRoute('/login'), false);
  assert.equal(isSignupRoute('/login', { v3: true }), false);
  assert.equal(isSignupRoute('/register'), true);
  const loginPixel = activateSignupPixel({
    pathname: '/login',
    v3: true,
    pixelId: PIXEL,
    window: fakeWindow('https://app-shahobidin-4.vercel.app/login'),
    loadScript: (src) => loaded.push(src),
    now: 10_000,
  });
  assert.equal(loginPixel.reason, 'not_signup');
  assert.equal(loaded.length, 0);

  const page = activateSignupPixel({
    pathname: '/register',
    pixelId: PIXEL,
    window: win,
    loadScript: (src) => loaded.push(src),
    now: 10_000,
  });
  assert.equal(page.fired, true);
  assert.deepEqual(loaded, [FBEVENTS_SRC]);

  const fetches = [];
  const fetchImpl = (url, init) => {
    fetches.push({ url, body: JSON.parse(init.body) });
    return Promise.resolve({ status: 204 });
  };
  const shared = {
    pixelId: PIXEL,
    pathname: '/register',
    window: win,
    plan: 'pro',
    eventId: EVENT,
    fetchImpl,
    loadScript() {},
  };
  assert.equal(reportV3Registration({ ...shared, role: 'doctor', status: 200, clinicId: 'smile-dent' }).reason, 'doctor_join');
  assert.equal(reportV3Registration({ ...shared, role: 'owner', status: 400, clinicId: '' }).reason, 'not_success');
  assert.equal(reportV3Registration({ ...shared, role: 'owner', status: 200, clinicId: 'smile-dent', pixelId: '' }).reason, 'no_pixel_id');
  const done = reportV3Registration({ ...shared, role: 'owner', status: 200, clinicId: 'smile-dent' });
  const again = reportV3Registration({ ...shared, role: 'owner', status: 200, clinicId: 'smile-dent', eventId: '33333333-3333-4333-8333-333333333333' });
  assert.equal(done.fired, true);
  assert.equal(done.eventId, EVENT);
  assert.equal(again.reason, 'duplicate');
  assert.equal(fetches.length, 1);
  assert.equal(fetches[0].url, '/api/agent?action=meta-registration');
  assert.equal(fetches[0].body.event_id, EVENT);
  assert.deepEqual(fetches[0].body.custom_data, { content_name: 'signup', content_category: 'pro' });
  assert.equal(fetches[0].body.clinic_id, undefined);
  assert.deepEqual(forbiddenPiiKeys(fetches[0].body), []);
  const complete = queued(win).find((args) => args[1] === 'CompleteRegistration');
  assert.deepEqual(complete[3], { eventID: EVENT });

  const flow = readFileSync(new URL('../signup-v3/SignupV3Flow.jsx', import.meta.url), 'utf8');
  const doctor = flow.slice(flow.indexOf('const submitDoctor'), flow.indexOf('const goDash'));
  assert.equal(doctor.includes('reportV3Registration'), false);
  assert.equal(doctor.includes('reportSignupComplete'), false);
  const sms = flow.slice(flow.indexOf('const submitSms'), flow.indexOf('const submitDoctor'));
  assert.match(sms, /reportV3Registration\(\{ status: created\.status, clinicId: id, role: 'owner', plan \}\)/);

  const ownerSubmit = flow.slice(flow.indexOf("screen === 'owner'"), flow.indexOf("screen === 'doctor'"));
  const googleAt = ownerSubmit.indexOf("crmAuthApi('google-complete'");
  const googleReport = ownerSubmit.indexOf("reportV3Registration({ status: created.status, clinicId: googleClinicId, role: 'owner', plan: 'pro' })");
  const googleLaunch = ownerSubmit.indexOf('finishLogin(created.data)');
  assert.ok(googleAt >= 0 && googleReport > googleAt && googleLaunch > googleReport);

  const passwordAt = ownerSubmit.indexOf("crmAuthApi('register'");
  const passwordReport = ownerSubmit.indexOf("reportV3Registration({ status: created.status, clinicId: id, role: 'owner', plan })");
  const passwordLaunch = ownerSubmit.indexOf('finishLogin(loginRes.data)');
  assert.ok(passwordAt >= 0 && passwordReport > passwordAt && passwordLaunch > passwordReport);
  assert.equal(ownerSubmit.includes("role: 'doctor'"), false);
});

test('Google signup-owner return moves from /login to /register without dropping state', () => {
  reset();
  const win = fakeWindow('https://app-shahobidin-4.vercel.app/login?v3=1#id_token=tok&state=signup-owner');
  const googleState = { proof: 'google-proof', screen: 'owner' };
  assert.equal(isSignupRoute(win.location.pathname), false);
  const moved = moveGoogleOwnerReturnToRegister(win, 'signup-owner');
  assert.equal(moved, true);
  assert.equal(win.location.pathname, '/register');
  assert.equal(win.location.search, '?v3=1');
  assert.equal(win.location.hash, '');
  assert.equal(googleState.proof, 'google-proof');
  assert.equal(googleState.screen, 'owner');
  assert.equal(moveGoogleOwnerReturnToRegister(win, 'login'), false);

  const loaded = [];
  const page = activateSignupPixel({
    pixelId: PIXEL,
    window: win,
    loadScript: (src) => loaded.push(src),
    now: 20_000,
  });
  assert.equal(page.fired, true);
  assert.deepEqual(loaded, [FBEVENTS_SRC]);
  assert.equal(queued(win).some((args) => args[0] === 'track' && args[1] === 'PageView'), true);

  const flow = readFileSync(new URL('../signup-v3/SignupV3Flow.jsx', import.meta.url), 'utf8');
  const effect = flow.slice(flow.indexOf('parseGoogleReturn(window.location.hash)'), flow.indexOf('const googlePhone'));
  assert.match(effect, /moveGoogleOwnerReturnToRegister\(window, intent\)/);
  assert.equal(effect.includes("navigate('/register'"), false);
  assert.ok(effect.indexOf('moveGoogleOwnerReturnToRegister') < effect.indexOf('applyGoogleRef.current'));
});

test('a hanging Meta CAPI fetch aborts and the handler still returns', async () => {
  reset();
  let aborted = false;
  const fetchImpl = (_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => {
      aborted = true;
      const error = new Error('aborted');
      error.name = 'AbortError';
      reject(error);
    });
  });
  const started = Date.now();
  const res = mockRes();
  await handleCompleteRegistration(mockReq({
    event_name: 'CompleteRegistration',
    event_id: '44444444-4444-4444-8444-444444444444',
  }), res, {
    env: { META_PIXEL_ID: PIXEL, META_CAPI_ACCESS_TOKEN: 'server-token' },
    fetch: fetchImpl,
    timeoutMs: 40,
    limit: 20,
  });
  assert.equal(aborted, true);
  assert.equal(res.statusCode, 204);
  assert.ok(Date.now() - started < 1000);
});

test('META_TEST_EVENT_CODE is preview-only and omitted when unset', async () => {
  reset();
  assert.equal(readTestEventCode({}), '');
  assert.equal(readTestEventCode({ META_TEST_EVENT_CODE: '' }), '');
  assert.equal(readTestEventCode({ META_TEST_EVENT_CODE: '   ' }), '');
  assert.equal(readTestEventCode({ VITE_META_TEST_EVENT_CODE: 'TEST12345' }), '');
  assert.equal(readTestEventCode({ META_TEST_EVENT_CODE: 'owner@clinic.test' }), '');
  assert.equal(readTestEventCode({ META_TEST_EVENT_CODE: 'TEST12345' }), 'TEST12345');

  const marked = buildCapiPayload({
    eventId: EVENT,
    eventTime: 1700000000,
    eventSourceUrl: 'https://app-shahobidin-4.vercel.app/register',
    plan: 'pro',
    testEventCode: 'TEST12345',
  });
  assert.equal(marked.test_event_code, 'TEST12345');
  assert.deepEqual(forbiddenPiiKeys(marked), []);

  const plain = buildCapiPayload({
    eventId: EVENT,
    eventTime: 1700000000,
    eventSourceUrl: 'https://app-shahobidin-4.vercel.app/register',
    testEventCode: '',
  });
  assert.equal(Object.hasOwn(plain, 'test_event_code'), false);

  const fetches = [];
  const fetchImpl = async (_url, init) => {
    fetches.push(JSON.parse(init.body));
    return { ok: true };
  };
  const eventId = '22222222-2222-4222-8222-222222222222';
  const res = mockRes();
  await handleCompleteRegistration(mockReq({
    event_name: 'CompleteRegistration',
    event_id: eventId,
    test_event_code: 'TEST99999',
    email: 'owner@clinic.test',
  }), res, {
    env: { META_PIXEL_ID: PIXEL, META_CAPI_ACCESS_TOKEN: 'server-token', META_TEST_EVENT_CODE: 'TEST12345' },
    fetch: fetchImpl,
    limit: 20,
  });
  assert.equal(res.statusCode, 204);
  assert.equal(fetches[0].test_event_code, 'TEST12345');
  assert.equal(JSON.stringify(fetches[0]).includes('TEST99999'), false);
  assert.equal(JSON.stringify(fetches[0]).includes('owner@clinic.test'), false);
  assert.deepEqual(forbiddenPiiKeys(fetches[0]), []);
});
