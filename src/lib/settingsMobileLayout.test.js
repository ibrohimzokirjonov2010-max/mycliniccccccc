import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('mobile settings keeps one clinic page entry and wrapping row copy', () => {
  const mobile = read('../pages/MobileSettings.jsx');
  assert.match(mobile, /settings\.clinicPage/);
  assert.match(mobile, /settings\.clinicPageHint/);
  assert.doesNotMatch(mobile, /Sahifani sozlash/);
  assert.match(mobile, /settings\.smsSettingsHint/);
  assert.doesNotMatch(mobile, /truncate">\{t\('settings\.smsSettingsHint'\)\}/);
  assert.match(mobile, /settings\.clinicSettingsHint/);
  assert.doesNotMatch(mobile, /truncate">\{t\('settings\.clinicSettingsHint'\)\}/);
  assert.match(mobile, /onClick=\{saveClinicSettings\}/);
  assert.match(mobile, /overflow-x-hidden/);
  assert.match(mobile, /navigate\('\/public-page'\)/);
  assert.match(mobile, /navigate\('\/sms-settings'\)/);
  assert.match(mobile, /saveClinicSettings/);
});

test('website integration stays square, wraps badges, and scrolls tabs on a phone', () => {
  const panel = read('../components/settings/WebsiteIntegrationSettings.jsx');
  assert.match(panel, /h-9 w-9 shrink-0/);
  assert.match(panel, /whitespace-nowrap/);
  assert.match(panel, /settings\.integration\.readyToConnect/);
  assert.match(panel, /overflow-x-auto/);
  assert.match(panel, /flex-nowrap/);
  assert.match(panel, /shrink-0/);
  assert.match(panel, /website-integration-tabs/);
  assert.match(panel, /openWebsite/);
  assert.match(panel, /w-full shrink-0/);
  assert.match(panel, /websiteIntegrationStatus/);
  assert.doesNotMatch(panel, /ULANDI \(200 OK\)/);
});

test('staff roles use stacked cards on a phone and keep the desktop table', () => {
  const panel = read('../components/settings/StaffRolesPanel.jsx');
  assert.match(panel, /staff-roles-cards/);
  assert.match(panel, /staff-roles-table/);
  assert.match(panel, /md:hidden/);
  assert.match(panel, /hidden overflow-x-auto md:block/);
  assert.match(panel, /page_access/);
  assert.match(panel, /delete rest.password/);
  const settings = read('../pages/Settings.jsx');
  assert.match(settings, /StaffRolesPanel/);
  const mobile = read('../pages/MobileSettings.jsx');
  assert.match(mobile, /StaffRolesPanel/);
  assert.match(mobile, /BranchSettings/);
  assert.match(mobile, /ClinicWorkDaysSelector/);
  assert.match(panel, /assistant/);
  assert.match(panel, /show_on_schedule/);
});
