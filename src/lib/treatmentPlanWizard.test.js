import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  PLAN_ODONTOGRAM_CHROME,
  PLAN_WIZARD_STEPS,
  applyPlanToothTap,
  planServicesTooth,
  planWizardAdvance,
  planWizardBack,
  planWizardCanOpenStep,
  shouldShowPlanServices,
} from './treatmentPlanWizard.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('new treatment plan wizard walks Bemor → Xizmatlar → Yakunlash', () => {
  assert.deepEqual(PLAN_WIZARD_STEPS.map((s) => s.labelKey), ['patients.wizard.patient', 'patients.wizard.services', 'common.finish']);
  assert.deepEqual(planWizardAdvance(1, { patientId: '' }), { step: 1, error: 'patient', save: false });
  assert.deepEqual(planWizardAdvance(1, { patientId: 'p1' }), { step: 2, error: null, save: false });
  assert.deepEqual(planWizardAdvance(2, { patientId: 'p1' }), { step: 3, error: null, save: false });
  assert.deepEqual(planWizardAdvance(3, { patientId: 'p1' }), { step: 3, error: null, save: true });
  assert.equal(planWizardBack(3), 2);
  assert.equal(planWizardBack(1), 1);
  assert.equal(planWizardCanOpenStep(2, 1, { patientId: '' }), false);
  assert.equal(planWizardCanOpenStep(2, 1, { patientId: 'p1' }), true);
  assert.equal(planWizardCanOpenStep(1, 2, { patientId: 'p1' }), true);
});

test('tapping a tooth focuses it and reveals the services list', () => {
  const first = applyPlanToothTap({ selectedTeeth: [], focusedTooth: null, toothId: 'ur6' });
  assert.deepEqual(first, { selectedTeeth: ['ur6'], focusedTooth: 'ur6' });
  assert.equal(shouldShowPlanServices(first.focusedTooth, first.selectedTeeth), true);
  assert.equal(planServicesTooth(first.focusedTooth, first.selectedTeeth), 'ur6');

  const second = applyPlanToothTap({ ...first, toothId: 'll6' });
  assert.deepEqual(second.selectedTeeth, ['ur6', 'll6']);
  assert.equal(second.focusedTooth, 'll6');
  assert.equal(shouldShowPlanServices(second.focusedTooth, second.selectedTeeth), true);

  const again = applyPlanToothTap({ ...second, toothId: 'll6' });
  assert.deepEqual(again.selectedTeeth, ['ur6']);
  assert.equal(again.focusedTooth, 'ur6');
  assert.equal(shouldShowPlanServices(again.focusedTooth, again.selectedTeeth), true);

  const cleared = applyPlanToothTap({ ...again, toothId: 'ur6' });
  assert.deepEqual(cleared, { selectedTeeth: [], focusedTooth: null });
  assert.equal(shouldShowPlanServices(cleared.focusedTooth, cleared.selectedTeeth), false);
});

test('new treatment plan modal hides odontogram legend badges and stats', () => {
  assert.equal(PLAN_ODONTOGRAM_CHROME.hideLegend, true);
  assert.equal(PLAN_ODONTOGRAM_CHROME.hideStats, true);

  const mobile = read('../pages/MobileTreatmentPlansV2.jsx');
  const desktop = read('../components/treatments/TreatmentPlanModal.jsx');
  const profileChart = read('../components/patients/ProfessionalOdontogram.jsx');

  assert.match(mobile, /hideLegend=\{PLAN_ODONTOGRAM_CHROME\.hideLegend\}/);
  assert.match(mobile, /hideStats=\{PLAN_ODONTOGRAM_CHROME\.hideStats\}/);
  assert.match(mobile, /data-testid="plan-tooth-services"/);
  assert.match(mobile, /shouldShowPlanServices/);
  assert.match(mobile, /applyPlanToothTap/);
  assert.match(mobile, /new-patient-dialog/);
  assert.match(mobile, /wizard-stepper-full/);
  assert.doesNotMatch(mobile, /SOG['‘]LOM/);
  assert.doesNotMatch(mobile, /Kariyes bo'shlig/);

  assert.match(desktop, /hideLegend=\{true\}/);
  assert.match(desktop, /hideStats=\{true\}/);
  assert.match(desktop, /new-patient-dialog/);
  assert.match(desktop, /wizard-stepper-full/);

  assert.match(profileChart, /\{!hideLegend && <Legend \/>\}/);
  assert.match(profileChart, /\{!hideStats && chartView === 'teeth' && \(/);
});
