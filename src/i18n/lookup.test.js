import assert from 'node:assert/strict';
import test from 'node:test';
import uz from './translations/uz.json' with { type: 'json' };
import ru from './translations/ru.json' with { type: 'json' };
import en from './translations/en.json' with { type: 'json' };
import { lookupTranslation } from './lookup.js';

test('missing recall keys fall back instead of rendering the raw key', () => {
  const empty = {};
  assert.equal(lookupTranslation(empty, 'recall.makeCall', "Qo'ng'iroq qilish"), "Qo'ng'iroq qilish");
  assert.equal(lookupTranslation(empty, 'recall.sendSms'), 'recall.sendSms');
});

test('uzbek and russian no-show actions are real sentences', () => {
  for (const dict of [uz, ru, en]) {
    const call = lookupTranslation(dict, 'recall.makeCall');
    const sms = lookupTranslation(dict, 'recall.sendSms');
    assert.notEqual(call, 'recall.makeCall');
    assert.notEqual(sms, 'recall.sendSms');
    assert.equal(call.includes('.'), false);
  }
  assert.equal(lookupTranslation(uz, 'recall.makeCall'), "Qo'ng'iroq qilish");
  assert.equal(lookupTranslation(ru, 'recall.makeCall'), 'Позвонить');
  assert.equal(lookupTranslation(ru, 'settings.tabs.language'), 'Настройки языка');
});
