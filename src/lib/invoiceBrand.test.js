import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  EVRODENT_MARK_SRC,
  evrodentMarkSvg,
  invoiceBrandMarkHtml,
  resolveInvoiceLogo,
  usableClinicLogo,
} from './invoiceBrand.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const PIN_PATH = 'M12 2C8.7 2 6 4.7 6 8c0 4 3 7 6 10 3-3 6-6 6-10 0-3.3-2.7-6-6-6z';

test('invoice logo prefers a clinic upload and otherwise uses the EvroDent mark', () => {
  assert.equal(usableClinicLogo(''), '');
  assert.equal(usableClinicLogo(null), '');
  assert.equal(usableClinicLogo('data:image/png;base64,abc'), 'data:image/png;base64,abc');
  assert.equal(usableClinicLogo('/uploads/clinic.png'), '/uploads/clinic.png');
  assert.equal(resolveInvoiceLogo(''), EVRODENT_MARK_SRC);
  assert.equal(resolveInvoiceLogo('https://cdn.example/logo.png'), 'https://cdn.example/logo.png');
  assert.equal(
    usableClinicLogo('[EXT]{"tariff":"PREMIUM"}[/EXT]data:image/png;base64,abc'),
    'data:image/png;base64,abc',
  );
});

test('default invoice mark is inline EvroDent SVG, not a map pin', () => {
  const svg = evrodentMarkSvg();
  assert.match(svg, /data-invoice-logo="evrodent"/);
  assert.match(svg, /viewBox="0 0 751 549"/);
  assert.match(svg, /EvroDent/);
  assert.doesNotMatch(svg, /M12 2C8\.7 2/);
  const html = invoiceBrandMarkHtml('');
  assert.match(html, /data-invoice-logo="evrodent"/);
  const custom = invoiceBrandMarkHtml('data:image/png;base64,abc');
  assert.match(custom, /data-invoice-logo="clinic"/);
  assert.match(custom, /data:image\/png;base64,abc/);
});

test('hisob-faktura papers show the EvroDent mark and keep patient fields unclipped', () => {
  const receipt = read('src/components/patients/NewPatientReceipt.jsx');
  const planInvoice = read('src/components/treatments/TreatmentPlanInvoice.jsx');
  const planModal = read('src/components/treatments/TreatmentPlanModal.jsx');
  const payments = read('src/pages/Payments.jsx');
  const mark = read('src/components/invoices/InvoiceBrandMark.jsx');
  const css = read('src/components/patients/newPatientReceipt.css');
  const flow = read('src/components/patients/NewPatientFlow.jsx');

  for (const source of [receipt, planInvoice, planModal, mark]) {
    assert.match(source, /InvoiceBrandMark|data-invoice-logo="evrodent"/);
    assert.doesNotMatch(source, new RegExp(PIN_PATH.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.doesNotMatch(source, /MapPin/);
  }

  assert.match(payments, /invoiceBrandMarkHtml/);
  assert.doesNotMatch(payments, new RegExp(PIN_PATH.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

  assert.match(receipt, /data-testid="invoice-patient-name"/);
  assert.match(receipt, /data-testid="invoice-doctor"/);
  assert.match(receipt, /data-testid="invoice-treatment-type"/);
  assert.match(receipt, /wrap-words leading-normal/);
  assert.doesNotMatch(receipt, /invoice-patient-name"[^>]*truncate/);
  assert.doesNotMatch(receipt, /invoice-doctor"[^>]*truncate/);
  assert.doesNotMatch(receipt, /invoice-treatment-type"[^>]*truncate/);

  const paper = receipt.slice(receipt.indexOf('function ReceiptPaper('));
  assert.doesNotMatch(paper, /truncate/);
  assert.match(paper, /leading-relaxed wrap-words/);
  assert.match(paper, /clinicInfo\?\.description \|\| t\('clinic.description'\)/);

  assert.match(css, /invoice-unclip-v1/);
  assert.match(css, /#new-patient-receipt \{[^}]*overflow:\s*visible/);
  assert.doesNotMatch(css, /#new-patient-receipt \{[^}]*overflow:\s*(hidden|clip)/);
  assert.doesNotMatch(css, /\.new-patient-receipt-sheet > #new-patient-receipt \{[^}]*overflow:\s*(hidden|clip)/);
  assert.match(flow, /captureInvoicePng/);
  assert.doesNotMatch(flow, /Math\.min\(window\.innerWidth, 420\)/);
});

test('official EvroDent mark asset stays on disk for invoice fallback', () => {
  const svg = read('public/brand/mark-navy.svg');
  assert.match(svg, /EvroDent D mark/);
  assert.match(svg, /viewBox="0 0 751 549"/);
});
