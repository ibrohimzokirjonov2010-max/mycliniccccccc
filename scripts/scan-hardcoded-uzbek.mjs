#!/usr/bin/env node
/**
 * Scan CRM UI source for hard-coded Uzbek strings that bypass t().
 * User-entered data, comments, tests, and translation JSON are ignored.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = join(ROOT, 'src');

const SKIP_DIR = new Set(['i18n', 'node_modules']);
const SKIP_FILE = /\.(test|spec)\.(js|jsx|mjs)$|Preview\.jsx$|_Old\.jsx$|seedData|landingContent|Mockups/;

const UZ_MARK = /[og][''`´‘’ʻʼ]|o‘|g‘|O‘|G‘/i;
const UZ_WORDS = /\b(Bemor|Bemorlar|Shifokor|Shifokorlar|Uchrashuv|Uchrashuvlar|Saqlash|Bekor qilish|Qidirish|Bosh sahifa|Sozlamalar|To[''`´‘’ʻʼ]?lov|Yuklanmoqda|Barchasi|Barcha|Rasm yuklash|Yangi parol|Tasdiqlash|Qayta kiriting|Mening ish|Interfeys tilini|Kalendar|Xodimlar|Davolash|Qarzdor|Bugungi|Xush kelibsiz|Bo[''`´‘’ʻʼ]?sh vaqt|Profil|Xavfsizlik|Telefon raqam|To[''`´‘’ʻʼ]?liq ism|ulush|Yakunlandi|Kelmadi|Jarayonda|Soatida|Boshlash|Navbat|Hozircha|Keyingi bemor|Yangi bemor|Yangi uchrashuv|Tozalash|Kunlik|Oylik|Oldingi hafta|Keyingi hafta|Dam olish|Bildirishnomalar|Chiqish|Yopish|Sozlash|Administrator|Qabulxona)\b/;

const WEEKDAYS = /\b(Dushanba|Seshanba|Chorshanba|Payshanba|Juma|Shanba|Yakshanba|Yanvar|Fevral|Mart|Aprel|Iyun|Iyul|Avgust|Sentabr|Sentyabr|Oktabr|Oktyabr|Noyabr|Dekabr)\b/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (SKIP_DIR.has(name)) continue;
      walk(full, out);
    } else if (/\.(jsx|js)$/.test(name) && !SKIP_FILE.test(name)) {
      out.push(full);
    }
  }
  return out;
}

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function looksUzbek(text) {
  const s = String(text || '').trim();
  if (s.length < 3) return false;
  if (/^https?:/.test(s) || /^[./@#]/.test(s)) return false;
  if (/^[a-z0-9_.:-]+$/i.test(s) && !UZ_WORDS.test(s)) return false;
  if (/^(className|id|type|key|data-|aria-)/.test(s)) return false;
  return UZ_MARK.test(s) || UZ_WORDS.test(s) || WEEKDAYS.test(s);
}

function extractHits(file, src) {
  const hits = [];
  const lines = src.split('\n');
  const stringRe = /(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g;
  const jsxTextRe = />([^<>{][^<>{}]*)</g;

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('import ') || trimmed.startsWith('export ')) return;
    if (/\bt\s*\(/.test(line) && !looksUzbek(line.replace(/\bt\s*\([^)]*\)/g, ''))) {
      // still scan leftover literals on mixed lines
    }
    if (/language\s*===\s*['"]ru['"]/.test(line) || /lang\s*===\s*['"]ru['"]/.test(line)) return;
    let m;
    const local = line;
    stringRe.lastIndex = 0;
    while ((m = stringRe.exec(local))) {
      const value = m[2];
      const before = local.slice(0, m.index);
      const isTFallback = /\bt\s*\(\s*['"`][^'"`]+['"`]\s*,\s*$/.test(before)
        || /\bt\s*\(\s*['"`][^'"`]+['"`]\s*\)\s*\|\|\s*$/.test(before)
        || /\|\|\s*t\s*\(/.test(before);
      if (looksUzbek(value) && !isTFallback) {
        hits.push({ file, line: idx + 1, kind: 'string', text: value.slice(0, 120) });
      }
    }
    jsxTextRe.lastIndex = 0;
    while ((m = jsxTextRe.exec(local))) {
      const value = m[1].trim();
      if (looksUzbek(value)) hits.push({ file, line: idx + 1, kind: 'jsx', text: value.slice(0, 120) });
    }
  });
  return hits;
}

const files = walk(SRC);
const all = [];
for (const file of files) {
  const src = stripComments(readFileSync(file, 'utf8'));
  all.push(...extractHits(relative(ROOT, file), src));
}

const byFile = new Map();
for (const hit of all) {
  byFile.set(hit.file, (byFile.get(hit.file) || 0) + 1);
}

const ranked = [...byFile.entries()].sort((a, b) => b[1] - a[1]);
const json = process.argv.includes('--json');
if (json) {
  console.log(JSON.stringify({ total: all.length, files: ranked.length, hits: all }, null, 2));
} else {
  console.log(`Hard-coded Uzbek UI strings: ${all.length} in ${ranked.length} files`);
  for (const [file, count] of ranked.slice(0, 40)) {
    console.log(`${String(count).padStart(4)}  ${file}`);
  }
  if (process.argv.includes('--details')) {
    for (const hit of all) {
      console.log(`${hit.file}:${hit.line} [${hit.kind}] ${hit.text}`);
    }
  }
}

if (process.argv.includes('--fail') && all.length) process.exit(1);
