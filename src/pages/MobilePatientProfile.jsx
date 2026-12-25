import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { appointmentStatusLabel, normalizeAppointmentStatus } from '@/lib/appointmentStatus';
import { BackClose } from '@/hooks/useBackClose';
import { useProfileBack } from '@/hooks/useBack';
import { useUrlState } from '@/hooks/useRestorableState';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';
import { useTranslation } from '@/i18n/LanguageContext';
import { useAuth } from '@/lib/AuthContext';
import { useClinic } from '@/lib/ClinicContext';
import { useFeature } from '@/hooks/useFeature';
import {
  ArrowLeft, Phone, Calendar, ChevronLeft, MoreHorizontal, ShieldAlert, Wallet, CalendarDays, FilePlus2, Eye, Play, CreditCard, ClipboardList, Plus, Lock, Search,
  AlertTriangle, FileText, XCircle, ChevronRight,
  Stethoscope, Receipt, X, Send, Copy, MapPin, ShieldCheck, Smile, Droplet, StickyNote, Check, Camera, Activity, SlidersHorizontal, ArrowUpDown, Bell, User, Image as ImageIcon
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { compressPatientPhoto } from '@/utils/imageUpload';
import { normalizeMobileProfileTab } from '@/lib/patientProfileTabs';
import { allocateInvoicePayment } from '@/lib/invoiceAllocation';
import { toast } from 'sonner';
import { savedAllergyText } from '@/lib/allergyText';
import { cn, formatCurrency, formatMoneyAmount, resolveDoctorId } from '@/lib/utils';
import { patientGenderLabel } from '@/lib/patientGender';
import { formatClinicDate } from '@/lib/clinicTime';
import { formatBirthDate, formatDoctorName } from '@/lib/displayText';
import { countImplantTeeth, implantRecordFdis } from '@/lib/fdiNotation';
import { formatPhone, capitalizeName } from '@/lib/utils';
import { deleteTreatmentRow } from '@/lib/treatmentDelete';
import TreatmentDeleteDialog from '@/components/patients/TreatmentDeleteDialog';
import AppointmentModal from '../components/appointments/AppointmentModal';
import PatientModal from '../components/patients/PatientModal';
import TreatmentPlanModal from '../components/treatments/TreatmentPlanModal';
import TreatmentPlanInvoice from '../components/treatments/TreatmentPlanInvoice';
import MobilePayView from '@/components/payments/MobilePayView';
import { isPlanLocked, PLAN_LOCKED_BADGE, PLAN_LOCKED_TOOLTIP } from '@/lib/planLock';
import { numberPlans, planTitle, planTotal, planStatusKey, isDoneStatus, treatmentPlanCount, uniqueTreatmentPlans } from '@/lib/planGroups';
import ImplantForm from '../components/implants/ImplantForm';
import {
  fdiToInternalId,
} from '../components/patients/MobileCompactOdontogram';
import ToothChartCard from '../components/patients/ToothChartCard';
import TodayPlanBar from '../components/patients/TodayPlanBar';
import { buildPlanStepperGroups } from '../components/patients/planStepperModel';
import { setPlanStepInProgress } from '@/lib/planStepAdvance';
import { getToothIllustrationSrc } from '@/utils/toothIllustration';
import { withOncePricing } from '@/lib/toothPlanCharge';
import { isAcceptedPlan, ledgerForPatient, planLedgerRows } from '@/lib/paymentDebt';
import { appointmentNoteDisplay } from '@/lib/appointmentNotes';
import { matchIllustrationKind } from '@/utils/toothIllustration';

const TEAL = '#14b8a6';
const TEAL_DARK = '#0d9488';
const NAVY = '#0f172a';

const getInitials = (name) =>
  name?.split(' ')?.map(n => n[0])?.join('')?.substring(0, 2)?.toUpperCase() || '?';

const fmt = (n) => formatMoneyAmount(n);

const getLocalDT = () => {
  const now = new Date();
  return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const UZ_SHORT_MONTHS = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyun', 'Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
const RU_SHORT_MONTHS = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
const EN_SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const parseSafeDate = (raw) => {
  if (!raw) return null;
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw)) {
    const [y, m, d] = raw.slice(0, 10).split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (!isNaN(dt.getTime())) return dt;
  }
  const dt = new Date(raw);
  return isNaN(dt.getTime()) ? null : dt;
};

const formatStandardDate = (raw) => formatClinicDate(raw);

const formatShortDate = (raw) => {
  return formatStandardDate(raw);
};

const formatAppointmentTime = (appt) => {
  if (!appt) return '';
  if (appt.time) {
    const clean = String(appt.time).trim();
    if (clean.includes(':')) return clean.slice(0, 5);
  }
  if (appt.start_time) {
    const clean = String(appt.start_time).trim();
    if (clean.includes(':')) return clean.slice(0, 5);
    const dt = new Date(appt.start_time);
    if (!isNaN(dt.getTime())) {
      return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    }
  }
  if (appt.date && typeof appt.date === 'string' && appt.date.includes('T')) {
    const dt = new Date(appt.date);
    if (!isNaN(dt.getTime()) && (dt.getHours() !== 0 || dt.getMinutes() !== 0)) {
      return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    }
  }
  return '';
};

const STATUS_LABEL_KEY = {
  caries: 'caries',
  cavity: 'caries',
  completed: 'completed',
  filling: 'filling',
  crown: 'crown',
  implant: 'implant',
  extracted: 'extracted',
  missing: 'extracted',
  planned: 'planned',
  in_progress: 'inProgress',
  healthy: 'healthy',
};

const inferStatus = (text) => {
  // i18n-allow: stored clinical status
  const s = String(text || '').toLowerCase();
  if (/implant/.test(s)) return 'implant';
  if (/crown|toj|karonka|koronka/.test(s)) return 'crown';
  if (/extract|sug['']ur|olingan|missing|yo['']q/.test(s)) return 'extracted';
  if (/endo|kanal|pulpit|endodont/.test(s)) return 'in_progress';
  if (/plomba|filling|kompozit|davolangan/.test(s)) return 'completed';
  if (/karies|caries|kariyes|cavity/.test(s)) return 'caries';
  if (/jarayonda|progress/.test(s)) return 'in_progress';
  if (/reja|planned/.test(s)) return 'planned';
  return null;
};

const ApptBadge = ({ status }) => {
  const map = {
    Completed:  { bg: 'bg-emerald-100', text: 'text-emerald-700' },
    Scheduled:  { bg: 'bg-blue-100',    text: 'text-blue-700' },
    Waiting:    { bg: 'bg-amber-100',   text: 'text-amber-700' },
    'In Progress': { bg: 'bg-cyan-100', text: 'text-cyan-700' },
    'No-Show':  { bg: 'bg-rose-100',    text: 'text-rose-700' },
    Cancelled:  { bg: 'bg-slate-100',   text: 'text-slate-600' },
  };
  const key = normalizeAppointmentStatus(status);
  const s = { ...(map[key] || map.Scheduled), label: appointmentStatusLabel(key) };
  return (
    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${s.bg} ${s.text}`}>
      {s.label}
    </span>
  );
};

function MiniCalendarMark({ date, language = 'uz' }) {
  const dt = parseSafeDate(date);
  const day = dt ? dt.getDate() : '—';
  let month = '';
  if (dt) {
    const idx = dt.getMonth();
    if (language === 'ru') month = RU_SHORT_MONTHS[idx];
    else if (language === 'en') month = EN_SHORT_MONTHS[idx];
    else month = UZ_SHORT_MONTHS[idx];
  }
  return (
    <div className="w-11 h-11 rounded-2xl bg-[#FFF8E7] border border-amber-100 flex flex-col items-center justify-center overflow-hidden shadow-sm">
      <span className="text-[8px] font-black uppercase tracking-wider text-amber-600 leading-none">{month || '—'}</span>
      <span className="text-[17px] font-black text-slate-800 leading-none mt-0.5 tabular-nums">{day}</span>
    </div>
  );
}

export default function MobilePatientProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isDoctor } = useAuth();
  const { t, language } = useTranslation();
  const { clinicName } = useClinic();
  const canImplants = useFeature('implants');

  const [patient, setPatient]                   = useState(null);
  const [plans, setPlans]                       = useState([]);
  const [payments, setPayments]                 = useState([]);
  const [appointments, setAppointments]         = useState([]);
  const [doctors, setDoctors]                   = useState([]);
  const [services, setServices]                 = useState([]);
  const [loading, setLoading]                   = useState(true);
  // Tab URL'da (?tab=) saqlanadi — Orqaga/yangilashda tiklanadi
  const [rawTab, setActiveTab]                  = useUrlState('tab', 'main');
  const activeTab = normalizeMobileProfileTab(rawTab);
  const isMain = activeTab === 'main';
  const [mainSub, setMainSub] = useState('chart');
  const [clinicalTab, setClinicalTab] = useState('tashxis');
  const [paySortAsc, setPaySortAsc] = useState(false);
  const [payMethodFilter, setPayMethodFilter] = useState('all');
  const [payFilterOpen, setPayFilterOpen] = useState(false);
  const [payMenuId, setPayMenuId] = useState(null);
  const [implantSubTab, setImplantSubTab] = useState({});
  const [planOpenOnly, setPlanOpenOnly] = useState(false);
  const [historyKind, setHistoryKind] = useState('all');
  const [apptModalOpen, setApptModalOpen]       = useState(false);
  const [selectedAppt, setSelectedAppt]         = useState(null);
  const [patientModalOpen, setPatientModalOpen] = useState(false);
  const [treatModalOpen, setTreatModalOpen]     = useState(false);
  const [payModalOpen, setPayModalOpen]         = useState(false);
  const [implantModalOpen, setImplantModalOpen] = useState(false);
  const [selectedImplant, setSelectedImplant]   = useState(null);
  const [photoUploading, setPhotoUploading]     = useState(false);
  const [noteText, setNoteText]                 = useState('');
  const [notesSaving, setNotesSaving]           = useState(false);
  const [allPatients, setAllPatients]           = useState([]);
  const [refreshTick, setRefreshTick]           = useState(0);
  const [expandedPlan, setExpandedPlan]         = useState(null);
  const [planSearch, setPlanSearch]             = useState('');
  const [invoicePlan, setInvoicePlan]           = useState(null);
  const [pendingDelete, setPendingDelete]       = useState(null);
  const [deletingTreatment, setDeletingTreatment] = useState(false);
  const payingSavingRef                         = useRef(false);
  const payTxRef                                = useRef('');
  const patientRef                              = useRef(null);
  const tabPanelRef                             = useRef(null);
  const [payForm, setPayForm]                   = useState({
    type: 'Income', amount: '', method: 'Cash',
    category: 'Treatment', date: getLocalDT(), notes: '', doctor_id: '',
  });
  const [payingSaving, setPayingSaving] = useState(false);
  const [payPlanId, setPayPlanId] = useState('');
  const [payMode, setPayMode] = useState('services');
  const [paySelKeys, setPaySelKeys] = useState([]);
  const [paySvcIdx, setPaySvcIdx] = useState([]);
  const [selectedTooth, setSelectedTooth]       = useState(null);
  const [toothRecords, setToothRecords]         = useState([]);
  const [toothHistoryOpen, setToothHistoryOpen] = useState(false);
  const [implants, setImplants]                 = useState([]);

  const dateLocale = language === 'ru' ? 'ru-RU' : language === 'en' ? 'en-GB' : 'uz-UZ';

  /* ── load ── */
  const load = useCallback(async () => {
    try {
      if (!patientRef.current) setLoading(true);
      // The card was waiting on this whole batch, including Patient.list (doctor
      // visibility checks every row) and User.list, so the skeleton never cleared.
      const [patRes, plansRes, paysRes, apptRes] = await Promise.all([
        base44.entities.Patient.filter({ id }),
        base44.entities.TreatmentPlan.filter({ patient_id: id }, '-created_date', 50),
        base44.entities.Payment.filter({ patient_id: id }, '-date', 200),
        base44.entities.Appointment.filter({ patient_id: id }, '-date', 30),
      ]);
      const raw = patRes[0] || null;
      if (raw && raw.full_name) raw.full_name = capitalizeName(raw.full_name);
      patientRef.current = raw;
      setPatient(raw);
      const loadedPlans = uniqueTreatmentPlans(plansRes || []);
      setPlans(loadedPlans);
      setAppointments(apptRes || []);
      setPayments((paysRes || []).filter(p => {
        const tp = (p.type || '').toLowerCase();
        const n = (p.notes || '').toLowerCase();
        // i18n-allow: stored clinical status
        if ((tp === 'debt' || tp === 'discount') && (p.plan_id || n.includes('linked to plan') || n.includes('avtomatik chegirma'))) return false;
        return ['income', 'expense', 'refund', 'discount'].includes(tp);
      }));
      setLoading(false);
      const [usersRes, toothRes, implantRes, servicesRes] = await Promise.all([
        base44.entities.User.list('name', 100).catch(() => []),
        base44.entities.ToothRecord.filter({ patient_id: id }, '-created_date', 100).catch(() => []),
        (canImplants
          ? base44.entities.Implant.filter({ patient_id: id }, '-created_date', 50)
          : Promise.resolve([])
        ).catch(() => []),
        base44.entities.Service.list('name', 200).catch(() => []),
      ]);
      const docs = (usersRes || []).filter(u => ['doctor', 'admin'].includes((u.role || '').toLowerCase()));
      setDoctors(docs.length > 0 ? docs : (usersRes || []));
      setToothRecords(toothRes || []);
      setImplants(implantRes || []);
      setServices(servicesRes || []);
    } catch (err) {
      console.error('MobilePatientProfile load:', err);
      toast.error(t('patientProfile.mobile.loadError'));
    } finally {
      setLoading(false);
    }
  }, [id, canImplants]);

  useEffect(() => { load(); }, [load, refreshTick]);

  /* ── financials ── */
  const financials = useMemo(() => {
    const pricedPlans = withOncePricing(plans);
    const accepted = pricedPlans.filter(isAcceptedPlan);
    const ledger = ledgerForPatient(payments, accepted, patient?.id);
    const plansTotal = accepted.reduce((sum, plan) => sum + (Number(plan.total_price) || 0), 0);
    return { incomes: ledger.paid, debt: ledger.debt, prepay: ledger.deposit, plansTotal };
  }, [payments, plans, patient?.id]);

  const planStepper = useMemo(
    () => buildPlanStepperGroups({ appointments, plans, implants, language }),
    [appointments, plans, implants, language],
  );
  const planRemainingTotal = useMemo(
    () => planLedgerRows(plans, payments).reduce((sum, row) => sum + row.debt, 0),
    [plans, payments],
  );

  /* ── plans: bitta reja = bitta karta (Reja N (#tishlar)) ── */
  const planCards = useMemo(() => {
    const numberOf = numberPlans(plans);
    const byId = new Map(planLedgerRows(plans, payments).map((row) => [String(row.plan.id), row]));
    const q = planSearch.trim().toLowerCase();
    return (plans || []).map((plan, idx) => {
      const number = numberOf(plan, idx);
      const title = planTitle(number, plan);
      const services = plan.services || [];
      const rows = !q || title.toLowerCase().includes(q) || String(plan.name || '').toLowerCase().includes(q)
        ? services
        : services.filter((svc) => `${svc.service_name || svc.name || ''} ${svc.tooth_number || ''} ${svc.doctor || ''}`.toLowerCase().includes(q));
      const hit = !q || rows.length > 0 || title.toLowerCase().includes(q) || String(plan.name || '').toLowerCase().includes(q);
      const ledger = byId.get(String(plan.id));
      const total = ledger?.total ?? planTotal(plan);
      const paid = ledger?.paid ?? 0;
      const accepted = ledger?.accepted ?? isAcceptedPlan(plan);
      return { plan, number, title, rows, hit, total, paid, debt: accepted ? (ledger?.debt ?? 0) : 0, status: planStatusKey(plan), locked: isPlanLocked(plan) };
    }).filter((card) => card.hit).sort((a, b) => b.number - a.number);
  }, [plans, payments, planSearch]);

  /* ── medical alerts ── */
  const medicalAlerts = useMemo(() => {
    if (!patient) return [];
    const fields = [patient.important_info, patient.comment, patient.notes].filter(Boolean).map(s => s.toLowerCase());
    const has = (term) => fields.some(f => f.includes(term));
    const alerts = [];
    // i18n-allow: stored clinical status
    if (has('lidokain') || has('lidocaine') || has('anestetik') || has('anesteziya')) alerts.push(t('patientProfile.lidocaineAllergy'));
    if (has('diabet') || has('diabetes') || has('qandli')) alerts.push(t('patientProfile.diabetes')); // i18n-allow: stored clinical status
    if (has('gipertoniya') || has('hypertension') || has('davlen')) alerts.push(t('patientProfile.hypertension')); // i18n-allow: stored clinical status
    return alerts;
  }, [patient, t]);

  /* ── age ── */
  const age = useMemo(() => {
    if (!patient?.birth_date) return null;
    const parsed = new Date(patient.birth_date);
    if (isNaN(parsed)) {
      const y = patient.birth_date.match(/\d{4}/);
      return y ? new Date().getFullYear() - parseInt(y[0]) : null;
    }
    const today = new Date();
    let a = today.getFullYear() - parsed.getFullYear();
    const m = today.getMonth() - parsed.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < parsed.getDate())) a--;
    return a;
  }, [patient?.birth_date]);

  const toothStatuses = useMemo(() => {
    const map = {};
    const assign = (fdiRaw, status, extra = {}) => {
      const fdi = String(fdiRaw || '').replace(/^#/, '').trim();
      if (!fdi || fdi === 'general') return;
      fdi.split(',').map(s => s.trim()).filter(Boolean).forEach((token) => {
        const id = fdiToInternalId(token);
        if (!id) return;
        const next = { status, fdi: token, illustrationKind: extra.illustrationKind, ...extra };
        const prev = map[id];
        const rank = { extracted: 6, implant: 5, crown: 4, completed: 3, caries: 2, in_progress: 1, planned: 0 };
        if (!prev || (rank[status] || 0) >= (rank[prev.status] || 0)) {
          map[id] = next;
          map[String(token)] = next;
        }
      });
    };

    (toothRecords || []).forEach((r) => {
      const blob = `${r.condition || ''} ${r.treatment || ''} ${r.status || ''} ${r.notes || ''}`;
      const st = inferStatus(blob) || (r.status && STATUS_LABEL_KEY[r.status] ? r.status : null);
      if (st) assign(r.tooth_number, st, { diagnosis: r.condition || r.treatment, illustrationKind: matchIllustrationKind(blob) || undefined });
    });

    (plans || []).forEach((plan) => {
      const planServices = plan.services || [];
      const planTooth = String(plan.tooth_number || '').trim();
      const items = planServices.length
        ? planServices
        : (planTooth ? [{ service_name: plan.name, status: plan.status, tooth_number: planTooth, category: plan.category }] : []);
      items.forEach((svc) => {
        const fdi = svc.tooth_number || svc.tooth_id || planTooth;
        const blob = `${svc.service_name || ''} ${svc.name || ''} ${plan.name || ''} ${svc.status || ''} ${plan.status || ''} ${svc.category || ''} ${plan.category || ''}`;
        const st = inferStatus(blob);
        if (st && fdi) assign(fdi, st, { diagnosis: svc.service_name || plan.name, illustrationKind: matchIllustrationKind(blob, svc.category || plan.category) || undefined });
      });
    });

    (implants || []).forEach((imp) => {
      implantRecordFdis(imp).forEach((num) => {
        const token = String(num).replace(/^#/, '').trim();
        if (!token) return;
        const id = fdiToInternalId(token);
        if (!id) return;
        const next = {
          status: 'implant',
          hasImplant: true,
          illustrationKind: 'implant',
          fdi: token,
          diagnosis: t('patientProfile.mobile.implant'),
        };
        map[id] = next;
        map[token] = next;
      });
    });

    return map;
  }, [plans, toothRecords, implants, t]);

  const nextAppointment = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcoming = (appointments || [])
      .filter((a) => {
        const st = (a.status || '').toLowerCase();
        if (st === 'cancelled' || st === 'canceled' || st === 'no-show') return false;
        const d = new Date(a.date || a.appointment_date || a.start_time);
        return !isNaN(d.getTime()) && d >= today;
      })
      .sort((a, b) => new Date(a.date || a.appointment_date) - new Date(b.date || b.appointment_date));
    return upcoming[0] || null;
  }, [appointments]);

  const selectedHistory = useMemo(() => {
    const fdi = String(selectedTooth?.fdi || '').trim();
    if (!fdi) return [];
    const items = [];

    (plans || []).forEach((plan) => {
      const planServices = plan.services || [];
      const planTooth = String(plan.tooth_number || '').trim();
      const planDateRaw = plan.updated_at || plan.created_date || plan.created_at || plan.date;
      const dateStr = formatShortDate(planDateRaw, dateLocale);
      const doctorName = (doctors || []).find((d) => String(d.id) === String(plan.doctor_id || plan.created_by))?.full_name
        || plan.doctor_name
        || '';

      planServices.forEach((s) => {
        const serviceTooth = String(s.tooth_number || s.tooth_id || planTooth || '').trim().replace(/^#/, '');
        if (serviceTooth !== fdi) return;
        items.push({
          id: `${plan.id}-${s.id || s.service_name}-${dateStr}`,
          date: dateStr,
          title: s.service_name || s.name || plan.name || t('patientProfile.treatmentPlanSingular'),
          meta: doctorName || t('patientProfile.mobile.planTag'),
          highlight: /karies|caries/i.test(`${s.service_name || ''} ${plan.name || ''}`),
        });
      });

      if (planServices.length === 0 && planTooth === fdi) {
        items.push({
          id: `plan-${plan.id}`,
          date: dateStr,
          title: plan.name || plan.title || t('patientProfile.treatmentPlanSingular'),
          meta: doctorName || t('patientProfile.mobile.planTag'),
          highlight: /karies|caries/i.test(plan.name || ''),
        });
      }
    });

    (toothRecords || [])
      .filter((r) => String(r.tooth_number) === fdi)
      .forEach((r) => {
        items.push({
          id: `rec-${r.id}`,
          date: formatShortDate(r.created_date || r.updated_at, dateLocale),
          title: [r.condition, r.treatment].filter(Boolean).join(' · ') || r.notes || t('patientProfile.mobile.newEntry'),
          meta: r.doctor || '',
          highlight: /karies|caries/i.test(`${r.condition} ${r.treatment}`),
        });
      });

    return items.slice(0, 12);
  }, [plans, toothRecords, doctors, selectedTooth, dateLocale, t]);

  useEffect(() => {
    if (selectedTooth) return;
    const notable = Object.entries(toothStatuses).find(([key, val]) => (
      /^\d+$/.test(key) && val?.status && val.status !== 'healthy'
    ));
    if (notable) {
      setSelectedTooth({ id: fdiToInternalId(notable[0]), fdi: String(notable[0]) });
    }
  }, [toothStatuses, selectedTooth]);

  const tabs = useMemo(() => ([
    { id: 'main',     label: t('patientProfile.tabs.chartCard') },
    { id: 'plan',     label: t('patientProfile.tabs.planShort') },
    { id: 'tarix',    label: t('patientProfile.tabs.historyShort') },
    { id: 'payments', label: t('patientProfile.tabs.payShort') },
    ...(canImplants ? [{ id: 'implant', label: t('patientProfile.tabs.implantShort') }] : []),
  ]), [t, canImplants]);

  /* ── avatar ── */
  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoUploading(true);
    try {
      const dataUrl = await compressPatientPhoto(file);
      const saved = await base44.entities.Patient.update(id, { photo_url: dataUrl }, { silent: true });
      const photo = saved?.photo_url || dataUrl;
      setPatient(prev => {
        const next = prev ? { ...prev, photo_url: photo } : prev;
        patientRef.current = next;
        return next;
      });
      toast.success(t('patientProfile.mobile.photoUpdated'));
    } catch { toast.error(t('patientProfile.mobile.photoError')); }
    finally { setPhotoUploading(false); e.target.value = ''; }
  };

  /* ── open pay modal ── */
  const openPayModal = useCallback((prefillCategory = 'Treatment', prefillNotes = '', prefillAmount = '') => {
    const docId = resolveDoctorId(patient, plans, doctors, user, isDoctor);
    setPayPlanId('');
    setPayMode(prefillAmount ? 'plan' : 'services');
    setPaySelKeys([]);
    setPaySvcIdx([]);
    setPayForm({
      type: 'Income',
      amount: prefillAmount ? String(prefillAmount) : '', // audit: don't prefill the whole debt
      method: 'Cash',
      category: prefillCategory,
      date: getLocalDT(),
      notes: prefillNotes,
      doctor_id: docId || doctors[0]?.id || ''
    });
    setPayModalOpen(true);
  }, [patient, plans, doctors, user, isDoctor, financials.debt]);

  /* services mode: amount = selected open services; marking only within one plan */
  const applyPaySelection = (keys, rows) => {
    setPaySelKeys(keys);
    const picked = rows.filter(r => keys.includes(r.key));
    const total = picked.reduce((sum, r) => sum + r.amount, 0);
    const planIds = [...new Set(picked.map(r => r.planId))];
    const one = planIds.length === 1 ? planIds[0] : '';
    setPayPlanId(one);
    setPaySvcIdx(one ? picked.map(r => r.idx) : []);
    // i18n-allow: stored payment note
    setPayForm(p => ({ ...p, type: 'Income', amount: total > 0 ? String(Math.round(total)) : '', notes: picked.length ? `To'lov: ${picked.map(r => r.name).join(', ')}` : '' }));
  };

  /* ── save payment ── */
  const handleSavePay = async () => {
    if (payingSavingRef.current || !payForm.amount) { toast.error(t('patientProfile.installments.enterAmountPlaceholder')); return; }
    if (id === 'patient-y2ii8ynf2') { toast.error(t('patientProfile.mobile.testPatientLocked')); return; }
    payingSavingRef.current = true;
    setPayingSaving(true);
    try {
      const amount = Number(String(payForm.amount).replace(/\D/g, ''));
      const txId = payTxRef.current || (payTxRef.current = `pay_${id}_${Date.now()}`);
      const savedRow = {
        id: txId, patient_id: id, patient_name: patient?.full_name,
        type: payForm.type, amount,
        method: payForm.method, category: payForm.category,
        date: payForm.date || new Date().toISOString(), notes: payForm.notes, doctor_id: payForm.doctor_id,
      };
      await base44.entities.Payment.create(savedRow, { silent: true });
      const nextPayments = [savedRow, ...(payments || []).filter((row) => row.id !== txId)];
      const ledgerNow = ledgerForPatient(nextPayments, plans || [], id);
      const statsPatch = { total_paid: ledgerNow.paid, total_debt: ledgerNow.debt };
      const slices = (payForm.type || 'Income').toLowerCase() === 'income'
        ? allocateInvoicePayment(plans, amount, payPlanId)
        : [];
      try {
        await base44.entities.Patient.update(id, statsPatch, { silent: true });
      } catch (balanceErr) {
        console.error('Patient balance update error:', balanceErr);
        toast.warning(t('payments.balanceUpdateFailed'));
      }
      try {
        await Promise.all(slices.map((slice) => {
          const patch = { paid_amount: slice.paid_amount };
          const plan = plans.find(p => p.id === slice.id);
          if (plan && payPlanId && plan.id === payPlanId && paySvcIdx.length) {
            const svcs = JSON.parse(JSON.stringify(plan.services || []));
            paySvcIdx.forEach(i => { if (svcs[i]) svcs[i].payment_status = 'paid'; });
            patch.services = svcs;
          }
          return base44.entities.TreatmentPlan.update(slice.id, patch, { silent: true });
        }));
      } catch (planErr) {
        console.error('Plan update error:', planErr);
        toast.warning(t('payments.planUpdateFailed'));
      }
      setPayments(nextPayments);
      setPlans((prev) => (prev || []).map((plan) => {
        const slice = slices.find((row) => row.id === plan.id);
        if (!slice) return plan;
        const next = { ...plan, paid_amount: slice.paid_amount };
        if (payPlanId && plan.id === payPlanId && paySvcIdx.length) {
          const svcs = JSON.parse(JSON.stringify(plan.services || []));
          paySvcIdx.forEach(i => { if (svcs[i]) svcs[i].payment_status = 'paid'; });
          next.services = svcs;
        }
        return next;
      }));
      setPatient(prev => prev ? { ...prev, ...statsPatch } : prev);
      payTxRef.current = '';
      toast.success(t('patientProfile.mobile.paymentSaved'));
      setPayModalOpen(false);
      setPayPlanId('');
    } catch (err) { console.error(err); toast.error(t('clinical.saveError')); }
    finally { payingSavingRef.current = false; setPayingSaving(false); }
  };

  /* ── save note ── */
  const handleSaveNote = async () => {
    if (!noteText.trim()) return;
    setNotesSaving(true);
    try {
      const existing = patient?.notes || '';
      const stamp = new Date().toLocaleDateString('uz-UZ');
      const updated = existing ? `${existing}\n\n[${stamp}] ${noteText.trim()}` : `[${stamp}] ${noteText.trim()}`;
      await base44.entities.Patient.update(id, { notes: updated }, { silent: true });
      setPatient(prev => prev ? { ...prev, notes: updated } : prev);
      setNoteText('');
      toast.success(t('patientProfile.mobile.noteSaved'));
    } catch { toast.error(t('clinical.saveError')); }
    finally { setNotesSaving(false); }
  };

  /* ── back ── */
  const handleBack = useProfileBack('/patients');

  const clinicLabel = clinicName && clinicName !== 'EvroDent'
    ? clinicName
    : t('patientProfile.mobile.clinicFallback');

  /* ── LOADING ── */
  if (loading) return (
    <div className="min-h-screen bg-[#F3F6F8] flex flex-col">
      <div className="px-4 pb-8" style={{ paddingTop: 'max(12px, var(--app-safe-top))', background: 'linear-gradient(165deg, #0f766e 0%, #14b8a6 55%, #0d9488 100%)' }}>
        <div className="flex items-center justify-between py-2">
          <div className="w-9 h-9 bg-white/20 rounded-full animate-pulse" />
          <div className="w-36 h-4 bg-white/20 rounded animate-pulse" />
          <div className="w-9 h-9 bg-white/20 rounded-full animate-pulse" />
        </div>
        <div className="h-10 bg-white/15 rounded-2xl mt-4 animate-pulse" />
      </div>
      <div className="px-3 -mt-4 grid grid-cols-3 gap-2">
        {[1, 2, 3].map(i => <div key={i} className="h-20 bg-white rounded-2xl animate-pulse shadow-sm" />)}
      </div>
    </div>
  );

  if (!patient) return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4 px-6">
      <div className="w-16 h-16 bg-rose-100 rounded-full flex items-center justify-center">
        <XCircle className="w-8 h-8 text-rose-500" />
      </div>
      <p className="text-slate-700 font-bold text-lg">{t('patientProfile.mobile.patientNotFound')}</p>
      <button onClick={handleBack} className="px-5 py-2.5 text-white rounded-xl font-bold text-sm" style={{ background: TEAL }}>
        {t('patientProfile.mobile.goBack')}
      </button>
    </div>
  );

  const phoneHref = patient.phone ? `tel:${String(patient.phone).replace(/\D/g, '')}` : null;

  /* profile-redesign-1012 helpers (plain values; computed after loading guards) */
  const isSvcDone = (svc) => svc?.status === 'completed' || isDoneStatus(svc?.status);
  const dateBlock = (raw) => {
    const d = parseSafeDate(raw);
    if (!d) return null;
    const months = language === 'ru' ? RU_SHORT_MONTHS : language === 'en' ? EN_SHORT_MONTHS : UZ_SHORT_MONTHS;
    return { day: String(d.getDate()).padStart(2, '0'), month: months[d.getMonth()], year: d.getFullYear() };
  };
  const DateBlock = ({ raw }) => {
    const b = dateBlock(raw);
    return (
      <div className="w-12 shrink-0 rounded-xl bg-slate-50 border border-slate-100 py-1.5 text-center leading-tight">
        {b ? (<><p className="text-[16px] font-black text-slate-900">{b.day}</p><p className="text-[10px] font-semibold text-slate-500">{b.month}</p><p className="text-[10px] font-semibold text-slate-400">{b.year}</p></>) : <p className="text-[11px] text-slate-400 py-2">—</p>}
      </div>
    );
  };
  const historyItems = [
    ...appointments.map((a) => ({
      key: `a-${a.id}`, kind: 'appt', raw: a, date: a.date || a.appointment_date,
      title: a.service_name || a.type || t('patientProfile.mobile.apptAction'),
      doctor: a.doctor_name || a.doctor, note: appointmentNoteDisplay(a.notes, plans),
      tooth: a.tooth_number, time: formatAppointmentTime(a), price: Number(a.price) || 0, status: a.status,
    })),
    ...(plans || []).flatMap((pl) => (pl.services || []).filter(isSvcDone).map((svc, i) => ({
      key: `d-${pl.id}-${i}`, kind: 'done', date: svc.completed_date || svc.completed_at || svc.date || pl.updated_date || pl.created_date,
      title: svc.service_name || svc.name || t('patientProfile.mobile.treatmentFallback'), doctor: svc.doctor || pl.doctor_name, note: svc.notes || '',
      tooth: svc.tooth_number, price: Number(svc.price) || 0, status: 'Completed',
    }))),
  ].sort((x, y) => (parseSafeDate(y.date)?.getTime() || 0) - (parseSafeDate(x.date)?.getTime() || 0));
  const startPlanStep = async (plan, idx) => {
    try {
      await setPlanStepInProgress(plan, idx);
      toast.success(t('patientProfile.mobile.stepStarted'));
      await load();
    } catch (error) {
      console.error('Start plan step error:', error);
      toast.error(t('patientProfile.mobile.stepUpdateError'));
    }
  };
  const payTotal = (Number(financials.incomes) || 0) + (Number(financials.debt) || 0);
  const payPct = payTotal > 0 ? Math.min(100, Math.round(((Number(financials.incomes) || 0) / payTotal) * 100)) : 0;
  const compactMln = (n) => {
    const v = Number(n) || 0;
    if (v >= 1e6) return `${(Math.round(v / 1e5) / 10).toString()}M`;
    if (v >= 1e3) return `${Math.round(v / 1e3)}K`;
    return String(Math.round(v));
  };
  const IMPLANT_STATUS = {
    planned: { label: t('patientProfile.mobile.planned'), cls: 'bg-blue-50 text-blue-700' },
    placed: { label: t('implants.status.placed'), cls: 'bg-emerald-50 text-emerald-700' },
    healing: { label: t('patientProfile.mobile.healingPeriod'), cls: 'bg-amber-50 text-amber-700' },
    osseointegration: { label: t('patientProfile.mobile.healingPeriod'), cls: 'bg-amber-50 text-amber-700' },
    loaded: { label: t('patientProfile.mobile.crownPlaced'), cls: 'bg-emerald-50 text-emerald-700' },
    completed: { label: t('patientProfile.statusDone'), cls: 'bg-emerald-50 text-emerald-700' },
    failed: { label: t('patientProfile.mobile.implantFailed'), cls: 'bg-rose-50 text-rose-700' },
  };

  const advanceStep = async (step) => {
            const plan = (plans || []).find((p) => String(p.id) === String(step?.planId));
            try {
              await setPlanStepInProgress(plan, step?.serviceIndex);
            } catch (error) {
              console.error('Advance plan step error:', error);
              toast.error(t('patientProfile.mobile.stepUpdateError'));
              return false;
            }
            toast.success(t('patientProfile.mobile.nextStepStarted', { title: step?.title || t('patients.wizard.stage') }));
            try {
              await load();
            } catch (reloadError) {
              console.error('Plan reload after advance failed:', reloadError);
            }
            return true;
  };

  const planTabJsx = (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="min-w-0"><h2 className="text-[18px] font-extrabold text-[#0f1f4b]">{t('patientProfile.mobile.plansTitle')} ({treatmentPlanCount(plans)})</h2><p className="text-[12px] font-medium text-slate-500">{t('patientProfile.mobile.plansHint')}</p></div>
                  <button onClick={() => setTreatModalOpen(true)} className="flex items-center gap-1.5 px-3.5 h-11 text-white rounded-xl text-[13px] font-semibold active:scale-95 transition-transform bg-[#0f9a72] shrink-0">
                    <Plus className="w-4 h-4" />{t('patientProfile.mobile.newPlanAction')}
                  </button>
                </div>

                {plans.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-100 p-10 text-center shadow-xs">
                    <ClipboardList className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                    <p className="text-slate-500 font-bold text-sm">{t('patientProfile.mobile.emptyPlans')}</p>
                    <button onClick={() => setTreatModalOpen(true)} className="mt-4 px-5 py-2.5 text-white rounded-xl text-xs font-bold active:scale-95 transition-transform" style={{ background: TEAL }}>
                      + {t('patientProfile.mobile.addPlan')}
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                      <input
                        type="text"
                        value={planSearch}
                        onChange={(e) => setPlanSearch(e.target.value)}
                        placeholder={t('patientProfile.mobile.searchPlan')}
                        className="w-full pl-11 pr-3 h-12 bg-white border border-slate-200 rounded-2xl text-[14px] font-medium focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                      />
                    </div>
                    <button type="button" onClick={() => setPlanOpenOnly((v) => !v)} aria-pressed={planOpenOnly} title={t('patientProfile.mobile.onlyOpenPlans')}
                      className={cn('w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0', planOpenOnly ? 'bg-teal-50 border-teal-200 text-teal-700' : 'bg-white border-slate-200 text-slate-600')}>
                      <SlidersHorizontal className="w-5 h-5" />
                    </button>
                  </div>
                )}
                {plans.length > 0 && planCards.length === 0 && (
                  <p className="text-center text-xs font-semibold text-slate-400 py-8">{t('patientProfile.mobile.noTreatments')}</p>
                )}
                {plans.length > 0 && planCards.filter(({ plan }) => !planOpenOnly || !['completed', 'bajarildi'].includes(String(plan.status || '').toLowerCase())).map(({ plan, title, rows, total, paid, debt, status, locked }) => { // i18n-allow: stored clinical status
                  const isExpanded = planSearch.trim() ? true : expandedPlan === plan.id;
                  const services = plan.services || [];
                  const completedSvcs = services.filter(s => s.status === 'completed' || s.payment_status === 'paid').length;
                  const progress = services.length > 0 ? Math.round((completedSvcs / services.length) * 100) : 0;

                  const planStatus = (plan.status || '').toLowerCase();
                  const statusInfo =
                    // i18n-allow: stored clinical status
                    planStatus === 'completed' || planStatus === 'bajarildi'
                      ? { label: t('patientProfile.mobile.completed'), cls: 'bg-emerald-100 text-emerald-700' }
                    : planStatus === 'in_progress' || planStatus === 'jarayonda'
                      ? { label: t('patientProfile.mobile.inProgress'), cls: 'bg-amber-100 text-amber-700' }
                    : planStatus === 'planned' || planStatus === 'rejalashtirilgan'
                      ? { label: t('patientProfile.mobile.planned'), cls: 'bg-cyan-100 text-cyan-700' }
                    : { label: t('patients.new'), cls: 'bg-slate-100 text-slate-600' };

                  return (
                    <div key={plan.id} className="bg-white rounded-[20px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] overflow-hidden">
                      <button className="w-full px-3.5 pt-3.5 pb-2 text-left flex items-start gap-3 active:bg-slate-50 transition-colors" onClick={() => setExpandedPlan(isExpanded ? null : plan.id)}>
                        <div className="w-12 h-12 rounded-2xl bg-cyan-50 border border-cyan-100 flex items-center justify-center shrink-0">
                          <Stethoscope className="w-6 h-6 text-[#14b8a6]" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-[15px] font-bold text-slate-900 leading-snug flex items-center gap-1.5 min-w-0">
                              <span className="wrap-words">{title}</span>
                              {locked && (
                                <span data-testid="plan-locked-icon" title={PLAN_LOCKED_TOOLTIP} aria-label={PLAN_LOCKED_BADGE} className="inline-flex items-center shrink-0 text-amber-600">
                                  <Lock className="w-4 h-4" />
                                </span>
                              )}
                            </p>
                            <ChevronRight className={cn('w-4 h-4 text-slate-400 shrink-0 transition-transform mt-0.5', isExpanded && 'rotate-90')} />
                          </div>
                          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                            <span className={`text-[11.5px] font-semibold px-2 py-0.5 rounded-md ${statusInfo.cls}`}>{statusInfo.label}</span>
                            <span className="text-[11.5px] font-medium text-slate-500">
                              {formatStandardDate(plan.created_date || plan.date)} · {t('patients.wizard.servicesCount', { count: services.length })}
                            </span>
                          </div>
                        </div>
                      </button>
                      <div className="px-3.5 pb-2">
                          <div className="grid grid-cols-3 gap-2">
                            <div className="min-w-0 rounded-xl border border-slate-200/80 px-1.5 py-2">
                              <p className="text-[10.5px] font-bold text-slate-700 uppercase">{t('common.total')}</p>
                              <p className="text-[12px] font-extrabold text-slate-900 leading-tight mt-0.5 whitespace-normal break-words">{formatCurrency(total)}</p>
                            </div>
                            <div className="min-w-0 rounded-xl border border-slate-200/80 px-1.5 py-2">
                              <p className="text-[10.5px] font-bold text-emerald-600 uppercase">{t('patientProfile.mobile.paid')}</p>
                              <p className="text-[12px] font-extrabold text-emerald-600 leading-tight mt-0.5 whitespace-normal break-words">{formatCurrency(paid)}</p>
                            </div>
                            <div className="min-w-0 rounded-xl border border-slate-200/80 px-1.5 py-2">
                              <p className={`text-[10.5px] font-bold uppercase ${debt > 0 ? 'text-rose-600' : 'text-slate-500'}`}>{t('common.debt')}</p>
                              <p className={`text-[12px] font-extrabold leading-tight mt-0.5 whitespace-normal break-words ${debt > 0 ? 'text-rose-600' : 'text-slate-500'}`}>{formatCurrency(debt)}</p>
                            </div>
                          </div>
                          <div className="mt-3">
                            <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium mb-1">
                              <span>{t('patientProfile.mobile.servicesProgress', { done: completedSvcs, total: services.length })}</span>
                              <span>{progress}%</span>
                            </div>
                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full rounded-full transition-all" style={{ width: `${progress}%`, background: 'linear-gradient(90deg, #2dd4bf, #14b8a6)' }} />
                            </div>
                          </div>
                      </div>

                      {services.length > 0 && (
                        <div className="px-3.5 pb-2" data-testid="plan-main-services">
                          <p className="text-[11.5px] font-semibold text-slate-600 mb-1.5">{t('patientProfile.mobile.planServices')}</p>
                          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                            {services.slice(0, 3).map((svc, i) => {
                              const fdi = String(svc.tooth_number || '').match(/\d{2}/)?.[0];
                              const img = fdi ? getToothIllustrationSrc(fdi, 'healthy') : null;
                              return (
                                <span key={svc.id || i} className={cn('shrink-0 inline-flex items-center gap-1.5 h-12 pl-1.5 pr-2.5 rounded-xl border', isSvcDone(svc) ? 'border-emerald-100 bg-emerald-50' : 'border-slate-200/80 bg-white')}>
                                  {img ? <img src={img} alt="" className="w-6 h-10 object-contain" /> : null}
                                  <span className="flex flex-col leading-tight">
                                    <b className="text-[12px] text-slate-900">{svc.tooth_number || '—'}</b>
                                    <span className="text-[11px] text-slate-500 max-w-[4.5rem] truncate">{svc.service_name || svc.name}</span>
                                  </span>
                                </span>
                              );
                            })}
                            {services.length > 3 && (
                              <>
                                <button type="button" onClick={() => setExpandedPlan(plan.id)} aria-label={t('patientProfile.mobile.allServices')} className="shrink-0 w-10 h-12 rounded-xl border border-slate-200/80 bg-white text-slate-500 inline-flex items-center justify-center"><MoreHorizontal className="w-4 h-4" /></button>
                                <button type="button" onClick={() => setExpandedPlan(plan.id)} className="shrink-0 inline-flex items-center h-12 px-3 rounded-xl bg-blue-50 text-blue-600 text-[11.5px] font-semibold">{t('patientProfile.mobile.moreServices', { count: services.length - 3 })}</button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                      {(() => {
                        const nextIdx = services.findIndex((svc) => !isSvcDone(svc) && svc.status !== 'in_progress');
                        const inProgress = services.some((svc) => svc.status === 'in_progress');
                        return (
                          <div className="px-3.5 pb-3.5 pt-1.5 grid grid-cols-2 gap-2">
                            <button type="button" onClick={() => setExpandedPlan(isExpanded ? null : plan.id)} className="h-12 rounded-xl bg-slate-100 text-slate-600 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]">
                              <Eye className="w-4 h-4" />{isExpanded ? t('common.close') : t('patientProfile.mobile.viewDetails')}
                            </button>
                            {nextIdx >= 0 ? (
                              <button type="button" data-testid="plan-start-step" onClick={() => startPlanStep(plan, nextIdx)} className="h-12 rounded-xl bg-[#0f8f63] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]">
                                <Play className="w-4 h-4 fill-white" />{inProgress ? t('patients.wizard.nextStep') : t('patientProfile.mobile.startTreatment')}
                              </button>
                            ) : (
                              <button type="button" onClick={() => openPayModal()} className="h-11 rounded-xl bg-emerald-600 text-white text-[12px] font-black inline-flex items-center justify-center gap-1.5 active:scale-[0.98]">
                                <CreditCard className="w-4 h-4" />{t('patientProfile.mobile.payAction')}
                              </button>
                            )}
                          </div>
                        );
                      })()}

                      <AnimatePresence>
                        {isExpanded && (
                          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden border-t border-slate-100">
                            <div className="px-4 py-3 space-y-1.5 bg-slate-50/60">
                              {services.length > 0 && services.map((svc, idx) => (!rows.includes(svc) ? null : (
                                <div key={svc.id || idx} className="flex flex-wrap items-center gap-2 py-1.5">
                                  <div className={cn('w-5 h-5 rounded-full flex items-center justify-center shrink-0', (svc.status === 'completed' || svc.payment_status === 'paid') ? 'bg-emerald-500' : 'bg-slate-200')}>
                                    {(svc.status === 'completed' || svc.payment_status === 'paid') ? <Check className="w-3 h-3 text-white" /> : <div className="w-2 h-2 rounded-full bg-slate-400" />}
                                  </div>
                                  <div className="flex-1 min-w-[8rem]">
                                    <p className="wrap-words text-xs font-bold text-slate-800">{svc.service_name || svc.name}</p>
                                    <p className="text-[10px] text-slate-400 truncate">
                                      {svc.tooth_number ? `#${svc.tooth_number}` : '—'}
                                      {(svc.doctor || plan.doctor_name) ? ` · ${formatDoctorName(svc.doctor || plan.doctor_name)}` : ''}
                                      {' · '}{(svc.status === 'completed' || svc.payment_status === 'paid' || isDoneStatus(svc.status)) ? t('patientProfile.mobile.done') : (svc.status === 'in_progress' ? t('patientProfile.mobile.inProgress') : t('patientProfile.mobile.inPlan'))}
                                    </p>
                                  </div>
                                  {svc.price > 0 && <span className="text-xs font-black text-slate-700 font-mono shrink-0">{formatCurrency(svc.price)}</span>}
                                  <button
                                    type="button"
                                    onClick={() => setInvoicePlan({ ...plan, paid_amount: paid })}
                                    className="shrink-0 rounded-lg bg-slate-900 px-2 py-1 text-[10px] font-black text-white"
                                  >
                                    {t('patientProfile.invoiceBtn')}
                                  </button>
                                  <button
                                    type="button"
                                    data-testid="treatment-delete"
                                    onClick={() => setPendingDelete({
                                      planId: plan.id,
                                      serviceIndex: idx,
                                      serviceName: svc.service_name || svc.name,
                                      toothNumber: svc.tooth_number,
                                      price: svc.price,
                                      paidAmount: Math.max(Number(plan.paid_amount) || 0, plans.length === 1 ? Number(financials.incomes) || 0 : 0),
                                    })}
                                    className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-black text-rose-700"
                                  >
                                    {t('common.delete')}
                                  </button>
                                </div>
                              )))}
                              {plan.discount_amount > 0 && (
                                <div className="flex items-center justify-between py-1.5 border-t border-slate-200 mt-1">
                                  <span className="text-[10px] font-bold text-purple-600">{t('patientProfile.discount')}</span>
                                  <span className="text-xs font-black text-purple-600">-{formatCurrency(plan.discount_amount)}</span>
                                </div>
                              )}
                              <div className="flex items-center justify-between py-1.5 border-t border-slate-200">
                                <span className="text-[10px] font-black text-slate-700 uppercase">{t('common.total')}</span>
                                <span className="text-sm font-black text-slate-900 font-mono">{formatCurrency(plan.total_price)}</span>
                              </div>
                              <button onClick={() => openPayModal()} className="w-full py-2.5 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-transform mt-1" style={{ background: TEAL }}>
                                <CreditCard className="w-3.5 h-3.5" />{t('patientProfile.mobile.payAction')}
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}

              </div>
  );
  const notesJsx = (
                <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-4 space-y-3">
                  <p className="text-xs font-bold text-slate-500">{t('patientProfile.tabs.notes')}</p>
                  <textarea
                    value={noteText}
                    onChange={e => setNoteText(e.target.value)}
                    placeholder={t('patientProfile.mobile.notePlaceholder')}
                    rows={3}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 font-medium resize-none focus:outline-none focus:ring-2 focus:ring-[#14b8a6]/30 focus:border-[#14b8a6] transition-all placeholder:text-slate-400"
                  />
                  <button
                    onClick={handleSaveNote}
                    disabled={!noteText.trim() || notesSaving}
                    className="w-full py-3 disabled:opacity-50 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 active:scale-95 transition-all"
                    style={{ background: TEAL }}
                  >
                    {notesSaving ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <><FileText className="w-4 h-4" />{t('common.save')}</>}
                  </button>
                  {patient.notes ? (
                    <div className="space-y-2 pt-1">
                      {patient.notes.split('\n\n').filter(Boolean).reverse().slice(0, 5).map((block, i) => (
                        <div key={i} className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                          <p className="text-xs text-slate-700 font-medium leading-relaxed whitespace-pre-wrap">{block}</p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
  );

  /* ── RENDER ── */
  return (
    <div
      className="bg-[#F3F6F8] flex flex-col w-full min-w-0 max-w-none"
      style={{ minHeight: 'calc(var(--app-vvh, 100dvh) - 54px - var(--mobile-dock-clearance))' }}
    >

      {isMain ? (
      <>
      {/* TOP BAR (design-impl-1012 / audit 03) */}
      <div
        data-patient-header="true"
        className="bg-[#F3F6F8]/95"
        style={{ paddingTop: 'var(--app-safe-top)' }}
      >
        <div className="sticky top-0 z-40 flex items-center gap-2 px-3 min-h-[60px] h-auto py-1.5 bg-[#F3F6F8]">
          <button type="button" onClick={handleBack} aria-label={t('patientProfile.backToList')}
            className="w-11 h-11 rounded-xl bg-white border border-slate-100 text-slate-800 flex items-center justify-center shrink-0 active:scale-95">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <p className="flex-1 min-w-0 wrap-words text-[17px] font-extrabold text-slate-900 leading-tight" data-testid="profile-bar-name">{patient.full_name}</p>
          {phoneHref ? (
            <a href={phoneHref} aria-label={t('patientProfile.call')} className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-600/30 active:scale-95">
              <Phone className="w-5 h-5" />
            </a>
          ) : null}
          {patient.phone ? (
            <a href={`https://t.me/+${(() => { const d = String(patient.phone).replace(/\D/g, ''); return d.startsWith('998') ? d : '998' + d; })()}`} target="_blank" rel="noreferrer" aria-label="Telegram"
              className="w-11 h-11 rounded-xl bg-sky-50 border border-sky-100 text-sky-600 flex items-center justify-center shrink-0 active:scale-95">
              <Send className="w-5 h-5" />
            </a>
          ) : null}
          <button type="button" onClick={() => setPatientModalOpen(true)} aria-label={t('common.edit')}
            className="w-11 h-11 rounded-xl bg-white border border-slate-100 text-blue-600 flex items-center justify-center shrink-0 active:scale-95">
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* IDENTITY CARD */}
      <div className="px-2 pt-1 min-[430px]:px-3">
        <div className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] px-2 py-2.5 min-[430px]:px-3">
            <div className="flex items-start gap-2 min-[430px]:gap-2.5">
            <button type="button" onClick={() => document.getElementById('mob-avatar-input')?.click()}
              className="w-12 h-12 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center text-[16px] font-bold shrink-0 overflow-hidden"
              title={t('patientProfile.uploadPhoto')}>
              {patient.photo_url
                ? <img src={patient.photo_url} alt="" className="w-full h-full object-cover" />
                : (photoUploading ? <Camera className="w-5 h-5" /> : getInitials(patient.full_name))}
            </button>
            <input id="mob-avatar-input" data-testid="profile-photo-input" type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <button type="button" onClick={() => setPatientModalOpen(true)} className="min-w-[115px] flex-1 text-left">
                  <h1 className="min-w-[115px] flex-1 break-words text-[17px] font-extrabold leading-tight text-slate-900">{patient.full_name}</h1>
                </button>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {financials.debt > 0 && (
                    <button type="button" data-testid="profile-debt-banner"
                      onClick={() => { setActiveTab('payments'); requestAnimationFrame(() => tabPanelRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })); }}
                      className="compact-hit inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-rose-600 px-1.5 py-1 text-[11px] font-extrabold leading-none text-white tabular-nums active:scale-[0.98]">
                      {t('patientProfile.mobile.debt')}: {formatCurrency(financials.debt)}
                    </button>
                  )}
                  {financials.prepay > 0 && (
                    <span data-testid="profile-advance" className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold leading-tight text-white tabular-nums">
                      {t('patientProfile.mobile.advanceAmount', { amount: formatCurrency(financials.prepay) })}
                    </span>
                  )}
                </div>
              </div>
              <p className="mt-0.5 wrap-words text-[12px] font-medium text-slate-500" data-testid="patient-card-header-meta">
                {[patientGenderLabel(patient.gender, language), age != null ? t('common.yearsOldCount', { age }) : null, formatBirthDate(patient.birth_date) || null].filter(Boolean).join(' · ') || t('common.noData')}
              </p>
            </div>
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-[12px] min-w-0">
            {patient.phone ? (
              <span className="inline-flex items-center gap-1 font-bold text-blue-700 tabular-nums shrink-0">
                <a href={phoneHref} className="inline-flex items-center gap-1 min-h-[28px]"><Phone className="w-3.5 h-3.5" />{formatPhone(patient.phone)}</a>
                <button type="button" aria-label={t('patientProfile.mobile.copyPhone')} onClick={() => { try { navigator.clipboard.writeText(patient.phone); toast.success(t('patientProfile.mobile.phoneCopied')); } catch { /* ignore */ } }} className="w-7 h-7 -ml-0.5 flex items-center justify-center text-slate-400"><Copy className="w-3.5 h-3.5" /></button>
              </span>
            ) : <span className="inline-flex items-center gap-1 font-semibold text-slate-400 shrink-0"><Phone className="w-3.5 h-3.5" />{t('patientProfile.mobile.noPhone')}</span>}
            {clinicLabel && <span className="inline-flex items-center gap-1 text-slate-500 min-w-0 border-l border-slate-200 pl-2"><MapPin className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{clinicLabel}</span></span>}
          </div>
          <div className="mt-1.5 grid grid-cols-4 gap-1" data-testid="profile-allergy-row">
            {(() => {
              const allergy = savedAllergyText(patient);
              const noteCount = String(patient.notes || '').split('\n\n').filter((x) => x.trim()).length;
              const blood = patient.blood_group || patient.blood_type || '';
              const chip = 'rounded-lg px-1 py-1 min-h-[42px] flex flex-col items-center justify-center gap-0.5 text-center active:scale-[0.98]';
              return (
                <>
                  <button type="button" onClick={() => setPatientModalOpen(true)} className={cn(chip, allergy ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800')}>
                    {allergy ? <ShieldAlert className="w-3.5 h-3.5 shrink-0" /> : <ShieldCheck className="w-3.5 h-3.5 shrink-0" />}
                    <span className="wrap-words text-[11px] font-semibold leading-tight">{allergy ? allergy : t('patientProfile.mobile.noAllergy')}</span>
                  </button>
                  <div className={cn(chip, 'bg-slate-50 text-slate-600')}>
                    <Smile className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[11px] font-medium leading-tight">{t('patientProfile.mobile.permanentFdi')}</span>
                  </div>
                  <button type="button" onClick={() => setPatientModalOpen(true)} className={cn(chip, 'bg-slate-50 text-slate-600')}>
                    <Droplet className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                    <span className="leading-tight min-w-0"><span className="block text-[11px]">{t('patientProfile.mobile.bloodGroup')}</span><span className="block text-[11px] font-bold text-slate-800 truncate">{blood || '—'}</span></span>
                  </button>
                  <button type="button" onClick={() => setMainSub(mainSub === 'notes' ? 'chart' : 'notes')} className={cn(chip, 'bg-slate-50 text-slate-600')}>
                    <StickyNote className="w-3.5 h-3.5 shrink-0 text-blue-500" />
                    <span className="leading-tight"><span className="block text-[11px]">{t('patientProfile.tabs.noteShort')}</span><span className="block text-[11px] font-bold text-slate-800">{noteCount ? `${noteCount}` : t('patientProfile.mobile.none')}</span></span>
                  </button>
                </>
              );
            })()}
          </div>
        </div>
      </div>

      {/* PILL TABS */}
      <div className="sticky top-[60px] z-30 bg-[#F3F6F8] px-3 py-1.5">
        <div className="flex flex-nowrap gap-1.5 overflow-x-auto no-scrollbar" data-testid="profile-pill-tabs">
          {tabs.map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button key={tab.id} type="button"
                onClick={() => { setActiveTab(tab.id); requestAnimationFrame(() => { const m = document.querySelector('main'); if (m) m.scrollTop = 0; }); }}
                className={cn('shrink-0 min-h-9 px-3 text-[13px] leading-tight font-semibold rounded-full transition-colors', isActive ? 'bg-[#d6f5ea] text-[#0f6b55]' : 'bg-white text-slate-500 border border-slate-100')}>
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
      {(nextAppointment || appointments?.length > 0) && (
        <p className="px-4 mt-1 text-[12px] font-semibold text-slate-500">
          {t('patientProfile.mobile.nextAppointment')}: {nextAppointment
            ? <b className="text-blue-700">{formatStandardDate(nextAppointment.date || nextAppointment.appointment_date)}{formatAppointmentTime(nextAppointment) ? ` · ${formatAppointmentTime(nextAppointment)}` : ''}</b>
            : <b className="text-slate-600">{t('patientProfile.mobile.notPlanned')}</b>}
        </p>
      )}

      <div className="px-3 pt-2 pb-3 space-y-3">
        <ToothChartCard
          patient={patient}
          plans={plans}
          payments={payments}
          appointments={appointments}
          doctors={doctors}
          services={services}
          implants={implants}
          toothRecords={toothRecords}
          onReload={load}
          onBookAppointment={() => { setSelectedAppt(null); setApptModalOpen(true); }}
          onOpenPlan={() => setTreatModalOpen(true)}
          sheetOffset={0}
          fullArch
        />

        {/* Davolash rejasi summary */}
        <div className="bg-white rounded-[20px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] p-3.5" data-testid="profile-plans-summary">
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="text-[17px] font-extrabold text-slate-900">{t('patientProfile.treatmentPlanSingular')} ({treatmentPlanCount(plans)})</h2>
            <button type="button" onClick={() => setTreatModalOpen(true)} className="h-11 px-4 rounded-xl bg-[#13A57E] text-white text-[14px] font-bold flex items-center gap-1.5 active:scale-95"><Plus className="w-5 h-5" />{t('patientProfile.mobile.newPlanAction')}</button>
          </div>
          {plans.length === 0 ? (
            <div className="py-5 text-center"><ClipboardList className="w-9 h-9 text-slate-300 mx-auto mb-1.5" /><p className="text-[14px] font-semibold text-slate-500">{t('patientProfile.mobile.emptyPlans')}</p></div>
          ) : (
            <div className="space-y-2">
              {(() => {
                const numberOf = numberPlans(plans);
                return plans.slice(0, 4).map((plan, idx) => {
                  const n = numberOf(plan, idx);
                  const sk = planStatusKey(plan);
                  const st = sk === 'completed' ? [t('patientProfile.mobile.completed'), 'bg-emerald-100 text-emerald-700'] : sk === 'in_progress' ? [t('patientProfile.mobile.inProgress'), 'bg-teal-50 text-teal-700'] : [t('patientProfile.mobile.planned'), 'bg-blue-50 text-blue-700'];
                  const svcs = plan.services || [];
                  const done = svcs.filter((s) => isDoneStatus(s.status) || s.completed === true).length;
                  const teeth = Array.from(new Set(svcs.map((s) => s.tooth_number).concat(plan.tooth_number ? String(plan.tooth_number).split(/[,\s]+/) : []).filter((x) => /^\d{2}$/.test(String(x).replace('#', ''))))).slice(0, 4);
                  const name = String(plan.name || svcs[0]?.service_name || '').trim();
                  return (
                    <button key={plan.id} type="button" onClick={() => setActiveTab('plan')} className="w-full text-left rounded-2xl border border-slate-200 p-3 active:bg-slate-50">
                      <div className="flex items-center gap-2">
                        <p className="flex-1 min-w-0 wrap-words text-[14px] font-bold text-slate-900">{t('patientProfile.mobile.planNumber', { number: n })}{name ? ` · ${name}` : ''}</p>
                        <span className={cn('shrink-0 px-2.5 py-1 rounded-full text-[13px] font-semibold', st[1])}>{st[0]}</span>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </div>
                      <div className="mt-1.5 flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-[13px] text-slate-500"><Calendar className="w-3.5 h-3.5" />{formatStandardDate(plan.created_date || plan.date)}</p>
                          <div className="mt-1 flex items-center gap-2">
                            {teeth.length > 0 && <span className="text-[13px] font-semibold text-slate-700">#{teeth.join(', #')}</span>}
                            {svcs.length > 0 && <span className="flex gap-1">{svcs.slice(0, 6).map((s, i) => <span key={i} className={cn('w-2 h-2 rounded-full', i < done ? 'bg-emerald-500' : 'bg-slate-200')} />)}</span>}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[13px] text-slate-500">{t('patients.wizard.servicesCount', { count: svcs.length })}</p>
                          <p className="text-[15px] font-extrabold text-slate-900">{formatCurrency(planTotal(plan))}</p>
                        </div>
                      </div>
                    </button>
                  );
                });
              })()}
              {plans.length > 4 && <button type="button" onClick={() => setActiveTab('plan')} className="w-full h-11 text-[14px] font-bold text-blue-700">{t('patientProfile.mobile.viewAll', { count: plans.length })}</button>}
            </div>
          )}
        </div>

        {/* Tezkor amallar */}
        <div className="bg-white rounded-[20px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] p-3.5">
          <h2 className="text-[17px] font-extrabold text-slate-900 mb-2.5">{t('dashboard.quickActions')}</h2>
          <div className="grid grid-cols-4 gap-2">
            <button type="button" onClick={() => openPayModal()} data-testid="profile-action-pay" className="rounded-2xl bg-emerald-50 border border-emerald-100 py-3 px-1 flex flex-col items-center gap-1.5 active:scale-[0.97]">
              <Wallet className="w-6 h-6 text-emerald-600" /><span className="text-[13px] font-semibold text-emerald-800 text-center leading-tight">{t('patientProfile.mobile.addPayment')}</span>
            </button>
            <button type="button" onClick={() => { setSelectedAppt(null); setApptModalOpen(true); }} data-testid="profile-action-appt" className="rounded-2xl bg-blue-50 border border-blue-100 py-3 px-1 flex flex-col items-center gap-1.5 active:scale-[0.97]">
              <CalendarDays className="w-6 h-6 text-blue-600" /><span className="text-[13px] font-semibold text-blue-800">{t('patientProfile.mobile.apptAction')}</span>
            </button>
            <button type="button" onClick={() => setTreatModalOpen(true)} data-testid="profile-action-plan" className="rounded-2xl bg-orange-50 border border-orange-100 py-3 px-1 flex flex-col items-center gap-1.5 active:scale-[0.97]">
              <FilePlus2 className="w-6 h-6 text-orange-500" /><span className="text-[13px] font-semibold text-orange-700">{t('patientProfile.mobile.newPlanAction')}</span>
            </button>
            <button type="button" onClick={() => { setMainSub('notes'); requestAnimationFrame(() => document.getElementById('profile-notes-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }} className="rounded-2xl bg-violet-50 border border-violet-100 py-3 px-1 flex flex-col items-center gap-1.5 active:scale-[0.97]">
              <FileText className="w-6 h-6 text-violet-600" /><span className="text-[13px] font-semibold text-violet-700">{t('patientProfile.tabs.noteShort')}</span>
            </button>
          </div>
        </div>

        <div id="profile-notes-anchor" />
        {mainSub === 'notes' && notesJsx}

        <TodayPlanBar
          design
          part="stepper"
          groups={planStepper.groups}
          title={t('patientProfile.mobile.planCount', { count: treatmentPlanCount(plans) })}
          totalDebt={financials.debt}
          planRemaining={planRemainingTotal}
          plans={plans}
          implants={implants}
          onPay={() => openPayModal()}
          onAdvanceStep={advanceStep}
          onNextClinical={(step, opts) => {
            if (opts?.advanced) return;
            document.getElementById('chairside-clinical-tools')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          onOpenPlan={() => setActiveTab('plan')}
        />
      </div>
      </>
      ) : (
      <>
      {/* TAB LAYOUT HEADER (profile-exact-1012) */}
      <div data-patient-header="true" className="sticky top-0 z-30 bg-[#F3F6F8]" style={{ paddingTop: 'var(--app-safe-top)' }}>
        <div className="flex items-center gap-2 px-4 pt-2 min-h-11">
          <button type="button" onClick={() => setActiveTab('main')} aria-label={t('patientProfile.backToList')}
            className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 active:scale-95">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="flex-1" />
          {phoneHref && activeTab !== 'tarix' && activeTab !== 'implant' ? (
            <a href={phoneHref} aria-label={t('patientProfile.call')} className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-600/30 active:scale-95">
              <Phone className="w-4 h-4" />
            </a>
          ) : null}
          <button type="button" onClick={() => setPatientModalOpen(true)} aria-label={t('common.edit')}
            className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 active:scale-95">
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
        <div className="flex items-center gap-3 px-4 pl-7 -mt-1">
          <span className="w-12 h-12 rounded-full bg-blue-100/70 text-[#1e40af] flex items-center justify-center text-[15px] font-bold shrink-0 overflow-hidden">
            {patient.photo_url ? <img src={patient.photo_url} alt="" className="w-full h-full object-cover" /> : getInitials(patient.full_name)}
          </span>
          <div className="min-w-0">
            <p className="wrap-words text-[17px] font-extrabold text-[#1e3a8a] leading-tight" data-testid="profile-bar-name">{patient.full_name}</p>
            <p className="text-[12px] font-medium text-slate-500 truncate">
              {[patientGenderLabel(patient.gender, language), age != null ? t('common.yearsOldCount', { age }) : null, clinicLabel].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        {activeTab === 'payments' && (
          <div className="mt-2.5 px-4 flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[12px] whitespace-nowrap">
            {patient.phone && (
              <a href={phoneHref} className="shrink-0 inline-flex items-center gap-1.5 h-7 px-2 rounded-lg bg-blue-50/70 font-semibold text-blue-700 tabular-nums">
                <Phone className="w-3.5 h-3.5" />{formatPhone(patient.phone)}
              </a>
            )}
            {formatBirthDate(patient.birth_date) && (
              <span className="shrink-0 inline-flex items-center gap-1.5 h-7 px-2 rounded-lg bg-white/70 font-medium text-slate-500">
                <Calendar className="w-3.5 h-3.5 text-blue-500" />{formatBirthDate(patient.birth_date)}
              </span>
            )}
            <span className="flex-1" />
            {patientGenderLabel(patient.gender, language) && <span className="shrink-0 h-6 px-2 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold inline-flex items-center">{patientGenderLabel(patient.gender, language)}</span>}
            {age != null && <span className="shrink-0 h-6 px-2 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold inline-flex items-center">{t('common.yearsOldCount', { age })}</span>}
          </div>
        )}
      </div>
      {/* PILL TABS */}
      <div className={cn('shrink-0 px-3', isMain ? 'pb-3 pt-1' : 'sticky top-[52px] z-20 pt-2 pb-2 bg-[#F3F6F8]')}>
        <div className="flex flex-nowrap gap-1.5 overflow-x-auto no-scrollbar" data-testid="profile-pill-tabs">
          {tabs.map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  requestAnimationFrame(() => { const m = document.querySelector('main'); if (m) m.scrollTop = 0; });
                }}
                className={cn(
                  'shrink-0 min-h-9 px-3 text-[13px] leading-tight font-semibold rounded-full transition-colors',
                  isActive ? 'bg-[#cdf5ec] text-[#0f766e]' : 'bg-white text-slate-500 border border-slate-100'
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
      </>
      )}

      {/* CONTENT */}
      {!isMain && (
      <div ref={tabPanelRef} id="mobile-profile-tabpanel" className="flex-1 px-3 pt-3 pb-24" style={{ scrollMarginTop: 96 }}>
        <AnimatePresence mode="wait">
          <motion.div key={activeTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.16 }}>

            {activeTab === 'tarix' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0"><h2 className="text-[18px] font-extrabold text-[#0f1f4b]">{t('patientProfile.mobile.historyTitle')}</h2><p className="text-[12px] font-medium text-slate-500">{t('patientProfile.mobile.historyHint')}</p></div>
                  <button type="button" data-testid="history-filter" onClick={() => setHistoryKind((k) => (k === 'all' ? 'done' : k === 'done' ? 'appt' : 'all'))}
                    title={historyKind === 'all' ? t('patientProfile.mobile.historyAll') : historyKind === 'done' ? t('patientProfile.mobile.historyDone') : t('patientProfile.mobile.historyAppts')}
                    className={cn('w-11 h-11 rounded-xl border flex items-center justify-center shrink-0', historyKind !== 'all' ? 'bg-teal-50 border-teal-200 text-teal-700' : 'bg-white border-slate-200 text-slate-600')}>
                    <SlidersHorizontal className="w-5 h-5" />
                  </button>
                </div>
                {historyKind !== 'all' && <p className="text-[11.5px] font-semibold text-teal-700">{historyKind === 'done' ? t('patientProfile.mobile.historyDone') : t('patientProfile.mobile.historyAppts')}</p>}

                {historyItems.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-100 p-8 text-center shadow-xs">
                    <Calendar className="w-10 h-10 text-slate-200 mx-auto mb-2" />
                    <p className="text-slate-500 font-bold text-sm">{t('patientProfile.mobile.emptyAppts')}</p>
                    <button onClick={() => { setSelectedAppt(null); setApptModalOpen(true); }} className="mt-3 px-5 py-2.5 text-white rounded-xl text-xs font-bold active:scale-95 transition-transform" style={{ background: TEAL }}>
                      + {t('patientProfile.mobile.addAppt')}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5" data-testid="profile-history-timeline">
                    {historyItems.filter((it) => historyKind === 'all' || it.kind === historyKind).map((item) => {
                      const done = item.status === 'Completed';
                      const dot = done ? 'bg-emerald-500' : (item.status === 'Cancelled' || item.status === 'No-Show') ? 'bg-rose-500' : item.status === 'In Progress' ? 'bg-amber-400' : 'bg-blue-500';
                      const imgs = [item.raw?.images, item.raw?.photos, item.raw?.xray_urls, item.raw?.image_urls].flat().filter(Boolean).map((u) => (typeof u === 'string' ? u : u?.url)).filter((u) => typeof u === 'string' && u);
                      return (
                        <div
                          key={item.key}
                          onClick={item.kind === 'appt' ? () => { setSelectedAppt(item.raw); setApptModalOpen(true); } : undefined}
                          className={cn('bg-white rounded-2xl border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] p-3 flex gap-3', item.kind === 'appt' && 'cursor-pointer active:scale-[0.99] transition-transform')}
                        >
                          <DateBlock raw={item.date} />
                          <div className="flex flex-col items-center pt-1.5">
                            <span className={cn('w-2 h-2 rounded-full', dot)} />
                            <span className="flex-1 w-px bg-slate-200 mt-1" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start gap-1.5">
                              <p className="flex-1 min-w-0 wrap-words text-[14px] font-bold text-slate-900">
                                {item.title}
                                {item.tooth ? <span className="ml-1.5 align-middle text-[11px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded-md">#{item.tooth}</span> : null}
                              </p>
                              <span className="w-8 h-8 rounded-lg border border-slate-200 text-blue-600 flex items-center justify-center shrink-0"><ClipboardList className="w-4 h-4" /></span>
                            </div>
                            <p className="text-[12px] font-medium text-slate-500 -mt-1">
                              {[item.doctor ? formatDoctorName(item.doctor) : null, item.time || null].filter(Boolean).join(' · ') || '—'}
                            </p>
                            {item.note ? <p className="text-[12px] text-slate-700 mt-1 line-clamp-2">{item.note}</p> : null}
                            {imgs.length > 0 && (
                              <div className="mt-2 flex gap-1.5" data-testid="history-thumbs">
                                {imgs.slice(0, 3).map((u, i) => <img key={i} src={u} alt="" className="w-[60px] h-[52px] rounded-lg object-cover bg-slate-100" />)}
                                {imgs.length > 3 && <span className="w-[60px] h-[52px] rounded-lg bg-slate-50 text-slate-500 text-[13px] font-semibold flex items-center justify-center">+{imgs.length - 3}</span>}
                              </div>
                            )}
                            <div className="mt-2 flex items-center justify-between gap-2">
                              {item.kind === 'appt' ? <ApptBadge status={item.status} /> : <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700">{t('toothChart.filterDone')}</span>}
                              <span className="text-[14px] font-bold text-slate-900 tabular-nums">{formatCurrency(item.price || 0)}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

              </div>
            )}

            {activeTab === 'plan' && planTabJsx}

            {activeTab === 'payments' && (() => {
              const METHOD = (m) => {
                const v = String(m || '').toLowerCase();
                // i18n-allow: stored clinical status
                if (v === 'cash' || v === 'naqd') return { label: t('patientProfile.mobile.cash'), cls: 'bg-emerald-50 text-emerald-700', key: 'cash' };
                if (v.includes('click')) return { label: 'Click', cls: 'bg-blue-50 text-blue-700', key: 'click' };
                if (v.includes('payme')) return { label: 'Payme', cls: 'bg-violet-50 text-violet-700', key: 'payme' };
                // i18n-allow: stored clinical status
                if (v === 'card' || v.includes('karta') || v.includes('uzcard') || v.includes('humo')) return { label: t('patientProfile.mobile.card'), cls: 'bg-sky-50 text-sky-700', key: 'card' };
                // i18n-allow: stored clinical status
                if (v === 'transfer' || v.includes("o'tkazma")) return { label: t('patientProfile.mobile.transfer'), cls: 'bg-slate-100 text-slate-600', key: 'transfer' };
                return null;
              };
              const methodKeys = [...new Set(payments.map((p) => METHOD(p.method || p.payment_method)?.key).filter(Boolean))];
              const rows = payments
                .filter((p) => payMethodFilter === 'all' || METHOD(p.method || p.payment_method)?.key === payMethodFilter)
                .slice()
                .sort((a, b) => {
                  const d = (parseSafeDate(a.date)?.getTime() || 0) - (parseSafeDate(b.date)?.getTime() || 0);
                  return paySortAsc ? d : -d;
                });
              let nextPay = null;
              for (const c of planCards) {
                const svcs = c.plan.services || [];
                const idx = svcs.findIndex((svc) => !isSvcDone(svc) && svc.payment_status !== 'paid' && Number(svc.price) > 0);
                if (idx >= 0) {
                  const svc = svcs[idx];
                  nextPay = { reja: (c.title || '').split(' (')[0], name: `${svc.service_name || svc.name || t('common.service')}${svc.tooth_number ? ` (#${svc.tooth_number})` : ''}`, amount: Number(svc.price) || 0 };
                  break;
                }
              }
              const docName = (pay) => {
                const raw = pay.doctor_name || doctors.find((d) => String(d.id) === String(pay.doctor_id))?.full_name || '';
                return raw ? formatDoctorName(raw) : '';
              };
              return (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0"><h2 className="text-[18px] font-extrabold text-[#0f1f4b]">{t('patientProfile.mobile.paymentsAndDebt')}</h2><p className="text-[12px] font-medium text-slate-500">{t('patientProfile.mobile.paymentsHint')}</p></div>
                  <button onClick={() => openPayModal()} className="flex items-center gap-1.5 px-3.5 h-11 text-white rounded-xl text-[13px] font-semibold active:scale-95 transition-transform bg-[#0f9a72] shrink-0">
                    <Plus className="w-4 h-4" />{t('patientProfile.mobile.addPayment')}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-emerald-50/80 border border-emerald-100 rounded-2xl p-3 flex items-center gap-2.5">
                    <span className="w-10 h-10 rounded-xl bg-emerald-100/80 flex items-center justify-center shrink-0"><Wallet className="w-5 h-5 text-emerald-600" /></span>
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-bold text-emerald-700 uppercase">{t('patientProfile.financialCard.totalPaid')}</p>
                      <p className="text-[13px] font-extrabold text-emerald-700 leading-tight whitespace-normal break-words tracking-tight">{formatCurrency(financials.incomes)}</p>
                    </div>
                  </div>
                  <div className={cn('rounded-2xl p-3 border flex items-center gap-2.5', financials.debt > 0 ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-200')}>
                    <span className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', financials.debt > 0 ? 'bg-rose-100' : 'bg-slate-100')}><AlertTriangle className={cn('w-5 h-5', financials.debt > 0 ? 'text-rose-600' : 'text-slate-400')} /></span>
                    <div className="min-w-0">
                      <p className={cn('text-[10.5px] font-bold uppercase', financials.debt > 0 ? 'text-rose-600' : 'text-slate-500')}>{financials.debt > 0 ? t('patientProfile.mobile.debt') : t('patientPayments.balance')}</p>
                      <p className={cn('text-[13px] font-extrabold leading-tight whitespace-normal break-words tracking-tight', financials.debt > 0 ? 'text-rose-600' : 'text-slate-400')}>{formatCurrency(financials.debt)}</p>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] p-3.5 flex items-center gap-3" data-testid="profile-pay-summary">
                  <div className="flex-1 min-w-0 flex items-center gap-2.5">
                    <span className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0"><Calendar className="w-5 h-5 text-slate-500" /></span>
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-bold text-slate-500 uppercase">{t('patientProfile.mobile.totalAmount')}</p>
                      <p data-testid="profile-pay-total" className="text-[13px] font-extrabold text-slate-900 tabular-nums whitespace-normal break-words leading-tight">{formatCurrency(payTotal)}</p>
                      <p className="text-[11px] font-medium text-slate-500">{t('patientProfile.mobile.totalByPatient')}</p>
                    </div>
                  </div>
                  <div className="w-px self-stretch bg-slate-100" />
                  <div className="flex items-center gap-2 shrink-0">
                    <svg viewBox="0 0 36 36" className="w-12 h-12 -rotate-90">
                      <circle cx="18" cy="18" r="15" fill="none" stroke="#e2e8f0" strokeWidth="3.5" />
                      <circle cx="18" cy="18" r="15" fill="none" stroke="#0f9a72" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${(payPct / 100) * 94.25} 94.25`} />
                      <text x="18" y="18" transform="rotate(90 18 18)" textAnchor="middle" dominantBaseline="central" className="fill-slate-900" style={{ fontSize: 9, fontWeight: 800 }}>{payPct}%</text>
                    </svg>
                    <div className="w-[76px]">
                      <p className="text-[10px] font-bold text-slate-500 uppercase">{t('patientProfile.mobile.payShare')}</p>
                      <p className="text-[12px] font-bold text-slate-900">{compactMln(financials.incomes)} / {compactMln(payTotal)}</p>
                      <div className="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-[#0f9a72] rounded-full" style={{ width: `${payPct}%` }} /></div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <h3 className="flex-1 text-[15px] font-bold text-slate-900">{t('patientProfile.mobile.payHistory', { count: rows.length })}</h3>
                  <button type="button" onClick={() => setPaySortAsc((v) => !v)} data-testid="pay-sort"
                    className="h-9 px-3 rounded-xl bg-white border border-slate-200 text-[12px] font-medium text-slate-700 inline-flex items-center gap-1.5">
                    <ArrowUpDown className="w-3.5 h-3.5" />{t('patientProfile.mobile.sortByDate')}{paySortAsc ? ' ↑' : ''}
                  </button>
                  <button type="button" onClick={() => setPayFilterOpen((v) => !v)} data-testid="pay-filter" aria-pressed={payFilterOpen || payMethodFilter !== 'all'}
                    className={cn('w-9 h-9 rounded-xl border inline-flex items-center justify-center', payMethodFilter !== 'all' ? 'bg-teal-50 border-teal-200 text-teal-700' : 'bg-white border-slate-200 text-slate-600')}>
                    <SlidersHorizontal className="w-4 h-4" />
                  </button>
                </div>
                {payFilterOpen && (
                  <div className="flex gap-1.5 flex-wrap" data-testid="pay-filter-chips">
                    {['all', ...methodKeys].map((k) => (
                      <button key={k} type="button" onClick={() => setPayMethodFilter(k)}
                        className={cn('h-8 px-3 rounded-lg text-[12px] font-semibold border', payMethodFilter === k ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-slate-600 border-slate-200')}>
                        {k === 'all' ? t('common.all') : ({ cash: t('patientProfile.mobile.cash'), click: 'Click', payme: 'Payme', card: t('patientProfile.mobile.card'), transfer: t('patientProfile.mobile.transfer') })[k]}
                      </button>
                    ))}
                  </div>
                )}
                {payments.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-100 p-10 text-center shadow-xs">
                    <Receipt className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                    <p className="text-slate-500 font-bold text-sm">{t('patientProfile.mobile.emptyPayments')}</p>
                  </div>
                ) : rows.map(pay => {
                  const tp = (pay.type || '').toLowerCase();
                  const amtColor = tp === 'income' ? 'text-[#0f9a72]' : tp === 'refund' ? 'text-indigo-600' : 'text-rose-600';
                  const amtSign = tp === 'income' ? '' : '-';
                  const typeLabel = tp === 'income' ? t('patientProfile.teeth.statusPaymentReceived') : tp === 'refund' ? t('patientProfile.teeth.statusDiscountRefund') : tp === 'expense' ? t('patientProfile.teeth.statusExpense') : t('patientProfile.mobile.debt');
                  const title = pay.service_name || pay.description || typeLabel;
                  const sub = [pay.category === 'Treatment' ? t('patientProfile.treatmentPlanSingular') : pay.category, title !== typeLabel ? typeLabel : null].filter(Boolean).join(' · ');
                  const m = METHOD(pay.method || pay.payment_method);
                  const dn = docName(pay);
                  const linkedPlan = planCards.find((c) => String(pay.notes || '').includes(String(c.plan.id)));
                  return (
                    <div key={pay.id} className="relative bg-white rounded-2xl border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] p-3 flex items-start gap-3" data-testid="profile-pay-row">
                      <DateBlock raw={pay.date} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start gap-2">
                          <p className="flex-1 min-w-0 wrap-words text-[14px] font-bold text-slate-900">{title}</p>
                          <p className={`text-[14px] font-bold shrink-0 tabular-nums ${amtColor}`}>{amtSign}{formatCurrency(pay.amount)}</p>
                        </div>
                        {sub && <p className="wrap-words text-[11.5px] text-slate-500 font-medium">{sub}</p>}
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          {m && <span className={cn('text-[11.5px] font-semibold px-2 h-6 inline-flex items-center rounded-md', m.cls)}>{m.label}</span>}
                          {dn && <span className="text-[11.5px] font-medium text-slate-600 px-2 h-6 inline-flex items-center gap-1 rounded-md bg-slate-100"><User className="w-3 h-3" />{dn}</span>}
                        </div>
                      </div>
                      <button type="button" onClick={() => setPayMenuId(payMenuId === pay.id ? null : pay.id)} aria-label={t('common.actions')}
                        className="w-8 h-8 rounded-lg border border-slate-200 text-slate-500 flex items-center justify-center shrink-0 self-start">
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                      {payMenuId === pay.id && (
                        <div className="absolute right-3 top-12 z-20 w-48 rounded-xl bg-white border border-slate-200 shadow-lg py-1 text-[13px]" data-testid="pay-row-menu">
                          <button type="button" disabled={!planCards.length} className="w-full text-left px-3 py-2 hover:bg-slate-50 disabled:opacity-40" onClick={() => { setPayMenuId(null); const c = linkedPlan || planCards[0]; if (c) setInvoicePlan({ ...c.plan, paid_amount: c.paid }); }}>{t('patientProfile.mobile.reportPdf')}</button>
                          <button type="button" className="w-full text-left px-3 py-2 hover:bg-slate-50" onClick={() => { setPayMenuId(null); openPayModal(); }}>{t('patientProfile.mobile.newPayment')}</button>
                          {linkedPlan && <button type="button" className="w-full text-left px-3 py-2 hover:bg-slate-50" onClick={() => { setPayMenuId(null); setActiveTab('plan'); }}>{t('patientProfile.mobile.viewPlan')}</button>}
                        </div>
                      )}
                    </div>
                  );
                })}
                {nextPay && (
                  <button type="button" onClick={() => openPayModal('Treatment', '', nextPay.amount)} data-testid="profile-next-pay"
                    className="w-full flex items-center gap-3 rounded-2xl bg-amber-50 border border-amber-200/70 px-3 py-3 text-left">
                    <span className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0"><Calendar className="w-5 h-5 text-amber-600" /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13px] font-bold text-amber-700">{t('patientProfile.mobile.nextPayment')}</span>
                      <span className="block wrap-words text-[11.5px] text-slate-500">{nextPay.reja} · {nextPay.name}</span>
                    </span>
                    <span className="text-[13px] font-bold text-amber-700 tabular-nums shrink-0">{formatCurrency(nextPay.amount)}</span>
                    <ChevronRight className="w-4 h-4 text-amber-600 shrink-0" />
                  </button>
                )}
                <div className="grid grid-cols-[1.45fr_1fr] gap-2 pt-1">
                  <button type="button" onClick={() => openPayModal()} className="h-12 rounded-2xl bg-[#0f8f63] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]">
                    <Plus className="w-4 h-4" />{t('patientProfile.mobile.addPayment')}
                  </button>
                  <button
                    type="button"
                    disabled={!planCards.length}
                    onClick={() => { const c = planCards[0]; if (c) setInvoicePlan({ ...c.plan, paid_amount: c.paid }); }}
                    className="h-12 rounded-2xl bg-white border border-slate-200 text-slate-700 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 active:scale-[0.98]"
                  >
                    <FileText className="w-4 h-4" />{t('patientProfile.mobile.reportPdf')}
                  </button>
                </div>
              </div>
              );
            })()}

            {activeTab === 'implant' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="min-w-0"><h2 className="text-[18px] font-extrabold text-[#0f1f4b]">{t('patientProfile.tabs.implants')} ({countImplantTeeth(implants)})</h2><p className="text-[12px] font-medium text-slate-500">{t('patientProfile.mobile.implantsHint')}</p></div>
                  <button
                    type="button"
                    onClick={() => { setSelectedImplant(null); setImplantModalOpen(true); }}
                    className="flex items-center gap-1.5 px-3.5 h-11 text-white rounded-xl text-[13px] font-semibold active:scale-95 transition-transform bg-[#0f9a72] shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t('patientProfile.mobile.addImplant')}</span>
                  </button>
                </div>
                {implants.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-100 p-10 text-center shadow-xs">
                    <Activity className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                    <p className="text-slate-500 font-bold text-sm">{t('patientProfile.mobile.emptyImplants')}</p>
                    <button
                      type="button"
                      onClick={() => { setSelectedImplant(null); setImplantModalOpen(true); }}
                      className="mt-4 px-5 py-2.5 text-white rounded-xl text-xs font-bold active:scale-95 transition-transform"
                      style={{ background: TEAL }}
                    >
                      + {t('patientProfile.mobile.addImplant')}
                    </button>
                  </div>
                ) : implants.flatMap((imp) => {
                  const teeth = implantRecordFdis(imp);
                  const list = teeth.length ? teeth : [null];
                  return list.map((fdi) => {
                    const td = (fdi && imp.tooth_data_map && (imp.tooth_data_map[fdi] || imp.tooth_data_map[String(fdi)])) || {};
                    // i18n-allow: stored clinical status
                    const brand = (td.firma === 'Boshqa' ? td.firma_custom : td.firma) || td.brend || (imp.firma === 'Boshqa' ? imp.firma_custom : imp.firma) || imp.brend || '—';
                    const dia = td.diameter ?? imp.diameter; const len = td.length ?? imp.length;
                    const size = dia && len ? `Ø${dia} × ${len} mm` : dia ? `Ø${dia} mm` : len ? `L ${len} mm` : '—';
                    const st = IMPLANT_STATUS[String(imp.lifecycle_status || imp.status || '').toLowerCase()] || { label: imp.lifecycle_status || imp.status || '—', cls: 'bg-slate-100 text-slate-600' };
                    const imgs = [...(Array.isArray(imp.xray_urls) ? imp.xray_urls : []), ...(Array.isArray(imp.images) ? imp.images : [])].map((u) => (typeof u === 'string' ? u : u?.url)).filter(Boolean);
                    const rows = [
                      [t('patientProfile.brandSystemCol'), brand],
                      [t('patientProfile.mobile.size'), size],
                      [t('common.type'), td.implant_type || imp.implant_type || '—'],
                      [t('patientProfile.mobile.locationFdi'), fdi || '—'],
                      [t('patientProfile.mobile.placedDate'), imp.placement_date ? formatStandardDate(imp.placement_date) : '—'],
                      [t('common.doctor'), imp.doctor ? formatDoctorName(imp.doctor) : '—'],
                    ];
                    const docs = [...(Array.isArray(imp.documents) ? imp.documents : []), ...(Array.isArray(imp.document_urls) ? imp.document_urls : [])].map((u) => (typeof u === 'string' ? { url: u, name: u.split('/').pop() } : { url: u?.url, name: u?.name || u?.title || t('patientProfile.mobile.document') })).filter((d) => d.url);
                    const noteText = String(imp.notes || '').replace(/\[[A-Z_]+\][\s\S]*?\[END[A-Z_]*\]/g, '').trim();
                    const noteList = noteText ? noteText.split(/\n{2,}/).filter(Boolean) : [];
                    const subKey = `${imp.id}-${fdi || 'x'}`;
                    const sub = implantSubTab[subKey] || 'xray';
                    const illo = fdi ? getToothIllustrationSrc(fdi, 'implant') : null;
                    const reminder = imp.reminder_date ? parseSafeDate(imp.reminder_date) : null;
                    const placed = imp.placement_date ? parseSafeDate(imp.placement_date) : null;
                    const months = reminder && placed ? Math.round((reminder - placed) / (30.44 * 864e5)) : null;
                    return (
                      <div key={subKey} className="bg-white rounded-[20px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] p-3.5" data-testid="profile-implant-card">
                        <div className="flex items-start gap-3">
                          <span className="w-12 h-12 rounded-2xl bg-cyan-50 border border-cyan-100 flex items-center justify-center shrink-0"><Activity className="w-6 h-6 text-[#14b8a6]" /></span>
                          <button type="button" onClick={() => { setSelectedImplant(imp); setImplantModalOpen(true); }} className="flex-1 min-w-0 text-left">
                            <span className="flex items-center gap-2 flex-wrap">
                              <span className="text-[16px] font-bold text-slate-900">{t('patientProfile.mobile.implant')} {fdi ? `#${fdi}` : ''}</span>
                              <span className={cn('text-[11.5px] font-semibold px-2 py-0.5 rounded-md', st.cls)}>{st.label}</span>
                            </span>
                            <span className="block text-[13px] font-medium text-slate-600 truncate">{brand}</span>
                            <span className="block text-[11.5px] font-medium text-slate-500">
                              {imp.placement_date ? t('patientProfile.mobile.placedDateLine', { date: formatStandardDate(imp.placement_date) }) : ''}{imp.doctor ? ` · ${formatDoctorName(imp.doctor)}` : ''}
                            </span>
                          </button>
                          <button type="button" onClick={() => navigate(`/implants/${imp.id}`)} data-testid="implant-passport"
                            className="shrink-0 h-9 px-2.5 rounded-xl border border-purple-200 bg-purple-50 text-[11px] font-bold text-purple-700">
                            {t('implants.passport')}
                          </button>
                        </div>
                        <div className="mt-3 flex gap-3">
                          <div className="w-[40%] shrink-0 rounded-2xl bg-slate-50 flex items-center justify-center py-2" data-testid="implant-illustration">
                            {illo ? <img src={illo} alt="" className="h-[124px] object-contain" /> : (
                              <svg viewBox="0 0 60 120" className="h-[120px]" aria-hidden>
                                <path d="M8 30c0-18 10-26 22-26s22 8 22 26c0 10-6 14-22 14S8 40 8 30z" fill="#f8fafc" stroke="#cbd5e1" />
                                <rect x="22" y="44" width="16" height="8" fill="#94a3b8" />
                                {[0, 1, 2, 3, 4, 5, 6].map((k) => <rect key={k} x={20 + k * 0.6} y={54 + k * 9} width={20 - k * 1.2} height="6" rx="2" fill="#64748b" />)}
                              </svg>
                            )}
                          </div>
                          <div className="flex-1 min-w-0 divide-y divide-slate-100">
                            {rows.map(([k, v]) => (
                              <div key={k} className="flex items-center justify-between gap-2 py-[3px] text-[11.5px]">
                                <span className="text-slate-500 font-medium shrink-0">{k}</span>
                                <span className="text-slate-900 font-semibold text-right truncate">{v}</span>
                              </div>
                            ))}
                            <div className="flex items-center justify-between gap-2 py-[3px] text-[11.5px]">
                              <span className="text-slate-500 font-medium">{t('implants.table.status')}</span>
                              <span className={cn('font-bold', st.cls.split(' ').find((c) => c.startsWith('text-')))}>{st.label}</span>
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 grid grid-cols-3 gap-1.5" data-testid="implant-subtabs">
                          {[['xray', t('patientProfile.mobile.xrays'), imgs.length, ImageIcon], ['docs', t('implants.wizard.docs'), docs.length, FileText], ['notes', t('patientProfile.tabs.notes'), noteList.length, ClipboardList]].map(([k, label, n, Icon]) => (
                            <button key={k} type="button" onClick={() => setImplantSubTab((prev) => ({ ...prev, [subKey]: k }))}
                              className={cn('h-9 rounded-xl border text-[11.5px] font-semibold inline-flex items-center justify-center gap-1', sub === k ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-slate-200 text-slate-600')}>
                              <Icon className="w-3.5 h-3.5" />{label} ({n})
                            </button>
                          ))}
                        </div>
                        {sub === 'xray' && (
                          <div className="mt-2.5 flex gap-2 overflow-x-auto no-scrollbar">
                            {imgs.slice(0, 6).map((u, i) => (
                              <a key={i} href={u} target="_blank" rel="noreferrer" className="shrink-0 w-[84px] h-[64px] rounded-xl overflow-hidden bg-slate-100 border border-slate-100">
                                <img src={u} alt="" className="w-full h-full object-cover" />
                              </a>
                            ))}
                            <button type="button" onClick={() => { setSelectedImplant(imp); setImplantModalOpen(true); }} className="shrink-0 w-[84px] h-[64px] rounded-xl border-2 border-dashed border-slate-200 text-blue-600 flex flex-col items-center justify-center">
                              <Plus className="w-5 h-5" /><span className="text-[10px] font-medium text-slate-500">{t('patientProfile.mobile.addPhoto')}</span>
                            </button>
                          </div>
                        )}
                        {sub === 'docs' && (
                          <div className="mt-2.5 space-y-1.5">
                            {docs.length === 0 ? <p className="text-[12px] text-slate-400 py-2 text-center">{t('patientProfile.mobile.noDocs')}</p> : docs.map((d, i) => (
                              <a key={i} href={d.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 h-9 px-3 rounded-lg bg-slate-50 text-[12px] font-medium text-slate-700 truncate"><FileText className="w-4 h-4 text-slate-500 shrink-0" /><span className="truncate">{d.name}</span></a>
                            ))}
                          </div>
                        )}
                        {sub === 'notes' && (
                          <div className="mt-2.5 space-y-1.5">
                            {noteList.length === 0 ? <p className="text-[12px] text-slate-400 py-2 text-center">{t('patientProfile.mobile.noNotes')}</p> : noteList.map((n, i) => (
                              <p key={i} className="rounded-lg bg-slate-50 px-3 py-2 text-[12px] text-slate-700 whitespace-pre-wrap">{n}</p>
                            ))}
                          </div>
                        )}
                        {reminder && (
                          <button type="button" onClick={() => { setSelectedImplant(imp); setImplantModalOpen(true); }} data-testid="implant-next-control"
                            className="mt-3 w-full flex items-center gap-3 rounded-2xl bg-emerald-50 border border-emerald-200/70 px-3 py-2.5 text-left">
                            <span className="w-9 h-9 rounded-xl bg-emerald-100 flex items-center justify-center shrink-0"><Bell className="w-4 h-4 text-emerald-700" /></span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-[11.5px] font-medium text-slate-600">{t('patientProfile.mobile.nextFollowUp')}</span>
                              <span className="block text-[14px] font-bold text-slate-900">{formatStandardDate(imp.reminder_date)}{months ? ` (${t('patientTreatments.monthsCount', { count: months })})` : ''}</span>
                            </span>
                            <span className="text-[12px] font-semibold text-slate-700 shrink-0">{t('patientProfile.mobile.noteSet')}</span>
                            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                          </button>
                        )}
                      </div>
                    );
                  });
                })}
              </div>
            )}

          </motion.div>
        </AnimatePresence>
      </div>
      )}

      <BackClose open={!!(toothHistoryOpen && selectedTooth)} onClose={() => setToothHistoryOpen(false)} />
      {/* TOOTH HISTORY SHEET — portaled so Framer page transform cannot trap fixed under bottom nav */}
      {typeof document !== 'undefined' && createPortal(
      <AnimatePresence>
        {toothHistoryOpen && selectedTooth && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-app-overlay="" className="app-overlay-fill fixed inset-0 bg-black/40 z-[100] backdrop-blur-sm" onClick={() => setToothHistoryOpen(false)} />
            <motion.div
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 z-[110] bg-white rounded-t-3xl shadow-2xl px-5 pt-4 max-h-[70vh] overflow-y-auto"
              style={{ paddingBottom: 'calc(16px + var(--app-safe-bottom))' }}
            >
              <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4" />
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-black text-slate-900">
                  {t('patientProfile.mobile.toothHistoryTitle')} #{selectedTooth.fdi}
                </h3>
                <button onClick={() => setToothHistoryOpen(false)} className="p-2 rounded-xl bg-slate-100 active:scale-95 transition-transform">
                  <X className="w-4 h-4 text-slate-600" />
                </button>
              </div>
              {selectedHistory.length === 0 ? (
                <p className="text-sm font-semibold text-slate-400 text-center py-8">{t('patientProfile.mobile.noHistory')}</p>
              ) : (
                <div className="relative pl-3 space-y-3 before:absolute before:left-[7px] before:top-1 before:bottom-1 before:w-px before:bg-slate-200 pb-2">
                  {selectedHistory.map((item) => (
                    <div key={item.id} className="relative pl-4">
                      <span className={cn('absolute left-0 top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white shadow-sm', item.highlight ? 'bg-rose-500' : 'bg-[#14b8a6]')} />
                      <p className="text-[10px] font-bold text-slate-400">{item.date}{item.meta ? ` · ${item.meta}` : ''}</p>
                      <p className={cn('text-sm font-bold', item.highlight ? 'text-rose-600' : 'text-slate-800')}>{item.title}</p>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>,
      document.body)}

      {/* PAYMENT — mobile "To'lov qilish" screen */}
      <BackClose open={!!payModalOpen} onClose={() => setPayModalOpen(false)} />
      <MobilePayView
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        patient={patient}
        plansCount={treatmentPlanCount(plans)}
        onOpenProfile={() => { setPayModalOpen(false); setActiveTab('main'); }}
        onOpenPlans={() => { setPayModalOpen(false); setActiveTab('plan'); }}
        onOpenCard={() => { setPayModalOpen(false); setActiveTab('main'); }}
        onOpenHistory={() => { setPayModalOpen(false); setActiveTab('tarix'); }}
        mode={payMode}
        onModeChange={(m) => {
          setPayMode(m); setPaySelKeys([]); setPaySvcIdx([]); setPayPlanId('');
          setPayForm(p => ({ ...p, amount: '', notes: '' }));
        }}
        plans={plans}
        payments={payments}
        doctorsById={Object.fromEntries((doctors || []).map(d => [d.id, d]))}
        selectedKeys={paySelKeys}
        onToggleService={(row, rows) => {
          const keys = paySelKeys.includes(row.key) ? paySelKeys.filter(k => k !== row.key) : [...paySelKeys, row.key];
          applyPaySelection(keys, rows);
        }}
        onToggleAll={(rows) => applyPaySelection(paySelKeys.length === rows.length ? [] : rows.map(r => r.key), rows)}
        selectedPlanId={payPlanId}
        onSelectPlan={(planId) => {
          setPayPlanId(planId); setPaySvcIdx([]);
          const plan = plans.find(p => p.id === planId);
          // i18n-allow: stored payment note
          setPayForm(p => ({ ...p, notes: plan ? `Reja to'lov: ${plan.name || ''}` : '' }));
        }}
        onOpenPlanDetail={() => {
          const plan = plans.find(p => p.id === payPlanId) || plans.find(p => (Number(p.total_price) || 0) > (Number(p.paid_amount) || 0)) || plans[0];
          if (plan) setInvoicePlan(plan);
        }}
        amount={payForm.amount}
        onAmountChange={(v) => setPayForm(p => ({ ...p, amount: v }))}
        debt={financials.debt}
        method={payForm.method}
        onMethodChange={(m) => setPayForm(p => ({ ...p, method: m }))}
        showReceipt={false}
        extra={(
          <details className="mt-3 rounded-[20px] bg-white border border-slate-200 shadow-sm group" data-testid="mobile-pay-extra">
            <summary className="list-none cursor-pointer px-4 h-12 flex items-center justify-between text-[14px] font-semibold text-slate-700">
              {t('patientProfile.mobile.extraPayFields')}
              <span className="text-slate-400 group-open:rotate-180 transition-transform">⌄</span>
            </summary>
            <div className="px-4 pb-4 space-y-3">
              <div className="flex gap-2">
                {[
                  { v: 'Income', l: t('patientProfile.mobile.payAction') },
                  { v: 'Expense', l: t('patientProfile.teeth.statusExpense') },
                  { v: 'Refund', l: t('patientProfile.mobile.refundShort') },
                ].map(({ v, l }) => (
                  <button key={v} type="button" onClick={() => setPayForm(p => ({ ...p, type: v }))}
                    className={cn('flex-1 h-10 rounded-xl text-[13px] font-semibold border', payForm.type === v ? 'text-white border-transparent bg-[#0f8f86]' : 'bg-slate-50 border-slate-200 text-slate-600')}>
                    {l}
                  </button>
                ))}
              </div>
              {doctors.length > 0 && (
                <div>
                  <label className="text-[12px] font-semibold text-slate-500 block mb-1">{t('appointments.doctor')}</label>
                  <select value={payForm.doctor_id} onChange={e => setPayForm(p => ({ ...p, doctor_id: e.target.value }))}
                    className="w-full h-12 px-3 bg-slate-50 border border-slate-200 rounded-2xl text-[14px] font-semibold text-slate-800">
                    <option value="">{t('common.select')}</option>
                    {doctors.map(d => <option key={d.id} value={d.id}>{d.name || d.full_name}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="text-[12px] font-semibold text-slate-500 block mb-1">{t('patientProfile.installments.notes')} ({t('common.optional')})</label>
                <input type="text" value={payForm.notes} onChange={e => setPayForm(p => ({ ...p, notes: e.target.value }))}
                  placeholder={t('patientProfile.installments.notesPlaceholder')}
                  className="w-full h-12 px-3 bg-slate-50 border border-slate-200 rounded-2xl text-[14px] text-slate-800" />
              </div>
            </div>
          </details>
        )}
        saving={payingSaving}
        disabled={!Number(String(payForm.amount || '').replace(/\D/g, ''))}
        onSubmit={handleSavePay}
        submitLabel={payForm.type && payForm.type !== 'Income'
          ? t('patientProfile.mobile.saveAmount', { amount: Math.round(Number(String(payForm.amount || '').replace(/\D/g, '')) || 0).toLocaleString('ru-RU').replace(/,/g, ' '), currency: t('common.currency') })
          : undefined}
      />


      {/* MODALS */}
      {apptModalOpen && (
        <AppointmentModal
          open={apptModalOpen}
          onClose={() => { setApptModalOpen(false); setSelectedAppt(null); }}
          appointment={selectedAppt}
          patients={patient ? [patient] : allPatients}
          services={services}
          prefillPatientId={patient?.id}
          prefillPatientName={patient?.full_name}
          onSaved={() => {
            setApptModalOpen(false);
            setSelectedAppt(null);
            setRefreshTick(tick => tick + 1);
          }}
        />
      )}
      {patientModalOpen && patient && (
        <PatientModal
          open={patientModalOpen}
          onClose={() => setPatientModalOpen(false)}
          patient={patient}
          onSaved={() => {
            setPatientModalOpen(false);
            setRefreshTick(tick => tick + 1);
          }}
        />
      )}
      {invoicePlan && (
        <TreatmentPlanInvoice
          open={!!invoicePlan}
          onClose={() => setInvoicePlan(null)}
          plan={invoicePlan}
        />
      )}
      {treatModalOpen && (
        <TreatmentPlanModal
          open={treatModalOpen}
          onClose={() => setTreatModalOpen(false)}
          plan={null}
          patients={patient ? [patient] : allPatients}
          services={services}
          initialPatientId={id}
          onSaved={() => {
            setTreatModalOpen(false);
            setRefreshTick(tick => tick + 1);
          }}
        />
      )}
      <TreatmentDeleteDialog
        row={pendingDelete}
        busy={deletingTreatment}
        onCancel={() => { if (!deletingTreatment) setPendingDelete(null); }}
        onConfirm={async () => {
          if (!pendingDelete || id === 'patient-y2ii8ynf2') return;
          const plan = plans.find((item) => item.id === pendingDelete.planId);
          if (!plan) return;
          setDeletingTreatment(true);
          try {
            await deleteTreatmentRow({ patientId: id, plan, serviceIndex: pendingDelete.serviceIndex });
            toast.success(t('patientProfile.mobile.treatmentDeleted'));
            setPendingDelete(null);
            setRefreshTick((tick) => tick + 1);
          } catch (err) {
            console.error(err);
            toast.error(t('patientProfile.mobile.deleteError'));
          } finally {
            setDeletingTreatment(false);
          }
        }}
      />
      {implantModalOpen && (
        <ImplantForm
          open={implantModalOpen}
          onClose={() => { setImplantModalOpen(false); setSelectedImplant(null); }}
          implant={selectedImplant}
          patients={patient ? [patient] : allPatients}
          services={services}
          onSaved={() => {
            setImplantModalOpen(false);
            setSelectedImplant(null);
            setRefreshTick(tick => tick + 1);
          }}
        />
      )}
    </div>
  );
}
