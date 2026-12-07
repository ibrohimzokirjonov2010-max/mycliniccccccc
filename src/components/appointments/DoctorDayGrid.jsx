import { useMemo, useRef, useState, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useBackClose } from '@/hooks/useBackClose';
import { useNavigate } from 'react-router-dom';
import { Clock, Wallet, X, ChevronRight, Phone, Calendar, Stethoscope, CreditCard, FileText, History, Receipt, Edit3, UserCircle, Camera } from 'lucide-react';
import { cn, formatDateWithWeekday } from '@/lib/utils';
import { useTranslation } from '@/i18n/LanguageContext';
import { base44 } from '@/api/base44Client';
import { serverAccessToken } from '@/api/supabaseClient';
import { compressImage } from '@/utils/imageUpload';
import { toast } from 'sonner';
import AppointmentConfirmationBadge from './AppointmentConfirmationBadge';
import { APPOINTMENT_STATUS_CARD_CLASS, QUICK_STATUS_ACTIONS, appointmentStatusLabel, normalizeAppointmentStatus } from '@/lib/appointmentStatus';
import { buildClinicTimeSlots } from '@/lib/clinicHours';
import { scheduleSlotKind, slotsForDoctors } from '@/lib/bookingHours';
import { appointmentWall } from '@/lib/appointmentWall';
import { addDaysKey, tashkentToday } from '@/lib/clinicTime';
import { isTestName } from '@/lib/testRecords';
import { appointmentNoteDisplay } from '@/lib/appointmentNotes';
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
      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3000';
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
        const evt = new CustomEvent('test-reminder-sent', { detail: { ok: false, msg: data.message || 'Xato' } });
        window.dispatchEvent(evt);
      }
    } catch (err) {
      const evt = new CustomEvent('test-reminder-sent', { detail: { ok: false, msg: 'Server bilan bog\'lanishda xato' } });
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
      navigate(`/patients/${appointment.patient_id}`, { state: { from: '/appointments', fromName: 'Uchrashuvlar' } });
    }
  };

  const goToPayments = () => {
    if (appointment?.patient_id) {
      onClose();
      navigate(`/patients/${appointment.patient_id}?tab=payments`, { state: { from: '/appointments', fromName: 'Uchrashuvlar' } });
    } else {
      onClose();
      navigate(`/payments`);
    }
  };

  const goToAppointments = () => {
    if (appointment?.patient_id) {
      onClose();
      navigate(`/patients/${appointment.patient_id}?tab=appointments`, { state: { from: '/appointments', fromName: 'Uchrashuvlar' } });
    } else {
      onClose();
      navigate(`/appointments`);
    }
  };

  const goToTreatmentPlans = () => {
    if (appointment?.patient_id) {
      onClose();
      navigate(`/patients/${appointment.patient_id}?tab=treatments`, { state: { from: '/appointments', fromName: 'Uchrashuvlar' } });
    } else {
      onClose();
      navigate(`/treatment-plans`);
    }
  };

  const goToHistory = () => {
    if (appointment?.patient_id) {
      onClose();
      navigate(`/patients/${appointment.patient_id}?tab=info`, { state: { from: '/appointments', fromName: 'Uchrashuvlar' } });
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
      toast.loading("Bemor rasmi yuklanmoqda...", { id: "quick-patient-photo" });
      const compressed = await compressImage(file, { maxWidth: 500, maxHeight: 500, quality: 0.8 });
      await base44.entities.Patient.update(a.patient_id, { photo_url: compressed, photo: compressed });
      setCurrentPhoto(compressed);
      a.patient_photo = compressed;
      a.photo_url = compressed;
      toast.success("Bemor rasmi saqlandi!", { id: "quick-patient-photo" });
    } catch (err) {
      console.error("Failed to upload quick patient photo:", err);
      toast.error("Rasm yuklashda xatolik yuz berdi", { id: "quick-patient-photo" });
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
              title="Bemor profiliga o'tish"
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
              title="Bemor rasmini yuklash / almashtirish"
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
                {a.patient_name || t('appointments.patient') || 'Bemor'}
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
                {t('common.paid') || "To'langan"}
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
                {a.tooth_number ? `${a.tooth_number}-tish: ` : ''}{a.service_name}
              </span>
            </div>
          )}
          {/* Yosh */}
          {age !== null && (
            <div className="flex items-center gap-2.5">
              <UserCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-[12px] text-slate-500 font-medium">{t('patientProfile.age', { age }) || `${age} yosh`}</span>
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
            {t('appointments.actionEdit') || 'Tahrirlash'}
          </button>
          {/* To'lov sahifasiga o'tadi */}
          <button
            onClick={goToPayments}
            className="flex-1 h-9 bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-black rounded-xl flex items-center justify-center gap-1.5 border-none cursor-pointer transition-all active:scale-95"
          >
            <CreditCard className="w-3.5 h-3.5" />
            {t('appointments.actionPayment') || "To'lov"}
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
            <span className="text-[9px] font-bold">{t('appointments.actionQueue') || "Navbatlar"}</span>
          </button>
          {/* Rejalar */}
          <button
            onClick={goToTreatmentPlans}
            className="flex-1 flex flex-col items-center gap-0.5 py-1.5 text-slate-500 hover:text-[#1499AD] hover:bg-slate-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="text-[9px] font-bold">{t('appointments.actionPlans') || "Rejalar"}</span>
          </button>
          {/* Tarix — bemor profiliga o'tadi */}
          <button
            onClick={goToHistory}
            className="flex-1 flex flex-col items-center gap-0.5 py-1.5 text-slate-500 hover:text-[#1499AD] hover:bg-slate-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span className="text-[9px] font-bold">{t('appointments.actionHistory') || "Tarix"}</span>
          </button>
          {/* Hisobot — payments sahifasiga o'tadi */}
          <button
            onClick={goToPayments}
            className="flex-1 flex flex-col items-center gap-0.5 py-1.5 text-slate-500 hover:text-[#1499AD] hover:bg-slate-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span className="text-[9px] font-bold">{t('appointments.actionReport') || "Hisobot"}</span>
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
  const { workStartHour, workEndHour } = useClinic();
  const visibleDoctors = useMemo(() => (doctors || []).filter(Boolean), [doctors]);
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
      setTestToast({ ok, text: ok ? `✅ Test xabari "${name}" ga yuborildi!` : `❌ ${msg}` });
      setTimeout(() => setTestToast(null), 4000);
    };
    window.addEventListener('test-reminder-sent', handler);
    return () => window.removeEventListener('test-reminder-sent', handler);
  }, []);
  
  const selectedDate = /^\d{4}-\d{2}-\d{2}/.test(String(viewDate || '')) ? String(viewDate).slice(0, 10) : tashkentToday();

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

  const clinicWindow = useMemo(() => ({ start: workStartHour, end: workEndHour }), [workStartHour, workEndHour]);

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

  const isTodayView = selectedDate === tashkentDateKey();
  // Slot that contains "now" and the fraction of an hour inside it.
  const nowSlot = useMemo(() => {
    if (!isTodayView || !nowHM) return null;
    const [h, m] = nowHM.split(':').map(Number);
    const key = `${String(h).padStart(2, '0')}:00`;
    if (!displayTimeSlots.includes(key)) return null;
    return { key, pct: (m / 60) * 100 };
  }, [isTodayView, nowHM, displayTimeSlots]);

  const changeDate = (offset) => {
    onViewDateChange?.(addDaysKey(selectedDate, offset));
  };

  const handleAppointmentClick = (e, appointment) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setQuickView({ appointment, rect });
  };

  return (
    <div className="flex flex-col h-full bg-white overflow-hidden min-h-[600px] lg:min-h-[280px] relative">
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
          aria-label="Boshqa shifokorlar"
          data-testid="doctor-grid-scroll-right"
          onClick={() => gridRef.current?.scrollBy({ left: 320, behavior: 'smooth' })}
          className="absolute right-2 top-2 z-50 w-7 h-7 rounded-full bg-white border-2 border-orange-400 text-orange-500 shadow-md flex items-center justify-center hover:bg-orange-50"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}
      <div ref={gridRef} data-testid="doctor-day-grid-scroll" className="flex-1 overflow-auto doc-grid-scroll scroll-smooth bg-white" style={gridMaxH ? { maxHeight: gridMaxH } : undefined}>
        <div 
          className="grid w-full min-w-[calc(56px_+_var(--doc-n)_*_210px)] lg:min-w-[calc(56px_+_var(--doc-n)_*_150px)] [grid-template-columns:56px_repeat(var(--doc-n),minmax(210px,1fr))] lg:[grid-template-columns:56px_repeat(var(--doc-n),minmax(150px,1fr))]"
          style={{ '--doc-n': Math.max(visibleDoctors.length, 1) }}
        >
          {/* ══════════════════════════════════════════════
              ROW 0: STICKY TOP DOCTOR HEADER
              ══════════════════════════════════════════════ */}
          <div className="contents">
            {/* Top-Left Corner Cell: Sticky Top & Sticky Left */}
            <div className="sticky top-0 left-0 z-40 bg-white border-r border-b border-slate-200 flex flex-col items-center justify-center py-2.5 lg:py-1.5">
              <Clock className="w-4 h-4 lg:w-3.5 lg:h-3.5 stroke-[2.25] text-slate-500" />
              <span className="text-[8px] lg:text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-0.5 lg:leading-none">Vaqt</span>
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
                    "sticky top-0 z-30 py-2.5 px-3 lg:py-2 lg:px-2.5 border-r border-b border-slate-200 last:border-r-0 flex items-center justify-between gap-2.5 lg:gap-2 group relative overflow-hidden transition-colors border-t-4 lg:border-t-[3px] bg-white"
                  )}
                  style={{ borderTopColor: palette.primary }}
                  title={`${doc.name || ''}${doc.specialty ? ' — ' + doc.specialty : ''}`}
                >
                  <div className="flex items-center gap-2.5 lg:gap-1.5 min-w-0">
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

                    <div className="min-w-0 text-left lg:flex lg:items-baseline lg:gap-1">
                      <h4 className="text-xs lg:text-[11px] font-black text-slate-900 tracking-tight leading-tight uppercase truncate max-w-[130px] lg:max-w-full lg:min-w-0 lg:shrink-0">
                        {doc.name}
                      </h4>
                      <p className="text-[9px] lg:text-[8px] font-bold uppercase tracking-wider truncate max-w-[130px] lg:max-w-none lg:min-w-0 lg:shrink" style={{ color: palette.primary }}>
                        {doc.specialty || t('staff.roles.doctor') || 'Stomatolog'}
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
                    {apptCount > 0 ? <>{apptCount} ta<span className="hidden 2xl:inline"> qabul</span></> : `Bo'sh`}
                  </div>
                </div>
              );
            })}
          </div>

          {/* ══════════════════════════════════════════════
              ROWS 1..N: TIME SLOTS & DOCTOR CELLS
              ══════════════════════════════════════════════ */}
          {displayTimeSlots.map((time) => {
            const isHour = time.endsWith(':00');
            // Bo'sh soat qatori past, uchrashuv bor qator kontentga qarab
            const rowFilled = visibleDoctors.some((d) => !!gridData[d.id]?.[time]);
            const rowH = rowFilled ? "min-h-[56px] lg:min-h-[44px]" : "h-14 lg:h-auto lg:min-h-[36px]";
            const nowHere = nowSlot && nowSlot.key === time;
            return (
              <div key={time} className="contents">
                {/* Time column cell: Sticky Left */}
                <div className={cn(
                  rowH, "relative flex flex-col items-center justify-center border-r border-b border-slate-200 bg-white sticky left-0 z-20",
                  isHour ? "text-slate-700 font-bold text-[11px] lg:text-[12px]" : "text-slate-400 font-bold text-[9.5px] lg:text-[11px]"
                )}>
                  <span>{time}</span>
                  {nowHere && (
                    <span data-testid="grid-now-pill" className="absolute left-1 z-30 px-1.5 py-0.5 rounded-md bg-[#1499AD] text-white text-[10px] font-black tabular-nums -translate-y-1/2" style={{ top: `${nowSlot.pct}%` }}>{nowHM}</span>
                  )}
                </div>

                {/* Doctor schedule slots */}
                {visibleDoctors.map((doc, docIdx) => {
                  const palette = DOCTOR_PALETTES[docIdx % DOCTOR_PALETTES.length];
                  const appointment = gridData[doc.id]?.[time];
                  const isEvenCol = docIdx % 2 === 0;
                  const offSchedule = !appointment && scheduleSlotKind(doc.workingHours, selectedDate, time, clinicWindow) !== 'ok';

                  return (
                    <div
                      key={doc.id}
                      onClick={() => {
                        if (appointment) return;
                        if (offSchedule && !allowScheduleOverride) return;
                        onSlotClick?.(selectedDate, time, doc.id);
                      }}
                      title={offSchedule
                        ? `${doc.name} — ${time} ish jadvalidan tashqarida`
                        : (!appointment ? `${doc.name} — ${time} ga yangi uchrashuv belgilash` : undefined)}
                      className={cn(
                        rowH, "flex border-r border-b border-slate-200 last:border-r-0 p-1 lg:px-1.5 lg:py-1 relative transition-all group/slot",
                        offSchedule ? "bg-slate-100 text-slate-300" : (isEvenCol ? "bg-white" : "bg-white"),
                        !appointment && !offSchedule && "hover:bg-[#1499AD]/10 cursor-pointer",
                        offSchedule && allowScheduleOverride && "cursor-pointer",
                        offSchedule && !allowScheduleOverride && "cursor-not-allowed"
                      )}
                    >
                      {nowHere && (
                        <div className="absolute inset-x-0 z-20 border-t border-dashed border-[#1499AD] pointer-events-none" style={{ top: `${nowSlot.pct}%` }}>
                          {docIdx === 0 && <span className="absolute -left-[3px] -top-[3px] w-1.5 h-1.5 rounded-full bg-[#1499AD]" />}
                        </div>
                      )}
                      {/* Subtle doctor watermark tag on hover for empty slot */}
                      {!appointment && (
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/slot:opacity-100 transition-opacity pointer-events-none z-10">
                          <span 
                            className="text-[9px] font-black uppercase tracking-wider px-2 py-1 lg:py-px rounded-lg bg-white/95 shadow-sm border border-slate-200"
                            style={{ color: palette.primary }}
                          >
                            + {doc.name} ({time})
                          </span>
                        </div>
                      )}

                      {appointment && (() => {
                        const isMatch = searchQuery && (
                          (appointment.patient_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (appointment.service_name || '').toLowerCase().includes(searchQuery.toLowerCase())
                        );
                        const endTimeLabel = (() => {
                          const [h, m] = (appointment.time || '00:00').split(':').map(Number);
                          const dur = Number(appointment.duration) || 30;
                          const endMin = h * 60 + m + dur;
                          return `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
                        })();
                        const serviceLabel = `${appointment.tooth_number ? `${appointment.tooth_number}-tish: ` : ''}${appointment.service_name || t('appointments.defaultService') || 'Maslahat'}`;

                        return (
                          <div
                            onClick={(e) => handleAppointmentClick(e, appointment)}
                            className={cn(
                              "flex-1 min-w-0 rounded-lg border-l-[3px] px-1.5 py-1 lg:px-2 lg:py-1 flex flex-col gap-0.5 justify-center transition-all hover:brightness-95 active:scale-[0.98] cursor-pointer group/card relative overflow-visible lg:shadow-sm",
                              statusColors[normalizeAppointmentStatus(appointment.status)] || statusColors.Scheduled,
                              isMatch && "ring-2 ring-[#1499AD] ring-offset-1 animate-pulse scale-[1.02] z-10 shadow-lg shadow-[#1499AD]/20"
                            )}
                            style={{ borderLeftColor: palette.primary }}
                          >
                            {/* 1-qator: ism + to'lov/yana (vaqt xizmat qatorida — ism o'qiladi) */}
                            <div className="flex items-center gap-0.5 min-w-0">
                              {(appointment.patient_photo || appointment.photo_url || appointment.photo || appointment.avatar_url) && (
                                <img
                                  src={appointment.patient_photo || appointment.photo_url || appointment.photo || appointment.avatar_url}
                                  alt={appointment.patient_name}
                                  className="w-3.5 h-3.5 rounded-full object-cover shrink-0 border border-white/80"
                                />
                              )}
                              <span title={appointment.patient_name} className="text-[11px] lg:text-[12px] font-black truncate leading-tight uppercase tracking-tight text-slate-900 min-w-0 flex-1">
                                {appointment.patient_name}
                              </span>
                              {appointment.is_paid ? <Wallet className="w-2.5 h-2.5 text-emerald-600 shrink-0" /> : null}
                              <button
                                type="button"
                                title="To'lov qo'shish"
                                aria-label="To'lov qo'shish"
                                data-testid="grid-card-pay"
                                onClick={(e) => { e.stopPropagation(); onPayClick?.(appointment); }}
                                className="shrink-0 h-4 w-4 lg:h-[18px] lg:w-[18px] justify-center rounded border bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100 inline-flex items-center"
                              >
                                <CreditCard className="w-2.5 h-2.5" />
                              </button>
                              <button
                                type="button"
                                title="Yana qabulga yozish"
                                aria-label="Yana qabulga yozish"
                                data-testid="grid-card-rebook"
                                onClick={(e) => { e.stopPropagation(); onRebookClick?.(appointment); }}
                                className="shrink-0 h-4 w-4 lg:h-[18px] lg:w-[18px] justify-center rounded border bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100 inline-flex items-center"
                              >
                                <Calendar className="w-2.5 h-2.5" />
                              </button>
                            </div>

                            {/* 2-qator: vaqt + xizmat */}
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="shrink-0 text-[9px] lg:text-[10px] font-bold text-slate-500 tabular-nums whitespace-nowrap">
                                {appointment.time}–{endTimeLabel}
                              </span>
                              <div title={serviceLabel} className="px-1.5 py-px bg-white/80 rounded text-[8px] lg:text-[9px] font-black uppercase tracking-wide truncate border border-black/5 min-w-0 flex-1">
                                {serviceLabel}
                              </div>
                              <AppointmentConfirmationBadge appointment={appointment} size="sm" className="!text-[8px] !px-1 !py-px shrink-0" />
                            </div>

                            {appointment.patient_allergy && (
                              <div
                                data-testid="grid-card-allergy"
                                title={`Allergiya: ${appointment.patient_allergy}`}
                                className="px-1 py-px rounded bg-rose-50 border border-rose-200 text-rose-700 text-[8px] lg:text-[9px] font-black leading-tight truncate min-w-0"
                              >
                                ⚠ {appointment.patient_allergy}
                              </div>
                            )}

                            {/* 3-qator: faqat holat — to'liq yorliq, butun kenglik */}
                            {onStatusChange && (
                              <div className="flex items-stretch gap-0.5 w-full" data-testid="grid-card-quick-status">
                                {QUICK_STATUS_ACTIONS.map((qa) => {
                                  const active = normalizeAppointmentStatus(appointment.status) === qa.status;
                                  return (
                                    <button
                                      key={qa.status}
                                      type="button"
                                      title={qa.label}
                                      aria-label={qa.label}
                                      aria-pressed={active}
                                      onClick={(e) => { e.stopPropagation(); if (!active) onStatusChange(appointment, qa.status); }}
                                      className={cn(
                                        "flex-1 h-[18px] lg:h-5 px-0.5 rounded text-[9px] lg:text-[10px] font-black tracking-tight whitespace-nowrap border transition-colors overflow-visible",
                                        active ? "bg-slate-900 border-slate-900 text-white" : "bg-white/90 border-black/10 text-slate-700 hover:bg-white"
                                      )}
                                    >
                                      {qa.label}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })()}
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
