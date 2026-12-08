import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const snapshot = JSON.parse(readFileSync(new URL('../../supabase/schema-snapshot.json', import.meta.url), 'utf8'));
const ROOTS = ['src', 'api', 'mobile'];

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, out);
    else if (/\.(js|jsx|ts|tsx)$/.test(name) && !name.endsWith('.test.js') && !name.endsWith('.test.ts')) out.push(path);
  }
  return out;
}

function columnsOf(list) {
  return String(list).split(',').map((part) => part.trim()).filter((part) => part && part !== '*' && !part.includes('${'));
}

function collect(text, path) {
  const found = [];
  const fromSelect = /\.from\(\s*['"]([a-z0-9_]+)['"]\s*\)(?:(?!\.from\()[\s\S]){0,500}?\.select\(\s*['"]([^'"]+)['"]/g;
  let match;
  while ((match = fromSelect.exec(text))) {
    found.push({ table: match[1], columns: columnsOf(match[2]), path });
  }
  const arraySelect = /\.from\(\s*['"]([a-z0-9_]+)['"]\s*\)(?:(?!\.from\()[\s\S]){0,250}?\.select\(\s*\[([^\]]+)\]/g;
  while ((match = arraySelect.exec(text))) {
    const columns = [...match[2].matchAll(/['"]([a-z0-9_]+)['"]/g)].map((item) => item[1]);
    found.push({ table: match[1], columns, path });
  }
  if (path.endsWith('base44Client.jsx')) {
    const patient = text.match(/entityName === 'Patient'\) \{\s*return \[([\s\S]*?)\]\.join/);
    const payment = text.match(/entityName === 'Payment'\) \{\s*return \[([\s\S]*?)\]\.join/);
    if (patient) found.push({ table: 'patients', columns: [...patient[1].matchAll(/'([a-z0-9_]+)'/g)].map((item) => item[1]), path });
    if (payment) found.push({ table: 'payments', columns: [...payment[1].matchAll(/'([a-z0-9_]+)'/g)].map((item) => item[1]), path });
  }
  if (path.endsWith('supabaseClient.js')) {
    const users = text.match(/USER_PUBLIC_COLUMNS = \[([\s\S]*?)\];/);
    const clinics = text.match(/CLINIC_PUBLIC_COLUMNS = \[([\s\S]*?)\];/);
    if (users) found.push({ table: 'users', columns: [...users[1].matchAll(/'([a-z0-9_]+)'/g)].map((item) => item[1]), path });
    if (clinics) found.push({ table: 'clinics', columns: [...clinics[1].matchAll(/'([a-z0-9_]+)'/g)].map((item) => item[1]), path });
  }
  return found;
}

test('every explicit select column exists on the production table', () => {
  const misses = [];
  for (const root of ROOTS) {
    for (const path of files(root)) {
      const text = readFileSync(path, 'utf8');
      for (const hit of collect(text, path)) {
        const known = snapshot[hit.table];
        if (!known) continue;
        for (const column of hit.columns) {
          if (!known.includes(column)) misses.push(`${path}: ${hit.table}.${column}`);
        }
      }
    }
  }
  assert.deepEqual(misses, []);
});
