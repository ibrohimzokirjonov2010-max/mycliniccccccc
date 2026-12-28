import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

test('Bemorlar directory uses EvroDent teal chrome and omits the stats strip', () => {
  const desktop = read('../pages/Patients.jsx');
  const mobile = read('../pages/MobilePatientsV2.jsx');
  const chrome = read('../components/patients/PatientsDirectoryChrome.jsx');
  const card = read('../components/patients/PatientDirectoryCard.jsx');
  const css = read('../components/patients/patientsDirectory.css');

  for (const source of [desktop, mobile]) {
    assert.match(source, /PatientsDirectoryChrome/);
    assert.match(source, /PatientDirectoryCard/);
    assert.match(source, /HeaderAction/);
    assert.match(source, /patients\.addNew/);
    assert.doesNotMatch(source, /patients\.totalPatients/);
    assert.doesNotMatch(source, /Jami bemor/);
    assert.doesNotMatch(source, /#7C3AED|#8B5CF6|#A855F7|purple|violet/i);
  }

  assert.match(chrome, /patients\.listManageSubtitle/);
  assert.match(chrome, /patients\.allWithCount/);
  assert.match(chrome, /patients\.filterPill/);
  assert.match(chrome, /#0E7A8A/);
  assert.match(css, /#1499ad/);
  assert.match(css, /#eaf7f9/);
  assert.doesNotMatch(css, /#7C3AED|#8B5CF6|purple|violet/i);
  assert.match(card, /patients\.lastVisit/);
  assert.match(mobile, /formatPatientListDebt/);
  assert.match(desktop, /formatPatientListDebt/);
  assert.match(desktop, /ledgerDebtByPatient/);
  assert.match(mobile, /ledgerDebtByPatient/);
});
