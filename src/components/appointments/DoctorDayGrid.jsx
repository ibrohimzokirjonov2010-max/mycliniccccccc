import { useMemo, useRef, useState, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useBackClose } from '@/hooks/useBackClose';
import { useNavigate } from 'react-router-dom';
import { Clock, Wallet, X, ChevronRight, Phone, Calendar, Stethoscope, CreditCard, FileText, History, Receipt, Edit3, UserCircle, Camera } from 'lucide-react';
import { cn, formatDateWithWeekday } from '@/lib/utils';
import { useTranslation } from '@/i18n/LanguageContext';
import { translate } from '@/i18n/translate';
import { base44 } from '@/api/base44Client';
import { serverAccessToken } from '@/api/supabaseClient';
import { compressImage } from '@/utils/imageUpload';
import { toast } from 'sonner';
import AppointmentConfirmationBadge from './AppointmentConfirmationBadge';
import { APPOINTMENT_STATUS_CARD_CLASS, QUICK_STATUS_ACTIONS, appointmentStatusLabel, normalizeAppointmentStatus } from '@/lib/appointmentStatus';
import { buildClinicTimeSlots } from '@/lib/clinicHours';
import { HOUR_ROW_PX, hourLabels, isCompactDayCard, layoutDayCards, minutesOf, nowBadgeTop } from '@/lib/dayGridLayout';
import { doctorGridHours, doctorsVisibleOnSchedule, scheduleSlotKind, slotsForDoctors } from '@/lib/bookingHours';
import { appointmentWall } from '@/lib/appointmentWall';
import { addDaysKey, tashkentToday } from '@/lib/clinicTime';
import { isTestName } from '@/lib/testRecords';
import { appointmentNoteDisplay } from '@/lib/appointmentNotes';
import { messagingUrl } from '@/lib/messagingBackend';
import { useClinic } from '@/lib/ClinicContext';


/**
 * Test eslatma yuboruvchi hook.
 */
function useTestReminder() {
  const [loadingId, setLoadingId] = useState(null);

  const sendTest = useCallback(async (appointment, e) => {
    e.stopPropagation();
    const id = String((appointment)._id || (appointment).id || '');
    if (!id || loadingId) return;

    setLoadingId(id);
    try {
      const backendUrl = messagingUrl('', {
        backendUrl: import.meta.env.VITE_BACKEND_URL || '',
        hostname: window.location.hostname,
      }).replace(/\/$/, '');
      const token = await serverAccessToken();
      const res = await fetch(`${backendUrl}/notifications/test-send-now`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ appointmentId: id, type: 'confirmation' }),
      });
      const data = await res.json().catch(() => ({}));

      if (data.success) {
        const evt = new CustomEvent('test-reminder-sent', { detail: { ok: true, name: data.patient_name || appointment.patient_name } });
        window.dispatchEvent(evt);
      } else {
        const evt = new CustomEvent('test-reminder-sent', { detail: { ok: false, msg: data.message || translate('common.error') } });
        window.dispatchEvent(evt);
      }
    } catch (err) {
      const evt = new CustomEvent('test-reminder-sent', { detail: { ok: false, msg: translate('remaining.appointments.serverConnectError') } });
      window.dispatchEvent(evt);
    } finally {
      setLoadingId(null);
    }
  }, [loadingId]);

  return { sendTest, loadingId };
}

// Static base slots to build from (08:00 – 23:00, 23:30, 00:00)
const tashkentHM = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
const tashkentDateKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
const doctorInitials = (name) => {
  const words = String(name || '').split(/[\s.]+/).filter(Boolean);
  return (words.slice(0, 2).map((w) => w[0]).join('') || String(name || '?').charAt(0)).toUpperCase();
};


export const getClinicTimeWeight = (timeStr) => {
  const [h, m] = (timeStr || '00:00').split(':').map(Number);
  // Hours 00:00 to 06:59 belong to night / end of day shift
  const effH = h < 7 ? h + 24 : h;
  return effH * 60 + m;
};

const statusColors = APPOINTMENT_STATUS_CARD_CLASS;

const statusBadgeColors = {
  Scheduled: 'bg-blue-100 text-blue-700',
  Waiting: 'bg-amber-100 text-amber-700',
  'In Progress': 'bg-cyan-100 text-cyan-700',
  Completed: 'bg-emerald-100 text-emerald-700',
  Cancelled: 'bg-rose-100 text-rose-700',
  'No-Show': 'bg-slate-100 text-slate-500',
};

const DOCTOR_PALETTES = [
  { id: 'sky', primary: '#0284c7', bg: 'bg-sky-50/20', headerBg: 'bg-sky-50/60', badgeBg: 'bg-sky-500 text-white', ring: 'ring-sky-400', lightBorder: 'border-sky-200' },
  { id: 'teal', primary: '#0d9488', bg: 'bg-teal-50/20', headerBg: 'bg-teal-50/60', badgeBg: 'bg-teal-500 text-white', ring: 'ring-teal-400', lightBorder: 'border-teal-200' },
  { id: 'indigo', primary: '#6366f1', bg: 'bg-indigo-50/20', headerBg: 'bg-indigo-50/60', badgeBg: 'bg-indigo-500 text-white', ring: 'ring-indigo-400', lightBorder: 'border-indigo-200' },
  { id: 'purple', primary: '#8b5cf6', bg: 'bg-purple-50/20', headerBg: 'bg-purple-50/60', badgeBg: 'bg-purple-500 text-white', ring: 'ring-purple-400', lightBorder: 'border-purple-200' },
  { id: 'emerald', primary: '#059669', bg: 'bg-emerald-50/20', headerBg: 'bg-emerald-50/60', badgeBg: 'bg-emerald-500 text-white', ring: 'ring-emerald-400', lightBorder: 'border-emerald-200' },
  { id: 'amber', primary: '#d97706', bg: 'bg-amber-50/20', headerBg: 'bg-amber-50/60', badgeBg: 'bg-amber-500 text-white', ring: 'ring-amber-400', lightBorder: 'border-amber-200' },
  { id: 'rose', primary: '#e11d48', bg: 'bg-rose-50/20', headerBg: 'bg-rose-50/60', badgeBg: 'bg-rose-500 text-white', ring: 'ring-rose-400', lightBorder: 'border-rose-200' },
  { id: 'cyan', primary: '#0891b2', bg: 'bg-cyan-50/20', headerBg: 'bg-cyan-50/60', badgeBg: 'bg-cyan-500 text-white', ring: 'ring-cyan-400', lightBorder: 'border-cyan-200' },
];

/* ═══════════════════════════════════════════════════
   QUICK VIEW POPUP — cliniccards.com uslubi
   ═══════════════════════════════════════════════════ */
export function AppointmentQuickView({ appointment, onClose, onEdit, rect }) {
  const { t, language } = useTranslation();
  // Brauzer "Orqaga" tugmasi avval tezkor ko'rish oynasini yopadi
  useBackClose(true, onClose);
  const popupRef = useRef(null);
  const navigate = useNavigate();
  const [placement, setPlacement] = useState('bottom');
  const [top, setTop] = useState(0);
  const [left, setLeft] = useState(0);
  const [arrowLeft, setArrowLeft] = useState(24);

  const goToProfile = () => {
    if (appointment?.patient_id) {
      onClose();
      navigate(`/patients/${appointment.patient_id}`, { state: { from: '/appointments', fromName: t('navigation.appointments') } });
    }
  };

  const goToPayments = () => {
    if (appointment?.patient_id) {
      onClose();
      navigate(`/patients/${appointment.patient_id}?tab=payments`, { state: { from: '/appointments', fromName: t('navigation.appointments') } });
    } else {
      onClose();
      navigate(`/payments`);
    }
  };

  const goToAppointments = () => {
    if (appointment?.patient_id) {
      onClose();
      navigate(`/patients/${appointment.patient_id}?tab=appointments`, { state: { from: '/appointments', fromName: t('navigation.appointments') } });
    } else {
      onClose();
      navigate(`/appointments`);
    }
  };

  const goToTreatmentPlans = () => {
    if (appointment?.patient_id) {
      onClose();
      navigate(`/patients/${appointment.patient_id}?tab=treatments`, { state: { from: '/appointments', fromName: t('navigation.appointments') } });
    } else {
      onClose();
      navigate(`/treatment-plans`);
    }
  };

  const goToHistory = () => {
    if (appointment?.patient_id) {
      onClose();
      navigate(`/patients/${appointment.patient_id}?tab=info`, { state: { from: '/appointments', fromName: t('navigation.appointments') } });
    }
  };

  useEffect(() => {
    if (!rect) return;
    const popupHeight = 360;
    const popupWidth = 320;
    const spaceBelow = window.innerHeight - rect.bottom;
    const preferTop = spaceBelow < popupHeight && rect.top > popupHeight;

    let calculatedTop = 0;
    if (preferTop) {
      setPlacement('top');
      calculatedTop = rect.top - popupHeight - 8;
    } else {
      setPlacement('bottom');
      calculatedTop = rect.bottom + 8;
    }
    calculatedTop = Math.max(10, Math.min(calculatedTop, window.innerHeight - popupHeight - 10));

    // Align popup horizontally relative to the center of the clicked slot
    const cardCenter = rect.left + rect.width / 2;
    let calculatedLeft = cardCenter - popupWidth / 2;

    // Clamp left/right bounds so popup stays on screen
    calculatedLeft = Math.min(calculatedLeft, window.innerWidth - popupWidth - 20);
    calculatedLeft = Math.max(20, calculatedLeft);

    // Align arrow to point directly to the horizontal center of the card
    let calculatedArrowLeft = cardCenter - calculatedLeft;
    // Restrict within popup boundaries (avoid rounded corners)
    calculatedArrowLeft = Math.max(20, Math.min(calculatedArrowLeft, popupWidth - 20));

    setTop(calculatedTop);
    setLeft(calculatedLeft);
    setArrowLeft(calculatedArrowLeft);
  }, [rect]);

  useEffect(() => {
    const handleClick = (e) => {
      if (popupRef.current && !popupRef.current.contains(e.target)) {
        onClose();
      }
    };
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    setTimeout(() => document.addEventListener('mousedown', handleClick), 50);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  if (!appointment) return null;

  const a = appointment;
  const initials = (a.patient_name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const [currentPhoto, setCurrentPhoto] = useState(
    a.patient_photo || a.photo_url || a.photo || a.avatar_url || a.avatar || a.image || ''
  );

  useEffect(() => {
    let photo = a.patient_photo || a.photo_url || a.photo || a.avatar_url || a.avatar || a.image || '';
    if (photo) {
      setCurrentPhoto(photo);
      return;
    }
    
    // Asynchronous fallback lookup by patient_id or patient_name
    if (a.patient_id) {
      (base44.entities.Patient.get ? base44.entities.Patient.get(a.patient_id) : base44.entities.Patient.filter({ id: a.patient_id }).then(res => res[0]))
        .then(p => {
          const pPhoto = p?.photo_url || p?.photo || p?.avatar_url || p?.avatar || p?.image_url || p?.image;
          if (pPhoto) setCurrentPhoto(pPhoto);
        })
        .catch(() => {});
    } else if (a.patient_name) {
      base44.entities.Patient.list('full_name', 100)
        .then(pats => {
          const found = (pats || []).find(p => 
            (p.full_name && p.full_name.toLowerCase().trim() === a.patient_name.toLowerCase().trim()) ||
            (p.name && p.name.toLowerCase().trim() === a.patient_name.toLowerCase().trim())
          );
          const pPhoto = found?.photo_url || found?.photo || found?.avatar_url || found?.avatar;
          if (pPhoto) setCurrentPhoto(pPhoto);
        })
        .catch(() => {});
    }
  }, [a.patient_photo, a.photo_url, a.photo, a.avatar_url, a.patient_id, a.patient_name]);

  const handleQuickPatientPhotoUpload = async (e) => {
    e.stopPropagation();
    const file = e.target.files?.[0];
    if (!file || !a.patient_id) return;
    try {
      toast.loading(t('remaining.appointments.patientPhotoUploading'), { id: "quick-patient-photo" });
      const compressed = await compressImage(file, { maxWidth: 500, maxHeight: 500, quality: 0.8 });
      await base44.entities.Patient.update(a.patient_id, { photo_url: compressed, photo: compressed }, { silent: true });
      setCurrentPhoto(compressed);
      a.patient_photo = compressed;
      a.photo_url = compressed;
      toast.success(t('remaining.appointments.patientPhotoSaved'), { id: "quick-patient-photo" });
    } catch (err) {
      console.error("Failed to upload quick patient photo:", err);
      toast.error(t('settings.photoUploadError'), { id: "quick-patient-photo" });
    }
  };
  
  // Vaqt oxirini hisoblash
  const endTime = (() => {
    const [h, m] = (a.time || '00:00').split(':').map(Number);
    const dur = Number(a.duration) || 30;
    const endMin = h * 60 + m + dur;
    return `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
  })();

  // Yosh hisoblash
  const age = (() => {
    if (!a.patient_birth_date && !a.birth_date) return null;
    const bDate = new Date(a.patient_birth_date || a.birth_date);
    if (isNaN(bDate)) return null;
    const today = new Date();
    let age = today.getFullYear() - bDate.getFullYear();
    const m = today.getMonth() - bDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < bDate.getDate())) age--;
    return age;
  })();

  // Sana formatlash (ICU xatolarisiz to'liq lokalizatsiya qilingan)
  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    return formatDateWithWeekday(dateStr, language);
  };

  const style = {
    position: 'fixed',
    zIndex: 9999,
    top: `${top}px`,
    left: `${left}px`,
  };

  const statusKey = normalizeAppointmentStatus(a.status);

  return createPortal(
    <div style={style} ref={popupRef}>
      {/* Triangle arrow */}
      {placement === 'bottom' ? (
        <div 
          className="absolute -top-2 w-4 h-4 bg-white border-l border-t border-slate-200 rotate-45 shadow-sm z-10" 
          style={{ left: `${arrowLeft - 8}px` }}
        />
      ) : (
        <div 
          className="absolute -bottom-2 w-4 h-4 bg-white border-r border-b border-slate-200 rotate-45 shadow-sm z-10" 
          style={{ left: `${arrowLeft - 8}px` }}
        />
      )}
      
      <div className="w-[320px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="flex items-start gap-3 p-4 border-b border-slate-100">
          {/* Avatar — bosganda profil sahifasiga o'tadi yoki tezkor rasm yuklaydi */}
          <div className="relative group/patient-avatar shrink-0">
            <button
              onClick={goToProfile}
              title={t('remaining.appointments.goToPatientProfile')}
              className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#1499AD] to-[#0d7a8a] flex items-center justify-center text-white font-black text-lg shadow-md shrink-0 border-none cursor-pointer hover:opacity-90 hover:scale-105 transition-all active:scale-95 overflow-hidden p-0"
            >
              {currentPhoto ? (
                <img 
                  src={currentPhoto} 
                  alt={a.patient_name} 
                  className="w-full h-full object-cover" 
                />
              ) : (
                initials
              )}
            </button>
            
            {/* Quick photo upload button */}
            <label 
              onClick={(e) => e.stopPropagation()} 
              className="absolute inset-0 bg-slate-900/60 text-white rounded-xl flex items-center justify-center opacity-0 group-hover/patient-avatar:opacity-100 transition-opacity cursor-pointer shadow-md"
              title={t('remaining.appointments.uploadOrReplacePatientPhoto')}
            >
              <Camera className="w-4 h-4 text-white" />
              <input 
                type="file" 
                accept="image/*" 
                className="hidden" 
                onChange={handleQuickPatientPhotoUpload} 
              />
            </label>
          </div>

          <div className="flex-1 min-w-0">
            {/* Navbat raqami + ism — bosganda profil sahifasiga o'tadi */}
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="text-[10px] font-black text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-md">1</span>
              <button
                onClick={goToProfile}
                className="wrap-words font-black text-slate-900 text-[15px] leading-tight hover:text-[#1499AD] transition-colors border-none bg-transparent cursor-pointer p-0 text-left"
              >
                {a.patient_name || t('appointments.patient')}
              </button>
            </div>
            {/* Telefon */}
            {a.patient_phone && (
              <div className="flex items-center gap-1 mb-1">
                <Phone className="w-3 h-3 text-slate-400" />
                <a href={`tel:${a.patient_phone}`} className="text-[12px] text-slate-500 font-semibold hover:text-[#1499AD] transition-colors no-underline">{a.patient_phone}</a>
              </div>
            )}
            {/* Status badge */}
            <span className={cn('text-[10px] font-black px-2 py-0.5 rounded-full', statusBadgeColors[statusKey] || 'bg-teal-100 text-teal-700')}>
              {appointmentStatusLabel(statusKey, language)}
            </span>
          </div>

          {/* Close button */}
          <button onClick={onClose} className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors border-none bg-transparent cursor-pointer shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Info rows */}
        <div className="px-4 py-3 space-y-2 border-b border-slate-100">
          {/* Sana va vaqt */}
          <div className="flex items-center gap-2.5">
            <Calendar className="w-3.5 h-3.5 text-[#1499AD] shrink-0" />
            <span className="text-[12px] font-semibold text-slate-700">
              {formatDate(a.date)}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <Clock className="w-3.5 h-3.5 text-[#1499AD] shrink-0" />
            <span className="text-[13px] font-black text-slate-900">
              {a.time} — {endTime}
            </span>
            {a.is_paid && (
              <span className="ml-auto text-[11px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                {t('common.paid')}
              </span>
            )}
          </div>
          {/* Doktor */}
          {a.doctor_name && !isTestName(a.doctor_name) && (
            <div className="flex items-center gap-2.5">
              <Stethoscope className="w-3.5 h-3.5 text-[#1499AD] shrink-0" />
              <span className="text-[12px] font-semibold text-slate-700">{a.doctor_name}</span>
            </div>
          )}
          {/* Xizmat */}
          {a.service_name && (
            <div className="flex items-center gap-2.5">
              <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-[12px] text-slate-600 font-medium truncate">
                {a.tooth_number ? `${t('remaining.appointments.toothSuffix', { teeth: a.tooth_number })}: ` : ''}{a.service_name}
              </span>
            </div>
          )}
          {/* Yosh */}
          {age !== null && (
            <div className="flex items-center gap-2.5">
              <UserCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-[12px] text-slate-500 font-medium">{t('patientProfile.age', { age })}</span>
            </div>
          )}
          {/* Izoh */}
          {appointmentNoteDisplay(a.notes) && (
            <div className="flex items-start gap-2.5 bg-amber-50 rounded-lg px-2.5 py-1.5">
              <span className="wrap-words text-[11px] text-amber-700 font-medium leading-relaxed">{appointmentNoteDisplay(a.notes)}</span>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="px-4 py-3 flex gap-2">
          {/* Tahrirlash — edit modal ochadi */}
          <button
            onClick={() => { onClose(); onEdit && onEdit(a); }}
            className="flex-1 h-9 bg-slate-900 hover:bg-slate-700 text-white text-[11px] font-black rounded-xl flex items-center justify-center gap-1.5 border-none cursor-pointer transition-all active:scale-95"
          >
            <Edit3 className="w-3.5 h-3.5" />
            {t('appointments.actionEdit')}
          </button>
          {/* To'lov sahifasiga o'tadi */}
          <button
            onClick={goToPayments}
            className="flex-1 h-9 bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-black rounded-xl flex items-center justify-center gap-1.5 border-none cursor-pointer transition-all active:scale-95"
          >
            <CreditCard className="w-3.5 h-3.5" />
            {t('appointments.actionPayment')}
          </button>
        </div>

        {/* Bottom tabs — har biri o'z sahifasiga o'tadi */}
        <div className="px-4 pb-3 flex gap-1">
          {/* Navbatlar */}
          <button
            onClick={goToAppointments}
            className="flex-1 flex flex-col items-center gap-0.5 py-1.5 text-slate-500 hover:text-[#1499AD] hover:bg-slate-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span className="text-[9px] font-bold">{t('appointments.actionQueue')}</span>
          </button>
          {/* Rejalar */}
          <button
            onClick={goToTreatmentPlans}
            className="flex-1 flex flex-col items-center gap-0.5 py-1.5 text-slate-500 hover:text-[#1499AD] hover:bg-slate-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="text-[9px] font-bold">{t('appointments.actionPlans')}</span>
          </button>
          {/* Tarix — bemor profiliga o'tadi */}
          <button
            onClick={goToHistory}
            className="flex-1 flex flex-col items-center gap-0.5 py-1.5 text-slate-500 hover:text-[#1499AD] hover:bg-slate-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span className="text-[9px] font-bold">{t('appointments.actionHistory')}</span>
          </button>
          {/* Hisobot — payments sahifasiga o'tadi */}
          <button
            onClick={goToPayments}
            className="flex-1 flex flex-col items-center gap-0.5 py-1.5 text-slate-500 hover:text-[#1499AD] hover:bg-slate-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span className="text-[9px] font-bold">{t('appointments.actionReport')}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function DoctorDayGrid({ 
  appointments = [], 
  doctors = [], 
  onSlotClick, 
  onEditClick,
  onStatusChange,
  viewDate,
  onViewDateChange,
  searchQuery = '',
  onPayClick,
  onRebookClick,
  allowScheduleOverride = false,
}) {
  const { t } = useTranslation();
  const { workStartHour, workEndHour, workDays } = useClinic();
  const selectedDate = /^\d{4}-\d{2}-\d{2}/.test(String(viewDate || '')) ? String(viewDate).slice(0, 10) : tashkentToday();
  const visibleDoctors = useMemo(
    () => doctorsVisibleOnSchedule(doctors, selectedDate, appointments),
    [doctors, selectedDate, appointments],
  );
  const gridRef = useRef(null);
  const { sendTest, loadingId } = useTestReminder();

  // Keep the grid inside the viewport so the horizontal scrollbar under the
  // doctor columns is always visible (5+ doctors overflow at 1280px).
  const [gridMaxH, setGridMaxH] = useState(null);
  useEffect(() => {
    const measure = () => {
      const el = gridRef.current;
      const main = document.querySelector('main');
      if (!el || !main) return;
      const mainRect = main.getBoundingClientRect();
      const topInMain = el.getBoundingClientRect().top - mainRect.top + main.scrollTop;
      setGridMaxH(Math.max(360, Math.floor(main.clientHeight - topInMain - 24)));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [doctors.length, searchQuery, viewDate]);

  // Quick View popup state
  const [quickView, setQuickView] = useState(null); // { appointment, rect }

  // Desktop: current-time line (Asia/Tashkent) and a "more doctors" scroll arrow.
  const [nowHM, setNowHM] = useState(() => tashkentHM());
  useEffect(() => {
    const id = setInterval(() => setNowHM(tashkentHM()), 60000);
    return () => clearInterval(id);
  }, []);
  const [canScrollRight, setCanScrollRight] = useState(false);
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return undefined;
    const check = () => setCanScrollRight(el.scrollWidth - el.clientWidth - el.scrollLeft > 8);
    check();
    el.addEventListener('scroll', check);
    window.addEventListener('resize', check);
    return () => { el.removeEventListener('scroll', check); window.removeEventListener('resize', check); };
  }, [doctors.length, gridMaxH]);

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

  // Toast-like notification for test results
  const [testToast, setTestToast] = useState(null);
  useMemo(() => {
    const handler = (e) => {
      const { ok, name, msg } = e.detail;
      setTestToast({ ok, text: ok ? t('remaining.appointments.testMessageSent', { name }) : `❌ ${msg}` });
      setTimeout(() => setTestToast(null), 4000);
    };
    window.addEventListener('test-reminder-sent', handler);
    return () => window.removeEventListener('test-reminder-sent', handler);
  }, []);
  
  const gridData = useMemo(() => {
    const data = {};
    visibleDoctors.forEach(doc => {
      data[doc.id] = {};
      const docAppts = appointments.filter(a => {
        if (appointmentWall(a.date, a.time).day !== selectedDate) return false;
        if (a.status === 'Cancelled') return false;
        const matchId = a.doctor_id && String(a.doctor_id) === String(doc.id);
        const matchName = a.doctor_name && doc.name && a.doctor_name.toLowerCase().trim() === doc.name.toLowerCase().trim();
        return matchId || matchName;
      });
      docAppts.forEach(a => {
        const timeKey = (a.time || '08:00').slice(0, 5);
        data[doc.id][timeKey] = a;
      });
    });
    return data;
  }, [appointments, visibleDoctors, selectedDate]);

  const doctorApptCounts = useMemo(() => {
    const counts = {};
    visibleDoctors.forEach(doc => {
      counts[doc.id] = Object.keys(gridData[doc.id] || {}).length;
    });
    return counts;
  }, [visibleDoctors, gridData]);

  const clinicWindow = useMemo(() => ({ start: workStartHour, end: workEndHour, days: workDays }), [workStartHour, workEndHour, workDays]);
  const workingHourBounds = useMemo(
    () => doctorGridHours(visibleDoctors, selectedDate, workStartHour, workEndHour),
    [visibleDoctors, selectedDate, workStartHour, workEndHour],
  );

  const displayTimeSlots = useMemo(() => {
    const wide = buildClinicTimeSlots(workStartHour, workEndHour);
    const fromDoctors = slotsForDoctors(visibleDoctors, selectedDate, wide);
    const clinicSlots = fromDoctors.length ? fromDoctors : wide;
    const slotSet = new Set(clinicSlots);

    appointments.forEach(a => {
      const wall = appointmentWall(a.date, a.time);
      if (wall.day === selectedDate && wall.time && a.status !== 'Cancelled') slotSet.add(wall.time);
    });

    // 3. Chronological clinic sort: 08:00 -> 23:00 -> 23:30 -> 00:00
    return Array.from(slotSet).sort((a, b) => getClinicTimeWeight(a) - getClinicTimeWeight(b));
  }, [appointments, visibleDoctors, selectedDate, workStartHour, workEndHour]);

  const hourRows = useMemo(() => {
    const doctorHours = doctorGridHours(visibleDoctors, selectedDate, workStartHour, workEndHour);
    let start = Number(doctorHours.start) || 9;
    let end = Number(doctorHours.end) || 18;
    appointments.forEach((appointment) => {
      const wall = appointmentWall(appointment.date, appointment.time);
      if (wall.day !== selectedDate || appointment.status === 'Cancelled' || !wall.time) return;
      const begin = Math.floor(minutesOf(wall.time) / 60);
      const finish = Math.ceil((minutesOf(wall.time) + (Number(appointment.duration) || 30)) / 60);
      start = Math.min(start, begin);
      end = Math.max(end, finish);
    });
    return hourLabels(start, end);
  }, [appointments, selectedDate, workStartHour, workEndHour, visibleDoctors]);

  const rowPx = useMemo(() => {
    if (!gridMaxH || !hourRows.length) return HOUR_ROW_PX;
    return Math.max(HOUR_ROW_PX, Math.floor(gridMaxH / hourRows.length));
  }, [gridMaxH, hourRows.length]);

  const cardsByDoctor = useMemo(() => {
    const startHour = Number(hourRows[0]?.slice(0, 2)) || 0;
    const endHour = startHour + hourRows.length;
    const map = {};
    visibleDoctors.forEach((doc) => {
      const rows = appointments.filter((appointment) => {
        if (appointmentWall(appointment.date, appointment.time).day !== selectedDate) return false;
        if (appointment.status === 'Cancelled') return false;
        const matchId = appointment.doctor_id && String(appointment.doctor_id) === String(doc.id);
        const matchName = appointment.doctor_name && doc.name && appointment.doctor_name.toLowerCase().trim() === doc.name.toLowerCase().trim();
        return matchId || matchName;
      });
      map[doc.id] = layoutDayCards(rows, { startHour, endHour, rowPx });
    });
    return map;
  }, [appointments, visibleDoctors, selectedDate, hourRows, rowPx]);

  const isTodayView = selectedDate === tashkentDateKey();
  // Slot that contains "now" and the fraction of an hour inside it.
  const nowSlot = useMemo(() => {
    if (!isTodayView || !nowHM) return null;
    const [h, m] = nowHM.split(':').map(Number);
    const key = `${String(h).padStart(2, '0')}:00`;
    if (!displayTimeSlots.includes(key)) return null;
    return { key, pct: (m / 60) * 100 };
  }, [isTodayView, nowHM, displayTimeSlots]);

  useEffect(() => {
    const node = gridRef.current;
    if (!node || !hourRows.length) return;
    const start = minutesOf(hourRows[0]);
    const firstCard = visibleDoctors.flatMap((doc) => cardsByDoctor[doc.id] || []).sort((a, b) => a.start - b.start)[0];
    const target = isTodayView ? minutesOf(nowHM) : (firstCard?.start ?? start);
    node.scrollTop = Math.max(0, ((target - start) / 60) * rowPx - rowPx);
  }, [selectedDate, hourRows, isTodayView, cardsByDoctor, visibleDoctors, nowHM, rowPx]);

  const changeDate = (offset) => {
    onViewDateChange?.(addDaysKey(selectedDate, offset));
  };

  const handleAppointmentClick = (e, appointment) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setQuickView({ appointment, rect });
  };

  if (!visibleDoctors.length) {
    return (
      <div
        data-testid="day-grid-empty"
        className="flex min-h-[280px] flex-col items-center justify-center gap-2 bg-white px-6 py-16 text-center"
      >
        <p className="text-sm font-black text-slate-800">{t('appointments.noDoctorsWorking')}</p>
        <p className="max-w-sm text-xs font-medium text-slate-500">{t('appointments.noDoctorsWorkingHint')}</p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden bg-white min-h-[600px] lg:min-h-[280px] relative">
      {/* Test reminder toast */}
      {testToast && (
        <div className={cn(
          "fixed top-4 right-4 z-[9999] px-4 py-3 rounded-2xl shadow-xl text-sm font-bold transition-all",
          testToast.ok ? "bg-emerald-500 text-white" : "bg-rose-500 text-white"
        )}>
          {testToast.text}
        </div>
      )}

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

      {/* Unified Single CSS Grid for 100% straight vertical alignment between header and body */}
      {canScrollRight && (
        <button
          type="button"
          aria-label={t('remaining.appointments.otherDoctors')}
          data-testid="doctor-grid-scroll-right"
          onClick={() => gridRef.current?.scrollBy({ left: 320, behavior: 'smooth' })}
          className="absolute right-2 top-2 z-50 w-7 h-7 rounded-full bg-white border-2 border-orange-400 text-orange-500 shadow-md flex items-center justify-center hover:bg-orange-50"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}
      <div ref={gridRef} data-testid="doctor-day-grid-scroll" className="min-w-0 flex-1 overflow-auto doc-grid-scroll scroll-smooth bg-white" style={gridMaxH ? { height: gridMaxH, maxHeight: gridMaxH } : undefined}>
        <div 
          className="grid w-full min-w-[calc(68px_+_var(--doc-n)_*_168px)] lg:min-w-[calc(68px_+_var(--doc-n)_*_132px)] [grid-template-columns:68px_repeat(var(--doc-n),minmax(168px,1fr))] lg:[grid-template-columns:68px_repeat(var(--doc-n),minmax(132px,1fr))]"
          style={{ '--doc-n': Math.max(visibleDoctors.length, 1) }}
        >
          {/* ══════════════════════════════════════════════
              ROW 0: STICKY TOP DOCTOR HEADER
              ══════════════════════════════════════════════ */}
          <div className="contents">
            {/* Top-Left Corner Cell: Sticky Top & Sticky Left */}
            <div className="doc-grid-sticky-corner sticky top-0 left-0 z-50 border-r border-b border-slate-200 flex flex-col items-center justify-center py-2.5 lg:py-1.5">
              <Clock className="w-4 h-4 lg:w-3.5 lg:h-3.5 stroke-[2.25] text-slate-500" />
              <span className="text-[8px] lg:text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-0.5 lg:leading-none">{t('common.time')}</span>
            </div>

            {/* Doctor Column Headers: Sticky Top */}
            {visibleDoctors.map((doc, docIdx) => {
              const palette = DOCTOR_PALETTES[docIdx % DOCTOR_PALETTES.length];
              const avatarUrl = doc.avatar_url || doc.photo || doc.avatar || doc.image;
              const apptCount = doctorApptCounts[doc.id] || 0;
              return (
                <div 
                  key={`hdr-${doc.id}`} 
                  className={cn(
                    "doc-grid-sticky-doctor sticky top-0 z-40 min-w-0 py-2.5 px-3 lg:py-2 lg:px-2 border-r border-b border-slate-200 last:border-r-0 flex items-center justify-between gap-2 lg:gap-1.5 group relative border-t-4 lg:border-t-[3px]"
                  )}
                  style={{ borderTopColor: palette.primary }}
                  data-testid="day-grid-doctor-header"
                  title={`${doc.name || ''}${doc.specialty ? ' — ' + doc.specialty : ''}`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 lg:gap-1.5">
                    {/* Doctor Avatar / Photo */}
                    <div 
                      className="w-9 h-9 lg:w-8 lg:h-8 rounded-xl lg:rounded-full border-2 lg:border flex items-center justify-center overflow-hidden shrink-0 bg-white"
                      style={{ borderColor: palette.primary, backgroundColor: `${palette.primary}14` }}
                    >
                      {avatarUrl ? (
                        <img 
                          src={avatarUrl} 
                          alt={doc.name} 
                          className="w-full h-full object-cover" 
                        />
                      ) : (
                        <span className="text-xs lg:text-[11px] font-black uppercase" style={{ color: palette.primary }}>
                          {doctorInitials(doc.name || doc.full_name)}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 text-left">
                      <h4 className="truncate text-xs font-black uppercase leading-tight tracking-tight text-slate-900 lg:text-[11px]">
                        {doc.name}
                      </h4>
                      <p className="truncate text-[9px] font-bold uppercase tracking-wider lg:text-[8px]" style={{ color: palette.primary }}>
                        {doc.specialty || t('staff.roles.doctor')}
                      </p>
                    </div>
                  </div>

                  {/* Today's appointments count badge */}
                  <div 
                    className="px-2 py-0.5 lg:px-1.5 lg:py-0.5 rounded-md text-[8.5px] lg:text-[9px] font-black uppercase tracking-wider shrink-0 border whitespace-nowrap"
                    style={{
                      backgroundColor: apptCount > 0 ? `${palette.primary}18` : '#f1f5f9',
                      color: apptCount > 0 ? palette.primary : '#94a3b8',
                      borderColor: apptCount > 0 ? `${palette.primary}40` : '#e2e8f0'
                    }}
                  >
                    {apptCount > 0 ? <>{t('appointments.visitCount', { count: apptCount })}</> : t('appointments.legendAvailable')}
                  </div>
                </div>
              );
            })}
          </div>


          <div className="doc-grid-sticky-time sticky left-0 z-20 border-r border-slate-200" style={{ height: hourRows.length * rowPx }}>
            {hourRows.map((time, index) => {
              const hourNum = Number(String(time).slice(0, 2));
              const outsideHours = hourNum < (Number(workingHourBounds.start) || 0)
                || hourNum >= (Number(workingHourBounds.end) || 24);
              return (
              <div
                key={time}
                data-hour={time}
                data-outside-hours={outsideHours ? 'true' : 'false'}
                title={outsideHours ? t('appointments.outsideWorkingHours') : undefined}
                aria-label={outsideHours ? `${time} ${t('appointments.outsideWorkingHours')}` : time}
                className={cn('absolute left-0 right-0 overflow-hidden border-b border-slate-200 px-1 pt-0.5 text-left text-[12px] font-bold', outsideHours ? 'bg-slate-100 text-slate-500' : 'text-slate-700')}
                style={{ top: index * rowPx, height: rowPx }}
              >
                <span>{time}</span>
                {outsideHours && (
                  <span className="mt-0.5 block whitespace-nowrap text-[9px] font-bold leading-none text-slate-500" data-testid="out-of-hours-label">{t('appointments.outsideWorkingHoursShort')}</span>
                )}
              </div>
              );
            })}
            {isTodayView && nowHM && (
              <span data-testid="grid-now-pill" className="absolute right-0.5 z-10 rounded-md bg-[#1499AD] px-1 py-0.5 text-[10px] font-black tabular-nums text-white" style={{ top: nowBadgeTop({ now: nowHM, start: hourRows[0], rowPx }) }}>{nowHM}</span>
            )}
          </div>
          {visibleDoctors.map((doc, docIdx) => {
            const palette = DOCTOR_PALETTES[docIdx % DOCTOR_PALETTES.length];
            const cards = cardsByDoctor[doc.id] || [];
            const startMin = minutesOf(hourRows[0] || '09:00');
            return (
              <div key={doc.id} className="relative border-r border-slate-200 last:border-r-0" style={{ height: hourRows.length * rowPx }}>
                {hourRows.map((time, index) => {
                  const offSchedule = scheduleSlotKind(doc.workingHours, selectedDate, time, clinicWindow) !== 'ok';
                  return (
                    <button
                      key={time}
                      type="button"
                      onClick={() => {
                        if (offSchedule && !allowScheduleOverride) return;
                        onSlotClick?.(selectedDate, time, doc.id);
                      }}
                      className={cn('absolute inset-x-0 border-b border-slate-200', offSchedule ? 'bg-slate-100' : 'bg-white hover:bg-[#1499AD]/10', offSchedule && !allowScheduleOverride && 'cursor-not-allowed')}
                      style={{ top: index * rowPx, height: rowPx }}
                      aria-label={`${doc.name || ''} ${time}`}
                    />
                  );
                })}
                {isTodayView && nowHM && (
                  <div className="pointer-events-none absolute inset-x-0 z-20 border-t border-dashed border-[#1499AD]" style={{ top: ((minutesOf(nowHM) - startMin) / 60) * rowPx }} />
                )}
                {cards.map((card) => {
                  const appointment = card.appointment;
                  const width = 100 / card.laneCount;
                  const outsideHours = scheduleSlotKind(doc.workingHours, selectedDate, appointment.time, clinicWindow) !== 'ok';
                  const cardHeight = Math.max(22, card.height - 4);
                  const duration = Math.max(15, Number(appointment.duration) || 30);
                  const compact = duration <= 30 || isCompactDayCard(cardHeight);
                  return (
                    <div
                      key={appointment.id}
                      data-testid="day-appt-card"
                      data-appointment-card="true"
                      data-compact={compact ? 'true' : 'false'}
                      data-outside-hours={outsideHours ? 'true' : 'false'}
                      onClick={(e) => handleAppointmentClick(e, appointment)}
                      title={outsideHours ? t('appointments.outsideWorkingHours') : undefined}
                      className={cn(
                        'absolute z-10 cursor-pointer overflow-hidden rounded-lg border',
                        compact ? 'flex items-center px-1.5 py-0' : 'px-1.5 py-1',
                        outsideHours ? 'bg-slate-100 border-slate-300' : (statusColors[normalizeAppointmentStatus(appointment.status)] || statusColors.Scheduled),
                      )}
                      style={{ top: card.top + 2, height: cardHeight, left: `calc(${card.lane * width}% + 2px)`, width: `calc(${width}% - 4px)` }}
                    >
                      {compact ? (
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="min-w-0 truncate text-[11px] font-black uppercase leading-none text-slate-900">{appointment.patient_name}</span>
                          {outsideHours && (
                            <span
                              className="shrink-0 rounded bg-slate-200 px-1 text-[8px] font-black leading-none text-slate-600"
                              title={t('appointments.outsideWorkingHours')}
                              aria-label={t('appointments.outsideWorkingHours')}
                              data-testid="out-of-hours-badge"
                            >
                              {t('appointments.outsideWorkingHoursShort')}
                            </span>
                          )}
                          <span className="shrink-0 text-[10px] font-bold leading-none text-slate-500">{appointment.time}</span>
                        </div>
                      ) : (
                        <>
                          <span className="flex min-w-0 items-center gap-1">
                            <span className="min-w-0 flex-1 truncate text-[12px] font-black uppercase leading-tight text-slate-900">{appointment.patient_name}</span>
                            {outsideHours && (
                              <span
                                className="shrink-0 rounded bg-slate-200 px-1 text-[8px] font-black leading-none text-slate-600"
                                title={t('appointments.outsideWorkingHours')}
                                aria-label={t('appointments.outsideWorkingHours')}
                                data-testid="out-of-hours-badge"
                              >
                                {t('appointments.outsideWorkingHoursShort')}
                              </span>
                            )}
                          </span>
                          <span className="block truncate text-[10px] font-bold text-slate-500">{appointment.time}</span>
                        </>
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
  );
}
