/**
 * Canonical FDI tooth numbering for odontogram labels.
 * Facing the patient:
 *   Upper (patient's right on screen-left): 18→11 | 21→28
 *   Lower (patient's right on screen-left, 41/81 at the midline): 48→41 | 31→38
 * Primary (child): 55→51 | 61→65  /  85→81 | 71→75
 * Selection APIs still use internal ids (ur1, ul3c, …).
 * FDI numbers stored in the database stay unchanged.
 */

const ADULT_Q = { ur: 1, ul: 2, ll: 3, lr: 4 };
const CHILD_Q = { ur: 5, ul: 6, ll: 7, lr: 8 };

export const ADULT_FDI_ARCS = {
  upperRight: [18, 17, 16, 15, 14, 13, 12, 11],
  upperLeft: [21, 22, 23, 24, 25, 26, 27, 28],
  lowerLeft: [48, 47, 46, 45, 44, 43, 42, 41],
  lowerRight: [31, 32, 33, 34, 35, 36, 37, 38],
};

export const CHILD_FDI_ARCS = {
  upperRight: [55, 54, 53, 52, 51],
  upperLeft: [61, 62, 63, 64, 65],
  lowerLeft: [85, 84, 83, 82, 81],
  lowerRight: [71, 72, 73, 74, 75],
};

/** Flattened chart rows. Lower left-to-right: 48→41 | 31→38 (primary 85→81 | 71→75). */
export const ADULT_UPPER_ROW = [...ADULT_FDI_ARCS.upperRight, ...ADULT_FDI_ARCS.upperLeft];
export const ADULT_LOWER_ROW = [...ADULT_FDI_ARCS.lowerLeft, ...ADULT_FDI_ARCS.lowerRight];
export const CHILD_UPPER_ROW = [...CHILD_FDI_ARCS.upperRight, ...CHILD_FDI_ARCS.upperLeft];
export const CHILD_LOWER_ROW = [...CHILD_FDI_ARCS.lowerLeft, ...CHILD_FDI_ARCS.lowerRight];

export function fdiChartRows(dentition = 'adult') {
  if (dentition === 'child') {
    return {
      upper: CHILD_UPPER_ROW,
      lower: CHILD_LOWER_ROW,
      arcs: CHILD_FDI_ARCS,
    };
  }
  return {
    upper: ADULT_UPPER_ROW,
    lower: ADULT_LOWER_ROW,
    arcs: ADULT_FDI_ARCS,
  };
}

const INTERNAL_ID_RE = /^(ur|ul|lr|ll)(\d+)(c)?$/i;

/** Internal chairside id → FDI string ("18", "62"). Empty string if unknown. */
export function internalIdToFdi(id) {
  const match = String(id || '').trim().match(INTERNAL_ID_RE);
  if (!match) return '';
  const quad = match[1].toLowerCase();
  const num = match[2];
  const child = Boolean(match[3]);
  const qMap = child ? CHILD_Q : ADULT_Q;
  return `${qMap[quad]}${num}`;
}

export function internalIdToFdiNumber(id) {
  const s = internalIdToFdi(id);
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? n : null;
}

export function flattenArcs(arcs) {
  return [
    ...arcs.upperRight,
    ...arcs.upperLeft,
    ...arcs.lowerLeft,
    ...arcs.lowerRight,
  ];
}

export function findDuplicateFdis(fdis) {
  const counts = new Map();
  for (const raw of fdis) {
    const n = Number(raw);
    if (!Number.isFinite(n)) continue;
    counts.set(n, (counts.get(n) || 0) + 1);
  }
  return [...counts.entries()].filter(([, c]) => c > 1).map(([n]) => n);
}

/** Internal id or "#16" / "16" / "ur6" → canonical FDI string. */
export function toImplantFdi(id) {
  const raw = String(id ?? '').trim().replace(/^#/, '');
  if (!raw) return '';
  const internal = internalIdToFdi(raw);
  return internal || raw;
}

/** One key per FDI, first occurrence wins (so ur6 + 16 collapse). */
export function uniqueImplantToothKeys(values = []) {
  const seen = new Set();
  const out = [];
  const list = Array.isArray(values)
    ? values
    : String(values || '').split(/[,·]/);
  for (const item of list) {
    const fdi = toImplantFdi(item);
    if (!fdi || seen.has(fdi)) continue;
    seen.add(fdi);
    out.push(String(item).trim());
  }
  return out;
}

/** Unique FDI labels for an implant row (tooth_numbers + tooth_number + tooth_id). */
export function implantRecordFdis(record) {
  if (!record) return [];
  const raw = [];
  const tn = record.tooth_numbers;
  if (Array.isArray(tn)) raw.push(...tn);
  else if (typeof tn === 'string' && tn.trim()) raw.push(...tn.split(/[,·]/));
  if (record.tooth_number) raw.push(record.tooth_number);
  if (record.tooth_id) raw.push(record.tooth_id);
  return uniqueImplantToothKeys(raw).map(toImplantFdi);
}

/**
 * Tooth count across implant rows. A row with several FDIs counts each once.
 * A row with no FDI still counts as one record so the tab badge does not vanish.
 */
export function countImplantTeeth(records = []) {
  return (records || []).reduce((sum, rec) => {
    if (!rec) return sum;
    const n = implantRecordFdis(rec).length;
    return sum + (n > 0 ? n : 1);
  }, 0);
}

/** Position 1–8 (or 1–5 for primary teeth) from an FDI number. */
export function fdiPosition(fdi) {
  const n = Number(fdi);
  if (!Number.isFinite(n)) return 0;
  return Math.abs(n) % 10;
}

/** Relative mesio-distal width. Molars widest, laterals narrowest. */
const FDI_WIDTH = { 1: 0.82, 2: 0.64, 3: 0.74, 4: 0.92, 5: 0.96, 6: 1.32, 7: 1.2, 8: 1.08 };

/** Relative crown-root length. Canines longest. */
const FDI_LENGTH = { 1: 0.9, 2: 0.8, 3: 1, 4: 0.86, 5: 0.84, 6: 0.82, 7: 0.8, 8: 0.76 };

export function fdiWidthWeight(fdi) {
  return FDI_WIDTH[fdiPosition(fdi)] || 1;
}

export function fdiLengthWeight(fdi) {
  return FDI_LENGTH[fdiPosition(fdi)] || 0.86;
}

/** CSS grid columns that mirror across the midline (same weights on both halves). */
export function fdiGridTemplate(fdis) {
  return (fdis || []).map((n) => `minmax(0, ${fdiWidthWeight(n)}fr)`).join(' ');
}

/** Upper permanent (11–28) and upper primary (51–65) crowns point down. */
export function fdiCrownDown(fdi) {
  const n = Number(fdi);
  return n <= 28 || (n >= 51 && n <= 65);
}

/**
 * Screen side of the mesial surface when facing the patient.
 * Patient-right quads 1/4/5/8 sit on the viewer's left, so mesial faces the midline on the right.
 */
export function fdiMesialIsRight(fdi) {
  const q = Math.floor(Number(fdi) / 10);
  return q === 1 || q === 4 || q === 5 || q === 8;
}

/**
 * Lower designer PNGs were drawn for the swapped screen sides
 * (Q3 art faces left, Q4 art faces right). FDI order is 48–41 | 31–38,
 * so mirror lower art and keep roots pointing distally, away from the midline.
 * Upper PNGs already match 18–11 | 21–28 and stay unflipped.
 */
export function fdiChartImageFlip(fdi) {
  const q = Math.floor(Number(fdi) / 10);
  return q === 3 || q === 4 || q === 7 || q === 8;
}

/** @deprecated Use fdiChartImageFlip(fdi). Lower art is mirrored in FDI order. */
export function fdiLowerImageFlip() {
  return true;
}

/**
 * Patient side and jaw for an FDI quadrant.
 * 1/5 upper right, 2/6 upper left, 3/7 lower left, 4/8 lower right.
 */
export function fdiQuadrantLabelMeta(quadrant) {
  const q = Number(quadrant);
  if (q === 1 || q === 5) return { jaw: 'upper', side: 'right' };
  if (q === 2 || q === 6) return { jaw: 'upper', side: 'left' };
  if (q === 3 || q === 7) return { jaw: 'lower', side: 'left' };
  if (q === 4 || q === 8) return { jaw: 'lower', side: 'right' };
  return { jaw: '', side: '' };
}

export function fdiRangeText(fdis) {
  const list = (fdis || []).map(Number).filter((n) => Number.isFinite(n));
  if (!list.length) return '';
  return `${list[0]}–${list[list.length - 1]}`;
}

/** Side/jaw/range for the teeth actually shown in a chart half. */
export function fdiTeethSideMeta(fdis) {
  const list = (fdis || []).map(Number).filter((n) => Number.isFinite(n));
  if (!list.length) return { jaw: '', side: '', from: '', to: '', range: '' };
  const meta = fdiQuadrantLabelMeta(Math.floor(list[0] / 10));
  return {
    ...meta,
    from: String(list[0]),
    to: String(list[list.length - 1]),
    range: fdiRangeText(list),
  };
}

/** Truthful half-tab title covering both rows, e.g. "18–11 / 48–41". */
export function fdiHalfTabLabel(upperFdis, lowerFdis) {
  return [fdiRangeText(upperFdis), fdiRangeText(lowerFdis)].filter(Boolean).join(' / ');
}

export function assertUniqueFdis(fdis, expectedCount) {
  const nums = fdis.map(Number).filter((n) => Number.isFinite(n));
  const dupes = findDuplicateFdis(nums);
  if (dupes.length) {
    throw new Error(`Duplicate FDI labels: ${dupes.join(', ')}`);
  }
  if (expectedCount != null && nums.length !== expectedCount) {
    throw new Error(`Expected ${expectedCount} FDI labels, got ${nums.length}`);
  }
  return true;
}
