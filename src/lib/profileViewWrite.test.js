import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

function source(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

function sliceBetween(text, start, end) {
  const from = text.indexOf(start);
  const to = text.indexOf(end, from + start.length);
  assert.ok(from >= 0, start);
  assert.ok(to > from, end);
  return text.slice(from, to);
}

test('opening a patient profile performs no Patient.update', () => {
  const desktop = source('../pages/PatientProfile.jsx');
  const mobile = source('../pages/MobilePatientProfile.jsx');
  const load = sliceBetween(desktop, 'const load = async', 'const getToothStatuses');
  assert.equal(load.includes('Patient.update'), false);
  assert.equal(load.includes('.update('), false);
  assert.equal(load.includes('.delete('), false);
  assert.equal(load.includes('.insert('), false);
  assert.equal(load.includes('.upsert('), false);
  assert.equal(desktop.includes('debt-sync-after-payments-loaded'), false);
  assert.equal(/useEffect\(\(\) => \{[\s\S]{0,500}Patient\.update/.test(desktop), false);

  const mobileLoad = sliceBetween(mobile, 'const load = useCallback', 'useEffect(() => { load(); }');
  assert.equal(mobileLoad.includes('Patient.update'), false);
  assert.equal(mobileLoad.includes('.update('), false);
  assert.equal(mobileLoad.includes('.delete('), false);
  assert.equal(mobileLoad.includes('.insert('), false);

  for (const file of ['../pages/Implants.jsx', '../pages/MobileImplants.jsx', '../pages/ImplantDetail.jsx']) {
    const page = source(file);
    assert.equal(page.includes('Patient.update'), false, file);
  }

  const payments = source('../pages/Payments.jsx');
  const dialogLoad = sliceBetween(payments, 'const loadDialogLedger', 'loadDialogLedger();');
  assert.equal(dialogLoad.includes('Patient.update'), false);
});
