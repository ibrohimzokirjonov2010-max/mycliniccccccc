// Fails when src/ or api/ reference an identifier that is never declared or imported
// (for example a removed `const [role, setRole]` or a dropped import). Run: node scripts/assert-no-undef.mjs
import { ESLint } from 'eslint';
import globals from 'globals';
import react from 'eslint-plugin-react';

const eslint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: [{
    files: ['**/*.{js,jsx,mjs}'],
    plugins: { react },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node, ...globals.es2021 },
    },
    rules: { 'no-undef': 'error', 'react/jsx-uses-vars': 'off' },
  }],
});
const results = await eslint.lintFiles(['src/**/*.{js,jsx}', 'api/**/*.js']);
const bad = results.flatMap((r) => r.messages.filter((m) => m.ruleId === 'no-undef' || m.fatal)
  .map((m) => `${r.filePath}:${m.line}:${m.column} ${m.message}`));
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`assert-no-undef: ok (${results.length} files)`);
