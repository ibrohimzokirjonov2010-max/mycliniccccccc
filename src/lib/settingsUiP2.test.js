import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildClinicTimeSlots, resolveClinicHours } from './clinicHours.js';
import { isPublicPagePublished, publicPageHoursForSave } from './publicPageStatus.js';
import { parsePublicWorkingHours, scheduleFromClinic } from './publicWorkingHours.js';
import { firstSettingsTab, SETTINGS_TAB_ORDER, visibleSettingsTabs } from './settingsTabs.js';
import { websiteIntegrationStatus } from './websiteIntegrationStatus.js';
import { UZ_WEEKDAY_SHORT_MONDAY_FIRST, UZ_WEEKDAY_SHORT_SUNDAY_FIRST, uzWeekdayShort } from './weekdayLabels.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('settings opens on clinic info and keeps logout out of the tab list', () => {
  assert.equal(firstSettingsTab(true), 'general');
  assert.equal(firstSettingsTab(false), 'profile');
  assert.deepEqual(visibleSettingsTabs({ isAdmin: true, manageSubscription: true }), [
    'general',
    'profile',
    'staff',
    'public-page',
    'notifications',
    'website-integration',
    'branches',
    'obuna',
    'language',
  ]);
  assert.equal(SETTINGS_TAB_ORDER.includes('logout'), false);
  const settings = read('../pages/Settings.jsx');
  assert.match(settings, /ClinicWorkDaysSelector/);
  assert.match(settings, /workingHoursForClinicSave/);
  assert.match(settings, /firstSettingsTab\(isAdmin\)/);
  assert.match(settings, /data-testid="settings-logout"/);
  assert.doesNotMatch(settings, /value="logout"/);
  assert.match(settings, /window\.location\.replace\('\/login'\)/);
});

test('a new clinic website tab stays disconnected until a real connection exists', () => {
  const fresh = websiteIntegrationStatus({ activity: { bookings: 0, leadCount: 0, logs: [] } });
  assert.equal(fresh.connected, false);
  assert.equal(fresh.badge, 'ULANMAGAN');
  const live = websiteIntegrationStatus({ activity: { bookings: 1, leadCount: 0 } });
  assert.equal(live.connected, true);
  assert.equal(live.badge, 'ULANDI');
  const panel = read('../components/settings/WebsiteIntegrationSettings.jsx');
  assert.match(panel, /websiteIntegrationStatus/);
  assert.doesNotMatch(panel, /ULANDI \(200 OK\)/);
});

test('clinic page first save keeps Du–Ju / Du–Sha and treats a missing flag as open', () => {
  assert.equal(isPublicPagePublished(undefined), true);
  assert.equal(isPublicPagePublished(null), true);
  assert.equal(isPublicPagePublished(false), false);
  const objectHours = {
    1: { active: true, start: '08:00', end: '19:00' },
    2: { active: true, start: '08:00', end: '19:00' },
    3: { active: true, start: '08:00', end: '19:00' },
    4: { active: true, start: '08:00', end: '19:00' },
    5: { active: true, start: '08:00', end: '19:00' },
    6: { active: false, start: '09:00', end: '15:00' },
    0: { active: false, start: '09:00', end: '15:00' },
  };
  const parsed = parsePublicWorkingHours(objectHours);
  assert.deepEqual(parsed.days, [1, 2, 3, 4, 5]);
  const saved = publicPageHoursForSave({
    workingDays: [],
    openTime: '',
    closeTime: '',
    legacyHoursText: '[object Object]',
    clinic: { working_hours: objectHours, calendar_start_hour: 8, calendar_end_hour: 19 },
  });
  assert.equal(saved.working_hours, 'Du–Ju: 08:00–19:00');
  assert.deepEqual(saved.days, [1, 2, 3, 4, 5]);
  const defaults = publicPageHoursForSave({
    workingDays: [1, 2, 3, 4, 5, 6],
    openTime: '09:00',
    closeTime: '18:00',
    clinic: { working_hours: '' },
  });
  assert.equal(defaults.working_hours, 'Du–Sha: 09:00–18:00');
  const page = read('../components/settings/PublicPageSettings.jsx');
  assert.match(page, /isPublicPagePublished/);
  assert.match(page, /publicPageHoursForSave/);
  const mobilePage = read('../pages/PublicClinicPage.jsx');
  assert.match(mobilePage, /wrap-words/);
  assert.doesNotMatch(mobilePage, /Manzil[\s\S]{0,180}truncate/);
});

test('mobile calendar hours follow the clinic window used on desktop', () => {
  const hours = resolveClinicHours({ calendar_start_hour: 8, calendar_end_hour: 19 });
  assert.deepEqual(hours, { start: 8, end: 19, days: [1, 2, 3, 4, 5, 6], label: 'Du–Sha: 08:00–19:00', source: 'calendar' });
  assert.deepEqual(buildClinicTimeSlots(8, 19), [
    '08:00', '09:00', '10:00', '11:00', '12:00', '13:00',
    '14:00', '15:00', '16:00', '17:00', '18:00',
  ]);
  const mobile = read('../pages/MobileAppointmentsV2.jsx');
  assert.match(mobile, /buildClinicTimeSlots/);
  assert.match(mobile, /useClinic/);
  assert.doesNotMatch(mobile, /for \(let h = 9; h <= 23; h\+\+\)/);
});

test('Thursday is Pa on desktop and mobile weekday strips', () => {
  assert.deepEqual(UZ_WEEKDAY_SHORT_MONDAY_FIRST, ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya']);
  assert.equal(UZ_WEEKDAY_SHORT_SUNDAY_FIRST[4], 'Pa');
  assert.equal(uzWeekdayShort(new Date('2026-12-24T12:00:00')), 'Pa');
  const mobile = read('../pages/MobileAppointmentsV2.jsx');
  assert.match(mobile, /weekdayShortSundayFirst/);
  assert.doesNotMatch(mobile, /'Pay'/);
  const uz = JSON.parse(read('../i18n/translations/uz.json'));
  assert.deepEqual(uz.common.days, UZ_WEEKDAY_SHORT_MONDAY_FIRST);
});
