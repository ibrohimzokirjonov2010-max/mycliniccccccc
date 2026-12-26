import { useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n/LanguageContext';
import { fdiChartImageFlip, fdiCrownDown, fdiGridTemplate, fdiLengthWeight } from '@/lib/fdiNotation';
import { getToothIllustrationSrc, resolveToothIllustrationKind } from '@/utils/toothIllustration';
import { buildImplantChartStatuses } from '@/lib/implantChartStatuses';
import {
  implantChartArcs,
  implantChartPatientType,
  implantChartToothRole,
} from '@/lib/implantFdiChart';

/**
 * Read-only "Tish joyi (FDI)" chart for the Implant detail page.
 *
 * Uses the same orderly 32-tooth FDI cross as Bemor profili → Tish kartasi
 * (upper 18→11 | 21→28, lower 38→31 | 41→48). Both arches stay visible.
 * Implant teeth keep the teal highlight and "#18" badge; clicking a case
 * tooth (or another case tab tooth) inspects that implant. Nothing here
 * writes to the database.
 */

const TEAL = '#14b8a6';


function toothArt(fdi, statuses) {
  const status = statuses?.[String(fdi)] || statuses?.[fdi];
  if (!status || status.status === 'healthy') {
    return { kind: 'healthy', marked: false, status: 'healthy' };
  }
  return {
    kind: resolveToothIllustrationKind(status) || status.illustrationKind || 'healthy',
    marked: true,
    status: status.status,
  };
}

function ImplantChartTooth({ fdi, isUpper, art, role, onSelect }) {
  const crownDown = fdiCrownDown(fdi);
  const clickable = role.selectable;
  return (
    <button
      type="button"
      onClick={() => { if (clickable) onSelect?.(String(fdi)); }}
      data-fdi={fdi}
      data-chart-status={art?.status || 'healthy'}
      data-implant-role={role.active ? 'active' : role.inCase ? 'case' : role.otherImplant ? 'other' : 'plain'}
      aria-pressed={role.inCase}
      aria-current={role.active ? 'true' : undefined}
      aria-label={`${fdi}`}
      title={`${fdi}`}
      className={cn(
        'compact-hit implant-fdi-tooth flex w-full min-w-0 max-w-full flex-col border-0 bg-transparent p-0',
        isUpper ? 'justify-end' : 'justify-start',
        clickable ? 'cursor-pointer' : 'cursor-default',
        role.inCase && 'is-case',
        role.active && 'is-active',
        role.otherImplant && 'is-other-implant',
      )}
      style={{ '--fdi-len': fdiLengthWeight(fdi) }}
    >
      {!isUpper && (
        <span className={cn('implant-fdi-num', role.inCase && 'is-case', role.active && 'is-active')} aria-hidden="true">
          {role.inCase ? `#${fdi}` : fdi}
        </span>
      )}
      <span
        className="tooth-face relative flex w-full max-w-full items-center justify-center overflow-hidden rounded-md"
        style={{
          boxSizing: 'border-box',
          alignItems: crownDown ? 'flex-end' : 'flex-start',
        }}
      >
        <img
          src={getToothIllustrationSrc(fdi, art?.kind || 'healthy')}
          alt=""
          draggable={false}
          className={cn('h-[94%] w-full max-w-full min-w-0 object-contain pointer-events-none', fdiChartImageFlip(fdi) && 'tooth-art-mirror')}
          style={{ objectPosition: crownDown ? 'center bottom' : 'center top' }}
        />
        {art?.kind === 'missing' && (
          <span className="absolute inset-0 flex items-center justify-center text-[11px] font-black text-rose-500 pointer-events-none" aria-hidden="true">✕</span>
        )}
      </span>
      {isUpper && (
        <span className={cn('implant-fdi-num', role.inCase && 'is-case', role.active && 'is-active')} aria-hidden="true">
          {role.inCase ? `#${fdi}` : fdi}
        </span>
      )}
    </button>
  );
}

function ChartHalf({ fdis, isUpper, statuses, roleFor, onSelect }) {
  return (
    <div className="odonto-quad" style={{ gridTemplateColumns: fdiGridTemplate(fdis) }}>
      {fdis.map((n) => (
        <ImplantChartTooth
          key={n}
          fdi={n}
          isUpper={isUpper}
          art={toothArt(n, statuses)}
          role={roleFor(n)}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

export default function ImplantToothChart({
  patientId,
  implants = [],
  caseFdis = [],
  selectableFdis = [],
  activeFdi = '',
  onSelectTooth,
  language = 'uz',
  className,
  hideLegend = false,
}) {
  const { t: tr } = useTranslation();
  const t = {
    implant: tr('remaining.implants.chart.implant'),
    natural: tr('remaining.implants.chart.natural'),
    missing: tr('remaining.implants.chart.missing'),
    right: tr('remaining.implants.chart.right'),
    left: tr('remaining.implants.chart.left'),
    hint: tr('remaining.implants.chart.hint'),
  };
  const [plans, setPlans] = useState([]);
  const [toothRecords, setToothRecords] = useState([]);

  useEffect(() => {
    let alive = true;
    if (!patientId) { setPlans([]); setToothRecords([]); return undefined; }
    (async () => {
      const [p, r] = await Promise.all([
        base44.entities.TreatmentPlan.filter({ patient_id: patientId }, '-created_date', 100).catch(() => []),
        base44.entities.ToothRecord.filter({ patient_id: patientId }, '-created_date', 100).catch(() => []),
      ]);
      if (!alive) return;
      setPlans(Array.isArray(p) ? p : []);
      setToothRecords(Array.isArray(r) ? r : []);
    })();
    return () => { alive = false; };
  }, [patientId]);

  const { statuses, implantFdis } = useMemo(
    () => buildImplantChartStatuses({ plans, toothRecords, implants }),
    [plans, toothRecords, implants],
  );

  const caseSet = useMemo(() => new Set((caseFdis || []).map(String)), [caseFdis]);
  const caseList = useMemo(() => [...caseSet], [caseSet]);
  const selectableSet = useMemo(() => new Set((selectableFdis || []).map(String)), [selectableFdis]);
  const otherImplants = useMemo(() => implantFdis.filter((f) => !caseSet.has(f)), [implantFdis, caseSet]);

  const patientType = useMemo(() => implantChartPatientType(caseList), [caseList]);
  const arcs = useMemo(() => implantChartArcs(patientType), [patientType]);

  const roleFor = (fdi) => implantChartToothRole(fdi, {
    caseFdis: caseList,
    activeFdi,
    selectableFdis: [...selectableSet],
    otherImplantFdis: otherImplants,
  });

  const handleSelect = (fdi) => {
    if (caseSet.has(String(fdi)) || selectableSet.has(String(fdi))) onSelectTooth?.(String(fdi));
  };

  return (
    <div
      className={cn('implant-fdi-chart w-full min-w-0', className)}
      data-testid="implant-tooth-chart"
      data-layout="profile-32"
      data-patient-type={patientType}
    >
      <div className="mx-auto w-full max-w-3xl min-w-0">
        <div className="odonto-fit-frame w-full min-w-0 select-none" data-compact="true" data-odonto-layout="cross">
          <div className="odonto-scroll">
            <div
              className="odonto-cross"
              data-fdi-upper-right={arcs.upperRight.join(',')}
              data-fdi-upper-left={arcs.upperLeft.join(',')}
              data-fdi-lower-left={arcs.lowerLeft.join(',')}
              data-fdi-lower-right={arcs.lowerRight.join(',')}
            >
              <div className="odonto-jaw-band">
                <span className="odonto-side odonto-side-r">{t.right}</span>
                <span className="odonto-side odonto-side-l">{t.left}</span>
                <div className="odonto-jaw odonto-jaw-upper">
                  <ChartHalf fdis={arcs.upperRight} isUpper statuses={statuses} roleFor={roleFor} onSelect={handleSelect} />
                  <div className="odonto-midline" aria-hidden="true" />
                  <ChartHalf fdis={arcs.upperLeft} isUpper statuses={statuses} roleFor={roleFor} onSelect={handleSelect} />
                </div>
              </div>
              <div className="odonto-bite-line" aria-hidden="true" />
              <div className="odonto-jaw-band">
                <span className="odonto-side odonto-side-r">{t.left}</span>
                <span className="odonto-side odonto-side-l">{t.right}</span>
                <div className="odonto-jaw odonto-jaw-lower">
                  <ChartHalf fdis={arcs.lowerLeft} isUpper={false} statuses={statuses} roleFor={roleFor} onSelect={handleSelect} />
                  <div className="odonto-midline" aria-hidden="true" />
                  <ChartHalf fdis={arcs.lowerRight} isUpper={false} statuses={statuses} roleFor={roleFor} onSelect={handleSelect} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {!hideLegend && (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-slate-100 px-1 pt-3 text-[11px] font-bold">
            <div className="flex items-center gap-1.5">
              <span
                className="inline-flex h-4 w-4 items-center justify-center rounded-md"
                style={{ background: 'rgba(20,184,166,0.2)', boxShadow: `inset 0 0 0 2px ${TEAL}` }}
              />
              <span className="font-semibold text-slate-700">{t.implant}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-4 w-4 rounded-md border border-slate-300 bg-white" />
              <span className="font-semibold text-slate-500">{t.natural}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-md border border-slate-300 bg-slate-50 text-[11px] leading-none text-rose-500">✕</span>
              <span className="font-semibold text-slate-500">{t.missing}</span>
            </div>
          </div>
          <p className="mt-1.5 text-center text-[10px] font-semibold text-slate-400">{t.hint}</p>
        </>
      )}
    </div>
  );
}

