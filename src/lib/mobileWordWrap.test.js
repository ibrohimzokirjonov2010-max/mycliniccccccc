import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

test('wrap-words keeps ordinary words intact and only breaks an overflowing token', () => {
  const block = read('../index.css').match(/\.wrap-words\s*\{[^}]+\}/)?.[0] || '';
  assert.match(block, /word-break:\s*normal/);
  assert.match(block, /overflow-wrap:\s*anywhere/);
  assert.match(block, /white-space:\s*normal/);
  assert.doesNotMatch(block, /word-break:\s*break-all/);
  assert.doesNotMatch(block, /overflow-wrap:\s*break-word/);
});

test('the mobile patient card name stays readable beside the debt badge', () => {
  const profile = read('../pages/MobilePatientProfile.jsx');
  assert.match(profile, /<h1 className="wrap-words[^"]*">\{patient\.full_name\}<\/h1>/);
  assert.match(profile, /data-testid="profile-debt-banner"/);
  assert.doesNotMatch(profile, /max-w-\[46%\]/);
  assert.doesNotMatch(profile, /max-w-\[58%\]/);
  assert.match(profile, /profile-debt-banner[\s\S]{0,280}whitespace-nowrap/);
  const payRow = profile.slice(profile.indexOf('data-testid="profile-pay-row"'));
  assert.match(payRow.slice(0, 600), /wrap-words text-\[14px\] font-bold text-slate-900/);
  assert.doesNotMatch(payRow.slice(0, 900), /className="[^"]*truncate/);
});
