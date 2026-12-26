#!/usr/bin/env node
/**
 * Fails when src/ or landing/ still contain hard-coded Uzbek UI strings.
 * Dictionaries, tests, and lines marked `i18n-allow` are skipped.
 *
 * Run: node scripts/assert-no-hardcoded-uzbek.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SCAN_ROOTS = ['src', 'landing'];
const EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs']);
const SKIP_DIR = new Set(['node_modules', '.next', 'dist', 'coverage', 'translations']);
const SKIP_FILE = [
  /(^|\/)i18n\/translations\//,
  /(^|\/)landing\/lib\/i18n\.ts$/,
  /(^|\/)landing\/lib\/sections\.ts$/,
  /(^|\/)components\/landing\/landingCopy\.js$/,
  /(^|\/)components\/landing\/landingContent\.js$/,
  /(^|\/)lib\/weekdayLabels\.js$/,
  /(^|\/)lib\/pwaLocale\.js$/,
  /(^|\/)i18n\/pending\//,
  /\.test\.(js|jsx|ts|tsx)$/,
];

const APOSTROPHE = /[ogOG]['’‘`ʻʼ]/;
const WORDS = /\b(?:qo['’‘`ʻʼ]?sh\w*|saqlash|saqlandi|saqlanmadi|bemor\w*|shifokor\w*|uchrashuv\w*|to['’‘`ʻʼ]?lov\w*|xizmat\w*|sozlama\w*|yuklash|yuklandi|o['’‘`ʻʼ]?chirish|o['’‘`ʻʼ]?chirildi|bekor|qidirish|qidiruv|yuklanmoqda|muvaffaqiyat\w*|xatolik|iltimos|tanlang|kiritish|kiritilmagan|yangilash|yangilandi|hisob-?faktura|davolash|nazorat|qarzdor\w*|eslatma\w*|bildirishnoma|xodim\w*|maosh|ro['’‘`ʻʼ]?yxat\w*|bo['’‘`ʻʼ]?lim\w*|ma['’‘`ʻʼ]?lumot\w*|o['’‘`ʻʼ]?zgartir\w*|tasdiq\w*|parol\w*|manzil|tug['’‘`ʻʼ]?ilgan|sog['’‘`ʻʼ]?lom|muolaja\w*|chegirma|xarajat\w*|ombor|mahsulot\w*|hisobot\w*|tahlil|yuborildi|yuborish|ulanmagan|topilmadi|mavjud emas|bo['’‘`ʻʼ]?lmadi|bo['’‘`ʻʼ]?yicha|barchasi|barcha|bugungi|ertaga|kechagi|summasi|narxlar|qarzlar|avans|o['’‘`ʻʼ]?tkazma|chop etish|eksport|tozalash|yaratildi|qo['’‘`ʻʼ]?shildi|klinika\w*|stomatolog\w*|implantlar|bemorlar|uchrashuvlar|to['’‘`ʻʼ]?lovlar|xizmatlar|sozlamalar|eslatmalar|filial\w*|tushum|qabullar|yanvar|fevral|mart|aprel|iyun|iyul|avgust|sentabr|sentyabr|oktabr|oktyabr|noyabr|dekabr|dam|tanlangan|yangi|bilan|davom)\b/i;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIR.has(name)) continue;
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) walk(path, out);
    else if (EXTS.has(extname(name))) out.push(path);
  }
  return out;
}

function skipFile(rel) {
  return SKIP_FILE.some((re) => re.test(rel));
}

function regexCanStart(source, index) {
  let j = index - 1;
  while (j >= 0 && /\s/.test(source[j])) j -= 1;
  if (j < 0) return true;
  const prev = source[j];
  return !/[A-Za-z0-9_$)\]'"`]/.test(prev);
}

function looksUzbek(text) {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  if (value.length < 3) return false;
  // Short UI suffixes such as "· dam" must still be scanned.
  if (/^[a-z0-9_./:@+-]+$/i.test(value)) return false;
  return APOSTROPHE.test(value) || WORDS.test(value);
}

function lineAllowed(lines, index) {
  const line = lines[index] || '';
  const prev = lines[index - 1] || '';
  return /i18n-allow\b/.test(line) || /i18n-allow\b/.test(prev);
}

function scanSource(source) {
  const hits = [];
  const lines = source.split('\n');
  let i = 0;
  let line = 1;
  let col = 1;

  const push = (text, atLine) => {
    if (!looksUzbek(text)) return;
    if (lineAllowed(lines, atLine - 1)) return;
    hits.push({ line: atLine, text: String(text).replace(/\s+/g, ' ').trim().slice(0, 160) });
  };

  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];

    if (ch === '\n') {
      line += 1;
      col = 1;
      i += 1;
      continue;
    }

    if (ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next !== '/' && next !== '*' && regexCanStart(source, i)) {
      i += 1;
      col += 1;
      let inClass = false;
      while (i < source.length) {
        const c = source[i];
        if (c === '\\') {
          i += 2;
          col += 2;
          continue;
        }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) {
          i += 1;
          col += 1;
          while (i < source.length && /[a-z]/i.test(source[i])) {
            i += 1;
            col += 1;
          }
          break;
        } else if (c === '\n') {
          break;
        }
        i += 1;
        col += 1;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      col += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') {
          line += 1;
          col = 1;
        } else col += 1;
        i += 1;
      }
      i += 2;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      const startLine = line;
      i += 1;
      col += 1;
      let body = '';
      while (i < source.length) {
        const c = source[i];
        if (c === '\\') {
          body += c + (source[i + 1] || '');
          i += 2;
          col += 2;
          continue;
        }
        if (quote === '`' && c === '$' && source[i + 1] === '{') {
          // Keep template text, skip the expression so nested strings are scanned separately.
          body += ' ';
          i += 2;
          let depth = 1;
          while (i < source.length && depth > 0) {
            if (source[i] === '{') depth += 1;
            else if (source[i] === '}') depth -= 1;
            if (source[i] === '\n') {
              line += 1;
              col = 1;
            }
            i += 1;
          }
          continue;
        }
        if (c === quote) {
          i += 1;
          col += 1;
          break;
        }
        if (c === '\n') {
          line += 1;
          col = 1;
        } else col += 1;
        body += c;
        i += 1;
      }
      push(body.replace(/\\'/g, "'").replace(/\\"/g, '"'), startLine);
      continue;
    }

    // JSX text: >Saqlash<. Ignore `=>` and other JS `>` so the scan stays on literals and labels.
    if (ch === '>' && source[i - 1] !== '=') {
      let j = i + 1;
      let text = '';
      while (j < source.length && source[j] !== '<' && source[j] !== '{') {
        text += source[j];
        j += 1;
      }
      const label = text.replace(/\s+/g, ' ').trim();
      const looksLikeCode = /[;=()]|=>|\b(?:const|let|var|return|import|function)\b/.test(label);
      if (label && !looksLikeCode && /[A-Za-zÀ-ÿ'’‘`]/.test(label)) push(label, line);
    }

    i += 1;
    col += 1;
  }
  return hits;
}

const findings = [];
for (const root of SCAN_ROOTS) {
  const abs = join(ROOT, root);
  for (const file of walk(abs)) {
    const rel = relative(ROOT, file).replaceAll('\\', '/');
    if (skipFile(rel)) continue;
    const source = readFileSync(file, 'utf8');
    for (const hit of scanSource(source)) {
      findings.push(`${rel}:${hit.line} ${hit.text}`);
    }
  }
}

if (findings.length) {
  console.error(`hardcoded Uzbek UI strings: ${findings.length}`);
  console.error(findings.join('\n'));
  process.exit(1);
}
console.log('assert-no-hardcoded-uzbek: ok');
