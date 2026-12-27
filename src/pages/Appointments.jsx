import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useRestorableState } from '@/hooks/useRestorableState';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Search, ChevronLeft } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { base44, isStaffListUnavailable } from '@/api/base44Client';
import { supabase } from '@/api/supabaseClient';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import StatusBadge from '@/components/ui/StatusBadge';
import AppointmentModal from '@/components/appointments/AppointmentModal';
const PaymentsAddModal = lazy(() => import('./Payments'));
import CalendarView from '@/components/appointments/CalendarView';
import DoctorDayGrid from '@/components/appointments/DoctorDayGrid';
import AppointmentConfirmationBadge from '@/components/appointments/AppointmentConfirmationBadge';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from '@/i18n/LanguageContext';
import { cn } from '@/lib/utils';
import { HeaderAction } from '@/components/layout/PageHeader';
import { addDaysKey, dateKeyOf, formatClinicDate, formatClinicDateWithWeekday, tashkentToday, weekdayName } from '@/lib/clinicTime';
import { isTestStaff } from '@/lib/doctorScope';
import { appearsOnSchedule } from '@/lib/scheduleDoctors';
import { QUERY_KEYS } from '@/lib/queryKeys';
import { useAuth } from '@/lib/AuthContext';
import { isClinicManager } from '@/lib/leadAccess';
import { appointmentMatchesDoctor } from '@/utils/doctorMatch';
import { isCancelledStatus } from '@/utils/clinicMetrics';
import { appointmentStatusLabel, normalizeAppointmentStatus } from '@/lib/appointmentStatus';
import { toast } from 'sonner';
import { syncLinkedPlanForAppointmentStatus, getAppointmentPlanId } from '@/lib/appointmentPlan';

// ── Appointment date/time normalizer (shared helper) ─────────────────────────
const normalizeAppt = (a) => {
  let tStr = a.time || '08:00';
  const parts = tStr.split(':');
  if (parts.length >= 2) tStr = `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
  let dStr = a.date || '';
  if (dStr) {
    const clean = String(dStr).split('T')[0].split(' ')[0];
    if (clean.includes('.')) {
      const dp = clean.split('.');
      dStr = dp[0].length === 4 ? `${dp[0]}-${dp[1]}-${dp[2]}` : `${dp[2]}-${dp[1]}-${dp[0]}`;
    } else { dStr = clean; }
  }
  return { ...a, time: tStr, date: dStr };
};

export default function Appointments() {
  const { t, language } = useTranslation();
  const { user, isDoctor } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // ── UI state ────────────────────────────────────────────────────────────────
  const [modalOpen, setModalOpen] = useState(false);
  const [editAppt, setEditAppt] = useState(null);
  const [sharedPay, setSharedPay] = useState(null);
  const [prefillDate, setPrefillDate] = useState('');
  const [prefillTime, setPrefillTime] = useState('');
  const [prefillDoctorId, setPrefillDoctorId] = useState(null);
  const [prefillPatientId, setPrefillPatientId] = useState('');
  const [prefillPatientName, setPrefillPatientName] = useState('');
  // Orqaga qaytganda tanlangan sana/shifokor/tab/qidiruv tiklanadi
  const [selectedDoctorId, setSelectedDoctorId] = useRestorableState('selectedDoctorId', null);
  const [isMobile, setIsMobile] = useState(false);
  const [searchQuery, setSearchQuery] = useRestorableState('searchQuery', '');
  const [debouncedSearch, setDebouncedSearch] = useState(searchQuery);
  const [viewDate, setViewDate] = useRestorableState('viewDate', () => tashkentToday());
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [activeTab, setActiveTab] = useRestorableState('activeTab', 'grid');
  const [listPeriod, setListPeriod] = useRestorableState('listPeriod', 'all');
  // Xodimlar sahifasidan kelgan shifokor nomi va "bekor qilinganlarsiz" belgisi
  const [selectedDoctorName, setSelectedDoctorName] = useRestorableState('selectedDoctorName', '');
  const [hideCancelled, setHideCancelled] = useRestorableState('hideCancelled', false);

  useEffect(() => {
    if (isDoctor && user?.id) {
      setSelectedDoctorId(user.id);
    }
  }, [isDoctor, user]);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Responsive check
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 1024);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // ── React Query: Data fetching ──────────────────────────────────────────────
  // 🗄️ appointments — 2 daqiqa kesh. Sahifalar orasida o'tganda qayta yuklanmaydi.
  const { data: rawAppointments = [], isFetching: apptFetching } = useQuery({
    queryKey: QUERY_KEYS.appointments,
    queryFn: () => base44.entities.Appointment.list('-date', 500),
    staleTime: 2 * 60 * 1000,
    select: (appts) => appts.map(normalizeAppt),
  });

  // 🗄️ patients — 5 daqiqa kesh
  const { data: patients = [] } = useQuery({
    queryKey: ['patients', isDoctor, user?.id],
    enabled: modalOpen,
    queryFn: async () => {
      if (isDoctor && user?.id) {
        const allPats = await base44.entities.Patient.list('-created_date', 500).catch(() => []);
        return (allPats || []).filter(p =>
          String(p.main_treatment_provider) === String(user.id) ||
          String(p.main_treatment_provider) === String(user.name) ||
          String(p.created_by_id) === String(user.id)
        );
      }
      return await base44.entities.Patient.list('full_name', 300);
    },
    staleTime: 5 * 60 * 1000,
  });

  // 🗄️ services — 10 daqiqa kesh (deyarli o'zgarmaydi)
  const { data: rawServices = [] } = useQuery({
    queryKey: QUERY_KEYS.services,
    enabled: modalOpen,
    queryFn: () => base44.entities.Service.filter({ is_active: true }, 'name', 100),
    staleTime: 10 * 60 * 1000,
  });

  // 🗄️ doctors (users) — 10 daqiqa kesh
  const { data: rawUsers = [] } = useQuery({
    queryKey: QUERY_KEYS.doctors,
    queryFn: () => base44.entities.User.list('name', 50),
    staleTime: 10 * 60 * 1000,
  });
  const [staffListWarning, setStaffListWarning] = useState(false);
  const staffListToastShown = useRef(false);

  useEffect(() => {
    const showStaffListWarning = () => {
      setStaffListWarning(true);
      if (!staffListToastShown.current) {
        staffListToastShown.current = true;
        toast.error(t('remaining.api.staffListUnavailableBooking'));
      }
    };
    if (isStaffListUnavailable()) showStaffListWarning();
    window.addEventListener('crm-staff-list-unavailable', showStaffListWarning);
    return () => window.removeEventListener('crm-staff-list-unavailable', showStaffListWarning);
  }, [t, rawUsers]);

  useEffect(() => {
    const refreshDoctors = () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.doctors });
    };
    window.addEventListener('crm-schedule-updated', refreshDoctors);
    return () => window.removeEventListener('crm-schedule-updated', refreshDoctors);
  }, [queryClient]);

  const loading = apptFetching && rawAppointments.length === 0;

  // ── Derived data (same logic as before, now from query cache) ───────────────
  const appointments = rawAppointments;

  useEffect(() => {
    const next = location.state?.nextAppointment;
    if (next && (next.patientId || next.patientName)) {
      setEditAppt(null);
      setPrefillDate('');
      setPrefillTime('');
      setPrefillDoctorId(next.doctorId || (isDoctor ? user?.id : null));
      setPrefillPatientId(next.patientId || '');
      setPrefillPatientName(next.patientName || '');
      setModalOpen(true);
      navigate('/appointments', { replace: true, state: {} });
      return;
    }
    const incomingId = location.state?.doctorId;
    if (incomingId == null || incomingId === '') return;
    setSelectedDoctorId(incomingId);
    setSelectedDoctorName(String(location.state?.doctorName || ''));
    setHideCancelled(!!location.state?.excludeCancelled);
    setActiveTab('list');
    const incomingDate = String(location.state?.date || '').split('T')[0];
    const incomingPeriod = location.state?.listPeriod;
    if (incomingPeriod === 'all' || incomingPeriod === 'day' || incomingPeriod === 'upcoming') setListPeriod(incomingPeriod);
    if (incomingDate) {
      setViewDate(incomingDate);
      navigate('/appointments', { replace: true, state: {} });
      return;
    }
    if (!appointments.length) return;
    const name = String(location.state?.doctorName || '').trim().toLowerCase();
    const dates = appointments
      .filter((a) => {
        if (String(a.doctor_id) === String(incomingId)) return true;
        const doctorName = String(a.doctor_name || '').trim().toLowerCase();
        return name.length > 1 && doctorName && (doctorName.includes(name) || name.includes(doctorName));
      })
      .map((a) => String(a.date || '').split('T')[0])
      .filter(Boolean)
      .sort();
    if (dates.length) setViewDate(dates[dates.length - 1]);
    navigate('/appointments', { replace: true, state: {} });
  }, [location.state, appointments, navigate, isDoctor, user?.id]);

  // Services with localStorage sort order
  const services = useMemo(() => {
    try {
      const savedOrder = localStorage.getItem('service_item_order');
      if (savedOrder) {
        const allOrderedIds = Object.values(JSON.parse(savedOrder)).flat();
        if (allOrderedIds.length > 0) {
          return [...rawServices].sort((a, b) => {
            const ai = allOrderedIds.indexOf(a.id);
            const bi = allOrderedIds.indexOf(b.id);
            if (ai === -1 && bi === -1) return 0;
            return ai === -1 ? 1 : bi === -1 ? -1 : ai - bi;
          });
        }
      }
    } catch {}
    return rawServices;
  }, [rawServices]);

  // Doctors derived from users
  const doctors = useMemo(() => {
    let list = (rawUsers || []).filter(u => {
      if (!appearsOnSchedule(u)) return false;
      if (!u.name) return false;
      const hasAppointments = appointments.some(a => String(a.doctor_id) === String(u.id) || (a.doctor_name && a.doctor_name === u.name));
      // The day grid used to drop every TEST doctor. The header still counted
      // their visit, so Saturday showed "1 ta uchrashuv" over an empty grid.
      if (hasAppointments) return true;
      if (isTestStaff(u)) return false;
      const lowerName = u.name.toLowerCase();
      return lowerName !== 'shifokor' && lowerName !== 'admin';
    });
    if (isDoctor && user?.id) {
      list = list.filter(d => String(d.id) === String(user.id) || (d.name && d.name === user.name));
    }
    return list;
  }, [rawUsers, appointments, isDoctor, user]);

  // ── Real-time: Supabase → invalidate React Query cache ─────────────────────

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel('appointments-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'appointments' },
        () => {
          // Debounce 800ms — so'ng React Query keshni yangilaydi
          clearTimeout(window.__apptReloadTimer);
          window.__apptReloadTimer = setTimeout(() => {
            queryClient.invalidateQueries({ queryKey: QUERY_KEYS.appointments });
          }, 800);
        }
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [queryClient]);

  const openNewAppt = (date, time, doctorId, patientPrefill = null) => {
    setEditAppt(null);
    setPrefillDate(date || '');
    setPrefillTime(time || '');
    setPrefillDoctorId(isDoctor ? user?.id : (doctorId || null));
    setPrefillPatientId(patientPrefill?.id || '');
    setPrefillPatientName(patientPrefill?.name || patientPrefill?.full_name || '');
    setModalOpen(true);
  };

  const openEditAppt = (appointment) => {
    setEditAppt(appointment);
    setPrefillDoctorId(null);
    setPrefillPatientId('');
    setPrefillPatientName('');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditAppt(null);
    setPrefillDate('');
    setPrefillTime('');
    setPrefillDoctorId(null);
    setPrefillPatientId('');
    setPrefillPatientName('');
  };

  const handleRebook = (appointment) => {
    if (!appointment) return;
    openNewAppt(
      '',
      '',
      appointment.doctor_id || null,
      { id: appointment.patient_id, name: appointment.patient_name, full_name: appointment.patient_name },
    );
  };

  const handlePay = (appointment) => {
    if (!appointment?.patient_id) {
      toast.error(t('appointments.patientNotFound'));
      return;
    }
    const patient = (patients || []).find((p) => String(p.id) === String(appointment.patient_id))
      || { id: appointment.patient_id, full_name: appointment.patient_name || '' };
    const planId = getAppointmentPlanId(appointment);
    setSharedPay({ patient, planId, amount: '', key: Date.now() });
  };

  // Kalendar kartasidagi tezkor holat tugmalari (Keldi / Qabulda / Kelmadi)
  const handleQuickStatus = async (appointment, status) => {
    if (!appointment?.id || !status) return;
    const prev = appointment.status;
    queryClient.setQueriesData({ queryKey: QUERY_KEYS.appointments }, (old) => (
      Array.isArray(old) ? old.map((x) => (String(x.id) === String(appointment.id) ? { ...x, status } : x)) : old
    ));
    try {
      await base44.entities.Appointment.update(appointment.id, { status }, { silent: true });
      try {
        await syncLinkedPlanForAppointmentStatus(appointment, status);
        if (status === 'No-Show') {
          toast.success(t('appointments.noShowPlan', { name: appointment.patient_name || t('appointments.patientFallback') }));
        } else if (status === 'Waiting') {
          toast.success(t('appointments.arrivedPlan', { name: appointment.patient_name || t('appointments.patientFallback') }));
        } else {
          toast.success(`${appointment.patient_name || t('appointments.patientFallback')}: ${appointmentStatusLabel(status, language)}`);
        }
      } catch (planErr) {
        console.error(planErr);
        toast.success(`${appointment.patient_name || t('appointments.patientFallback')}: ${appointmentStatusLabel(status, language)}`);
        toast.warning(t('appointments.statusSavedPlanFailed'));
      }
      queryClient.invalidateQueries({ queryKey: ['treatment-plans'] });
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.payments });
    } catch (err) {
      queryClient.setQueriesData({ queryKey: QUERY_KEYS.appointments }, (old) => (
        Array.isArray(old) ? old.map((x) => (String(x.id) === String(appointment.id) ? { ...x, status: prev } : x)) : old
      ));
      toast.error(t('appointments.statusSaveFailed'));
    } finally {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.appointments });
    }
  };

  // onSaved: uchrashuv saqlangandan keyin keshni yangilash va oynani yopish.
  // Yangi bemor shu callbackni chaqirmasligi kerak — aks holda uchrashuv oynasi yopiladi.
  const handleSaved = () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.appointments });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.patients });
    closeModal();
  };

  // Robust date normalization to YYYY-MM-DD
  const normalizeDateStr = (d) => {
    if (!d) return '';
    const clean = String(d).split('T')[0].split(' ')[0];
    if (clean.includes('.')) {
      const parts = clean.split('.');
      if (parts[0].length === 4) return `${parts[0]}-${parts[1]}-${parts[2]}`;
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return clean;
  };

  const filteredAppointments = useMemo(() => {
    let result = appointments;
    
    if (isDoctor && user?.id) {
      result = result.filter(a => String(a.doctor_id) === String(user.id) || (a.doctor_name || '').toLowerCase() === (user.name || '').toLowerCase());
    }

    // In grid view, we show all doctors in columns, so we shouldn't filter the data 
    // by a single doctor unless we're in list or calendar view where only one doctor's data is shown.
    if (activeTab !== 'grid' && selectedDoctorId !== null) {
      const selectedDoc = doctors.find(d => String(d.id) === String(selectedDoctorId));
      const docName = selectedDoc?.name || selectedDoc?.full_name || selectedDoctorName;
      result = result.filter(a => (
        appointmentMatchesDoctor(a, selectedDoctorId, docName) ||
        !!(selectedDoc?.name && a.notes?.includes(selectedDoc.name))
      ));
    }

    if (debouncedSearch.trim()) {
      const q = debouncedSearch.trim().toLowerCase();
      result = result.filter(a => {
        const patient_id = a.patient_id;
        const patient = patients.find(p => String(p.id) === String(patient_id));
        const patientName = (a.patient_name || patient?.full_name || '').toLowerCase();
        const phone = (a.patient_phone || patient?.phone || '').toLowerCase();
        const service = (a.service_name || '').toLowerCase();
        const doctorName = (a.doctor_name || '').toLowerCase();
        return patientName.includes(q) || phone.includes(q) || service.includes(q) || doctorName.includes(q);
      });
    }

    return result;
  }, [appointments, selectedDoctorId, selectedDoctorName, doctors, debouncedSearch, patients, activeTab]);

  // Enriched appointments with patient photos and details
  const enrichedAppointments = useMemo(() => {
    return filteredAppointments.map(a => {
      const patientObj = patients.find(p => 
        (a.patient_id && String(p.id) === String(a.patient_id)) || 
        (p.full_name && a.patient_name && p.full_name.toLowerCase().trim() === a.patient_name.toLowerCase().trim()) ||
        (p.name && a.patient_name && p.name.toLowerCase().trim() === a.patient_name.toLowerCase().trim())
      );
      const photo = patientObj?.photo_url || patientObj?.photo || patientObj?.avatar_url || patientObj?.avatar || patientObj?.image_url || patientObj?.image || a.patient_photo || a.photo || a.photo_url || a.avatar_url || '';
      return {
        ...a,
        patient_name: a.patient_name || patientObj?.full_name || patientObj?.name || t('common.unknown'),
        patient_photo: photo,
        patient_phone: a.patient_phone || patientObj?.phone || '',
        patient_allergy: String(patientObj?.important_info || a.patient_allergy || '').trim()
      };
    });
  }, [filteredAppointments, patients]);

  const todayKey = tashkentToday();

  const listedAppointments = useMemo(() => {
    const withDate = (a) => dateKeyOf(a.date || a.created_date) || String(a.date || '').split('T')[0];
    if (activeTab !== 'list') {
      return filteredAppointments.filter((a) => withDate(a) === viewDate);
    }
    const pool = hideCancelled ? filteredAppointments.filter((a) => !isCancelledStatus(a.status)) : filteredAppointments;
    if (listPeriod === 'day') return pool.filter((a) => withDate(a) === viewDate);
    if (listPeriod === 'upcoming') return pool.filter((a) => withDate(a) >= todayKey);
    return pool;
  }, [activeTab, filteredAppointments, listPeriod, viewDate, todayKey, hideCancelled]);

  const otherDayMatchesCount = useMemo(() => {
    if (!debouncedSearch.trim()) return 0;
    return filteredAppointments.filter(a => {
        const d = String(a.date || '').split('T')[0];
        return d !== viewDate;
    }).length;
  }, [filteredAppointments, viewDate, debouncedSearch]);

  return (
    <div className="min-w-0 space-y-3 pb-3 lg:space-y-2 lg:pb-2">
      <div className="flex min-w-0 items-center justify-between gap-2 px-1">
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex min-w-0 items-center gap-3"
        >
          <div className="w-10 h-10 lg:w-8 lg:h-8 bg-white rounded-2xl lg:rounded-xl flex items-center justify-center shadow-sm border border-slate-100 text-[#1499AD] shrink-0">
            <CalendarDays className="w-5 h-5 lg:w-4 lg:h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl lg:text-base font-black text-slate-900 tracking-tight leading-none uppercase">
                {t('appointments.title')}
            </h1>
            <p className="truncate text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1 lg:mt-0.5">
                {t('appointments.queueCount', { count: listedAppointments.length })}
            </p>
          </div>
        </motion.div>
        <HeaderAction onClick={() => openNewAppt('', '', null)} ariaLabel={t('appointments.addNew')} />
      </div>

      {staffListWarning && (
        <div role="status" className="mx-1 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900">
          {t('remaining.api.staffListUnavailableBooking')}
        </div>
      )}

      {/* View Switcher & Date Navigation Unified Header */}
      <div className="bg-white rounded-[2rem] lg:rounded-2xl border border-slate-100 shadow-sm overflow-hidden mb-4 lg:mb-0">
        <div className="flex flex-col lg:flex-row items-center justify-between p-4 lg:px-3 lg:py-2 gap-4 lg:gap-3">
          {/* Left: Date Type Navigation */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 lg:gap-0.5 bg-slate-50 p-1 lg:p-0.5 rounded-2xl lg:rounded-xl border border-slate-100">
               <button 
                onClick={() => setViewDate(addDaysKey(viewDate, -1))}
                className="p-2 lg:p-1.5 hover:bg-white hover:shadow-sm rounded-xl text-slate-400 transition-all active:scale-90"
               >
                 <ChevronLeft className="w-4 h-4" />
               </button>
               
               <div className="flex items-center gap-1">
                 <button 
                  onClick={() => setViewDate(addDaysKey(todayKey, -1))}
                  className={cn("px-4 py-1.5 lg:px-3.5 lg:py-1.5 rounded-xl lg:rounded-lg text-[10px] lg:text-[11px] font-black uppercase tracking-tight transition-all", viewDate === addDaysKey(todayKey, -1) ? "bg-white shadow-sm text-[#1499AD]" : "text-slate-400")}
                 >
                   {t('appointments.yesterday')}
                 </button>
                 <button 
                  onClick={() => setViewDate(todayKey)}
                  className={cn("px-4 py-1.5 lg:px-3.5 lg:py-1.5 rounded-xl lg:rounded-lg text-[10px] lg:text-[11px] font-black uppercase tracking-tight transition-all", viewDate === todayKey ? "bg-white shadow-sm text-[#1499AD]" : "text-slate-400")}
                 >
                   {t('appointments.today')}
                 </button>
                 <button 
                  onClick={() => setViewDate(addDaysKey(todayKey, 1))}
                  className={cn("px-4 py-1.5 lg:px-3.5 lg:py-1.5 rounded-xl lg:rounded-lg text-[10px] lg:text-[11px] font-black uppercase tracking-tight transition-all", viewDate === addDaysKey(todayKey, 1) ? "bg-white shadow-sm text-[#1499AD]" : "text-slate-400")}
                 >
                   {t('appointments.tomorrow')}
                 </button>
               </div>

               <button 
                onClick={() => setViewDate(addDaysKey(viewDate, 1))}
                className="p-2 lg:p-1.5 hover:bg-white hover:shadow-sm rounded-xl text-slate-400 transition-all active:scale-90"
               >
                 <ChevronLeft className="w-4 h-4 rotate-180" />
               </button>
            </div>
            
            <div className="flex items-center gap-2">
              <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    data-testid="appointments-date-picker"
                    className="h-10 lg:h-9 w-[9.5rem] lg:w-[9.5rem] px-4 lg:px-3 rounded-2xl lg:rounded-xl border border-slate-200 text-[11px] lg:text-[12px] font-black text-slate-700 shadow-sm bg-white hover:border-[#1499AD]/40 hover:text-[#1499AD] transition-colors text-left"
                  >
                    {formatClinicDate(viewDate)}
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  sideOffset={8}
                  className="w-auto p-0 rounded-2xl border border-slate-200 shadow-xl z-[80]"
                >
                  <Calendar
                    mode="single"
                    captionLayout="label"
                    selected={(() => {
                      const m = String(viewDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
                      if (!m) return undefined;
                      return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
                    })()}
                    onSelect={(day) => {
                      if (!day) return;
                      const y = day.getFullYear();
                      const mo = String(day.getMonth() + 1).padStart(2, '0');
                      const da = String(day.getDate()).padStart(2, '0');
                      setViewDate(`${y}-${mo}-${da}`);
                      setDatePickerOpen(false);
                    }}
                    className="rounded-2xl"
                  />
                </PopoverContent>
              </Popover>
              <span className="text-[11px] lg:text-[12px] font-black text-slate-700 whitespace-nowrap">{weekdayName(viewDate, language)}</span>
            </div>
          </div>

          {/* Center: Search (Visible on all views) */}
          <div className={cn(
            "h-11 lg:h-9 bg-slate-50 border border-slate-200 rounded-[1.25rem] lg:rounded-xl px-5 lg:px-3 flex items-center gap-3 lg:gap-2 transition-all flex-1 max-w-md lg:max-w-xl",
            searchQuery ? "ring-2 ring-[#1499AD]/10 border-[#1499AD]/30" : ""
          )}>
            <Search className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-slate-300" />
            <input 
              placeholder={t('appointments.searchPlaceholder')} 
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="bg-transparent border-none text-xs font-bold outline-none w-full placeholder:text-slate-300"
            />
          </div>

          {/* Right: View Switcher Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-auto">
            <TabsList className="bg-slate-50 p-1 lg:p-1 rounded-2xl lg:rounded-xl h-11 lg:h-9 border border-slate-100 gap-1 lg:gap-0.5">
              <TabsTrigger value="grid" className="rounded-xl h-9 lg:h-7 px-6 lg:px-4 text-[10px] lg:text-[11px] font-black uppercase tracking-widest data-[state=active]:bg-white data-[state=active]:text-[#1499AD] data-[state=active]:shadow-sm lg:data-[state=active]:bg-[#1499AD]/10">
                {t('appointments.viewGrid')}
              </TabsTrigger>
              <TabsTrigger value="calendar" className="rounded-xl h-9 lg:h-7 px-6 lg:px-4 text-[10px] lg:text-[11px] font-black uppercase tracking-widest data-[state=active]:bg-white data-[state=active]:text-[#1499AD] data-[state=active]:shadow-sm lg:data-[state=active]:bg-[#1499AD]/10">
                {t('appointments.viewWeekly')}
              </TabsTrigger>
              <TabsTrigger value="list" className="rounded-xl h-9 lg:h-7 px-6 lg:px-4 text-[10px] lg:text-[11px] font-black uppercase tracking-widest data-[state=active]:bg-white data-[state=active]:text-[#1499AD] data-[state=active]:shadow-sm lg:data-[state=active]:bg-[#1499AD]/10">
                {t('appointments.viewList')}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {/* Doctor Filter Bar - Hidden in Grid view as requested */}
      <AnimatePresence>
        {activeTab !== 'grid' && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-4 lg:pb-1 px-1"
          >
            <div className="flex items-center gap-2 flex-nowrap">
              <button
                onClick={() => setSelectedDoctorId(null)}
                className={cn(
                  "px-5 h-10 lg:h-8 rounded-2xl border transition-all text-[10px] font-black uppercase tracking-widest whitespace-nowrap",
                  selectedDoctorId === null
                    ? "bg-slate-900 border-slate-900 text-white shadow-lg shadow-slate-900/20"
                    : "bg-white border-slate-200 text-slate-500 hover:border-slate-300 shadow-sm"
                )}
              >
                {t('appointments.allDoctors')}
              </button>

              {doctors.map((doc) => {
                const avatarUrl = doc.avatar_url || doc.photo || doc.avatar || doc.image;
                return (
                  <button
                    key={doc.id}
                    onClick={() => setSelectedDoctorId(doc.id)}
                    className={cn(
                      "px-3.5 h-10 lg:h-8 rounded-2xl border transition-all text-[10px] font-black uppercase tracking-widest whitespace-nowrap shrink-0 flex items-center gap-2",
                      String(selectedDoctorId) === String(doc.id)
                        ? "bg-[#1499AD] border-[#1499AD] text-white shadow-lg shadow-[#1499AD]/20"
                        : "bg-white border-slate-200 text-slate-500 hover:border-slate-300 shadow-sm"
                    )}
                  >
                    <div className="w-5 h-5 rounded-full overflow-hidden shrink-0 bg-slate-100 flex items-center justify-center border border-slate-200/50">
                      {avatarUrl ? (
                        <img src={avatarUrl} alt={doc.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-[9px] font-black text-slate-600">{(doc.name || doc.full_name)?.charAt(0)}</span>
                      )}
                    </div>
                    <span>{doc.name}</span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="min-w-0 overflow-hidden rounded-[2.5rem] border border-slate-100 bg-white shadow-xl shadow-slate-200/40 lg:rounded-2xl">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          {/* Interior page headers are now handled by the unified dashboard header */}

          <AnimatePresence mode="wait">
            <TabsContent value="grid" key="grid" className="mt-0 outline-none focus-visible:ring-0">
               <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                {debouncedSearch.trim() && otherDayMatchesCount > 0 && (
                  <div className="bg-[#1499AD]/10 px-6 py-2.5 lg:py-1.5 border-b border-[#1499AD]/20 flex items-center justify-between animate-in slide-in-from-top duration-300">
                    <p className="text-[10px] font-black text-[#1499AD] uppercase tracking-widest">
                      {t('remaining.appointments.otherDayMatches', { count: otherDayMatchesCount })}
                    </p>
                    <button 
                      onClick={() => setActiveTab('list')}
                      className="px-4 py-1.5 bg-white rounded-lg text-[9px] font-black text-[#1499AD] uppercase tracking-widest shadow-sm hover:shadow-md transition-all active:scale-95"
                    >
                      {t('remaining.appointments.viewInList')}
                    </button>
                  </div>
                )}
                {loading ? <div className="h-[600px] bg-slate-50 animate-pulse" /> : (
                  <DoctorDayGrid 
                    viewDate={viewDate}
                    onViewDateChange={setViewDate}
                    appointments={enrichedAppointments}
                    doctors={doctors}
                    onSlotClick={openNewAppt}
                    onEditClick={openEditAppt}
                    onStatusChange={handleQuickStatus}
                    onPayClick={handlePay}
                    onRebookClick={handleRebook}
                    searchQuery={debouncedSearch}
                    allowScheduleOverride={isClinicManager(user)}
                  />
                )}
              </motion.div>
            </TabsContent>

            <TabsContent value="calendar" key="calendar" className="mt-0 outline-none focus-visible:ring-0">
               <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                {loading ? <div className="h-[600px] bg-slate-50 animate-pulse" /> : (
                  <CalendarView 
                    doctors={doctors}
                    selectedDoctorId={selectedDoctorId}
                    currentDate={(() => {
                      const match = String(viewDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
                      if (!match) return new Date();
                      return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0, 0);
                    })()}
                    onDateChange={(d) => {
                      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                      setViewDate(key);
                    }}
                    appointments={enrichedAppointments} 
                    onSlotClick={openNewAppt} 
                    onEditClick={openEditAppt} 
                  />
                )}
              </motion.div>
            </TabsContent>

            <TabsContent value="list" key="list" className="mt-0 outline-none focus-visible:ring-0">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                {(() => {
                  const isToday = viewDate === todayKey;
                  const periodLabel = listPeriod === 'all' ? t('remaining.appointments.allQueues') : listPeriod === 'upcoming' ? t('remaining.appointments.upcomingQueues') : (isToday ? t('navigation.chairsideToday') : t('remaining.appointments.selectedDay'));
                  const showDate = listPeriod === 'all' || listPeriod === 'upcoming';

                  const dayAppts = [...listedAppointments].sort((a, b) => {
                    const dCompare = String(a.date || '').localeCompare(String(b.date || ''));
                    if (dCompare !== 0) return listPeriod === 'all' ? -dCompare : dCompare;
                    return (a.time || '').localeCompare(b.time || '');
                  });

                  const groups = [];
                  for (const visit of dayAppts) {
                    const key = dateKeyOf(visit.date) || 'none';
                    let group = groups[groups.length - 1];
                    if (!group || group.key !== key) {
                      group = {
                        key,
                        label: key === 'none' ? t('remaining.appointments.noDate') : formatClinicDateWithWeekday(key, language),
                        items: [],
                      };
                      groups.push(group);
                    }
                    group.items.push(visit);
                  }

                  return (
                    <div className="flex flex-col min-h-[600px]">
                      {/* Unified header now handles date switching */}

                      <div className="p-3.5 sm:p-5">
                        <div className="flex flex-wrap items-center gap-1.5 mb-3">
                          {[
                            { id: 'day', label: t('appointments.today') },
                            { id: 'upcoming', label: t('remaining.appointments.upcoming') },
                            { id: 'all', label: t('common.all') },
                          ].map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setListPeriod(item.id)}
                              className={cn('px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest', listPeriod === item.id ? 'bg-[#1499AD] text-white' : 'bg-slate-100 text-slate-500')}
                            >
                              {item.label}
                            </button>
                          ))}
                          <span className="text-[10px] font-bold text-slate-400 ml-1">{periodLabel}: {dayAppts.length} {t('common.countUnit')}</span>
                          {hideCancelled && (
                            <button
                              type="button"
                              onClick={() => setHideCancelled(false)}
                              className="ml-1 px-2.5 py-1 rounded-lg border border-slate-200 text-[10px] font-bold text-slate-500 hover:border-[#1499AD] hover:text-[#1499AD] transition-colors"
                            >
                              {t('remaining.appointments.showCancelled')}
                            </button>
                          )}
                        </div>
                        {dayAppts.length === 0 ? (
                          <div className="py-20 text-center">
                            <div className="w-16 h-16 bg-slate-50 rounded-3xl flex items-center justify-center mx-auto mb-4 border border-slate-100 text-slate-200"><CalendarDays className="w-8 h-8" /></div>
                            <p className="text-slate-400 font-bold text-sm tracking-tight">{listPeriod === 'all' ? t('remaining.appointments.noQueue') : listPeriod === 'upcoming' ? t('remaining.appointments.noUpcomingQueue') : (isToday ? t('remaining.appointments.noQueueToday') : t('remaining.appointments.noQueueThisDay'))}</p>
                            <Button onClick={() => openNewAppt(viewDate, '', selectedDoctorId)} className="mt-4 bg-[#1499AD] text-white rounded-xl uppercase text-[10px] font-black tracking-widest px-8 shadow-lg shadow-[#1499AD]/20">{t('remaining.appointments.newVisitPlus')}</Button>
                          </div>
                        ) : (
                          <div>
                            {/* Compact Stats Sub-bar */}
                            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 text-[10px] font-black uppercase tracking-wider text-slate-400 px-1">
                              <span>{t('remaining.appointments.totalVisits', { count: dayAppts.length })}</span>
                              {selectedDoctorId && (
                                <span className="text-[#1499AD]">
                                  👨‍⚕️ {doctors.find(d => String(d.id) === String(selectedDoctorId))?.name || t('appointments.doctor')}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-col gap-3">
                              {groups.map((group) => (
                                <section key={group.key}>
                                  {showDate && (
                                    <div className="flex items-center gap-2 px-1 mb-1.5">
                                      <span className="text-[11px] font-black uppercase tracking-widest text-slate-600">{group.label}</span>
                                      <span className="text-[10px] font-bold text-slate-400">{group.items.length} ta</span>
                                      <div className="flex-1 h-px bg-slate-100" />
                                    </div>
                                  )}
                                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
                              {group.items.map(a => {
                                const doctorObj = doctors.find(d => String(d.id) === String(a.doctor_id)) || { name: a.doctor_name };
                                const shortDate = formatClinicDate(a.date).slice(0, 5);
                                const timeLabel = String(a.time || '').slice(0, 5);
                                return (
                                  <div 
                                    key={a.id} 
                                    onClick={() => {
                                      if (debouncedSearch.trim()) {
                                        const dStr = normalizeDateStr(a.date);
                                        if (dStr) {
                                          setViewDate(dStr);
                                          setSearchQuery('');
                                          setActiveTab('grid');
                                        }
                                      } else {
                                        openEditAppt(a);
                                      }
                                    }} 
                                    className="flex items-center justify-between gap-3 bg-white p-2.5 px-3.5 rounded-xl border border-slate-200/80 hover:border-[#1499AD] hover:bg-slate-50/60 hover:shadow-xs transition-all cursor-pointer group"
                                  >
                                    {/* Left: Time badge */}
                                    <div className={cn('py-1 bg-slate-900 text-white rounded-lg flex flex-col items-center justify-center shrink-0 shadow-xs', showDate ? 'min-w-[92px] px-1.5' : 'w-14')}>
                                      <span className="text-[11px] font-black leading-tight tracking-tight whitespace-nowrap">{showDate ? (timeLabel ? `${shortDate} · ${timeLabel}` : shortDate) : (timeLabel || '—')}</span>
                                      <span className="text-[8px] font-bold text-slate-400 uppercase leading-none mt-0.5">{a.duration || 30}m</span>
                                    </div>

                                    {/* Middle: Patient & Service info */}
                                    <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <p className="text-xs font-black text-slate-900 truncate group-hover:text-[#1499AD] transition-colors uppercase tracking-tight">
                                          {a.patient_name || t('appointments.patientFallback')}
                                        </p>
                                      </div>

                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[8.5px] font-bold uppercase tracking-tight truncate max-w-[170px] border border-slate-200/50">
                                          {a.tooth_number ? `${t('remaining.appointments.toothSuffix', { teeth: a.tooth_number })}: ` : ''}{a.service_name || t('appointments.defaultService')}
                                        </span>
                                        {(!selectedDoctorId || debouncedSearch.trim()) && doctorObj?.name && (
                                          <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 text-[8.5px] font-black uppercase tracking-tight border border-sky-200/50 truncate max-w-[110px]">
                                            👨‍⚕️ {doctorObj.name}
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    {/* Right: Badges & Arrow */}
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <div className="flex flex-col items-end gap-1">
                                        <StatusBadge status={normalizeAppointmentStatus(a.status)} label={appointmentStatusLabel(a.status, language)} size="sm" />
                                        <AppointmentConfirmationBadge appointment={a} size="sm" className="!text-[8px] !px-1.5 !py-0.2" />
                                      </div>
                                      <ChevronLeft className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#1499AD] group-hover:translate-x-0.5 transition-all rotate-180" />
                                    </div>
                                  </div>
                                );
                              })}
                                  </div>
                                </section>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </motion.div>
            </TabsContent>
          </AnimatePresence>
        </Tabs>
      </div>

      <AppointmentModal
        open={modalOpen}
        onClose={closeModal}
        appointment={editAppt}
        patients={patients}
        services={services}
        allAppointments={appointments}
        prefillDate={prefillDate || viewDate}
        prefillTime={prefillTime}
        prefillDoctorId={prefillDoctorId || selectedDoctorId}
        prefillPatientId={prefillPatientId}
        prefillPatientName={prefillPatientName}
        onSaved={handleSaved}
      />

      {sharedPay && (
        <Suspense fallback={null}>
          <PaymentsAddModal
            key={sharedPay.key}
            embeddedPay={sharedPay}
            onEmbeddedClose={() => setSharedPay(null)}
            onEmbeddedSaved={() => {
              setSharedPay(null);
              queryClient.invalidateQueries({ queryKey: QUERY_KEYS.payments });
              queryClient.invalidateQueries({ queryKey: ['patients'] });
              queryClient.invalidateQueries({ queryKey: ['treatment-plans'] });
              toast.success(t('appointments.paymentAdded'));
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
