#!/usr/bin/env node
/**
 * Same engine as scripts/assert-no-hardcoded-uzbek.mjs.
 * Kept so the older scan command and the CI assert cannot disagree.
 * Lines marked i18n-allow, dictionaries, and tests are skipped.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./assert-no-hardcoded-uzbek.mjs', import.meta.url));
const result = spawnSync(process.execPath, [script], { stdio: 'inherit' });
process.exit(result.status ?? 1);
