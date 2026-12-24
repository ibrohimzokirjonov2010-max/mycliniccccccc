import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { canonicalPhone } from './phoneNumber.js';
import {
  applyPhoneMask,
  extractUzLocalDigits,
  formatUzPhoneInput,
  nextLeadPhoneInputValue,
  nextPhoneInputValue,
} from './phoneInput.js';

function typeInto(start, chunk) {
  let value = start;
  for (const ch of chunk) {
    const next = `${value}${ch}`;
    value = nextPhoneInputValue(value, next, next.length, 'insertText').value;
  }
  return value;
}

function backspaceAll(start) {
  const steps = [];
  let value = start;
  for (let i = 0; i < 40 && value; i += 1) {
    const next = value.slice(0, -1);
    value = nextPhoneInputValue(value, next, next.length, 'deleteContentBackward').value;
    steps.push(value);
  }
  return steps;
}

test('typing local digits formats as +998 XX XXX XX XX', () => {
  assert.equal(typeInto('', '998998998'), '+998 99 899 89 98');
  assert.equal(typeInto('', '901234567'), '+998 90 123 45 67');
  assert.equal(applyPhoneMask('901234567'), '+998 90 123 45 67');
});

test('backspace deletes one digit at a time from a full number down to empty', () => {
  const steps = backspaceAll('+998 99 899 89 98');
  assert.deepEqual(steps, [
    '+998 99 899 89 9',
    '+998 99 899 89',
    '+998 99 899 8',
    '+998 99 899',
    '+998 99 89',
    '+998 99 8',
    '+998 99',
    '+998 9',
    '+998 ',
    '',
  ]);
});

test('settings-style partial +998 99 899 8 stays partial and is not completed by the input formatter', () => {
  assert.equal(formatUzPhoneInput('+998 99 899 8'), '+998 99 899 8');
  assert.equal(canonicalPhone('+998 99 899 8'), '+998 99 899 89 98');
  const after = nextPhoneInputValue('+998 99 899 89', '+998 99 899 8', 13, 'deleteContentBackward');
  assert.equal(after.value, '+998 99 899 8');
});

test('select all plus backspace or delete clears the field', () => {
  assert.equal(nextPhoneInputValue('+998 99 899 89 98', '', 0, 'deleteContentBackward').value, '');
  assert.equal(nextPhoneInputValue('+998 99 899 89 98', '', 0, 'deleteContentForward').value, '');
  assert.equal(applyPhoneMask(''), '');
});

test('pasting raw or formatted +998 numbers does not duplicate 998', () => {
  for (const pasted of ['+998998998998', '998998998998', '998998998', '+998 99 899 89 98', '99 899 89 98']) {
    assert.equal(
      nextPhoneInputValue('', pasted, pasted.length, 'insertFromPaste').value,
      '+998 99 899 89 98',
      pasted,
    );
  }
  assert.equal(extractUzLocalDigits('998998998'), '998998998');
  assert.equal(extractUzLocalDigits('998998998998'), '998998998');
});

test('backspace on a grouping space removes the digit before that space', () => {
  const previous = '+998 99 899 89 98';
  const next = '+998 99899 89 98';
  const result = nextPhoneInputValue(previous, next, 7, 'deleteContentBackward');
  assert.equal(result.value, '+998 98 998 99 8');
});

test('mid-string digit delete keeps the remaining digits in order', () => {
  const previous = '+998 90 123 45 67';
  const next = '+998 90 23 45 67';
  const result = nextPhoneInputValue(previous, next, 8, 'deleteContentBackward');
  assert.equal(result.value, '+998 90 234 56 7');
  assert.equal(result.caret, 8);
});

test('forward delete in the middle keeps the caret on the remaining digits', () => {
  const previous = '+998 99 899 89 98';
  const next = '+998 99 99 89 98';
  const result = nextPhoneInputValue(previous, next, 8, 'deleteContentForward');
  assert.equal(result.value, '+998 99 998 99 8');
  assert.equal(result.caret, 8);
});

test('caret stays after the last typed local digit', () => {
  const typed = nextPhoneInputValue('', '9', 1, 'insertText');
  assert.equal(typed.value, '+998 9');
  assert.equal(typed.caret, typed.value.length);
});

test('editing a stored unformatted number still backspaces from the displayed mask', () => {
  const previous = applyPhoneMask('+998998998998');
  assert.equal(previous, '+998 99 899 89 98');
  const after = nextPhoneInputValue(previous, previous.slice(0, -1), previous.length - 1, 'deleteContentBackward');
  assert.equal(after.value, '+998 99 899 89 9');
});

test('clinic settings phone field shows the editable mask, not the completing display formatter', () => {
  const src = readFileSync(new URL('../pages/Settings.jsx', import.meta.url), 'utf8');
  assert.match(src, /value=\{applyPhoneMask\(clinic\?\.phone \|\| ''\)\}/);
  assert.doesNotMatch(src, /formatPhone\(clinic\.phone\)/);
  assert.doesNotMatch(src, /formatPhone\(clinic\?\.phone\)/);
});

test('typing 998901234567 strips the redundant country code without breaking 998123456', () => {
  assert.equal(typeInto('', '998901234567'), '+998 90 123 45 67');
  assert.equal(typeInto('', '998123456'), '+998 99 812 34 56');
  assert.equal(formatUzPhoneInput('998123456'), '+998 99 812 34 56');
  assert.equal(extractUzLocalDigits('998123456'), '998123456');
  assert.equal(
    nextPhoneInputValue('', '+998901234567', 13, 'insertFromPaste').value,
    '+998 90 123 45 67',
  );
  assert.equal(
    nextPhoneInputValue('', '998901234567', 12, 'insertFromPaste').value,
    '+998 90 123 45 67',
  );
});

test('lead phone mask can clear and still accepts international numbers', () => {
  assert.equal(nextLeadPhoneInputValue('+998 90 123 45 67', '', 0, 'deleteContentBackward').value, '');
  assert.equal(nextLeadPhoneInputValue('', '+12025550123', 12, 'insertFromPaste').value, '+12025550123');
  assert.equal(nextLeadPhoneInputValue('+', '+', 1, 'insertText').value, '+');
});
