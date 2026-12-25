/** New treatment plan wizard: step flow, tooth tap, and chart chrome. */

export const PLAN_WIZARD_STEPS = [
  { id: 1, key: 'patient', labelKey: 'patients.wizard.patient' },
  { id: 2, key: 'services', labelKey: 'patients.wizard.services' },
  { id: 3, key: 'finish', labelKey: 'common.finish' },
];

export const PLAN_ODONTOGRAM_CHROME = {
  hideLegend: true,
  hideStats: true,
  compact: true,
  multi: true,
};

export function planWizardAdvance(step, { patientId } = {}) {
  const current = Number(step) || 1;
  if (current === 1 && !patientId) {
    return { step: 1, error: 'patient', save: false };
  }
  if (current < 3) {
    return { step: current + 1, error: null, save: false };
  }
  return { step: 3, error: null, save: true };
}

export function planWizardBack(step) {
  const current = Number(step) || 1;
  return current > 1 ? current - 1 : 1;
}

export function planWizardCanOpenStep(target, current, { patientId } = {}) {
  const next = Number(target) || 1;
  const now = Number(current) || 1;
  if (next < 1 || next > 3) return false;
  if (next <= now) return true;
  if (next >= 2 && !patientId) return false;
  return next === now + 1;
}

export function applyPlanToothTap({ selectedTeeth = [], focusedTooth = null, toothId } = {}) {
  if (!toothId) {
    return { selectedTeeth: [...selectedTeeth], focusedTooth };
  }
  const already = selectedTeeth.includes(toothId);
  if (already && focusedTooth === toothId) {
    const nextSelected = selectedTeeth.filter((id) => id !== toothId);
    return {
      selectedTeeth: nextSelected,
      focusedTooth: nextSelected[nextSelected.length - 1] || null,
    };
  }
  return {
    selectedTeeth: already ? [...selectedTeeth] : [...selectedTeeth, toothId],
    focusedTooth: toothId,
  };
}

export function planServicesTooth(focusedTooth, selectedTeeth = []) {
  return focusedTooth || selectedTeeth[0] || null;
}

export function shouldShowPlanServices(focusedTooth, selectedTeeth = []) {
  return Boolean(planServicesTooth(focusedTooth, selectedTeeth));
}
