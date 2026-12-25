import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import uz from '../../i18n/translations/uz.json' with { type: 'json' };
import ru from '../../i18n/translations/ru.json' with { type: 'json' };
import en from '../../i18n/translations/en.json' with { type: 'json' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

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
