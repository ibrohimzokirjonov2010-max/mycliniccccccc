const UZ_PREFIX = '+998';

function digitsOnly(value) {
  return String(value ?? '').replace(/\D/g, '');
}

function inputTypeOf(event) {
  return event?.nativeEvent?.inputType || event?.inputType || '';
}

function caretOf(event, fallback) {
  const start = event?.target?.selectionStart;
  return typeof start === 'number' ? start : fallback;
}

/** True when the raw value is only an unfinished +998 country prefix. */
export function isUzCountryPrefixOnly(value) {
  const raw = String(value ?? '');
  if (!raw.includes('+')) return false;
  const digits = digitsOnly(raw);
  return digits.length <= 3 && '998'.startsWith(digits);
}

/**
 * Local 9-digit Uzbek subscriber number from a typed, pasted, or stored value.
 * 9 digits that start with 998 stay local (operator 99). Country code 998 is
 * stripped only when the value has +, more than 9 digits, or a stored 998 prefix
 * longer than a local number.
 *
 * After the mask inserts +998, typing 998901234567 fills nine local digits
 * that start with 998. The 10th digit means those first three were the country
 * code, so they are dropped and the real subscriber number is kept.
 */
export function extractUzLocalDigits(value) {
  const raw = String(value ?? '');
  let digits = digitsOnly(raw);
  if (!digits) return '';

  if (raw.includes('+')) {
    if (digits.startsWith('998')) digits = digits.slice(3);
    else if ('998'.startsWith(digits)) return '';
  } else if (digits.startsWith('998') && digits.length > 9) {
    digits = digits.slice(3);
  } else if (digits.startsWith('8') && digits.length > 9) {
    digits = digits.replace(/^8+/, '');
    if (digits.startsWith('998')) digits = digits.slice(3);
  }

  if (digits.startsWith('998') && digits.length > 9) {
    digits = digits.slice(3);
  }

  return digits.slice(0, 9);
}

function formatLocalGroups(local) {
  const parts = [local.slice(0, 2), local.slice(2, 5), local.slice(5, 7), local.slice(7, 9)].filter(Boolean);
  return parts.length ? `${UZ_PREFIX} ${parts.join(' ')}` : `${UZ_PREFIX} `;
}

/**
 * Format a phone field value. Empty stays empty. Partial numbers keep the
 * +998 prefix and never invent missing subscriber digits.
 */
export function formatUzPhoneInput(value) {
  const raw = String(value ?? '');
  if (!raw.trim()) return '';
  if (isUzCountryPrefixOnly(raw)) {
    if (raw === '+' || raw === '+9' || raw === '+99') return raw;
    return `${UZ_PREFIX} `;
  }
  const local = extractUzLocalDigits(raw);
  if (!local) {
    if (raw.includes('+') || digitsOnly(raw) === '998') return `${UZ_PREFIX} `;
    return '';
  }
  return formatLocalGroups(local);
}

/** Stored/display helper used by existing forms. Empty stays empty. */
export function applyPhoneMask(value) {
  if (value == null || String(value).trim() === '') return '';
  return formatUzPhoneInput(value);
}

function firstDiffIndex(previous, next) {
  const limit = Math.min(previous.length, next.length);
  for (let i = 0; i < limit; i += 1) {
    if (previous[i] !== next[i]) return i;
  }
  return limit;
}

function localDigitsBeforeCaret(raw, caret) {
  const before = digitsOnly(String(raw ?? '').slice(0, Math.max(0, caret)));
  const all = digitsOnly(raw);
  if (!all) return 0;
  const formattedHasCountry = String(raw ?? '').includes('+') || (all.startsWith('998') && all.length > 9);
  if (!formattedHasCountry) return before.length;
  if (all.startsWith('998') || String(raw ?? '').includes('+')) {
    return Math.max(0, before.length - Math.min(3, before.length));
  }
  return before.length;
}

function caretFromLocalCount(formatted, localCount) {
  const value = String(formatted ?? '');
  if (!value) return 0;
  if (localCount <= 0) {
    const space = value.indexOf(' ');
    return space === -1 ? value.length : space + 1;
  }
  let seenLocal = 0;
  let skipCountry = value.startsWith(UZ_PREFIX) ? 3 : 0;
  for (let i = 0; i < value.length; i += 1) {
    if (!/\d/.test(value[i])) continue;
    if (skipCountry > 0) {
      skipCountry -= 1;
      continue;
    }
    seenLocal += 1;
    if (seenLocal >= localCount) {
      const next = i + 1;
      return value[next] === ' ' ? next + 1 : next;
    }
  }
  return value.length;
}

function removeDigitAt(digits, index) {
  if (index < 0 || index >= digits.length) return digits;
  return digits.slice(0, index) + digits.slice(index + 1);
}

function prefixDeletionClears(previous, next) {
  const prev = String(previous ?? '');
  const raw = String(next ?? '');
  if (extractUzLocalDigits(prev)) return false;
  if (!prev) return false;
  if (!raw.trim()) return true;
  if (isUzCountryPrefixOnly(raw) && raw.length < prev.length) return true;
  if (digitsOnly(raw) === '998' && raw.length < prev.length) return true;
  return false;
}

/**
 * Apply one edit to a Uzbekistan phone field.
 * Backspace on a space/hyphen also removes the neighbouring digit so the
 * caret never sticks on formatting characters. Select-all clear returns ''.
 */
export function nextPhoneInputValue(previous, next, caret = String(next ?? '').length, inputType = '') {
  const prev = String(previous ?? '');
  const raw = String(next ?? '');
  const pos = Math.max(0, Math.min(Number(caret) || 0, raw.length));

  if (!raw.trim()) return { value: '', caret: 0 };

  if (prefixDeletionClears(prev, raw) || (isUzCountryPrefixOnly(raw) && raw.length < prev.length && !extractUzLocalDigits(prev))) {
    return { value: '', caret: 0 };
  }

  let working = raw;
  const prevDigits = digitsOnly(prev);
  const nextDigits = digitsOnly(raw);
  const shorter = raw.length < prev.length;
  const sameDigits = prevDigits === nextDigits && prevDigits.length > 0;

  if (shorter && sameDigits) {
    const diff = firstDiffIndex(prev, raw);
    const removed = prev[diff] || '';
    if (removed && /\D/.test(removed)) {
      const forward = inputType === 'deleteContentForward';
      const digitIndex = forward
        ? digitsOnly(raw.slice(0, pos)).length
        : digitsOnly(raw.slice(0, pos)).length - 1;
      const reduced = removeDigitAt(nextDigits, digitIndex);
      working = reduced;
    }
  }

  const value = formatUzPhoneInput(working);
  if (!value) return { value: '', caret: 0 };

  let localCount = localDigitsBeforeCaret(raw, pos);
  if (working !== raw && inputType !== 'deleteContentForward') {
    localCount = Math.max(0, localCount - 1);
  }

  if (inputType === 'insertFromPaste' || inputType === 'insertFromDrop') {
    return { value, caret: value.length };
  }

  return { value, caret: caretFromLocalCount(value, localCount) };
}

export function restorePhoneCaret(element, caret) {
  if (!element || typeof element.setSelectionRange !== 'function') return;
  const apply = () => {
    try {
      const max = String(element.value ?? '').length;
      const pos = Math.max(0, Math.min(caret, max));
      element.setSelectionRange(pos, pos);
    } catch {
      // Some input types ignore selection; formatting still succeeds.
    }
  };
  apply();
  if (typeof queueMicrotask === 'function') queueMicrotask(apply);
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      apply();
      requestAnimationFrame(apply);
    });
  }
  if (typeof setTimeout === 'function') setTimeout(apply, 0);
}

export function readPhoneMaskChange(previous, event) {
  const raw = event?.target?.value ?? '';
  const formattedPrevious = applyPhoneMask(previous) || String(previous ?? '');
  const result = nextPhoneInputValue(formattedPrevious, raw, caretOf(event, raw.length), inputTypeOf(event));
  restorePhoneCaret(event?.target, result.caret);
  return result.value;
}

function isInternationalLeadValue(value) {
  const raw = String(value ?? '').trim();
  if (!raw.startsWith('+')) return false;
  const digits = digitsOnly(raw);
  return Boolean(digits) && !digits.startsWith('998') && !('998'.startsWith(digits) && digits.length <= 3);
}

export function nextLeadPhoneInputValue(previous, next, caret = String(next ?? '').length, inputType = '') {
  const raw = String(next ?? '');
  if (!raw.trim()) return { value: '', caret: 0 };
  if (raw.trim() === '+') return { value: '+', caret: 1 };
  if (isInternationalLeadValue(raw) || (String(previous ?? '').startsWith('+') && isInternationalLeadValue(previous) && raw.startsWith('+') && !digitsOnly(raw).startsWith('998'))) {
    const digits = digitsOnly(raw).slice(0, 15);
    const value = `+${digits}`;
    return { value, caret: Math.min(caret, value.length) };
  }
  return nextPhoneInputValue(previous, raw, caret, inputType);
}

export function readLeadPhoneChange(previous, event) {
  const raw = event?.target?.value ?? '';
  const result = nextLeadPhoneInputValue(previous, raw, caretOf(event, raw.length), inputTypeOf(event));
  restorePhoneCaret(event?.target, result.caret);
  return result.value;
}
