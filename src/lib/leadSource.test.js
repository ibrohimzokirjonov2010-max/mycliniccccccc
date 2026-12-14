import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  displayLeadName,
  filterMarketingLeads,
  resolveLeadSource,
  sourceLabel,
} from './leadSource.js';

test('icon key and chip label come from lead.source alone', () => {
  for (const raw of ['TELEGRAM', 'Telegram', 'telegram']) {
    const mapped = resolveLeadSource(raw);
    assert.equal(mapped.key, 'telegram', raw);
    assert.notEqual(mapped.key, 'facebook');
    assert.equal(sourceLabel(mapped.key, 'uz'), 'Telegram');
  }
  assert.equal(resolveLeadSource('Facebook Ads').key, 'facebook');
  assert.equal(resolveLeadSource('INSTAGRAM').key, 'instagram');
  assert.equal(resolveLeadSource('FB').key, 'facebook');
  assert.equal(resolveLeadSource('IG').key, 'instagram');
  assert.equal(resolveLeadSource('landing page').key, 'website');
  assert.equal(resolveLeadSource('Website').key, 'website');
  assert.equal(resolveLeadSource('Telefon').key, 'phone');
  assert.equal(resolveLeadSource('Call').key, 'phone');
  assert.equal(resolveLeadSource('Import CSV').key, 'manual');
  assert.equal(resolveLeadSource('').key, 'unknown');
  assert.equal(resolveLeadSource(null).key, 'unknown');
  assert.equal(sourceLabel('unknown', 'uz'), "Noma'lum");
});

test('short aliases do not match inside other words', () => {
  assert.equal(resolveLeadSource('digital').key, 'unknown');
  assert.equal(resolveLeadSource('forward').key, 'unknown');
  assert.equal(resolveLeadSource('about').key, 'unknown');
  assert.equal(resolveLeadSource('meta ads').key, 'facebook');
});

test('a shouted lead name is shown in normal case', () => {
  assert.equal(displayLeadName('RAHIMOVA NODIRA'), 'Rahimova Nodira');
  assert.equal(displayLeadName('TEST E2E 0812 LID'), 'Test E2E 0812 Lid');
  assert.equal(displayLeadName('Asror Iskandrov'), 'Asror Iskandrov');
});

test('the mobile inbox does not paint Facebook for every other source', () => {
  const src = fs.readFileSync(new URL('../pages/MobileMarketing.jsx', import.meta.url), 'utf8');
  const row = src.slice(src.indexOf('visibleLeads.map'), src.indexOf("activeSegment === 'overview'"));
  assert.match(row, /LeadSourceIcon source=\{l\.source\}/);
  assert.match(row, /resolveLeadSource\(l\.source\)/);
  assert.match(row, /sourceLabel\(mapped\.key/);
  assert.doesNotMatch(row, /Facebook/);
  assert.doesNotMatch(row, /\? <Instagram/);
});

test('search and source chips filter the loaded list only', () => {
  const leads = [
    { name: 'TEST E2E 0812 LID', phone: '+998901112233', source: 'TELEGRAM' },
    { name: 'TEST DOCADDED PATSIENT', phone: '+998907770000', source: 'Telegram' },
    { name: 'Rahimova Nodira', phone: '+998909998877', source: 'Instagram' },
    { name: 'Walk In', phone: '+998900000001', source: 'Walk-in' },
  ];

  const inbox = filterMarketingLeads(leads, { inboxOnly: true });
  assert.deepEqual(inbox.map((lead) => lead.name), [
    'TEST E2E 0812 LID',
    'TEST DOCADDED PATSIENT',
    'Rahimova Nodira',
  ]);

  const byPhone = filterMarketingLeads(leads, { query: '90111', inboxOnly: true });
  assert.equal(byPhone.length, 1);
  assert.equal(byPhone[0].source, 'TELEGRAM');
  assert.equal(resolveLeadSource(byPhone[0].source).key, 'telegram');

  const byName = filterMarketingLeads(leads, { query: 'nodira', inboxOnly: true });
  assert.equal(byName.length, 1);
  assert.equal(resolveLeadSource(byName[0].source).key, 'instagram');

  const telegram = filterMarketingLeads(leads, { sourceKey: 'telegram', inboxOnly: true });
  assert.equal(telegram.length, 2);
  assert.equal(telegram.every((lead) => resolveLeadSource(lead.source).key === 'telegram'), true);

  const none = filterMarketingLeads(leads, { query: 'nodira', sourceKey: 'telegram', inboxOnly: true });
  assert.equal(none.length, 0);
});
