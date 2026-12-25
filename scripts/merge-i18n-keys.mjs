#!/usr/bin/env node
/** Merge nested translation patches into uz/ru/en JSON files. */
import { readFileSync, writeFileSync } from 'node:fs';

function merge(target, patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if (!target[key] || typeof target[key] !== 'object' || Array.isArray(target[key])) target[key] = {};
      merge(target[key], value);
    } else {
      target[key] = value;
    }
  }
  return target;
}

const patchFile = process.argv[2] || './i18n-ru-complete-keys.json';
const patches = JSON.parse(readFileSync(new URL(patchFile, import.meta.url), 'utf8'));

for (const lang of ['uz', 'ru', 'en']) {
  const path = new URL(`../src/i18n/translations/${lang}.json`, import.meta.url);
  const dict = JSON.parse(readFileSync(path, 'utf8'));
  merge(dict, patches[lang]);
  writeFileSync(path, `${JSON.stringify(dict, null, 2)}\n`);
}

console.log('Merged i18n keys into uz/ru/en');
