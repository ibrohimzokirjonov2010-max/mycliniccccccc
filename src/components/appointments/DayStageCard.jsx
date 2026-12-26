import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { APPOINTMENT_STATUS_CARD_CLASS, normalizeAppointmentStatus } from '@/lib/appointmentStatus';
import { nextStageActions, stageBadgeLabel, statusCorrections } from '@/lib/appointmentQuickActions';
import { useTranslation } from '@/i18n/LanguageContext';
import './appointmentSheet.css';

const BADGE_TONE = {
  Scheduled: 'bg-blue-50 text-blue-700 border-blue-200',
  Waiting: 'bg-emerald-600 text-white border-emerald-600',
  'In Progress': 'bg-purple-600 text-white border-purple-600',
  Completed: 'bg-teal-700 text-white border-teal-700',
  'No-Show': 'bg-rose-600 text-white border-rose-600',
  Cancelled: 'bg-slate-200 text-slate-600 border-slate-200',
};

const DOT = {
  Scheduled: 'bg-blue-600',
  Waiting: 'bg-emerald-600',
  'In Progress': 'bg-purple-600',
  Completed: 'bg-teal-600',
  'No-Show': 'bg-rose-500',
  Cancelled: 'bg-slate-300',
};

const ACTION_TONE = {
  arrived: 'bg-emerald-600 text-white border-emerald-600',
  no_show: 'bg-white text-rose-600 border-rose-300',
  start: 'bg-purple-600 text-white border-purple-600',
  treat: 'bg-white text-slate-800 border-slate-200',
  pay: 'bg-white text-emerald-700 border-emerald-300',
  done: 'bg-slate-900 text-white border-slate-900',
  rebook: 'bg-white text-[#0F8F86] border-[#0F8F86]/40',
};

export default function DayStageCard({
  app,
  doctorName = '',
  isContinuing = false,
  displayTime = '',
  timeLabel = '',
  canPay = false,
  pending = false,
  outsideHours = false,
  outsideHoursLabel = '',
  onOpen,
  onStatus,
  onTreat,
  onPay,
  onRebook,
}) {
  const { t, language } = useTranslation();
  const [fixOpen, setFixOpen] = useState(false);
  const status = normalizeAppointmentStatus(app?.status);
  const actions = isContinuing ? [] : nextStageActions(status, {
    canPay,
    hasPatient: !!app?.patient_id,
    hasVisit: !!app?.id,
    language,
  });
  const corrections = statusCorrections(app?.status, language);

  const run = (action) => {
    if (pending) return;
    if (action.status) onStatus?.(action.status);
    else if (action.kind === 'visit') onTreat?.();
    else if (action.kind === 'pay') onPay?.();
    else if (action.kind === 'rebook') onRebook?.();
  };

  return (
    <div className="day-appt-row mb-2" data-testid="day-stage-card" data-stage={status} data-outside-hours={outsideHours ? 'true' : 'false'}>
      <div className="day-time-col flex items-center justify-end gap-1 pt-3" data-testid="day-time-col">
        <span className={`whitespace-nowrap tabular-nums leading-none ${isContinuing ? 'text-[13px] font-semibold text-slate-400' : `text-[13px] font-extrabold ${outsideHours ? 'text-slate-500' : 'text-slate-900'}`}`}>
          {isContinuing ? displayTime : timeLabel}
        </span>
        <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[status] || DOT.Scheduled}`} />
      </div>
      <div className={`relative min-w-0 flex-1 rounded-2xl border px-2.5 py-2 ${outsideHours ? 'bg-slate-100 border-slate-200' : (APPOINTMENT_STATUS_CARD_CLASS[status] || APPOINTMENT_STATUS_CARD_CLASS.Scheduled)}`}>
        {outsideHours && outsideHoursLabel ? (
          <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500" data-testid="out-of-hours-label">{outsideHoursLabel}</p>
        ) : null}
        <div className="flex min-w-0 items-start gap-1.5">
          <button type="button" onClick={onOpen} className="compact-hit min-h-0 min-w-0 flex-1 border-0 bg-transparent p-0 text-left">
            <h3 className="truncate text-[15px] font-extrabold leading-tight text-slate-900">
              {app?.patient_name || t('appointments.patientFallback')}
              {isContinuing ? <span className="text-[13px] font-medium text-slate-400"> {t('appointments.continued')}</span> : null}
            </h3>
            <p className="mt-0.5 truncate text-[13px] text-slate-700">{doctorName || '—'}</p>
          </button>
          <div className="flex shrink-0 items-start gap-1">
            <span className={`whitespace-nowrap rounded-full border px-2 py-1 text-[11px] font-bold uppercase leading-none ${BADGE_TONE[status] || BADGE_TONE.Scheduled}`}>
              {stageBadgeLabel(app?.status, language)}
            </span>
            {!isContinuing && (
              <button
                type="button"
                aria-label={t('appointments.fixStatus')}
                aria-expanded={fixOpen}
                disabled={pending}
                onClick={() => setFixOpen((open) => !open)}
                className="grid h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        {fixOpen && !isContinuing && (
          <div className="absolute right-2 top-10 z-20 w-36 rounded-xl border border-slate-200 bg-white shadow-lg py-1" data-testid="status-correction">
            {corrections.map((row) => (
              <button
                key={row.status}
                type="button"
                disabled={pending}
                onClick={() => { setFixOpen(false); onStatus?.(row.status); }}
                className="compact-hit w-full min-h-0 px-3 py-2 text-left text-[12px] font-bold text-slate-700 hover:bg-slate-50"
              >
                {row.label}
              </button>
            ))}
          </div>
        )}
        {actions.length > 0 && (
          <div className="mt-2 flex gap-1 min-w-0">
            {actions.map((action) => (
              <button
                key={action.id}
                type="button"
                disabled={pending}
                onClick={() => run(action)}
                className={`h-9 min-w-0 flex-1 rounded-lg border px-1 text-[11px] font-bold leading-tight whitespace-nowrap overflow-hidden text-ellipsis disabled:opacity-50 ${ACTION_TONE[action.id] || ACTION_TONE.treat}`}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
