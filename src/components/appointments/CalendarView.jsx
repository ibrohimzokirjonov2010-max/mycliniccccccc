import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { Clock, AlertCircle } from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageContext';
import { cn } from '@/lib/utils';
import { AppointmentQuickView } from './DoctorDayGrid';
import { tashkentToday } from '@/lib/clinicTime';
import { scheduleSlotKind, slotsForDoctors } from '@/lib/bookingHours';
import { appointmentDoctor, extendSlotsForAppointments, layoutOverlappingCards, slotIsOutsideWorkingHours } from '@/lib/calendarGridSlots';
import { buildClinicTimeSlots } from '@/lib/clinicHours';
import { useClinic } from '@/lib/ClinicContext';

const statusStyles = {
  Scheduled: { bg: 'bg-blue-50', border: 'border-blue-200', pill: 'bg-[#1499AD]', text: 'text-[#1499AD]' },
  Waiting: { bg: 'bg-amber-50', border: 'border-amber-200', pill: 'bg-amber-500', text: 'text-amber-700' },
  'In Progress': { bg: 'bg-emerald-50', border: 'border-emerald-200', pill: 'bg-emerald-500', text: 'text-emerald-700' },
  Pending: { bg: 'bg-orange-50', border: 'border-orange-200', pill: 'bg-orange-500', text: 'text-orange-700' },
  Completed: { bg: 'bg-slate-50', border: 'border-slate-200', pill: 'bg-slate-400', text: 'text-slate-600' },
  Cancelled: { bg: 'bg-rose-50', border: 'border-rose-200', pill: 'bg-rose-500', text: 'text-rose-700' },
  'No-Show': { bg: 'bg-slate-50', border: 'border-slate-200', pill: 'bg-slate-300', text: 'text-slate-500' }
};

/**
 * Premium Calendar View
 */
export default function CalendarView({ appointments = [], doctors = [], selectedDoctorId = null, onSlotClick, onEditClick, currentDate: propDate, onDateChange }) {
  const { t } = useTranslation();
  const { workStartHour, workEndHour } = useClinic();
  
  // Use prop if available, otherwise fallback to today
  const currentDate = propDate || new Date();
  
  const gridRef = useRef(null);

  const [quickView, setQuickView] = useState(null); // { appointment, rect }

  useEffect(() => {
    if (!quickView) return;

    const handleScroll = () => {
      setQuickView(null);
    };

    const mainEl = document.querySelector('main');
    if (mainEl) {
      mainEl.addEventListener('scroll', handleScroll, { passive: true });
    }

    const gridEl = gridRef.current;
    if (gridEl) {
      gridEl.addEventListener('scroll', handleScroll, { passive: true });
    }
    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      if (mainEl) {
        mainEl.removeEventListener('scroll', handleScroll);
      }
      if (gridEl) {
        gridEl.removeEventListener('scroll', handleScroll);
      }
      window.removeEventListener('scroll', handleScroll);
    };
  }, [quickView]);

  const handleAppointmentClick = (e, appointment) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setQuickView({ appointment, rect });
  };

  // Month and Day names with safety fallbacks
  const months = useMemo(() => {
    const m = t('common.months', { returnObjects: true });
    return Array.isArray(m) ? m : ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'];
  }, [t]);

  const daysShort = useMemo(() => {
    const d = t('common.days', { returnObjects: true });
    return Array.isArray(d) ? d : ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];
  }, [t]);

  useEffect(() => { if (gridRef.current) gridRef.current.scrollTop = 100; }, []);

  const weekDays = useMemo(() => {
    const s = new Date(currentDate);
    const day = s.getDay();
    // Adjust to start from Monday
    s.setDate(s.getDate() - day + (day === 0 ? -6 : 1));
    s.setHours(0, 0, 0, 0);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(s);
      d.setDate(d.getDate() + i);
      return d;
    });
  }, [currentDate]);

  const todayStr = tashkentToday();
  const clinicSlots = useMemo(
    () => buildClinicTimeSlots(workStartHour, workEndHour),
    [workStartHour, workEndHour],
  );
  const clinicWindow = useMemo(() => ({ start: workStartHour, end: workEndHour }), [workStartHour, workEndHour]);
  const shadeDoctors = useMemo(() => {
    if (selectedDoctorId == null || selectedDoctorId === '') return doctors;
    return (doctors || []).filter((doc) => String(doc.id) === String(selectedDoctorId));
  }, [doctors, selectedDoctorId]);
  const viewedDateKey = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`;
  const workingHourSlots = useMemo(
    () => slotsForDoctors(shadeDoctors.length ? shadeDoctors : doctors, viewedDateKey, clinicSlots),
    [shadeDoctors, doctors, viewedDateKey, clinicSlots],
  );
  const weekDateKeys = useMemo(
    () => weekDays.map((day) => `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`),
    [weekDays],
  );
  const timeSlots = useMemo(
    () => extendSlotsForAppointments(workingHourSlots, appointments, { dates: weekDateKeys }),
    [workingHourSlots, appointments, weekDateKeys],
  );
  const workingSlotsByDate = useMemo(() => {
    const map = {};
    weekDateKeys.forEach((dateKey) => {
      map[dateKey] = slotsForDoctors(shadeDoctors.length ? shadeDoctors : doctors, dateKey, clinicSlots);
    });
    return map;
  }, [weekDateKeys, shadeDoctors, doctors, clinicSlots]);

  const apptsByDate = useMemo(() => {
    const normalize = (d) => {
        if (!d) return '';
        const clean = String(d).split('T')[0];
        if (clean.includes('.')) {
            const parts = clean.split('.');
            if (parts[0].length === 4) return `${parts[0]}-${parts[1]}-${parts[2]}`;
            return `${parts[2]}-${parts[1]}-${parts[0]}`;
        }
        return clean;
    };
    const map = {};
    (appointments || []).forEach(a => {
      const dStr = normalize(a.date);
      if (!map[dStr]) map[dStr] = [];
      map[dStr].push(a);
    });
    return map;
  }, [appointments]);

  const getSlotAppointments = useCallback((date, time) => {
    // Robust local date formatting (YYYY-MM-DD) to avoid timezone shifts
    const dStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const dayAppts = apptsByDate[dStr] || [];
    const [h, m] = time.split(':').map(Number);
    const slotStart = h * 60 + m;

    return dayAppts.filter(a => {
      if (a.status === 'Cancelled') return false;
      const [ah, am] = (a.time || '00:00').split(':').map(Number);
      const aStart = ah * 60 + am;
      const aDuration = parseInt(a.duration) || 60;
      const aEnd = aStart + aDuration;
      // Show appointment in all slots it occupies
      return (aStart >= slotStart && aStart < slotStart + 60) || (aStart < slotStart && aEnd > slotStart);
    });
  }, [apptsByDate]);

  return (
    <div className="bg-white flex flex-col overflow-hidden" style={{height: 'calc(100vh - 200px)', minHeight: '500px'}}>
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Week Day Titles */}
        <div className="grid grid-cols-[68px_repeat(7,1fr)] bg-white border-b border-slate-300">
          <div className="flex items-center justify-center border-r border-slate-300">
            <Clock className="w-3 h-3 text-[#1499AD] opacity-40" />
          </div>
          {weekDays.map((day, idx) => {
            const dStr = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
            const isToday = dStr === todayStr;
            return (
              <div key={idx} className={cn("py-1.5 lg:py-1 text-center border-r border-slate-300 last:border-0", isToday && "bg-blue-50/30")}>
                <span className={cn("text-[9px] font-black uppercase tracking-[0.1em]", isToday ? "text-[#1499AD]" : "text-slate-400")}>
                  {daysShort[idx]}
                </span>
                <p className={cn("text-[15px] lg:text-[13px] font-black leading-tight tracking-tighter mt-0.5 lg:mt-0", isToday ? "text-[#1499AD]" : "text-slate-900")}>
                  {day.getDate()}
                </p>
                {isToday && <div className="w-1.5 h-1.5 rounded-full bg-[#1499AD] mx-auto mt-0.5 lg:mt-0" />}
              </div>
            );
          })}
        </div>

        {/* Time Grid Scrollable Area */}
        <div ref={gridRef} className="flex-1 overflow-y-auto no-scrollbar bg-slate-50/10">
          <div className="grid grid-cols-[68px_repeat(7,1fr)]">
            {timeSlots.map(time => {
              const rowOutsideHours = slotIsOutsideWorkingHours(time, workingHourSlots);
              const rowMin = "h-[56px] max-h-[56px] overflow-hidden";
              const fullLabel = t('appointments.outsideWorkingHours');
              const shortLabel = t('appointments.outsideWorkingHoursShort');
              return (
              <div key={time} className="contents group">
                <div
                  title={rowOutsideHours ? fullLabel : undefined}
                  aria-label={rowOutsideHours ? `${time} ${fullLabel}` : time}
                  className={cn(rowMin, "py-1 px-1.5 text-[9px] lg:text-[12px] font-black border-r border-b border-slate-300 text-right tracking-tight leading-none transition-colors", rowOutsideHours ? "bg-slate-100 text-slate-400" : "bg-white text-slate-500 group-hover:bg-slate-50")}
                >
                  <span className="block whitespace-nowrap">{time}</span>
                  {rowOutsideHours && (
                    <span className="mt-0.5 block whitespace-nowrap text-[8px] font-bold text-slate-500" data-testid="out-of-hours-label">{shortLabel}</span>
                  )}
                </div>
                {weekDays.map((day, dIdx) => {
                  const dStr = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
                  const appts = getSlotAppointments(day, time);
                  const isToday = dStr === todayStr;
                  const isEmpty = appts.length === 0;
                  const dayWorkingSlots = workingSlotsByDate[dStr] || workingHourSlots;
                  const outsideHours = slotIsOutsideWorkingHours(time, dayWorkingSlots);
                  const canBookEmpty = isEmpty && workingHourSlots.includes(time);
                  const slotHour = Number(String(time).slice(0, 2));
                  const startAppts = appts.filter((a) => Number(String(a.time || '00:00').split(':')[0]) === slotHour);
                  const contAppts = appts.filter((a) => Number(String(a.time || '00:00').split(':')[0]) !== slotHour);
                  const laidOut = layoutOverlappingCards(startAppts);

                  return (
                    <div
                      key={dIdx}
                      onClick={() => canBookEmpty && onSlotClick && onSlotClick(dStr, time)}
                      data-outside-hours={outsideHours ? 'true' : 'false'}
                      data-testid={`week-slot-${dStr}-${time}`}
                      className={cn(
                        rowMin, "border-r border-b border-slate-300 transition-all relative",
                        canBookEmpty && "hover:bg-slate-100/50 cursor-pointer",
                        outsideHours && "bg-slate-100",
                        isToday && !outsideHours && "bg-blue-50/20"
                      )}
                    >
                      {contAppts.map((a) => (
                        <div
                          key={`cont-${a.id}`}
                          className="pointer-events-none absolute inset-x-0.5 inset-y-0.5 z-10 rounded-lg border border-slate-100 bg-slate-50/80 opacity-30"
                        />
                      ))}
                      {laidOut.length > 0 && (
                      <div className="absolute inset-0.5 z-20 flex gap-0.5">
                      {laidOut.map(({ appointment: a }) => {
                        const style = statusStyles[a.status] || statusStyles.Scheduled;
                        const doc = appointmentDoctor(doctors, a);
                        const cardOutside = scheduleSlotKind(doc?.workingHours, dStr, a.time, clinicWindow) !== 'ok';
                        return (
                          <div
                            key={a.id}
                            onClick={(e) => handleAppointmentClick(e, a)}
                            data-testid="week-appt-card"
                            data-outside-hours={cardOutside ? 'true' : 'false'}
                            title={cardOutside ? fullLabel : undefined}
                            className={cn(
                              "relative min-w-0 flex-1 rounded-lg border flex flex-col shadow-sm transition-all active:scale-[0.98] cursor-pointer overflow-hidden",
                              cardOutside ? "bg-slate-100 border-slate-300" : `bg-white ${style.border}`
                            )}
                          >
                            <div className={cn("absolute left-0 top-0 bottom-0 w-[3px] rounded-l-lg", style.pill)} />
                            <div className="pl-2 pr-1 pt-1 pb-1 flex flex-col gap-0.5 min-w-0">
                              <div className="flex items-center justify-between gap-1 min-w-0">
                                <h4 className="text-[11px] lg:text-[13px] font-[800] lg:font-semibold text-slate-900 leading-tight truncate flex-1">{a.patient_name}</h4>
                                {cardOutside ? (
                                  <span
                                    className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-600"
                                    title={fullLabel}
                                    aria-label={fullLabel}
                                    data-testid="out-of-hours-badge"
                                  >
                                    <Clock className="h-2.5 w-2.5" />
                                  </span>
                                ) : (
                                  <div className={cn("shrink-0 w-1.5 h-1.5 rounded-full", style.pill)} />
                                )}
                              </div>
                              <div className="flex items-center gap-1 min-w-0">
                                <Clock className="w-2 h-2 lg:w-3 lg:h-3 shrink-0 text-slate-300" />
                                <span className={cn("text-[9px] lg:text-[12px] font-bold shrink-0", style.text)}>{a.time}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      </div>
                      )}
                    </div>
                  );
                })}
              </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Legend & Footer */}
      <div className="px-4 py-2 lg:py-1 border-t border-slate-100 flex items-center justify-between bg-white">
        <div className="flex items-center gap-3 flex-wrap">
          {Object.entries(statusStyles).map(([status, style]) => (
            <div key={status} className="flex items-center gap-1">
              <div className={cn("w-1.5 h-1.5 rounded-full", style.pill)} />
              <span className="text-[8px] font-bold text-slate-400 tracking-wide">
                {t(`status.${status}`) !== `status.${status}` ? t(`status.${status}`) : status}
              </span>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-1 text-slate-300">
          <AlertCircle className="w-2.5 h-2.5" />
          <span className="text-[8px] font-medium italic">{t('remaining.ui.clickSlotHint')}</span>
        </div>
      </div>

      {/* Quick View Popup */}
      {quickView && (
        <AppointmentQuickView
          appointment={quickView.appointment}
          rect={quickView.rect}
          onClose={() => setQuickView(null)}
          onEdit={(appt) => {
            setQuickView(null);
            onEditClick?.(appt);
          }}
        />
      )}
    </div>
  );
}
