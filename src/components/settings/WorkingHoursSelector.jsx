import { Clock } from 'lucide-react';
import {
  formatPublicWorkingHours,
  isValidPublicHours,
  timeSelectOptions,
  uniqueSortedDays,
  weekdayShortLabels,
  WEEKDAY_IDS,
} from '@/lib/publicWorkingHours';

export default function WorkingHoursSelector({
  days,
  open,
  close,
  onChange,
  language = 'uz',
  t,
  legacyText = '',
}) {
  const labels = weekdayShortLabels(language);
  const selected = uniqueSortedDays(days);
  const selectedSet = new Set(selected);
  const summary = formatPublicWorkingHours({ days: selected, open, close }, language);
  const lastDayLocked = selected.length === 1;
  const timesInvalid = !isValidPublicHours({ days: selected, open, close }) && selected.length > 0;
  const openOptions = timeSelectOptions(open);
  const closeOptions = timeSelectOptions(close);

  const emit = (next) => {
    onChange?.({
      days: uniqueSortedDays(next.days ?? selected),
      open: next.open ?? open,
      close: next.close ?? close,
    });
  };

  const toggleDay = (id) => {
    if (selectedSet.has(id)) {
      if (selected.length === 1) return;
      emit({ days: selected.filter((day) => day !== id) });
      return;
    }
    emit({ days: [...selected, id] });
  };

  const label = (key, fallback) => (typeof t === 'function' ? t(key, fallback) : fallback);

  return (
    <div className="space-y-2" data-testid="working-hours-selector">
      {legacyText ? (
        <p className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5 leading-relaxed">
          {label('settings.publicPage.legacyHoursHint', 'Saqlangan matn')}: {legacyText}
        </p>
      ) : null}

      <div>
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
          {label('settings.publicPage.weekDays', 'Hafta kunlari')}
        </p>
        <div className="flex flex-wrap gap-1">
          {WEEKDAY_IDS.map((id) => {
            const active = selectedSet.has(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => toggleDay(id)}
                aria-pressed={active}
                aria-label={labels[id]}
                title={active && lastDayLocked
                  ? label('settings.publicPage.lastDayHint', 'Kamida bitta ish kuni qolishi kerak')
                  : labels[id]}
                className={`min-w-[2.15rem] h-8 px-1.5 rounded-lg text-[11px] font-black border transition-all ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-slate-50 text-slate-400 border-slate-200 hover:border-slate-300 hover:text-slate-600'
                } ${active && lastDayLocked ? 'cursor-default' : 'cursor-pointer'}`}
              >
                {labels[id]}
              </button>
            );
          })}
        </div>
        {lastDayLocked ? (
          <p className="text-[10px] text-slate-400 mt-1">
            {label('settings.publicPage.lastDayHint', 'Kamida bitta ish kuni qolishi kerak')}
          </p>
        ) : (
          <p className="text-[10px] text-slate-400 mt-1">
            {label('settings.publicPage.daysOffHint', 'Tanlanmagan kunlar dam olish kuni')}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            {label('settings.publicPage.openTime', 'Ochilish vaqti')}
          </span>
          <select
            aria-label={label('settings.publicPage.openTime', 'Ochilish vaqti')}
            value={open}
            onChange={(e) => emit({ open: e.target.value })}
            className="w-full h-9 px-2 text-xs font-bold border border-slate-200 rounded-lg bg-white focus:border-indigo-500 focus:outline-none font-mono"
          >
            {openOptions.map((time) => (
              <option key={`open-${time}`} value={time}>{time}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            {label('settings.publicPage.closeTime', 'Yopilish vaqti')}
          </span>
          <select
            aria-label={label('settings.publicPage.closeTime', 'Yopilish vaqti')}
            value={close}
            onChange={(e) => emit({ close: e.target.value })}
            className="w-full h-9 px-2 text-xs font-bold border border-slate-200 rounded-lg bg-white focus:border-indigo-500 focus:outline-none font-mono"
          >
            {closeOptions.map((time) => (
              <option key={`close-${time}`} value={time}>{time}</option>
            ))}
          </select>
        </label>
      </div>

      {timesInvalid ? (
        <p className="text-[11px] font-bold text-rose-600">
          {label('settings.publicPage.closeAfterOpen', 'Yopilish vaqti ochilish vaqtidan keyin bo\'lishi kerak')}
        </p>
      ) : null}

      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
        <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        <p className="text-[11px] font-bold text-slate-800" data-testid="working-hours-summary">
          {legacyText || summary}
        </p>
      </div>
    </div>
  );
}
