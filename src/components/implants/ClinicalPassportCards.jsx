import React, { useRef, useState } from 'react';
import {
  Camera, FileText, Download, CheckCircle2,
  Calendar, UserRound, Layers, Target, Hash, Clock, Plus, Check, Lightbulb, Activity, Loader2
} from 'lucide-react';
import { cn  } from '@/lib/utils';
import { formatMoneyDigits } from '@/lib/currencyLabel';
import { ImplantIcon } from '@/components/ui/Icons';
import {
  normalizeLifecycleStatus,
  SHORT_STATUS_LABEL,
} from './ClinicalStepper';
import DentalArchFdi from './DentalArchFdi';
import { implantRecordFdis, toImplantFdi } from '@/lib/fdiNotation';
import { implantStatusLabelIfKnown } from '@/lib/implantStatus';
import { useTranslation } from '@/i18n/LanguageContext';
import { translate } from '@/i18n/translate';

export { DentalArchFdi };

const EM = '\u2014'; // —
const DIA = '\u00D8'; // Ø
const MUL = '\u00D7'; // ×

const safeRender = (val, fallback = EM) => {
  if (val == null || val === '') return fallback;
  if (typeof val === 'string' || typeof val === 'number') return val;
  if (typeof val === 'object') return val.label || val.name || val.title || EM;
  return String(val);
};

/** Format implant size with proper UTF-8 diameter/multiply symbols */
export function formatImplantSize(diameter, length, { withUnits = false, compact = false } = {}) {
  const d = diameter != null && diameter !== '' ? String(diameter).trim() : null;
  const l = length != null && length !== '' ? String(length).trim() : null;
  if (!d && !l) return EM;
  if (d && l) {
    if (withUnits) return `${DIA} ${d} mm ${MUL} L ${l} mm`;
    return `${DIA}${d}${MUL}${l}`;
  }
  if (d) return withUnits ? `${DIA} ${d} mm` : `${DIA}${d}`;
  return withUnits ? `L ${l} mm` : `L ${l}`;
}

export function toothIdToFdi(id) {
  if (!id) return id;
  const s = String(id);
  const match = s.match(/^(ur|ul|lr|ll)(\d+)$/);
  if (!match) return s;
  const [, quad, num] = match;
  const quadMap = { ur: '1', ul: '2', ll: '3', lr: '4' };
  return quadMap[quad] + num;
}

export function getToothFdiList(implant) {
  return implantRecordFdis(implant);
}

/** Backward compatible MiniFdiChart */
export function MiniFdiChart({ activeFdis = [], onSelectTooth, className }) {
  return <DentalArchFdi activeFdis={activeFdis} onSelectTooth={onSelectTooth} className={className} />;
}

/** Left-rail implant switcher cards matching the reference screenshot */
export function ImplantSwitcher({
  implants = [],
  selectedId,
  onSelect,
  language = 'uz',
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <div className="space-y-3">
        {implants.map((imp, idx) => {
          // Prefer explicit per-chip tooth key so multi-tooth cases never all show the same FDI
          const preferredKey = imp.syntheticToothKey || imp.tooth_id || (Array.isArray(imp.tooth_numbers) && imp.tooth_numbers.length === 1 ? imp.tooth_numbers[0] : null);
          const rawFdis = preferredKey
            ? [toothIdToFdi(preferredKey)]
            : getToothFdiList(imp);
          const fdi = rawFdis[0] || toothIdToFdi(imp.tooth_number) || toothIdToFdi(imp.tooth_id) || '—';
          const display = normalizeLifecycleStatus(imp.lifecycle_status || imp.status);
          const short = SHORT_STATUS_LABEL[display] || display || t('implants.status.placed');
          const selected = imp.id === selectedId;
          const brand = (imp.firma === 'Boshqa' ? imp.firma_custom : imp.firma) || imp.brend || '—';
          
          let size = '—';
          if (imp.diameter && imp.length) {
            size = `${imp.diameter} × ${imp.length}`;
          } else if (imp.diameter) {
            size = `Ø ${imp.diameter} mm`;
          } else if (imp.length) {
            size = `L ${imp.length} mm`;
          }

          return (
            <div
              key={imp.id || idx}
              onClick={() => onSelect?.(imp.id)}
              className={cn(
                'rounded-2xl p-4 transition-all cursor-pointer select-none bg-white',
                selected
                  ? 'border-2 border-[#14b8a6] ring-4 ring-[#14b8a6]/10 shadow-sm'
                  : 'border border-slate-200 hover:border-slate-300 hover:bg-slate-50/40 shadow-xs'
              )}
            >
              <div className="flex items-center gap-3">
                {/* Tooth number box */}
                <div className={cn(
                  'px-2.5 py-1.5 rounded-xl flex items-center justify-center font-mono font-black text-sm border',
                  selected
                    ? 'bg-teal-50/80 text-teal-800 border-teal-200'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                )}>
                  #{fdi}
                </div>

                {/* Brand and size */}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-black text-slate-900 truncate">{brand}</div>
                  {imp.brend && String(imp.brend).trim() && String(imp.brend).trim() !== String(brand).trim() && (
                    <div className="text-[10px] font-bold text-indigo-600 truncate">{imp.brend}</div>
                  )}
                  <div className="text-xs font-mono font-bold text-slate-500">{size}</div>
                </div>
              </div>

              {/* Status Action Pill/Button matching screenshot */}
              <div className="mt-3">
                {selected ? (
                  <div className="w-full py-2 px-3 rounded-xl bg-[#14b8a6] text-white font-black text-xs text-center shadow-xs">
                    {short}
                  </div>
                ) : (
                  <div className="w-full py-2 px-3 rounded-xl bg-slate-200 text-slate-700 font-bold text-xs text-center">
                    {short}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function formatProtocol(protocol, language = 'uz') {
  // Mockup badge uses English Delayed / Immediate / Early
  if (!protocol) return 'Delayed';
  const s = String(protocol).toLowerCase();
  if (s.includes('delay') || s.includes('kechik') || s.includes('отсроч')) return 'Delayed';
  if (s.includes('immed') || s.includes('darhol') || s.includes('немедл')) return 'Immediate';
  if (s.includes('early') || s.includes('erta') || s.includes('ранн')) return 'Early';
  return protocol;
}

/** Parse assorted date strings into a Date (or null) */
function parseTimelineDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  // DD.MM.YYYY
  const dmy = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (dmy) {
    const d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatTimelineDate(raw) {
  const d = parseTimelineDate(raw);
  if (!d) return raw ? String(raw) : '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${d.getFullYear()}`;
}

/** Large clinical passport specs card matching reference screenshot */
export function PassportSpecsCard({ implant, language = 'uz', onSaveField }) {
  const { t } = useTranslation();
  const diameter = implant?.diameter != null && String(implant.diameter).trim() !== '' ? String(implant.diameter).trim() : null;
  const length = implant?.length != null && String(implant.length).trim() !== '' ? String(implant.length).trim() : null;
  const sizeText = formatImplantSize(diameter, length, { withUnits: true });

  const torqueVal = (implant?.torque != null && String(implant.torque).trim() !== '')
    ? `${implant.torque}${String(implant.torque).toLowerCase().includes('ncm') ? '' : ' Ncm'}`
    : EM;
  const isqVal = (implant?.isq != null && String(implant.isq).trim() !== '')
    ? String(implant.isq).trim()
    : EM;
  const lotVal = (implant?.lot_number && String(implant.lot_number).trim())
    ? String(implant.lot_number).trim()
    : EM;
  const boneVal = (implant?.bone_type && String(implant.bone_type).trim())
    ? String(implant.bone_type).trim()
    : EM;
  const dateVal = (implant?.placement_date && String(implant.placement_date).trim())
    ? formatTimelineDate(implant.placement_date)
    : EM;
  const doctorVal = (implant?.doctor && String(implant.doctor).trim())
    ? String(implant.doctor).trim()
    : EM;
  const protocolVal = formatProtocol(implant?.loading_protocol || implant?.protocol, language);

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-6 h-full flex flex-col justify-between">
      <div>
        {/* Header */}
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-xl bg-teal-50 text-[#14b8a6] flex items-center justify-center">
            <ImplantIcon className="w-4 h-4" />
          </div>
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
            {t('remaining.implants.passport.title')}
          </h3>
        </div>

        <div className="mb-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Brend</span>
            <div className="text-sm font-black text-slate-900 break-words">{(implant?.firma === 'Boshqa' ? implant?.firma_custom : implant?.firma) || EM}</div>
          </div>
        </div>

        {/* Large Size Display — mockup HUGE Ø × L */}
        <div className="text-[1.65rem] sm:text-[2.15rem] font-black tracking-tight text-[#14b8a6] mb-3 sm:mb-5 font-mono leading-none break-words">
          {sizeText}
        </div>

        {/* Dense label/value rows on phone; 2-col cards from sm+ */}
        <div className="sm:hidden divide-y divide-slate-100 rounded-xl border border-slate-100 overflow-hidden">
          {[
            { key: 'lot_number', label: t('implants.lotSerialNumber'), value: implant?.lot_number || '', placeholder: t('remaining.implants.passport.lotPlaceholder') },
            { key: 'torque', label: 'Torque (Ncm)', value: implant?.torque || '', placeholder: t('remaining.implants.passport.torquePlaceholder') },
            { key: 'isq', label: 'ISQ', value: implant?.isq || '', placeholder: t('remaining.implants.passport.isqPlaceholder') },
            { key: 'bone', label: t('implants.boneType'), value: boneVal, readOnly: true },
            { key: 'doctor', label: t('remaining.implants.passport.surgeon'), value: doctorVal, readOnly: true },
            { key: 'date', label: t('remaining.implants.passport.placementDate'), value: dateVal, readOnly: true },
          ].map((row) => (
            <div key={row.key} className="flex items-center justify-between gap-3 min-h-[44px] px-3 py-2 bg-white">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0">{row.label}</span>
              {onSaveField && !row.readOnly ? (
                <input
                  defaultValue={row.value}
                  placeholder={row.placeholder}
                  onBlur={(e) => onSaveField(row.key, e.target.value.trim())}
                  className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 px-2 text-right text-sm font-bold text-slate-900 placeholder:font-medium placeholder:italic placeholder:text-slate-400 outline-none focus:border-[#14b8a6]"
                />
              ) : (
                <span className="text-sm font-black text-right break-words">{row.value || EM}</span>
              )}
            </div>
          ))}
        </div>

        <div className="hidden sm:grid grid-cols-2 gap-x-6 gap-y-4">
          {/* LOT / Seria */}
          <div className="flex items-start gap-2.5">
            <div className="w-7 h-7 rounded-full bg-teal-50 text-[#14b8a6] flex items-center justify-center shrink-0 mt-0.5">
              <Lightbulb className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {t('implants.lotSerialNumber')}
              </div>
              {onSaveField ? (
                <input
                  data-testid="passport-lot"
                  defaultValue={implant?.lot_number || ''}
                  placeholder={t('remaining.implants.passport.lotPlaceholder')}
                  onBlur={(e) => onSaveField('lot_number', e.target.value.trim())}
                  className="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm font-black font-mono text-[#14b8a6] placeholder:font-medium placeholder:italic placeholder:text-slate-400 outline-none focus:border-[#14b8a6]"
                />
              ) : (
                <div className="text-sm font-black font-mono text-[#14b8a6] break-all">{lotVal}</div>
              )}
            </div>
          </div>

          {/* Torque */}
          <div className="flex items-start gap-2.5">
            <div className="w-7 h-7 rounded-full bg-teal-50 text-[#14b8a6] flex items-center justify-center shrink-0 mt-0.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Torque (Ncm)</div>
              {onSaveField ? (
                <input
                  data-testid="passport-torque"
                  defaultValue={implant?.torque || ''}
                  inputMode="decimal"
                  placeholder={t('remaining.implants.passport.torquePlaceholder')}
                  onBlur={(e) => onSaveField('torque', e.target.value.trim())}
                  className="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm font-black text-slate-900 placeholder:font-medium placeholder:italic placeholder:text-slate-400 outline-none focus:border-[#14b8a6]"
                />
              ) : (
                <div className="text-sm font-black text-slate-900 break-words">{torqueVal}</div>
              )}
            </div>
          </div>

          {/* ISQ */}
          <div className="flex items-start gap-2.5">
            <div className="w-7 h-7 rounded-full bg-teal-50 text-[#14b8a6] flex items-center justify-center shrink-0 mt-0.5">
              <Target className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">ISQ</div>
              {onSaveField ? (
                <input
                  data-testid="passport-isq"
                  defaultValue={implant?.isq || ''}
                  inputMode="decimal"
                  placeholder={t('remaining.implants.passport.isqPlaceholder')}
                  onBlur={(e) => onSaveField('isq', e.target.value.trim())}
                  className="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm font-black text-slate-900 placeholder:font-medium placeholder:italic placeholder:text-slate-400 outline-none focus:border-[#14b8a6]"
                />
              ) : (
                <div className="text-sm font-black text-slate-900 break-words">{isqVal}</div>
              )}
            </div>
          </div>

          {/* Suyak turi */}
          <div className="flex items-start gap-2.5">
            <div className="w-7 h-7 rounded-full bg-teal-50 text-[#14b8a6] flex items-center justify-center shrink-0 mt-0.5">
              <Layers className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {t('implants.boneType')}
              </div>
              <div className="text-sm font-black text-slate-900 truncate">{boneVal}</div>
            </div>
          </div>

          {/* Jarroh */}
          <div className="flex items-start gap-2.5">
            <div className="w-7 h-7 rounded-full bg-teal-50 text-[#14b8a6] flex items-center justify-center shrink-0 mt-0.5">
              <UserRound className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {t('remaining.implants.passport.surgeon')}
              </div>
              <div className="text-sm font-black text-slate-900 break-words">{doctorVal}</div>
            </div>
          </div>

          {/* Joylash sanasi */}
          <div className="flex items-start gap-2.5">
            <div className="w-7 h-7 rounded-full bg-teal-50 text-[#14b8a6] flex items-center justify-center shrink-0 mt-0.5">
              <Calendar className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {t('remaining.implants.passport.placementDate')}
              </div>
              <div className="text-sm font-black text-slate-900 truncate">{dateVal}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Loading Protocol Badge */}
      <div className="mt-5 pt-4 border-t border-slate-100 flex items-center gap-2.5 flex-wrap">
        <div className="w-7 h-7 rounded-full bg-teal-50 text-[#14b8a6] flex items-center justify-center shrink-0">
          <Activity className="w-3.5 h-3.5" />
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {t('remaining.implants.passport.loadingProtocol')}
          </div>
          <span className="inline-flex mt-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-teal-50 text-[#0f766e] border border-teal-200">
            {protocolVal}
          </span>
        </div>
      </div>
    </div>
  );
}



/**
 * Build clinical stage history from REAL implant.timeline (and optional per-tooth timeline).
 * Does NOT invent hardcoded future stages — those made the bottom history look frozen.
 */
export function buildClinicalHistoryItems(implant, language = 'uz') {
  const rawTeeth = Array.isArray(implant?.tooth_numbers) ? implant.tooth_numbers : [];
  const viewFdi = rawTeeth.length <= 1
    ? String(toImplantFdi(implant?.tooth_number || implant?.syntheticToothKey || rawTeeth[0] || '') || '')
    : '';
  const rawTimeline = (Array.isArray(implant?.timeline) ? implant.timeline : []).filter((event) => {
    if (!viewFdi) return true;
    const tag = event?.tooth_fdi || event?.tooth_number || event?.tooth_key;
    if (!tag) return true;
    return String(toImplantFdi(tag) || tag) === viewFdi;
  });

  const entries = rawTimeline
    .filter((it) => it && (it.status || it.title || it.note || it.detail))
    .map((it, idx) => {
      const parsed = parseTimelineDate(it.date);
      return {
        id: it.id || `tl-${idx}-${it.status || it.title || 'x'}`,
        date: formatTimelineDate(it.date),
        sortKey: parsed ? parsed.getTime() : idx,
        title: implantStatusLabelIfKnown(it.status || it.title, language)
          || it.title
          || it.status
          || translate('remaining.implants.passport.clinicalNote', undefined, language),
        detail: it.note || it.detail || '',
        toothFdi: it.tooth_fdi || it.tooth_number || null,
      };
    });

  // Seed a single placement entry only when history is empty (never invent future stages)
  if (entries.length === 0 && implant?.placement_date) {
    const parts = [];
    if (implant.torque) parts.push(`Torque: ${implant.torque}${String(implant.torque).includes('Ncm') ? '' : ' Ncm'}`);
    if (implant.isq) parts.push(`ISQ: ${implant.isq}`);
    if (implant.doctor) parts.push(translate('remaining.implants.passport.surgeonName', { name: implant.doctor }, language));
    const parsed = parseTimelineDate(implant.placement_date);
    entries.push({
      id: 'seed-placement',
      date: formatTimelineDate(implant.placement_date),
      sortKey: parsed ? parsed.getTime() : 0,
      title: translate('remaining.implants.passport.placedTitle', undefined, language),
      detail: parts.length > 0
        ? parts.join(' | ')
        : translate('remaining.implants.passport.placedOk', undefined, language),
      toothFdi: null,
    });
  }

  // Chronological: oldest → newest (stable medical timeline)
  entries.sort((a, b) => {
    if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey;
    return String(a.id).localeCompare(String(b.id));
  });

  return entries;
}

/** Vertical Clinical Stages Timeline — driven by real timeline field */
export function ClinicalTimeline({ implant, language = 'uz', onAddMilestone }) {
  const { t } = useTranslation();
  const historyItems = buildClinicalHistoryItems(implant, language);

  const displayStatus = normalizeLifecycleStatus(implant?.lifecycle_status || implant?.status);
  const isCompleted = displayStatus === 'Tugallangan';

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 sm:p-6 w-full h-full flex flex-col">
      <div className="flex items-center justify-between mb-5 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-teal-50 text-[#14b8a6] flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 truncate">
            {t('remaining.implants.passport.historyTitle')}
          </h3>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isCompleted && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-teal-50 text-[#0f766e] border border-teal-200">
              <Check className="w-3 h-3" />
              {t('implants.status.completed')}
            </span>
          )}
          {onAddMilestone && (
            <button
              type="button"
              onClick={onAddMilestone}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-teal-50 text-teal-800 hover:bg-teal-100/80 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#14b8a6]" />
              <span className="hidden sm:inline">{t('common.add')}</span>
            </button>
          )}
        </div>
      </div>

      {historyItems.length === 0 ? (
        <div className="text-xs font-medium text-slate-400 py-4 text-center">
          {t('remaining.implants.passport.historyEmpty')}
        </div>
      ) : (
        <div className="relative pl-6 space-y-5 flex-1 before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-0.5 before:bg-[#14b8a6]">
          {historyItems.map((item) => (
            <div key={item.id} className="relative flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-6">
              <div className="absolute -left-6 top-1 w-2.5 h-2.5 rounded-full bg-[#14b8a6] ring-4 ring-white shrink-0" />
              <div className="text-xs font-mono font-bold text-slate-700 w-28 shrink-0">
                {item.date}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-black text-slate-900 leading-snug">
                  {item.title}
                  {item.toothFdi ? (
                    <span className="ml-2 text-[10px] font-mono font-bold text-teal-700 bg-teal-50 border border-teal-100 px-1.5 py-0.5 rounded-md">
                      #{item.toothFdi}
                    </span>
                  ) : null}
                </div>
                {item.detail && (
                  <div className="text-xs font-medium text-slate-500 mt-0.5 leading-snug">
                    {item.detail}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {isCompleted && (
        <div className="mt-5 pt-3 border-t border-slate-100 flex justify-end">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black bg-[#14b8a6] text-white shadow-sm">
            <Check className="w-3.5 h-3.5" />
            {t('implants.status.completed')}
          </span>
        </div>
      )}
    </div>
  );
}

export const MEDIA_LABELS = [
  { key: 'preop', uz: 'Pre-op', ru: 'Pre-op' },
  { key: 'postop', uz: 'Post-op', ru: 'Post-op' },
  { key: 'healing', uz: 'Healing', ru: 'Healing' },
  { key: 'final', uz: 'Final', ru: 'Final' },
];

/** Resolve stage photo URL for a slot index from implant.xray_urls (and optional stage_media). */
export function getStagePhotoUrl(implant, slotKeyOrIndex) {
  const stageMedia = implant?.stage_media && typeof implant.stage_media === 'object'
    ? implant.stage_media
    : null;
  const xrays = Array.isArray(implant?.xray_urls) ? implant.xray_urls : [];

  let idx = typeof slotKeyOrIndex === 'number'
    ? slotKeyOrIndex
    : MEDIA_LABELS.findIndex((m) => m.key === slotKeyOrIndex);
  if (idx < 0) idx = 0;

  const key = MEDIA_LABELS[idx]?.key;
  if (stageMedia && key && stageMedia[key]) return stageMedia[key];

  // Prefer keyed objects inside xray_urls: { stage: 'preop', url } or { key, url }
  const keyed = xrays.find((item) => {
    if (!item || typeof item !== 'object') return false;
    const k = item.stage || item.key || item.slot;
    return k === key;
  });
  if (keyed?.url) return keyed.url;

  const byIndex = xrays[idx];
  if (typeof byIndex === 'string' && byIndex) return byIndex;
  if (byIndex && typeof byIndex === 'object' && byIndex.url) return byIndex.url;

  return null;
}

/** Stage-tagged media rail — camera opens file picker and uploads via onUpload */
export function StageMediaRail({
  implant,
  language = 'uz',
  onZoom,
  onOpenPassport,
  onUpload,
  uploadingSlot = null,
}) {
  const { t } = useTranslation();
  const inputRefs = useRef({});
  const [localPreview, setLocalPreview] = useState({});

  const slots = MEDIA_LABELS.map((lab, idx) => {
    const persisted = getStagePhotoUrl(implant, idx);
    const url = persisted || localPreview[lab.key] || null;
    return { ...lab, url, index: idx };
  });

  const triggerPicker = (slotKey) => {
    if (uploadingSlot) return;
    inputRefs.current[slotKey]?.click();
  };

  const handleFileChange = async (slotKey, slotIndex, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpload) return;

    // Instant local preview while upload/compress runs
    const objectUrl = URL.createObjectURL(file);
    setLocalPreview((prev) => ({ ...prev, [slotKey]: objectUrl }));

    try {
      await onUpload({ slotKey, slotIndex, file });
      // Keep showing object URL until parent reloads persisted base64 into implant.xray_urls
      setLocalPreview((prev) => ({ ...prev, [slotKey]: objectUrl }));
    } catch {
      // Parent toasts; clear optimistic preview on failure
      setLocalPreview((prev) => {
        const next = { ...prev };
        delete next[slotKey];
        return next;
      });
      URL.revokeObjectURL(objectUrl);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 h-full flex flex-col">
      <div className="flex items-center gap-2 mb-4">
        <div className="w-8 h-8 rounded-xl bg-teal-50 text-[#14b8a6] flex items-center justify-center">
          <Camera className="w-4 h-4" />
        </div>
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
          {t('remaining.implants.passport.stageMedia')}
        </h3>
      </div>

      <div className="grid grid-cols-2 gap-2.5 flex-1">
        {slots.map((slot) => {
          const isUploading = uploadingSlot === slot.key;
          return (
            <div
              key={slot.key}
              className={cn(
                'relative aspect-[4/3] rounded-xl border overflow-hidden text-left group',
                slot.url
                  ? 'border-slate-200'
                  : 'border-dashed border-slate-200 bg-slate-50 hover:border-teal-300'
              )}
            >
              <input
                ref={(el) => { inputRefs.current[slot.key] = el; }}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileChange(slot.key, slot.index, e)}
              />
              {slot.url ? (
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => onZoom?.(slot.url)}
                  className="absolute inset-0 cursor-pointer"
                  title={t('remaining.implants.passport.zoom')}
                >
                  <img src={slot.url} alt={slot.uz} className="w-full h-full object-cover" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => triggerPicker(slot.key)}
                  className="absolute inset-0 flex flex-col items-center justify-center text-slate-300 gap-1.5 bg-gradient-to-b from-slate-50 to-slate-100/80 cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-full bg-white border border-slate-200 text-[#14b8a6] flex items-center justify-center shadow-sm group-hover:border-teal-300">
                    {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                  </div>
                  <span className="text-[9px] font-bold text-slate-400 px-2 text-center">
                    {t('remaining.implants.passport.uploadPhoto')}
                  </span>
                </button>
              )}
              <span className="absolute bottom-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wide bg-white/90 text-slate-700 border border-slate-200/80 pointer-events-none">
                {language === 'ru' ? slot.ru : slot.uz}
              </span>
              <button
                type="button"
                disabled={isUploading}
                onClick={() => triggerPicker(slot.key)}
                title={slot.url ? t('remaining.implants.passport.replacePhoto') : t('remaining.implants.passport.uploadPhoto')}
                className="absolute top-1.5 right-1.5 z-10 w-7 h-7 rounded-lg bg-[#14b8a6] text-white flex items-center justify-center shadow-sm opacity-90 hover:opacity-100 hover:bg-teal-600 cursor-pointer disabled:opacity-60"
              >
                {isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-4 rounded-xl border border-dashed border-teal-300/80 bg-teal-50/30 px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 min-w-0">
          <FileText className="w-3.5 h-3.5 text-[#14b8a6] shrink-0" />
          <span className="break-words">{t('remaining.implants.passport.invoice')}</span>
        </div>
        <button
          type="button"
          onClick={onOpenPassport}
          data-testid="implant-case-chop-etish"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-black bg-[#14b8a6] text-white hover:bg-teal-600 cursor-pointer shrink-0 shadow-sm"
        >
          <Download className="w-3 h-3" />
          {t('common.print')}
        </button>
      </div>
    </div>
  );
}

/** Secondary services list — clean clinical table */
function serviceDateLabel(raw) {
  const text = String(raw || '').trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;
  return text || EM;
}

export function LinkedServicesCard({
  services = [],
  total = 0,
  caseTotal = null,
  language = 'uz',
  onAdd,
  onDelete,
  onEdit,
  onEditPrimary,
}) {
  const { t } = useTranslation();
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 sm:p-6 h-full flex flex-col">
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-teal-50 text-[#14b8a6] flex items-center justify-center shrink-0">
            <Hash className="w-4 h-4" />
          </div>
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 truncate">
            {t('remaining.implants.passport.linkedServices')}
          </h3>
        </div>
        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-black text-[#14b8a6] hover:bg-teal-50 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('common.add')}
          </button>
        )}
      </div>

      {/* implant-service-grid-v1: Excel-like grid (cell borders), only "Jami" below */}
      <div className="overflow-x-auto flex-1">
        <table className="w-full text-left text-xs border-collapse border border-slate-200" data-testid="implant-services-grid">
          <thead>
            <tr className="bg-slate-50 text-slate-400">
              <th className="px-2 py-2 font-bold border border-slate-200">{t('remaining.implants.passport.service')}</th>
              <th className="px-2 py-2 font-bold border border-slate-200 whitespace-nowrap">{t('implants.tooth')}</th>
              <th className="px-2 py-2 font-bold border border-slate-200 whitespace-nowrap">{t('common.date')}</th>
              <th className="px-2 py-2 font-bold border border-slate-200 text-right whitespace-nowrap">{t('implants.wizard.priceLabel')}</th>
              <th className="px-2 py-2 font-bold border border-slate-200 w-px" aria-label={t('remaining.implants.passport.action')} />
            </tr>
          </thead>
          <tbody>
            {services.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-400 font-medium border border-slate-200">
                  {t('remaining.implants.passport.noLinked')}
                </td>
              </tr>
            ) : services.map((svc, idx) => (
              <tr key={svc.id || idx} data-testid="implant-service-row" className="hover:bg-slate-50/50">
                <td className="px-2 py-2 align-top border border-slate-200 font-bold text-slate-900 leading-snug">{svc.service_name || EM}</td>
                <td className="px-2 py-2 align-top border border-slate-200 whitespace-nowrap">
                  {svc.tooth_number ? (
                    <span className="text-[10px] font-mono font-bold text-slate-400">#{svc.tooth_number}</span>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-400">{t('remaining.implants.passport.general')}</span>
                  )}
                </td>
                <td className="px-2 py-2 align-top border border-slate-200 font-mono text-slate-500 whitespace-nowrap">{serviceDateLabel(svc.date)}</td>
                <td className="px-2 py-2 align-top border border-slate-200 text-right whitespace-nowrap">
                  <span className="font-mono font-black text-slate-800">
                    {formatMoneyDigits((Number(svc.price) || 0))} <span className="text-[10px] font-bold text-slate-400">{t('common.currency')}</span>
                  </span>
                </td>
                <td className="px-2 py-2 align-top border border-slate-200 whitespace-nowrap">
                  <div className="flex items-center gap-2">
                    {(onEdit || onEditPrimary) ? (
                      <button
                        type="button"
                        onClick={() => (onEdit ? onEdit(svc) : onEditPrimary())}
                        className="text-[10px] font-bold text-[#14b8a6] hover:underline cursor-pointer"
                      >
                        {t('common.edit')}
                      </button>
                    ) : null}
                    {!svc.is_primary && svc.deletable !== false && onDelete ? (
                      <button
                        type="button"
                        onClick={() => onDelete(svc.id)}
                        className="text-slate-300 hover:text-rose-600 cursor-pointer text-sm leading-none"
                        title={t('common.delete')}
                      >
                        ×
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
        <div className="flex items-end justify-between gap-3">
          <span className="text-[11px] font-bold text-slate-500">{t('remaining.implants.passport.totalAllTeeth')}</span>
          <span data-testid="implant-services-total" className="text-xl sm:text-2xl font-black font-mono text-[#14b8a6] leading-none whitespace-nowrap">
            {formatMoneyDigits(caseTotal != null ? caseTotal : total)} <span className="text-sm font-bold">{t('common.currency')}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
