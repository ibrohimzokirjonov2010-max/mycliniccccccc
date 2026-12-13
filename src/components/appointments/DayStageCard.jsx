import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { normalizeAppointmentStatus } from '@/lib/appointmentStatus';
import { nextStageActions, stageBadgeLabel, statusCorrections } from '@/lib/appointmentQuickActions';

const CARD_TONE = {
  Scheduled: 'bg-[#EEF4FF] border-[#D6E3FB] border-l-[4px] border-l-[#1d6ff2]',
  Waiting: 'bg-emerald-50 border-emerald-200 border-l-[4px] border-l-emerald-600',
  'In Progress': 'bg-purple-50 border-purple-200 border-l-[4px] border-l-purple-600',
  Completed: 'bg-teal-50 border-teal-200 border-l-[4px] border-l-teal-700',
  'No-Show': 'bg-rose-50 border-rose-200 border-l-[4px] border-l-rose-600',
  Cancelled: 'bg-slate-50 border-slate-200 border-l-[4px] border-l-slate-400',
};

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
  onOpen,
  onStatus,
  onTreat,
  onPay,
  onRebook,
}) {
  const [fixOpen, setFixOpen] = useState(false);
  const status = normalizeAppointmentStatus(app?.status);
  const actions = isContinuing ? [] : nextStageActions(status, {
    canPay,
    hasPatient: !!app?.patient_id,
    hasVisit: !!app?.id,
  });
  const corrections = statusCorrections(app?.status);

  const run = (action) => {
    if (pending) return;
    if (action.status) onStatus?.(action.status);
    else if (action.kind === 'visit') onTreat?.();
    else if (action.kind === 'pay') onPay?.();
    else if (action.kind === 'rebook') onRebook?.();
  };

  return (
    <div className="flex gap-2 mb-2 min-w-0" data-testid="day-stage-card" data-stage={status}>
      <div className="flex items-start w-[52px] flex-shrink-0 pt-3 gap-1.5 justify-end">
        <span className={`tabular-nums ${isContinuing ? 'text-[13px] font-semibold text-slate-400' : 'text-[15px] font-extrabold text-slate-900'}`}>
          {isContinuing ? displayTime : timeLabel}
        </span>
        <span className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${DOT[status] || DOT.Scheduled}`} />
      </div>
      <div className={`flex-1 min-w-0 rounded-2xl px-3 py-2 border relative ${CARD_TONE[status] || CARD_TONE.Scheduled}`}>
        <div className="flex items-start gap-2 min-w-0">
          <button type="button" onClick={onOpen} className="compact-hit flex-1 min-w-0 text-left bg-transparent border-0 p-0 min-h-0">
            <h3 className="wrap-words font-extrabold text-slate-900 text-[15px] leading-tight">
              {app?.patient_name || 'Bemor'}
              {isContinuing ? <span className="text-[13px] font-medium text-slate-400"> (davomi)</span> : null}
            </h3>
            <p className="mt-0.5 break-words text-[13px] text-slate-700">{doctorName || '—'}</p>
          </button>
          <div className="flex items-start gap-1 shrink-0">
            <span className={`px-2 py-1 rounded-full border text-[11px] font-bold uppercase leading-none whitespace-nowrap ${BADGE_TONE[status] || BADGE_TONE.Scheduled}`}>
              {stageBadgeLabel(app?.status)}
            </span>
            {!isContinuing && (
              <button
                type="button"
                aria-label="Holatni tuzatish"
                aria-expanded={fixOpen}
                disabled={pending}
                onClick={() => setFixOpen((open) => !open)}
                className="compact-hit w-7 h-7 min-h-0 rounded-lg border border-slate-200 bg-white text-slate-500 grid place-items-center"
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
