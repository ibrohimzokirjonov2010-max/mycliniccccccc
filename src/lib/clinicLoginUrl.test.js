import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  PRODUCTION_CLINIC_LOGIN_URL,
  clinicStaffLoginUrl,
  doctorCredentialsClipboardText,
} from './clinicLoginUrl.js';
import { nextPhoneInputValue } from './phoneInput.js';

test('browser origin becomes a /login URL and missing origin falls back to production', () => {
  assert.equal(clinicStaffLoginUrl({ origin: 'https://evrodent.uz' }), 'https://evrodent.uz/login');
  assert.equal(clinicStaffLoginUrl({ origin: 'https://app-shahobidin-4.vercel.app/' }), 'https://app-shahobidin-4.vercel.app/login');
  assert.equal(clinicStaffLoginUrl(null), PRODUCTION_CLINIC_LOGIN_URL);
  assert.equal(clinicStaffLoginUrl({}), PRODUCTION_CLINIC_LOGIN_URL);
  assert.equal(PRODUCTION_CLINIC_LOGIN_URL, 'https://evrodent.uz/login');
});

test('localhost still yields a clean copyable production login URL', () => {
  assert.equal(clinicStaffLoginUrl({ origin: 'http://localhost:5173' }), PRODUCTION_CLINIC_LOGIN_URL);
  assert.equal(clinicStaffLoginUrl({ origin: 'http://127.0.0.1:4173' }), PRODUCTION_CLINIC_LOGIN_URL);
});

test('copied doctor credentials include login URL, clinic ID, username, and password', () => {
  const text = doctorCredentialsClipboardText({
    clinicId: 'smile-dent',
    username: 'dr_4747',
    password: '42670277',
    loginUrl: 'https://evrodent.uz/login',
  });
  assert.equal(
    text,
    'Kirish havolasi: https://evrodent.uz/login\nKlinika ID: smile-dent\nLogin: dr_4747\nParol: 42670277',
  );
  assert.match(text, /Kirish havolasi:/);
  assert.match(text, /Klinika ID: smile-dent/);
  assert.match(text, /Login: dr_4747/);
  assert.match(text, /Parol: 42670277/);
});

test('doctor add phone typing formats as +998 XX XXX XX XX and backspace clears without sticking', () => {
  let value = '';
  for (const ch of '901234567') {
    const next = `${value}${ch}`;
    value = nextPhoneInputValue(value, next, next.length, 'insertText').value;
  }
  assert.equal(value, '+998 90 123 45 67');

  const steps = [];
  for (let i = 0; i < 20 && value; i += 1) {
    value = nextPhoneInputValue(value, value.slice(0, -1), value.length - 1, 'deleteContentBackward').value;
    steps.push(value);
  }
  assert.deepEqual(steps, [
    '+998 90 123 45 6',
    '+998 90 123 45',
    '+998 90 123 4',
    '+998 90 123',
    '+998 90 12',
    '+998 90 1',
    '+998 90',
    '+998 9',
    '+998 ',
    '',
  ]);
});

test('Yangi Shifokor modal uses the Uzbek phone mask and credentials modal shows the login URL', () => {
  const mobile = readFileSync(new URL('../pages/MobilePayroll.jsx', import.meta.url), 'utf8');
  const desktop = readFileSync(new URL('../pages/Payroll.jsx', import.meta.url), 'utf8');
  const staff = readFileSync(new URL('../pages/Staff.jsx', import.meta.url), 'utf8');

  for (const src of [mobile, desktop]) {
    assert.match(src, /readPhoneMaskChange\(newDoctorForm\.phone/);
    assert.match(src, /applyPhoneMask\(newDoctorForm\.phone/);
    assert.match(src, /clinicStaffLoginUrl/);
    assert.match(src, /doctorCredentialsClipboardText/);
    assert.match(src, /copyTextSafe/);
    assert.match(src, /clinicId: credentialsModal/);
    assert.match(src, /payroll\.loginUrl|login\.clinicId/);
    assert.match(src, /login\.clinicId|payroll\.clinicId/);
    assert.doesNotMatch(src, /phone: e\.target\.value/);
    assert.doesNotMatch(src, /Login: \$\{credentialsModal/);
    assert.doesNotMatch(src, /navigator\.clipboard\.writeText/);
  }

  assert.match(mobile, /payroll\.addDoctorTitle/);
  assert.match(mobile, /payroll\.created/);
  assert.match(mobile, /credentialsModal\.clinicId/);
  assert.match(staff, /readPhoneMaskChange\(editStaffForm\.phone/);
  assert.match(staff, /clinicStaffLoginUrl/);
  assert.match(staff, /staff\.crmLoginUrl/);
  assert.match(staff, /settings\.integration\.status\.clinicId/);
  assert.doesNotMatch(mobile, /editForm\.phone/);
});
