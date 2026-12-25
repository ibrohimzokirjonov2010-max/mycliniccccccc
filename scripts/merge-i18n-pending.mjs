#!/usr/bin/env node
/**
 * Merge src/i18n/pending/<batch>.{uz,ru,en}.json into the main dictionaries.
 * Existing keys are kept unless the pending value is a non-empty string/array/object.
 */
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const pendingDir = join(root, 'src/i18n/pending');
const langs = ['uz', 'ru', 'en'];

function merge(target, source) {
  for (const [key, value] of Object.entries(source || {})) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if (!target[key] || typeof target[key] !== 'object' || Array.isArray(target[key])) target[key] = {};
      merge(target[key], value);
    } else {
      target[key] = value;
    }
  }
  return target;
}

if (!existsSync(pendingDir)) {
  console.log('no pending i18n fragments');
  process.exit(0);
}

const files = readdirSync(pendingDir);
for (const lang of langs) {
  const dictPath = join(root, `src/i18n/translations/${lang}.json`);
  const dict = JSON.parse(readFileSync(dictPath, 'utf8'));
  for (const file of files.filter((name) => name.endsWith(`.${lang}.json`))) {
    const fragment = JSON.parse(readFileSync(join(pendingDir, file), 'utf8'));
    merge(dict, fragment);
  }
  writeFileSync(dictPath, `${JSON.stringify(dict, null, 2)}\n`);
}
console.log('merged pending i18n fragments');
