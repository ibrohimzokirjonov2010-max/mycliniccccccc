import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import { planDraftError } from '@/lib/planDraft';
import { createSubmitLock } from '@/lib/submitLock';
import { buildToothHistory } from '@/lib/toothHistory';
import { useTranslation } from '@/i18n/LanguageContext';
import { useClinic } from '@/lib/ClinicContext';
import { toothServiceMismatch, serviceToothKind } from '@/lib/toothServiceMatch';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
  ClipboardList, Check, ArrowLeft, ArrowRight, Lock, 
  X, UserCircle2, CheckCircle2, Printer, 
  Search, Download, Wallet
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ProfessionalOdontogram from '../patients/ProfessionalOdontogram';
import PatientSelect from '../patients/PatientSelect';
import { cn, getServiceStatusLabel, getTreatmentTypeLabel, getServiceCategoryLabel, formatPhone  , formatCurrency } from '@/lib/utils';
import { formatMoneyDigits } from '@/lib/currencyLabel';
import { getToothIllustrationSrc, pickIllustrationKindFromServices } from '@/utils/toothIllustration';
import { ADULT_LOWER_ROW, ADULT_UPPER_ROW, fdiChartImageFlip } from '@/lib/fdiNotation';
import { paymentsForPlan } from '@/lib/treatmentDelete';
import { isPlanLocked } from '@/lib/planLock';
import { offerNextAppointment } from '@/lib/nextAppointment';
import JawChoice from '@/components/patients/JawChoice';
import { ToothMarkerOverlay, ToothCountBadge, buildToothPlanMarkers, categoryColorOf } from './ToothPlanMarkers';
import {
  applyJawChoice,
  collectJawRows,
  expandJawToothNumbers,
  isJawStorageKey,
  jawFamily,
  jawFromFdi,
  jawIllustration,
  jawScopeFromLabel,
  jawServiceSelected,
  toothSlotLabel,
} from '@/lib/jawServices';
import { tashkentToday } from '@/lib/clinicTime';
import InvoiceBrandMark from '@/components/invoices/InvoiceBrandMark';
import '@/components/invoices/invoicePaper.css';
import { captureInvoicePng } from '@/lib/invoiceCapture';

const idToFdi = (idStr) => {
  if (!idStr) return '';
  const match = String(idStr).match(/^(ur|ul|lr|ll)(\d+)(c)?$/);
  if (!match) return idStr;
  const [, quad, num, isChild] = match;
  const qMap = isChild ? { ur: 5, ul: 6, ll: 7, lr: 8 } : { ur: 1, ul: 2, ll: 3, lr: 4 };
  return `${qMap[quad]}${num}`;
};

const fdiToInternal = (fdi) => {
  const match = String(fdi || '').trim().match(/^([1-8])(\d)$/);
  if (!match) return String(fdi || '');
  const [, quad, num] = match;
  const qMap = { '1': 'ur', '2': 'ul', '3': 'll', '4': 'lr', '5': 'ur', '6': 'ul', '7': 'll', '8': 'lr' };
  const suffix = Number(quad) >= 5 ? 'c' : '';
  return `${qMap[quad]}${num}${suffix}`;
};

const REMOVED_TOOTH_STATUS = 'Olib tashlangan'; // i18n-allow: stored status value

const CATEGORY_MAP = {
  'TERAPIYA (ENDO + PLOMBA)': { color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-100' }, // i18n-allow: stored status value
  'TERAPIYA( ENDO +PLOMBA)': { color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-100' }, // i18n-allow: stored status value
  'XIRURGIYA': { color: 'text-rose-600', bg: 'bg-rose-50', border: 'border-rose-100' }, // i18n-allow: stored status value
  'ORTOPEDIYA': { color: 'text-violet-600', bg: 'bg-violet-50', border: 'border-violet-100' }, // i18n-allow: stored status value
  'ORTODONTIYA': { color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-100' } // i18n-allow: stored status value
};

const ALLOWED_CATEGORIES = [
  'TERAPIYA (ENDO + PLOMBA)', // i18n-allow: stored status value
  'ORTOPEDIYA', // i18n-allow: stored status value
  'XIRURGIYA', // i18n-allow: stored status value
  'ORTODONTIYA', // i18n-allow: stored status value
  'GIGIENA VA PROFILAKTIKA', // i18n-allow: stored status value
  'ESTETIK STOMATOLOGIYA', // i18n-allow: stored status value
  'BOLALAR STOMATOLOGIYASI', // i18n-allow: stored status value
  'IMPLANTATSIYA', // i18n-allow: stored status value
  'ENDODONTIYA' // i18n-allow: stored status value
];

const autoCategorize = (name) => {
  const n = name?.toLowerCase() || '';
  if (n.includes('implant')) return 'IMPLANTATSIYA'; // i18n-allow: stored status value
  if (n.includes('bolalar') || n.includes('child')) return 'BOLALAR STOMATOLOGIYASI'; // i18n-allow: stored status value
  if (n.includes('gigiyena') || n.includes('profilaktika') || n.includes('toshlarni') || n.includes('skaler')) return 'GIGIENA VA PROFILAKTIKA'; // i18n-allow: stored status value
  if (n.includes('vinir') || n.includes('oqartirish') || n.includes('bleaching') || n.includes('estetik')) return 'ESTETIK STOMATOLOGIYA'; // i18n-allow: stored status value
  if (n.includes('endo') || n.includes('kanal')) return 'ENDODONTIYA'; // i18n-allow: stored status value
  if (n.includes('olish') || n.includes('sug\'urish') || n.includes('xirurg') || n.includes('anesteziya')) return 'XIRURGIYA'; // i18n-allow: stored status value
  if (n.includes('karonka') || n.includes('protez') || n.includes('sirkoniy') || n.includes('ko\'prik')) return 'ORTOPEDIYA'; // i18n-allow: stored status value
  if (n.includes('breket') || n.includes('reteyner') || n.includes('plastinka') || n.includes('ortodont')) return 'ORTODONTIYA'; // i18n-allow: stored status value
  return 'TERAPIYA (ENDO + PLOMBA)'; // i18n-allow: stored status value
};

const getCategoryName = (cat) => {
  if (!cat) return '';
  const c = cat.toUpperCase();
  if (c === 'TERAPIYA (ENDO + PLOMBA)' || c === 'TERAPIYA( ENDO +PLOMBA)') return 'Terapiya'; // i18n-allow: stored status value
  if (c === 'ORTOPEDIYA') return 'Ortopediya'; // i18n-allow: stored status value
  if (c === 'ESTETIK STOMATOLOGIYA') return 'Estetika'; // i18n-allow: stored status value
  if (c === 'XIRURGIYA') return 'Xirurgiya'; // i18n-allow: stored status value
  if (c === 'ORTODONTIYA') return 'Ortodontiya'; // i18n-allow: stored status value
  if (c === 'GIGIENA VA PROFILAKTIKA') return 'Gigiyena'; // i18n-allow: stored status value
  if (c === 'BOLALAR STOMATOLOGIYASI') return 'Pediatriya'; // i18n-allow: stored status value
  if (c === 'IMPLANTATSIYA') return 'Implantatsiya'; // i18n-allow: stored status value
  if (c === 'ENDODONTIYA') return 'Endodontiya'; // i18n-allow: stored status value
  return cat;
};

const CATEGORY_DISPLAY_KEYS = {
  'TERAPIYA (ENDO + PLOMBA)': 'treatmentPlan.modal.categories.therapy', // i18n-allow: stored status value
  'TERAPIYA( ENDO +PLOMBA)': 'treatmentPlan.modal.categories.therapy', // i18n-allow: stored status value
  'ENDODONTIYA': 'treatmentPlan.modal.categories.endodontics', // i18n-allow: stored status value
  'XIRURGIYA': 'treatmentPlan.modal.categories.surgery', // i18n-allow: stored status value
  'ORTOPEDIYA': 'treatmentPlan.modal.categories.orthopedics', // i18n-allow: stored status value
  'ORTODONTIYA': 'treatmentPlan.modal.categories.orthodontics', // i18n-allow: stored status value
  'GIGIENA VA PROFILAKTIKA': 'treatmentPlan.modal.categories.hygiene', // i18n-allow: stored status value
  'ESTETIK STOMATOLOGIYA': 'treatmentPlan.modal.categories.esthetics', // i18n-allow: stored status value
  'BOLALAR STOMATOLOGIYASI': 'treatmentPlan.modal.categories.pediatric', // i18n-allow: stored status value
  'IMPLANTATSIYA': 'treatmentPlan.modal.categories.implant', // i18n-allow: stored status value
};

const categoryDisplayLabel = (cat, t) => {
  if (!cat) return '';
  const key = CATEGORY_DISPLAY_KEYS[String(cat).toUpperCase()] || CATEGORY_DISPLAY_KEYS[cat];
  return key ? t(key) : cat;
};

const localizedJawFamilyTitle = (family, t) => {
  if (family === 'babochka') return t('toothChart.legend.babochka');
  if (family === 'protez') return t('toothChart.legend.protez');
  return t('toothChart.legend.breket');
};

const localizedToothSlotLabel = (toothId, t) => {
  if (toothId === '__jaw_upper') return t('toothChart.upperJaw');
  if (toothId === '__jaw_lower') return t('toothChart.lowerJaw');
  return toothSlotLabel(toothId);
};

const localizedMarkerTitle = (fdi, marker, t) => {
  if (!marker) return t('treatmentPlan.modal.toothNoService', { fdi });
  const names = (marker.names || []).map((n) => `• ${n}`).join('\n');
  return t('treatmentPlan.modal.toothServiceList', { fdi, count: marker.count, names });
};

const PLAN_DRAFT_ERROR_KEYS = {
  'Rejada kamida bitta xizmat bo‘lishi kerak': 'treatmentPlan.modal.errors.needService', // i18n-allow: stored status value
  'Reja narxi 0 bo‘lishi mumkin emas': 'treatmentPlan.modal.errors.zeroPrice', // i18n-allow: stored status value
};

const isServiceCompatibleWithTooth = (svc, toothId) => {
  if (!toothId) return true;
  if (!svc?.requires_tooth) return true;
  const allowed = Array.isArray(svc.tooth_numbers) ? svc.tooth_numbers.map(Number) : [];
  if (allowed.length === 0) return true;
  const targetFdi = Number(idToFdi(toothId));
  return allowed.includes(targetFdi);
};

const CategoryAccordion = ({ title, services, activeTooth, toothData, toggleService }) => {
  const [open, setOpen] = useState(true);
  const { t } = useTranslation();

  const friendlyTitle = categoryDisplayLabel(title, t) || title;

  return (
    <div className="border border-slate-100 rounded-lg overflow-hidden bg-white shadow-sm transition-all duration-200">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full px-3 py-1.5 flex items-center justify-between bg-slate-50/80 hover:bg-slate-100/50 transition-colors border-none"
      >
        <span className="text-[11px] font-black uppercase text-slate-600 tracking-wider">{friendlyTitle}</span>
        <svg 
          className={cn("w-3 h-3 text-slate-400 transition-transform duration-200", open && "rotate-180")} 
          viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      
      {open && (
        <div className="p-1 space-y-1 divide-y divide-slate-50">
          {services.map(svc => {
            const hasIt = jawFamily(svc.name)
              ? jawServiceSelected(svc, toothData)
              : activeTooth !== null && (toothData[activeTooth]?.services || []).some(s => s.service_id === svc.id);
            return (
              <button
                key={svc.id}
                type="button"
                onClick={() => toggleService(activeTooth, svc)}
                className={cn(
                  "w-full px-2.5 py-1.5 flex items-center justify-between text-left rounded-md transition-all border-none",
                  hasIt 
                    ? "bg-emerald-50 text-emerald-800 font-extrabold shadow-inner" 
                    : "hover:bg-slate-50 text-slate-600"
                )}
              >
                <span className="text-[11px] font-bold uppercase truncate mr-2 flex-1">{svc.name}</span>
                <span className="text-[11px] font-black text-emerald-600 shrink-0">{formatCurrency(svc.price || 0)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const formatDepartmentPlanName = (services = [], selectedTeeth = []) => {
  const categories = [...new Set(
    (services || [])
      .map((service) => service?.category || autoCategorize(service?.service_name || service?.name))
      .filter(Boolean)
  )];

  const toothLabel = Array.isArray(selectedTeeth) && selectedTeeth.length
    ? ` (#${selectedTeeth.map(idToFdi).join(', ')})`
    : '';

  if (!categories.length) return `Davolash rejasi${toothLabel}`; // i18n-allow: stored status value

  const normalized = categories.map((category) => {
    if (category === 'TERAPIYA (ENDO + PLOMBA)' || category === 'TERAPIYA( ENDO +PLOMBA)') return 'Terapiya'; // i18n-allow: stored status value
    if (category === 'ORTOPEDIYA') return 'Ortopediya'; // i18n-allow: stored status value
    if (category === 'XIRURGIYA') return 'Xirurgiya'; // i18n-allow: stored status value
    if (category === 'ORTODONTIYA') return 'Ortodontiya'; // i18n-allow: stored status value
    if (category === 'GIGIENA VA PROFILAKTIKA') return 'Gigiyena'; // i18n-allow: stored status value
    if (category === 'ESTETIK STOMATOLOGIYA') return 'Estetik stomatologiya'; // i18n-allow: stored status value
    if (category === 'BOLALAR STOMATOLOGIYASI') return 'Bolalar stomatologiyasi'; // i18n-allow: stored status value
    if (category === 'IMPLANTATSIYA') return 'Implantatsiya'; // i18n-allow: stored status value
    if (category === 'ENDODONTIYA') return 'Endodontiya'; // i18n-allow: stored status value
    return category;
  });

  const compactName = normalized.length > 2
    ? `${normalized.slice(0, 2).join(', ')} +${normalized.length - 2} ta` // i18n-allow: stored status value
    : normalized.join(', ');

  return `${compactName}${toothLabel}`;
};

// plan-discount-chips-v1: same CHEGIRMA selector as the new-patient wizard step 2
// (Yo'q / 10% / 20% / 30% / Boshqa). Saved with the wizard's rule:
// discount_amount = round(raw * % / 100), total_price = raw - discount_amount.
function PlanDiscountChips({ discount, onChange, disabled = false, className = '' }) {
  const { t } = useTranslation();
  const [custom, setCustom] = useState(false);
  const [value, setValue] = useState('');
  const presets = [0, 10, 20, 30];
  const isPreset = presets.includes(Number(discount) || 0);
  const chip = (active) => cn(
    'px-2 py-0.5 min-h-[24px] rounded-md text-[10px] font-black transition-all border-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
    active ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200',
  );
  return (
    <div className={cn('flex items-center gap-1 flex-wrap', className)} data-testid="plan-discount-chips">
      <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">{t('odontogram.labelDiscount')}</span>
      {presets.map((val) => (
        <button
          key={val}
          type="button"
          disabled={disabled}
          data-discount={val}
          onClick={() => { onChange(val); setCustom(false); setValue(''); }}
          className={chip((Number(discount) || 0) === val && !custom)}
        >
          {val === 0 ? t('patients.wizard.noDiscount') : `${val}%`}
        </button>
      ))}
      <button
        type="button"
        disabled={disabled}
        data-discount="custom"
        onClick={() => setCustom(!custom)}
        className={chip(custom || !isPreset)}
      >
        {!custom && !isPreset ? `${discount}%` : t('common.other')}
      </button>
      {custom && (
        <span className="flex gap-1">
          <input
            type="text"
            inputMode="numeric"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 3))}
            placeholder="%"
            data-testid="plan-discount-custom"
            className="w-12 h-6 rounded border border-slate-200 text-center text-[11px] font-bold outline-none"
          />
          <button
            type="button"
            onClick={() => { const v = parseInt(value, 10); if (v >= 0 && v <= 100) { onChange(v); setCustom(false); } }}
            className="h-6 px-2 rounded bg-slate-900 text-white text-[10px] font-black border-none cursor-pointer"
          >
            OK
          </button>
        </span>
      )}
    </div>
  );
}

export default function TreatmentPlanModal({ open, onClose, plan, patients, services, onSaved, initialPatientId, onPay }) {
  const { t, language } = useTranslation();
  const navigate = useNavigate();
  const { clinicName, clinicPhone, clinicAddress, clinicLogo } = useClinic();
  const [step, setStep] = useState(1);
  const [patientId, setPatientId] = useState('');
  const [patientName, setPatientName] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [doctors, setDoctors] = useState([]);
  const [selectedTeeth, setSelectedTeeth] = useState([]);
  const [toothData, setToothData] = useState({});
  const [activeTooth, setActiveTooth] = useState(null);
  const [jawPrompt, setJawPrompt] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [serviceSearch, setServiceSearch] = useState('');
  const [discount, setDiscount] = useState(0); 
  const [saving, setSaving] = useState(false);
  const saveLockRef = useRef(createSubmitLock());
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [availableCategories, setAvailableCategories] = useState([...ALLOWED_CATEGORIES]);
  const [showCustomDiscount, setShowCustomDiscount] = useState(false);
  const [customDiscountAmount, setCustomDiscountAmount] = useState('');
  const [savedPlanData, setSavedPlanData] = useState(null);
  // Saqlangan (qoralama bo'lmagan) reja qulflanadi: yangi ish uchun "Yangi reja" ochiladi.
  // Shu modal ichida hozirgina saqlangan reja ham darhol qulflanadi (qayta Saqlash dublikat yaratmasligi uchun).
  const isLocked = isPlanLocked(plan) || !!savedPlanData;
  const notifyLocked = () => toast.info(t('treatmentPlan.modal.lockedToast'));
  const locale = t('common.locale');
  const currency = t('common.currency');
  const formatInvoiceDate = (value = new Date()) => new Date(value).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const formatInvoiceTime = (value = new Date()) => new Date(value).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const doctorDisplayName = (fallbackKey = 'treatmentPlan.modal.onDutyDoctor') => (
    doctorId ? (doctors.find(d => d.id === doctorId)?.name || t(fallbackKey)) : t('treatmentPlan.modal.doctorFallback')
  );
  const [isInstallment, setIsInstallment] = useState(false);
  const [installmentMonths, setInstallmentMonths] = useState(6);
  const [installmentAdvance, setInstallmentAdvance] = useState('');
  const [installmentStartDate, setInstallmentStartDate] = useState(tashkentToday());
  const [installmentServiceKeys, setInstallmentServiceKeys] = useState([]);
  const [removedToothFdis, setRemovedToothFdis] = useState([]);
  const [mobileSubTab, setMobileSubTab] = useState('plan'); // 'plan' or 'services'
  const mobileTeethScrollRef = useRef(null);

  useEffect(() => {
    if (step === 2 && mobileTeethScrollRef.current) {
      setTimeout(() => {
        if (mobileTeethScrollRef.current) {
          const container = mobileTeethScrollRef.current;
          const scrollWidth = container.scrollWidth;
          const clientWidth = container.clientWidth;
          container.scrollLeft = (scrollWidth - clientWidth) / 2;
        }
      }, 100);
    }
  }, [step]);

  useEffect(() => {
    const savedOrder = localStorage.getItem('service_category_order');
    let order = [];
    if (savedOrder) {
      try {
        order = JSON.parse(savedOrder);
      } catch (e) {
        order = [...ALLOWED_CATEGORIES];
      }
    } else {
      order = [...ALLOWED_CATEGORIES];
    }
    const cats = new Set(order);
    (services || []).forEach(s => {
      const cat = s.category || autoCategorize(s.name);
      if (cat && cat !== 'Barchasi' && cat !== 'Asosiy') cats.add(cat); // i18n-allow: stored status value
    });
    ALLOWED_CATEGORIES.forEach(c => cats.add(c));
    const catList = Array.from(cats);
    setAvailableCategories(catList);
  }, [services]);

  useEffect(() => {
    const fetchDoctors = async () => {
      try {
        const docs = await base44.entities.User.filter({ role: 'doctor' }, 'name');
        setDoctors(docs || []);
      } catch (err) {
        console.error('Failed to load doctors in TreatmentPlanModal:', err);
      }
    };
    if (open) {
      fetchDoctors();
    }
  }, [open]);

  // Reset form only when the modal opens (or plan/initialPatientId changes),
  // NOT when `patients` array identity refreshes — that was wiping patientId mid-selection.
  useEffect(() => {
    if (!open) return;

    if (plan) {
      setPatientId(plan.patient_id || '');
      setPatientName(plan.patient_name || '');
      setDoctorId(plan.doctor_id || '');
      
      const disc = Number(plan.discount_percent) || 0;
      setDiscount(disc);
      if (disc > 0 && ![10, 20, 30].includes(disc)) {
        setShowCustomDiscount(true);
        setCustomDiscountAmount(String(disc));
      } else {
        setShowCustomDiscount(false);
        setCustomDiscountAmount('');
      }

      const teeth = plan.tooth_number ? plan.tooth_number.split(',').map(s => s.trim()) : [];
      const internalTeeth = teeth.map(fdiToInternal).filter(Boolean);
      setSelectedTeeth(internalTeeth);
      const td = {};
      const planServices = plan.services || [];
      
      if (internalTeeth.length > 0) {
        internalTeeth.forEach((tInternal) => {
          const originalFdi = idToFdi(tInternal);
          // Match by either internal ID or raw FDI number to support all database formats
          const matchingServices = planServices.filter(s => 
            String(s.tooth) === String(tInternal) || 
            String(s.tooth) === String(originalFdi) ||
            String(s.tooth_number) === String(tInternal) ||
            String(s.tooth_number) === String(originalFdi)
          );
          td[tInternal] = { services: matchingServices };
        });
      } else {
        td[''] = { services: planServices.filter(s => !s.tooth || s.tooth === 'general') };
      }
      setToothData(td);

      if (plan.installment_plan) {
        setIsInstallment(true);
        setInstallmentMonths(plan.installment_plan.months || 6);
        setInstallmentAdvance((Number(plan.installment_plan.advance_payment) || 0) > 0 ? Number(plan.installment_plan.advance_payment) : '');
        setInstallmentStartDate(plan.installment_plan.start_date || tashkentToday());
        setInstallmentServiceKeys(plan.installment_plan.service_keys || []);
      } else {
        setIsInstallment(false);
      }
      setStep(1);
      return;
    }

    if (initialPatientId) {
      setPatientId(initialPatientId);
      const p = patients?.find(pat => String(pat.id) === String(initialPatientId));
      if (p) {
        setPatientName(p.full_name);
        setDoctorId(p.main_treatment_provider || '');
      }
      setStep(1);
    } else {
      setStep(1); 
      setPatientId(''); 
      setPatientName('');
      setDoctorId('');
    }
    setSelectedTeeth([]); 
    setSelectedCategory(availableCategories[0] || "");
    setToothData({}); 
    setActiveTooth(null); 
    setDiscount(0);
    setSavedPlanData(null);
    setIsInstallment(false);
    setInstallmentMonths(6);
    setInstallmentAdvance('');
    setInstallmentStartDate(tashkentToday());
    setInstallmentServiceKeys([]);
    // intentionally omit `patients` — refetch must not wipe in-progress selection
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, open, initialPatientId]); 

  useEffect(() => {
    let cancelled = false;

    const loadRemovedTeeth = async () => {
      if (!open || !patientId) {
        setRemovedToothFdis([]);
        return;
      }

      try {
        const records = await base44.entities.ToothRecord.filter({ patient_id: patientId }, 'tooth_number', 200);
        if (cancelled) return;

        const removedFdis = (records || [])
          .filter(record => String(record?.status || '').trim() === REMOVED_TOOTH_STATUS)
          .map(record => String(record?.tooth_number || '').trim())
          .filter(Boolean);

        setRemovedToothFdis(removedFdis);
      } catch (error) {
        if (!cancelled) {
          console.error('Removed teeth load error:', error);
          setRemovedToothFdis([]);
        }
      }
    };

    loadRemovedTeeth();
    return () => { cancelled = true; };
  }, [open, patientId]);

  const isRemovedTooth = useCallback((toothId) => {
    const fdi = String(idToFdi(toothId) || '').trim();
    return Boolean(fdi) && removedToothFdis.includes(fdi);
  }, [removedToothFdis]);

  const applySelectableTeeth = useCallback((teeth, nextActiveTooth = undefined) => {
    let requested = Array.isArray(teeth) ? teeth : [];
    if (isLocked) {
      const existing = new Set(selectedTeeth);
      if (requested.some((tId) => !existing.has(tId))) notifyLocked();
      requested = requested.filter((tId) => existing.has(tId));
    }
    const allowed = requested.filter(tId => !isRemovedTooth(tId));
    const blocked = requested.filter(tId => isRemovedTooth(tId));

    if (blocked.length > 0) {
      toast.error(t('treatmentPlan.modal.errors.removedTeeth', { teeth: blocked.map(idToFdi).join(', ') }));
    }

    setSelectedTeeth(allowed);
    setActiveTooth(() => {
      if (nextActiveTooth !== undefined) return nextActiveTooth;
      if (allowed.length === 0) return null;
      return allowed[allowed.length - 1] || null;
    });
  }, [isRemovedTooth, isLocked, selectedTeeth, t]);

  const allSelectedServices = useMemo(() => {
    return Object.entries(toothData).flatMap(([tId, td]) => 
      td.services.map((s, i) => ({ 
        ...s, 
        toothId: tId, 
        key: `${tId}-${s.service_id}-${i}` 
      }))
    );
  }, [toothData]);

  // Bemorning oldingi davolash rejalaridagi tish tarixi (faqat o'qish uchun)
  const [historyPlans, setHistoryPlans] = useState([]);
  useEffect(() => {
    if (!open || !patientId) { setHistoryPlans([]); return undefined; }
    let cancelled = false;
    (async () => {
      try {
        const rows = await base44.entities.TreatmentPlan.filter({ patient_id: patientId }, '-created_date', 200);
        if (!cancelled) setHistoryPlans(Array.isArray(rows) ? rows : []);
      } catch (error) {
        console.warn('Failed to load tooth history:', error);
        if (!cancelled) setHistoryPlans([]);
      }
    })();
    return () => { cancelled = true; };
  }, [open, patientId]);

  const toothHistory = useMemo(
    () => buildToothHistory(historyPlans, { excludePlanId: plan?.id }),
    [historyPlans, plan?.id]
  );

  const historyMarkers = useMemo(() => {
    const markers = {};
    Object.entries(toothHistory).forEach(([fdi, rows]) => {
      const done = rows.some((row) => row.done);
      const planned = rows.some((row) => !row.done);
      if (done || planned) markers[fdiToInternal(fdi)] = { done, planned };
    });
    return markers;
  }, [toothHistory]);

  // Reja uchun tanlangan xizmatlar: har bir tishda kategoriya rangidagi badge (soni) + tooltip
  const planMarkers = useMemo(() => buildToothPlanMarkers(toothData, isJawStorageKey), [toothData]);

  const odontogramStatuses = useMemo(() => {
    const statuses = {};
    
    (removedToothFdis || []).forEach(fdi => {
      const internalId = fdiToInternal(fdi);
      if (internalId) {
        statuses[internalId] = { status: 'extracted', label: t('odontogram.statuses.extracted') };
      }
    });

    Object.entries(toothData || {}).forEach(([tId, data]) => {
      if (isJawStorageKey(tId)) return;
      const servicesList = data?.services || [];
      if (!servicesList.length) return;

      let hasExtracted = false;
      let hasCanal = false;
      let hasFilling = false;
      let hasCaries = false;
      let hasCrown = false;
      let hasImplant = false;

      servicesList.forEach(svc => {
        const name = String(svc.service_name || svc.name || '').toLowerCase();
        if (name.includes('olish') || name.includes('sug\'urish') || name.includes('ekstraks') || name.includes('extraction')) { // i18n-allow: stored status value
          hasExtracted = true;
        } else if (name.includes('implant')) {
          hasImplant = true;
        } else if (name.includes('endo') || name.includes('kanal') || name.includes('pulpit') || name.includes('endodont')) { // i18n-allow: stored status value
          hasCanal = true;
        } else if (name.includes('plomba') || name.includes('restavratsiya') || name.includes('vinir')) { // i18n-allow: stored status value
          hasFilling = true;
        } else if (name.includes('karonka') || name.includes('toj') || name.includes('crown') || name.includes('protez')) { // i18n-allow: stored status value
          hasCrown = true;
        } else if (name.includes('kariyes') || name.includes('caries') || name.includes('karies')) { // i18n-allow: stored status value
          hasCaries = true;
        }
      });

      let statusKey = 'planned';
      if (hasExtracted) statusKey = 'extracted';
      else if (hasImplant) statusKey = 'implant';
      else if (hasCrown) statusKey = 'crown';
      else if (hasCanal) statusKey = 'in_progress';
      else if (hasFilling) statusKey = 'completed';
      else if (hasCaries) statusKey = 'caries';

      // Last selected service wins so choosing ENDO immediately swaps the PNG.
      const illustrationKind = pickIllustrationKindFromServices(servicesList, { preferLast: true });

      statuses[tId] = {
        status: statusKey,
        illustrationKind: illustrationKind || undefined,
        services: servicesList,
        preferLastIllustration: true,
        condition: hasCaries ? t('odontogram.diagnoses.caries') : (hasCanal ? t('odontogram.diagnoses.pulpit') : null),
        treatment: hasExtracted ? t('odontogram.statuses.extracted') : (hasCanal ? t('odontogram.treatments.endo') : (hasFilling ? t('odontogram.treatments.restoration') : (hasCrown ? t('odontogram.statuses.crown') : (hasImplant ? t('odontogram.statuses.implant') : t('toothChart.treatment'))))),
        serviceName: servicesList.map(s => s.service_name || s.name).join(', '),
      };
    });

    ['upper', 'lower'].forEach((jaw) => {
      const lines = collectJawRows({ [jaw === 'lower' ? '__jaw_lower' : '__jaw_upper']: toothData[jaw === 'lower' ? '__jaw_lower' : '__jaw_upper'] });
      if (!lines.length) return;
      const family = jawFamily(lines[0].service_name || lines[0].name);
      expandJawToothNumbers(jaw).forEach((fdi) => {
        const internalId = fdiToInternal(String(fdi));
        if (!internalId || statuses[internalId]?.status === 'extracted') return;
        statuses[internalId] = {
          ...(statuses[internalId] || {}),
          status: statuses[internalId]?.status || 'planned',
          illustrationKind: family ? jawIllustration(family) : statuses[internalId]?.illustrationKind,
          preferLastIllustration: true,
          serviceName: lines.map((line) => line.service_name).join(', '),
        };
      });
    });

    return statuses;
  }, [toothData, removedToothFdis, t]);


  const installmentTotal = useMemo(() => {
    if (!isInstallment) return 0;
    const effectiveKeys = installmentServiceKeys.length === 0
      ? allSelectedServices.map(s => s.key)
      : installmentServiceKeys;

    return allSelectedServices
      .filter(s => effectiveKeys.includes(s.key))
      .reduce((sum, s) => sum + (Number(s.price) || 0), 0);
  }, [allSelectedServices, installmentServiceKeys, isInstallment]);

  const discountedInstallmentTotal = useMemo(() => {
    return Math.floor(installmentTotal * (1 - discount / 100));
  }, [installmentTotal, discount]);

  const filteredServices = useMemo(() => {
    if (!services) return [];
    const q = serviceSearch.trim().toLowerCase();
    return services.filter(s => {
      const cat = s.category || autoCategorize(s.name);
      const matchesCat = !selectedCategory || cat.toLowerCase() === selectedCategory.toLowerCase();
      const matchesSearch = !q || (s.name || '').toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [services, selectedCategory, serviceSearch]);

  const toggleService = (toothNum, svc) => {
    if (isLocked) { notifyLocked(); return; }
    if (isJawStorageKey(toothNum)) {
      setToothData(prev => ({
        ...prev,
        [toothNum]: {
          ...(prev[toothNum] || {}),
          services: (prev[toothNum]?.services || []).filter(s => s.service_id !== svc.id),
        },
      }));
      return;
    }
    const family = jawFamily(svc?.name || svc?.service_name);
    if (family) {
      const namedScope = jawScopeFromLabel(svc?.name || svc?.service_name);
      setJawPrompt({
        family,
        title: localizedJawFamilyTitle(family, t),
        preset: namedScope || jawFromFdi(idToFdi(toothNum || activeTooth)),
      });
      return;
    }
    const targets = isBulkMode ? selectedTeeth : [toothNum].filter(Boolean);
    if (targets.length === 0) return;
    const blockedTargets = targets.filter(isRemovedTooth);
    if (blockedTargets.length > 0) {
      toast.error(t('treatmentPlan.modal.errors.removedToothService', { teeth: blockedTargets.map(idToFdi).join(', ') }));
      return;
    }

    const mismatch = targets.map((tId) => {
      const fdi = idToFdi(tId);
      const raw = toothServiceMismatch(svc.name || svc.service_name, fdi);
      if (!raw) return '';
      const want = serviceToothKind(svc.name || svc.service_name);
      const name = svc.name || svc.service_name;
      return want === 'primary'
        ? t('treatmentPlan.modal.errors.primaryOnPermanent', { fdi, name })
        : t('treatmentPlan.modal.errors.permanentOnPrimary', { fdi, name });
    }).find(Boolean);
    if (mismatch) toast.warning(mismatch);

    if (svc.requires_tooth && Array.isArray(svc.tooth_numbers) && svc.tooth_numbers.length > 0) {
      const allowedNums = svc.tooth_numbers.map(Number);
      const invalidTargets = targets.filter(tId => !allowedNums.includes(Number(idToFdi(tId))));
      if (invalidTargets.length > 0) {
        toast.error(t('treatmentPlan.modal.errors.serviceToothLimit', { name: svc.name, teeth: allowedNums.sort((a,b)=>a-b).join(', ') }));
        return;
      }
    }

    setToothData(prev => {
      const next = { ...prev };
      targets.forEach(tId => {
        const td = next[tId] || { services: [] };
        const exists = td.services.find(s => s.service_id === svc.id);
        const newSvcs = exists 
            ? td.services.filter(s => s.service_id !== svc.id) 
            : [...td.services, { 
                service_id: svc.id, 
                service_name: svc.name, 
                category: svc.category || autoCategorize(svc.name),
                price: svc.price, 
                completed: false 
              }];
        next[tId] = { ...td, services: newSvcs };
      });
      return next;
    });
  };

  const confirmJawChoice = (choice) => {
    if (!jawPrompt?.family) return;
    setToothData(prev => applyJawChoice(prev, jawPrompt.family, choice, services));
    setJawPrompt(null);
  };

  const removeService = (toothNum, svcId) => {
    if (isLocked) { notifyLocked(); return; }
    setToothData(prev => {
        const td = prev[toothNum];
        if (!td) return prev;
        return { ...prev, [toothNum]: { ...td, services: td.services.filter(s => s.service_id !== svcId) } };
    });
  };

  const toothTotal = (t) => (toothData[t]?.services || []).reduce((s, sv) => s + (sv.price || 0), 0);
  // rawTotal вЂ” barcha tanlangan tishlar VA umumiy xizmatlar yig'indisi
  const rawTotal = Object.keys(toothData).reduce((s, t) => s + toothTotal(t), 0);
  // One discount rule (same as the new-patient wizard): amount rounded, total = raw - amount.
  const discountAmount = Math.round((rawTotal * (Number(discount) || 0)) / 100);
  const finalTotal = Math.max(0, rawTotal - discountAmount);
  const customDiscountPercentValue = Math.max(0, Math.min(100, Number(customDiscountAmount) || 0));
  const customDiscountPreviewAmount = Math.floor((rawTotal * customDiscountPercentValue) / 100);
  const customDiscountPreviewTotal = Math.max(0, Math.floor(rawTotal - customDiscountPreviewAmount));

  const generateInvoicePDF = async () => {
    try {
      toast.info(t('treatmentPlan.modal.toasts.imagePreparing'), { id: "invoice-download" });
      
      const element = document.getElementById('treatment-plan-receipt');
      if (!element) return;

      const href = await captureInvoicePng(element);
      const link = document.createElement('a');
      link.download = `Invoice_${patientName?.replace(/\s+/g, '_') || 'Patient'}.png`;
      link.href = href;
      link.click();
      
      toast.success(t('treatmentPlan.modal.toasts.downloadSuccess'), { id: "invoice-download" });
    } catch (e) {
      console.error(e);
      toast.error(t('treatmentPlan.modal.toasts.downloadError'), { id: "invoice-download" });
    }
  };  const handleSave = async () => {
    if (isLocked) { notifyLocked(); return null; }
    if (!saveLockRef.current.tryAcquire()) return null;
    if (!patientId) {
      toast.error(t('treatmentPlan.choosePatient'));
      saveLockRef.current.release();
      return;
    }
    if (!doctorId) {
      toast.error(t('payments.doctorPlaceholder'));
      saveLockRef.current.release();
      return;
    }
    const draftError = planDraftError(
      [
        ...Object.values(toothData || {}).flatMap((td) => td?.services || []),
        ...collectJawRows(toothData),
      ],
      finalTotal,
    );
    if (draftError) {
      toast.error(PLAN_DRAFT_ERROR_KEYS[draftError] ? t(PLAN_DRAFT_ERROR_KEYS[draftError]) : draftError);
      saveLockRef.current.release();
      return null;
    }
    setSaving(true);
    try {
      const jawRows = collectJawRows(toothData);
      const allSvcs = [
        ...Object.entries(toothData).flatMap(([tId, td]) => {
          if (isJawStorageKey(tId)) return [];
          return (td.services || []).map(s => ({ ...s, tooth: tId === '' ? 'general' : tId }));
        }),
        ...jawRows.map(s => ({ ...s, tooth: s.tooth_number })),
      ];
      const jawLabels = jawRows.map(row => row.tooth_number).filter(Boolean);
      const scopeLabel = [...selectedTeeth.map(idToFdi), ...jawLabels].filter(Boolean).join(', ');
      const effectiveInstallmentServiceKeys = isInstallment && installmentServiceKeys.length === 0
        ? allSelectedServices.map(s => s.key)
        : installmentServiceKeys;
      
      const selectedDoc = doctors.find(d => d.id === doctorId);
      const payload = {
        patient_id: patientId,
        patient_name: patientName,
        doctor_id: doctorId,
        doctor_name: selectedDoc?.name || selectedDoc?.full_name || '',
        status: 'planned',
        priority: 'medium',
        tooth_number: scopeLabel,
        services: allSvcs,
        total_price: finalTotal,
        discount_percent: discount,
        discount_amount: discountAmount,
        notes: `Davolash rejasi: ${scopeLabel}`, // i18n-allow: stored status value
        installment_plan: isInstallment ? {
          months: installmentMonths,
          advance_payment: installmentAdvance,
          start_date: installmentStartDate,
          monthly_amount: Math.max(0, Math.floor((discountedInstallmentTotal - installmentAdvance) / installmentMonths)),
          total_amount: discountedInstallmentTotal,
          service_keys: effectiveInstallmentServiceKeys,
          paid_months: []
        } : null
      };

      const jawOnly = jawRows.length > 0 && jawRows.length === allSvcs.length;
      const compactName = jawOnly
        ? jawRows.map(row => row.service_name).join(', ')
        : formatDepartmentPlanName(allSvcs, selectedTeeth);
      const proposedName = (compactName || 'Davolash rejasi').trim(); // i18n-allow: stored status value

      // Duplicate plan check: if creating a new plan, ensure no active plan with the same name exists
      if (!plan) {
        const existingPlans = await base44.entities.TreatmentPlan.filter({ patient_id: patientId });
        const isDuplicate = existingPlans.some(p => 
          p.name?.trim().toLowerCase() === proposedName.toLowerCase() && 
          p.status !== 'completed' && 
          p.status !== 'cancelled'
        );
        if (isDuplicate) {
          toast.error(t('treatmentPlan.modal.errors.duplicatePlan'));
          setSaving(false);
          saveLockRef.current.release();
          return;
        }
      }

      let currentPlan;
      if (plan) {
        currentPlan = await base44.entities.TreatmentPlan.update(plan.id, {
          ...payload,
          name: proposedName
        }, { silent: true });
      } else {
        currentPlan = await base44.entities.TreatmentPlan.create({ 
          ...payload, 
          name: proposedName
        }, { silent: true });
      }
      
      // --- PROFESSIONAL LINKED DEBT LOGIC ---
      const planId = currentPlan.id;
      const linkedContext = `Linked to Plan: ${planId}`;
      
      // Notes are stored with encoded tech data, so an exact notes match misses the row.
      const existingPayments = await paymentsForPlan(patientId, planId);

      const debtPayment = existingPayments.find(p => String(p.type || '').toLowerCase() === 'debt');
      const discountPayment = existingPayments.find(p => String(p.type || '').toLowerCase() === 'discount');

      // 1. Manage Debt — chegirma bilan hisoblab saqlaymiz (finalTotal = chegirmali narx)
      if (finalTotal > 0) {
        if (debtPayment) {
          // Update existing debt with discounted price
          await base44.entities.Payment.update(debtPayment.id, {
            amount: finalTotal,
            doctor_id: doctorId,
            category: `Reja yangilandi: ${scopeLabel}${discount > 0 ? ` (-${discount}% chegirma)` : ''}`, // i18n-allow: stored status value
            date: tashkentToday()
          }, { silent: true });
        } else {
          // Create new linked debt with discounted price
          await base44.entities.Payment.create({
            patient_id: patientId,
            patient_name: patientName,
            doctor_id: doctorId,
            type: 'Debt',
            category: `Reja: ${scopeLabel}${discount > 0 ? ` (-${discount}% chegirma)` : ''}`, // i18n-allow: stored status value
            amount: finalTotal,
            method: '—',
            date: tashkentToday(),
            notes: linkedContext
          }, { silent: true });
        }
      } else if (debtPayment) {
        // If total is now 0, remove the debt
        await base44.entities.Payment.delete(debtPayment.id);
      }

      // 1.1 Manage Advance Payment for Installment
      const advancePayment = existingPayments.find(p => p.category?.includes("Boshlang'ich to'lov")); // i18n-allow: stored status value
      
      if (isInstallment && installmentAdvance > 0) {
        if (!advancePayment) {
          await base44.entities.Payment.create({
            patient_id: patientId,
            patient_name: patientName,
            doctor_id: doctorId,
            type: 'Income',
            category: `Boshlang'ich to'lov: ${currentPlan.name}`, // i18n-allow: stored status value
            amount: installmentAdvance,
            method: 'Cash',
            date: tashkentToday(),
            notes: linkedContext
          }, { silent: true });
          
          currentPlan.paid_amount = (Number(currentPlan.paid_amount) || 0) + installmentAdvance;
          await base44.entities.TreatmentPlan.update(currentPlan.id, {
            paid_amount: currentPlan.paid_amount
          }, { silent: true });
        } else if (advancePayment.amount !== installmentAdvance) {
          await base44.entities.Payment.update(advancePayment.id, {
            amount: installmentAdvance
          }, { silent: true });
          
          const delta = installmentAdvance - advancePayment.amount;
          currentPlan.paid_amount = (Number(currentPlan.paid_amount) || 0) + delta;
          await base44.entities.TreatmentPlan.update(currentPlan.id, {
            paid_amount: currentPlan.paid_amount
          }, { silent: true });
        }
      } else if (advancePayment) {
        await base44.entities.Payment.delete(advancePayment.id);
        const delta = advancePayment.amount;
        currentPlan.paid_amount = Math.max(0, (Number(currentPlan.paid_amount) || 0) - delta);
        await base44.entities.TreatmentPlan.update(currentPlan.id, {
          paid_amount: currentPlan.paid_amount
        }, { silent: true });
      }

      // 2. Manage Discount
      // Endi Debt payment chegirmali narxni o'z ichiga oladi (finalTotal = chegirmali summa)
      // Shuning uchun alohida Discount payment yaratmaymiz вЂ” ikki marta chegirma bo'lmasligi uchun
      // Lekin eski Discount payment mavjud bo'lsa o'chiramiz (legacy cleanup)
      if (discountPayment) {
        await base44.entities.Payment.delete(discountPayment.id);
      }

      // 3. Barcha to'lovlardan qayta hisoblash вЂ” eng aniq natija
      // Debt payment = chegirmali narx, shuning uchun Discount ni qo'shimcha ayirmaymiz
      const allPays = await base44.entities.Payment.filter({ patient_id: patientId }, 'date', 5000);

      const totalDebts    = (allPays || []).filter(p => p.type?.toLowerCase() === 'debt').reduce((s, p) => s + (Number(p.amount) || 0), 0);
      const totalIncomes  = (allPays || []).filter(p => p.type?.toLowerCase() === 'income').reduce((s, p) => s + (Number(p.amount) || 0), 0);
      const totalRefunds  = (allPays || []).filter(p => p.type?.toLowerCase() === 'refund').reduce((s, p) => s + (Number(p.amount) || 0), 0);
      // Discount ni faqat legacy (eski) qarzlarni balanslashtirish uchun ayiramiz
      // Yangi rejalar uchun Debt payment allaqachon chegirmali, shuning uchun qo'shimcha Discount payment yo'q
      const totalDiscounts = (allPays || []).filter(p => p.type?.toLowerCase() === 'discount').reduce((s, p) => s + Math.abs(Number(p.amount) || 0), 0);

      const finalDebt = Math.max(0, (totalDebts + totalRefunds) - (totalIncomes + totalDiscounts));
      const finalPaid = totalIncomes;

      await base44.entities.Patient.update(patientId, {
        total_paid: finalPaid,
        total_debt: finalDebt,
      }, { silent: true });

      setSavedPlanData(currentPlan);

      toast.success(t('treatmentPlan.modal.toasts.saved'));
      const savedPatient = (patients || []).find((row) => String(row.id) === String(patientId));
      offerNextAppointment(navigate, {
        patientId,
        patientName: savedPatient?.full_name || savedPatient?.name || '',
        doctorId,
        doctorName: selectedDoc?.name || selectedDoc?.full_name || '',
      });
      if (onSaved) onSaved();
      if (step < 3) setStep(3);
      return currentPlan;
    } catch (e) {
      console.error(e);
      toast.error(t('common.error'));
      return null;
    } finally { 
      setSaving(false);
      saveLockRef.current.release();
    }
  };

  // Step 3 da chegirma o'zgarganda DB ni yangilash
  const applyDiscountOnly = async (newDiscount) => {
    const planToUpdate = savedPlanData || plan;
    if (!planToUpdate?.id) return;
    setSaving(true);
    try {
      const newDiscountAmount = Math.round((rawTotal * newDiscount) / 100);
      const newFinalTotal = Math.max(0, rawTotal - newDiscountAmount);
      
      // Rejani yangilash
      await base44.entities.TreatmentPlan.update(planToUpdate.id, {
        total_price: newFinalTotal,
        discount_percent: newDiscount,
        discount_amount: newDiscountAmount,
      });

      // Debt payment ni yangilash
      const existingPayments = await paymentsForPlan(patientId, planToUpdate.id);
      const debtPayment = existingPayments.find(p => String(p.type || '').toLowerCase() === 'debt');
      const discountPayment = existingPayments.find(p => String(p.type || '').toLowerCase() === 'discount');

      if (newFinalTotal > 0 && debtPayment) {
        await base44.entities.Payment.update(debtPayment.id, {
          amount: newFinalTotal,
          category: `Reja yangilandi${newDiscount > 0 ? ` (-${newDiscount}% chegirma)` : ''}`, // i18n-allow: stored status value
          date: tashkentToday()
        });
      }
      // Legacy discount payment ni o'chirish
      if (discountPayment) {
        await base44.entities.Payment.delete(discountPayment.id);
      }

      // Bemorning umumiy qarzini qayta hisoblash
      const allPays = await base44.entities.Payment.filter({ patient_id: patientId }, 'date', 5000);
      const totalDebts   = (allPays || []).filter(p => p.type?.toLowerCase() === 'debt').reduce((s, p) => s + (Number(p.amount) || 0), 0);
      const totalIncomes = (allPays || []).filter(p => p.type?.toLowerCase() === 'income').reduce((s, p) => s + (Number(p.amount) || 0), 0);
      const totalRefunds = (allPays || []).filter(p => p.type?.toLowerCase() === 'refund').reduce((s, p) => s + (Number(p.amount) || 0), 0);
      const totalDiscounts = (allPays || []).filter(p => p.type?.toLowerCase() === 'discount').reduce((s, p) => s + Math.abs(Number(p.amount) || 0), 0);
      const finalDebt = Math.max(0, (totalDebts + totalRefunds) - (totalIncomes + totalDiscounts));
      await base44.entities.Patient.update(patientId, { total_debt: finalDebt, total_paid: totalIncomes }, { silent: true });

      setDiscount(newDiscount);
      setSavedPlanData(prev => prev ? { ...prev, total_price: newFinalTotal, discount_percent: newDiscount } : prev);
      toast.success(newDiscount > 0
        ? t('treatmentPlan.modal.toasts.discountUpdated', { percent: newDiscount })
        : t('treatmentPlan.modal.toasts.discountRemoved'));
      if (onSaved) onSaved();
    } catch (e) {
      console.error(e);
      toast.error(t('treatmentPlan.modal.errors.discountSaveError'));
    } finally {
      setSaving(false);
    }
  };

  const currentAllServices = useMemo(() => {
    return Object.entries(toothData || {}).flatMap(([tId, td]) =>
      (td.services || []).map(s => ({ ...s, tooth: tId === '' ? 'general' : tId }))
    );
  }, [toothData]);

  const currentPlanTitle = savedPlanData?.name || plan?.name || formatDepartmentPlanName(currentAllServices, selectedTeeth) || t('treatmentPlan.planSuffix');

  function requestPlanClose() {}

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (next) return;
      if (requestPlanClose.lock) return;
      requestPlanClose.lock = true;
      try {
        if ((selectedTeeth.length || Object.keys(toothData || {}).length) && !confirm(t('treatmentPlan.modal.confirmClose'))) return;
        onClose();
      } finally {
        setTimeout(() => { requestPlanClose.lock = false; }, 0);
      }
    }}>
      <DialogContent
        className="new-patient-dialog treatment-plan-dialog app-modal-fullscreen dialog-shell-fluid !flex !flex-col !p-0 !gap-0 overflow-hidden border-0 shadow-2xl bg-white max-md:!fixed max-md:!inset-0 max-md:!left-0 max-md:!top-0 max-md:!h-[var(--app-vvh,100lvh)] max-md:!max-h-[var(--app-vvh,100lvh)] max-md:!w-screen max-md:!max-w-none max-md:!translate-x-0 max-md:!translate-y-0 max-md:!rounded-none md:!left-1/2 md:!top-1/2 md:!-translate-x-1/2 md:!-translate-y-1/2 md:w-[min(1120px,94vw)] md:max-w-[1120px] md:rounded-[2rem] md:!h-[min(900px,calc(100dvh-32px))] md:!max-h-[calc(100dvh-32px)]"
        style={{ paddingBottom: 0 }}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        
        <div className="wizard-header treatment-plan-header modal-header-safe bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 px-4 pb-0 flex items-center justify-between gap-3 shrink-0 text-white no-print" style={{ paddingTop: 'calc(max(16px, var(--app-safe-top)) + 8px)' }}>
          <div className="wizard-header-brand flex items-center gap-3 pb-4 min-w-0">
            {step > 1 ? (
              <button 
                type="button"
                onClick={() => {
                  if (step > 1) setStep(step - 1);
                }}
                className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center backdrop-blur-sm transition-all active:scale-95 border-none cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5 stroke-[2.5]" />
              </button>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-white backdrop-blur-sm shadow-sm shrink-0">
                <ClipboardList className="w-5 h-5 stroke-[2.5]" />
              </div>
            )}
            <div className="min-w-0">
              <DialogTitle className="text-base font-black text-white tracking-tight truncate">
                {plan ? t('treatmentPlan.editPlan') : t('treatmentPlan.createNew')}
                {isLocked && (
                  <span
                    data-testid="plan-locked-badge"
                    title={t('treatmentPlan.modal.lockedTooltip')}
                    className="ml-2 inline-flex items-center gap-1 align-middle rounded-full bg-white/25 px-2 py-0.5 text-[9px] font-black normal-case tracking-wide text-white"
                  >
                    <Lock className="w-2.5 h-2.5" /> {t('treatmentPlan.modal.lockedBadge')}
                  </span>
                )}
              </DialogTitle>
              <DialogDescription className="wizard-subtitle text-[9px] font-bold text-white/80 uppercase tracking-widest mt-0.5">{t('treatmentPlan.modal.subtitle')}</DialogDescription>
            </div>
          </div>
          <button 
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center backdrop-blur-sm transition-all active:scale-95 border-none cursor-pointer shrink-0"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="wizard-stepper-full bg-white border-b border-slate-100 px-4 py-3.5 shrink-0 z-10 shadow-sm no-print">
          <div className="flex items-center justify-center gap-0">
            {[
              { id: 1, label: t('odontogram.steps.patient'), icon: UserCircle2 },
              { id: 2, label: t('treatmentPlan.services'), icon: ClipboardList },
              { id: 3, label: t('odontogram.steps.finish'), icon: CheckCircle2 }
            ].map((s, i, arr) => {
              const Icon = s.icon;
              const done = step > s.id;
              const active = step === s.id;
              return (
                <div key={s.id} className="flex items-center">
                  <button
                    type="button"
                    onClick={() => { if (s.id < step || (s.id === 2 && patientId && doctorId) || s.id === 1) setStep(s.id); }}
                    className="flex flex-col items-center gap-1 min-w-[60px] bg-transparent border-none cursor-pointer"
                  >
                    <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center border-2 transition-all duration-300
                      ${done ? 'bg-emerald-500 border-emerald-500 text-white shadow-lg shadow-emerald-100' :
                        active ? 'bg-emerald-500 border-emerald-500 text-white shadow-lg shadow-emerald-100' :
                        'bg-slate-100 border-slate-200 text-slate-400'}`}>
                      {done && !active ? <Check className="w-4 h-4 stroke-[3px]" /> : <Icon className="w-3.5 h-3.5 sm:w-5 sm:h-5" />}
                    </div>
                    <span className={`text-[9px] sm:text-[11px] font-bold uppercase tracking-wider ${active || done ? 'text-emerald-600' : 'text-slate-400'}`}>
                      {s.label}
                    </span>
                  </button>
                  {i < arr.length - 1 && (
                    <div className={`h-[2px] w-12 sm:w-20 mx-[-4px] mb-5 rounded transition-colors duration-300 ${step > s.id ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Modal Main Content */}
        <div className={`flex-1 min-h-0 bg-slate-50/20 ${step === 2 ? 'overflow-hidden' : 'overflow-y-auto no-scrollbar p-4 sm:p-6'}`}>
            <AnimatePresence mode="wait">
                {step === 1 && (
                    <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3 }} className="max-w-md mx-auto space-y-4 pt-4 pb-8">
                        <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 text-center">
                            <p className="text-slate-700 font-bold uppercase tracking-wider text-[11px]">{t('treatmentPlan.modal.step1Title')}</p>
                        </div>
                        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-100 shadow-sm space-y-4">
                            <div className="space-y-2.5 relative z-20">
                                <Label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-1">{t('odontogram.patientSearch')}</Label>
                                <PatientSelect 
                                    patients={patients} value={patientId}
                                    onChange={(id, pat) => { 
                                      const nextId = id || '';
                                      setPatientId(nextId); 
                                      setPatientName(pat?.full_name || '');
                                      let nextDoctor = doctorId;
                                      if (pat?.main_treatment_provider) {
                                        nextDoctor = pat.main_treatment_provider;
                                        setDoctorId(nextDoctor);
                                      } else if (!doctorId && doctors.length === 1) {
                                        nextDoctor = doctors[0].id;
                                        setDoctorId(nextDoctor);
                                      }
                                      // Advance when patient is chosen and a doctor is available
                                      if (nextId && nextDoctor) {
                                        setStep(2);
                                      }
                                    }}
                                    inputClassName="h-11 rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-4 font-semibold text-slate-800 text-sm focus:bg-white transition-colors"
                                />
                            </div>
                            <div className="space-y-2.5 relative z-10">
                                <Label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-1">{t('treatmentPlan.modal.doctorRequired')}</Label>
                                <Select value={doctorId} onValueChange={setDoctorId}>
                                    <SelectTrigger className="h-11 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-slate-800 text-sm focus:bg-white transition-colors">
                                        <SelectValue placeholder={t('payments.doctorPlaceholder')} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {doctors.map(doc => (
                                            <SelectItem key={doc.id} value={doc.id}>
                                                {doc.name || doc.full_name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </motion.div>
                )}

                {step === 2 && (() => {
                    const UPPER_RIGHT = ADULT_UPPER_ROW.slice(0, 8).map(String);
                    const UPPER_LEFT  = ADULT_UPPER_ROW.slice(8).map(String);
                    const LOWER_LEFT  = ADULT_LOWER_ROW.slice(0, 8).map(String);
                    const LOWER_RIGHT = ADULT_LOWER_ROW.slice(8).map(String);

                    const upperRight = UPPER_RIGHT;
                    const upperLeft  = UPPER_LEFT;
                    const lowerRight = LOWER_RIGHT;
                    const lowerLeft  = LOWER_LEFT;

                    const ToothBtn = ({ fdi, large = false }) => {
                      const internalId = fdiToInternal(String(fdi));
                      const isSelected = selectedTeeth.includes(internalId);
                      const isActive   = activeTooth === internalId;
                      const isDisabled = removedToothFdis.map(fdiToInternal).filter(Boolean).includes(internalId);
                      const mark = isActive ? '#1499AD' : isSelected ? '#10b981' : null;
                      const planMarker = planMarkers[internalId] || null;
                      const isUnassigned = isSelected && !planMarker;
                      return (
                        <button
                          type="button"
                          disabled={isDisabled}
                          data-fdi={fdi}
                          aria-label={t('toothChart.toothN', { n: fdi })}
                          title={isDisabled ? t('treatmentPlan.modal.toothRemovedTitle', { fdi }) : (planMarker || isUnassigned) ? localizedMarkerTitle(fdi, planMarker, t) : t('toothChart.toothN', { n: fdi })}
                          onClick={() => {
                            if (isDisabled) { toast.error(t('treatmentPlan.modal.errors.toothRemoved', { fdi })); return; }
                            const isActive = activeTooth === internalId;
                            let next;
                            if (isActive) {
                              next = selectedTeeth.filter(t => t !== internalId);
                            } else {
                              next = selectedTeeth.includes(internalId)
                                ? selectedTeeth
                                : [...selectedTeeth, internalId];
                            }
                            applySelectableTeeth(next, next.includes(internalId) ? internalId : null);
                          }}
                          className={cn(
                            "relative flex items-end justify-center overflow-hidden transition-all cursor-pointer leading-none shrink-0 p-0.5 border bg-white",
                            large
                              ? "w-9 h-10 lg:w-10 lg:h-11 rounded-xl"
                              : "w-6 sm:w-7 md:w-[25px] lg:w-7 h-7 sm:h-8 rounded-lg",
                            isDisabled  ? "bg-slate-100 border-slate-200 cursor-not-allowed opacity-40" :
                            isActive    ? "border-[#1499AD] ring-2 ring-[#1499AD]/30 shadow-md shadow-[#1499AD]/10 scale-105" :
                            isUnassigned ? "border-amber-400 border-dashed bg-amber-50 shadow-sm" :
                            isSelected  ? "border-emerald-500 shadow-sm" :
                                          "border-slate-200 hover:bg-slate-50 hover:border-slate-300"
                          )}
                        >
                          <img
                            src={getToothIllustrationSrc(fdi, 'healthy')}
                            alt=""
                            draggable={false}
                            className={cn('h-full w-full object-contain pointer-events-none', fdiChartImageFlip(fdi) && 'tooth-art-mirror')}
                          />
                          {mark && (
                            <span aria-hidden="true" className="absolute bottom-0.5 left-0.5 right-0.5 h-[3px] rounded-full" style={{ background: mark }} />
                          )}
                          {planMarker && (
                            <span className="absolute top-0 left-0 z-10 pointer-events-none">
                              <ToothCountBadge marker={planMarker} size={14} />
                            </span>
                          )}
                          {historyMarkers[internalId] && (
                            <span aria-hidden="true" className="absolute top-0.5 right-0.5 flex gap-0.5">
                              {historyMarkers[internalId].done && <i className="block w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                              {historyMarkers[internalId].planned && <i className="block w-1.5 h-1.5 rounded-full bg-blue-500" />}
                            </span>
                          )}
                        </button>
                      );
                    };

                    return (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
                      className="h-full bg-white overflow-hidden flex flex-col"
                    >
                      <div className="hidden md:flex flex-row flex-1 min-h-0 w-full overflow-hidden">
                        <div className="flex-[0_0_58%] xl:flex-[0_0_60%] flex flex-col border-r border-slate-100 overflow-hidden bg-white min-h-0">
                          <div className="pl-5 pr-3 py-1.5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
                            <span className="text-[11px] font-bold text-slate-700">{t('odontogram.labelTreatments')}</span>
                            <span className="text-[10px] font-medium text-slate-500 truncate max-w-[55%]">{t('treatmentPlan.patient')}: {patientName}</span>
                          </div>
                          <div className="flex-1 min-h-0 overflow-hidden bg-[#fafafa] py-2 px-3 flex flex-col">
                            <div className="w-full flex-1 min-h-0 overflow-y-auto flex items-start justify-center">
                              <div className="w-full max-w-full">
                              <ToothMarkerOverlay
                                markers={planMarkers}
                                selectedTeeth={selectedTeeth}
                                activeTooth={activeTooth}
                                fdiOf={idToFdi}
                                onPickTooth={(toothId) => { if (selectedTeeth.includes(toothId)) setActiveTooth(toothId); }}
                              >
                              <ProfessionalOdontogram
                                selectedTeeth={selectedTeeth}
                                onChange={() => {}}
                                onToothClick={(toothId) => {
                                  const isDisabled = removedToothFdis.map(fdiToInternal).filter(Boolean).includes(toothId);
                                  if (isDisabled) {
                                    toast.error(t('treatmentPlan.modal.errors.toothRemoved', { fdi: idToFdi(toothId) }));
                                    return;
                                  }
                                  const isActive = activeTooth === toothId;
                                  let next;
                                  if (isActive) {
                                    next = selectedTeeth.filter(t => t !== toothId);
                                  } else {
                                    next = selectedTeeth.includes(toothId)
                                      ? selectedTeeth
                                      : [...selectedTeeth, toothId];
                                  }
                                  applySelectableTeeth(next, next.includes(toothId) ? toothId : null);
                                }}
                                multi={true}
                                toothStatuses={odontogramStatuses}
                                historyMarkers={historyMarkers}
                                disabledTeeth={removedToothFdis.map(fdiToInternal).filter(Boolean)}
                                hideHeader={true}
                                hideLegend={true}
                                hideStats={true}
                              />
                              </ToothMarkerOverlay>
                              </div>
                            </div>
                            {!activeTooth && (
                              <p className="shrink-0 mt-1 text-center text-[11px] font-medium text-slate-500">{t('treatmentPlan.modal.selectToothToAssign')}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex-1 flex flex-col overflow-hidden bg-white min-h-0">
                            <div className="pl-3 pr-4 py-1 border-b border-slate-100 shrink-0">
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">{t('odontogram.serviceCatalog')}</span>
                                </div>
                                <div className="flex items-center gap-2 bg-slate-50 rounded-lg px-2 h-7 border border-slate-100">
                                    <Search className="w-3 h-3 text-slate-300 shrink-0" />
                                    <input type="text" value={serviceSearch} onChange={e => setServiceSearch(e.target.value)}
                                        placeholder={t('services.sidebar.search')}
                                        className="flex-1 bg-transparent border-none text-[11px] text-slate-700 placeholder:text-slate-300 outline-none font-medium" />
                                </div>
                            </div>
                            {(() => {
                              const fdi = activeTooth ? String(idToFdi(activeTooth)) : '';
                              const rows = fdi ? (toothHistory[fdi] || []) : [];
                              if (!fdi || isJawStorageKey(activeTooth)) return null;
                              return (
                                <div className="pl-3 pr-4 py-1.5 border-b border-slate-100 bg-slate-50/60 shrink-0" data-testid="tooth-history-list">
                                  <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                                    {t('treatmentPlan.modal.toothHistoryTitle', { fdi })}
                                  </div>
                                  {rows.length === 0 ? (
                                    <p className="text-[11px] text-slate-400 font-medium">{t('treatmentPlan.modal.noPriorServices')}</p>
                                  ) : (
                                    <ul className="max-h-[84px] overflow-y-auto space-y-0.5 pr-1">
                                      {rows.map((row, i) => (
                                        <li key={`${row.name}-${row.date}-${i}`} className="flex items-center gap-1.5 text-[11px]">
                                          <i className={cn('block w-2 h-2 rounded-full shrink-0', row.done ? 'bg-emerald-500' : 'bg-blue-500')} />
                                          <span className="flex-1 min-w-0 truncate font-semibold text-slate-700">{row.name}</span>
                                          <span className={cn('shrink-0 font-bold', row.done ? 'text-emerald-600' : 'text-blue-600')}>{row.done ? t('toothChart.statDone') : t('treatmentPlan.modal.historyPlanned')}</span>
                                          {row.dateLabel && <span className="shrink-0 text-slate-400 tabular-nums">{row.dateLabel}</span>}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              );
                            })()}
                            <div className="flex-1 overflow-y-auto pl-2 pr-3 pt-1 pb-2 space-y-0.5 min-h-0" data-testid="plan-tooth-services">
                                {jawPrompt && (
                                  <JawChoice
                                    title={localizedJawFamilyTitle(jawPrompt.family, t)}
                                    preset={jawPrompt.preset} family={jawPrompt.family} services={services}
                                    busy={saving}
                                    onChoose={confirmJawChoice}
                                    onClose={() => setJawPrompt(null)}
                                  />
                                )}
                                {(() => {
                                    const allSvcs = (services || []).filter(s => {
                                        const qMatch = !serviceSearch.trim() || (s.name || '').toLowerCase().includes(serviceSearch.trim().toLowerCase());
                                        if (!qMatch) return false;
                                        return isServiceCompatibleWithTooth(s, activeTooth);
                                    });
                                    const grouped = {};
                                    allSvcs.forEach(svc => {
                                        const cat = svc.category || autoCategorize(svc.name);
                                        if (!grouped[cat]) grouped[cat] = [];
                                        grouped[cat].push(svc);
                                    });

                                    const savedOrder = localStorage.getItem('service_category_order');
                                    let order = [];
                                    if (savedOrder) {
                                      try { order = JSON.parse(savedOrder); } catch (e) {}
                                    }
                                    const entries = Object.entries(grouped);
                                    entries.sort(([a], [b]) => {
                                      const ai = order.indexOf(a);
                                      const bi = order.indexOf(b);
                                      if (ai !== -1 && bi !== -1) return ai - bi;
                                      if (ai !== -1) return -1;
                                      if (bi !== -1) return 1;
                                      return a.localeCompare(b);
                                    });

                                    return entries.map(([cat, svcs]) => (
                                        <CategoryAccordion key={cat} title={cat} services={svcs}
                                            activeTooth={activeTooth} toothData={toothData} toggleService={toggleService} />
                                    ));
                                })()}
                            </div>
                        </div>
                      </div>

                      {/* Sticky selected-services panel (desktop) — always above Orqaga/Keyingi footer */}
                      <div className="hidden md:flex shrink-0 border-t-[3px] border-[#1499AD] bg-white shadow-[0_-4px_16px_rgba(15,23,42,0.06)] z-20">
                        <div className="flex-1 min-w-0 px-4 py-2 flex flex-col border-r border-slate-100 min-h-0">
                          <div className="text-[10px] font-black uppercase tracking-widest text-[#1499AD] shrink-0 mb-1.5">
                            {t('odontogram.selectedServices')}
                          </div>
                          {allSelectedServices.length === 0 ? (
                            <p className="text-[12px] font-medium text-slate-400 py-0.5 shrink-0">
                              {t('odontogram.errors.noServiceSelectedYet')}
                            </p>
                          ) : (
                            <div className="max-h-[7.5rem] overflow-y-auto space-y-1 pr-1 overscroll-contain">
                              {allSelectedServices.map((s, idx) => (
                                <div
                                  key={s.key || idx}
                                  className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/80 px-2 py-1"
                                >
                                    <span className="min-w-[2.75rem] h-6 px-1.5 rounded-md bg-[#1499AD]/10 text-[#1499AD] text-[10px] font-black flex items-center justify-center shrink-0" title={t('patientTreatments.forTooth', { number: idToFdi(s.toothId) })}>
                                    {localizedToothSlotLabel(s.toothId, t) || t('toothChart.toothN', { n: idToFdi(s.toothId) })}
                                  </span>
                                  <div className="min-w-0 flex-1 flex items-center gap-1.5">
                                    <i className="block w-2 h-2 rounded-full shrink-0" style={{ background: categoryColorOf(s.category, s.service_name) }} />
                                    <span className="text-[11px] font-bold text-slate-800 truncate">
                                      {s.service_name}
                                    </span>
                                  </div>
                                  <span className="text-[11px] font-bold text-slate-700 tabular-nums whitespace-nowrap shrink-0">
                                    {formatCurrency((s.price || 0))}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => removeService(s.toothId, s.service_id)}
                                    className="w-5 h-5 rounded-full hover:bg-red-50 flex items-center justify-center text-slate-300 hover:text-red-500 transition-colors border-none bg-transparent cursor-pointer p-0 shrink-0"
                                    aria-label={t('common.remove')}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="min-w-[168px] shrink-0 px-4 py-2 flex flex-col items-end justify-center gap-0.5 self-stretch">
                          <PlanDiscountChips discount={discount} onChange={setDiscount} disabled={isLocked} className="justify-end mb-1" />
                          <span className="text-[10px] font-black uppercase tracking-widest text-[#1499AD]">
                            {t('odontogram.tableHeaders.total')}
                          </span>
                          <span className="text-xl font-black text-[#1499AD] tabular-nums leading-tight" data-testid="plan-modal-total">
                            {formatMoneyDigits(finalTotal)}
                          </span>
                          {discount > 0 ? (
                            <span className="text-[10px] font-bold text-rose-500 tabular-nums whitespace-nowrap">
                              <span className="line-through text-slate-400 mr-1">{formatMoneyDigits(rawTotal)}</span>
                              -{discount}% ({formatMoneyDigits(discountAmount)})
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-[#1499AD]/80">{currency}</span>
                          )}
                        </div>
                      </div>

                      {/* === MOBILE VIEW === */}
                      <div className="flex md:hidden flex-col h-full w-full overflow-hidden bg-white">
                        {/* Header */}
                        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => setStep(1)}
                              className="w-8 h-8 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center justify-center text-slate-500 active:bg-slate-100 transition-all cursor-pointer p-0 shrink-0"
                            >
                              <ArrowLeft className="w-4 h-4" />
                            </button>
                            <div className="min-w-0">
                              <h3 className="text-xs font-black uppercase text-slate-800 tracking-tight truncate">
                                {patientName || t('treatmentPlan.modal.patientNamePlaceholder')}
                              </h3>
                              <p className="text-[9px] font-bold text-[#1499AD] uppercase tracking-wider mt-0.5 leading-none">
                                {t('treatmentPlan.planSuffix')}
                              </p>
                            </div>
                          </div>
                          
                          <button
                            type="button"
                            onClick={onClose}
                            className="w-8 h-8 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center justify-center text-slate-400 active:bg-slate-100 transition-all cursor-pointer p-0 shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Top: 2-row anatomical tooth selector – fits phone screen */}
                        <div className="py-2 px-2 shrink-0 select-none bg-slate-50 border-b border-slate-100">
                          <div className="flex flex-col gap-1.5">

                            {/* YUQORI JAG' */}
                            <div className="flex items-center justify-between w-full">
                              <div className="flex flex-1 justify-end gap-[3px]">
                                {UPPER_RIGHT.map(num => <ToothBtn key={num} fdi={num} />)}
                              </div>
                              <div className="w-[2px] h-8 bg-sky-500 rounded-full mx-1 shrink-0" />
                              <div className="flex flex-1 justify-start gap-[3px]">
                                {UPPER_LEFT.map(num => <ToothBtn key={num} fdi={num} />)}
                              </div>
                            </div>

                            {/* PASTKI JAG' */}
                            <div className="flex items-center justify-between w-full">
                              <div className="flex flex-1 justify-end gap-[3px]">
                                {LOWER_LEFT.map(num => <ToothBtn key={num} fdi={num} />)}
                              </div>
                              <div className="w-[2px] h-8 bg-sky-500 rounded-full mx-1 shrink-0" />
                              <div className="flex flex-1 justify-start gap-[3px]">
                                {LOWER_RIGHT.map(num => <ToothBtn key={num} fdi={num} />)}
                              </div>
                            </div>

                          </div>
                        </div>

                        {/* Active Tooth Info Status Bar */}
                        <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 flex justify-between items-center shrink-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs">🦷</span>
                            <span className="text-[11px] font-black uppercase tracking-tight text-slate-700">
                              {activeTooth ? t('patients.wizard.toothSelected', { number: idToFdi(activeTooth) }) : t('patients.wizard.noToothSelected')}
                            </span>
                          </div>
                          {activeTooth && (
                            <span className="text-[9px] bg-blue-50 text-blue-600 font-black px-2 py-0.5 rounded-full border border-blue-100">
                              {t('patients.wizard.servicesCount', { count: (toothData[activeTooth]?.services || []).length })}
                            </span>
                          )}
                        </div>

                        {/* Collapsible active treatments summary list */}
                        {allSelectedServices.length > 0 && (
                          <div className="px-4 py-2 bg-slate-50/80 border-b border-slate-100 shrink-0">
                            <details className="group">
                              <summary className="list-none flex items-center justify-between text-[10px] font-black text-slate-500 uppercase tracking-widest cursor-pointer select-none">
                                <span className="flex items-center gap-1.5">
                                  {t('patients.wizard.selectedServices', { count: allSelectedServices.length })}
                                </span>
                                <svg 
                                  className="w-3 h-3 text-slate-400 transition-transform group-open:rotate-180" 
                                  viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                                >
                                  <polyline points="6 9 12 15 18 9" />
                                </svg>
                              </summary>
                              <div className="mt-2 space-y-1 max-h-[140px] overflow-y-auto pr-1 no-scrollbar pb-1">
                                {allSelectedServices.map((s, idx) => (
                                  <div key={idx} className="flex justify-between items-center bg-white p-2 rounded-lg border border-slate-100 shadow-sm text-left gap-2">
                                    <div className="min-w-0 flex-1">
                                      <i className="inline-block w-2 h-2 rounded-full mr-1 align-middle" style={{ background: categoryColorOf(s.category, s.service_name) }} />
                                      <span className="text-[9px] font-black text-blue-500 uppercase mr-1.5">{localizedToothSlotLabel(s.toothId, t) || t('patientTreatments.forTooth', { number: idToFdi(s.toothId) })}</span>
                                      <span className="text-[10px] font-bold text-slate-700 uppercase tracking-tight truncate block sm:inline">{s.service_name}</span>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span className="text-[10px] font-black text-emerald-600">{formatCurrency((s.price || 0))}</span>
                                      <button 
                                        type="button"
                                        onClick={() => toggleService(s.toothId, { id: s.service_id, name: s.service_name, price: s.price })}
                                        className="w-6 h-6 rounded-lg bg-red-50 text-red-500 flex items-center justify-center border-none cursor-pointer active:bg-red-100 transition-all shrink-0 p-0"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </details>
                          </div>
                        )}

                        {/* Search Input */}
                        <div className="px-4 py-2 bg-white border-b border-slate-100 shrink-0">
                          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/70 rounded-xl px-3 h-9">
                            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <input 
                              type="text" 
                              value={serviceSearch} 
                              onChange={e => setServiceSearch(e.target.value)}
                              placeholder={t('patients.wizard.serviceSearch')}
                              className="flex-1 bg-transparent border-none text-[11px] text-slate-800 placeholder:text-slate-400 outline-none font-semibold" 
                            />
                            {serviceSearch && (
                              <button 
                                type="button" 
                                onClick={() => setServiceSearch('')} 
                                className="text-slate-400 hover:text-slate-600 border-none bg-transparent cursor-pointer p-0 shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Categories scroll chips */}
                        <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-2 px-4 bg-white border-b border-slate-100 shrink-0 touch-pan-x">
                          <button
                            type="button"
                            onClick={() => setSelectedCategory("")}
                            className={cn(
                              "px-3.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider whitespace-nowrap transition-all border shrink-0 cursor-pointer",
                              selectedCategory === "" 
                                ? "bg-slate-900 border-slate-900 text-white shadow-sm"
                                : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                            )}
                          >
                            {t('common.all')}
                          </button>
                          {availableCategories.map(cat => {
                            const displayName = categoryDisplayLabel(cat, t);
                            const isSelected = selectedCategory.toLowerCase() === cat.toLowerCase();
                            return (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => setSelectedCategory(cat)}
                                className={cn(
                                  "px-3.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider whitespace-nowrap transition-all border shrink-0 cursor-pointer",
                                  isSelected 
                                    ? "bg-slate-900 border-slate-900 text-white shadow-sm"
                                    : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                                )}
                              >
                                {displayName}
                              </button>
                            );
                          })}
                        </div>

                        {/* Middle: Service cards list */}
                        <div className="flex-1 overflow-y-auto px-4 py-3 bg-[#f8fafc] space-y-2.5 min-h-0">
                          {(() => {
                            const filtered = (services || []).filter(s => {
                              const q = serviceSearch.trim().toLowerCase();
                              const qMatch = !q || (s.name || '').toLowerCase().includes(q);
                              if (!qMatch) return false;
                              if (!isServiceCompatibleWithTooth(s, activeTooth)) return false;
                              
                              if (!selectedCategory || selectedCategory === "" || selectedCategory === "all" || selectedCategory === "barchasi") { // i18n-allow: stored status value
                                return true;
                              }
                              
                              const cat = (s.category || autoCategorize(s.name)).toLowerCase().trim();
                              const sel = selectedCategory.toLowerCase().trim();
                              const selName = getCategoryName(selectedCategory).toLowerCase().trim();
                              return cat === sel || cat === selName || (cat.includes(sel) && sel.length > 3) || (sel.includes(cat) && cat.length > 3);
                            });
                            
                            if (filtered.length === 0) {
                              return (
                                <div className="text-center py-10 text-slate-400 text-xs italic uppercase tracking-wider">
                                  {t('treatmentPlan.modal.noServicesFound')}
                                </div>
                              );
                            }
                            
                            return filtered.map(svc => {
                              const isAdded = activeTooth !== null && (toothData[activeTooth]?.services || []).some(s => s.service_id === svc.id);
                              return (
                                <div
                                  key={svc.id}
                                  onClick={
                                    activeTooth 
                                      ? () => toggleService(activeTooth, svc)
                                      : () => toast.error(t('treatmentPlan.modal.errors.selectToothFromChart'))
                                  }
                                  className={cn(
                                    "p-3 px-3.5 bg-white rounded-2xl border transition-all duration-200 flex items-center justify-between gap-3 shadow-sm cursor-pointer select-none active:scale-[0.99]",
                                    isAdded 
                                      ? "border-emerald-500 bg-emerald-50/15 shadow-emerald-500/5" 
                                      : "border-slate-100 hover:border-slate-350 hover:bg-slate-50/30"
                                  )}
                                >
                                  <div className="min-w-0 flex-1">
                                    <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest block mb-0.5">
                                      {categoryDisplayLabel(svc.category || autoCategorize(svc.name), t)}
                                    </span>
                                    <h4 className="text-xs font-black text-slate-800 uppercase tracking-tight leading-snug">
                                      {svc.name}
                                    </h4>
                                  </div>
                                  
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="text-xs font-extrabold text-slate-900 whitespace-nowrap">
                                      {formatCurrency((svc.price || 0))}
                                    </span>
                                    {isAdded && (
                                      <div className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/20 animate-in zoom-in-50 duration-150">
                                        <Check className="w-3 h-3 stroke-[3px]" />
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            });
                          })()}
                        </div>

                        {/* Bottom Sticky Bar */}
                        <div className="p-4 border-t border-slate-150 bg-white flex flex-col gap-3 shrink-0 shadow-lg sticky bottom-0 z-50">
                          <PlanDiscountChips discount={discount} onChange={setDiscount} disabled={isLocked} className="px-1" />
                          <div className="flex justify-between items-end px-1">
                            <div className="flex flex-col text-left">
                              <span className="text-xs font-bold text-slate-500 uppercase leading-snug whitespace-normal">
                                {t('patients.wizard.planTreatmentsCount', { count: allSelectedServices.length })}
                              </span>
                              <div className="flex items-center gap-1 mt-1">
                                <span className="text-lg font-black text-slate-900 tabular-nums">
                                  {formatMoneyDigits(finalTotal)}
                                </span>
                                <span className="text-[10px] text-slate-400 font-bold">{currency}</span>
                                {discount > 0 && (
                                  <span className="text-[10px] text-slate-400 line-through ml-1 font-medium tabular-nums">
                                    {formatMoneyDigits(rawTotal)}
                                  </span>
                                )}
                              </div>
                            </div>
                            
                            {discount > 0 && (
                              <div className="flex items-center gap-1">
                                <span className="text-[9px] font-bold text-slate-400 uppercase">{t('odontogram.labelDiscount')} </span>
                                <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">
                                  {discount}%
                                </span>
                              </div>
                            )}
                          </div>
                          
                          {!isLocked && (<button
                            type="button"
                            onClick={handleSave}
                            disabled={saving || allSelectedServices.length === 0}
                            className="w-full h-12 bg-emerald-500 hover:bg-emerald-600 text-white font-black uppercase text-xs tracking-wider rounded-xl shadow-md border-none flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-[0.98] transition-all"
                          >
                            {saving ? (
                              <>
                                <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1 }} className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full" />
                                {t('treatmentPlan.saving')}
                              </>
                            ) : (
                              <>
                                {t('patients.wizard.saveAndFinish')} <Check className="w-4.5 h-4.5 stroke-[3px]" />
                              </>
                            )}
                          </button>)}
                        </div>
                      </div>
                    </motion.div>
                  );
                })()}


                {step === 3 && (
                    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="max-w-3xl mx-auto space-y-6 pb-20 px-4 sm:px-0">

                        {/* PROFESSIONAL INVOICE */}
                        <div id="treatment-plan-receipt" className="bg-white border border-slate-100 rounded-2xl overflow-visible shadow-xl relative invoice-paper">
                            {/* Print Styles */}
                            {open && (
                              <style dangerouslySetInnerHTML={{__html:`
                               @media print {
                                .no-print { display: none !important; }
                                #root { display: none !important; }
                                body { visibility: hidden !important; background: white !important; margin: 0 !important; padding: 0 !important; }
                                [data-radix-portal], [data-radix-portal] * { visibility: hidden !important; }
                                
                                #treatment-plan-receipt { 
                                  visibility: visible !important; 
                                  display: block !important;
                                  position: absolute !important; 
                                  left: 0 !important; 
                                  top: 0 !important; 
                                  width: 100% !important; 
                                  height: auto !important;
                                  margin: 0 !important;
                                  padding: 15mm !important;
                                  box-shadow: none !important;
                                  border: none !important;
                                  overflow: visible !important;
                                  border-radius: 0 !important;
                                }
                                
                                #treatment-plan-receipt * { 
                                  visibility: visible !important; 
                                  overflow: visible !important;
                                  display: inherit !important;
                                }

                                div[role="dialog"], 
                                div.flex-1, 
                                div.overflow-y-auto,
                                [data-radix-portal],
                                [data-radix-portal] > div {
                                  visibility: visible !important;
                                  display: block !important;
                                  position: static !important;
                                  width: 100% !important;
                                  height: auto !important;
                                  overflow: visible !important;
                                  background: transparent !important;
                                  padding: 0 !important;
                                  margin: 0 !important;
                                  border: none !important;
                                  box-shadow: none !important;
                                }
                                
                                div[role="dialog"] {
                                  max-width: none !important;
                                  max-height: none !important;
                                  transform: none !important;
                                }
                              }
                            `}} />
                            )}

                            {/* 1. BRAND & META HEADER */}
                            <div className="p-6 sm:p-8 bg-white font-sans text-slate-900">
                                <div className="flex items-start justify-between">
                                    <div className="flex items-center gap-3">
                                        <InvoiceBrandMark logo={clinicLogo} className="w-12 h-9 mt-0.5" />
                                        <div className="min-w-0">
                                            <h1 className="text-xl font-black text-[#0284c7] tracking-tight leading-normal wrap-words">{clinicName}</h1>
                                            <p className="text-[11px] text-slate-500 font-medium mt-1 leading-relaxed wrap-words">{t('treatmentPlan.modal.clinicSubtitle')}</p>
                                            {(clinicPhone || clinicAddress) && <p className="text-[11px] text-slate-600 font-semibold mt-0.5 leading-relaxed wrap-words">{[clinicPhone ? `${t('treatmentPlan.modal.tel')}: ${formatPhone(clinicPhone)}` : '', clinicAddress || ''].filter(Boolean).join(' | ')}</p>}
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <h2 className="text-sm font-black text-slate-900 uppercase tracking-wide">{t('receipt.invoice')}</h2>
                                        <p className="text-[11px] text-slate-500 mt-1">
                                            {t('receipt.date')}: {formatInvoiceDate()}
                                        </p>
                                        <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                                            № <span className="font-mono font-bold text-slate-900">{savedPlanData?.id ? savedPlanData.id.split('-').pop()?.toUpperCase() : (plan?.id ? plan.id.split('-').pop()?.toUpperCase() : '4F255F')}</span>
                                        </p>
                                    </div>
                                </div>

                                {/* Blue Divider Line */}
                                <div className="h-[2px] bg-[#0ea5e9] my-4 w-full" />

                                {/* 2. BEMOR MA'LUMOTLARI */}
                                <div className="text-[11px] font-black text-[#0284c7] uppercase tracking-wider mb-2.5">
                                    {t('patients.patientInfo')}
                                </div>
                                <div className="grid grid-cols-2 gap-y-3.5 gap-x-8 border-y border-slate-100 py-3.5 mb-5">
                                    <div>
                                        <span className="text-[10px] text-slate-400 font-semibold block mb-0.5">{t('patients.fullName')}</span>
                                        <span className="text-xs font-black text-slate-900 block leading-normal wrap-words">{patientName}</span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-slate-400 font-semibold block mb-0.5">{t('treatmentPlan.modal.appointmentDate')}</span>
                                        <span className="text-xs font-black text-slate-900 block">
                                            {formatInvoiceDate()} {formatInvoiceTime()}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-slate-400 font-semibold block mb-0.5">{t('common.doctor')}</span>
                                        <span className="text-xs font-black text-slate-900 block leading-normal wrap-words">{doctorDisplayName()}</span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-slate-400 font-semibold block mb-0.5">{t('patients.treatmentType')}</span>
                                        <span className="text-xs font-black text-slate-900 block leading-normal wrap-words">{getTreatmentTypeLabel(currentPlanTitle, language)}</span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-slate-400 font-semibold block mb-0.5">{t('common.status')}</span>
                                        <span className="text-xs font-black text-slate-900 block">{getServiceStatusLabel('planned', language)}</span>
                                    </div>
                                </div>

                                {/* 3. DAVOLASHLAR RO'YXATI */}
                                <div className="text-[11px] font-black text-[#0284c7] uppercase tracking-wider mb-2.5">
                                    {t('patients.wizard.treatmentList')}
                                </div>
                                <div className="overflow-x-auto mb-5">
                                    <table className="w-full text-left text-xs border-collapse">
                                        <thead>
                                            <tr className="bg-[#f8fafc] border-y border-slate-200">
                                                <th className="py-2.5 px-3 font-bold text-slate-600">{t('patients.wizard.treatmentName')}</th>
                                                <th className="py-2.5 px-3 font-bold text-slate-600">{t('common.category')}</th>
                                                <th className="py-2.5 px-3 font-bold text-slate-600 text-center">{t('treatmentPlan.modal.toothNumber')}</th>
                                                <th className="py-2.5 px-3 font-bold text-slate-600 text-center">{t('common.status')}</th>
                                                <th className="py-2.5 px-3 font-bold text-slate-600 text-right">{t('receipt.price')}</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {selectedTeeth.map(tId => {
                                                const svcs = toothData[tId]?.services || [];
                                                return svcs.map((s, idx) => (
                                                    <tr key={`${tId}-${idx}`}>
                                                        <td className="py-2.5 px-3 font-bold text-slate-900">{s.service_name}</td>
                                                        {/* i18n-allow: stored status value */}
                                                        <td className="py-2.5 px-3 text-slate-500">{getServiceCategoryLabel(s.category || (s.service_name?.toLowerCase().includes('plomba') ? 'filling' : s.service_name?.toLowerCase().includes('tozalash') ? 'cleaning' : 'terapiya'), language)}</td>
                                                        <td className="py-2.5 px-3 text-center font-bold text-slate-700">{tId === 'general' ? '—' : `#${idToFdi(tId)}`}</td>
                                                        <td className="py-2.5 px-3 text-center">
                                                            <span className="text-[#0284c7] font-semibold">{getServiceStatusLabel(s.status || 'planned', language)}</span>
                                                        </td>
                                                        <td className="py-2.5 px-3 text-right font-bold text-slate-900">{formatCurrency((s.price || 0))}</td>
                                                    </tr>
                                                ));
                                            })}
                                            <tr className="border-t-[1.5px] border-slate-300 bg-slate-50/70">
                                                <td colSpan="4" className="py-2.5 px-3 text-xs font-bold text-slate-700">
                                                    {t('treatmentPlan.modal.priceWithoutDiscount')}
                                                </td>
                                                <td className="py-2.5 px-3 text-right text-xs font-bold text-slate-900 font-mono">
                                                    {formatCurrency(rawTotal)}
                                                </td>
                                            </tr>
                                            <tr className="border-t border-slate-200 bg-slate-50/90 font-black">
                                                <td colSpan="4" className="py-2.5 px-3 text-xs font-black text-slate-900">
                                                    <div className="flex items-center gap-2">
                                                        <span>{t('treatmentPlan.modal.discountedPrice')}</span>
                                                        {discount > 0 && (
                                                            <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100/80 border border-emerald-300 px-1.5 py-0.5 rounded">
                                                                -{discount}% ({formatCurrency(discountAmount)})
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="py-2.5 px-3 text-right text-xs font-black text-slate-900 font-mono">
                                                    {formatCurrency(finalTotal)}
                                                </td>
                                            </tr>
                                            <tr className="border-t border-slate-200 bg-[#dcfce7] text-[#166534] font-black">
                                                <td colSpan="4" className="py-2.5 px-3 text-xs font-black text-[#166534]">
                                                    {t('payments.totalPaidLabel')}
                                                </td>
                                                <td className="py-2.5 px-3 text-right text-xs font-black text-[#166534] font-mono">
                                                    {formatCurrency(((isInstallment && Number(installmentAdvance) > 0) ? Number(installmentAdvance) : 0))}
                                                </td>
                                            </tr>
                                            <tr className={`border-t border-slate-200 font-black ${((isInstallment && Number(installmentAdvance) > 0) ? Math.max(0, finalTotal - Number(installmentAdvance)) : finalTotal) > 0 ? "bg-[#ffe4e6] text-[#9f1239]" : "bg-emerald-50/60 text-emerald-800"}`}>
                                                <td colSpan="4" className={`py-2.5 px-3 text-xs font-black ${((isInstallment && Number(installmentAdvance) > 0) ? Math.max(0, finalTotal - Number(installmentAdvance)) : finalTotal) > 0 ? 'text-[#9f1239]' : 'text-emerald-800'}`}>
                                                    {((isInstallment && Number(installmentAdvance) > 0) ? Math.max(0, finalTotal - Number(installmentAdvance)) : finalTotal) > 0 
                                                        ? t('treatmentPlan.modal.remainingDebt')
                                                        : t('treatmentPlan.modal.noDebtPaid')}
                                                </td>
                                                <td className={`py-2.5 px-3 text-right text-xs font-black font-mono ${((isInstallment && Number(installmentAdvance) > 0) ? Math.max(0, finalTotal - Number(installmentAdvance)) : finalTotal) > 0 ? 'text-[#9f1239]' : 'text-emerald-800'}`}>
                                                    {formatCurrency(((isInstallment && Number(installmentAdvance) > 0) ? Math.max(0, finalTotal - Number(installmentAdvance)) : finalTotal))}
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>

                                {/* 4. TO'LOVLAR / MUDDATLI TO'LOV */}
                                <div className="text-[11px] font-black text-[#0284c7] uppercase tracking-wider mb-2.5 mt-5">
                                    {t('receipt.payments')}
                                </div>
                                <div className="overflow-x-auto mb-6">
                                    <table className="w-full text-left text-xs border-collapse">
                                        <thead>
                                            <tr className="bg-[#f8fafc] border-y border-slate-200">
                                                <th className="py-2.5 px-3 font-bold text-slate-600">{t('receipt.date')}</th>
                                                <th className="py-2.5 px-3 font-bold text-slate-600">{t('payments.method')}</th>
                                                <th className="py-2.5 px-3 font-bold text-slate-600 text-center">{t('common.status')}</th>
                                                <th className="py-2.5 px-3 font-bold text-slate-600 text-right">{t('patients.wizard.amount')}</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {isInstallment && Number(installmentAdvance) > 0 ? (
                                                <tr>
                                                    <td className="py-2.5 px-3 text-slate-700">{installmentStartDate}</td>
                                                    <td className="py-2.5 px-3 font-bold text-slate-900">{t('patients.wizard.downPayment')}</td>
                                                    <td className="py-2.5 px-3 text-center"><span className="text-[#16a34a] font-bold">{t('common.paid')}</span></td>
                                                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">{formatCurrency(Number(installmentAdvance))}</td>
                                                </tr>
                                            ) : (
                                                <tr>
                                                    <td className="py-2.5 px-3 text-slate-700">{formatInvoiceDate()}</td>
                                                    <td className="py-2.5 px-3 font-bold text-slate-900">{t('common.pending')}</td>
                                                    <td className="py-2.5 px-3 text-center"><span className="text-amber-600 font-bold">{t('treatmentPlan.modal.unpaid')}</span></td>
                                                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">0 {currency}</td>
                                                </tr>
                                            )}
                                            <tr className="bg-[#dcfce7] text-[#166534]">
                                                <td colSpan="3" className="py-2.5 px-3 font-black text-sm text-[#166534]">{t('treatmentPlan.modal.paidTotal')}</td>
                                                <td className="py-2.5 px-3 text-right font-black text-sm text-[#166534]">{formatCurrency(((isInstallment && Number(installmentAdvance) > 0) ? Number(installmentAdvance) : 0))}</td>
                                            </tr>
                                            <tr className={((isInstallment && Number(installmentAdvance) > 0) ? Math.max(0, finalTotal - Number(installmentAdvance)) : finalTotal) > 0 ? "bg-[#ffe4e6] text-[#9f1239]" : "bg-[#f8fafc] text-slate-700"}>
                                                <td colSpan="3" className={`py-2.5 px-3 font-black text-sm ${((isInstallment && Number(installmentAdvance) > 0) ? Math.max(0, finalTotal - Number(installmentAdvance)) : finalTotal) > 0 ? 'text-[#9f1239]' : 'text-slate-700'}`}>
                                                    {t('treatmentPlan.modal.totalDebt')}
                                                </td>
                                                <td className={`py-2.5 px-3 text-right font-black text-sm ${((isInstallment && Number(installmentAdvance) > 0) ? Math.max(0, finalTotal - Number(installmentAdvance)) : finalTotal) > 0 ? 'text-[#9f1239]' : 'text-slate-700'}`}>
                                                    {formatCurrency(((isInstallment && Number(installmentAdvance) > 0) ? Math.max(0, finalTotal - Number(installmentAdvance)) : finalTotal))}
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>

                                {/* 5. MUDDATLI TO'LOV GRAFIGI (if installment) */}
                                {isInstallment && (
                                    <div className="mb-6">
                                        <div className="text-[11px] font-black text-[#0284c7] uppercase tracking-wider mb-2.5">
                                            {t('patients.wizard.installmentSchedule')} ({installmentMonths} {t('common.month')})
                                        </div>
                                        <table className="w-full text-left text-xs border-collapse">
                                            <thead>
                                                <tr className="bg-[#f8fafc] border-y border-slate-200">
                                                    <th className="py-2 px-3 font-bold text-slate-600">{t('receipt.date')}</th>
                                                    <th className="py-2 px-3 font-bold text-slate-600 text-right">{t('odontogram.installmentMonthlyPayment')}</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {Array.from({ length: installmentMonths }).map((_, idx) => {
                                                    const d = new Date(installmentStartDate || new Date());
                                                    d.setMonth(d.getMonth() + idx);
                                                    const monthlyAmt = Math.max(0, Math.floor((finalTotal - installmentAdvance) / installmentMonths));
                                                    return (
                                                        <tr key={idx}>
                                                            <td className="py-2 px-3 text-slate-700">{formatInvoiceDate(d)}</td>
                                                            <td className="py-2 px-3 text-right font-bold text-slate-900">{formatCurrency(monthlyAmt)}</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}

                                {/* 6. SIGNATURES */}
                                <div className="flex justify-between items-start pt-14 pb-4">
                                    <div className="w-[42%]">
                                        <div className="border-b border-slate-800 w-full mb-1.5" />
                                        <p className="text-[11px] font-bold text-slate-700">{t('receipt.patientSignature')}: {patientName}</p>
                                    </div>
                                    <div className="w-[42%]">
                                        <div className="border-b border-slate-800 w-full mb-1.5" />
                                        <p className="text-[11px] font-bold text-slate-700">{t('receipt.doctorSignature')}: {doctorDisplayName()}</p>
                                    </div>
                                </div>

                                {/* 7. FOOTER NOTE */}
                                <div className="text-center text-[10px] text-slate-400 font-medium mt-6">
                                    {t('treatmentPlan.modal.documentFooter', { date: formatInvoiceDate(), clinic: clinicName })}
                                </div>
                            </div>
                        </div>
                        {/* Bottom Actions Section - after invoice */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5 max-w-2xl mx-auto no-print">
                             <Button 
                                onClick={async () => {
                                    if (!isLocked) await handleSave();
                                    await generateInvoicePDF();
                                }} 
                                className="h-10 bg-emerald-500 hover:bg-emerald-600 text-white font-bold uppercase text-[10px] tracking-wider rounded-xl shadow-md border-none gap-1.5"
                             >
                                <Download className="w-4 h-4" /> {t('odontogram.actions.saveDownload')}
                             </Button>
                             <Button onClick={() => window.print()} className="h-10 bg-blue-500 hover:bg-blue-600 text-white font-bold uppercase text-[10px] tracking-wider rounded-xl shadow-md border-none gap-1.5">
                                <Printer className="w-4 h-4" /> {t('receipt.print')}
                             </Button>
                             {typeof onPay === 'function' && (
                               <Button
                                 onClick={async () => {
                                   const saved = isLocked ? (savedPlanData || plan) : await handleSave();
                                   const planId = saved?.id || savedPlanData?.id || plan?.id;
                                   const total = Number(saved?.total_price ?? savedPlanData?.total_price ?? finalTotal) || 0;
                                   const paid = Number(saved?.paid_amount ?? savedPlanData?.paid_amount ?? installmentAdvance ?? 0) || 0;
                                   const remaining = Math.max(0, total - paid);
                                   onPay({ planId, amount: remaining > 0 ? remaining : total });
                                 }}
                                 className="h-10 bg-slate-900 hover:bg-slate-800 text-white font-bold uppercase text-[10px] tracking-wider rounded-xl shadow-md border-none gap-1.5"
                               >
                                 <Wallet className="w-4 h-4" /> {t('treatmentPlan.modal.goToPayment')}
                               </Button>
                             )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>

        <div className={cn(
          "modal-footer-safe p-3 sm:p-4.5 border-t border-slate-100 bg-white flex items-center justify-between shrink-0 mb-safe pointer-events-auto sticky bottom-0 z-50 shadow-sm no-print",
          step === 2 && "hidden md:flex"
        )}>
             <div className="hidden sm:block">
                 {step > 1 && (
                     <Button variant="outline" onClick={() => setStep(step - 1)} className={cn(
                       "rounded-lg text-slate-500 hover:bg-slate-50 border-slate-200 gap-1.5",
                       step === 2 ? "h-10 px-3" : "h-9.5 w-9.5 p-0"
                     )}>
                         <ArrowLeft className="w-4 h-4" />
                         {step === 2 && <span className="text-[11px] font-bold uppercase tracking-wider">{t('common.back')}</span>}
                     </Button>
                 )}
             </div>
             <div className="flex items-center gap-3 w-full sm:w-auto">
                {step > 1 && step < 3 && (
                     <Button variant="outline" onClick={() => setStep(step - 1)} className="sm:hidden h-10 w-10 rounded-xl text-slate-450 border-slate-200 p-0">
                         <ArrowLeft className="w-4.5 h-4.5" />
                     </Button>
                )}
                
                {step < 3 && isLocked && step === 2 ? (
                     <Button
                         onClick={onClose}
                         className="h-11 flex-1 sm:px-12 rounded-xl bg-slate-900 text-white font-bold uppercase text-[11px] tracking-wider shadow-md border-none flex items-center justify-center gap-2"
                     >
                         <Lock className="w-3.5 h-3.5" /> {t('treatmentPlan.modal.lockedClose')}
                     </Button>
                ) : step < 3 ? (
                     <Button 
                         onClick={step === 1 ? () => setStep(2) : handleSave}
                         disabled={(step === 1 && (!patientId || !doctorId)) || saving}
                         className="h-11 flex-1 sm:px-12 rounded-xl font-bold uppercase text-[11px] tracking-wider transition-all flex items-center justify-center gap-2 border-none shadow-md bg-gradient-to-r from-emerald-500 to-emerald-700 text-white shadow-emerald-500/10"
                     >
                         {saving ? (
                             <span className="flex items-center gap-2">
                                 <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1 }} className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full" />
                                 {t('odontogram.states.saving')}
                             </span>
                         ) : (
                             step === 1 ? (
                                 <>{t('odontogram.actions.next')} <ArrowRight className="w-3.5 h-3.5" /></>
                             ) : (
                                 <>{(() => {
                                   const teethWithServices = Object.entries(toothData || {}).filter(([k, d]) => !isJawStorageKey(k) && (d?.services || []).length > 0).length;
                                   return teethWithServices > 0 ? t('patients.wizard.saveWithCount', { count: teethWithServices }) : t('odontogram.actions.saveFinish');
                                 })()} <Check className="w-3.5 h-3.5 stroke-[3px]" /></>
                             )
                         )}
                     </Button>
                ) : (
                     <div className="flex items-center gap-2 w-full sm:w-auto">
                       {typeof onPay === 'function' && (
                         <Button
                           onClick={async () => {
                             const saved = isLocked ? (savedPlanData || plan) : await handleSave();
                             const planId = saved?.id || savedPlanData?.id || plan?.id;
                             const total = Number(saved?.total_price ?? savedPlanData?.total_price ?? 0) || 0;
                             const paid = Number(saved?.paid_amount ?? savedPlanData?.paid_amount ?? 0) || 0;
                             const remaining = Math.max(0, total - paid);
                             onPay({ planId, amount: remaining > 0 ? remaining : undefined });
                           }}
                           className="h-11 flex-1 sm:px-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold uppercase text-[11px] tracking-wider shadow-md border-none gap-1.5"
                         >
                           <Wallet className="w-4 h-4" /> {t('patients.payment')}
                         </Button>
                       )}
                       <Button onClick={onClose} className="h-11 flex-1 sm:px-12 rounded-xl bg-slate-900 text-white font-bold uppercase text-[11.5px] tracking-wider shadow-md shadow-slate-900/10 hover:bg-slate-800">{t('odontogram.actions.close')}</Button>
                     </div>
                )}
             </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
