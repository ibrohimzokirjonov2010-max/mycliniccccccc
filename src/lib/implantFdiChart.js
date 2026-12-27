/**
 * Orderly 32-tooth FDI layout for the Implant detail "Tish joyi (FDI)" chart.
 * Same viewing order as Bemor profili → Tish kartasi:
 *   Upper: 18→11 | 21→28
 *   Lower: 38→31 | 41→48
 * Primary (when the implant sits on a 51–85 tooth):
 *   Upper: 55→51 | 61→65
 *   Lower: 75→71 | 81→85
 */
import { ADULT_FDI_ARCS, CHILD_FDI_ARCS, flattenArcs } from './fdiNotation.js';

export const IMPLANT_CHART_ADULT_UPPER = [
  ...ADULT_FDI_ARCS.upperRight,
  ...ADULT_FDI_ARCS.upperLeft,
];
export const IMPLANT_CHART_ADULT_LOWER = [
  ...ADULT_FDI_ARCS.lowerLeft,
  ...ADULT_FDI_ARCS.lowerRight,
];
export const IMPLANT_CHART_CHILD_UPPER = [
  ...CHILD_FDI_ARCS.upperRight,
  ...CHILD_FDI_ARCS.upperLeft,
];
export const IMPLANT_CHART_CHILD_LOWER = [
  ...CHILD_FDI_ARCS.lowerLeft,
  ...CHILD_FDI_ARCS.lowerRight,
];

export function implantChartPatientType(caseFdis = []) {
  return (caseFdis || []).some((f) => {
    const n = Number(f);
    return n >= 51 && n <= 85;
  }) ? 'child' : 'adult';
}

export function implantChartArcs(patientType = 'adult') {
  return patientType === 'child' ? CHILD_FDI_ARCS : ADULT_FDI_ARCS;
}

export function implantChartFdis(patientType = 'adult') {
  return flattenArcs(implantChartArcs(patientType)).map(String);
}

function asSet(values) {
  return new Set((values || []).map(String).filter(Boolean));
}

/** Clicking a case tooth or another case's tab tooth inspects that implant. */
export function canSelectImplantChartTooth(fdi, caseFdis = [], selectableFdis = []) {
  const key = String(fdi || '');
  if (!key) return false;
  return asSet(caseFdis).has(key) || asSet(selectableFdis).has(key);
}

export function implantChartToothRole(fdi, {
  caseFdis = [],
  activeFdi = '',
  selectableFdis = [],
  otherImplantFdis = [],
} = {}) {
  const key = String(fdi || '');
  const inCase = asSet(caseFdis).has(key);
  const active = inCase && key === String(activeFdi || '');
  const otherImplant = !inCase && asSet(otherImplantFdis).has(key);
  const selectable = canSelectImplantChartTooth(key, caseFdis, selectableFdis);
  return { inCase, active, otherImplant, selectable };
}
