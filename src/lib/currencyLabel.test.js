import assert from 'node:assert/strict';
import test from 'node:test';
import { collapseCurrencySuffix, formatClinicMoney, hasDuplicatedCurrencySuffix } from './currencyLabel.js';

test('currency suffix is never duplicated', () => {
  assert.equal(collapseCurrencySuffix("so'm"), "so'm");
  assert.equal(collapseCurrencySuffix("so'muzs"), "so'm");
  assert.equal(collapseCurrencySuffix("so'm uzs"), "so'm");
  assert.equal(collapseCurrencySuffix('сумuzs'), "so'm");
  assert.equal(collapseCurrencySuffix('uzs'), 'UZS');
  assert.equal(collapseCurrencySuffix('UZS'), 'UZS');
  assert.equal(collapseCurrencySuffix('сум'), 'сум');
  assert.equal(formatClinicMoney(1500000), "1 500 000 so'm");
  assert.equal(formatClinicMoney(0, "so'muzs"), "0 so'm");
  assert.equal(formatClinicMoney(2500, 'сум'), '2 500 сум');
  assert.equal(hasDuplicatedCurrencySuffix("1 500 000 so'muzs"), true);
  assert.equal(hasDuplicatedCurrencySuffix(formatClinicMoney(1500000, "so'muzs")), false);
});
