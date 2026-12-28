import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n/LanguageContext';
import { translate } from '@/i18n/translate';
import { base44, isStaffListUnavailable } from '@/api/base44Client';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ClinicDateField } from '@/components/ui/ClinicDateField';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Calendar, X, Loader2, User, Stethoscope, Clock, Search, Check, ChevronLeft,
  ChevronDown, ChevronUp, Info, Sparkles, Shield, Scissors, Crown, Baby, Smile,
} from 'lucide-react';
import PatientModal from '../patients/PatientModal';
import PatientSelect from '../patients/PatientSelect';
import { toast } from 'sonner';
import { userFacingWriteError } from '@/api/entityWrite';
import { createPlanFromAppointmentServices, getAppointmentPlanId, withPlanIdInNotes } from '@/lib/appointmentPlan';
import { appointmentNoteDisplay } from '@/lib/appointmentNotes';
import { useAuth } from '@/lib/AuthContext';
import { isScheduledOn } from '@/utils/clinicMetrics';
import { useClinic } from '@/lib/ClinicContext';
import { bookingTimeWarning, canBookSlot, parseWorkingHours, SCHEDULE_OVERRIDE_MARK, scheduleSlotKind } from '@/lib/bookingHours';
import { ledgerForPatient } from '@/lib/paymentDebt';
import { isClinicManager } from '@/lib/leadAccess';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buildClinicTimeSlots } from '@/lib/clinicHours';
import { appearsOnSchedule } from '@/lib/scheduleDoctors';
import { appointmentStatusLabel, normalizeAppointmentStatus } from '@/lib/appointmentStatus';
import { buildAppointmentWritePayload } from '@/lib/appointmentWrite';
import { createSubmitLock } from '@/lib/submitLock';
import { QUERY_KEYS } from '@/lib/queryKeys';
import { displayDoctorName, formatMoneyAmount } from '@/lib/utils';
import { filterAppointmentServices } from '@/lib/appointmentServiceFilter';
import {
  PAST_TIME_WARNING,
  addDaysStr,
  getEffectiveMinutes,
  getNextReasonableSlot,
  isAppointmentTimePast,
  coerceTypedAppointmentTime,
  normalizeAppointmentTime,
  normalizeToDateOnly,
  shouldBlockPastAppointmentSave,
  snapAppointmentTimeToTenMinutes,
  tashkentToday,
  weekdayOfDateStr,
} from '@/lib/appointmentBookingTime';
import './appointmentSheet.css';
const durations = [15, 30, 45, 60, 90, 120];
const appointmentStatuses = ['Scheduled', 'Waiting', 'In Progress', 'Completed', 'Cancelled', 'No-Show'];

const isSlotPastForDate = isAppointmentTimePast;

/** YYYY-MM-DD for the DB `date` column (accepts dd.mm.yyyy / ISO strings). */
const toDbDate = (value) => normalizeToDateOnly(String(value || ''));

const pastTimeMessage = (tFn) => tFn?.('appointments.timePassed') || translate('appointments.timePassed') || PAST_TIME_WARNING;

/** Build the exact payload sent to the Appointment table (clean types, no empty junk). */
const buildAppointmentPayload = (form) => buildAppointmentWritePayload({
  ...form,
  date: toDbDate(form?.date),
});

/**
 * Save a new appointment. The first attempt sends the full payload; if the server rejects it
 * (HTTP 400 - e.g. an optional column with a different type) we retry once with only the core
 * columns and keep the optional values inside the notes so nothing is lost.
 */
export const createAppointmentSafely = async (form) => {
  const payload = buildAppointmentPayload(form);
  try {
    return await base44.entities.Appointment.create(payload, { silent: true });
  } catch (firstError) {
    console.warn('Appointment.create failed, retrying with core columns only:', firstError);
    const { tooth_number, service_id, price, duration, plan_id, schedule_override, ...core } = payload;
    const extra = [
      tooth_number ? `${translate('remaining.appointments.toothNotePrefix')}: ${tooth_number}` : '',
      service_id ? `${translate('remaining.appointments.serviceIdNotePrefix')}: ${service_id}` : '',
      plan_id ? `[[plan_id:${plan_id}]]` : '',
      schedule_override ? SCHEDULE_OVERRIDE_MARK : '',
    ].filter(Boolean).join(' | ');
    const retryPayload = {
      ...core,
      price: Number(price) || 0,
      duration: Number(duration) || 30,
      notes: [core.notes, extra].filter(Boolean).join('\n'),
    };
    try {
      return await base44.entities.Appointment.create(retryPayload, { silent: true });
    } catch (secondError) {
      console.error('Appointment.create retry failed:', secondError);
      throw secondError;
    }
  }
};

/**
 * Schedule the morning + 2h Telegram reminders. Entirely best-effort:
 * a missing entity / table or any network error is logged and ignored.
 */
export const scheduleAppointmentNotifications = async (appointmentRecord, form) => {
  try {
    const notificationEntity = base44?.entities?.ScheduledNotification;
    if (!notificationEntity || typeof notificationEntity.create !== 'function') return;
    if (!appointmentRecord?.id || !form?.date || !form?.time) return;

    const apptDate = toDbDate(form.date);
    const apptTime = String(form.time).slice(0, 5);
    const morningDate = new Date(`${apptDate}T08:00:00`);
    const fullApptDate = new Date(`${apptDate}T${apptTime || '00:00'}:00`);
    if (Number.isNaN(morningDate.getTime()) || Number.isNaN(fullApptDate.getTime())) return;
    const reminderDate = new Date(fullApptDate.getTime() - 2 * 60 * 60 * 1000);

    const hour = new Date().getHours();
    let greeting = translate('remaining.appointments.greetingDay');
    if (hour < 11) greeting = translate('remaining.appointments.greetingMorning');
    else if (hour > 18) greeting = translate('remaining.appointments.greetingEvening');

    const morningMsg = translate('remaining.appointments.morningReminder', { greeting, name: form.patient_name, time: apptTime });
    const reminderMsg = translate('remaining.appointments.twoHourReminder', { time: apptTime });

    const base = {
      patient_id: form.patient_id,
      patient_name: form.patient_name,
      channel: 'telegram',
      status: 'scheduled',
      appointment_id: appointmentRecord.id,
    };
    await notificationEntity.create({ ...base, message: morningMsg, scheduled_at: morningDate.toISOString(), type: 'appointment_morning' }, { silent: true });
    await notificationEntity.create({ ...base, message: reminderMsg, scheduled_at: reminderDate.toISOString(), type: 'appointment_2hr' }, { silent: true });
  } catch (notifErr) {
    console.error(translate('remaining.appointments.scheduleMessagesError'), notifErr);
    toast.warning(translate('appointments.reminderScheduleFailed'));
  }
};

/**
 * AppointmentModal Component
 * 
 * Modal for creating and editing appointments in the dental clinic system.
 * Handles patient selection, service assignment, scheduling, and automatic
 * debt tracking when appointments are completed.
 * 
 * @param {Object} props
 * @param {boolean} props.open - Whether the modal is visible
 * @param {Function} props.onClose - Callback when modal is closed
 * @param {Object} props.appointment - Existing appointment data (null for new)
 * @param {Array} props.patients - List of available patients
 * @param {Array} props.services - List of available services
 * @param {Array} props.allAppointments - All appointments for conflict checking
 * @param {string} props.prefillDate - Pre-filled date
 * @param {string} props.prefillTime - Pre-filled time
 * @param {Function} props.onSaved - Callback after successful save
 */
/** UI darajasidagi ogohlantirish: shifokor ish jadvalida bu kun "dam" bo'lsa true. */
function isDoctorOffOn(doc, dateStr) {
  if (!doc || !dateStr) return false;
  const weekday = weekdayOfDateStr(normalizeToDateOnly(String(dateStr)));
  if (weekday === null) return false;
  return isScheduledOn(parseWorkingHours(doc.workingHours), weekday) === false;
}

function doctorPhoto(doc) {
  return doc?.photo_url || doc?.avatar_url || doc?.photo || doc?.avatar || '';
}

function doctorInitials(name) {
  return String(name || '')
    .replace(/^(?:dr\.?\s*)+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

function serviceCategoryIcon(category) {
  const n = String(category || '').toLowerCase();
  if (n.includes('xirurg') || n.includes('implant')) return Scissors;
  if (n.includes('ortoped') || n.includes('restavr')) return Crown;
  if (n.includes('ortodont')) return Smile;
  if (n.includes('gigien') || n.includes('profilakt')) return Shield;
  if (n.includes('estetik')) return Sparkles;
  if (n.includes('bola')) return Baby;
  return Stethoscope;
}

export default function AppointmentModal({ 
  open, 
  onClose, 
  appointment, 
  patients = [], 
  services = [], 
  allAppointments = [], 
  prefillDate, 
  prefillTime,
  prefillDoctorId,
  prefillPatientId,
  prefillPatientName,
  prefillServiceId,
  prefillServiceName,
  prefillPrice,
  prefillNotes,
  prefillToothNumber,
  onSaved,
  skipRemoteLoad = false,
  initialDoctors,
}) {
  const { t, language } = useTranslation();
  const queryClient = useQueryClient();
  const { workStartHour, workEndHour, workDays } = useClinic();
  const timeSlots = useMemo(() => buildClinicTimeSlots(workStartHour, workEndHour), [workStartHour, workEndHour]);
  const { user, isDoctor } = useAuth();
  const [doctors, setDoctors] = useState([]);
  const [staffListWarning, setStaffListWarning] = useState(false);
  const [form, setForm] = useState({
    patient_id: '', 
    patient_name: '', 
    doctor_id: '',
    doctor_name: '',
    date: '', 
    time: '', 
    duration: 30,
    service_id: '', 
    service_name: '', 
    price: 0, 
    status: 'Scheduled', 
    notes: '',
    tooth_number: '',
    plan_id: '',
  });
  /** Multi-select services for plan creation (same list as NewPatientFlow / Tezkor). */
  const [selectedServices, setSelectedServices] = useState([]);
  const [saving, setSaving] = useState(false);
  const saveLockRef = useRef(createSubmitLock());
  const [showNewPatient, setShowNewPatient] = useState(false);
  const [createdPatients, setCreatedPatients] = useState([]);
  const [error, setError] = useState('');
  const [busyInfo, setBusyInfo] = useState(null);
  const [localAppointments, setLocalAppointments] = useState([]);
  const [showValidation, setShowValidation] = useState(false);
  const [showToothPicker, setShowToothPicker] = useState(false);
  const [serviceQuery, setServiceQuery] = useState('');
  const [serviceCategory, setServiceCategory] = useState('');
  const [collapsedServiceCats, setCollapsedServiceCats] = useState({});
  const [schedulePrompt, setSchedulePrompt] = useState('');
  const [scheduleOverride, setScheduleOverride] = useState(false);
  const patientsForSelect = useMemo(() => {
    const map = new Map();
    [...createdPatients, ...(patients || [])].forEach((p) => {
      if (p?.id == null || p.id === '') return;
      const key = String(p.id);
      if (!map.has(key)) map.set(key, p);
    });
    return Array.from(map.values());
  }, [createdPatients, patients]);

  useEffect(() => {
    if (open) return;
    setShowNewPatient(false);
    setCreatedPatients([]);
  }, [open]);

  // Fetch all appointments for conflict checking when the modal opens
  useEffect(() => {
    if (open && !skipRemoteLoad) {
      base44.entities.Appointment.list('-date', 1000)
        .then(appts => {
          setLocalAppointments(appts || []);
        })
        .catch(err => console.error("Failed to load appointments for conflict checking:", err));
    } else {
      setLocalAppointments([]);
    }
  }, [open, skipRemoteLoad]);

  const appointmentsToUse = localAppointments.length > 0 ? localAppointments : (allAppointments || []);

  useEffect(() => {
    if (!open) return;
    if (appointment?.id) {
      // Edit mode: seed multi-select from stored service if present
      if (appointment.service_id || appointment.service_name) {
        setSelectedServices([{
          id: appointment.service_id || appointment.service_name,
          service_id: appointment.service_id || '',
          name: appointment.service_name || '',
          service_name: appointment.service_name || '',
          price: Number(appointment.price) || 0,
        }]);
      } else {
        setSelectedServices([]);
      }
      return;
    }
    if (prefillServiceId || prefillServiceName) {
      setSelectedServices([{
        id: prefillServiceId || prefillServiceName,
        service_id: prefillServiceId || '',
        name: prefillServiceName || '',
        service_name: prefillServiceName || '',
        price: Number(prefillPrice) || 0,
      }]);
    } else {
      setSelectedServices([]);
    }
  }, [open, appointment?.id, prefillServiceId, prefillServiceName, prefillPrice]);


  // Initialize form when modal opens or appointment changes
  useEffect(() => {
    async function fetchDoctors() {
      try {
        const allUsers = await base44.entities.User.list('name', 50);
        const docs = allUsers.filter(u => appearsOnSchedule(u));
        setDoctors(docs);
        if (isStaffListUnavailable()) {
          setStaffListWarning(true);
          toast.error(t('remaining.api.staffListUnavailableBooking'));
        } else {
          setStaffListWarning(false);
        }
      } catch (e) {
        console.error("Failed to fetch doctors:", e);
        setStaffListWarning(true);
        toast.error(t('remaining.api.staffListUnavailableBooking'));
        if (user?.id) {
          setDoctors([{
            id: user.id,
            name: user.name || user.full_name,
            role: user.role,
            workingHours: user.workingHours,
          }]);
        }
      }
    }
    if (open && !skipRemoteLoad) fetchDoctors();
  }, [open, skipRemoteLoad, t, user]);

  useEffect(() => {
    if (!open || !skipRemoteLoad || !initialDoctors) return;
    setDoctors(initialDoctors);
  }, [open, skipRemoteLoad, initialDoctors]);

  // Initialise the form ONLY on the closed -> open transition or when a different appointment is
  // opened. Re-running on prefill/doctors/parent re-renders used to wipe the user's date/time/patient.
  const initKeyRef = useRef(null);
  const appointmentId = appointment?.id ?? null;
  useEffect(() => {
    if (!open) {
      initKeyRef.current = null;
      return;
    }
    const key = `edit:${appointmentId ?? 'new'}`;
    if (initKeyRef.current === key) return;
    initKeyRef.current = key;

    if (appointment) {
      setForm({
        patient_id: appointment.patient_id || '',
        patient_name: appointment.patient_name || '',
        doctor_id: appointment.doctor_id || '',
        doctor_name: appointment.doctor_name || '',
        date: appointment.date || '',
        time: normalizeAppointmentTime(appointment.time) || appointment.time || '',
        duration: appointment.duration || 30,
        service_id: appointment.service_id || '',
        service_name: appointment.service_name || '',
        price: appointment.price || 0,
        status: normalizeAppointmentStatus(appointment.status || 'Scheduled'),
        notes: appointmentNoteDisplay(appointment.notes),
        plan_id: getAppointmentPlanId(appointment) || appointment.plan_id || '',
        tooth_number: appointment.tooth_number || '',
      });
    } else {
      const targetDocId = isDoctor && user?.id ? user.id : (prefillDoctorId || '');
      const foundDoc = doctors.find(d => String(d.id) === String(targetDocId));
      const targetDocName = isDoctor && user?.name ? user.name : (foundDoc?.name || '');

      // Auto-fill today (Asia/Tashkent) + next reasonable future slot (never a past/unusable time)
      const now = new Date();
      const chosenDate = prefillDate || tashkentToday(now);
      let chosenTime = prefillTime || '';
      if (!chosenTime || (normalizeToDateOnly(chosenDate) === tashkentToday(now) && isSlotPastForDate(chosenTime, chosenDate, now))) {
        chosenTime = getNextReasonableSlot(chosenDate, now, timeSlots) || '';
      }

      setForm({
        patient_id: prefillPatientId || '',
        patient_name: prefillPatientName || '',
        doctor_id: targetDocId,
        doctor_name: targetDocName,
        date: chosenDate,
        time: chosenTime,
        duration: 30,
        service_id: prefillServiceId || '',
        service_name: prefillServiceName || '',
        price: prefillPrice || 0,
        status: 'Scheduled',
        notes: prefillNotes || '',
        tooth_number: prefillToothNumber || '',
      });
    }
    setError('');
    setBusyInfo(null);
    setShowValidation(false);
    setShowToothPicker(false);
    setServiceQuery('');
    setServiceCategory('');
    setCollapsedServiceCats({});
  }, [open, appointmentId]);

  // Late-arriving data (async doctors list / auth user / prefilled patient) fills ONLY empty
  // doctor_id / doctor_name / patient_name - it never touches date, time, service, price or notes.
  const isNewAppointment = !appointment;
  useEffect(() => {
    if (!open || !isNewAppointment) return;
    setForm(prev => {
      let docId = prev.doctor_id;
      let docName = prev.doctor_name;
      if (!docId) docId = isDoctor && user?.id ? user.id : (prefillDoctorId || '');
      if (docId && !docName) {
        docName = isDoctor && user?.name
          ? user.name
          : (doctors.find(d => String(d.id) === String(docId))?.name || '');
      }
      let patName = prev.patient_name;
      if (prev.patient_id && !patName && prefillPatientName && String(prev.patient_id) === String(prefillPatientId)) {
        patName = prefillPatientName;
      }
      if (docId === prev.doctor_id && docName === prev.doctor_name && patName === prev.patient_name) return prev;
      return { ...prev, doctor_id: docId, doctor_name: docName, patient_name: patName };
    });
  }, [open, isNewAppointment, doctors, isDoctor, user?.id, user?.name, prefillDoctorId, prefillPatientId, prefillPatientName]);

  // Real-time conflict check state (populated after checkDoubleBooking is defined)
  const [conflict, setConflict] = useState(null);

  /**
   * Handle patient selection change
   */
  const handlePatientChange = useCallback((patientId) => {
    const selectedPatient = patients.find(pt => pt.id === patientId);
    setForm(prev => ({ 
      ...prev, 
      patient_id: patientId, 
      patient_name: selectedPatient?.full_name || '' 
    }));
  }, [patients]);

  /**
   * Handle service selection change
   * Auto-populates price and duration from service
   */
  const handleServiceChange = useCallback((serviceId) => {
    const selectedService = services.find(sv => sv.id === serviceId);
    setForm(prev => ({
      ...prev,
      service_id: serviceId,
      service_name: selectedService?.name || '',
      price: selectedService?.price || 0,
      duration: selectedService?.duration || prev.duration
    }));
  }, [services]);

  const toggleSelectedService = useCallback((service) => {
    if (!service?.id) return;
    setSelectedServices((prev) => {
      const exists = prev.some((s) => String(s.id) === String(service.id));
      const next = exists
        ? prev.filter((s) => String(s.id) !== String(service.id))
        : [...prev, {
            id: service.id,
            service_id: service.id,
            name: service.name,
            service_name: service.name,
            price: Number(service.price) || 0,
            duration: Number(service.duration) || 30,
          }];
      const total = next.reduce((sum, s) => sum + (Number(s.price) || 0), 0);
      const primary = next[0];
      const duration = next.reduce((max, s) => Math.max(max, Number(s.duration) || 0), 0) || 30;
      setForm((f) => ({
        ...f,
        service_id: primary?.id || '',
        service_name: next.map((s) => s.name).filter(Boolean).join(', '),
        price: total,
        duration: duration || f.duration,
      }));
      return next;
    });
  }, []);

  /**
   * Check for scheduling conflicts
   * @returns {Object|undefined} Conflicting appointment if found
   */
  const checkDoubleBooking = useCallback(() => {
    if (!form.date || !form.time) return undefined;
    
    // Normalize new appointment date/time
    const dateOnly = normalizeToDateOnly(form.date);
    if (!dateOnly || !form.time) return undefined;
    
    const newStartTotal = getEffectiveMinutes(form.time);
    const newEndTotal = newStartTotal + (parseInt(form.duration) || 30);
    
    return appointmentsToUse.find(a => {
      if (a.id === appointment?.id) return false;
      if (a.status === 'Cancelled') return false;
      
      const aDateOnly = normalizeToDateOnly(a.date);
      if (aDateOnly !== dateOnly) return false;
      
      // If the existing appointment has a doctor assigned, it must match current doctor.
      // If the existing appointment has NO doctor assigned, we assume it's not a conflict for this specific doctor.
      if (form.doctor_id && a.doctor_id) {
        if (String(form.doctor_id) !== String(a.doctor_id)) return false;
      } else if (form.doctor_id || a.doctor_id) {
        // One has a doctor, the other doesn't - no conflict for specific slot
        return false;
      }

      const existStartTotal = getEffectiveMinutes(a.time || '00:00');
      const existEndTotal = existStartTotal + (parseInt(a.duration) || 30);

      // Overlap check in effective minutes (more robust than Date objects for same-day checks)
      return newStartTotal < existEndTotal && newEndTotal > existStartTotal;
    });
  }, [appointmentsToUse, appointment?.id, form.date, form.time, form.duration, form.doctor_id]);

  // Real-time conflict detection — runs AFTER checkDoubleBooking is defined
  useEffect(() => {
    if (open && form.date && form.time) {
      setConflict(checkDoubleBooking() || null);
    } else {
      setConflict(null);
    }
  }, [open, form.date, form.time, form.duration, form.doctor_id, appointmentsToUse, checkDoubleBooking]);

  /**
   * Calculate and update patient financial records
   */
  const updatePatientFinancials = async (patientId, appointmentDate) => {
    try {
      const [allPatientPayments, plans] = await Promise.all([
        base44.entities.Payment.filter({ patient_id: patientId }, 'date', 5000),
        base44.entities.TreatmentPlan.filter({ patient_id: patientId }, '-created_date', 100).catch(() => []),
      ]);
      const ledger = ledgerForPatient(allPatientPayments, plans, patientId);
      await base44.entities.Patient.update(patientId, {
        total_debt: ledger.debt,
        total_paid: ledger.paid,
        last_visit: appointmentDate,
      }, { silent: true });
    } catch (error) {
      console.error('Failed to update patient financials:', error);
      toast.warning(t('appointments.financeUpdateFailed'));
    }
  };

  /**
   * Create debt record when appointment is completed
   */
  const createDebtRecord = async (appointmentId) => {
    if (form.price <= 0) return;
    
    const debtCategory = form.service_name || t('appointments.service');
    
    await base44.entities.Payment.create({
      patient_id: form.patient_id,
      patient_name: form.patient_name,
      type: 'Debt',
      category: debtCategory,
      amount: form.price,
      method: '—',
      date: form.date,
      notes: t('common.automatic') + `: ${debtCategory}`,
    }, { silent: true });
  };

  /**
   * Handle form submission
   */
  const handleSave = async (eventOrForce) => {
    const forcedOverride = eventOrForce === true;
    if (!saveLockRef.current.tryAcquire()) return;
    try {
    // Reset error
    setError('');

    // Individual Validation checks
    if (!form.patient_id) {
      setShowValidation(true);
      const errMsg = t('remaining.appointments.pleaseSelectPatient');
      setError(errMsg);
      toast.error(errMsg);
      return;
    }

    if (!form.doctor_id) {
      setShowValidation(true);
      const errMsg = t('remaining.appointments.pleaseSelectDoctor');
      setError(errMsg);
      toast.error(errMsg);
      return;
    }

    if (!form.date) {
      setShowValidation(true);
      const errMsg = t('remaining.appointments.pleaseEnterDate');
      setError(errMsg);
      toast.error(errMsg);
      return;
    }

    if (!form.time) {
      setShowValidation(true);
      const errMsg = t('remaining.appointments.pleaseEnterTime');
      setError(errMsg);
      toast.error(errMsg);
      return;
    }

    const normalizedTime = snapAppointmentTimeToTenMinutes(form.time) || normalizeAppointmentTime(form.time);
    if (!normalizedTime) {
      setShowValidation(true);
      const errMsg = t('remaining.appointments.pleaseEnterTime');
      setError(errMsg);
      toast.error(errMsg);
      return;
    }
    if (normalizedTime !== form.time) {
      setForm((prev) => ({ ...prev, time: normalizedTime }));
    }
    const bookingTime = normalizedTime;

    if (shouldBlockPastAppointmentSave({
      isEdit: !!appointment?.id,
      date: form.date,
      time: bookingTime,
      originalDate: appointment?.date,
      originalTime: appointment?.time,
    })) {
      const errMsg = pastTimeMessage(t);
      setShowValidation(true);
      setError(errMsg);
      setBusyInfo({ time: bookingTime, isPast: true, message: errMsg });
      toast.warning(errMsg);
      return;
    }

    const selectedDoctor = doctors.find((doc) => String(doc.id) === String(form.doctor_id));
    const manager = isClinicManager(user);
    const clinicWindow = { start: workStartHour, end: workEndHour, days: workDays };
    const decision = canBookSlot({
      workingHours: selectedDoctor?.workingHours,
      date: form.date,
      time: bookingTime,
      clinic: clinicWindow,
      isManager: manager,
      override: scheduleOverride || forcedOverride,
    });
    if (!decision.ok) {
      setShowValidation(true);
      setError(decision.warning);
      if (manager) setSchedulePrompt(decision.warning);
      else toast.error(decision.warning);
      return;
    }

    const conflict = findConflictAt(bookingTime, form.date, form.doctor_id, form.duration);
    if (conflict) {
      setError(t('appointments.errors.conflict', { name: conflict.patient_name }));
      toast.error(t('appointments.errors.conflict', { name: conflict.patient_name }));
      return;
    }

    setSaving(true);
    
    try {
      let savedAppointment = appointment;
      if (appointment) {
        // Update existing appointment
        await base44.entities.Appointment.update(appointment.id, {
          ...buildAppointmentPayload({ ...form, time: bookingTime }),
          schedule_override: decision.override ? true : undefined,
        }, { silent: true });
        savedAppointment = {
          ...appointment,
          ...form,
          time: bookingTime,
          date: form.date,
        };
        
        // Handle status change to Completed
        if (form.status === 'Completed' && appointment.status !== 'Completed') {
          await createDebtRecord(appointment.id);
          await updatePatientFinancials(form.patient_id, form.date);
        }
      } else {
        // Create treatment plan from selected services (same logic as Tezkor / NewPatientFlow).
        // Plan is written first on purpose: if it fails, save aborts and no appointment row is created.
        let planId = form.plan_id || '';
        const planServices = selectedServices.length > 0
          ? selectedServices
          : (form.service_id || form.service_name
              ? [{
                  id: form.service_id,
                  service_id: form.service_id,
                  name: form.service_name,
                  service_name: form.service_name,
                  price: form.price,
                }]
              : []);
        if (planServices.length > 0) {
          const plan = await createPlanFromAppointmentServices({
            patientId: form.patient_id,
            patientName: form.patient_name,
            doctorId: form.doctor_id,
            doctorName: form.doctor_name,
            services: planServices,
            toothNumber: form.tooth_number || '',
            dateIso: form.date ? `${String(form.date).slice(0, 10)}T00:00:00.000Z` : undefined,
          });
          planId = plan?.id || planId;
        }

        const payloadForm = {
          ...form,
          time: bookingTime,
          schedule_override: decision.override ? true : undefined,
          plan_id: planId || undefined,
          notes: withPlanIdInNotes(form.notes, planId),
          service_name: form.service_name || planServices.map((s) => s.service_name || s.name).filter(Boolean).join(', '),
          price: Number(form.price) || planServices.reduce((s, x) => s + (Number(x.price) || 0), 0),
        };

        // Create new appointment
        const res = await createAppointmentSafely(payloadForm);
        savedAppointment = res;

        // Eslatma xabarlarini rejalashtirish: hech qachon saqlashni to'smasligi kerak.
        await scheduleAppointmentNotifications(res, payloadForm);

        // Handle case where new appointment is created as Completed
        // (plan debt already created above — skip duplicate debt when plan exists)
        if (form.status === 'Completed' && !planId) {
          await createDebtRecord(res.id);
          await updatePatientFinancials(form.patient_id, form.date);
        }
      }
      
      toast.success(t('remaining.api.saved'));
      onSaved(savedAppointment);
      onClose();
    } catch (error) {
      const message = userFacingWriteError(error, t('common.saveFailedRetry'));
      setError(message);
      if (!error?.notified) toast.error(message);
      console.error('Save error:', error);
    } finally {
      setSaving(false);
    }
    } finally {
      saveLockRef.current.release();
    }
  };

  /**
   * Handle appointment deletion
   */
  const handleDelete = async () => {
    if (!appointment) return;
    
    try {
      await base44.entities.Appointment.delete(appointment.id);
      onSaved();
      onClose();
    } catch (error) {
      setError(t('common.errorDelete'));
      console.error('Delete error:', error);
    }
  };

  const handleAppointmentDialogOpenChange = (next) => {
    // Nested "Yangi bemor" hides this sheet (`open && !showNewPatient`).
    // Radix reports that as closed; the parent appointment must stay open.
    if (!next && showNewPatient) return;
    if (!next) onClose();
  };

  /**
   * New patient from the appointment sheet. Parent `onSaved` means the
   * appointment itself was stored — desktop Appointments closes the modal there.
   */
  const handleNewPatientSaved = (newPat) => {
    if (newPat && newPat.id) {
      setCreatedPatients((prev) => {
        if (prev.some((p) => String(p.id) === String(newPat.id))) return prev;
        return [newPat, ...prev];
      });
      setForm(prev => ({ 
        ...prev, 
        patient_id: newPat.id, 
        patient_name: newPat.full_name 
      }));
    }
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.patients });
  };

  /**
   * Is `timeStr` on `dateStr` already taken for this doctor? (same rules as checkDoubleBooking)
   */
  const findConflictAt = (timeStr, dateStr, doctorId, duration) => {
    const dateOnly = normalizeToDateOnly(dateStr);
    if (!dateOnly || !timeStr) return undefined;
    const start = getEffectiveMinutes(timeStr);
    const end = start + (parseInt(duration) || 30);
    return appointmentsToUse.find(a => {
      if (a.id === appointment?.id) return false;
      if (a.status === 'Cancelled') return false;
      if (normalizeToDateOnly(a.date) !== dateOnly) return false;
      if (doctorId && a.doctor_id) {
        if (String(doctorId) !== String(a.doctor_id)) return false;
      } else if (doctorId || a.doctor_id) {
        return false;
      }
      const aStart = getEffectiveMinutes(a.time || '00:00');
      const aEnd = aStart + (parseInt(a.duration) || 30);
      return start < aEnd && end > aStart;
    });
  };

  /**
   * Change the date (typed or via Bugun/Ertaga/Indinga chips). The chosen slot is kept only if it
   * is still free and not in the past on the new date, otherwise it is cleared with a hint.
   */
  const applyDate = (nextDate) => {
    if (nextDate === form.date) return;
    const prevTime = form.time;
    let nextTime = prevTime;
    let hint = null;
    if (nextDate && prevTime) {
      const blockedPast = shouldBlockPastAppointmentSave({
        isEdit: !!appointment?.id,
        date: nextDate,
        time: prevTime,
        originalDate: appointment?.date,
        originalTime: appointment?.time,
      });
      const isBusy = !blockedPast && !!findConflictAt(prevTime, nextDate, form.doctor_id, form.duration);
      if (blockedPast) {
        nextTime = prevTime;
        hint = { time: prevTime, isPast: true, message: pastTimeMessage(t) };
      } else if (isBusy) {
        nextTime = '';
        hint = { time: prevTime, isPast: false, message: t('remaining.appointments.selectedTimeBusy') };
      }
    }
    setForm(prev => ({ ...prev, date: nextDate, time: nextTime }));
    setBusyInfo(hint);
    setError('');
  };

  const applyManualTime = (raw, { snap = false } = {}) => {
    const typed = String(raw || '');
    if (!typed.trim()) {
      setForm((prev) => ({ ...prev, time: '' }));
      setBusyInfo(null);
      return;
    }
    // Keep half-typed values such as "16:2" so the second minute digit can land.
    if (!snap && !/^\d{1,2}:\d{2}$/.test(typed.trim())) {
      setForm((prev) => ({ ...prev, time: typed }));
      return;
    }
    const normalized = coerceTypedAppointmentTime(typed);
    if (!normalized) {
      setForm((prev) => ({ ...prev, time: typed }));
      if (snap) {
        const msg = "Vaqtni 16:10 kabi kiriting";
        setError(msg);
        setBusyInfo({ time: typed, isPast: false, message: msg });
      }
      return;
    }
    const next = snap ? (snapAppointmentTimeToTenMinutes(normalized) || normalized) : normalized;
    if (form.date && shouldBlockPastAppointmentSave({
      isEdit: !!appointment?.id,
      date: form.date,
      time: next,
      originalDate: appointment?.date,
      originalTime: appointment?.time,
    })) {
      const msg = pastTimeMessage(t);
      setForm((prev) => ({ ...prev, time: next }));
      setBusyInfo({ time: next, isPast: true, message: msg });
      setError('');
      return;
    }
    setForm((prev) => ({ ...prev, time: next }));
    setBusyInfo(null);
    setError('');
  };

  const formatManualTimeTyping = (raw) => {
    const digits = String(raw || '').replace(/\D/g, '').slice(0, 4);
    if (digits.length <= 2) return digits;
    return `${digits.slice(0, 2)}:${digits.slice(2)}`;
  };

  const todayStr = tashkentToday();
  const quickDateChips = [
    { label: t('appointments.today'), value: todayStr },
    { label: t('appointments.tomorrow'), value: addDaysStr(todayStr, 1) },
    { label: t('appointments.dayAfter'), value: addDaysStr(todayStr, 2) },
  ];
  const serviceView = useMemo(
    () => filterAppointmentServices(services, { query: serviceQuery, category: serviceCategory }),
    [services, serviceQuery, serviceCategory],
  );

  const selectedDoctor = doctors.find((d) => String(d.id) === String(isDoctor && user?.id ? user.id : form.doctor_id));
  const selectedDoctorName = displayDoctorName(selectedDoctor?.name || form.doctor_name || user?.name || '');
  const selectedDoctorRole = selectedDoctor?.role;
  const selectedDoctorMeta = selectedDoctor?.specialty
    || (selectedDoctorRole === 'admin' ? t('staff.roles.admin')
      : selectedDoctorRole === 'assistant' ? t('staff.roles.assistant')
        : selectedDoctorRole === 'receptionist' ? t('staff.roles.receptionist')
          : t('appointments.doctorFallbackRole'));
  const selectedDoctorPhoto = doctorPhoto(selectedDoctor);

  const renderToothButton = (num) => {
    const numStr = String(num);
    const selectedTeeth = form.tooth_number 
      ? form.tooth_number.split(',').map(s => s.trim()).filter(Boolean) 
      : [];
    const isSelected = selectedTeeth.includes(numStr);

    const toggleTooth = () => {
      let newSelected;
      if (isSelected) {
        newSelected = selectedTeeth.filter(t => t !== numStr);
      } else {
        newSelected = [...selectedTeeth, numStr];
      }
      // Sort teeth numerically for consistency
      newSelected.sort((a, b) => Number(a) - Number(b));
      setForm(prev => ({ ...prev, tooth_number: newSelected.join(', ') }));
    };

    return (
      <button
        key={num}
        type="button"
        onClick={toggleTooth}
        className={`h-8 rounded-lg text-[10px] font-black transition-all border flex items-center justify-center ${
          isSelected
            ? 'bg-[#1499AD] border-[#1499AD] text-white shadow-sm ring-1 ring-[#1499AD]/20'
            : 'bg-white border-slate-100 text-slate-600 hover:border-[#1499AD] hover:text-[#1499AD] active:scale-95'
        }`}
      >
        {num}
      </button>
    );
  };

  return (
    <>
      <Dialog open={open && !showNewPatient} onOpenChange={handleAppointmentDialogOpenChange}>
        <DialogContent className="appointment-sheet dialog-shell-fluid w-[95vw] sm:max-w-xl max-h-[min(90vh,calc(var(--app-vvh,100lvh)-var(--app-safe-top)-var(--app-safe-bottom)-1.25rem))] p-0 rounded-[1.75rem] border-0 shadow-2xl bg-white flex flex-col overflow-hidden !gap-0">
          
          {/* Header */}
          <div className="appointment-sheet-header px-5 sm:px-6 pt-5 pb-3 flex items-start justify-between shrink-0">
            <div className="appointment-sheet-accent" aria-hidden="true" />
            <div className="relative z-[1] flex items-center gap-3 min-w-0">
              <div className="appointment-sheet-icon shrink-0">
                <Calendar className="w-5 h-5 stroke-[2.4]" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-[20px] font-extrabold text-slate-900 tracking-tight leading-tight">
                  {appointment ? t('appointments.editAppointment') : t('appointments.addNew')}
                </DialogTitle>
                <DialogDescription className="text-[13px] font-medium text-slate-400 mt-0.5">{t('appointments.infoTitle')}</DialogDescription>
              </div>
            </div>
            <button 
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="relative z-[1] w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-all active:scale-95 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          
          {/* Scrollable form body. Header and footer stay fixed; patient scrolls with the fields. */}
          <div className="appointment-sheet-body px-4 sm:px-5 pt-2 pb-4 space-y-4 flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar">
            {staffListWarning && (
              <div role="status" className="text-xs font-bold p-3 rounded-xl bg-amber-50 border border-amber-100 text-amber-900">
                {t('remaining.api.staffListUnavailableBooking')}
              </div>
            )}
            {(error || conflict) && (
              <div className="text-xs font-bold p-3 rounded-xl bg-rose-50 border border-rose-100/50 flex items-center gap-3 text-rose-600 animate-in fade-in slide-in-from-top-2 duration-300">
                <div className="w-8 h-8 rounded-full bg-rose-100 flex items-center justify-center flex-shrink-0">
                  <X className="w-4 h-4 text-rose-600" />
                </div>
                <p>
                  {error || t('appointments.errors.conflict', { name: conflict?.patient_name })}
                </p>
              </div>
            )}
            <div className="space-y-2 min-w-0">
              <Label className="appointment-field-label">
                <User />
                {t('appointments.patient')} <span className="appointment-required">*</span>
              </Label>
              <PatientSelect 
                patients={patientsForSelect}
                value={form.patient_id}
                initialName={form.patient_name}
                placeholder={t('appointments.patientSearchPlaceholder')}
                inputClassName="appointment-search-input h-11"
                buttonClassName="appointment-add-patient"
                onChange={(id, p) => {
                  // Do NOT overwrite doctor if user already selected a doctor or clicked on a doctor's slot
                  const currentDocId = form.doctor_id || prefillDoctorId;
                  // Tanlangan > bemorning shifokori > kirgan foydalanuvchi (faqat shifokor bo'lsa).
                  const assignedDocId = currentDocId || p?.main_treatment_provider || (isDoctor && user?.id ? user.id : '');
                  const foundDoc = doctors.find(doc => String(doc.id) === String(assignedDocId));
                  setForm(prev => ({ 
                    ...prev, 
                    patient_id: id, 
                    patient_name: p?.full_name || p?.name || '',
                    doctor_id: assignedDocId || prev.doctor_id,
                    doctor_name: foundDoc?.name || (String(assignedDocId) === String(user?.id) ? user?.name : '') || prev.doctor_name
                  }));
                }}
                onAddPatient={() => setShowNewPatient(true)}
                error={showValidation && !form.patient_id}
              />
            </div>

            <div className="space-y-2">
              <Label className="appointment-field-label">
                <Stethoscope />
                {t('appointments.doctor')} <span className="appointment-required">*</span>
              </Label>
              <Select 
                disabled={isDoctor}
                value={String(isDoctor && user?.id ? user.id : (form.doctor_id || ''))} 
                onValueChange={id => {
                  const d = doctors.find(doc => String(doc.id) === String(id));
                  setForm(prev => ({ ...prev, doctor_id: id, doctor_name: d?.name || '' }));
                  setBusyInfo(null);
                }}
              >
                <SelectTrigger className={`appointment-doctor-trigger font-bold text-sm transition-all ${
                  showValidation && !form.doctor_id ? 'border-red-500 ring-2 ring-red-100' : ''
                }`}>
                  {selectedDoctor || selectedDoctorName ? (
                    <span className="flex items-center gap-3 min-w-0 text-left">
                      <span className="w-10 h-10 rounded-full overflow-hidden bg-[#e8f7f8] text-[#0e7a8a] flex items-center justify-center text-xs font-extrabold shrink-0 border border-[#d5eef0]">
                        {selectedDoctorPhoto ? (
                          <img src={selectedDoctorPhoto} alt="" className="w-full h-full object-cover" />
                        ) : (
                          doctorInitials(selectedDoctorName) || <Stethoscope className="w-4 h-4" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-extrabold text-slate-900 truncate">{selectedDoctorName || t('appointments.doctor')}</span>
                        <span className="block text-[12px] font-medium text-slate-400 truncate">
                          {selectedDoctorMeta}{selectedDoctor && isDoctorOffOn(selectedDoctor, form.date) ? ` · ${t('appointments.doctorDayOff')}` : ''}
                        </span>
                      </span>
                    </span>
                  ) : (
                    <SelectValue placeholder={t('appointments.doctor')} />
                  )}
                </SelectTrigger>
                <SelectContent className="rounded-xl border-slate-100">
                  {doctors.map(d => (
                    <SelectItem key={String(d.id)} value={String(d.id)} className="rounded-lg font-bold">{displayDoctorName(d.name) || d.name}{isDoctorOffOn(d, form.date) ? ` · ${t('appointments.doctorDayOff')}` : ''}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-4" data-testid="appointment-schedule-card">
              <div className="space-y-2 min-w-0">
                <Label className="appointment-field-label">
                  <Calendar />
                  {t('appointments.date')} <span className="appointment-required">*</span>
                </Label>
                <div className="appointment-date-wrap">
                  <Calendar className="appointment-date-icon w-4 h-4" />
                  <ClinicDateField
                    value={form.date}
                    onChange={e => applyDate(e.target.value)}
                    className="appointment-date-field h-11 w-full font-bold text-sm"
                  />
                  <ChevronDown className="appointment-date-chevron w-4 h-4" />
                </div>
                <div className="flex items-stretch gap-2 min-w-0" data-testid="appointment-date-row">
                  {quickDateChips.map(chip => {
                    const active = normalizeToDateOnly(form.date) === chip.value;
                    return (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => applyDate(chip.value)}
                        className={`appointment-date-chip min-h-10 min-w-0 flex-1 px-2 py-1.5 rounded-full border text-[12px] leading-tight font-bold text-center whitespace-normal break-words inline-flex items-center justify-center gap-1.5 ${
                          active
                            ? 'is-active'
                            : 'bg-white border-slate-200 text-slate-500 hover:border-[#1499AD] hover:text-[#1499AD]'
                        }`}
                      >
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <Label className="appointment-field-label">
                    <Clock />
                    {t('appointments.time')} <span className="appointment-required">*</span>
                  </Label>
                  <span className="appointment-hint-pill">{t('appointments.manualTimeHint')}</span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="16:10"
                  aria-label={t('appointments.time')}
                  data-testid="appointment-manual-time"
                  data-minute-step="10"
                  value={form.time || ''}
                  onChange={(e) => applyManualTime(formatManualTimeTyping(e.target.value))}
                  onBlur={(e) => applyManualTime(e.target.value, { snap: true })}
                  className={`appointment-manual-time h-11 w-full border bg-white px-4 font-bold text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-[#1499AD]/30 ${
                    busyInfo?.isPast || (showValidation && !form.time) ? 'border-amber-300 ring-2 ring-amber-100' : 'border-slate-200'
                  }`}
                />
                {(busyInfo?.isPast || (form.date && form.time && shouldBlockPastAppointmentSave({
                  isEdit: !!appointment?.id,
                  date: form.date,
                  time: form.time,
                  originalDate: appointment?.date,
                  originalTime: appointment?.time,
                }))) && (
                  <div
                    className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[12px] font-bold"
                    data-testid="appointment-past-warning"
                    role="alert"
                  >
                    {pastTimeMessage(t)}
                  </div>
                )}
              </div>
            </div>

            {(() => {
              const selDoc = doctors.find((d) => String(d.id) === String(form.doctor_id));
              const hoursWarning = bookingTimeWarning(selDoc?.workingHours, form.date, form.time, { start: workStartHour, end: workEndHour, days: workDays });
              const dayOff = selDoc && isDoctorOffOn(selDoc, form.date);
              if (!hoursWarning && !dayOff) return null;
              const manager = isClinicManager(user);
              return (
                <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold" data-testid="schedule-warning">
                  {hoursWarning || t('remaining.appointments.doctorOffThisDay', { name: selDoc.name })}
                  {' '}
                  {manager
                    ? t('remaining.appointments.adminCanOverride')
                    : t('remaining.appointments.outsideScheduleBlocked')}
                </div>
              );
            })()}

            {/* Time Grid - clinic hour chips. Manual VAQT accepts 10-minute marks. */}
            {form.date && (
              <div className="space-y-2" data-testid="appointment-slots">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center gap-0.5"><div className="w-1.5 h-1.5 rounded-full bg-[#1499AD]" /><span className="text-[9px] font-bold text-slate-400 uppercase">{t('appointments.legendSelected')}</span></div>
                    <div className="flex items-center gap-0.5"><div className="w-1.5 h-1.5 rounded-full bg-rose-300" /><span className="text-[9px] font-bold text-slate-400 uppercase">{t('appointments.legendBusy')}</span></div>
                    <div className="flex items-center gap-0.5"><div className="w-1.5 h-1.5 rounded-full bg-slate-300" /><span className="text-[9px] font-bold text-slate-400 uppercase">{t('appointments.legendPast')}</span></div>
                    <div className="flex items-center gap-0.5"><div className="w-1.5 h-1.5 rounded-full bg-white border border-slate-300" /><span className="text-[9px] font-bold text-slate-400 uppercase">{t('appointments.legendAvailable')}</span></div>
                  </div>
                </div>

                {busyInfo && !busyInfo.isPast && (
                  <div className="mb-2 px-2.5 py-1.5 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl text-[10px] font-black tracking-wide flex items-center gap-1.5">
                    <span>⚠️ {busyInfo.message || t('appointments.timeBusy', { time: busyInfo.time, patient: busyInfo.patient_name })}</span>
                  </div>
                )}

                <div className="grid grid-cols-4 gap-2">
                  {timeSlots.map(slotTime => {
                    const slotStart = getEffectiveMinutes(slotTime);
                    const isSelected = form.time === slotTime;
                    const isPastSlot = isSlotPastForDate(slotTime, form.date);
                    const keepHistorical = appointment?.id
                      && normalizeToDateOnly(appointment.date) === normalizeToDateOnly(form.date)
                      && normalizeAppointmentTime(appointment.time) === slotTime;
                    const slotDoctor = doctors.find((d) => String(d.id) === String(form.doctor_id));
                    const offSchedule = scheduleSlotKind(slotDoctor?.workingHours, form.date, slotTime, { start: workStartHour, end: workEndHour, days: workDays }) !== 'ok';

                    // Band slotlar faqat tanlangan shifokor uchun hisoblanadi (shifokor tanlanmasa — hammasi bo'sh).
                    const busyAppt = form.doctor_id && appointmentsToUse?.find(a => {
                      if (a.id === appointment?.id) return false;
                      if (a.status === 'Cancelled') return false;
                      const aDateOnly = normalizeToDateOnly(a.date);
                      const fDateOnly = normalizeToDateOnly(form.date);
                      if (aDateOnly !== fDateOnly) return false;
                      if (!a.doctor_id || String(form.doctor_id) !== String(a.doctor_id)) return false;
                      const aStart = getEffectiveMinutes(a.time || '00:00');
                      const aEnd = aStart + (parseInt(a.duration) || 30);
                      return slotStart < aEnd && (slotStart + 30) > aStart;
                    });

                      const busyPatName = busyAppt 
                        ? (busyAppt.patient_name || patients.find(p => String(p.id) === String(busyAppt.patient_id))?.full_name || t('appointments.patientFallback')) 
                        : '';

                      return (
                        <button
                          key={slotTime}
                          type="button"
                          title={busyAppt ? `${t('appointments.legendBusy') || 'Band'}: ${busyPatName} (${busyAppt.service_name || t('appointments.defaultService') || 'Maslahat'})` : undefined}
                          onClick={() => {
                            if (isPastSlot && !keepHistorical) {
                              const msg = pastTimeMessage(t);
                              setBusyInfo({ time: slotTime, isPast: true, message: msg });
                              setError('');
                              return;
                            }
                            if (offSchedule && !isClinicManager(user)) {
                              const msg = bookingTimeWarning(slotDoctor?.workingHours, form.date, slotTime, { start: workStartHour, end: workEndHour, days: workDays });
                              toast.error(msg || 'Bu vaqt ish jadvalidan tashqarida');
                              setError(msg);
                              return;
                            }
                            if (offSchedule) setScheduleOverride(false);
                            if (busyAppt) {
                              const busyPatName = busyAppt.patient_name || patients.find(p => String(p.id) === String(busyAppt.patient_id))?.full_name || t('appointments.patientFallback');
                              
                              toast.warning(`${slotTime} - ${t('appointments.busy') || 'qabul band!'}`, {
                                description: `${t('appointments.patient')}: ${busyPatName} (${busyAppt.service_name || t('appointments.defaultService')})`,
                                duration: 5000,
                              });

                              setBusyInfo({
                                time: slotTime,
                                isPast: false,
                                patient_name: busyPatName
                              });
                            } else {
                              setForm(prev => ({ ...prev, time: slotTime }));
                              setBusyInfo(null);
                            }
                          }}
                          className={`appointment-time-slot compact-hit ${
                            isPastSlot && !keepHistorical
                                ? 'is-past cursor-pointer'
                                : offSchedule
                                ? 'is-off cursor-not-allowed'
                                : busyAppt
                                ? 'is-busy cursor-pointer'
                                : isSelected
                                  ? 'is-selected'
                                  : 'hover:border-[#1499AD] hover:text-[#1499AD]'
                          }`}
                        >
                          {slotTime}
                          {isSelected ? <Check className="w-3.5 h-3.5" /> : null}
                        </button>
                      );
                    })}
                </div>
                {timeSlots.filter((slotTime) => !isSlotPastForDate(slotTime, form.date)).length === 0 && (
                  <p className="mt-2 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-2">
                    {t('remaining.appointments.noSlotsToday')}
                  </p>
                )}
                {form.time && !timeSlots.includes(form.time) && (
                  <p className="mt-2 text-[11px] font-bold text-[#0f766e] bg-[#1499AD]/10 border border-[#1499AD]/20 rounded-xl px-2.5 py-2">
                    {t('remaining.appointments.selectedTimeLabel', { time: form.time })}
                  </p>
                )}
              </div>
            )}

            {/* Service Selection (multi) and Price. The list flows in the sheet scroll. */}
            <div className="space-y-3 min-w-0" data-testid="appointment-services-multi">
              <Label className="appointment-field-label">
                <Sparkles />
                {t('appointments.service')} ({t('appointments.multiService')})
              </Label>
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  type="search"
                  value={serviceQuery}
                  onChange={(e) => setServiceQuery(e.target.value)}
                  placeholder={t('appointments.searchServicePlaceholder')}
                  data-testid="appointment-service-search"
                  className="appointment-search-input w-full h-11 border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm font-semibold outline-none"
                />
              </div>
              {serviceView.categories.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setServiceCategory('')}
                    className={`appointment-cat-chip compact-hit min-h-0 h-9 px-3 rounded-full border text-[12px] font-bold inline-flex items-center gap-1.5 ${serviceCategory ? 'bg-white border-slate-200 text-slate-600' : 'is-active'}`}
                  >
                    {!serviceCategory ? <Check className="w-3.5 h-3.5" /> : null}
                    {t('appointments.allServices')}
                  </button>
                  {serviceView.categories.map((cat) => {
                    const CatIcon = serviceCategoryIcon(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setServiceCategory(cat)}
                        className={`appointment-cat-chip compact-hit min-h-0 h-9 max-w-full px-3 rounded-full border text-[12px] font-bold inline-flex items-center gap-1.5 ${serviceCategory === cat ? 'is-active' : 'bg-white border-slate-200 text-slate-600'}`}
                      >
                        <CatIcon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{cat}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="space-y-2 min-w-0">
                {serviceView.groups.length === 0 ? (
                  <p className="px-2 py-2 text-[12px] font-bold text-slate-400">{t('implants.wizard.noServiceMatch')}</p>
                ) : serviceView.groups.map(([cat, items]) => {
                  const CatIcon = serviceCategoryIcon(cat);
                  const collapsed = !serviceQuery && !!collapsedServiceCats[cat];
                  return (
                    <div key={cat} className="appointment-service-card">
                      <button
                        type="button"
                        className="appointment-service-card-head"
                        onClick={() => setCollapsedServiceCats((prev) => ({ ...prev, [cat]: !prev[cat] }))}
                      >
                        <span className="w-7 h-7 rounded-lg bg-white text-[#1499AD] flex items-center justify-center shrink-0 border border-[#d5eef0]">
                          <CatIcon className="w-3.5 h-3.5" />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-left">{cat}</span>
                        {collapsed ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronUp className="w-4 h-4 text-[#1499AD]" />}
                      </button>
                      {!collapsed && items.map((s) => {
                        const on = selectedServices.some((x) => String(x.id) === String(s.id));
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => toggleSelectedService(s)}
                            className="appointment-service-row compact-hit min-h-0"
                          >
                            <span className={`appointment-check ${on ? 'is-on' : ''}`}>
                              {on ? <Check className="w-3 h-3" /> : null}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-700">{s.name}</span>
                            <span className="shrink-0 tabular-nums text-[13px] font-extrabold text-[#0e7a8a]">{formatMoneyAmount(s.price)}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="appointment-field-label">{t('appointments.price')}</Label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={form.price === '' || form.price === 0 ? '' : formatMoneyAmount(form.price)}
                  onChange={e => {
                    const raw = e.target.value.replace(/\s/g, '').replace(/,/g, '').replace(/\./g, '').replace(/'/g, '');
                    if (raw === '') setForm(prev => ({ ...prev, price: 0 }));
                    else if (/^\d+$/.test(raw)) setForm(prev => ({ ...prev, price: Number(raw) }));
                  }}
                  onKeyDown={e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault(); }}
                  onWheel={e => e.target.blur()}
                  placeholder="0"
                  className="w-full h-11 rounded-2xl border border-slate-200 bg-[#f6fafb] px-3 text-xs font-bold outline-none"
                />
              </div>
              <div className="space-y-1">
                <Label className="appointment-field-label">{t('appointments.duration')} (min)</Label>
                <Select 
                  value={String(form.duration)} 
                  onValueChange={v => setForm(prev => ({ ...prev, duration: Number(v) }))}
                >
                  <SelectTrigger className="h-11 rounded-2xl border-slate-200 bg-[#f6fafb] font-bold text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-slate-100">
                    {durations.map(d => (
                      <SelectItem key={d} value={String(d)} className="rounded-lg font-bold">{d} min</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="appointment-field-label">{t('appointments.status')}</Label>
                <Select 
                  value={form.status} 
                  onValueChange={v => setForm(prev => ({ ...prev, status: v }))}
                >
                  <SelectTrigger className="h-11 rounded-2xl border-slate-200 bg-[#f6fafb] font-bold text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[220] rounded-xl border-slate-100">
                    {appointmentStatuses.map(s => (
                      <SelectItem key={s} value={s} className="rounded-lg font-bold">{appointmentStatusLabel(s, language)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Tooth Selection */}
            <div className="space-y-1">
              <div className="flex items-center justify-between ml-1">
                <Label className="appointment-field-label">
                  {t('appointments.toothNumber')}
                </Label>
                <button
                  type="button"
                  onClick={() => setShowToothPicker(!showToothPicker)}
                  className="text-[9px] font-black text-[#1499AD] hover:text-[#1499AD]/80 transition-colors uppercase tracking-widest bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1 shadow-sm hover:shadow active:scale-95"
                >
                  {showToothPicker ? t('appointments.closePicker') : t('appointments.visualSelect')}
                </button>
              </div>
              <Input
                placeholder={t('appointments.toothNumberPlaceholder')}
                value={form.tooth_number || ''}
                onChange={e => setForm(prev => ({ ...prev, tooth_number: e.target.value }))}
                className="h-11 rounded-2xl border-slate-200 bg-[#f6fafb] font-bold text-xs px-4"
              />
            </div>

            {/* Collapsible Tooth Picker Grid */}
            {showToothPicker && (
              <div className="p-4 bg-slate-50/50 border border-slate-100 rounded-3xl animate-in fade-in slide-in-from-top-2 duration-200 space-y-3">
                <div>
                  <div className="text-[8px] font-black uppercase tracking-[0.15em] text-slate-400 mb-1.5 text-center">
                    {t('remaining.appointments.upperRightLeft')}
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5">
                    {[18, 17, 16, 15, 14, 13, 12, 11].map(num => renderToothButton(num))}
                    {[21, 22, 23, 24, 25, 26, 27, 28].map(num => renderToothButton(num))}
                  </div>
                </div>
                <div className="h-px bg-slate-200/50 my-1" />
                <div>
                  <div className="text-[8px] font-black uppercase tracking-[0.15em] text-slate-400 mb-1.5 text-center">
                    {t('remaining.appointments.lowerLeftRight')}
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5">
                    {[38, 37, 36, 35, 34, 33, 32, 31].map(num => renderToothButton(num))}
                    {[41, 42, 43, 44, 45, 46, 47, 48].map(num => renderToothButton(num))}
                  </div>
                </div>
              </div>
            )}

            {/* Notes */}
            <div className="space-y-1">
              <Label className="appointment-field-label">{t('appointments.notes')}</Label>
              <Input
                placeholder={t('appointments.notes') + "..."}
                value={form.notes}
                onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))}
                className="h-11 rounded-2xl border-slate-200 bg-[#f6fafb] font-medium text-xs px-4"
              />
            </div>

            <div className="appointment-info-banner">
              <span className="appointment-info-banner-icon" aria-hidden="true">
                <Info className="w-3 h-3" />
              </span>
              <p>{t('appointments.verifyBeforeSave')}</p>
            </div>
          </div>

          <div className="appointment-sheet-summary px-4 sm:px-5 py-2 bg-white shrink-0" data-testid="appointment-service-summary">
            <div className="appointment-summary-bar">
              <span className="inline-flex items-center gap-2 min-w-0">
                <span className={`appointment-check ${selectedServices.length ? 'is-on' : ''}`}>
                  {selectedServices.length ? <Check className="w-3 h-3" /> : null}
                </span>
                <span className="truncate">{t('appointments.servicesSelected', { count: selectedServices.length })}</span>
              </span>
              <span className="shrink-0 tabular-nums">{t('appointments.servicesTotal', { amount: formatMoneyAmount(form.price) })}</span>
            </div>
            {selectedServices.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {selectedServices.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleSelectedService(s)}
                    className="compact-hit min-h-0 inline-flex max-w-full items-center gap-1 px-2 py-0.5 rounded-full bg-[#1499AD]/10 text-[#0e7a8a] text-[10px] font-black border border-[#1499AD]/20"
                  >
                    <span className="truncate">{s.name}</span>
                    <span className="opacity-60 shrink-0">×</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="appointment-sheet-footer px-4 sm:px-6 pt-2 pb-4 bg-white flex items-center justify-between gap-3 shrink-0 sm:rounded-b-[1.75rem]">
            <div className="flex items-center gap-2 min-w-0">
              {appointment && (
                <Button 
                  variant="destructive" 
                  size="sm" 
                  onClick={handleDelete}
                  className="h-10 rounded-full font-black text-[11px] px-3"
                >
                  {t('common.delete')}
                </Button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="appointment-cancel-btn"
              >
                <ChevronLeft className="w-4 h-4" />
                {t('common.cancel')}
              </button>
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !!conflict}
              className="appointment-save-btn"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('common.loading')}
                </>
              ) : conflict ? t('appointments.busy') : (
                <>
                  <Check className="w-4 h-4" />
                  {t('common.save')}
                </>
              )}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* New Patient Modal */}
      <PatientModal
        open={showNewPatient}
        onClose={() => setShowNewPatient(false)}
        patient={null}
        onSaved={handleNewPatientSaved}
      />

      <AlertDialog open={!!schedulePrompt} onOpenChange={(next) => { if (!next) setSchedulePrompt(''); }}>
        <AlertDialogContent className="max-w-md rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('remaining.appointments.outsideScheduleTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {schedulePrompt} {t('remaining.appointments.confirmOverrideAsAdmin')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setSchedulePrompt('');
                setScheduleOverride(true);
                handleSave(true);
              }}
            >
              {t('remaining.appointments.bookAnyway')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
