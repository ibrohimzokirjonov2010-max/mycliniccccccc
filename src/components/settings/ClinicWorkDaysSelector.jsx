import { weekdayShortMondayFirst, weekdayFullMondayFirst } from '@/lib/weekdayLabels';
import { uniqueSortedDays, WEEKDAY_IDS } from '@/lib/publicWorkingHours';

export default function ClinicWorkDaysSelector({
  days,
  language = 'uz',
  t,
  onChange,
  compact = false,
}) {
  const selected = uniqueSortedDays(days?.length ? days : [1, 2, 3, 4, 5, 6]);
  const selectedSet = new Set(selected);
  const shorts = weekdayShortMondayFirst(language);
  const full = weekdayFullMondayFirst(language);
  const lastDayLocked = selected.length === 1;

  const toggleDay = (id) => {
    if (selectedSet.has(id)) {
      if (selected.length === 1) return;
      onChange?.(selected.filter((day) => day !== id));
      return;
    }
    onChange?.(uniqueSortedDays([...selected, id]));
  };

  return (
    <div className="min-w-0" data-testid="clinic-work-days">
      <p className={`font-bold text-slate-400 uppercase tracking-wider ${compact ? 'text-[10px] mb-1.5' : 'text-[10px] mb-1.5'}`}>
        {t('settings.weekDays')}
      </p>
      <div className="flex flex-wrap gap-1">
        {WEEKDAY_IDS.map((id, index) => {
          const active = selectedSet.has(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => toggleDay(id)}
              aria-pressed={active}
              aria-label={full[index]}
              title={active && lastDayLocked ? t('settings.lastDayHint') : full[index]}
              className={`min-w-[2.15rem] h-8 px-1.5 rounded-lg text-[11px] font-black border transition-all ${
                active
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-slate-50 text-slate-400 border-slate-200 hover:border-slate-300 hover:text-slate-600'
              } ${active && lastDayLocked ? 'cursor-default' : 'cursor-pointer'}`}
            >
              {shorts[index]}
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-slate-400 mt-1">
        {lastDayLocked ? t('settings.lastDayHint') : t('settings.daysOffHint')}
      </p>
    </div>
  );
}
