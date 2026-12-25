import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cardNumberError,
  doctorErrors,
  expiryError,
  loginErrors,
  luhnOk,
  ownerErrors,
  passwordError,
  passwordRules,
  phoneDigits,
  smsError,
  usernameError,
} from './validate.js';
import { showSignupV3, signupV3PreviewEnabled } from '../config/signupV3.js';

test('owner and doctor forms follow the v3 field rules', () => {
  assert.equal(phoneDigits('90 123 45 67'), '901234567');
  assert.equal(usernameError('dilshod.k'), '');
  assert.equal(usernameError('ab'), 'Login 3–30 belgi: a–z, 0–9, . va _');
  assert.equal(passwordError('abcdefgh'), 'Kamida 1 ta raqam');
  assert.equal(passwordError('abcdefg1'), '');
  assert.deepEqual(passwordRules('abcdefg1'), { length: true, digit: true });
  assert.deepEqual(passwordRules('short'), { length: false, digit: false });

  const owner = ownerErrors({
    clinicName: 'A', name: 'A', phone: '90', username: 'dilshod.k', password: 'secret1', consent: false, city: 'Samarqand',
  });
  assert.ok(owner.clinicName);
  assert.ok(owner.name);
  assert.ok(owner.phone);
  assert.equal(owner.username, undefined);
  assert.equal(owner.consent, 'Davom etish uchun rozilik kerak');
  const google = ownerErrors({
    clinicName: 'EvroDent', name: 'Malika Karimova', phone: '901234567', username: '', password: '', consent: true,
  }, { google: true });
  assert.deepEqual(google, {});

  const doctor = doctorErrors({
    clinicId: '', name: 'Aziza Rahimova', phone: '901234567', specialty: 'boshqa', specialtyOther: '', username: 'aziza.r', password: 'secret1',
  });
  assert.ok(doctor.clinicId);
  assert.ok(doctor.specialtyOther);
  assert.deepEqual(loginErrors({ clinicId: '', username: '', password: '' }).clinicId, 'Klinika ID, login yoki parol noto‘g‘ri');
});

test('card number, expiry and sms match the in-app card form', () => {
  assert.equal(cardNumberError('1234'), 'Karta raqami 16 ta raqam');
  assert.equal(cardNumberError('4111111111111111'), 'Uzcard yoki Humo kartasi');
  const humo = '986012341234123';
  const valid = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${humo}${n}`).find(luhnOk);
  assert.equal(cardNumberError(valid), '');
  assert.equal(expiryError('13/30'), 'Muddat OO/YY');
  assert.equal(expiryError('01/20', new Date('2026-06-01T00:00:00Z')), 'Karta muddati o‘tgan');
  assert.equal(expiryError('12/30', new Date('2026-06-01T00:00:00Z')), '');
  assert.equal(smsError('12345'), '6 xonali kod');
  assert.equal(smsError('123456'), '');
});

test('?v3=1 opens the flow only outside production', () => {
  assert.equal(showSignupV3({ flag: true, preview: false, search: '' }), true);
  assert.equal(showSignupV3({ flag: false, preview: true, search: 'v3=1' }), true);
  assert.equal(showSignupV3({ flag: false, preview: true, search: '' }), false);
  assert.equal(showSignupV3({ flag: false, preview: false, search: 'v3=1' }), false);
});

test('the v3 preview route is on for Preview builds and off for production', () => {
  assert.equal(signupV3PreviewEnabled({ VITE_VERCEL_ENV: 'production', VITE_SIGNUP_V3_PREVIEW: '1' }), false);
  assert.equal(signupV3PreviewEnabled({ VITE_VERCEL_ENV: 'preview', VITE_SIGNUP_V3_PREVIEW: '' }), true);
  assert.equal(signupV3PreviewEnabled({ VITE_VERCEL_ENV: '', VITE_SIGNUP_V3_PREVIEW: '1' }), true);
  assert.equal(signupV3PreviewEnabled({ VITE_VERCEL_ENV: '', VITE_SIGNUP_V3_PREVIEW: '' }), false);
});

test('legacy login and register stay outside the v3 module', async () => {
  const fs = await import('node:fs');
  const login = fs.readFileSync(new URL('../pages/Login.jsx', import.meta.url), 'utf8');
  const register = fs.readFileSync(new URL('../pages/Register.jsx', import.meta.url), 'utf8');
  assert.equal(login.includes('signup-v3'), false);
  assert.equal(register.includes('signup-v3'), false);
  assert.match(login, /login\.clinicOwner/);
  assert.match(register, /handleAdminRegister/);
});
