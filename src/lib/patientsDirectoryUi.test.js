import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

test('desktop Bemorlar stays identical to origin/main', () => {
  const desktop = read('../pages/Patients.jsx');
  assert.match(desktop, /patients\.totalPatients/);
  assert.match(desktop, /<table /);
  assert.match(desktop, /HeaderAction/);
  assert.match(desktop, /patients\.addNew/);
  assert.match(desktop, /ledgerDebtByPatient/);
  assert.doesNotMatch(desktop, /PatientsDirectoryChrome/);
  assert.doesNotMatch(desktop, /PatientDirectoryCard/);
  try {
    execFileSync('git', ['rev-parse', '--verify', 'origin/main'], { cwd: repoRoot, stdio: 'ignore' });
  } catch {
    return;
  }
  const diff = execFileSync('git', ['diff', 'origin/main', '--', 'src/pages/Patients.jsx'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  assert.equal(diff, '');
});

test('mobile Bemorlar keeps teal cards and omits the hero banner and stats strip', () => {
  const mobile = read('../pages/MobilePatientsV2.jsx');
  const chrome = read('../components/patients/PatientsDirectoryChrome.jsx');
  const card = read('../components/patients/PatientDirectoryCard.jsx');
  const css = read('../components/patients/patientsDirectory.css');

  assert.match(mobile, /PatientsDirectoryChrome/);
  assert.match(mobile, /PatientDirectoryCard/);
  assert.match(mobile, /HeaderAction/);
  assert.match(mobile, /patients\.addNew/);
  assert.match(mobile, /formatPatientListDebt/);
  assert.match(mobile, /ledgerDebtByPatient/);
  assert.doesNotMatch(mobile, /Jami bemor/);
  assert.doesNotMatch(mobile, /patients-directory-hero/);
  assert.doesNotMatch(mobile, /#7C3AED|#8B5CF6|#A855F7|purple|violet/i);

  assert.doesNotMatch(chrome, /patients-directory-hero/);
  assert.doesNotMatch(chrome, /patients\.listManageSubtitle/);
  assert.match(chrome, /patients\.allWithCount/);
  assert.match(chrome, /patients\.filterPill/);
  assert.match(css, /#1499ad/);
  assert.match(css, /#eaf7f9/);
  assert.doesNotMatch(css, /patients-directory-hero/);
  assert.doesNotMatch(css, /#7C3AED|#8B5CF6|purple|violet/i);
  assert.match(card, /patients\.lastVisit/);
});

test('mobile Bemorlar toolbar and cards stay compact on phones', () => {
  const mobile = read('../pages/MobilePatientsV2.jsx');
  const chrome = read('../components/patients/PatientsDirectoryChrome.jsx');
  const card = read('../components/patients/PatientDirectoryCard.jsx');
  const css = read('../components/patients/patientsDirectory.css');

  assert.match(chrome, /patients-directory-search-row/);
  assert.match(chrome, /flex-1/);
  assert.match(chrome, /min-w-0/);
  assert.match(css, /flex-wrap:\s*nowrap/);
  assert.match(css, /height:\s*2\.375rem/);
  assert.match(css, /min-height:\s*2\.375rem !important/);
  assert.match(css, /height:\s*1\.875rem/);
  assert.match(chrome, /compact-hit/);
  assert.match(mobile, /compact-hit/);
  assert.match(css, /font-size:\s*0\.75rem/);
  assert.doesNotMatch(css, /flex:\s*1 1 100%/);
  assert.doesNotMatch(css, /@media \(max-width: 430px\)/);

  assert.match(mobile, /h-\[38px\] w-\[38px\]/);
  assert.match(mobile, /h-8 w-8/);
  assert.match(mobile, /space-y-2/);
  assert.match(card, /h-\[38px\] w-\[38px\]/);
  assert.match(card, /truncate text-\[15px\] font-semibold/);
  assert.match(card, /patients-directory-card-footer/);
  assert.match(card, /patients-directory-card-badges/);
  assert.match(card, /patients\.lastVisit/);
  assert.match(css, /border-radius:\s*0\.875rem/);
  assert.match(css, /padding:\s*0\.625rem 0\.875rem/);
});
