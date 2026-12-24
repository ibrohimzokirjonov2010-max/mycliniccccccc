import assert from 'node:assert/strict';
import test from 'node:test';
import { copyTextSafe } from './copyText.js';

test('copyTextSafe uses navigator.clipboard.writeText when it succeeds', async () => {
  const written = [];
  const ok = await copyTextSafe('hello', {
    navigator: { clipboard: { writeText: async (value) => { written.push(value); } } },
    document: null,
  });
  assert.equal(ok, true);
  assert.deepEqual(written, ['hello']);
});

test('copyTextSafe falls back to a textarea when clipboard.writeText rejects', async () => {
  const commands = [];
  const children = [];
  const area = {
    value: '',
    style: {},
    setAttribute() {},
    focus() {},
    select() {},
    setSelectionRange() {},
    parentNode: null,
  };
  const doc = {
    body: {
      appendChild(node) {
        children.push(node);
        node.parentNode = this;
      },
      removeChild(node) {
        node.parentNode = null;
      },
    },
    createElement() { return area; },
    execCommand(cmd) {
      commands.push(cmd);
      return true;
    },
  };

  const ok = await copyTextSafe('clinic creds', {
    navigator: { clipboard: { writeText: async () => { throw new Error('denied'); } } },
    document: doc,
  });
  assert.equal(ok, true);
  assert.equal(area.value, 'clinic creds');
  assert.deepEqual(commands, ['copy']);
  assert.equal(area.parentNode, null);
});

test('copyTextSafe returns false instead of throwing when every path fails', async () => {
  const ok = await copyTextSafe('x', {
    navigator: { clipboard: { writeText: async () => { throw new Error('denied'); } } },
    document: {
      body: { appendChild() { throw new Error('no dom'); } },
      createElement() { return { style: {}, setAttribute() {} }; },
    },
  });
  assert.equal(ok, false);
});
