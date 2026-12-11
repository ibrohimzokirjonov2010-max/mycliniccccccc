import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOTS = ['src', 'api', 'mobile'];
const BANNED = /toISOString\(\)\.(?:slice|split)\(\s*0\s*,\s*10\s*\)|toISOString\(\)\.split\(\s*['"]T['"]\s*\)\[0\]/;

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) files(path, out);
    else if (/\.(js|jsx|ts|tsx)$/.test(name) && !name.endsWith('.test.js')) out.push(path);
  }
  return out;
}

test('date-only defaults use the Tashkent helper, not a UTC slice', () => {
  const hits = [];
  for (const root of ROOTS) {
    for (const path of files(root)) {
      const text = readFileSync(path, 'utf8');
      if (BANNED.test(text)) hits.push(path);
    }
  }
  assert.deepEqual(hits, []);
});
