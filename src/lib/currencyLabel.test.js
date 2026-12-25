import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { collapseCurrencySuffix, currencySuffix, formatClinicMoney, hasDuplicatedCurrencySuffix } from './currencyLabel.js';

function withLanguage(language, run) {
  const previous = globalThis.localStorage;
  const store = new Map([['app_language', language]]);
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  try {
    run();
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
}

test('currency suffix is never duplicated', () => {
  assert.equal(collapseCurrencySuffix("so'm"), "so'm");
  assert.equal(collapseCurrencySuffix("so'muzs"), "so'm");
  assert.equal(collapseCurrencySuffix("so'm uzs"), "so'm");
  assert.equal(collapseCurrencySuffix('сумuzs'), "so'm");
  assert.equal(collapseCurrencySuffix('uzs'), "so'm");
  assert.equal(collapseCurrencySuffix('UZS'), "so'm");
  assert.equal(collapseCurrencySuffix('сум'), 'сум');
  assert.equal(formatClinicMoney(1500000), "1 500 000 so'm");
  assert.equal(formatClinicMoney(0, "so'muzs"), "0 so'm");
  assert.equal(formatClinicMoney(2500, 'сум'), '2 500 сум');
  assert.equal(hasDuplicatedCurrencySuffix("1 500 000 so'muzs"), true);
  assert.equal(hasDuplicatedCurrencySuffix(formatClinicMoney(1500000, "so'muzs")), false);
});

test('money suffix follows the live UI language', () => {
  assert.equal(currencySuffix('uz'), "so'm");
  assert.equal(currencySuffix('ru'), 'сум');
  assert.equal(currencySuffix('en'), 'UZS');

  withLanguage('uz', () => {
    assert.equal(currencySuffix(), "so'm");
    assert.equal(collapseCurrencySuffix('uzs'), "so'm");
    assert.equal(formatClinicMoney(1500000), "1 500 000 so'm");
    assert.equal(formatClinicMoney(1500000, 'uzs'), "1 500 000 so'm");
  });
  withLanguage('ru', () => {
    assert.equal(currencySuffix(), 'сум');
    assert.equal(collapseCurrencySuffix("so'm"), 'сум');
    assert.equal(collapseCurrencySuffix('uzs'), 'сум');
    assert.equal(formatClinicMoney(1500000), '1 500 000 сум');
    assert.equal(formatClinicMoney(2500), '2 500 сум');
  });
  withLanguage('en', () => {
    assert.equal(currencySuffix(), 'UZS');
    assert.equal(collapseCurrencySuffix("so'm"), 'UZS');
    assert.equal(collapseCurrencySuffix('сум'), 'UZS');
    assert.equal(formatClinicMoney(1500000), '1 500 000 UZS');
    assert.equal(formatClinicMoney(2500, "so'm"), '2 500 UZS');
  });
});

test('receipts, invoices, payroll, and dashboard keep the shared money formatter', () => {
  const files = [
    '../components/patients/NewPatientReceipt.jsx',
    '../components/treatments/TreatmentPlanInvoice.jsx',
    '../pages/Payroll.jsx',
    '../pages/MobilePayroll.jsx',
    '../pages/Dashboard.jsx',
    '../pages/MobileDashboard.jsx',
  ];
  const utils = readFileSync(new URL('./utils.js', import.meta.url), 'utf8');
  assert.match(utils, /return formatClinicMoney\(amount, currency\);/);
  for (const file of files) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.match(source, /formatCurrency\(/);
  }
});
