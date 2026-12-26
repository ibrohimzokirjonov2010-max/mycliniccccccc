import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildFacturaDocument, formatFacturaText, resolveClinicTitle } from './implantFactura.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const readJson = (rel) => JSON.parse(read(rel));
const uz = readJson('src/i18n/translations/uz.json');
const ru = readJson('src/i18n/translations/ru.json');
const en = readJson('src/i18n/translations/en.json');

test('implant factura masthead uses the official EvroDent lockup and CRM system label', () => {
  const factura = read('src/components/implants/ImplantWizardFactura.jsx');
  const logo = read('src/components/implants/EvroDentFacturaLogo.jsx');
  const login = read('src/pages/Login.jsx');
  const headerLogo = read('src/components/ui/ShifoCrmLogo.jsx');
  const lockup = read('public/brand/lockup-on-light.svg');

  assert.match(factura, /EvroDentFacturaLogo/);
  assert.match(factura, /implants\.wizard\.factura\.crmSystem/);
  assert.doesNotMatch(factura, /IMPLANT CENTER/);
  assert.match(factura, /data-factura-layout="implant-center-paper"/);
  assert.match(logo, /\/brand\/lockup-on-light\.svg/);
  assert.match(logo, /data:image\/svg\+xml/);
  assert.match(logo, /data-factura-logo="evrodent"/);
  assert.match(login, /MyClinicLogoImage/);
  assert.match(headerLogo, /\/brand\/lockup-on-light\.svg/);
  assert.match(lockup, /EvroDent CRM lockup on light/);
  assert.equal(uz.implants.wizard.factura.crmSystem, 'CRM tizimi');
  assert.equal(ru.implants.wizard.factura.crmSystem, 'CRM-система');
  assert.equal(en.implants.wizard.factura.crmSystem, 'CRM system');
});

test('implant factura clinic fallback uses the real name or omits it', () => {
  const factura = read('src/components/implants/ImplantWizardFactura.jsx');
  const helpers = read('src/components/implants/implantFactura.js');
  assert.doesNotMatch(factura, /Implant Center/);
  assert.doesNotMatch(helpers, /'Implant Center'/);
  assert.equal(resolveClinicTitle(''), '');
  assert.equal(resolveClinicTitle('Implant Center'), '');
  assert.equal(resolveClinicTitle('Smile Dental'), 'Smile Dental');
  assert.equal(resolveClinicTitle(['My', 'Clinic'].join(' ')), ['My', 'Clinic'].join(' '));
  assert.equal(resolveClinicTitle(['Shifo', 'CRM'].join(' ')), ['Shifo', 'CRM'].join(' '));
  assert.equal(resolveClinicTitle('DentaCRM'), 'DentaCRM');
  assert.equal(resolveClinicTitle('implant center'), '');
  const empty = buildFacturaDocument({ clinicName: '', selectedFdis: ['16'] });
  assert.equal(empty.clinic, '');
  assert.equal(formatFacturaText(empty).includes('Implant Center'), false);
  const named = buildFacturaDocument({ clinicName: 'Smile Dental', selectedFdis: ['16'] });
  assert.equal(named.clinic, 'Smile Dental');
  const stored = buildFacturaDocument({ clinicName: 'DentaCRM', selectedFdis: ['16'] });
  assert.equal(stored.clinic, 'DentaCRM');
});
