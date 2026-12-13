import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useTranslation } from '@/i18n/LanguageContext';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ClinicDateField } from '@/components/ui/ClinicDateField';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar, X, Loader2 } from 'lucide-react';
import PatientModal from '../patients/PatientModal';
import PatientSelect from '../patients/PatientSelect';
import { toast } from 'sonner';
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
import { appointmentStatusLabel } from '@/lib/appointmentStatus';
import { formatMoneyAmount } from '@/lib/utils';
import { filterAppointmentServices } from '@/lib/appointmentServiceFilter';
import './appointmentSheet.css';
const durations = [15, 30, 45, 60, 90, 120];
const appointmentStatuses = ['Scheduled', 'Waiting', 'In Progress', 'Completed', 'Cancelled', 'No-Show'];

const normalizeToDateOnly = (dateStr) => {
  if (!dateStr) return '';
  const clean = dateStr.split('T')[0];
  if (clean.includes('.')) {
    const [d, m, y] = clean.split('.');
    if (d.length === 4) return `${d}-${m}-${y}`; // already YYYY.MM.DD
    return `${y}-${m}-${d}`;
  }
  return clean;
};

const getEffectiveMinutes = (timeStr) => {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  // Hours from 00:00 to 06:59 belong to night / end of day clinic shift (mapped to 24:00 - 30:59)
  const effH = h < 7 ? h + 24 : h;
  return effH * 60 + (m || 0);
};

const APPOINTMENT_TIME_SLOTS = [
  ...Array.from({ length: 16 }, (_, i) => `${String(i + 8).padStart(2, '0')}:00`),
  '23:30',
  '00:00'
];

const TASHKENT_TZ = 'Asia/Tashkent';

/** Current wall-clock date/time in Asia/Tashkent (independent of the browser time zone). */
const tashkentNow = (now = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TASHKENT_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type)?.value || '00';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    hours: Number(get('hour')) % 24,
    minutes: Number(get('minute')),
  };
};

/** Today's YYYY-MM-DD in Asia/Tashkent (no toISOString UTC shift). */
const tashkentToday = (now = new Date()) => tashkentNow(now).date;

/** Pure calendar math on YYYY-MM-DD strings (UTC arithmetic only, so no time-zone drift). */
const addDaysStr = (dateStr, n) => {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(n || 0)));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
};

/** Weekday (0 = Sunday) of a YYYY-MM-DD string, or null when unparsable. */
const weekdayOfDateStr = (dateStr) => {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
};

const tashkentNowMinutes = (now = new Date()) => {
  const t = tashkentNow(now);
  return getEffectiveMinutes(`${String(t.hours).padStart(2, '0')}:${String(t.minutes).padStart(2, '0')}`);
};

const isSlotPastForDate = (slotTime, dateStr, now = new Date()) => {
  const selected = normalizeToDateOnly(dateStr);
  if (!selected) return false;
  const todayStr = tashkentToday(now);
  if (selected < todayStr) return true;
  if (selected > todayStr) return false;
  return getEffectiveMinutes(slotTime) <= tashkentNowMinutes(now);
};

/** Next usable grid slot for a date (today: first slot still in the future). */
const getNextReasonableSlot = (dateStr, now = new Date(), slots = APPOINTMENT_TIME_SLOTS) => {
  const todayStr = tashkentToday(now);
  const selected = normalizeToDateOnly(dateStr) || todayStr;
  if (selected < todayStr) return null;
  if (selected > todayStr) return slots[0];
  const nowMins = tashkentNowMinutes(now);
  const next = slots.find((sl) => getEffectiveMinutes(sl) > nowMins);
  return next || null;
};

/** YYYY-MM-DD for the DB `date` column (accepts dd.mm.yyyy / ISO strings). */
const toDbDate = (value) => normalizeToDateOnly(String(value || ''));

/** Build the exact payload sent to the Appointment table (clean types, no empty junk). */
const buildAppointmentPayload = (form) => {
  const payload = {
    ...form,
    date: toDbDate(form.date),
    time: String(form.time || '').slice(0, 5),
    duration: Number(form.duration) || 30,
    price: Number(form.price) || 0,
    status: form.status || 'Scheduled',
  };
  // appointments table has no plan_id column — link lives in notes [[plan_id:...]]
  delete payload.plan_id;
  Object.keys(payload).forEach((key) => {
    if (payload[key] === '' || payload[key] === undefined) delete payload[key];
  });
  return payload;
};

/**
 * Save a new appointment. The first attempt sends the full payload; if the server rejects it
 * (HTTP 400 - e.g. an optional column with a different type) we retry once with only the core
 * columns and keep the optional values inside the notes so nothing is lost.
 */
export const createAppointmentSafely = async (form) => {
  const payload = buildAppointmentPayload(form);
  try {
    return await base44.entities.Appointment.create(payload);
  } catch (firstError) {
    console.warn('Appointment.create failed, retrying with core columns only:', firstError);
    const { tooth_number, service_id, price, duration, plan_id, schedule_override, ...core } = payload;
    const extra = [
      tooth_number ? `Tish: ${tooth_number}` : '',
      service_id ? `Xizmat ID: ${service_id}` : '',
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
      return await base44.entities.Appointment.create(retryPayload);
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
    let greeting = 'Xayrli kun';
    if (hour < 11) greeting = '☀️ Xayrli tong';
    else if (hour > 18) greeting = '🌙 Xayrli kech';

    const morningMsg = `${greeting}, ${form.patient_name}! \n\n🦷 Ertangi qabulingizni oldindan rejalashtirib qo'ydik. Soat ${apptTime}da sizni kutib qolamiz. 👌`;
    const reminderMsg = `🔔 Eslatma: \nQabulingizga 2 soat vaqt qoldi. Soat ${apptTime}da uchrashuvimiz bor. ✅`;

    const base = {
      patient_id: form.patient_id,
      patient_name: form.patient_name,
      channel: 'telegram',
      status: 'scheduled',
      appointment_id: appointmentRecord.id,
    };
    await notificationEntity.create({ ...base, message: morningMsg, scheduled_at: morningDate.toISOString(), type: 'appointment_morning' });
    await notificationEntity.create({ ...base, message: reminderMsg, scheduled_at: reminderDate.toISOString(), type: 'appointment_2hr' });
  } catch (notifErr) {
    console.error('Xabarlarni rejalashtirishda xatolik:', notifErr);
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
  const { workStartHour, workEndHour } = useClinic();
  const timeSlots = useMemo(() => buildClinicTimeSlots(workStartHour, workEndHour), [workStartHour, workEndHour]);
  const { user, isDoctor } = useAuth();
  const [doctors, setDoctors] = useState([]);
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
  const [showNewPatient, setShowNewPatient] = useState(false);
  const [error, setError] = useState('');
  const [busyInfo, setBusyInfo] = useState(null);
  const [localAppointments, setLocalAppointments] = useState([]);
  const [showValidation, setShowValidation] = useState(false);
  const [showToothPicker, setShowToothPicker] = useState(false);
  const [serviceQuery, setServiceQuery] = useState('');
  const [serviceCategory, setServiceCategory] = useState('');
  const [schedulePrompt, setSchedulePrompt] = useState('');
  const [scheduleOverride, setScheduleOverride] = useState(false);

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
        const docs = allUsers.filter(u => u.role === 'doctor' || u.role === 'admin');
        setDoctors(docs);
      } catch (e) {
        console.error("Failed to fetch doctors:", e);
      }
    }
    if (open && !skipRemoteLoad) fetchDoctors();
  }, [open, skipRemoteLoad]);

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
        time: appointment.time || '',
        duration: appointment.duration || 30,
        service_id: appointment.service_id || '',
        service_name: appointment.service_name || '',
        price: appointment.price || 0,
        status: appointment.status || 'Scheduled',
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
      });
    } catch (error) {
      console.error('Failed to update patient financials:', error);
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
      appointment_id: appointmentId,
      notes: t('common.automatic') + `: ${debtCategory}`,
    });
  };

  /**
   * Handle form submission
   */
  const handleSave = async (eventOrForce) => {
    const forcedOverride = eventOrForce === true;
    // Reset error
    setError('');

    // Individual Validation checks
    if (!form.patient_id) {
      setShowValidation(true);
      const errMsg = "Iltimos, bemorni tanlang";
      setError(errMsg);
      toast.error(errMsg);
      return;
    }

    if (!form.doctor_id) {
      setShowValidation(true);
      const errMsg = "Iltimos, shifokorni tanlang";
      setError(errMsg);
      toast.error(errMsg);
      return;
    }

    if (!form.date) {
      setShowValidation(true);
      const errMsg = "Iltimos, uchrashuv sanasini kiriting";
      setError(errMsg);
      toast.error(errMsg);
      return;
    }

    if (!form.time) {
      setShowValidation(true);
      const errMsg = "Iltimos, uchrashuv vaqtini kiriting";
      setError(errMsg);
      toast.error(errMsg);
      return;
    }

    const selectedDoctor = doctors.find((doc) => String(doc.id) === String(form.doctor_id));
    const manager = isClinicManager(user);
    const clinicWindow = { start: workStartHour, end: workEndHour };
    const decision = canBookSlot({
      workingHours: selectedDoctor?.workingHours,
      date: form.date,
      time: form.time,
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

    const conflict = checkDoubleBooking();
    if (conflict) {
      setError(t('appointments.errors.conflict', { name: conflict.patient_name }));
      toast.error(t('appointments.errors.conflict', { name: conflict.patient_name }));
      return;
    }

    setSaving(true);
    
    try {
      if (appointment) {
        // Update existing appointment
        await base44.entities.Appointment.update(appointment.id, {
          ...form,
          schedule_override: decision.override ? true : undefined,
        });
        
        // Handle status change to Completed
        if (form.status === 'Completed' && appointment.status !== 'Completed') {
          await createDebtRecord(appointment.id);
          await updatePatientFinancials(form.patient_id, form.date);
        }
      } else {
        // Create treatment plan from selected services (same logic as Tezkor / NewPatientFlow).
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
          schedule_override: decision.override ? true : undefined,
          plan_id: planId || undefined,
          notes: withPlanIdInNotes(form.notes, planId),
          service_name: form.service_name || planServices.map((s) => s.service_name || s.name).filter(Boolean).join(', '),
          price: Number(form.price) || planServices.reduce((s, x) => s + (Number(x.price) || 0), 0),
        };

        // Create new appointment
        const res = await createAppointmentSafely(payloadForm);

        // Eslatma xabarlarini rejalashtirish: hech qachon saqlashni to'smasligi kerak.
        await scheduleAppointmentNotifications(res, payloadForm);

        // Handle case where new appointment is created as Completed
        // (plan debt already created above — skip duplicate debt when plan exists)
        if (form.status === 'Completed' && !planId) {
          await createDebtRecord(res.id);
          await updatePatientFinancials(form.patient_id, form.date);
        }
      }
      
      onSaved();
      onClose();
    } catch (error) {
      const detail = String(error?.message || '').replace(/^Supabase DB Error \(\w+\):\s*/, '').slice(0, 140);
      setError(detail ? `${t('common.errorSave')} (${detail})` : t('common.errorSave'));
      console.error('Save error:', error);
    } finally {
      setSaving(false);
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

  /**
   * Handle new patient creation callback
   */
  const handleNewPatientSaved = (newPat) => {
    if (newPat && newPat.id) {
      setForm(prev => ({ 
        ...prev, 
        patient_id: newPat.id, 
        patient_name: newPat.full_name 
      }));
    }
    onSaved(); // Refresh lists in parent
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
      const isPast = isSlotPastForDate(prevTime, nextDate);
      const isBusy = !isPast && !!findConflictAt(prevTime, nextDate, form.doctor_id, form.duration);
      if (isPast || isBusy) {
        nextTime = '';
        hint = { time: prevTime, isPast: true, message: "Tanlangan vaqt band/o'tgan — boshqa vaqtni tanlang" };
      }
    }
    setForm(prev => ({ ...prev, date: nextDate, time: nextTime }));
    setBusyInfo(hint);
  };

  const todayStr = tashkentToday();
  const quickDateChips = [
    { label: 'Bugun', value: todayStr },
    { label: 'Ertaga', value: addDaysStr(todayStr, 1) },
    { label: 'Indinga', value: addDaysStr(todayStr, 2) },
  ];
  const serviceView = useMemo(
    () => filterAppointmentServices(services, { query: serviceQuery, category: serviceCategory }),
    [services, serviceQuery, serviceCategory],
  );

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
      <Dialog open={open && !showNewPatient} onOpenChange={onClose}>
        <DialogContent className="appointment-sheet dialog-shell-fluid w-[95vw] sm:max-w-lg max-h-[min(90vh,calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-1.25rem))] p-0 rounded-[2.5rem] border-0 shadow-2xl bg-white flex flex-col overflow-hidden !gap-0">
          
          {/* Header */}
          <div className="bg-gradient-to-r from-emerald-500 via-emerald-600 to-teal-600 px-6 py-4 flex items-center justify-between shrink-0 rounded-t-[2.5rem]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-white backdrop-blur-sm shadow-sm">
                <Calendar className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <DialogTitle className="text-base font-black text-white uppercase tracking-tight">
                  {appointment ? t('appointments.editAppointment') : t('appointments.addNew')}
                </DialogTitle>
                <p className="text-[9px] font-bold text-white/80 uppercase tracking-widest mt-0.5">{t('appointments.infoTitle') || "Uchrashuv ma'lumotlari"}</p>
              </div>
            </div>
            <button 
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center backdrop-blur-sm transition-all active:scale-95"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
          
          {/* Scrollable form body. Header and footer stay fixed; patient scrolls with the fields. */}
          <div className="appointment-sheet-body px-4 sm:px-5 pt-4 pb-4 space-y-3 flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar">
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
            <div className="space-y-1 min-w-0">
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                {t('appointments.patient')} <span className="text-red-500 font-black ml-0.5">*</span>
              </Label>
              <PatientSelect 
                patients={patients}
                value={form.patient_id}
                initialName={form.patient_name}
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

            {/* Doctor + date, then chips and time on one row */}
            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                  {t('appointments.doctor')} <span className="text-red-500 font-black ml-0.5">*</span>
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
                  <SelectTrigger className={`h-10 rounded-xl border-slate-100 bg-slate-50 font-bold text-xs transition-all ${
                    showValidation && !form.doctor_id ? 'border-red-500 ring-2 ring-red-100' : ''
                  }`}>
                    <SelectValue placeholder={t('appointments.doctor')} />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-slate-100">
                    {doctors.map(d => (
                      <SelectItem key={String(d.id)} value={String(d.id)} className="rounded-lg font-bold">{d.name}{isDoctorOffOn(d, form.date) ? ' · dam' : ''}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 min-w-0">
                <div className="space-y-1 min-w-0">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                    {t('appointments.date')} *
                  </Label>
                  <ClinicDateField
                    value={form.date}
                    onChange={e => applyDate(e.target.value)}
                    className="h-9 w-full max-w-[11rem] rounded-xl border-slate-100 bg-slate-50 px-2.5 font-bold text-xs"
                  />
                </div>
                <div className="flex items-end gap-1 min-w-0" data-testid="appointment-date-row">
                <div className="flex min-w-0 flex-1 items-center gap-1">
                  {quickDateChips.map(chip => {
                    const active = normalizeToDateOnly(form.date) === chip.value;
                    return (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => applyDate(chip.value)}
                        className={`h-9 min-w-0 flex-1 px-1 rounded-xl border text-[10px] font-black uppercase whitespace-nowrap overflow-hidden text-ellipsis transition-all active:scale-95 ${
                          active
                            ? 'bg-[#1499AD] border-[#1499AD] text-white shadow-sm'
                            : 'bg-white border-slate-100 text-slate-500 hover:border-[#1499AD] hover:text-[#1499AD]'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-1 shrink-0">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">
                    {t('appointments.time')} *
                  </Label>
                  <select
                    aria-label={t('appointments.time')}
                    value={form.time || ''}
                    onChange={e => {
                      const nextTime = e.target.value;
                      if (form.date && nextTime && isSlotPastForDate(nextTime, form.date)) {
                        const msg = language === 'ru' ? 'Время уже прошло' : language === 'en' ? 'Time has passed' : "Ushbu vaqt o'tib ketgan";
                        toast.warning(msg);
                        const bumped = getNextReasonableSlot(form.date, new Date(), timeSlots) || '';
                        setForm(prev => ({ ...prev, time: bumped }));
                        setBusyInfo({ time: nextTime, isPast: true, message: msg });
                        return;
                      }
                      setForm(prev => ({ ...prev, time: nextTime }));
                      setBusyInfo(null);
                    }}
                    className="h-9 w-[5.25rem] max-w-[5.25rem] rounded-xl border border-slate-100 bg-slate-50 px-1.5 font-bold text-xs"
                  >
                    <option value="">—</option>
                    {timeSlots.map((slot) => <option key={slot} value={slot}>{slot}</option>)}
                  </select>
                </div>
              </div>
            </div>
            </div>

            {(() => {
              const selDoc = doctors.find((d) => String(d.id) === String(form.doctor_id));
              const hoursWarning = bookingTimeWarning(selDoc?.workingHours, form.date, form.time, { start: workStartHour, end: workEndHour });
              const dayOff = selDoc && isDoctorOffOn(selDoc, form.date);
              if (!hoursWarning && !dayOff) return null;
              const manager = isClinicManager(user);
              return (
                <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold" data-testid="schedule-warning">
                  {hoursWarning || `${selDoc.name} bu kuni dam oladi.`}
                  {' '}
                  {manager
                    ? 'Administrator tasdiqlasa, bu vaqtga yozish mumkin.'
                    : 'Bu vaqt ish jadvalidan tashqarida — yozib bo‘lmaydi.'}
                </div>
              );
            })()}

            {/* Time Grid - only full hours */}
            {form.date && (
              <div className="bg-slate-50/50 p-2 rounded-xl border border-slate-100" data-testid="appointment-slots">
                <div className="flex items-center justify-between gap-2 mb-1.5 min-w-0">
                  <Label className="text-[9px] font-black uppercase tracking-widest text-slate-400 shrink-0">
                    {t('appointments.timeGrid') || 'Bo\'sh vaqtlar'}
                  </Label>
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap justify-end">
                    <div className="flex items-center gap-0.5"><div className="w-1.5 h-1.5 rounded-full bg-[#1499AD]" /><span className="text-[9px] font-bold text-slate-400 uppercase">{t('appointments.legendSelected') || 'Tanlangan'}</span></div>
                    <div className="flex items-center gap-0.5"><div className="w-1.5 h-1.5 rounded-full bg-rose-300" /><span className="text-[9px] font-bold text-slate-400 uppercase">{t('appointments.legendBusy') || 'Band'}</span></div>
                    <div className="flex items-center gap-0.5"><div className="w-1.5 h-1.5 rounded-full bg-slate-300" /><span className="text-[9px] font-bold text-slate-400 uppercase">{t('appointments.legendAvailable') || "Bo'sh"}</span></div>
                  </div>
                </div>

                {busyInfo && (
                  <div className={`mb-2 px-2.5 py-1.5 ${busyInfo.isPast ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-rose-50 border-rose-100 text-rose-600'} rounded-xl text-[9px] font-black uppercase tracking-wide flex items-center gap-1.5`}>
                    <span>{busyInfo.isPast ? '⏳' : '⚠️'} {busyInfo.message || (t('appointments.timeBusy', { time: busyInfo.time, patient: busyInfo.patient_name }) || `${busyInfo.time} da band: ${busyInfo.patient_name}`)}</span>
                  </div>
                )}

                <div className="grid grid-cols-4 sm:grid-cols-6 gap-1">
                  {timeSlots.filter((slotTime) => {
                    // New bookings: hide past slots for today. Editing: keep current time visible.
                    if (appointment?.id && form.time === slotTime) return true;
                    return !isSlotPastForDate(slotTime, form.date);
                  }).map(slotTime => {
                    const slotStart = getEffectiveMinutes(slotTime);
                    const isSelected = form.time === slotTime;
                    const slotDoctor = doctors.find((d) => String(d.id) === String(form.doctor_id));
                    const offSchedule = scheduleSlotKind(slotDoctor?.workingHours, form.date, slotTime, { start: workStartHour, end: workEndHour }) !== 'ok';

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
                        ? (busyAppt.patient_name || patients.find(p => String(p.id) === String(busyAppt.patient_id))?.full_name || 'Bemor') 
                        : '';

                      return (
                        <button
                          key={slotTime}
                          type="button"
                          title={busyAppt ? `${t('appointments.legendBusy') || 'Band'}: ${busyPatName} (${busyAppt.service_name || t('appointments.defaultService') || 'Maslahat'})` : undefined}
                          onClick={() => {
                            if (offSchedule && !isClinicManager(user)) {
                              const msg = bookingTimeWarning(slotDoctor?.workingHours, form.date, slotTime, { start: workStartHour, end: workEndHour });
                              toast.error(msg || 'Bu vaqt ish jadvalidan tashqarida');
                              setError(msg);
                              return;
                            }
                            if (offSchedule) setScheduleOverride(false);
                            if (busyAppt) {
                              const busyPatName = busyAppt.patient_name || patients.find(p => String(p.id) === String(busyAppt.patient_id))?.full_name || 'Bemor';
                              
                              toast.warning(`${slotTime} - ${t('appointments.busy') || 'qabul band!'}`, {
                                description: `${t('appointments.patient') || 'Bemor'}: ${busyPatName} (${busyAppt.service_name || t('appointments.defaultService') || 'Maslahat'})`,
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
                          className={`compact-hit py-1 rounded-lg text-[10px] font-black transition-all border min-h-0 ${
                            offSchedule
                                ? 'bg-slate-200 border-slate-200 text-slate-400 cursor-not-allowed'
                                : busyAppt
                                ? 'bg-rose-50 border-rose-100 text-rose-500 hover:bg-rose-100/50 hover:border-rose-300 active:scale-95 cursor-pointer shadow-sm shadow-rose-100'
                                : isSelected
                                  ? 'bg-[#1499AD] border-[#1499AD] text-white shadow-md'
                                  : 'bg-white border-slate-100 text-slate-600 hover:border-[#1499AD] hover:text-[#1499AD] active:scale-95'
                          }`}
                        >
                          {slotTime}
                        </button>
                      );
                    })}
                </div>
                {timeSlots.filter((slotTime) => (appointment?.id && form.time === slotTime) || !isSlotPastForDate(slotTime, form.date)).length === 0 && (
                  <p className="mt-2 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-2">
                    {language === 'ru' ? 'На сегодня свободных слотов не осталось — выберите другую дату' : language === 'en' ? 'No future slots left today — pick another date' : "Bugun bo'sh vaqt qolmadi — boshqa sanani tanlang"}
                  </p>
                )}
              </div>
            )}

            {/* Service Selection (multi) and Price. The list flows in the sheet scroll. */}
            <div className="space-y-2 min-w-0" data-testid="appointment-services-multi">
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('appointments.service')} (bir nechta)</Label>
              <input
                type="search"
                value={serviceQuery}
                onChange={(e) => setServiceQuery(e.target.value)}
                placeholder="Xizmat qidirish"
                data-testid="appointment-service-search"
                className="w-full h-9 rounded-xl border border-slate-100 bg-slate-50 px-3 text-xs font-bold outline-none"
              />
              {serviceView.categories.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setServiceCategory('')}
                    className={`compact-hit min-h-0 h-7 px-2 rounded-full border text-[10px] font-black ${serviceCategory ? 'bg-white border-slate-200 text-slate-500' : 'bg-[#1499AD] border-[#1499AD] text-white'}`}
                  >
                    Barchasi
                  </button>
                  {serviceView.categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setServiceCategory(cat)}
                      className={`compact-hit min-h-0 h-7 max-w-full px-2 rounded-full border text-[10px] font-black truncate ${serviceCategory === cat ? 'bg-[#1499AD] border-[#1499AD] text-white' : 'bg-white border-slate-200 text-slate-500'}`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-2 space-y-1 min-w-0">
                {serviceView.groups.length === 0 ? (
                  <p className="px-2 py-2 text-[11px] font-bold text-slate-400">Xizmat topilmadi</p>
                ) : serviceView.groups.map(([cat, items]) => (
                  <div key={cat}>
                    <div className="px-2 py-1 text-[9px] font-black text-slate-400 uppercase tracking-widest">{cat}</div>
                    {items.map((s) => {
                      const on = selectedServices.some((x) => String(x.id) === String(s.id));
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => toggleSelectedService(s)}
                          className={`compact-hit min-h-0 w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs font-bold transition-colors ${on ? 'bg-[#1499AD] text-white' : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-100'}`}
                        >
                          <span className="truncate">{s.name}</span>
                          <span className={`shrink-0 tabular-nums ${on ? 'text-white/90' : 'text-slate-400'}`}>{formatMoneyAmount(s.price)}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1 space-y-1">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('appointments.price')}</Label>
                  <div className="relative">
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
                      className="w-full h-10 rounded-xl border border-slate-100 bg-slate-50 px-3 text-xs font-bold outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Duration and Status */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('appointments.duration')} (min)</Label>
                <Select 
                  value={String(form.duration)} 
                  onValueChange={v => setForm(prev => ({ ...prev, duration: Number(v) }))}
                >
                  <SelectTrigger className="h-10 rounded-xl border-slate-100 bg-slate-50 font-bold text-xs">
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
                <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('appointments.status')}</Label>
                <Select 
                  value={form.status} 
                  onValueChange={v => setForm(prev => ({ ...prev, status: v }))}
                >
                  <SelectTrigger className="h-10 rounded-xl border-slate-100 bg-slate-50 font-bold text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-slate-100">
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
                <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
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
                className="h-10 rounded-xl border-slate-100 bg-slate-50 font-bold text-xs px-4"
              />
            </div>

            {/* Collapsible Tooth Picker Grid */}
            {showToothPicker && (
              <div className="p-4 bg-slate-50/50 border border-slate-100 rounded-3xl animate-in fade-in slide-in-from-top-2 duration-200 space-y-3">
                <div>
                  <div className="text-[8px] font-black uppercase tracking-[0.15em] text-slate-400 mb-1.5 text-center">
                    Tepada o'ng / chap (18-28)
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5">
                    {[18, 17, 16, 15, 14, 13, 12, 11].map(num => renderToothButton(num))}
                    {[21, 22, 23, 24, 25, 26, 27, 28].map(num => renderToothButton(num))}
                  </div>
                </div>
                <div className="h-px bg-slate-200/50 my-1" />
                <div>
                  <div className="text-[8px] font-black uppercase tracking-[0.15em] text-slate-400 mb-1.5 text-center">
                    Pastda chap / o‘ng (38-48)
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
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('appointments.notes')}</Label>
              <Input
                placeholder={t('appointments.notes') + "..."}
                value={form.notes}
                onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))}
                className="h-10 rounded-xl border-slate-100 bg-slate-50 font-medium text-xs px-4"
              />
            </div>
          </div>

          <div className="appointment-sheet-summary px-4 sm:px-5 py-2 bg-white border-t border-slate-100 shrink-0" data-testid="appointment-service-summary">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 truncate">Tanlangan</span>
              <span className="text-[10px] font-black text-slate-500 shrink-0 tabular-nums">{selectedServices.length} ta · {formatMoneyAmount(form.price)} {t('common.currency')}</span>
            </div>
            {selectedServices.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {selectedServices.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleSelectedService(s)}
                    className="compact-hit min-h-0 inline-flex max-w-full items-center gap-1 px-2 py-0.5 rounded-full bg-[#1499AD]/10 text-[#0f766e] text-[10px] font-black border border-[#1499AD]/20"
                  >
                    <span className="truncate">{s.name}</span>
                    <span className="opacity-60 shrink-0">×</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="appointment-sheet-footer px-4 sm:px-6 pt-3 pb-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between shrink-0 sm:rounded-b-[2.5rem]">
            <div>
              {appointment && (
                <Button 
                  variant="destructive" 
                  size="sm" 
                  onClick={handleDelete}
                  className="h-10 rounded-xl font-black uppercase text-[10px] tracking-wider px-4"
                >
                  {t('common.delete')}
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button 
                variant="ghost" 
                onClick={onClose}
                className="h-10 rounded-xl font-black uppercase text-[10px] tracking-wider text-slate-400 hover:bg-slate-100/50 px-4"
              >
                {t('common.cancel')}
              </Button>
              <Button 
                onClick={handleSave} 
                disabled={saving || !!conflict} 
                className={`h-10 px-6 rounded-xl font-black uppercase text-xs tracking-wider border-none relative overflow-hidden shadow-md ${
                  conflict 
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed shadow-none' 
                    : 'bg-slate-950 hover:bg-slate-900 text-white'
                }`}
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    {t('common.loading')}
                  </>
                ) : conflict ? t('appointments.busy') : t('common.save')}
              </Button>
            </div>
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
            <AlertDialogTitle>Ish jadvalidan tashqari</AlertDialogTitle>
            <AlertDialogDescription>
              {schedulePrompt} Administrator sifatida baribir yozishni tasdiqlaysizmi?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Bekor</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setSchedulePrompt('');
                setScheduleOverride(true);
                handleSave(true);
              }}
            >
              Baribir yozish
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
