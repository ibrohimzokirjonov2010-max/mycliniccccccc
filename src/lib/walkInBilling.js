/** Walk-in (Tezkor) service search, amount parsing, and charge math. */

export const WALK_IN_PAY_METHODS = [
  { value: 'Cash', labelKey: 'payments.methods.Cash' },
  { value: 'Card', labelKey: 'payments.methods.Card' },
  { value: 'Debt', labelKey: 'patients.quick.payDebt' },
];

export const WALK_IN_PAY_METHOD_VALUES = WALK_IN_PAY_METHODS.map((method) => method.value);

export function isWalkInPayMethod(method) {
  return WALK_IN_PAY_METHOD_VALUES.includes(method);
}

export function isWalkInDebtMethod(method) {
  return String(method || '') === 'Debt';
}

export function servicePrice(service) {
  const amount = Number(service?.price);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

export function walkInServicesTotal(services) {
  return (services || []).reduce((sum, service) => sum + servicePrice(service), 0);
}

export function filterWalkInServices(services, query, selectedIds = []) {
  const selected = new Set((selectedIds || []).map(String));
  const needle = String(query || '').trim().toLowerCase();
  const list = (services || []).filter((service) => service && !selected.has(String(service.id)));
  if (!needle) return list.slice(0, 8);
  return list.filter((service) => String(service.name || '').toLowerCase().includes(needle)).slice(0, 12);
}

export function findExactWalkInService(services, name) {
  const needle = String(name || '').trim().toLowerCase();
  if (!needle) return null;
  return (services || []).find((service) => String(service?.name || '').trim().toLowerCase() === needle) || null;
}

function normalizeAmountText(raw) {
  return String(raw ?? '').trim().replace(/\s/g, '').replace(',', '.');
}

const WALK_IN_AMOUNT_MAX_DIGITS = 10;

function amountDigits(raw) {
  return String(raw ?? '').replace(/\D/g, '');
}

function significantAmountDigits(raw) {
  const digits = amountDigits(raw).replace(/^0+/, '');
  return digits.slice(0, WALK_IN_AMOUNT_MAX_DIGITS);
}

function firstDiffIndex(previous, next) {
  const limit = Math.min(previous.length, next.length);
  for (let i = 0; i < limit; i += 1) {
    if (previous[i] !== next[i]) return i;
  }
  return limit;
}

function removeDigitAt(digits, index) {
  if (index < 0 || index >= digits.length) return digits;
  return digits.slice(0, index) + digits.slice(index + 1);
}

function caretFromDigitCount(formatted, digitCount) {
  const value = String(formatted ?? '');
  if (digitCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < value.length; i += 1) {
    if (!/\d/.test(value[i])) continue;
    seen += 1;
    if (seen >= digitCount) {
      const next = i + 1;
      return value[next] === ' ' ? next + 1 : next;
    }
  }
  return value.length;
}

/**
 * Display a walk-in charge with space thousands separators.
 * Empty and all-zero values stay empty so the placeholder `0` can show.
 */
export function formatWalkInAmountDisplay(raw) {
  const digits = significantAmountDigits(raw);
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/**
 * Apply one edit to the SUMMA field. Non-digits are stripped, thousands are
 * grouped with spaces, and backspace/delete on a grouping space also removes
 * the neighbouring digit so the caret does not stick.
 */
export function nextWalkInAmountInput(previous, next, caret = String(next ?? '').length, inputType = '') {
  const prev = String(previous ?? '');
  const raw = String(next ?? '');
  const pos = Math.max(0, Math.min(Number(caret) || 0, raw.length));

  if (!raw.trim() || !amountDigits(raw)) return { value: '', caret: 0 };

  let workingDigits = significantAmountDigits(raw);
  const prevDigits = amountDigits(prev);
  const nextDigits = amountDigits(raw);
  const shorter = raw.length < prev.length;

  if (shorter && prevDigits === nextDigits && prevDigits.length > 0) {
    const diff = firstDiffIndex(prev, raw);
    const removed = prev[diff] || '';
    if (removed && /\D/.test(removed)) {
      const forward = inputType === 'deleteContentForward';
      const digitIndex = forward
        ? amountDigits(raw.slice(0, pos)).length
        : amountDigits(raw.slice(0, pos)).length - 1;
      workingDigits = significantAmountDigits(removeDigitAt(nextDigits, digitIndex));
    }
  }

  const value = formatWalkInAmountDisplay(workingDigits);
  if (!value) return { value: '', caret: 0 };

  if (inputType === 'insertFromPaste' || inputType === 'insertFromDrop') {
    return { value, caret: value.length };
  }

  const digitsBefore = amountDigits(raw.slice(0, pos));
  const significantBefore = digitsBefore.replace(/^0+/, '');
  let digitCount = significantBefore.length;
  if (workingDigits !== significantAmountDigits(raw) && inputType !== 'deleteContentForward') {
    digitCount = Math.max(0, digitCount - 1);
  }
  return { value, caret: caretFromDigitCount(value, digitCount) };
}

export function restoreWalkInAmountCaret(element, caret) {
  if (!element || typeof element.setSelectionRange !== 'function') return;
  const apply = () => {
    try {
      element.setSelectionRange(caret, caret);
    } catch {
      /* ignore unsupported input types */
    }
  };
  apply();
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(apply);
}

/**
 * Parse a typed charge. Empty means 0 (no quick service).
 * Rejects negatives and non-numeric text. Amount is the billed total.
 */
export function parseWalkInChargeAmount(raw) {
  if (raw == null) return { ok: true, amount: 0, empty: true };
  const text = normalizeAmountText(raw);
  if (text === '') return { ok: true, amount: 0, empty: true };
  if (!/^\d+(\.\d+)?$/.test(text)) return { ok: false, reason: 'invalid', amount: 0 };
  const amount = Number(text);
  if (!Number.isFinite(amount) || amount < 0) return { ok: false, reason: 'invalid', amount: 0 };
  return { ok: true, amount, empty: false };
}

/**
 * Parse a typed payment. Empty means 0 (full debt).
 * Rejects negatives, non-numeric text, and amounts above the service total.
 */
export function parseWalkInPaidAmount(raw, total) {
  const cap = Math.max(0, Number(total) || 0);
  if (raw == null) return { ok: true, paid: 0, empty: true };
  const text = normalizeAmountText(raw);
  if (text === '') return { ok: true, paid: 0, empty: true };
  if (!/^\d+(\.\d+)?$/.test(text)) return { ok: false, reason: 'invalid', paid: 0 };
  const paid = Number(text);
  if (!Number.isFinite(paid) || paid < 0) return { ok: false, reason: 'invalid', paid: 0 };
  if (paid > cap) return { ok: false, reason: 'exceeds', paid, total: cap };
  return { ok: true, paid, empty: false };
}

export function walkInDebt(total, paid) {
  const bill = Math.max(0, Number(total) || 0);
  const received = Math.max(0, Number(paid) || 0);
  return Math.max(0, bill - received);
}

export function clampWalkInPaidInput(raw, total) {
  const parsed = parseWalkInPaidAmount(raw, total);
  if (parsed.ok) return parsed.empty ? '' : String(parsed.paid);
  if (parsed.reason === 'exceeds') return String(Math.max(0, Number(total) || 0));
  return '';
}

/**
 * Optional Xizmat + Summa. Empty both sides skips billing.
 * A name without a positive amount, or an amount without a name, is incomplete.
 */
export function resolveWalkInQuickCharge({ serviceName = '', amountRaw = '', method = 'Cash' } = {}) {
  const name = String(serviceName || '').trim();
  const parsed = parseWalkInChargeAmount(amountRaw);
  if (!parsed.ok) return { ok: false, reason: 'invalid', bill: false };
  if (!name && parsed.amount <= 0) return { ok: true, bill: false, name: '', amount: 0, paid: 0, method: method || 'Cash' };
  if (!name) return { ok: false, reason: 'needService', bill: false };
  if (parsed.amount <= 0) return { ok: false, reason: 'needAmount', bill: false };
  const payMethod = isWalkInPayMethod(method) ? method : 'Cash';
  const paid = isWalkInDebtMethod(payMethod) ? 0 : parsed.amount;
  return {
    ok: true,
    bill: true,
    name,
    amount: parsed.amount,
    paid,
    method: payMethod,
  };
}
