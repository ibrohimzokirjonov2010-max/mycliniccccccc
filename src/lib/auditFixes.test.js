import assert from 'node:assert/strict';
import test from 'node:test';
import { bookingTimeWarning, canBookSlot, parseWorkingHours, scheduleSlotKind } from './bookingHours.js';
import { dentitionSwitchSelection, dentitionToothWarning, toothFitsDentition } from './dentitionGuard.js';
import { canDeleteLead } from './leadAccess.js';
import { leadPhoneError, maskLeadPhone, normalizeLeadPhone } from './leadPhone.js';
import { listSurface } from './listSurface.js';
import { normalizeCategoryInput, normalizeCategoryName, planDraftError } from './planDraft.js';
import { LOGIN_PLACEHOLDER, loginAvailabilityMessage, registerFieldErrors } from './registerStep.js';
import { roleSessionKey, shouldResetRoleFilters } from './roleFilters.js';
import { firstSettingsTab } from './settingsTabs.js';
import { LIKELY_APP_ROUTES } from './routeWarmup.js';

const weekday = {
  1: { active: true, start: '09:00', end: '18:00' },
  2: { active: true, start: '09:00', end: '18:00' },
  3: { active: true, start: '09:00', end: '18:00' },
  4: { active: true, start: '09:00', end: '18:00' },
  5: { active: true, start: '09:00', end: '18:00' },
  6: { active: false, start: '09:00', end: '15:00' },
  0: { active: false, start: '09:00', end: '15:00' },
};

test('switching to primary teeth drops permanent tooth 16', () => {
  assert.equal(toothFitsDentition(16, 'child'), false);
  assert.equal(toothFitsDentition(55, 'child'), true);
  const next = dentitionSwitchSelection([16, 55], 16, 'child');
  assert.equal(next.active, null);
  assert.deepEqual(next.selected, [55]);
  assert.equal(next.dropped, true);
  assert.match(dentitionToothWarning(16, 'child'), /Sut tishlari/);
  assert.equal(dentitionToothWarning(55, 'child'), '');
});

test('saturday 12.12.2026 and 19:00 are outside a Mon–Fri 09:00–18:00 schedule, including JSON strings', () => {
  const stored = JSON.stringify(weekday);
  assert.equal(scheduleSlotKind(stored, '2026-12-12', '12:00'), 'off');
  assert.equal(scheduleSlotKind(parseWorkingHours(stored), '2026-12-07', '19:00'), 'outside');
  assert.match(bookingTimeWarning(stored, '2026-12-12', '12:00'), /dam/);
  assert.match(bookingTimeWarning(weekday, '2026-12-07', '19:00'), /Ish vaqti/);
  const blocked = canBookSlot({ workingHours: weekday, date: '2026-12-07', time: '19:00', isManager: false });
  assert.equal(blocked.ok, false);
  const override = canBookSlot({ workingHours: weekday, date: '2026-12-07', time: '19:00', isManager: true, override: true });
  assert.equal(override.ok, true);
  assert.equal(override.override, true);
  assert.equal(canBookSlot({ workingHours: weekday, date: '2026-12-07', time: '10:00' }).ok, true);
  // Date-only rows are midnight UTC. 02:00 stays Friday, not 05:00 and not Thursday.
  assert.equal(scheduleSlotKind(weekday, '2026-12-11T00:00:00.000Z', '02:00'), 'outside');
  assert.equal(scheduleSlotKind(weekday, '2026-12-11T00:00:00.000Z', '10:00'), 'ok');
  // 21:00 UTC Friday is 02:00 Saturday in Tashkent, a day off.
  assert.equal(scheduleSlotKind(weekday, '2026-12-11T21:00:00.000Z', '02:00'), 'off');
  assert.equal(scheduleSlotKind(weekday, '2026-12-11T21:00:00.000Z', ''), 'off');
});

test('lead phones reject abc and 12, keep +998 as the default, and allow E.164', () => {
  assert.match(leadPhoneError('abc'), /raqam/);
  assert.match(leadPhoneError('12'), /\+998/);
  assert.equal(leadPhoneError('+998 90 123 45 67'), '');
  assert.equal(leadPhoneError('+1 202 555 0123'), '');
  assert.equal(leadPhoneError('+442079460958'), '');
  assert.match(leadPhoneError('0123456789'), /\+998/);
  assert.equal(maskLeadPhone(''), '+998 ');
  assert.equal(maskLeadPhone('901234567'), '+998 90 123 45 67');
  assert.equal(maskLeadPhone('+'), '+');
  assert.equal(maskLeadPhone('+12025550123'), '+12025550123');
  assert.equal(normalizeLeadPhone('998901234567'), '+998 90 123 45 67');
  assert.equal(normalizeLeadPhone('+1 202 555 0123'), '+12025550123');
  assert.equal(normalizeLeadPhone('abc'), '');
  assert.equal(normalizeLeadPhone('12'), '');
});

test('only owner and admin can delete a lead', () => {
  assert.equal(canDeleteLead({ role: 'doctor' }), false);
  assert.equal(canDeleteLead({ role: 'receptionist' }), false);
  assert.equal(canDeleteLead({ role: 'admin' }), true);
  assert.equal(canDeleteLead({ role: 'owner' }), true);
});

test('registration step 1 flags empty fields and a taken login without naming a user', () => {
  const errors = registerFieldErrors({ clinicName: '', username: '', password: '', phone: '' });
  assert.ok(errors.clinicName);
  assert.ok(errors.username);
  assert.ok(errors.password);
  assert.ok(errors.phone);
  assert.equal(registerFieldErrors({ clinicName: 'Grand', username: 'dr_aziz', password: 'secret12', phone: '+998901112233' }).username, undefined);
  assert.equal(loginAvailabilityMessage(false), 'Bu login band');
  assert.equal(LOGIN_PLACEHOLDER.includes('admin'), false);
  assert.match(LOGIN_PLACEHOLDER, /dr_aziz/);
});

test('a doctor filter does not survive a switch to the owner session', () => {
  const doctor = roleSessionKey({ id: 'u1', role: 'doctor' });
  const owner = roleSessionKey({ id: 'u2', role: 'owner' });
  assert.equal(shouldResetRoleFilters(doctor, owner), true);
  assert.equal(shouldResetRoleFilters(owner, owner), false);
  assert.equal(shouldResetRoleFilters('', owner), false);
});

test('a list stays in loading until the first rows arrive', () => {
  assert.equal(listSurface({ loading: true, count: 0 }), 'loading');
  assert.equal(listSurface({ loading: false, count: 0 }), 'empty');
  assert.equal(listSurface({ loading: false, count: 3 }), 'ready');
});

test('a plan with no services or a zero price cannot be saved, and category input collapses spaces', () => {
  assert.match(planDraftError([], 0), /xizmat/);
  assert.match(planDraftError([{ service_name: 'Plomba' }], 0), /0/);
  assert.equal(planDraftError([{ service_name: 'Plomba', price: 10000 }], 10000), '');
  assert.equal(normalizeCategoryInput('  Ortodontiya   bolalar'), 'Ortodontiya bolalar');
  assert.equal(normalizeCategoryName('  GNATOLOGIYA  '), 'GNATOLOGIYA');
});

test('settings opens on the first tab, and heavy routes are in the idle warmup list', () => {
  assert.equal(firstSettingsTab(true), 'website-integration');
  assert.equal(firstSettingsTab(false), 'profile');
  for (const path of ['/payments', '/staff', '/reports', '/appointments', '/treatment-plans']) {
    assert.ok(LIKELY_APP_ROUTES.includes(path));
  }
});
