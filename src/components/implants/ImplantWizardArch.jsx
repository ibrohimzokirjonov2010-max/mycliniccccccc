import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import './implantWizard.css';
import { ADULT_LOWER_ROW, ADULT_UPPER_ROW, fdiChartImageFlip, fdiCrownDown, fdiGridTemplate, fdiHalfTabLabel, fdiLengthWeight, fdiTeethSideMeta, fdiWidthWeight } from '@/lib/fdiNotation';
import { getToothIllustrationSrc, resolveToothIllustrationKind } from '@/utils/toothIllustration';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useTranslation } from '@/i18n/LanguageContext';

/** Same adult FDI order as the profile Tish kartasi. */
const UPPER_FDI = ADULT_UPPER_ROW;
const LOWER_FDI = ADULT_LOWER_ROW;

/** Profile implant status color — dot on the drawing, no digit. */
const IMPLANT_BADGE = '#64748B';

function toothArt(fdi, statuses) {
  const status = statuses?.[String(fdi)];
  if (!status || status.status === 'healthy') return { kind: 'healthy', marked: false, status: 'healthy' };
  return {
    kind: resolveToothIllustrationKind(status) || 'healthy',
    marked: true,
    status: status.status,
  };
}

function WizardTooth({ fdi, selected, active, onClick, art }) {
  const crownDown = fdiCrownDown(fdi);
  const picked = selected || active;
  return (
    <button
      type="button"
      onClick={() => onClick(String(fdi))}
      data-fdi={fdi}
      data-testid={`implant-wizard-tooth-${fdi}`}
      data-chart-status={art?.status || 'healthy'}
      aria-pressed={selected}
      aria-current={active ? 'true' : undefined}
      aria-label={`${fdi}`}
      title={`${fdi}`}
      className={cn(
        'compact-hit flex w-full min-w-0 max-w-full flex-col border-0 bg-transparent p-0 cursor-pointer',
        crownDown ? 'justify-end' : 'justify-start',
      )}
      style={{ '--fdi-len': fdiLengthWeight(fdi) }}
    >
      <span
        className="tooth-face relative flex w-full max-w-full items-center justify-center overflow-hidden rounded-md"
        style={{
          boxSizing: 'border-box',
          border: '2px solid transparent',
          background: 'transparent',
          boxShadow: picked ? 'inset 0 0 0 2px #0F172A' : (art?.marked ? 'inset 0 0 0 2px #4f46e5' : 'none'),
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
        {selected && (
          <span
            className={cn('tooth-status-dot', crownDown ? 'is-upper' : 'is-lower')}
            style={{ background: IMPLANT_BADGE }}
            aria-hidden="true"
          />
        )}
      </span>
    </button>
  );
}

function Half({ fdis, phone, selectedSet, activeFdi, onToggle, toothStatuses }) {
  return (
    <div
      className="odonto-quad"
      style={{
        gridTemplateColumns: phone
          ? fdis.map((n) => `minmax(40px, ${fdiWidthWeight(n)}fr)`).join(' ')
          : fdiGridTemplate(fdis),
      }}
    >
      {fdis.map((n) => (
        <WizardTooth
          key={n}
          fdi={n}
          selected={selectedSet.has(String(n))}
          active={String(activeFdi || '') === String(n)}
          art={toothArt(n, toothStatuses)}
          onClick={onToggle}
        />
      ))}
    </div>
  );
}

function splitAt(list) {
  return Math.ceil(list.length / 2);
}

/**
 * Profile-sized realistic tooth chart for the New Implant wizard.
 * Uses the same FDI order, width weights, illustrations, and tooth-face
 * metrics as Tish kartasi. Selection is an inset ring plus a number badge.
 */
export default function ImplantWizardArch({ selectedFdis = [], activeFdi = '', onToggle, scrollHint, toothStatuses = {} }) {
  const { t } = useTranslation();
  const phone = useIsMobile(768);
  const selectedSet = new Set((selectedFdis || []).map(String));
  const scrollRef = useRef(null);
  const [archHalf, setArchHalf] = useState('right');

  if (phone) {
    const right = archHalf === 'right';
    const up = right ? UPPER_FDI.slice(0, 8) : UPPER_FDI.slice(8);
    const lo = right ? LOWER_FDI.slice(0, 8) : LOWER_FDI.slice(8);
    const firstTab = fdiHalfTabLabel(UPPER_FDI.slice(0, 8), LOWER_FDI.slice(0, 8));
    const secondTab = fdiHalfTabLabel(UPPER_FDI.slice(8), LOWER_FDI.slice(8));
    const Row = ({ list, label, upper }) => {
      const meta = fdiTeethSideMeta(list);
      const side = meta.side === 'right' ? t('remaining.implants.arch.rightShort') : t('remaining.implants.arch.leftShort');
      const caption = `${label} (${side}) ${meta.range}`;
      return (
      <div className="flex items-stretch gap-1.5">
        <div className="w-[78px] shrink-0 rounded-xl bg-emerald-50 text-emerald-800 text-[12px] font-semibold flex items-center justify-center text-center leading-tight px-1" data-testid={upper ? 'arch-row-label-upper' : 'arch-row-label-lower'}>{caption}</div>
        <div className="flex-1 min-w-0 grid grid-cols-8 gap-0.5 rounded-xl bg-slate-50 px-1 py-1.5">
          {list.map((n) => {
            const sel = selectedSet.has(String(n));
            const act = String(activeFdi || '') === String(n);
            const art = toothArt(n, toothStatuses);
            return (
              <button key={n} type="button" data-fdi={n} data-testid={`implant-wizard-tooth-${n}`} data-chart-status={art.status} aria-pressed={sel} aria-label={`${n}`} onClick={() => onToggle(String(n))}
                className={cn('flex flex-col items-center rounded-lg min-h-[72px] pt-0.5', (sel || act) && 'bg-teal-50 ring-2 ring-[#0d9488]', art.marked && !sel && !act && 'ring-2 ring-indigo-400')}>
                <img src={getToothIllustrationSrc(n, art.kind)} alt="" draggable={false} className={cn('h-[52px] w-full object-contain pointer-events-none', fdiChartImageFlip(n) && 'tooth-art-mirror')} style={{ objectPosition: upper ? 'center bottom' : 'center top' }} />
                <span className={cn('mt-0.5 text-[13px] font-semibold tabular-nums', sel ? 'text-[#0d9488] font-extrabold' : art.marked ? 'text-indigo-700' : 'text-slate-700')}>{n}</span>
              </button>
            );
          })}
        </div>
      </div>
      );
    };
    return (
      <div className="implant-wizard-arch w-full select-none" data-testid="implant-wizard-arch" data-layout="phone-halves">
        <div className="mb-2 grid grid-cols-2 gap-2" data-testid="arch-half-tabs">
          <button type="button" data-testid="arch-half-right" onClick={() => setArchHalf('right')}
            className={cn('h-11 rounded-xl text-[13px] font-bold px-1', right ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600')}>{firstTab}</button>
          <button type="button" data-testid="arch-half-left" onClick={() => setArchHalf('left')}
            className={cn('h-11 rounded-xl text-[13px] font-bold px-1', !right ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600')}>{secondTab}</button>
        </div>
        <p className="text-right text-[13px] font-semibold text-rose-500 mb-2">{right ? t('remaining.implants.arch.leftHint', { tab: secondTab }) : t('remaining.implants.arch.rightHint', { tab: firstTab })}</p>
        <div className="rounded-2xl border border-slate-200 p-2 space-y-2">
          <Row list={up} label={t('remaining.implants.arch.upper')} upper />
          <Row list={lo} label={t('remaining.implants.arch.lower')} />
        </div>
      </div>
    );
  }

  return (
    <div
      className="implant-wizard-arch tooth-chart-root w-full select-none"
      data-testid="implant-wizard-arch"
      data-layout="profile-chart"
    >
      <div className="odonto-fit-frame" data-compact={phone ? 'true' : 'false'}>
        <div className={cn('odonto-scroll-shell', phone && 'is-hint')}>
          {phone && (
            <>
              <div className="mb-2 grid grid-cols-2 gap-1.5" data-testid="arch-half-tabs">
                <button
                  type="button"
                  data-testid="arch-half-right"
                  onClick={() => {
                    setArchHalf('right');
                    scrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
                  }}
                  className={cn(
                    'h-9 rounded-xl text-[12px] font-extrabold',
                    archHalf === 'right' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700',
                  )}
                >
                  {fdiHalfTabLabel(UPPER_FDI.slice(0, 8), LOWER_FDI.slice(0, 8))}
                </button>
                <button
                  type="button"
                  data-testid="arch-half-left"
                  onClick={() => {
                    setArchHalf('left');
                    const node = scrollRef.current;
                    if (!node) return;
                    node.scrollTo({ left: Math.max(0, node.scrollWidth - node.clientWidth), behavior: 'smooth' });
                  }}
                  className={cn(
                    'h-9 rounded-xl text-[12px] font-extrabold',
                    archHalf === 'left' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700',
                  )}
                >
                  {fdiHalfTabLabel(UPPER_FDI.slice(8), LOWER_FDI.slice(8))}
                </button>
              </div>
              <p className="odonto-scroll-hint">
                {scrollHint || t('remaining.implants.arch.scrollHint', { tab: fdiHalfTabLabel(UPPER_FDI.slice(8), LOWER_FDI.slice(8)) })}
              </p>
            </>
          )}
          <div
            ref={scrollRef}
            className="odonto-scroll"
            data-arch="scroll"
            onScroll={(event) => {
              if (!phone) return;
              const node = event.currentTarget;
              const max = node.scrollWidth - node.clientWidth;
              if (max <= 8) return;
              setArchHalf(node.scrollLeft > max / 2 ? 'left' : 'right');
            }}
          >
            <div className="odonto-cross">
              <div className="odonto-jaw-band">
                <span className="odonto-side odonto-side-r">{t('remaining.implants.chart.right')}</span>
                <span className="odonto-side odonto-side-l">{t('remaining.implants.chart.left')}</span>
                <div className="odonto-jaw odonto-jaw-upper">
                  <Half fdis={UPPER_FDI.slice(0, splitAt(UPPER_FDI))} phone={phone} selectedSet={selectedSet} activeFdi={activeFdi} onToggle={onToggle} toothStatuses={toothStatuses} />
                  <div className="odonto-midline" aria-hidden="true" />
                  <Half fdis={UPPER_FDI.slice(splitAt(UPPER_FDI))} phone={phone} selectedSet={selectedSet} activeFdi={activeFdi} onToggle={onToggle} toothStatuses={toothStatuses} />
                </div>
              </div>
              <div className="odonto-bite-line" aria-hidden="true" />
              <div className="odonto-jaw-band">
                <span className="odonto-side odonto-side-r">{t('remaining.implants.chart.left')}</span>
                <span className="odonto-side odonto-side-l">{t('remaining.implants.chart.right')}</span>
                <div className="odonto-jaw odonto-jaw-lower">
                  <Half fdis={LOWER_FDI.slice(0, splitAt(LOWER_FDI))} phone={phone} selectedSet={selectedSet} activeFdi={activeFdi} onToggle={onToggle} toothStatuses={toothStatuses} />
                  <div className="odonto-midline" aria-hidden="true" />
                  <Half fdis={LOWER_FDI.slice(splitAt(LOWER_FDI))} phone={phone} selectedSet={selectedSet} activeFdi={activeFdi} onToggle={onToggle} toothStatuses={toothStatuses} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export { UPPER_FDI, LOWER_FDI };
