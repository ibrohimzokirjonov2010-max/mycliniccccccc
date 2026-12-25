import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import uz from '../i18n/translations/uz.json' with { type: 'json' };
import ru from '../i18n/translations/ru.json' with { type: 'json' };
import en from '../i18n/translations/en.json' with { type: 'json' };
import { lookupTranslation } from '../i18n/lookup.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

const FORBIDDEN = [
  'Test Bildirishnoma',
  'Bu namunaviy eslatma',
  'dokinga',
];

test('settings test notification uses EvroDent title and short reminder body', () => {
  const mobile = read('../pages/MobileSettings.jsx');
  const desktop = read('../pages/Settings.jsx');

  for (const source of [mobile, desktop]) {
    for (const phrase of FORBIDDEN) {
      assert.equal(source.includes(phrase), false, phrase);
    }
    assert.match(source, /t\('settings\.testNotificationTitle'/);
    assert.match(source, /t\('settings\.testNotificationBody'/);
  }

  assert.equal(lookupTranslation(uz, 'settings.testNotificationTitle'), 'EvroDent');
  assert.equal(lookupTranslation(ru, 'settings.testNotificationTitle'), 'EvroDent');
  assert.equal(lookupTranslation(en, 'settings.testNotificationTitle'), 'EvroDent');
  assert.equal(
    lookupTranslation(uz, 'settings.testNotificationBody'),
    'Qabulga 20 daqiqa qolganda eslatma keladi.',
  );
  assert.equal(
    lookupTranslation(ru, 'settings.testNotificationBody'),
    'За 20 минут до приёма придёт напоминание.',
  );
});

test('real appointment reminder titles stay appointment copy, not Test', () => {
  const appointment = read('../components/notifications/AppointmentAlerter.jsx');
  const globalAlerter = read('../components/notifications/GlobalAlerter.jsx');
  assert.match(appointment, /Qabul yaqinlashmoqda!|remaining\.ui\.apptSoonTitle/);
  assert.match(globalAlerter, /Qabul yaqinlashmoqda!|remaining\.ui\.apptSoonTitle/);
  assert.match(lookupTranslation(uz, 'remaining.ui.apptSoonTitle'), /Qabul yaqinlashmoqda!/);
  assert.doesNotMatch(appointment, /Test Bildirishnoma/);
  assert.doesNotMatch(globalAlerter, /Test Bildirishnoma/);
});
