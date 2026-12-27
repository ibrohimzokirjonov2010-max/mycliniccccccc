import { Printer } from 'lucide-react';
import {
  IMPLANT_WIZARD_FACTURA_MARKER,
  formatSom,
  isImplantLine,
  resolveClinicTitle,
  toDMY,
  printImplantFactura,
} from './implantFactura';
import ImplantFacturaJaw from './ImplantFacturaJaw';
import EvroDentFacturaLogo from './EvroDentFacturaLogo';
import { translate } from '@/i18n/translate';
import './implantWizard.css';
import './implantFactura.css';

const CATALOG_BRANDS = [
  { key: 'osstem', label: 'Osstem' },
  { key: 'dentium', label: 'Dentium' },
  { key: 'straumann', label: 'Straumann' },
  { key: 'megagen', label: 'Megagen' },
  { key: 'nobel', label: 'Nobel Biocare' },
];

/** The paper sheet always shows at least this many implant brand rows (blank ones are for handwriting). */
const MIN_BRAND_ROWS = 5;

function paperCopy() {
  // Printed-sheet source labels kept for the factura guard:
  // Tish qatori formulasi; Suyak material; Vaqtinchalik koronka PMMA;
  // Operatsion harajatlar; Sirkoniy koronka; Metallokeramika; Eslatma!;
  // 2–3 oydan so'ng
  return {
    date: translate('common.date'),
    patient: translate('remaining.implants.patientFallback'),
    noPatient: translate('implants.wizard.factura.noPatient'),
    formula: translate('implants.wizard.factura.formula'),
    overall: translate('implants.wizard.factura.overall'),
    implants: translate('implants.wizard.implantUnit'),
    stage1: translate('implants.wizard.factura.stage1'),
    stage2: translate('implants.wizard.factura.stage2'),
    stage2When: translate('implants.wizard.factura.stage2Hint'),
    type: translate('remaining.implants.factura.type'),
    price: translate('implants.wizard.factura.price'),
    qty: translate('implants.wizard.factura.qty'),
    total: translate('remaining.implants.factura.total'),
    each: translate('implants.wizard.factura.qtyShort'),
    gram: 'gr',
    gramUnit: 'gr.',
    bone: translate('remaining.implants.factura.bone'),
    boneUnit: '0.1 gr',
    multi: 'Multi unit',
    pmma: translate('remaining.implants.factura.pmma'),
    extract: translate('remaining.implants.factura.extract'),
    treat: translate('remaining.implants.factura.treat'),
    operation: translate('remaining.implants.factura.operation'),
    operationHint: translate('remaining.implants.factura.operationHint'),
    titan: translate('implants.wizard.factura.titanFrame'),
    veneer: translate('implants.services.veneer'),
    metal: translate('remaining.implants.factura.metal'),
    zircon: translate('remaining.implants.factura.zircon'),
    zirconStd: translate('implants.wizard.factura.zirconStd'),
    zirconEst: translate('implants.wizard.factura.zirconEst'),
    zirconPre: translate('implants.wizard.factura.zirconPre'),
    notice: translate('implants.wizard.factura.notice'),
    notice1: translate('remaining.implants.factura.notice1'),
    notice2: translate('remaining.implants.factura.notice2'),
    som: translate('common.currency'),
    print: translate('common.print'),
    crmSystem: translate('implants.wizard.factura.crmSystem'),
    service: translate('remaining.implants.serviceFallback'),
    emax: translate('implants.services.emax_crown'),
    stageSplit: translate('remaining.implants.factura.stageSplit'),
  };
}

function rightSlots() {
  const paper = paperCopy();
  return [
    { id: 'multi_unit', label: paper.multi, icon: null },
    { id: 'temp_crown', label: paper.pmma, icon: null },
    { id: 'extraction', label: paper.extract, icon: null },
  ];
}

const ZIRCON_IDS = new Set(['zirkon_crown', 'zircon_crown', 'zircon_std', 'zircon_est', 'zircon_pre']);
const STAGE2_LEFT_IDS = new Set(['titan_frame', 'veneer']);
const GRAFT_EXTRA_IDS = ['membrane', 'nkr', 'prf', 'sst'];

function normBrand(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function sameBrand(a, b) {
  const x = normBrand(a);
  const y = normBrand(b);
  if (!x || !y) return false;
  return x === y || x.startsWith(y) || y.startsWith(x);
}

function paperServiceLabel(line) {
  const paper = paperCopy();
  const id = line?.id;
  if (id === 'bone_graft') return paper.bone;
  if (id === 'temp_crown') return paper.pmma;
  if (id === 'multi_unit') return paper.multi;
  if (id === 'extraction') return paper.extract;
  if (id === 'operation_fee') return paper.operation;
  if (id === 'titan_frame') return paper.titan;
  if (id === 'veneer') return paper.veneer;
  if (id === 'metal_crown') return paper.metal;
  if (id === 'zirkon_crown' || id === 'zircon_crown') return paper.zircon;
  if (id === 'zircon_std') return paper.zirconStd;
  if (id === 'zircon_est') return paper.zirconEst;
  if (id === 'zircon_pre') return paper.zirconPre;
  if (id === 'emax_crown') return paper.emax;
  return line?.label || paper.service;
}

function digitsOf(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits === '' ? 0 : Number(digits);
}

function MoneyText({ value }) {
  return <span className="ifc-money">{formatSom(value)}</span>;
}

function splitParenLabel(label) {
  const match = String(label || '').match(/^(.*?)\s+(\([^)]+\))$/);
  if (!match) return { name: label, variant: '' };
  return { name: match[1], variant: match[2] };
}

function splitPrintSubLabel(label) {
  const { name, variant } = splitParenLabel(label);
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return { lead: name || '', rest: variant };
  }
  return {
    lead: words[0],
    rest: [...words.slice(1), variant].filter(Boolean).join(' '),
  };
}

function NowrapMoneyText({ text }) {
  const parts = String(text || '').split(/(\d{1,3}(?: \d{3})+)/g);
  return parts.map((part, index) => (
    /^\d/.test(part)
      ? <span key={`${part}-${index}`} className="ifc-money">{part}</span>
      : part
  ));
}

function MoneyCell({ value, onChange, label }) {
  if (!onChange) {
    return <span className="ifc-num ifc-num-price">{Number(value) ? <MoneyText value={value} /> : ''}</span>;
  }
  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={`${label} ${paperCopy().price}`}
      value={Number(value) ? formatSom(value) : ''}
      onChange={(e) => onChange(digitsOf(e.target.value))}
      className="ifc-input ifc-input-money"
    />
  );
}

function QtyCell({ value, onChange, label }) {
  if (!onChange) {
    return <span className="ifc-num ifc-num-qty">{Number(value) ? String(value) : ''}</span>;
  }
  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={`${label} ${paperCopy().qty}`}
      value={Number(value) ? String(value) : ''}
      onChange={(e) => onChange(digitsOf(e.target.value))}
      className="ifc-input ifc-input-qty"
    />
  );
}

/** Dark-blue implant screw, as printed next to each brand on the paper sheet. */
function ScrewIcon() {
  return (
    <svg className="ifc-icon ifc-icon-screw" viewBox="0 0 12 22" aria-hidden="true">
      <rect x="2.6" y="0.8" width="6.8" height="3" rx="0.9" fill="#2b3a67" />
      <path d="M2 4.6h8l-1.2 13.2c-.1 1.6-1.2 3.2-2.8 3.2s-2.7-1.6-2.8-3.2L2 4.6Z" fill="#23315c" />
      <path d="M3.4 5.4h1.6l-.5 13.4c-.6-.4-.9-1-1-1.8L3.4 5.4Z" fill="#6f84c2" opacity="0.65" />
      <path d="M2.2 7.4l7.6 1.1M2.4 10.2l7.2 1.1M2.6 13l6.8 1.1M2.9 15.8l6.2 1" stroke="#0f1838" strokeWidth="0.6" />
    </svg>
  );
}

function RowIcon({ name }) {
  if (name === 'screw') return <ScrewIcon />;
  return null;
}

function ColumnHead() {
  const paper = paperCopy();
  return (
    <div className="ifc-row ifc-colhead" aria-hidden="true">
      <span>{paper.type}:</span>
      <span>{paper.price}:</span>
      <span />
      <span>{paper.qty}:</span>
      <span />
      <span>{paper.total}:</span>
    </div>
  );
}

function Label({ item, label }) {
  return (
    <span className={`ifc-label${item.icon ? ' has-icon' : ''}`}>
      <RowIcon name={item.icon} />
      <span className="ifc-label-text">
        <span className="ifc-label-main">
          {label}
          {item.modelLine ? <span className="ifc-model-line"> · {item.modelLine}</span> : null}
        </span>
        {item.teethLine ? <small className="ifc-teeth-line">{item.teethLine}</small> : null}
        {item.hint ? <small className="ifc-hint-line">{item.hint}</small> : null}
      </span>
      {item.gram ? <span className="ifc-per">{paperCopy().boneUnit} =</span> : null}
    </span>
  );
}

function Cells({ line, item, onEdit, label }) {
  const editPrice = onEdit && line ? (v) => onEdit(line.id, 'unitPrice', v) : null;
  const editQty = onEdit && line && !item.fixedQty ? (v) => onEdit(line.id, 'qty', v) : null;
  const filled = line && Number(line.total) > 0;
  const unit = item.gram ? paperCopy().gramUnit : paperCopy().each;
  return (
    <>
      <span className="ifc-price">
        {line ? <MoneyCell value={line.unitPrice} onChange={editPrice} label={label} /> : <i className="ifc-dash" />}
      </span>
      <span className="ifc-op">×</span>
      <span className="ifc-box ifc-box-qty">
        {line ? <QtyCell value={line.qty} onChange={editQty} label={label} /> : null}
      </span>
      <span className="ifc-unit">{unit} =</span>
      <span className="ifc-box ifc-box-sum">
        {filled ? <span className="ifc-num ifc-num-total"><MoneyText value={line.total} /></span> : null}
      </span>
    </>
  );
}

function LineRow({ item, onEdit }) {
  const { line } = item;
  const label = item.displayLabel || paperServiceLabel(line);
  const filled = Number(line.total) > 0;
  if (item.flat) {
    const editPrice = onEdit ? (v) => onEdit(line.id, 'unitPrice', v) : null;
    return (
      <div className={`ifc-row is-flat${filled ? ' is-filled' : ''}`} data-line-id={line.id}>
        <Label item={item} label={label} />
        <span className="ifc-op">=</span>
        <span className="ifc-box ifc-box-sum ifc-box-flat">
          <MoneyCell value={line.unitPrice} onChange={editPrice} label={label} />
        </span>
      </div>
    );
  }
  return (
    <div className={`ifc-row${filled ? ' is-filled' : ''}`} data-line-id={line.id}>
      <Label item={item} label={label} />
      <Cells line={line} item={item} onEdit={onEdit} label={label} />
    </div>
  );
}

function BlankRow(item) {
  return (
    <div className="ifc-row is-blank">
      <Label item={item} label={item.label} />
      <Cells line={null} item={item} label={item.label} />
    </div>
  );
}

function FamilyBox({ item, onEdit }) {
  return (
    <div className="ifc-family" data-family={item.label}>
      <p className="ifc-family-title">{item.label}</p>
      <div className="ifc-family-box">
        {item.rows.length === 0 ? (
          <div className="ifc-subrow is-blank">
            <span className="ifc-sublabel" />
            <Cells line={null} item={{}} label={item.label} />
          </div>
        ) : null}
        {item.rows.map((row) => {
          const label = paperServiceLabel(row.line);
          // A single generic zirconia line needs no sub-label: the box title already says it.
          const subLabel = label === item.label ? '' : label;
          const parts = splitPrintSubLabel(subLabel);
          return (
            <div key={row.line.id} className={`ifc-subrow${Number(row.line.total) > 0 ? ' is-filled' : ''}`} data-line-id={row.line.id}>
              <span className="ifc-sublabel">
                {subLabel ? (
                  <small>
                    <span className="ifc-sublabel-lead">{parts.lead}</span>
                    {parts.rest ? <span className="ifc-sublabel-rest"> {parts.rest}</span> : null}
                  </small>
                ) : null}
              </span>
              <Cells line={row.line} item={row} onEdit={onEdit} label={label} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BlankFlatRow(item) {
  return (
    <div className="ifc-row is-flat is-blank">
      <Label item={item} label={item.label} />
      <span className="ifc-op">=</span>
      <span className="ifc-box ifc-box-sum ifc-box-flat" />
    </div>
  );
}

function RenderItem({ item, onEdit }) {
  if (item.type === 'blank') return <BlankRow {...item} />;
  if (item.type === 'blankFlat') return <BlankFlatRow {...item} />;
  if (item.type === 'family') return <FamilyBox item={item} onEdit={onEdit} />;
  return <LineRow item={item} onEdit={onEdit} />;
}

function take(byId, used, id) {
  const line = byId.get(id);
  if (!line || used.has(id)) return null;
  used.add(id);
  return line;
}

function resolveCatalogBrands(catalogBrands) {
  if (!Array.isArray(catalogBrands) || catalogBrands.length === 0) return CATALOG_BRANDS;
  return catalogBrands
    .map((brand) => {
      const label = String(brand.label || brand.name || '').trim();
      return { key: normBrand(label), label };
    })
    .filter((row) => row.label);
}

function implantTeeth(line) {
  return Array.isArray(line.teeth) && line.teeth.length
    ? line.teeth
    : (line.fdis || []).map((fdi) => ({ fdi, size: '' }));
}

function implantHint(line) {
  return implantTeeth(line).map((tooth) => [`#${tooth.fdi}`, tooth.size].filter(Boolean).join(' ')).join(' · ');
}

function implantModelLine(line) {
  return [...new Set(implantTeeth(line).map((tooth) => String(tooth.size || '').trim()).filter(Boolean))].join(', ');
}

function implantTeethLine(line) {
  return implantTeeth(line).map((tooth) => `#${tooth.fdi}`).join(', ');
}

export function partitionStage1(lines, catalogBrands) {
  const all = (lines || []).filter(Boolean);
  const byId = new Map(all.map((line) => [line.id, line]));
  const used = new Set();
  const left = [];

  const implants = all.filter((line) => isImplantLine(line));
  implants.forEach((line) => {
    used.add(line.id);
    left.push({
      type: 'line',
      line,
      displayLabel: line.brand || line.label || 'Implant',
      hint: implantHint(line),
      modelLine: implantModelLine(line),
      teethLine: implantTeethLine(line),
      icon: 'screw',
      fixedQty: true,
    });
  });
  const spare = resolveCatalogBrands(catalogBrands)
    .filter((row) => !implants.some((line) => sameBrand(line.brand || line.label, row.label)));
  spare.slice(0, Math.max(0, MIN_BRAND_ROWS - implants.length)).forEach((row) => {
    left.push({ type: 'blank', label: row.label, icon: 'screw' });
  });

  const bone = take(byId, used, 'bone_graft');
  if (bone) {
    const sub = String(bone.label || '').trim();
    left.push({ type: 'line', line: bone, hint: sub && sub !== paperCopy().bone ? sub : '', gram: true, icon: null });
  } else {
    left.push({ type: 'blank', label: paperCopy().bone, gram: true, icon: null });
  }
  GRAFT_EXTRA_IDS.forEach((id) => {
    const line = take(byId, used, id);
    if (line) left.push({ type: 'line', line, icon: null });
  });

  const right = [];
  rightSlots().forEach((slot) => {
    const line = take(byId, used, slot.id);
    if (line) right.push({ type: 'line', line, icon: slot.icon });
    else right.push({ type: 'blank', label: slot.label, icon: slot.icon });
  });

  const davolash = all.find((line) => (
    !used.has(line.id)
    && line.id !== 'operation_fee'
    && (line.id === 'davolash' || /davolash/i.test(line.label || ''))
  ));
  if (davolash) {
    used.add(davolash.id);
    right.push({ type: 'line', line: davolash, icon: null });
  } else {
    right.push({ type: 'blank', label: paperCopy().treat, icon: null });
  }

  all.forEach((line) => {
    if (used.has(line.id) || line.id === 'operation_fee') return;
    used.add(line.id);
    right.push({ type: 'line', line, icon: null });
  });

  const operation = take(byId, used, 'operation_fee');
  if (operation) {
    right.push({ type: 'line', line: operation, flat: true, hint: paperCopy().operationHint, icon: null });
  } else {
    right.push({ type: 'blankFlat', label: paperCopy().operation, hint: paperCopy().operationHint, icon: null });
  }
  return { left, right };
}

export function partitionStage2(lines) {
  const all = (lines || []).filter(Boolean);
  const byId = new Map(all.map((line) => [line.id, line]));
  const used = new Set();
  const left = [];
  [['titan_frame', paperCopy().titan], ['veneer', paperCopy().veneer]].forEach(([id, label]) => {
    const line = take(byId, used, id);
    if (line) left.push({ type: 'line', line, icon: null });
    else left.push({ type: 'blank', label, icon: null });
  });

  const right = [];
  const metal = take(byId, used, 'metal_crown');
  if (metal) right.push({ type: 'line', line: metal, icon: null });
  else right.push({ type: 'blank', label: paperCopy().metal, icon: null });
  const emax = take(byId, used, 'emax_crown');
  if (emax) right.push({ type: 'line', line: emax, icon: null });

  const zircon = all.filter((line) => ZIRCON_IDS.has(line.id) && !used.has(line.id));
  zircon.forEach((line) => used.add(line.id));
  // Paper: "Sirkoniy koronka" with its crown rows inside a rounded box.
  right.push({
    type: 'family',
    label: paperCopy().zircon,
    rows: zircon.map((line) => ({ type: 'line', line, icon: null })),
  });

  all.forEach((line) => {
    if (used.has(line.id) || STAGE2_LEFT_IDS.has(line.id)) return;
    used.add(line.id);
    left.push({ type: 'line', line, icon: null });
  });
  return { left, right };
}

function TotalBox({ value }) {
  return (
    <span className="ifc-total-box">
      <span>{paperCopy().overall}:</span>
      <strong>
        {Number(value) > 0 ? (
          <>
            <MoneyText value={value} /> <small>{paperCopy().som}</small>
          </>
        ) : null}
      </strong>
    </span>
  );
}

/** Paper rows are roughly equal height; balance the shorter column with ruled blank lines. */
function rowWeight(item) {
  if (item.type === 'family') return Math.max(1, item.rows.length) * 0.9 + 0.4;
  return 1;
}

function fillerCount(own, other) {
  const a = own.reduce((sum, item) => sum + rowWeight(item), 0);
  const b = other.reduce((sum, item) => sum + rowWeight(item), 0);
  return Math.max(0, Math.round(b - a));
}

function StageColumns({ parts, onEdit, keyPrefix }) {
  const columns = [
    [parts.left, parts.right, 'l'],
    [parts.right, parts.left, 'r'],
  ];
  return (
    <div className="ifc-cols">
      {columns.map(([items, other, side]) => (
        <div className="ifc-col" key={side}>
          <ColumnHead />
          {items.map((item, index) => (
            <RenderItem key={item.line?.id || `${keyPrefix}${side}-${item.label}-${index}`} item={item} onEdit={onEdit} />
          ))}
          {Array.from({ length: fillerCount(items, other) }, (_, index) => (
            <div key={`${keyPrefix}${side}-rule-${index}`} className="ifc-rule-line" aria-hidden="true" />
          ))}
        </div>
      ))}
    </div>
  );
}

export default function ImplantWizardFactura({
  snapshot,
  clinicName,
  onEdit,
  onPrint,
  showPrintButton = true,
  catalogBrands,
}) {
  if (!snapshot) return null;
  const title = resolveClinicTitle(clinicName || snapshot.clinic);
  const stage1 = partitionStage1(snapshot.stage1, catalogBrands);
  const stage2 = partitionStage2(snapshot.stage2);
  const toothLines = snapshot.toothLines || [];
  const teeth = (snapshot.teeth || []).map(String);
  const extractionFdis = (snapshot.extraction_fdis || []).map(String);
  const stage1Total = Number(snapshot.stage1Total) || 0;
  const stage2Total = Number(snapshot.stage2Total) || 0;
  const grandTotal = Number(snapshot.grandTotal) || stage1Total + stage2Total;
  const paper = paperCopy();

  return (
    <article
      className="implant-factura ifc-sheet"
      data-testid="implant-wizard-factura"
      data-implant-factura={IMPLANT_WIZARD_FACTURA_MARKER}
      data-implant-factura-card
      data-factura-layout="implant-center-paper"
      data-factura-total={grandTotal}
    >
      <div className="ifc-head">
        <div className="ifc-fields">
          <p className="ifc-field">
            <span>{paper.date}:</span>
            <strong className="ifc-ink">{toDMY(snapshot.date) || ''}</strong>
          </p>
          <p className="ifc-field">
            <span>{paper.patient}:</span>
            <strong className="ifc-ink">{snapshot.patient_name || paper.noPatient}</strong>
          </p>
        </div>
        <div className="ifc-brand">
          <div className="ifc-brand-mark">
            <EvroDentFacturaLogo />
            <div>
              <p className="ifc-clinic">{paper.crmSystem}</p>
              {title ? <p className="ifc-subtitle">{title}</p> : null}
            </div>
          </div>
          {showPrintButton ? (
            <button
              type="button"
              className="ifc-print"
              onClick={() => {
                if (typeof onPrint === 'function') {
                  onPrint();
                  return;
                }
                printImplantFactura();
              }}
              aria-label={paper.print}
            >
              <Printer className="w-3.5 h-3.5" />
              {paper.print}
            </button>
          ) : null}
        </div>
      </div>

      <section className="ifc-formula">
        <div className="ifc-formula-copy">
          <h4>{paper.formula}</h4>
          <p className="ifc-overall-label">{paper.overall}:</p>
          <div className="ifc-overall" data-testid="implant-factura-grand-total">
            {toothLines.length ? (
              <ul className="ifc-teeth ifc-ink" data-testid="implant-factura-teeth">
                {toothLines.map((row) => (
                  <li key={row.fdi}>
                    <b>#{row.fdi}</b>
                    <span>{row.brand || 'Implant'}</span>
                    {row.size ? <em>{row.size}</em> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ifc-teeth-plain ifc-ink">{teeth.map((fdi) => `#${fdi}`).join(', ')}</p>
            )}
            <strong className="ifc-overall-sum ifc-ink">
              {grandTotal > 0 ? <MoneyText value={grandTotal} /> : ''} <small>{paper.som}</small>
            </strong>
            <p className="ifc-overall-split">
              <NowrapMoneyText text={translate('remaining.implants.factura.stageSplit', { count: teeth.length, unit: paper.implants, stage1: formatSom(stage1Total), stage2: formatSom(stage2Total) })} />
            </p>
          </div>
        </div>
        <div className="ifc-jaw-wrap" data-testid="implant-factura-arch">
          <ImplantFacturaJaw implantedFdis={teeth} extractionFdis={extractionFdis} />
        </div>
      </section>

      <section className="ifc-stage" data-stage="1">
        <div className="ifc-bar">
          <h4>{paper.stage1}</h4>
          <TotalBox value={stage1Total} />
        </div>
        <StageColumns parts={stage1} onEdit={onEdit} keyPrefix="s1" />
      </section>

      <section className="ifc-stage" data-stage="2">
        <div className="ifc-bar">
          <h4>{paper.stage2}</h4>
          <span className="ifc-bar-mid">{paper.stage2When}</span>
          <TotalBox value={stage2Total} />
        </div>
        <StageColumns parts={stage2} onEdit={onEdit} keyPrefix="s2" />
      </section>

      <footer className="ifc-note">
        <strong>{paper.notice}</strong>
        <p>{paper.notice1}</p>
        <p>{paper.notice2}</p>
      </footer>
    </article>
  );
}
