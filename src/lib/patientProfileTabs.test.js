import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  resolveDesktopPatientTab,
  resolveMobilePatientTab,
} from './patientProfileTabs.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('removed rentgen and rozilik tabs fall back to the default patient tab', () => {
  for (const tab of ['xray', 'rentgen', 'consent', 'rozilik', 'XRAY', 'Consent']) {
    assert.equal(resolveMobilePatientTab(tab), 'main', tab);
    assert.equal(resolveDesktopPatientTab(tab), 'info', tab);
  }
  assert.equal(resolveDesktopPatientTab('photos'), 'info');
  assert.equal(resolveDesktopPatientTab('xrays'), 'info');
  assert.equal(resolveMobilePatientTab(''), 'main');
  assert.equal(resolveDesktopPatientTab(''), 'info');
  assert.equal(resolveMobilePatientTab('unknown'), 'main');
});

test('remaining patient detail tabs still resolve', () => {
  assert.equal(resolveMobilePatientTab('main'), 'main');
  assert.equal(resolveMobilePatientTab('plan'), 'plan');
  assert.equal(resolveMobilePatientTab('tarix'), 'tarix');
  assert.equal(resolveMobilePatientTab('payments'), 'payments');
  assert.equal(resolveMobilePatientTab('implant'), 'implant');

  assert.equal(resolveDesktopPatientTab('info'), 'info');
  assert.equal(resolveDesktopPatientTab('treatments'), 'treatments');
  assert.equal(resolveDesktopPatientTab('appointments'), 'appointments');
  assert.equal(resolveDesktopPatientTab('payments'), 'payments');
  assert.equal(resolveDesktopPatientTab('notes'), 'notes');
  assert.equal(resolveDesktopPatientTab('implants'), 'implants');
});

test('patient detail tab lists exclude Rentgen and Rozilik', () => {
  const mobile = read('../pages/MobilePatientProfile.jsx');
  const desktop = read('../pages/PatientProfile.jsx');

  const mobileTabs = mobile.slice(
    mobile.indexOf('const tabs = useMemo'),
    mobile.indexOf(']), [t, canImplants]);') + ']), [t, canImplants]);'.length,
  );
  assert.match(mobileTabs, /id: 'main'/);
  assert.match(mobileTabs, /id: 'plan'/);
  assert.match(mobileTabs, /id: 'tarix'/);
  assert.match(mobileTabs, /id: 'payments'/);
  assert.match(mobileTabs, /id: 'implant'/);
  assert.doesNotMatch(mobileTabs, /Rentgen/);
  assert.doesNotMatch(mobileTabs, /Rozilik/);
  assert.doesNotMatch(mobileTabs, /id: 'xray'/);
  assert.doesNotMatch(mobileTabs, /id: 'consent'/);
  assert.match(mobile, /resolveMobilePatientTab\(rawTab\)/);
  assert.doesNotMatch(mobile, /activeTab === 'xray'/);
  assert.doesNotMatch(mobile, /activeTab === 'consent'/);
  assert.doesNotMatch(mobile, /<PatientXrays /);
  assert.doesNotMatch(mobile, /<PatientConsentPanel /);

  const desktopTabs = desktop.slice(
    desktop.indexOf("{ id: 'info',         label: \"Tish kartasi\""),
    desktop.indexOf('].map(tabItem => {'),
  );
  assert.match(desktopTabs, /id: 'info'/);
  assert.match(desktopTabs, /id: 'treatments'/);
  assert.match(desktopTabs, /id: 'appointments'/);
  assert.match(desktopTabs, /id: 'payments'/);
  assert.match(desktopTabs, /id: 'notes'/);
  assert.doesNotMatch(desktopTabs, /Rozilik/);
  assert.doesNotMatch(desktopTabs, /Rentgen/);
  assert.doesNotMatch(desktopTabs, /id: 'consent'/);
  assert.doesNotMatch(desktopTabs, /id: 'photos'/);
  assert.match(desktop, /resolveDesktopPatientTab\(rawTab\)/);
  assert.doesNotMatch(desktop, /activeTab === 'consent'/);
  assert.doesNotMatch(desktop, /activeTab === 'photos'/);
  assert.doesNotMatch(desktop, /activeTab === 'xrays'/);
  assert.doesNotMatch(desktop, /<PatientConsentPanel /);
  assert.doesNotMatch(desktop, /<ExcelPhotosView/);
  assert.doesNotMatch(desktop, /<PatientXraysOdontogram /);
});
