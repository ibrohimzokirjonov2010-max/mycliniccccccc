import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildFacturaDocument,
  formatImplantSize,
  summarizeToothLines,
  extraIdsFromFactura,
  encodeFacturaNotes,
  stripFacturaFromNotes,
  parseFacturaSnapshot,
  snapshotToEdits,
  resolveClinicTitle,
  formatSom,
  formatFacturaText,
  printImplantFactura,
  isDesktopViewport,
  facturaFromImplantRecord,
  IMPLANT_WIZARD_FACTURA_MARKER,
  isImplantLine,
  isQtyStepperService,
} from '../src/components/implants/implantFactura.js';
import { buildLinkedServiceModel, implantCasePrice } from '../src/components/implants/linkedImplantServices.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const extras = [
  { id: 'bone_graft', label: 'Bone graft', defaultPrice: 300000 },
  { id: 'temp_crown', label: 'Vaqtinchalik toj', defaultPrice: 150000 },
  { id: 'zirkon_crown', label: 'Zirkon karonka', defaultPrice: 550000 },
  { id: 'metal_crown', label: 'Metallokeramika karonka', defaultPrice: 500000 },
  { id: 'extraction', label: 'Atravmatik tish olish', defaultPrice: 250000 },
];

const doc = buildFacturaDocument({
  date: '2026-02-27',
  patientName: 'Malika Murodova',
  clinicName: 'ShifoCRM',
  selectedFdis: ['16', '26', '36', '46', '14'],
  brandLabel: 'AnyRidge',
  implantUnitPrice: 3900000,
  extraServicesList: extras,
  selectedServiceIds: ['bone_graft', 'temp_crown', 'zirkon_crown'],
  extraServicePrices: { bone_graft: 300000, temp_crown: 265000, zirkon_crown: 225000 },
});

assert(doc.clinic === 'ShifoCRM', `clinic title: ${doc.clinic}`);
assert(doc.patient_name === 'Malika Murodova', 'patient');
assert(doc.teeth.length === 5, `teeth ${doc.teeth.length}`);
assert(isImplantLine(doc.stage1[0]) && doc.stage1[0].id === 'implant:anyridge', `implant first ${doc.stage1[0].id}`);
assert(doc.stage1[0].label === 'AnyRidge', 'brand label');
assert(doc.stage1[0].qty === 5, `implant qty ${doc.stage1[0].qty}`);
assert(doc.stage1[0].total === 3900000 * 5, `implant total ${doc.stage1[0].total}`);

const bone = doc.stage1.find((l) => l.id === 'bone_graft');
assert(bone && bone.qty === 1 && bone.total === 300000, 'bone graft stage 1');

const temp = doc.stage1.find((l) => l.id === 'temp_crown');
assert(temp && temp.qty === 5 && temp.total === 265000 * 5, `temp crown ${temp?.qty} ${temp?.total}`);

const zircon = doc.stage2.find((l) => l.id === 'zirkon_crown');
assert(zircon && zircon.qty === 5 && zircon.total === 225000 * 5, 'zircon stage 2');
assert(!doc.stage2.some((l) => l.id === 'zircon_std'), 'no empty zircon tiers when selected');

assert(doc.stage1Total === 3900000 * 5 + 300000 + 265000 * 5, `stage1 ${doc.stage1Total}`);
assert(doc.stage2Total === 225000 * 5, `stage2 ${doc.stage2Total}`);

const edited = buildFacturaDocument({
  ...{
    date: '2026-02-27',
    patientName: 'Malika Murodova',
    clinicName: 'Implant Center',
    selectedFdis: ['16', '26'],
    brandLabel: 'Osstem',
    implantUnitPrice: 1500000,
    extraServicesList: extras,
    selectedServiceIds: [],
    extraServicePrices: {},
    edits: { implant: { qty: 4, unitPrice: 1500000 }, zircon_est: { qty: 4, unitPrice: 1500000 } },
  },
});
assert(edited.stage1[0].qty === 2, 'implant qty follows the selected teeth (a saved edit cannot multiply it)');
assert(edited.stage2.find((l) => l.id === 'zircon_est')?.qty === 4, 'edited zircon tier');
assert(edited.stage2.some((l) => l.id === 'metal_crown' && l.qty === 0), 'metal placeholder');

const mapped = extraIdsFromFactura(edited);
assert(mapped.extraIds.includes('zirkon_crown'), `mapped extras ${mapped.extraIds}`);
assert(mapped.extraPrices.zirkon_crown === 1500000, 'mapped zircon price');

const notes = encodeFacturaNotes('Shifokor izohi', doc);
assert(notes.includes('Shifokor izohi'), 'keep user notes');
assert(notes.includes('[FAKTURA_JSON]'), 'json marker');
assert(stripFacturaFromNotes(notes) === 'Shifokor izohi', `stripped: ${stripFacturaFromNotes(notes)}`);
const parsed = parseFacturaSnapshot({ notes });
assert(parsed && parsed.patient_name === 'Malika Murodova', 'parse notes');
assert(snapshotToEdits(parsed)['implant:anyridge'] === undefined, 'implant rows are not stored as edits');
assert(snapshotToEdits(parsed).bone_graft.qty === 1, 'edits from snapshot');
assert(resolveClinicTitle('My Clinic') === 'My Clinic', 'stored clinic name is not rewritten');
assert(resolveClinicTitle('Shifo CRM') === 'Shifo CRM', 'stored Shifo CRM name is kept');
assert(resolveClinicTitle('DentaCRM') === 'DentaCRM', 'stored DentaCRM name is kept');
assert(resolveClinicTitle('') === '', 'empty clinic omitted');
assert(resolveClinicTitle('Implant Center') === '', 'placeholder clinic omitted');
assert(resolveClinicTitle('implant center') === '', 'placeholder clinic omitted regardless of case');
assert(resolveClinicTitle('EvroDent') === 'EvroDent', 'actual clinic name kept');
assert(!formatFacturaText(doc).includes('Implant Center'), 'factura notes omit Implant Center');
assert(formatSom(1500000) === '1 500 000', `format ${formatSom(1500000)}`);

const empty = buildFacturaDocument({
  date: '2026-09-21',
  patientName: '',
  clinicName: 'DentaNova',
  selectedFdis: [],
  brandLabel: 'Osstem',
  implantUnitPrice: 1500000,
  extraServicesList: extras,
  selectedServiceIds: [],
});
assert(empty.clinic === 'DentaNova', 'custom clinic kept');
assert(!empty.stage1.some(isImplantLine), 'zero teeth: no implant row');

const sized = buildFacturaDocument({
  date: '2026-09-22',
  patientName: 'Ali Valiyev',
  clinicName: 'DentaNova',
  selectedFdis: ['16', '26'],
  brandLabel: 'Osstem',
  implantUnitPrice: 1500000,
  extraServicesList: extras,
  selectedServiceIds: [],
  toothLines: [
    { fdi: '16', brand: 'Osstem', diameter: '4.5', length: '10' },
    { fdi: '26', brand: 'Straumann', diameter: '4.0', length: '8' },
  ],
});
assert(sized.stage1[0].label === 'Osstem', `brand row 1: ${sized.stage1[0].label}`);
assert(sized.stage1[1].label === 'Straumann' && isImplantLine(sized.stage1[1]), `brand row 2: ${sized.stage1[1].label}`);
assert(sized.toothLines[0].size === 'Ø4.5×L10', `size 16 ${sized.toothLines[0].size}`);
assert(sized.toothLines[1].size === 'Ø4.0×L8', `size 26 ${sized.toothLines[1].size}`);
assert(sized.toothLines[1].brand === 'Straumann', 'per-tooth brand');
const sameSize = buildFacturaDocument({
  date: '2026-09-22',
  patientName: 'Ali Valiyev',
  clinicName: 'DentaNova',
  selectedFdis: ['16'],
  brandLabel: 'Osstem',
  implantUnitPrice: 1500000,
  toothLines: [{ fdi: '16', brand: 'Osstem', diameter: '4.5', length: '10' }],
});
assert(sameSize.stage1[0].label === 'Osstem', `brand row label ${sameSize.stage1[0].label}`);
assert(sameSize.stage1[0].teeth[0].size === 'Ø4.5×L10', 'brand row keeps the tooth size');
assert(formatImplantSize('4.5', '') === 'Ø4.5', 'diameter only');
assert(summarizeToothLines([{ fdi: '#36', diameter: '5', length: '11.5' }])[0].size === 'Ø5×L11.5', 'summarize');
const sizedNotes = encodeFacturaNotes('', sameSize);
assert(sizedNotes.includes('Ø4.5×L10'), 'factura text includes size');
assert(sizedNotes.includes('Osstem'), 'factura text includes brand');
assert(empty.stage2.some((l) => l.id === 'zircon_std' && l.qty === 0), 'empty zircon tiers');
const titanBlank = empty.stage2.find((l) => l.id === 'titan_frame');
assert(titanBlank && titanBlank.unitPrice === 0, `titan stays blank without a catalog price: ${titanBlank?.unitPrice}`);
const zirconTier = empty.stage2.find((l) => l.id === 'zircon_std');
assert(zirconTier && zirconTier.unitPrice === 0, `zircon tier stays blank without a tier price: ${zirconTier?.unitPrice}`);
const presented = facturaFromImplantRecord({
  patient_name: 'Odilbek Panda',
  factura: {
    v: 1,
    patient_name: 'Odilbek Panda',
    teeth: ['11', '48'],
    stage1: [{ id: 'implant', label: 'Dentium', qty: 2, unitPrice: 1500000, total: 3000000 }],
    stage2: [{ id: 'titan_frame', qty: 0, unitPrice: 250000, total: 0, source: 'placeholder' }],
    stage1Total: 3000000,
    stage2Total: 0,
  },
});
assert(presented.patient_name === 'Odilbek Panda', 'saved factura patient');
assert(presented.stage2[0].unitPrice === 0, 'saved invented titan price is blank on the print');
assert(presented.stage1[0].unitPrice === 1500000 && presented.stage1[0].qty === 2, 'saved implant price kept');
const unselected = facturaFromImplantRecord({
  factura: {
    stage1: [{ id: 'implant', qty: 1, unitPrice: 1000, total: 1000, source: 'implant' }],
    stage2: [{ id: 'veneer', qty: 0, unitPrice: 1600000, total: 0, source: 'placeholder' }],
  },
});
assert(unselected.stage2[0].unitPrice === 0, 'unselected placeholder price stays blank');
assert(unselected.stage1[0].unitPrice === 1000, 'selected case price kept');
assert(typeof printImplantFactura === 'function', 'print helper');
assert(typeof isDesktopViewport === 'function', 'desktop helper');
assert(printImplantFactura() === false, 'print no-ops without window.print');
assert(
  IMPLANT_WIZARD_FACTURA_MARKER === 'implant-step3-factura-overlay-v2-0d9488',
  `marker ${IMPLANT_WIZARD_FACTURA_MARKER}`
);

const here = path.dirname(fileURLToPath(import.meta.url));
const formSrc = fs.readFileSync(path.join(here, '../src/components/implants/ImplantForm.jsx'), 'utf8');
const openStart = formSrc.indexOf('const openFactura');
const openEnd = formSrc.indexOf('useEffect', openStart);
assert(openStart >= 0 && openEnd > openStart, 'openFactura bounds');
const openSrc = formSrc.slice(openStart, openEnd);
assert(!openSrc.includes('scrollIntoView'), 'openFactura must not scrollIntoView the wizard factura');
assert(formSrc.includes('setFacturaPreviewOpen(true)'), 'Faktura olish opens overlay state');
assert(formSrc.includes('data-implant-factura-overlay'), 'overlay marker');
assert(formSrc.includes('createPortal'), 'factura overlay is portaled');
assert((formSrc.split('<ImplantWizardFactura').length - 1) === 1, 'full factura mounts once (overlay only)');
assert(formSrc.includes('implant-wizard-factura-teaser'), 'compact teaser stays at top of step 3');
assert(formSrc.includes('data-implant-factura-slot'), 'slot remains in step 3 content');
const step3Start = formSrc.indexOf('const renderStep3');
const step3End = formSrc.indexOf('const footerSummary', step3Start);
assert(step3Start >= 0 && step3End > step3Start, 'renderStep3 bounds');
const step3Src = formSrc.slice(step3Start, step3End);
assert(!step3Src.includes('<ImplantWizardFactura'), 'do not dump full factura in renderStep3');
assert(step3Src.includes('implant-wizard-factura-teaser'), 'teaser is first-class in step 3');
const effectStart = formSrc.indexOf('if (!facturaPreviewOpen) return undefined;');
const effectEnd = formSrc.indexOf('}, [facturaPreviewOpen]');
assert(effectStart >= 0 && effectEnd > effectStart, 'factura open effect');
assert(!formSrc.slice(effectStart, effectEnd).includes('printImplantFactura'), 'opening factura must not auto-print');
assert(formSrc.includes('saveFailed'), 'save failure surfaces an Uzbek message');
const toothSrc = fs.readFileSync(path.join(here, '../src/components/implants/ImplantWizardToothEntry.jsx'), 'utf8');
assert(toothSrc.includes('data-testid="implant-tooth-diameter"'), 'per-tooth diameter stays on the tooth panel');
assert(toothSrc.includes('data-testid="implant-tooth-length"'), 'per-tooth length stays on the tooth panel');
assert(!step3Src.includes('implant-tooth-diameter'), 'diameter input is not on step 3');

const facturaSrc = fs.readFileSync(path.join(here, '../src/components/implants/ImplantWizardFactura.jsx'), 'utf8')
  + fs.readFileSync(path.join(here, '../src/components/implants/ImplantFacturaJaw.jsx'), 'utf8')
  + fs.readFileSync(path.join(here, '../src/components/implants/EvroDentFacturaLogo.jsx'), 'utf8');
assert(facturaSrc.includes('data-factura-layout="implant-center-paper"'), 'paper factura layout marker');
assert(!facturaSrc.includes('IMPLANT CENTER'), 'paper masthead no longer says IMPLANT CENTER');
assert(!facturaSrc.includes('Implant Center'), 'paper UI no longer mentions Implant Center');
assert(!fs.readFileSync(path.join(here, '../src/components/implants/implantFactura.js'), 'utf8').includes("'Implant Center'"), 'factura helpers no longer fall back to Implant Center');
assert(facturaSrc.includes("translate('implants.wizard.factura.crmSystem')"), 'paper masthead uses CRM system i18n');
assert(facturaSrc.includes('EvroDentFacturaLogo'), 'paper masthead uses the EvroDent logo');
assert(facturaSrc.includes('/brand/lockup-on-light.svg'), 'factura logo is the official header/login lockup');
assert(facturaSrc.includes('data:image/svg+xml'), 'factura logo is inlined for print');
assert(facturaSrc.includes('data-factura-logo="evrodent"'), 'factura logo marker');
const uzDict = JSON.parse(fs.readFileSync(path.join(here, '../src/i18n/translations/uz.json'), 'utf8'));
const ruDict = JSON.parse(fs.readFileSync(path.join(here, '../src/i18n/translations/ru.json'), 'utf8'));
const enDict = JSON.parse(fs.readFileSync(path.join(here, '../src/i18n/translations/en.json'), 'utf8'));
assert(uzDict.implants.wizard.factura.crmSystem === 'CRM tizimi', 'uz CRM system label');
assert(ruDict.implants.wizard.factura.crmSystem === 'CRM-система', 'ru CRM system label');
assert(enDict.implants.wizard.factura.crmSystem === 'CRM system', 'en CRM system label');
const lockupSvg = fs.readFileSync(path.join(here, '../public/brand/lockup-on-light.svg'), 'utf8');
assert(lockupSvg.includes('EvroDent CRM lockup on light'), 'official lockup asset stays on disk');
assert(facturaSrc.includes('Tish qatori formulasi'), 'tooth formula title');
assert(facturaSrc.includes('Suyak material'), 'bone material row');
assert(facturaSrc.includes('0.1 gr'), 'bone 0.1 gr unit');
assert(facturaSrc.includes('Vaqtinchalik koronka PMMA'), 'PMMA row');
assert(facturaSrc.includes('Operatsion harajatlar'), 'operation row');
assert(facturaSrc.includes('Sirkoniy koronka'), 'zircon row');
assert(facturaSrc.includes('Metallokeramika'), 'metal ceramic row');
assert(facturaSrc.includes('Eslatma!'), 'eslatma footer');
assert(facturaSrc.includes('data-factura-tooth'), 'arch marks selected teeth');
assert(facturaSrc.includes("2–3 oydan so'ng"), 'stage 2 timing');
assert(facturaSrc.includes('ifc-icon-screw'), 'left-column implant brand rows keep the screw icon');
assert(!facturaSrc.includes('ifc-icon-unit'), 'right-column Multi unit row has no decorative abutment icon');
assert(!facturaSrc.includes('ifc-icon-mini'), 'zirconia sub-rows have no decorative crown icons');
assert(!facturaSrc.includes('AbutmentIcon'), 'decorative Multi unit icon component is gone');
assert(!facturaSrc.includes('ImplantCrownIcon'), 'decorative zirconia crown icon component is gone');
assert(facturaSrc.includes("{ id: 'multi_unit', label: paper.multi, icon: null }"), 'Multi unit slot has no icon');

const cssSrc = fs.readFileSync(path.join(here, '../src/components/implants/implantWizard.css'), 'utf8');
const overlayCss = cssSrc.slice(
  cssSrc.indexOf('.implant-wizard-factura-overlay {'),
  cssSrc.indexOf('.implant-wizard-factura-sheet {')
);
assert(overlayCss.includes('z-index: 400'), 'overlay stacks above wizard dialog z-100');
assert(overlayCss.includes('pointer-events: auto'), 'overlay opts out of body pointer-events:none');
assert(overlayCss.includes('isolation: isolate'), 'overlay is its own stacking context');
const toolbarCss = cssSrc.slice(
  cssSrc.indexOf('.implant-wizard-factura-toolbar {'),
  cssSrc.indexOf('.implant-wizard-factura-toolbar .implant-wizard-ghost')
);
assert(toolbarCss.includes('pointer-events: auto'), 'Yopish / Chop etish toolbar receives clicks');
assert(toolbarCss.includes('z-index: 30'), 'toolbar sits above the wizard dialog chrome');
assert(formSrc.includes("pointerEvents: 'auto'"), 'portal inline pointer-events survive the Radix body lock');
assert(formSrc.includes('data-testid="implant-wizard-factura-close"'), 'close button is addressable');
assert(formSrc.includes('data-testid="implant-wizard-factura-print"'), 'print button is addressable');
assert(cssSrc.includes('.implant-wizard-factura-teaser'), 'teaser styles');
assert(cssSrc.includes('margin-top: auto'), 'overlay sheet centers without clipping the top');
assert(cssSrc.includes('html.printing-implant-factura-overlay .implant-wizard-factura-overlay'), 'print targets the overlay');
assert(/@media print \{[\s\S]*\.implant-wizard-factura-toolbar/.test(cssSrc), 'print hides the factura toolbar without a helper class');
const facturaCss = fs.readFileSync(path.join(here, '../src/components/implants/implantFactura.css'), 'utf8');
assert(facturaCss.includes('overflow-wrap: break-word'), 'factura name cells wrap on word boundaries');
assert(facturaCss.includes('@media screen and (max-width: 430px)'), 'narrow screens use the mobile factura card layout');
assert(!facturaCss.includes('minmax(max-content, 1fr)'), 'mobile factura does not widen the brand column into a horizontal scroll');
assert(facturaCss.includes('text-overflow: ellipsis'), 'extreme brand names ellipsize instead of splitting');
assert(!facturaCss.includes('overflow-wrap: anywhere'), 'factura does not break names anywhere');
assert(!facturaCss.includes('word-break: break-all'), 'factura does not break names at every letter');
const facturaPrintCss = facturaCss.slice(facturaCss.indexOf('@media print {'));
assert(facturaPrintCss.includes('html.printing-implant-factura .ifc-label-main'), 'print styles target service labels');
assert(/html\.printing-implant-factura \.ifc-label-main \{[\s\S]*?white-space:\s*normal/.test(facturaPrintCss), 'print service labels may wrap');
assert(/html\.printing-implant-factura \.ifc-label-main \{[\s\S]*?overflow-wrap:\s*normal/.test(facturaPrintCss), 'print service labels wrap only at word boundaries');
assert(!/html\.printing-implant-factura \.ifc-label-main \{[\s\S]{0,180}white-space:\s*nowrap/.test(facturaPrintCss), 'print service labels are not forced onto one line');
assert(!facturaPrintCss.includes('overflow-wrap: break-word'), 'print does not break words mid-word');
assert(!facturaPrintCss.includes('word-break: break-all'), 'print does not break words at every letter');
assert(facturaPrintCss.includes('word-break: keep-all'), 'print zirconia heading keeps whole words');
assert(facturaPrintCss.includes('grid-template-columns: min-content minmax(0, 1fr)'), 'print zirconia heading sizes to whole words');
assert(!/ifc-family \{[\s\S]{0,80}grid-template-columns:\s*68px/.test(facturaPrintCss), 'print zirconia heading is not a fixed 68px column');
assert(facturaPrintCss.includes('.ifc-sublabel-lead'), 'print splits the zirconia name onto its own line');
assert(facturaPrintCss.includes('.ifc-sublabel-rest'), 'print keeps the zirconia crown word with its variant');
assert(facturaPrintCss.includes('display: flex !important'), 'print zirconia sub-row uses the flex container');
assert(facturaPrintCss.includes('flex: 1 1 0'), 'print zirconia label can shrink without covering the price');
assert(facturaPrintCss.includes('flex: 0 0 auto'), 'print zirconia price stays at its content width');
assert(facturaPrintCss.includes('padding-left: 4px'), 'print zirconia price keeps at least 4px before the amount');
assert(facturaPrintCss.includes('gap: 4px'), 'print zirconia sub-row keeps a 4px gap');
assert(facturaPrintCss.includes('width: 194mm'), 'print sheet keeps A4 content width on narrow viewports');
assert(/ifc-sublabel small \{[\s\S]*?font-size:\s*7\.5px/.test(facturaPrintCss), 'print zirconia sub-label stays at least 7px');
assert(facturaPrintCss.includes('.ifc-money'), 'print money amounts stay on one line');
assert(facturaCss.includes('.ifc-money'), 'money amounts use a nowrap token');
assert(facturaPrintCss.includes('flex-shrink: 0'), 'print price/qty/total cells do not shrink');
assert(/\.ifc-price,[\s\S]*?white-space:\s*nowrap/.test(facturaPrintCss), 'print price cells stay on one line');
const printBlock = cssSrc.slice(cssSrc.indexOf('html.printing-implant-factura-overlay,'));
assert(printBlock.includes('body > *:not(.implant-wizard-factura-overlay)'), 'print hides wizard chrome and other body children');
assert(printBlock.includes('position: static !important'), 'printed factura stays in flow at the top of the page');
assert(printBlock.includes('overflow: visible !important'), 'print releases the 100dvh overflow clip');
assert(!/top:\s*0[\s\S]{0,120}inset:\s*auto/.test(printBlock), 'inset shorthand must not cancel a top offset on the print overlay');
const overlayPos = printBlock.slice(printBlock.lastIndexOf('html.printing-implant-factura-overlay .implant-wizard-factura-overlay {'));
const overlayPosRule = overlayPos.slice(0, overlayPos.indexOf('}'));
assert(overlayPosRule.includes('position: static !important'), 'print overlay rule is in normal flow');
assert(!overlayPosRule.includes('position: absolute'), 'print overlay must not be taken out of flow');

const stickerCrowns = {
  extra_services: ['extraction', 'surgical_guide', 'metal_crown', 'temp_crown', 'zirkon_crown', 'emax_crown', 'standard_abutment', 'healing_abutment'],
  extra_service_prices: {
    extraction: 150000,
    surgical_guide: 500000,
    temp_crown: 200000,
    standard_abutment: 300000,
    healing_abutment: 100000,
    metal_crown: 800000,
    zirkon_crown: 1500000,
    emax_crown: 1800000,
  },
  tooth_numbers: ['26', '43'],
  tooth_data_map: {
    26: { price: 1500000, extraction: 'paid' },
    43: { price: 1500000, extraction: 'paid' },
  },
  price: 3000000,
  factura: {
    stage1: [
      { id: 'implant', qty: 2, unitPrice: 1500000, total: 3000000, source: 'implant' },
      { id: 'extraction', qty: 2, unitPrice: 150000, total: 300000, source: 'extra' },
      { id: 'surgical_guide', qty: 1, unitPrice: 500000, total: 500000, source: 'extra' },
      { id: 'temp_crown', qty: 2, unitPrice: 200000, total: 400000, source: 'extra' },
      { id: 'standard_abutment', qty: 2, unitPrice: 300000, total: 600000, source: 'extra' },
      { id: 'healing_abutment', qty: 2, unitPrice: 100000, total: 200000, source: 'extra' },
    ],
    stage2: [
      { id: 'metal_crown', qty: 2, unitPrice: 800000, total: 1600000, source: 'extra' },
      { id: 'zirkon_crown', qty: 2, unitPrice: 1500000, total: 3000000, source: 'extra' },
      { id: 'emax_crown', qty: 2, unitPrice: 1800000, total: 3600000, source: 'extra' },
    ],
    stage1Total: 5000000,
    stage2Total: 8200000,
    grandTotal: 13200000,
  },
};
const linked = buildLinkedServiceModel(stickerCrowns);
const names = linked.rows.map((row) => row.service_id);
assert(!names.includes('metal_crown') && !names.includes('zirkon_crown') && !names.includes('emax_crown'), `catalog crowns must not be charged: ${names}`);
assert(names.includes('extraction') && names.includes('temp_crown') && names.includes('surgical_guide'), `kept real services ${names}`);
assert(implantCasePrice(stickerCrowns) === 5000000, `case price ${implantCasePrice(stickerCrowns)}`);
const tooth26 = linked.rows.filter((row) => row.tooth_number === '26' && row.scope !== 'case').reduce((sum, row) => sum + row.price, 0);
assert(tooth26 === 2250000, `shu tish ${tooth26}`);
const printed = facturaFromImplantRecord(stickerCrowns);
assert(printed.grandTotal === 5000000, `invoice total ${printed.grandTotal}`);
assert(printed.stage2.every((line) => !line.qty), 'unused crown rows stay qty 0');
assert(printed.stage2.every((line) => !line.unitPrice), 'unused crown rows stay blank');

const pair = buildFacturaDocument({
  date: '2026-10-05',
  patientName: 'Pair',
  clinicName: 'Ibrohim Dent',
  selectedFdis: ['26'],
  brandLabel: 'Dentium',
  implantUnitPrice: 1500000,
  extraServicesList: [
    { id: 'metal_crown', defaultPrice: 800000 },
    { id: 'zirkon_crown', defaultPrice: 1500000 },
  ],
  selectedServiceIds: ['metal_crown', 'zirkon_crown'],
  extraServicePrices: { metal_crown: 800000, zirkon_crown: 1500000 },
});
assert(pair.stage2.find((line) => line.id === 'metal_crown')?.qty === 1, 'explicit metal+zircon pair keeps metal');
assert(pair.stage2.find((line) => line.id === 'zirkon_crown')?.qty === 1, 'explicit metal+zircon pair keeps zircon');

const custom = buildFacturaDocument({
  date: '2026-10-05',
  patientName: 'Custom',
  clinicName: 'Ibrohim Dent',
  selectedFdis: ['26'],
  brandLabel: 'Dentium',
  implantUnitPrice: 1500000,
  extraServicesList: [
    { id: 'metal_crown', defaultPrice: 800000 },
    { id: 'zirkon_crown', defaultPrice: 1500000 },
    { id: 'emax_crown', defaultPrice: 1800000 },
  ],
  selectedServiceIds: ['metal_crown', 'zirkon_crown', 'emax_crown'],
  extraServicePrices: { metal_crown: 800000, zirkon_crown: 1700000, emax_crown: 1800000 },
});
assert(custom.stage2.find((line) => line.id === 'zirkon_crown')?.qty === 1, 'custom crown price keeps an explicit full set');
assert(custom.grandTotal > 1500000 + 800000 + 1700000 + 1800000 - 1, 'custom full set is summed');

// Step-2 soni stepper: only the whitelisted services (by id or by name, spelling-tolerant).
[
  'Zirkon koronka', 'E-Max Press Karonka', 'Standart Abutment', 'Multi-unit Abatment', 'Zaglushka (Cover screw)',
  'Vaqtinchalik toj (Provisional)', 'Metallokeramika Karonka', 'Vinir (E-Max Press)',
].forEach((name) => assert(isQtyStepperService({ id: 'extra_x', name }), `qty stepper for ${name}`));
[
  'Individual Zirkon Abutment', 'Formik (Healing Abutment)', 'Jarrohlik shabloni', 'Ochiq sinus-lifting',
  'Atravmatik tish olish', 'Bone graft', 'PRF / A-PRF', 'Titan karkas',
].forEach((name) => assert(!isQtyStepperService({ id: 'extra_x', name }), `no qty stepper for ${name}`));
assert(isQtyStepperService('zirkon_crown') && isQtyStepperService('cover_screw') && !isQtyStepperService('healing_abutment'), 'qty stepper ids');
// price × soni once: a whitelisted line with an edited soni is not multiplied again.
const qtyDoc = buildFacturaDocument({
  selectedFdis: ['11', '24'],
  toothLines: [{ fdi: '11', brand: 'Straumann' }, { fdi: '24', brand: 'Neodent' }],
  toothPrices: { 11: 9000000, 24: 4000000 },
  extraServicesList: [{ id: 'standard_abutment', label: 'Standart abutment', defaultPrice: 300000 }, { id: 'surgical_guide', label: 'Jarrohlik shabloni', defaultPrice: 500000 }],
  selectedServiceIds: ['standard_abutment', 'surgical_guide'],
  extraServicePrices: {},
  edits: { standard_abutment: { qty: 3 }, surgical_guide: { qty: 1 } },
});
const abut = qtyDoc.stage1.find((line) => line.id === 'standard_abutment');
assert(abut && abut.qty === 3 && abut.total === 900000, `abutment soni ${abut?.qty} ${abut?.total}`);
assert(qtyDoc.stage1.find((line) => line.id === 'surgical_guide')?.total === 500000, 'plain service soni 1');

await assertPrintLabelGaps();

console.log('assert-implant-factura: ok');

async function assertPrintLabelGaps() {
  const { spawn } = await import('node:child_process');
  const { chromium } = await import('playwright');
  const previewHtml = path.join(here, '../factura-print-assert.html');
  const previewJsx = path.join(here, '../src/devFacturaPrintAssert.jsx');
  const port = 5177;
  const base = `http://127.0.0.1:${port}`;
  fs.writeFileSync(previewHtml, `<!DOCTYPE html><html><body><div id="root"></div><script type="module" src="/src/devFacturaPrintAssert.jsx"></script></body></html>`);
  fs.writeFileSync(previewJsx, `import React from 'react';
import ReactDOM from 'react-dom/client';
import ImplantWizardFactura from '@/components/implants/ImplantWizardFactura.jsx';
import { buildFacturaDocument } from '@/components/implants/implantFactura.js';
import '@/index.css';
const lang = new URLSearchParams(location.search).get('lang') || 'uz';
localStorage.setItem('app_language', lang);
const extras = [
  { id: 'bone_graft', defaultPrice: 300000 },
  { id: 'multi_unit', defaultPrice: 500000 },
  { id: 'temp_crown', defaultPrice: 265000 },
  { id: 'extraction', defaultPrice: 250000 },
];
const snapshot = buildFacturaDocument({
  date: '2026-12-26',
  patientName: 'Ali Valiyev',
  clinicName: 'EvroDent',
  selectedFdis: ['16', '26', '36', '46'],
  brandLabel: 'Osstem',
  implantUnitPrice: 1500000,
  toothLines: [
    { fdi: '16', brand: 'Osstem', diameter: '4.5', length: '10' },
    { fdi: '26', brand: 'Straumann', diameter: '4.1', length: '10' },
    { fdi: '36', brand: 'Nobel Biocare', diameter: '4.3', length: '11.5' },
    { fdi: '46', brand: 'Megagen', diameter: '4.5', length: '10' },
  ],
  extraServicesList: extras,
  selectedServiceIds: extras.map((row) => row.id),
  extraServicePrices: Object.fromEntries(extras.map((row) => [row.id, row.defaultPrice])),
  extractionFdis: ['36'],
  edits: {
    zircon_std: { qty: 1, unitPrice: 1200000 },
    zircon_est: { qty: 1, unitPrice: 1500000 },
    zircon_pre: { qty: 1, unitPrice: 2200000 },
  },
});
ReactDOM.createRoot(document.getElementById('root')).render(
  <ImplantWizardFactura snapshot={snapshot} clinicName="EvroDent" catalogBrands={[{ name: 'Osstem' }, { name: 'Dentium' }, { name: 'Straumann' }, { name: 'Megagen' }, { name: 'Nobel Biocare' }]} showPrintButton={false} />
);
`);

  const vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: path.join(here, '..'),
    stdio: 'ignore',
  });
  const waitForServer = async () => {
    const start = Date.now();
    while (Date.now() - start < 30000) {
      try {
        const res = await fetch(`${base}/factura-print-assert.html`);
        if (res.ok) return;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error('print assert vite server did not start');
  };

  let browser;
  try {
    await waitForServer();
    browser = await chromium.launch({ headless: true });
    const expectedWords = {
      uz: ['Sirkoniy', 'koronka', 'standart', 'estetik', 'premium', 'Vaqtinchalik', 'PMMA'],
      ru: ['Циркониевая', 'коронка', 'стандарт', 'эстетик', 'премиум', 'Временная', 'PMMA'],
      en: ['Zirconia', 'crown', 'standard', 'esthetic', 'premium', 'Temporary', 'PMMA'],
    };
    for (const lang of ['uz', 'ru', 'en']) {
      for (const width of [375, 1280]) {
        const page = await browser.newPage({ viewport: { width, height: 1800 } });
        await page.goto(`${base}/factura-print-assert.html?lang=${lang}`, { waitUntil: 'networkidle' });
        await page.waitForSelector('[data-testid="implant-wizard-factura"]');
        await page.emulateMedia({ media: 'print' });
        await page.evaluate(() => document.documentElement.classList.add('printing-implant-factura'));
        const pdfPath = path.join('/tmp', `factura-print-assert-${lang}-${width}.pdf`);
        await page.pdf({
          path: pdfPath,
          format: 'A4',
          printBackground: true,
          margin: { top: '8mm', bottom: '8mm', left: '8mm', right: '8mm' },
        });
        const pdf = fs.readFileSync(pdfPath);
        const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
        assert(pages === 1, `${lang} ${width} print stays 1 page, got ${pages}`);
        const text = spawnSyncText(pdfPath);
        const flat = text.replace(/\s+/g, ' ');
        for (const word of expectedWords[lang]) {
          assert(flat.includes(word), `${lang} ${width} print keeps whole word ${word}`);
        }
        assertPdfGlyphGap(pdfPath, `${lang} ${width}`, expectedWords[lang]);
        const gaps = await page.evaluate(() => [...document.querySelectorAll('.ifc-row:not(.ifc-colhead), .ifc-subrow')].flatMap((row) => {
          const label = row.querySelector('.ifc-label-main, .ifc-sublabel small');
          const price = row.querySelector('.ifc-price');
          if (!label || !price) return [];
          const rects = [...label.getClientRects()];
          const right = Math.max(0, ...rects.map((rect) => rect.right));
          return [{ text: label.textContent.trim(), gap: price.getBoundingClientRect().left - right }];
        }));
        for (const row of gaps) {
          assert(row.gap >= 4, `${lang} ${width} print gap ${row.gap.toFixed(1)}px for ${row.text}`);
        }
        await page.close();
      }
    }
  } finally {
    if (browser) await browser.close();
    vite.kill('SIGTERM');
    fs.rmSync(previewHtml, { force: true });
    fs.rmSync(previewJsx, { force: true });
  }
}

function spawnSyncText(pdfPath) {
  return execFileSync('pdftotext', ['-layout', pdfPath, '-'], { encoding: 'utf8' });
}

function assertPdfGlyphGap(pdfPath, label, labelWords) {
  const bbox = execFileSync('pdftotext', ['-bbox-layout', pdfPath, '-'], { encoding: 'utf8' });
  const words = [...bbox.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)]
    .map((match) => ({
      x0: Number(match[1]),
      y0: Number(match[2]),
      x1: Number(match[3]),
      y1: Number(match[4]),
      text: match[5],
    }));
  const labels = new Set(labelWords);
  for (const word of words) {
    const bare = word.text.replace(/[()]/g, '');
    if (!labels.has(word.text) && !labels.has(bare) && !/[A-Za-zА-Яа-яЁё)]$/.test(word.text)) continue;
    if (!labels.has(word.text) && !labels.has(bare)) continue;
    const cy = (word.y0 + word.y1) / 2;
    const next = words
      .filter((other) => other !== word && Math.abs(((other.y0 + other.y1) / 2) - cy) < 4 && other.x0 >= word.x1 - 0.2)
      .sort((a, b) => a.x0 - b.x0)[0];
    if (next && /^\d/.test(next.text)) {
      assert(next.x0 - word.x1 >= 2, `${label} print glyph gap ${(next.x0 - word.x1).toFixed(2)}pt between ${word.text} and ${next.text}`);
    }
  }
}
