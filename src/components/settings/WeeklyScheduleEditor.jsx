import {
  SCHEDULE_DAYS,
  displayEndClock,
  scheduleEndOptions,
  scheduleStartOptions,
} from '@/lib/staffSchedule';

const DAY_FALLBACK = {
  1: 'Dushanba',
  2: 'Seshanba',
  3: 'Chorshanba',
  4: 'Payshanba',
  5: 'Juma',
  6: 'Shanba',
  0: 'Yakshanba',
};

export default function WeeklyScheduleEditor({
  schedule,
  onChange,
  readOnly = false,
  compact = false,
  t,
}) {
  const label = (key, fallback) => (typeof t === 'function' ? t(key, fallback) : fallback);

  const patchDay = (dayId, next) => {
    if (readOnly) return;
    onChange?.({
      ...schedule,
      [dayId]: next,
    });
  };

  return (
    <div className={compact ? 'space-y-2' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2'} data-testid="weekly-schedule-editor">
      {SCHEDULE_DAYS.map(({ dayId }) => {
        const daySettings = schedule?.[dayId] || schedule?.[Number(dayId)] || { active: false, start: '09:00', end: '18:00' };
        const dayLabel = label(`settings.schedule.days.${dayId}`, DAY_FALLBACK[dayId]);
        return (
          <div
            key={dayId}
            className={compact
              ? 'flex items-center justify-between p-2.5 bg-slate-50 rounded-xl'
              : 'border border-slate-200 rounded-lg p-2.5 bg-white space-y-1.5 shadow-xs'}
          >
            <div className={compact ? 'flex items-center gap-2' : 'flex items-center justify-between'}>
              <label className={`text-xs font-bold text-slate-800 flex items-center gap-1.5 ${readOnly ? 'cursor-default' : 'cursor-pointer'}`}>
                <input
                  type="checkbox"
                  checked={!!daySettings.active}
                  disabled={readOnly}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5"
                  onChange={(e) => patchDay(dayId, { ...daySettings, active: e.target.checked })}
                />
                {dayLabel}
              </label>
              {!compact && (
                <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${daySettings.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                  {daySettings.active ? label('settings.schedule.active', 'Faol') : label('settings.schedule.off', 'Dam')}
                </span>
              )}
            </div>

            {daySettings.active ? (
              <div className={`flex items-center gap-1 text-xs ${compact ? '' : ''}`}>
                <select
                  aria-label={`${dayLabel} ${label('settings.schedule.start', 'Boshlanish')}`}
                  value={daySettings.start}
                  disabled={readOnly}
                  className={compact
                    ? 'h-7 rounded-lg border-slate-200 bg-white text-[11px] font-bold px-1'
                    : 'h-7 rounded border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 px-1 w-full'}
                  onChange={(e) => patchDay(dayId, { ...daySettings, start: e.target.value })}
                >
                  {scheduleStartOptions(daySettings.start).map((hour) => (
                    <option key={hour} value={hour}>{hour}</option>
                  ))}
                </select>
                <span className="text-slate-400 font-bold">-</span>
                <select
                  aria-label={`${dayLabel} ${label('settings.schedule.end', 'Tugash')}`}
                  value={daySettings.end === '24:00' ? '00:00' : daySettings.end}
                  disabled={readOnly}
                  data-testid={dayId === '1' ? 'schedule-monday-end' : undefined}
                  className={compact
                    ? 'h-7 rounded-lg border-slate-200 bg-white text-[11px] font-bold px-1'
                    : 'h-7 rounded border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 px-1 w-full'}
                  onChange={(e) => patchDay(dayId, { ...daySettings, end: e.target.value })}
                >
                  {scheduleEndOptions(daySettings.end).map((hour) => (
                    <option key={`end-${hour}`} value={hour}>{displayEndClock(hour)}</option>
                  ))}
                </select>
              </div>
            ) : (
              compact ? <span className="text-[10px] text-slate-400 italic">{label('settings.schedule.dayOff', 'Dam olish')}</span> : null
            )}
          </div>
        );
      })}
    </div>
  );
}
