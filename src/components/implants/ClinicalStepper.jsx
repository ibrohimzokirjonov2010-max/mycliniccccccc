/**
 * Clinical stepper + status helpers for Implant Clinical Passport.
 * Maps UI stage labels to EXISTING lifecycle enums — does not invent new status values.
 */
import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { implantStatusLabel, implantStatusLabelIfKnown } from '@/lib/implantStatus';
import { useTranslation } from '@/i18n/LanguageContext';

export const LIFECYCLE_MAPPING = {
  planned: "Rejalashtirilgan", // i18n-allow: stored clinical status value
  placed: "O'rnatildi", // i18n-allow: stored clinical status value
  healing: "Integratsiya jarayoni",
  formik: "Formik qo'yildi", // i18n-allow: stored clinical status value
  fomik: "Formik qo'yildi", // i18n-allow: stored clinical status value
  "Formik qo'yildi": "Formik qo'yildi", // i18n-allow: stored clinical status value
  Formik: "Formik qo'yildi", // i18n-allow: stored clinical status value
  abutment: "Abutment qo'yildi", // i18n-allow: stored clinical status value
  crown: "Protez tayyor",
  completed: "Tugallangan",
  failure: "Muvaffaqiyatsiz",
  failed: "Muvaffaqiyatsiz",
};

export const LIFECYCLE_COLORS = {
  Rejalashtirilgan: 'bg-blue-50 text-blue-700 border-blue-200',
  "O'rnatildi": 'bg-teal-50 text-teal-700 border-teal-200', // i18n-allow: stored clinical status value
  'Integratsiya jarayoni': 'bg-yellow-50 text-yellow-800 border-yellow-200',
  'Healing jarayoni': 'bg-yellow-50 text-yellow-800 border-yellow-200',
  "Formik qo'yildi": 'bg-cyan-50 text-cyan-800 border-cyan-200', // i18n-allow: stored clinical status value
  Formik: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  "Abutment qo'yildi": 'bg-purple-50 text-purple-700 border-purple-200', // i18n-allow: stored clinical status value
  'Protez tayyor': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Crown tayyor': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Tugallangan: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Muvaffaqiyatsiz: 'bg-rose-50 text-rose-700 border-rose-200',
  Failure: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const SHORT_STATUS_LABEL = {
  Rejalashtirilgan: 'Rejalashtirilgan',
  "O'rnatildi": "O'rnatildi", // i18n-allow: stored clinical status value
  'Integratsiya jarayoni': 'Integratsiyada',
  'Healing jarayoni': 'Integratsiyada',
  "Formik qo'yildi": "Formik qo'yildi", // i18n-allow: stored clinical status value
  Formik: "Formik qo'yildi", // i18n-allow: stored clinical status value
  "Abutment qo'yildi": "Abutment qo'yildi", // i18n-allow: stored clinical status value
  'Protez tayyor': 'Koronka',
  'Crown tayyor': 'Koronka',
  Tugallangan: 'Tugallangan',
  Muvaffaqiyatsiz: 'Rad etildi',
  Failure: 'Rad etildi',
  placed: "O'rnatildi", // i18n-allow: stored clinical status value
  planned: 'Rejalashtirilgan',
  crown: 'Koronka',
  failure: 'Rad etildi',
};

export const STATUS_SELECT_OPTIONS = [
  'Rejalashtirilgan',
  "O'rnatildi", // i18n-allow: stored clinical status value
  'Integratsiya jarayoni',
  "Formik qo'yildi", // i18n-allow: stored clinical status value
  "Abutment qo'yildi", // i18n-allow: stored clinical status value
  'Protez tayyor',
  'Tugallangan',
  'Muvaffaqiyatsiz',
];

export const DISPLAY_TO_ENUM = {
  Rejalashtirilgan: 'planned',
  "O'rnatildi": 'placed', // i18n-allow: stored clinical status value
  'Healing jarayoni': 'healing',
  "Formik qo'yildi": 'formik', // i18n-allow: stored clinical status value
  "Abutment qo'yildi": 'abutment', // i18n-allow: stored clinical status value
  'Crown tayyor': 'crown',
  Tugallangan: 'completed',
  Failure: 'failure',
};

export const CLINICAL_STEPS = [
  { id: 'reja', label: 'Reja', labelKey: 'remaining.implants.stepper.reja', lifecycleValue: 'Rejalashtirilgan', enumKeys: ['planned', 'Rejalashtirilgan'], rank: 0 },
  { id: 'joylandi', label: "O'rnatildi", labelKey: 'implants.status.placed', lifecycleValue: "O'rnatildi", enumKeys: ['placed', "O'rnatildi", 'Joylandi'], rank: 1 }, // i18n-allow: stored clinical status value
  { id: 'integratsiya', label: 'Integratsiyada', labelKey: 'implants.status.healing', lifecycleValue: 'Integratsiya jarayoni', enumKeys: ['healing', 'Healing jarayoni', 'Integratsiya jarayoni'], rank: 2 },
  { id: 'fomik', label: "Formik qo'yildi", labelKey: 'remaining.implants.stepper.formik', lifecycleValue: "Formik qo'yildi", enumKeys: ['formik', 'fomik', "Formik qo'yildi", 'Formik'], rank: 3 }, // i18n-allow: stored clinical status value
  { id: 'abutment', label: "Abutment qo'yildi", labelKey: 'implants.status.abutment', lifecycleValue: "Abutment qo'yildi", enumKeys: ['abutment', "Abutment qo'yildi"], rank: 4 }, // i18n-allow: stored clinical status value
  { id: 'protez', label: 'Koronka', labelKey: 'implants.status.crown', lifecycleValue: 'Protez tayyor', enumKeys: ['crown', 'Crown tayyor', 'Protez tayyor', 'Koronka'], rank: 5 },
  { id: 'yakun', label: 'Yakun', labelKey: 'remaining.implants.stepper.finish', lifecycleValue: 'Tugallangan', enumKeys: ['completed', 'Tugallangan'], rank: 6, isFinish: true },
];

export function clinicalStepLabel(step, t) {
  return typeof t === 'function' ? t(step.labelKey) : step.labelKey;
}

const RANK_BY_STATUS = (() => {
  const map = { failure: -1, failed: -1, Failure: -1 };
  CLINICAL_STEPS.forEach((step) => {
    (step.enumKeys || []).forEach((k) => { map[k] = step.rank; });
  });
  return map;
})();

export function normalizeLifecycleStatus(raw) {
  if (!raw) return 'Rejalashtirilgan';
  return implantStatusLabelIfKnown(raw, 'uz') || LIFECYCLE_MAPPING[raw] || implantStatusLabel(raw, 'uz');
}

export function getStatusRank(rawStatus) {
  if (!rawStatus) return 0;
  if (RANK_BY_STATUS[rawStatus] != null) return RANK_BY_STATUS[rawStatus];
  const mapped = LIFECYCLE_MAPPING[rawStatus];
  if (mapped && RANK_BY_STATUS[mapped] != null) return RANK_BY_STATUS[mapped];
  return 0;
}

export function isStepReached(step, rank) {
  if (rank < 0) return false;
  return rank >= step.rank;
}

export function ClinicalStepper({ status, language = 'uz', onSelectStep, className }) {
  const { t } = useTranslation();
  const display = normalizeLifecycleStatus(status);
  const rank = getStatusRank(status || display);
  const isFailure = rank < 0;

  const circleClass = (step, reached, isCurrent) => cn(
    'rounded-full flex items-center justify-center transition-all shrink-0',
    reached
      ? 'bg-[#14b8a6] text-white shadow-xs group-hover:bg-[#0f766e]'
      : isFailure
        ? 'bg-rose-50 border-2 border-rose-300 text-rose-400'
        : isCurrent
          ? 'bg-white border-2 border-[#14b8a6] text-[#14b8a6] ring-2 ring-teal-100'
          : step.isFinish
            ? 'bg-white border-2 border-slate-300 text-slate-400 ring-2 ring-slate-100 ring-offset-1 group-hover:border-[#14b8a6]'
            : 'bg-white border-2 border-slate-300 text-slate-300 group-hover:border-[#14b8a6] group-hover:text-[#14b8a6]'
  );

  const mark = (step, reached, isCurrent) => (
    reached ? (
      <Check className="w-4 h-4" strokeWidth={3} />
    ) : isCurrent ? (
      <div className="w-2.5 h-2.5 rounded-full bg-[#14b8a6]" />
    ) : step.isFinish ? (
      <div className="w-2.5 h-2.5 rounded-full border border-slate-300 group-hover:border-[#14b8a6]" />
    ) : null
  );

  return (
    <div className={cn('w-full', className)}>
      {/* Phone / chairside: vertical timeline (no horizontal scroll) */}
      <ol className="md:hidden m-0 p-0 list-none">
        {CLINICAL_STEPS.map((step, idx) => {
          const reached = isStepReached(step, rank);
          const isCurrent = (step.rank === rank) || (step.soft && rank === 3);
          const label = clinicalStepLabel(step, t);
          const effectiveRank = step.soft ? 3 : step.rank;
          const lineTeal = !isFailure && rank > effectiveRank;
          return (
            <li key={step.id} className="flex gap-3">
              <div className="flex flex-col items-center w-10 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectStep?.(step)}
                  title={onSelectStep ? t('remaining.implants.stepper.moveTo', { label }) : label}
                  className={cn(
                    'min-h-[44px] min-w-[44px] flex items-center justify-center bg-transparent border-0 p-0',
                    onSelectStep ? 'cursor-pointer active:scale-95 group' : 'cursor-default'
                  )}
                >
                  <div className={cn('w-9 h-9', circleClass(step, reached, isCurrent))}>
                    {mark(step, reached, isCurrent)}
                  </div>
                </button>
                {idx < CLINICAL_STEPS.length - 1 && (
                  <div className={cn('w-0.5 flex-1 min-h-[12px] rounded-full', lineTeal ? 'bg-[#14b8a6]' : 'bg-slate-200')} />
                )}
              </div>
              <button
                type="button"
                onClick={() => onSelectStep?.(step)}
                className={cn(
                  'flex-1 min-h-[44px] flex items-center justify-between gap-2 py-2 pr-1 bg-transparent border-0 text-left',
                  onSelectStep ? 'cursor-pointer active:opacity-80' : 'cursor-default'
                )}
              >
                <span className={cn('text-sm leading-tight', reached || isCurrent ? 'text-[#14b8a6] font-bold' : 'text-slate-700 font-semibold')}>
                  {label}
                </span>
                {isCurrent && (
                  <span className="text-[10px] font-black uppercase tracking-wider text-teal-700 bg-teal-50 border border-teal-200 rounded-full px-2 py-0.5 shrink-0">
                    {t('remaining.implants.stepper.current')}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>

      {/* Desktop / tablet: compact horizontal stepper (unchanged pattern) */}
      <div className="hidden md:flex items-center justify-between gap-1 overflow-x-auto py-1 scrollbar-none min-w-0 max-w-full">
        {CLINICAL_STEPS.map((step, idx) => {
          const reached = isStepReached(step, rank);
          const isCurrent = (step.rank === rank) || (step.soft && rank === 3);
          const label = clinicalStepLabel(step, t);
          const effectiveRank = step.soft ? 3 : step.rank;
          const lineTeal = !isFailure && rank > effectiveRank;

          return (
            <React.Fragment key={step.id}>
              <button
                type="button"
                onClick={() => onSelectStep?.(step)}
                title={onSelectStep ? t('remaining.implants.stepper.moveTo', { label }) : label}
                className={cn(
                  'flex flex-col items-center gap-1.5 shrink-0 min-w-[54px] bg-transparent border-0 p-0 text-left transition-all',
                  onSelectStep ? 'cursor-pointer hover:scale-105 active:scale-95 group' : 'cursor-default'
                )}
              >
                <div className={cn('w-7 h-7', circleClass(step, reached, isCurrent))}>
                  {mark(step, reached, isCurrent)}
                </div>
                <span
                  className={cn(
                    'text-[11px] text-center leading-tight whitespace-nowrap transition-colors',
                    reached || isCurrent ? 'text-[#14b8a6] font-bold' : 'text-slate-500 font-medium group-hover:text-[#14b8a6]'
                  )}
                >
                  {label}
                </span>
              </button>
              {idx < CLINICAL_STEPS.length - 1 && (
                <div
                  className={cn(
                    'h-0.5 flex-1 min-w-[14px] -mt-5 rounded-full transition-colors',
                    lineTeal ? 'bg-[#14b8a6]' : 'bg-slate-200'
                  )}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {isFailure && (
        <p className="text-[11px] font-bold text-rose-600 mt-2 text-center">
          {t('remaining.implants.stepper.failureStopped')}
        </p>
      )}
    </div>
  );
}

export default ClinicalStepper;
