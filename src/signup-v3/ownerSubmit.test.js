import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const screen = readFileSync(new URL('./screens.jsx', import.meta.url), 'utf8');
const flow = readFileSync(new URL('./SignupV3Flow.jsx', import.meta.url), 'utf8');
const mockup = readFileSync(new URL('./ev3-mockup.css', import.meta.url), 'utf8');
const register = readFileSync(new URL('../pages/Register.jsx', import.meta.url), 'utf8');

const ownerScreen = screen.slice(screen.indexOf('export function OwnerScreen'), screen.indexOf('export function DoctorScreen'));
const ownerFlow = flow.slice(flow.indexOf("screen === 'owner'"), flow.indexOf("screen === 'doctor'"));

test('owner signup shows a primary Ro\'yxatdan o\'tish submit on the form itself', () => {
  assert.match(ownerScreen, /<Primary type="submit" disabled=\{busy\}>\{busy \? t\('signup\.checking'\) : t\('signup\.register'\)\}<\/Primary>/);
  assert.equal(ownerScreen.includes('14 kun bepul boshlash'), false);
  assert.equal(ownerScreen.includes('ev3-dock'), false);
  assert.match(ownerScreen, /googleMode \? null/);
});

test('Google owner completion hides the duplicate Google button', () => {
  const googleBlock = ownerScreen.slice(ownerScreen.indexOf('googleMode ? null : ('));
  assert.match(ownerScreen, /\{googleMode \? null : \(\s*<>\s*<div className="ev3-or">\{t\('signup\.or'\)\}<\/div>/);
  assert.match(googleBlock, /GoogleFace/);
  assert.match(flow, /googleMode=\{!!googleProof\}/);
});

test('standard and Google owner signup create the clinic and open the CRM session', () => {
  assert.match(ownerFlow, /crmAuthApi\('google-complete'/);
  assert.match(ownerFlow, /city: owner\.city/);
  assert.match(ownerFlow, /finishLogin\(created\.data\)/);
  assert.match(ownerFlow, /crmAuthApi\('register'/);
  assert.match(ownerFlow, /crmAuthApi\('login'/);
  assert.match(ownerFlow, /finishLogin\(loginRes\.data\)/);
  assert.equal(ownerFlow.includes("setScreen('created')") && !ownerFlow.includes('if (mock)'), false);
  assert.equal(flow.includes('auto_charge_consent: true'), false);
});

test('mobile signup submit stays in the scrolling form instead of a clipped fixed dock', () => {
  assert.match(mockup, /@media \(max-width: 899px\)[\s\S]*\.ev3-dock \{[^}]*position:\s*static/s);
  assert.equal(/@media \(max-width: 899px\)[\s\S]*\.ev3-dock \{[^}]*position:\s*fixed/s.test(mockup), false);
});

test('legacy Register owner form still has a submit control', () => {
  assert.match(register, /<form onSubmit=\{handleAdminRegister\}/);
  assert.match(register, /handleSignupV3/);
  assert.match(register, /finishRegistration/);
});
