import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { profileState } from '@/hooks/useBack';
import { useNavigate, useLocation } from 'react-router-dom';
import { useRestorableState, useRestorableDate } from '@/hooks/useRestorableState';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight,
  Plus, XCircle, Search, ChevronDown, SlidersHorizontal
} from 'lucide-react';
import { base44, invalidateEntityRequestCache } from '@/api/base44Client';
import { mergeSavedAppointment, resolveMobileSaveView, shouldApplyMobileLoad } from '@/lib/mobileAppointmentReload';
import PullToRefresh from '@/components/ui/PullToRefresh';
import { HeaderAction, PageHeader } from '@/components/layout/PageHeader';
import AppointmentModal from '@/components/appointments/AppointmentModal';
import AppointmentTreatmentModal from '@/components/appointments/AppointmentTreatmentModal';
import { toast } from 'sonner';
import { syncLinkedPlanForAppointmentStatus, getAppointmentPlanId } from '@/lib/appointmentPlan';
import { appointmentStatusLabel, normalizeAppointmentStatus } from '@/lib/appointmentStatus';
import { applyStatusOptimistic, mayOfferPayment } from '@/lib/appointmentQuickActions';
import DayStageCard from '@/components/appointments/DayStageCard';
import '@/components/appointments/appointmentSheet.css';
const PaymentsAddModal = lazy(() => import('./Payments'));
import { useTranslation } from '@/i18n/LanguageContext';
import { useAuth } from '@/lib/AuthContext';
import { appointmentMatchesDoctor } from '@/utils/doctorMatch';
import { isCancelledStatus } from '@/utils/clinicMetrics';
import { useClinic } from '@/lib/ClinicContext';
import { buildClinicTimeSlots } from '@/lib/clinicHours';
import { slotsForDoctors } from '@/lib/bookingHours';
import { appointmentIsOutsideWorkingHours, extendSlotsForAppointments, slotIsOutsideWorkingHours } from '@/lib/calendarGridSlots';
import { appearsOnSchedule } from '@/lib/scheduleDoctors';
import { nextHourClock, slotRangeLabel } from '@/lib/staffSchedule';
import { weekdayFullSundayFirst, weekdayShortMondayFirst, weekdayShortSundayFirst } from '@/lib/weekdayLabels';

/**
 * Premium SaaS Mobile Appointments
 * Modern healthcare CRM design with timeline view
 */

export default function MobileAppointmentsV2() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, language } = useTranslation();
  const daysShort = weekdayShortSundayFirst(language);
  const daysLong = weekdayFullSundayFirst(language);
  const { user, isDoctor } = useAuth();
  const { workStartHour, workEndHour, workDays } = useClinic();
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [services, setServices] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(false);
  const loadingTimerRef = useRef(null);
  const hasLoadedInitial = useRef(false);
  const loadGen = useRef(0);
  const doctorFilterReady = useRef(false);
  const pendingIdsRef = useRef(new Set());
  const [pendingIds, setPendingIds] = useState(() => new Set());
  const [rebookDoctorId, setRebookDoctorId] = useState(null);
  // Orqaga qaytganda tanlangan sana/shifokor/qidiruv tiklanadi
  const [selectedDate, setSelectedDate] = useRestorableDate('selectedDate', () => new Date());
  const [showAddModal, setShowAddModal] = useState(false);
  const [sharedPay, setSharedPay] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showTreatmentModal, setShowTreatmentModal] = useState(false);
  const [treatmentAppointment, setTreatmentAppointment] = useState(null);
  const [editingAppointment, setEditingAppointment] = useState(null);
  
  // iPhone-style Calendar State
  const [showMonthView, setShowMonthView] = useState(false);
  const [viewDate, setViewDate] = useRestorableDate('viewDate', () => new Date(selectedDate));
  const [selectedDoctorId, setSelectedDoctorId] = useRestorableState('selectedDoctorId', null);
  const [searchQuery, setSearchQuery] = useRestorableState('searchQuery', '');
  // Xodimlar sahifasidan: shifokorning barcha qabullari ro'yxati (kun bo'yicha emas)
  const [listAll, setListAll] = useRestorableState('listAll', false);
  const [hideCancelled, setHideCancelled] = useRestorableState('hideCancelled', false);
  
  // Form state for prefilling
  const toLocalDateStr = (d) => {
    const date = d || new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };

  const [formData, setFormData] = useState({
    date: toLocalDateStr(),
    time: '09:00'
  });
  const [prefillPat, setPrefillPat] = useState(null);

  const openAddAppointmentModal = useCallback(() => {
    setFormData((prev) => ({
      ...prev,
      date: toLocalDateStr(selectedDate)
    }));
    setRebookDoctorId(null);
    setPrefillPat(null);
    setShowAddModal(true);
  }, [selectedDate]);

  // Check for navigation state to open modal or filter a doctor
  // Qaytganda (Orqaga) kelgan filtr qayta qo'llanmasligi uchun — qo'llangan yozuv key'i saqlanadi
  const [handledNavStored, setHandledNavStored] = useRestorableState('handledNav', null);
  const handledNavKey = useRef(handledNavStored);
  useEffect(() => {
    const incomingId = location.state?.doctorId;
    if (incomingId != null && incomingId !== '' && handledNavKey.current !== location.key) {
      const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(location.state?.date || '').split('T')[0]);
      if (dateMatch) {
        // Aniq kun: shu kun + shifokor
        const next = new Date(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3]));
        setSelectedDate(next);
        setViewDate(next);
        setListAll(false);
        setHideCancelled(false);
        setSearchQuery('');
        handledNavKey.current = location.key; setHandledNavStored(location.key);
      } else if (location.state?.listPeriod === 'all') {
        // Shifokorning barcha qabullari
        setListAll(true);
        setHideCancelled(!!location.state?.excludeCancelled);
        setSearchQuery('');
        handledNavKey.current = location.key; setHandledNavStored(location.key);
      } else if (appointments.length) {
        const name = String(location.state?.doctorName || '').trim().toLowerCase();
        const dates = appointments
          .filter((a) => {
            if (String(a.doctor_id) === String(incomingId)) return true;
            const doctorName = String(a.doctor_name || '').trim().toLowerCase();
            return name.length > 1 && doctorName && (doctorName.includes(name) || name.includes(doctorName));
          })
          .map((a) => String(a.date || '').split('T')[0].split(' ')[0])
          .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
          .sort();
        if (dates.length) {
          const [y, m, d] = dates[dates.length - 1].split('-').map(Number);
          const next = new Date(y, m - 1, d);
          setSelectedDate(next);
          setViewDate(next);
        }
        handledNavKey.current = location.key; setHandledNavStored(location.key);
      }
      setSelectedDoctorId(incomingId);
    }
    if (location.state?.openAddModal) {
      if (location.state?.prefillPatient) setPrefillPat({ id: location.state.prefillPatient, name: location.state.prefillPatientName || '' });
      openAddAppointmentModal();
      window.history.replaceState({ ...(window.history.state || {}), usr: null }, document.title);
    }
  }, [location.state, location.key, openAddAppointmentModal, appointments]);

  const loadData = useCallback(async (opts = {}) => {
    const gen = ++loadGen.current;
    try {
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);
      if (!hasLoadedInitial.current) {
        loadingTimerRef.current = setTimeout(() => {
          setLoading(true);
        }, 150);
      }
      if (opts.fresh) invalidateEntityRequestCache('Appointment');
      const apps = await base44.entities.Appointment.list('-date', 500);
      if (!shouldApplyMobileLoad(gen, loadGen.current)) return;
      const normalizedApps = apps.map(a => {
        let tStr = a.time || '08:00';
        const parts = tStr.split(':');
        if (parts.length >= 2) {
          const h = parts[0].padStart(2, '0');
          const m = parts[1].padStart(2, '0');
          tStr = `${h}:${m}`;
        }
        
        let dStr = a.date || '';
        if (dStr) {
          const clean = String(dStr).split('T')[0].split(' ')[0];
          if (clean.includes('.')) {
            const dParts = clean.split('.');
            if (dParts[0].length === 4) dStr = `${dParts[0]}-${dParts[1]}-${dParts[2]}`;
            else dStr = `${dParts[2]}-${dParts[1]}-${dParts[0]}`;
          } else {
             dStr = clean;
          }
        }
        
        return { ...a, time: tStr, date: dStr };
      });
      if (!shouldApplyMobileLoad(gen, loadGen.current)) return;
      setAppointments(normalizedApps);
      if (isDoctor && user?.id) setSelectedDoctorId(user.id);
      setLoading(false);
      const [rawPats, servs, users] = await Promise.all([
        base44.entities.Patient.list(isDoctor ? '-created_date' : 'full_name', isDoctor ? 500 : 50),
        base44.entities.Service.list('name', 100),
        base44.entities.User.list('name', 50),
      ]);
      if (!shouldApplyMobileLoad(gen, loadGen.current)) return;
      const pats = isDoctor && user?.id
        ? (rawPats || []).filter(p =>
            String(p.main_treatment_provider) === String(user.id) ||
            String(p.main_treatment_provider) === String(user.name) ||
            String(p.created_by_id) === String(user.id)
          )
        : (rawPats || []);
      setPatients(pats);
      setServices(servs);
      const filteredDocs = isDoctor && user?.id
        ? users.filter(u => String(u.id) === String(user.id) || u.name === user.name)
        : users.filter(u => appearsOnSchedule(u));
      setDoctors(filteredDocs);
      
      // First load pins a doctor. Later reloads keep the active chip, including Barcha.
      setSelectedDoctorId((prevSelectedDoctorId) => {
        if (isDoctor && user?.id) return user.id;
        if (filteredDocs.length === 0) return prevSelectedDoctorId;
        const hasSelectedDoctor = filteredDocs.some((doc) => String(doc.id) === String(prevSelectedDoctorId));
        if (hasSelectedDoctor) {
          doctorFilterReady.current = true;
          return prevSelectedDoctorId;
        }
        if (doctorFilterReady.current) return prevSelectedDoctorId;
        doctorFilterReady.current = true;
        return filteredDocs[0].id;
      });
      hasLoadedInitial.current = true;
    } catch (error) {
      console.error('Failed to load data:', error);
    } finally {
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);
      setLoading(false);
    }
  }, [isDoctor, user]);

  const handleAppointmentSaved = useCallback(async (saved) => {
    const view = resolveMobileSaveView({ saved, selectedDoctorId });
    if (view.dateKey) {
      const [year, month, day] = view.dateKey.split('-').map(Number);
      const next = new Date(year, month - 1, day);
      setSelectedDate(next);
      setViewDate(next);
    }
    if (view.doctorId !== (selectedDoctorId == null || selectedDoctorId === '' ? null : String(selectedDoctorId))) {
      setSelectedDoctorId(view.doctorId);
    }
    if (saved?.id) {
      setAppointments((prev) => mergeSavedAppointment(prev, {
        ...saved,
        date: view.dateKey || saved.date,
        time: String(saved.time || '').slice(0, 5),
      }));
    }
    // Pass the saved date and doctor explicitly. loadData must not close over the
    // day/chip that was on screen before this save.
    await loadData({ date: view.dateKey, doctorId: view.doctorId, fresh: true });
  }, [loadData, selectedDoctorId]);

  useEffect(() => {
    const reload = () => { loadData(); };
    window.addEventListener('crm-schedule-updated', reload);
    window.addEventListener('crm-data-updated', reload);
    return () => {
      window.removeEventListener('crm-schedule-updated', reload);
      window.removeEventListener('crm-data-updated', reload);
    };
  }, [loadData]);

  const handleSearchResultClick = useCallback((app) => {
    if (!app.date) return;
    
    const normalizeToDate = (d) => {
      if (!d) return new Date();
      // Split by T or Space to get ONLY the date part
      const clean = String(d).split(/[T ]/)[0];
      if (clean.includes('.')) {
        const parts = clean.split('.');
        if (parts[0].length === 4) return new Date(parts[0], parts[1]-1, parts[2]);
        return new Date(parts[2], parts[1]-1, parts[0]);
      }
      const [y, m, day] = clean.split('-').map(Number);
      if (isNaN(y) || isNaN(m) || isNaN(day)) return new Date();
      return new Date(y, m-1, day);
    };

    const targetDate = normalizeToDate(app.date);
    setSelectedDate(targetDate);
    setViewDate(new Date(targetDate));
    setSearchQuery('');
    setListAll(false);
    setShowMonthView(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getMondayFirstDayIndex = (date) => {
    const dayIndex = date.getDay();
    return dayIndex === 0 ? 6 : dayIndex - 1;
  };

  const getWeekDays = () => {
    const days = [];
    const startOfWeek = new Date(selectedDate);
    startOfWeek.setDate(selectedDate.getDate() - getMondayFirstDayIndex(selectedDate));
    for (let i = 0; i < 7; i++) {
      const day = new Date(startOfWeek);
      day.setDate(startOfWeek.getDate() + i);
      days.push(day);
    }
    return days;
  };

  const getMonthDays = () => {
    const days = [];
    const firstDayOfMonth = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
    const lastDayOfMonth = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0);
    const prevMonthLastDay = new Date(viewDate.getFullYear(), viewDate.getMonth(), 0);
    const firstDayDayOfWeek = getMondayFirstDayIndex(firstDayOfMonth);
    for (let i = firstDayDayOfWeek - 1; i >= 0; i--) {
      const day = new Date(prevMonthLastDay);
      day.setDate(prevMonthLastDay.getDate() - i);
      days.push({ date: day, isCurrentMonth: false });
    }
    for (let i = 1; i <= lastDayOfMonth.getDate(); i++) {
      const day = new Date(viewDate.getFullYear(), viewDate.getMonth(), i);
      days.push({ date: day, isCurrentMonth: true });
    }
    const remainingDays = 42 - days.length;
    for (let i = 1; i <= remainingDays; i++) {
      const day = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, i);
      days.push({ date: day, isCurrentMonth: false });
    }
    return days;
  };

  const changeMonth = (offset) => {
    const next = new Date(viewDate);
    next.setMonth(next.getMonth() + offset);
    setViewDate(next);
  };

  const getFormatDate = (d) => {
    if (!d) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const filteredAppointments = useMemo(() => {
    let result = appointments;
    
    // Normalize date function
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

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return result.filter(a => {
        const pName = (a.patient_name || '').toLowerCase();
        const sName = (a.service_name || '').toLowerCase();
        const phone = (a.patient_phone || '').toLowerCase();
        return pName.includes(q) || sName.includes(q) || phone.includes(q);
      }).sort((a, b) => {
        const da = normalize(a.date);
        const db = normalize(b.date);
        if (da !== db) return db.localeCompare(da); // Newest first when searching
        return (a.time || '00:00').localeCompare(b.time || '00:00');
      });
    }

    if (listAll) {
      const selectedDoc = doctors.find((d) => String(d.id) === String(selectedDoctorId));
      const docName = selectedDoc?.name || selectedDoc?.full_name || '';
      return result
        .filter((a) => (selectedDoctorId ? appointmentMatchesDoctor(a, selectedDoctorId, docName) : true))
        .filter((a) => !(hideCancelled && isCancelledStatus(a.status)))
        .sort((a, b) => {
          const da = normalize(a.date);
          const db = normalize(b.date);
          if (da !== db) return db.localeCompare(da);
          return (a.time || '00:00').localeCompare(b.time || '00:00');
        });
    }

    return result.filter(app => {
      if (!app.date) return false;
      const sameDate = normalize(app.date) === getFormatDate(selectedDate);
      if (!sameDate) return false;
      if (selectedDoctorId) {
        const idMatch = String(app.doctor_id) === String(selectedDoctorId);
        const selectedDoc = doctors.find((d) => String(d.id) === String(selectedDoctorId));
        const selectedName = String(selectedDoc?.name || selectedDoc?.full_name || '').trim().toLowerCase();
        const doctorName = String(app.doctor_name || '').trim().toLowerCase();
        const nameMatch = selectedName.length > 1 && doctorName && (doctorName.includes(selectedName) || selectedName.includes(doctorName));
        if (!idMatch && !nameMatch) return false;
      }
      return true;
    }).sort((a, b) => (a.time || '00:00').localeCompare(b.time || '00:00'));
  }, [appointments, selectedDate, selectedDoctorId, searchQuery, doctors, listAll, hideCancelled]);

  const clinicSlots = useMemo(
    () => buildClinicTimeSlots(workStartHour, workEndHour),
    [workStartHour, workEndHour],
  );

  const workingHourSlots = useMemo(() => {
    const dateStr = toLocalDateStr(selectedDate);
    const visible = selectedDoctorId
      ? doctors.filter((doc) => String(doc.id) === String(selectedDoctorId))
      : doctors;
    return slotsForDoctors(visible, dateStr, clinicSlots);
  }, [clinicSlots, doctors, selectedDate, selectedDoctorId]);

  const WORKING_HOURS = useMemo(() => {
    const dateStr = toLocalDateStr(selectedDate);
    return extendSlotsForAppointments(workingHourSlots, filteredAppointments, {
      dates: dateStr,
      includeCancelled: true,
    });
  }, [workingHourSlots, filteredAppointments, selectedDate]);

  const apptsBySlot = useMemo(() => {
    const map = {};
    filteredAppointments.forEach(a => {
      const [ah, am] = (a.time || '00:00').split(':').map(Number);
      const aStartMin = ah * 60 + am;
      const duration = parseInt(a.duration) || 30;
      const aEndMin = aStartMin + duration;

      // Hourly rows: 15:30 still belongs on the 15:00 slot.
      WORKING_HOURS.forEach(slot => {
        const [sh, sm] = slot.split(':').map(Number);
        const sMin = sh * 60 + sm;
        
        const isStarting = aStartMin >= sMin && aStartMin < sMin + 60;
        const isContinuing = aStartMin < sMin && aEndMin > sMin;
        
        if (isStarting || isContinuing) {
          if (!map[slot]) map[slot] = [];
          map[slot].push({ ...a, isContinuing: isContinuing });
        }
      });
    });
    return map;
  }, [filteredAppointments, WORKING_HOURS]);

  const formatTime = (time) => { if (!time) return '--:--'; const [h, m] = time.split(':'); return `${h}:${m}`; };
  const canPay = mayOfferPayment(user);

  
  const weekDaysShort = t('common.days', { returnObjects: true }) || weekdayShortMondayFirst(language);
  const monthNames = t('common.months', { returnObjects: true }) || ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
  const monthNamesGenitive = t('common.monthsGenitive', { returnObjects: true }) || monthNames;

  const isToday = (date) => date.toDateString() === new Date().toDateString();
  const isSelected = (date) => date.toDateString() === selectedDate.toDateString();

  const openEditModal = (app) => {
    setEditingAppointment(app);
    setFormData({ date: app.date, time: app.time });
    setShowEditModal(true);
  };

  const handleQuickStatus = async (app, status) => {
    if (!app?.id || !status) return;
    if (pendingIdsRef.current.has(app.id)) return;
    if (normalizeAppointmentStatus(app.status) === normalizeAppointmentStatus(status)) return;
    const prev = app.status;
    pendingIdsRef.current.add(app.id);
    setPendingIds(new Set(pendingIdsRef.current));
    loadGen.current += 1;
    setAppointments((rows) => applyStatusOptimistic(rows, app.id, status));
    try {
      await base44.entities.Appointment.update(app.id, { status }, { silent: true });
      try {
        await syncLinkedPlanForAppointmentStatus(app, status);
        if (status === 'No-Show') toast.success(t('appointments.noShowPlan', { name: app.patient_name || t('appointments.patientFallback') }));
        else if (status === 'Waiting') toast.success(t('appointments.arrivedPlan', { name: app.patient_name || t('appointments.patientFallback') }));
        else toast.success(`${app.patient_name || t('appointments.patientFallback')}: ${appointmentStatusLabel(status, language)}`);
      } catch (planErr) {
        console.error(planErr);
        toast.success(`${app.patient_name || t('appointments.patientFallback')}: ${appointmentStatusLabel(status, language)}`);
        toast.warning(t('appointments.statusSavedPlanFailed'));
      }
      loadData();
    } catch {
      setAppointments((rows) => applyStatusOptimistic(rows, app.id, prev));
      toast.error(t('appointments.statusSaveFailed'));
    } finally {
      pendingIdsRef.current.delete(app.id);
      setPendingIds(new Set(pendingIdsRef.current));
    }
  };

  const handlePay = (app) => {
    if (!app?.patient_id) { toast.error(t('appointments.patientNotFound')); return; }
    const patient = (patients || []).find((p) => String(p.id) === String(app.patient_id))
      || { id: app.patient_id, full_name: app.patient_name || '' };
    setSharedPay({ patient, planId: getAppointmentPlanId(app), amount: '', key: Date.now() });
  };

  const handleRebook = (app) => {
    setPrefillPat({ id: app.patient_id, name: app.patient_name });
    setRebookDoctorId(app.doctor_id || selectedDoctorId || null);
    setFormData((prev) => ({ ...prev, date: toLocalDateStr(selectedDate), time: '' }));
    setEditingAppointment(null);
    setShowAddModal(true);
  };

  const renderStageCard = (app, { index = 0, isContinuing = false, displayTime = '', onCardClick } = {}) => {
    const docName = doctors.find(d => String(d.id) === String(app.doctor_id))?.name || app.doctor_name;
    return (
      <motion.div
        key={`${app.id}-${displayTime || index}`}
        initial={{ opacity: 0, x: -12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: Math.min(index, 6) * 0.02 }}
        className="w-full min-w-0"
      >
        <DayStageCard
          app={app}
          doctorName={docName}
          isContinuing={isContinuing}
          displayTime={displayTime}
          timeLabel={formatTime(app.time)}
          canPay={canPay}
          pending={pendingIds.has(app.id)}
          outsideHours={appointmentIsOutsideWorkingHours(app, workingHourSlots)}
          outsideHoursLabel={t('appointments.outsideWorkingHours')}
          onOpen={() => onCardClick?.(app)}
          onStatus={(status) => handleQuickStatus(app, status)}
          onTreat={() => {
            if (!app.patient_id) return;
            navigate(`/patients/${app.patient_id}`, { state: profileState() });
          }}
          onPay={() => handlePay(app)}
          onRebook={() => handleRebook(app)}
        />
      </motion.div>
    );
  };

  const stats = {
    total: filteredAppointments.length,
    waiting: filteredAppointments.filter(a => a.status === 'Waiting').length,
    completed: filteredAppointments.filter(a => a.status === 'Completed').length,
    revenue: filteredAppointments.filter(a => a.status === 'Completed').reduce((sum, a) => sum + (a.price || 0), 0)
  };

  return (
    <PullToRefresh onRefresh={loadData}>
      <div className="min-h-screen bg-[#F4F7F9] pb-20">
        <div className="bg-[#F4F7F9]">
          <div className="px-4 pt-3 pb-3">
            <PageHeader
              className="mb-3"
              actions={<HeaderAction onClick={openAddAppointmentModal} ariaLabel={t('appointments.addNew')} />}
            >
              <button type="button" onClick={() => setShowMonthView(!showMonthView)} className="block w-full min-w-0 max-w-full text-left active:opacity-60 transition-opacity">
                <div className="flex min-w-0 items-center gap-1.5">
                  <h1 className="min-w-0 truncate text-[26px] font-extrabold leading-tight text-slate-900">{t('appointments.calendar')}</h1>
                  <motion.div animate={{ rotate: showMonthView ? 180 : 0 }} transition={{ duration: 0.3 }} className="shrink-0"><ChevronDown className="w-5 h-5 text-slate-500" /></motion.div>
                </div>
                <p className="truncate text-[13px] font-bold uppercase tracking-wide text-slate-500">{selectedDate.getDate()} {monthNamesGenitive[selectedDate.getMonth()]} {selectedDate.getFullYear()}, {daysLong[selectedDate.getDay()]}</p>
              </button>
            </PageHeader>
            <AnimatePresence mode="wait">
              {searchQuery.trim() ? (
                <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="mb-4">
                  <div className="bg-[#1499AD]/10 px-4 py-3 rounded-2xl border border-[#1499AD]/20 flex items-center justify-between">
                    <span className="text-xs font-black text-[#1499AD] uppercase tracking-widest whitespace-nowrap">{t('appointments.searchResults', { count: filteredAppointments.length })}</span>
                    <button onClick={() => setSearchQuery('')} className="p-1 px-3 bg-white rounded-lg text-[10px] font-black text-slate-400 uppercase tracking-widest border border-slate-100 shadow-sm">{t('common.clear')}</button>
                  </div>
                </motion.div>
              ) : listAll ? (
                <motion.div key="list-all" initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="mb-4">
                  <div className="bg-[#1499AD]/10 px-4 py-3 rounded-2xl border border-[#1499AD]/20 flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#1499AD] uppercase tracking-widest">{t('appointments.allVisits', { count: filteredAppointments.length })}</span>
                    <button onClick={() => setListAll(false)} className="shrink-0 p-1 px-3 bg-white rounded-lg text-[10px] font-black text-slate-500 uppercase tracking-widest border border-slate-100 shadow-sm">{t('appointments.dayView')}</button>
                  </div>
                </motion.div>
              ) : !showMonthView ? (
                <motion.div key="week-view" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-1.5 mb-3">
                  <button aria-label={t('appointments.prevWeek')} onClick={() => { const d = new Date(selectedDate); d.setDate(d.getDate()-7); setSelectedDate(d); }} className="w-9 h-[60px] rounded-xl bg-white border border-slate-200 flex items-center justify-center text-blue-600 shrink-0"><ChevronLeft className="w-5 h-5" /></button>
                  <div className="flex-1 grid grid-cols-7 gap-1">
                    {getWeekDays().map((day, idx) => (
                      <button key={idx} onClick={() => setSelectedDate(day)} className={`relative flex flex-col items-center justify-center h-[60px] rounded-xl transition-all ${isSelected(day) ? 'bg-[#13A08F] text-white shadow-md shadow-teal-600/25' : 'bg-white border border-slate-200 text-slate-800'}`}>
                        <span className="text-[16px] font-bold leading-tight">{String(day.getDate()).padStart(2, '0')}</span>
                        <span className={`text-[12px] font-medium ${isSelected(day) ? 'text-white/90' : 'text-slate-500'}`}>{daysShort[day.getDay()]}</span>
                        {isToday(day) && <span className={`absolute bottom-1 w-1 h-1 rounded-full ${isSelected(day) ? 'bg-white' : 'bg-[#13A08F]'}`} />}
                      </button>
                    ))}
                  </div>
                  <button aria-label={t('appointments.nextWeek')} onClick={() => { const d = new Date(selectedDate); d.setDate(d.getDate()+7); setSelectedDate(d); }} className="w-9 h-[60px] rounded-xl bg-white border border-slate-200 flex items-center justify-center text-blue-600 shrink-0"><ChevronRight className="w-5 h-5" /></button>
                </motion.div>
              ) : (
                <motion.div key="month-view" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="mb-6 bg-slate-50/50 rounded-3xl p-4 border border-slate-100">
                  <div className="flex items-center justify-between mb-6 px-1">
                    <span className="text-xl font-black text-slate-900">{monthNames[viewDate.getMonth()]} <span className="text-slate-400 font-medium">{viewDate.getFullYear()}</span></span>
                    <div className="flex bg-white rounded-xl p-1 shadow-sm border border-slate-100">
                      <button onClick={() => changeMonth(-1)} className="p-1.5"><ChevronLeft className="w-4 h-4" /></button>
                      <button onClick={() => setViewDate(new Date())} className="px-3 text-[10px] font-black uppercase text-blue-600">{t('common.today')}</button>
                      <button onClick={() => changeMonth(1)} className="p-1.5"><ChevronRight className="w-4 h-4" /></button>
                    </div>
                  </div>
                  <div className="grid grid-cols-7 mb-4">
                    {weekDaysShort.map(d => <div key={d} className="text-center text-[9px] font-black text-slate-400 uppercase">{d}</div>)}
                  </div>
                  <div className="grid grid-cols-7 gap-y-2">
                    {getMonthDays().map((item, idx) => {
                      const isSel = isSelected(item.date);
                      const itemDateStr = getFormatDate(item.date);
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
                      const hasAppts = appointments.some(a => a.date && normalize(a.date) === itemDateStr);
                      return (
                        <button key={idx} onClick={() => setSelectedDate(item.date)} className="relative flex flex-col items-center justify-center h-10 w-full transition-all">
                          {isSel && <div className="absolute inset-0.5 rounded-full bg-slate-900" />}
                          <span className={`relative text-sm font-bold z-20 ${!item.isCurrentMonth ? 'text-slate-200' : isSel ? 'text-white' : isToday(item.date) ? 'text-blue-600' : 'text-slate-800'}`}>{item.date.getDate()}</span>
                          {hasAppts && <div className={`relative z-20 mt-0.5 w-1 h-1 rounded-full ${isSel ? 'bg-white/80' : 'bg-slate-300'}`} />}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="mt-1 flex items-center gap-2">
              <div
                className="flex-1 min-w-0 flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar overscroll-x-contain py-0.5"
                data-testid="mobile-cal-doctor-chips"
                style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y' }}
              >
                {[{ id: null, name: t('appointments.allDoctorsChip') }, ...doctors].map((doc) => {
                  const on = doc.id == null ? !selectedDoctorId : String(selectedDoctorId) === String(doc.id);
                  return (
                    <button key={doc.id ?? 'all'} type="button" onClick={() => setSelectedDoctorId(doc.id)}
                      className={`px-4 h-11 rounded-xl whitespace-nowrap transition-all border shrink-0 text-[14px] font-bold ${on ? 'bg-slate-900 border-slate-900 text-white shadow-sm' : 'bg-white border-slate-200 text-slate-600'}`}>
                      <span className="whitespace-nowrap">{doc.name}</span>
                    </button>
                  );
                })}
              </div>
              <button type="button" aria-label={t('appointments.monthView')} onClick={() => setShowMonthView(!showMonthView)} className={`w-11 h-11 shrink-0 rounded-xl border flex items-center justify-center ${showMonthView ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200 text-slate-600'}`}>
                <SlidersHorizontal className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-3 relative">
              <div className={`flex items-center gap-3 bg-white rounded-2xl px-4 h-12 border transition-all ${searchQuery ? 'border-[#13A08F] ring-4 ring-[#13A08F]/10' : 'border-slate-200'}`}>
                <Search className={`w-5 h-5 ${searchQuery ? 'text-[#13A08F]' : 'text-slate-400'}`} />
                <input
                  type="text"
                  placeholder={t('appointments.searchPatientOrService')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="flex-1 bg-transparent border-none text-[15px] font-medium text-slate-800 placeholder:text-slate-400 outline-none"
                />
                {searchQuery && (
                  <button aria-label={t('common.clear')} onClick={() => setSearchQuery('')} className="w-9 h-9 bg-slate-100 rounded-full flex items-center justify-center text-slate-500"><XCircle className="w-4 h-4" /></button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="px-0 pt-1 pb-4">
          {loading ? [1,2,3].map(i => <div key={i} className="h-20 bg-slate-100 rounded-2xl animate-pulse mb-4" />) : (
            <div className="space-y-1">
              {searchQuery.trim() || listAll ? (
                // SEARCH RESULTS / DOCTOR "ALL VISITS" LIST
                <div className="space-y-3">
                  {filteredAppointments.length === 0 ? (
                    <div className="py-20 text-center">
                      <div className="w-16 h-16 bg-slate-100 rounded-3xl flex items-center justify-center mx-auto mb-4 text-slate-300">
                        <Search className="w-8 h-8" />
                      </div>
                      <p className="text-slate-400 font-bold">{searchQuery.trim() ? t('appointments.noSearchHits', { query: searchQuery }) : t('appointments.noDoctorVisits')}</p>
                    </div>
                  ) : (
                    filteredAppointments.map((app, idx) => (
                      <div key={app.id} className="relative">
                        {/* Date badge for search results */}
                        <div className="absolute -top-2 left-4 z-10 bg-[#1499AD] text-white text-[8px] font-black px-2 py-0.5 rounded-full shadow-sm uppercase tracking-widest">
                          {app.date?.split('T')[0].split('-').reverse().join('.')}
                        </div>
                        {renderStageCard(app, { index: idx, onCardClick: handleSearchResultClick })}
                      </div>
                    ))
                  )}
                </div>              ) : (
                // Timeline follows the selected doctor's saved weekday hours
                <div className="space-y-0">
                  {WORKING_HOURS.map((hour) => {
                    const slotAppts = apptsBySlot[hour] || [];
                    const isEmpty = slotAppts.length === 0;
                    const range = slotRangeLabel(hour, nextHourClock(hour));
                    const outsideHours = slotIsOutsideWorkingHours(hour, workingHourSlots);

                    return (
                      <div key={hour} data-outside-hours={outsideHours ? 'true' : 'false'}>
                        {isEmpty ? (
                          outsideHours ? (
                          <div className="day-appt-row mb-2" data-testid={`out-of-hours-slot-${hour}`}>
                            <div className="day-time-col flex items-center justify-end gap-1">
                              <span className="whitespace-nowrap text-[11px] font-extrabold text-slate-500 tabular-nums leading-none">{hour}</span>
                              <span className="w-2 h-2 rounded-full bg-slate-300 shrink-0" />
                            </div>
                            <div className="flex-1 min-w-0 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-2.5 h-16 text-left">
                              <span className="flex-1 min-w-0">
                                <span className="block text-[12px] font-bold text-slate-500 leading-tight">{t('appointments.outsideWorkingHours')}</span>
                                <span className="block text-[11px] text-slate-400 leading-tight tabular-nums">{range}</span>
                              </span>
                            </div>
                          </div>
                          ) : (
                          // Empty slot row
                          <div className="day-appt-row mb-2">
                            <div className="day-time-col flex items-center justify-end gap-1">
                              <span className="whitespace-nowrap text-[11px] font-extrabold text-slate-900 tabular-nums leading-none">{hour}</span>
                              <span className="w-2 h-2 rounded-full bg-slate-300 shrink-0" />
                            </div>
                            <button
                              onClick={() => {
                                setFormData(prev => ({ ...prev, date: toLocalDateStr(selectedDate), time: hour }));
                                setShowAddModal(true);
                              }}
                              className="flex-1 min-w-0 flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white/60 px-2.5 h-16 text-left active:bg-emerald-50"
                              data-testid={`free-slot-${hour}`}
                            >
                              <span className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0"><Plus className="w-4 h-4" /></span>
                              <span className="flex-1 min-w-0"><span className="block text-[13px] font-bold text-slate-800 leading-tight">{t('appointments.freeSlot')}</span><span className="block text-[11px] text-slate-500 leading-tight tabular-nums">{range}</span></span>
                              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                            </button>
                          </div>
                          )
                        ) : (
                          // Slot has appointments — render cards
                          <div className="pt-1 pb-2">
                            {slotAppts.map((app, idx) => {
                              const [ah, am] = (app.time || '00:00').split(':').map(Number);
                              const aStartMin = ah * 60 + am;
                              const [sh, sm] = hour.split(':').map(Number);
                              const sMin = sh * 60 + sm;
                              const isCont = aStartMin < sMin;
                              return renderStageCard(app, {
                                index: idx,
                                isContinuing: isCont,
                                displayTime: hour,
                                onCardClick: (row) => { setEditingAppointment(row); setShowEditModal(true); },
                              });
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
        <AppointmentModal
          open={showAddModal || showEditModal}
          onClose={() => { setShowAddModal(false); setShowEditModal(false); setEditingAppointment(null); setPrefillPat(null); setRebookDoctorId(null); }}
          appointment={editingAppointment}
          patients={patients}
          services={services}
          allAppointments={appointments}
          prefillDate={formData.date}
          prefillTime={formData.time}
          prefillDoctorId={rebookDoctorId || selectedDoctorId}
          prefillPatientId={prefillPat?.id}
          prefillPatientName={prefillPat?.name}
          onSaved={handleAppointmentSaved}
        />

        {sharedPay && (
          <Suspense fallback={null}>
            <PaymentsAddModal
              key={sharedPay.key}
              embeddedPay={sharedPay}
              onEmbeddedClose={() => setSharedPay(null)}
              onEmbeddedSaved={() => { setSharedPay(null); loadData(); toast.success(t('appointments.paymentAdded')); }}
            />
          </Suspense>
        )}

        <AppointmentTreatmentModal
          open={showTreatmentModal}
          onClose={() => { setShowTreatmentModal(false); setTreatmentAppointment(null); }}
          appointment={treatmentAppointment}
          onCompleted={loadData}
        />
      </div>
    </PullToRefresh>
  );
}
