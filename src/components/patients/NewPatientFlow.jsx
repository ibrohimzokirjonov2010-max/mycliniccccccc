import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { captureInvoicePng } from '@/lib/invoiceCapture';
import {
  NewPatientReceiptTeaser,
  NewPatientReceiptOverlay,
  formatReceiptDate,
} from '@/components/patients/NewPatientReceipt';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { cliniciansForActor } from '@/lib/leadAccess';
import { canonicalPhone, findNameDuplicates, findPhoneDuplicates } from '@/lib/phoneNumber';
import { createSubmitLock } from '@/lib/submitLock';
import { askDuplicatePatients } from '@/components/patients/DuplicatePatientPromptHost';
import { QRCodeSVG } from 'qrcode.react';
import {
  bootstrapTelegramBotConfig,
  getEnvBotUsername,
  parseBotTechData,
  resolveBotUsernameFromConfig,
} from '@/lib/telegramBotConfig';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ClinicDateField } from '@/components/ui/ClinicDateField';
import AllergyChips from '@/components/patients/AllergyChips';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CheckCircle2, User, ClipboardList, ArrowLeft, Printer, X, Check, MessageCircle, Copy, Share2, Calendar, QrCode, Phone, AlertTriangle, Search, Camera, FileText, ChevronDown, ChevronLeft, ChevronRight, ArrowRight, SlidersHorizontal, Plus, Trash2, Receipt, UserPlus, Send, Pencil } from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageContext';
import { readPhoneMaskChange, cn, capitalizeName, validateAddress, capitalizeAsYouType, formatCurrency, formatMoneyAmount } from '@/lib/utils';
import { getPatientDoctorRequiredError } from '@/lib/patientDoctorValidation';
import { patientStepFieldErrors, wizardCloseNeedsConfirm } from '@/lib/mobileAudit';
import { resolveAssignedDoctorName, isTreatingClinician, clinicianDisplayName } from '@/lib/treatingDoctor';
import { normalizePatientGender, patientGenderForDb } from '@/lib/patientGender';
import JawChoice from '@/components/patients/JawChoice';
import { getToothIllustrationSrc } from '@/utils/toothIllustration';
import { ADULT_LOWER_ROW, ADULT_UPPER_ROW, fdiChartImageFlip } from '@/lib/fdiNotation';
import { CrownTint, crownTintKind } from '@/components/patients/ToothSurfaceOverlay';
import {
  applyJawChoice,
  collectJawRows,
  jawFamily,
  jawFamilyTitle,
  jawFromFdi,
  jawScopeFromLabel,
  jawServiceSelected,
  jawsCoveringFdi,
  toothSlotLabel,
} from '@/lib/jawServices';
import { tashkentToday } from '@/lib/clinicTime';
import { clinicDateError, patientDatePayload, serializeDateOnly } from '@/lib/clinicDate';
import { planAdvanceDecision, withTimeout } from '@/lib/wizardPlanAdvance';
import { createPatientSaveId, NETWORK_FAILURE_MESSAGE } from '@/lib/patientSave';
import { userFacingWriteError } from '@/api/entityWrite';
import WalkInIntakeSections from '@/components/patients/WalkInIntakeSections';
import { findExactWalkInService, resolveWalkInQuickCharge } from '@/lib/walkInBilling';
import { syncPatientBalance } from '@/lib/treatmentDelete';

function WizardSaveError({ message, onRetry, prefix, className }) {
  const { t } = useTranslation();
  if (!message) return null;
  const offline = message === NETWORK_FAILURE_MESSAGE;
  return (
    <div role="alert" className={className || 'bg-rose-50 border border-rose-100 rounded-xl p-2.5 text-xs font-bold text-rose-600'}>
      <p className="break-words text-left">{offline ? message : `${prefix}: ${message}`}</p>
      {offline ? (
        <button type="button" onClick={onRetry} className="mt-2 h-11 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold">
          {t('patients.wizard.retry')}
        </button>
      ) : null}
    </div>
  );
}

function useIsPhone() {
  const q = '(max-width: 767px)';
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
}

function WizField({ label, required, icon: Icon, iconClass = '', children }) {
  return (
    <div>
      {label ? <p className="wiz-label">{label}{required ? <span className="text-red-500"> *</span> : null}</p> : null}
      <div className="relative">
        {Icon ? <Icon className={cn('absolute left-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-slate-500 pointer-events-none', iconClass)} /> : null}
        {children}
      </div>
    </div>
  );
}

/**
 * Wizard steps configuration
 */
const STEPS = [
  { id: 1, label: 'patients.wizard.patient', icon: User },
  { id: 2, label: 'patients.wizard.plan', icon: ClipboardList },
  { id: 3, label: 'patients.wizard.done', icon: CheckCircle2 },
];

const WIZARD_SOURCES = [
  { value: 'Telegram', labelKey: 'Telegram' },
  { value: 'Instagram', labelKey: 'Instagram' },
  { value: 'Google', labelKey: 'Google' },
  { value: 'Website', labelKey: 'Website' },
  { value: 'Tavsiya', labelKey: 'Recommendation' },
  { value: 'Call', labelKey: 'Call' },
  { value: 'Boshqa', labelKey: 'Other' }
];

/**
 * Helper to translate tooth shortcodes to human readable text
 */
const formatToothName = (toothStr, t) => {
  if (!toothStr) return '—';
  // i18n-allow: stored clinical status
  if (toothStr === 'Umumiy' || String(toothStr).toLowerCase() === 'general') return t('common.general');
  
  const match = String(toothStr).match(/^(ur|ul|lr|ll)(\d+)(c)?$/);
  if (!match) return toothStr; 
  
  const [, quad, num] = match;
  const positions = {
    ur: t('patients.teeth.ur'),
    ul: t('patients.teeth.ul'),
    lr: t('patients.teeth.lr'),
    ll: t('patients.teeth.ll')
  };
  
  return `${positions[quad]} ${num}-${t('patients.teeth.tooth')}`;
};

/**
 * Convert shortcode to standard FDI numbering
 */
const idToFdi = (idStr) => {
  if (!idStr || String(idStr).toLowerCase() === 'general') return '';
  const match = String(idStr).match(/^(ur|ul|lr|ll)(\d+)(c)?$/);
  if (!match) return String(idStr);
  const [, quad, num, isChild] = match;
  if (isChild) {
    const qMap = { ur: 5, ul: 6, ll: 7, lr: 8 };
    return `${qMap[quad]}${num}`;
  } else {
    const qMap = { ur: 1, ul: 2, ll: 3, lr: 4 };
    return `${qMap[quad]}${num}`;
  }
};

/**
 * NewPatientFlow Component
 * 
 * Multi-step wizard for adding new patients with optional treatment plan creation.
 * Creates separate treatment plans per tooth with automatic debt tracking.
 * 
 * @param {Object} props
 * @param {boolean} props.open - Dialog open state
 * @param {Function} props.onClose - Close callback
 * @param {Function} props.onSaved - Success callback
 */
const autoCategorize = (name) => {
  const n = name?.toLowerCase() || '';
  if (n.includes('implant')) return 'IMPLANTATSIYA';
  // i18n-allow: stored clinical status
  if (n.includes('bolalar') || n.includes('child')) return 'BOLALAR STOMATOLOGIYASI';
  if (n.includes('gigiyena') || n.includes('profilaktika') || n.includes('toshlarni') || n.includes('skaler')) return 'GIGIENA VA PROFILAKTIKA';
  // i18n-allow: stored clinical status
  if (n.includes('vinir') || n.includes('oqartirish') || n.includes('bleaching') || n.includes('estetik')) return 'ESTETIK STOMATOLOGIYA';
  if (n.includes('endo') || n.includes('kanal')) return 'ENDODONTIYA';
  // i18n-allow: stored clinical status
  if (n.includes('olish') || n.includes('sug\'urish') || n.includes('xirurg') || n.includes('anesteziya')) return 'XIRURGIYA';
  // i18n-allow: stored clinical status
  if (n.includes('karonka') || n.includes('protez') || n.includes('sirkoniy') || n.includes('ko\'prik')) return 'ORTOPEDIYA';
  if (n.includes('breket') || n.includes('reteyner') || n.includes('plastinka') || n.includes('ortodont')) return 'ORTODONTIYA';
  return 'TERAPIYA (ENDO + PLOMBA)';
};

const fdiToInternal = (fdi) => {
  const match = String(fdi || '').trim().match(/^([1-8])(\d)$/);
  if (!match) return String(fdi || '');
  const [, quad, num] = match;
  const qMap = { '1': 'ur', '2': 'ul', '3': 'll', '4': 'lr', '5': 'ur', '6': 'ul', '7': 'll', '8': 'lr' };
  const suffix = Number(quad) >= 5 ? 'c' : '';
  return `${qMap[quad]}${num}${suffix}`;
};

const getCategoryName = (cat, t) => {
  if (!cat) return '';
  const c = cat.toUpperCase();
  // i18n-allow: stored clinical status
  if (c === 'TERAPIYA (ENDO + PLOMBA)' || c === 'TERAPIYA( ENDO +PLOMBA)') return t('patients.wizard.catTherapy');
  if (c === 'ORTOPEDIYA') return t('patients.wizard.catOrtho');
  // i18n-allow: stored clinical status
  if (c === 'ESTETIK STOMATOLOGIYA') return t('patients.wizard.catAesthetic');
  if (c === 'XIRURGIYA') return t('patients.wizard.catSurgery');
  if (c === 'ORTODONTIYA') return t('patients.wizard.catOrthodontics');
  if (c === 'GIGIENA VA PROFILAKTIKA') return t('patients.wizard.catHygiene');
  // i18n-allow: stored clinical status
  if (c === 'BOLALAR STOMATOLOGIYASI') return t('patients.wizard.catPediatric');
  if (c === 'IMPLANTATSIYA') return t('patients.wizard.catImplant');
  if (c === 'ENDODONTIYA') return t('patients.wizard.catEndo');
  return cat;
};

const isServiceCompatibleWithTooth = (svc, toothId) => {
  if (!toothId) return true;
  if (!svc?.requires_tooth) return true;
  const allowed = Array.isArray(svc.tooth_numbers) ? svc.tooth_numbers.map(Number) : [];
  if (allowed.length === 0) return true;
  const targetFdi = Number(idToFdi(toothId));
  return allowed.includes(targetFdi);
};

const CategoryAccordion = ({ title, services, activeTooth, toothData, toggleService, isBulkMode, selectedTeeth }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);

  const friendlyTitle = (() => {
    // i18n-allow: stored clinical status
    if (title === 'TERAPIYA (ENDO + PLOMBA)' || title === 'TERAPIYA( ENDO +PLOMBA)') return t('patients.wizard.catTherapy');
    if (title === 'ENDODONTIYA') return t('patients.wizard.catEndo');
    if (title === 'XIRURGIYA') return t('patients.wizard.catSurgery');
    if (title === 'ORTOPEDIYA') return t('patients.wizard.catOrtho');
    if (title === 'ORTODONTIYA') return t('patients.wizard.catOrthodontics');
    if (title === 'GIGIENA VA PROFILAKTIKA') return t('patients.wizard.catHygiene');
    // i18n-allow: stored clinical status
    if (title === 'ESTETIK STOMATOLOGIYA') return t('patients.wizard.catAesthetic');
    // i18n-allow: stored clinical status
    if (title === 'BOLALAR STOMATOLOGIYASI') return t('patients.wizard.catPediatric');
    if (title === 'IMPLANTATSIYA') return t('patients.wizard.catImplant');
    return title;
  })();

  return (
    <div className="border border-slate-100 rounded-lg overflow-hidden bg-white shadow-sm transition-all duration-200">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full px-3 py-2 flex items-center justify-between bg-slate-50/80 hover:bg-slate-100/50 transition-colors border-none"
      >
        <span className="text-xs font-black uppercase text-slate-600 tracking-wider">{friendlyTitle}</span>
        <svg 
          className={cn("w-3.5 h-3.5 text-slate-400 transition-transform duration-200", open && "rotate-180")} 
          viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      
      {open && (
        <div className="p-1 space-y-0.5 divide-y divide-slate-50">
          {services.map(svc => {
            const targets = isBulkMode ? selectedTeeth : [activeTooth].filter(Boolean);
            const hasIt = jawFamily(svc.name)
              ? jawServiceSelected(svc, toothData)
              : targets.length > 0 && targets.every(tId =>
                (toothData[tId]?.services || []).some(s => s.service_id === svc.id)
              );

            return (
              <button
                key={svc.id}
                type="button"
                onClick={() => toggleService(svc)}
                className={cn(
                  "w-full px-2.5 py-2 min-h-[40px] flex items-center justify-between text-left rounded-md transition-all border-none",
                  hasIt 
                    ? "bg-emerald-50 text-emerald-800 font-extrabold shadow-inner" 
                    : "hover:bg-slate-50 text-slate-600"
                )}
              >
                <span className="text-sm font-bold uppercase truncate mr-2 flex-1 leading-snug">{svc.name}</span>
                <span className="text-sm font-black text-emerald-600 shrink-0 tabular-nums">{formatCurrency(svc.price || 0)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const EditableSelect = ({ value, onChange, placeholder, options, type = "text", maxLength, onValidate }) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleInputChange = (e) => {
    const val = e.target.value;
    if (onValidate) {
      onValidate(val);
    } else {
      onChange(val);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <input
          type={type}
          value={value}
          onChange={handleInputChange}
          placeholder={placeholder}
          maxLength={maxLength}
          className="h-10 rounded-lg text-sm border border-slate-200 focus:border-slate-400 focus:ring-0 w-full pr-8 pl-3 outline-none transition-colors"
        />
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="absolute right-0 h-full px-2.5 text-slate-400 hover:text-slate-600 border-none bg-transparent flex items-center justify-center cursor-pointer"
        >
          <svg className={cn("w-4 h-4 transition-transform duration-200", isOpen && "rotate-180")} fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </div>

      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-[220px] overflow-y-auto py-1 no-print">
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                setIsOpen(false);
              }}
              className={cn(
                "w-full px-3 py-2 text-left text-sm hover:bg-slate-50 transition-colors border-none",
                String(value) === String(opt.value) ? "bg-emerald-50 text-emerald-700 font-bold" : "text-slate-600"
              )}
            >
              {opt.label}
            </button>
          ))}
          {options.length === 0 && (
            <div className="px-3 py-2 text-xs text-slate-400 italic">{t('patients.wizard.noOptions')}</div>
          )}
        </div>
      )}
    </div>
  );
};

export default function NewPatientFlow({ open, onClose, onSaved, prefillData, isWalkIn = false, mode }) {
  const walkIn = Boolean(isWalkIn || mode === 'quick');
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const isPhone = useIsPhone();
  const [saving, setSaving] = useState(false);
  const [savingError, setSavingError] = useState(null);
  const [doctorError, setDoctorError] = useState('');
  const [stepErrors, setStepErrors] = useState({});
  const [services, setServices] = useState([]);
  const [createdPatient, setCreatedPatient] = useState(null);
  const [createdPlan, setCreatedPlan] = useState(null);
  const [implantPrompt, setImplantPrompt] = useState(null);
  const [botUsername, setBotUsername] = useState(''); // Telegram bot username (without @)
  const [showQr, setShowQr] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [clinicInfo, setClinicInfo] = useState(null);
  const mobileTeethScrollRef = useRef(null);
  const fallbackReceiptNoRef = useRef(String(Date.now()).slice(-6));
  const patientSaveIdRef = useRef('');
  const planSaveLockRef = useRef(createSubmitLock());
  const patientSaveLockRef = useRef(createSubmitLock());
  const wizardWasOpenRef = useRef(false);
  const walkInBilledRef = useRef(false);
  const [walkInServiceName, setWalkInServiceName] = useState('');
  const [walkInServiceId, setWalkInServiceId] = useState('');
  const [walkInAmountRaw, setWalkInAmountRaw] = useState('');
  const [walkInMethod, setWalkInMethod] = useState('Cash');
  const walkInCharge = useMemo(() => resolveWalkInQuickCharge({
    serviceName: walkInServiceName,
    amountRaw: walkInAmountRaw,
    method: walkInMethod,
  }), [walkInServiceName, walkInAmountRaw, walkInMethod]);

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
    if (!open) return;
    const fetchClinic = async () => {
      try {
        const data = await base44.clinic.getCurrentClinic();
        if (data) setClinicInfo(data);
      } catch (err) {
        console.error('Failed to fetch clinic in NewPatientFlow:', err);
      }
    };
    fetchClinic();
  }, [open]);

  const dayOptions = useMemo(() => 
    Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })),
  []);

  const monthNames = t('common.months', { returnObjects: true });
  const monthOptions = useMemo(() => {
    const names = Array.isArray(monthNames) ? monthNames : [];
    return names.map((name, index) => ({ value: String(index + 1), label: `${index + 1} - ${name}` }));
  }, [monthNames]);

  const yearOptions = useMemo(() => 
    Array.from({ length: 100 }, (_, i) => {
      const y = String(new Date().getFullYear() - i);
      return { value: y, label: y };
    }),
  []);

  const handleDayValidate = useCallback((val) => {
    const num = val.replace(/\D/g, '');
    if (num === '' || Number(num) <= 31) {
      setPatientForm(prev => ({ ...prev, birth_day: num }));
    }
  }, []);

  const handleMonthValidate = useCallback((val) => {
    const num = val.replace(/\D/g, '');
    if (num === '' || Number(num) <= 12) {
      setPatientForm(prev => ({ ...prev, birth_month: num }));
    }
  }, []);

  const handleYearValidate = useCallback((val) => {
    const num = val.replace(/\D/g, '');
    if (num === '' || (num.length <= 4 && Number(num) <= new Date().getFullYear())) {
      setPatientForm(prev => ({ ...prev, birth_year: num }));
    }
  }, []);

  const getTelegramDeepLink = useCallback((patientId) => {
    if (!patientId) return '';
    const username = String(botUsername || '').replace(/^@/, '').trim();
    if (!username) return '';
    return `https://t.me/${username}?start=${patientId}`;
  }, [botUsername]);

  // Load BotConfig to get current Telegram bot username (so link is NOT hardcoded)
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    bootstrapTelegramBotConfig();

    const envUsername = getEnvBotUsername();
    if (envUsername) {
      setBotUsername(envUsername);
    }

    (async () => {
      try {
        const response = await base44.get('/BotConfig');
        const list = Array.isArray(response?.data) ? response.data : (response?.data ? [response.data] : []);
        const currentClinicId = (localStorage.getItem('current_clinic_id') || localStorage.getItem('clinic_id') || '').toLowerCase();
        const normalizeClinicId = (v) => String(v || '').toLowerCase().trim().replace(/[-_]/g, '');

        // Prefer config for current clinic (if exists), otherwise fallback to any.
        const clinicFiltered = currentClinicId
          ? list.filter((x) => normalizeClinicId(x?.clinic_id) === normalizeClinicId(currentClinicId))
          : list;

        const pickFrom = clinicFiltered.length ? clinicFiltered : list;

        // Find first config that has bot username either as a field or inside [TECH_DATA]
        const cfg = pickFrom.find((x) => {
          const direct = x?.botUsername || x?.bot_username;
          if (direct) return true;
          const tech = parseBotTechData(x?.notes);
          return Boolean(tech?.botUsername || tech?.bot_username || tech?.botToken || tech?.bot_token);
        }) || pickFrom[0] || null;

        const tech = parseBotTechData(cfg?.notes);
        const resolvedUsername = await resolveBotUsernameFromConfig(cfg, tech);
        if (!cancelled && resolvedUsername) {
          setBotUsername(resolvedUsername);
          return;
        }

        // Legacy fallback: old systems stored BotConfig inside Note.notes as [TECH_DATA]
        try {
          const noteRes = await base44.get('/Note');
          const notes = Array.isArray(noteRes?.data) ? noteRes.data : [];
          const candidates = notes
            .map((n) => ({ n, tech: parseBotTechData(n?.notes) }))
            .filter(({ tech }) => Boolean(tech?.botUsername || tech?.bot_username || tech?.botToken || tech?.bot_token));

          const newest = candidates.sort((a, b) => {
            const dA = a?.n?.created_date || a?.n?.created_at || '';
            const dB = b?.n?.created_date || b?.n?.created_at || '';
            return String(dB).localeCompare(String(dA));
          })[0];

          const legacyUsername = await resolveBotUsernameFromConfig(null, newest?.tech);
          if (!cancelled && legacyUsername) {
            setBotUsername(legacyUsername);
          }
        } catch {
          // ignore
        }
      } catch (e) {
        if (!cancelled && envUsername) {
          setBotUsername(envUsername);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [open]);

  // Step 1: Patient form
  const [patientForm, setPatientForm] = useState({
    photo_url: '',
    first_name: '',
    last_name: '',
    status: 'New',
    phone: '',
    phone_secondary: '',
    email: '',
    address: '',
    gender: '',
    birth_day: '',
    birth_month: '',
    birth_year: '',
    important_info: '',
    comment: '',
    payer: '',
    discount_percent: '',
    contact: '',
    main_treatment_provider: '',
    card_number: '',
    registration_date: tashkentToday()
  });

  const [doctors, setDoctors] = useState([]);

  // Focused tooth state for Step 2
  const [activeTooth, setActiveTooth] = useState(null);
  const [jawPrompt, setJawPrompt] = useState(null);
  const [activeCategory, setActiveCategory] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [serviceSearch, setServiceSearch] = useState('');
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [patientType, setPatientType] = useState('adult');

  // Step 2: Treatment plan form
  const [planForm, setPlanForm] = useState({
    name: '', 
    priority: 'Medium', 
    tooth_numbers: [],
    services: [], 
    total_price: 0, 
    notes: ''
  });

  const [discountPercent, setDiscountPercent] = useState(0);
  const [appliedDiscountAmount, setAppliedDiscountAmount] = useState(0);
  const [discountPaymentId, setDiscountPaymentId] = useState(null);
  const [showCustomDiscount, setShowCustomDiscount] = useState(false);
  const [customDiscountAmount, setCustomDiscountAmount] = useState('');

  // Installment Plan State
  const [isInstallment, setIsInstallment] = useState(false);
  const [installmentMonths, setInstallmentMonths] = useState(3);
  const [installmentAdvance, setInstallmentAdvance] = useState('');
  const [installmentStartDate, setInstallmentStartDate] = useState(tashkentToday());
  const [installmentDay, setInstallmentDay] = useState(new Date().getDate());
  const [installmentServiceKeys, setInstallmentServiceKeys] = useState([]); // Array of strings like "toothId:serviceId"

  // Per-tooth data: { [toothNum]: { services: [], expanded: true } }
  const [toothData, setToothData] = useState({});
  const [mobileSubTab, setMobileSubTab] = useState('plan'); // 'plan' or 'services'
  const [wizardQuad, setWizardQuad] = useState('ur');


  const normalizedFirstName = capitalizeName((patientForm.first_name || '').trim());
  const normalizedLastName = capitalizeName((patientForm.last_name || '').trim());
  const normalizedPatientName = `${normalizedLastName} ${normalizedFirstName}`.trim();
  const normalizedPatientPhone = (patientForm.phone || '').replace(/\D/g, '');
  const canProceedPatientStep = normalizedFirstName.length > 0 && 
    normalizedLastName.length > 0 && 
    normalizedPatientPhone.length >= 9;

  const createdPlanAdvanceTotal = useMemo(() => {
    if (createdPlan?.allPlansObjects?.length) {
      return createdPlan.allPlansObjects.reduce((sum, plan) => {
        return sum + (Number(plan?.installment_plan?.advance_payment) || 0);
      }, 0);
    }

    return Number(createdPlan?.installment_plan?.advance_payment) || Number(installmentAdvance) || 0;
  }, [createdPlan, installmentAdvance]);

  useEffect(() => {
    if (open) {
      setStep(1);
      setReceiptOpen(false);
      setSavingError(null);
      setDoctorError('');
      setCreatedPatient(null);
      setCreatedPlan(null);
      // Pre-fill from lead data if provided
      setPatientForm({
        photo_url: '',
        first_name: prefillData?.first_name || prefillData?.full_name?.split(' ').slice(1).join(' ') || '',
        last_name: prefillData?.last_name || prefillData?.full_name?.split(' ')[0] || '',
        status: 'New',
        phone: prefillData?.phone || '',
        phone_secondary: '',
        email: prefillData?.email || '',
        address: prefillData?.address || '',
        gender: '',
        birth_day: '',
        birth_month: '',
        birth_year: '',
        important_info: '',
        comment: prefillData?.notes || '',
        payer: '',
        discount_percent: '',
        contact: prefillData?.source || '',
        main_treatment_provider: '',
        card_number: '',
        registration_date: tashkentToday()
      });
      setPlanForm({ 
        name: '', 
        priority: 'Medium', 
        tooth_numbers: [], 
        services: [], 
        total_price: 0, 
        notes: '' 
      });
      setToothData({});
      setActiveTooth(null);
      setActiveCategory('');
      setIsBulkMode(false);
      setPatientType('adult');
      setDiscountPercent(0);
      setDiscountPaymentId(null);
      setShowCustomDiscount(false);
      setCustomDiscountAmount('');
      setWalkInServiceName('');
      setWalkInServiceId('');
      setWalkInAmountRaw('');
      setWalkInMethod('Cash');
      walkInBilledRef.current = false;
      
      // Load doctors (same staff source as appointments/payments)
      base44.entities.User.list('name', 100)
        .then(async (users) => {
          let docList = (users || []).filter(u =>
            isTreatingClinician(u) || String(u.role || '').toLowerCase() === 'admin'
          );
          if (docList.length === 0) {
            docList = await base44.entities.User.filter({ role: 'doctor' }, 'name').catch(() => []);
          }
          setDoctors(cliniciansForActor(docList || [], user));
        })
        .catch(err => console.error("Failed to load doctors:", err));

      base44.entities.Service.filter({ is_active: true }, 'name', 500).then(data => {
        const seen = new Map();
        (data || []).forEach(s => {
          const key = s.name?.toLowerCase().trim();
          if (!key) return;
          if (!seen.has(key)) {
            seen.set(key, s);
          }
        });
        const loadedServices = Array.from(seen.values());
        setServices(loadedServices);
        if (loadedServices.length > 0 && !activeCategory) {
          // i18n-allow: stored clinical status
          const firstCat = loadedServices.find(s => s.category && s.category !== 'Asosiy' && s.category !== 'Barchasi')?.category;
          // i18n-allow: stored clinical status
          setActiveCategory(firstCat || loadedServices[0].category || 'Terapiya');
        }
      });
      setIsInstallment(false);
      setInstallmentMonths(3);
      setInstallmentAdvance('');
      setInstallmentStartDate(tashkentToday());
      setInstallmentDay(new Date().getDate());
      setInstallmentServiceKeys([]);
    }
  }, [open, prefillData]);

  useEffect(() => {
    if (open && !wizardWasOpenRef.current) patientSaveIdRef.current = '';
    wizardWasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open || !user?.id) return;
    setDoctors((prev) => cliniciansForActor(prev, user));
  }, [open, user]);

  /**
   * Auto-fill plan name when patient name changes
   */
  useEffect(() => {
    if (normalizedPatientName && step === 1) {
      setPlanForm(prev => ({ 
        ...prev, 
        name: `${normalizedPatientName} — ${t('patients.wizard.treatmentPlan')}` 
      }));
    }
  }, [normalizedPatientName, step, t]);

  /**
   * Handle tooth selection
   */
  const handleTeethChange = useCallback((teeth) => {
    setPlanForm(prev => ({ ...prev, tooth_numbers: teeth }));
    setToothData(prev => {
      const next = {};
      teeth.forEach(tooth => { 
        next[tooth] = prev[tooth] || { services: [], expanded: true }; 
      });
      return next;
    });
  }, []);

  /**
   * Toggle service for one or many teeth
   */
  const toggleToothService = useCallback((service, toothIdHint) => {
    if (toothIdHint === '__jaw_upper' || toothIdHint === '__jaw_lower') {
      setToothData(prev => {
        const td = prev[toothIdHint];
        if (!td) return prev;
        return {
          ...prev,
          [toothIdHint]: {
            ...td,
            services: (td.services || []).filter(s => s.service_id !== service.id),
          },
        };
      });
      return;
    }
    const family = jawFamily(service?.name || service?.service_name);
    if (family) {
      const namedScope = jawScopeFromLabel(service?.name || service?.service_name);
      setJawPrompt({
        service,
        family,
        title: jawFamilyTitle(family),
        preset: namedScope || jawFromFdi(idToFdi(activeTooth)),
      });
      return;
    }
    const targets = isBulkMode ? planForm.tooth_numbers : [activeTooth].filter(Boolean);
    if (targets.length === 0 && !isBulkMode) return;
    
    if (service.requires_tooth && Array.isArray(service.tooth_numbers) && service.tooth_numbers.length > 0) {
      const allowedNums = service.tooth_numbers.map(Number);
      const invalidTargets = targets.filter(tId => !allowedNums.includes(Number(idToFdi(tId))));
      if (invalidTargets.length > 0) {
        toast.error(t('patients.wizard.serviceToothLimit', { name: service.name, teeth: allowedNums.sort((a,b)=>a-b).join(', ') }));
        return;
      }
    }
    
    setToothData(prev => {
      const next = { ...prev };
      targets.forEach(tId => {
        const td = next[tId] || { services: [], expanded: true };
        const exists = td.services.find(s => s.service_id === service.id);
        
        if (exists) {
          next[tId] = {
            ...td,
            services: td.services.filter(s => s.service_id !== service.id)
          };
        } else {
          next[tId] = {
            ...td,
            services: [...td.services, { 
              service_id: service.id, 
              service_name: service.name, 
              price: service.price 
            }]
          };
        }
      });
      return next;
    });
  }, [isBulkMode, planForm.tooth_numbers, activeTooth]);

  const confirmJawChoice = useCallback((choice) => {
    if (!jawPrompt?.family) return;
    setToothData(prev => applyJawChoice(prev, jawPrompt.family, choice, services));
    setJawPrompt(null);
  }, [jawPrompt, services]);

  /**
   * Toggle tooth section expansion
   */
  const toggleExpand = useCallback((tooth) => {
    setToothData(prev => ({ 
      ...prev, 
      [tooth]: { ...prev[tooth], expanded: !prev[tooth]?.expanded } 
    }));
  }, []);

  /**
   * Calculate tooth total
   */
  const toothTotal = useCallback((toothId) => {
    return (toothData[toothId]?.services || []).reduce((s, sv) => s + (sv.price || 0), 0);
  }, [toothData]);

  /**
   * Calculate grand total
   */
  const grandTotal = useMemo(() => {
    const teethSum = planForm.tooth_numbers.reduce((s, toothId) => s + toothTotal(toothId), 0);
    const jawSum = collectJawRows(toothData).reduce((s, row) => s + (Number(row.price) || 0), 0);
    return teethSum + toothTotal('general') + jawSum;
  }, [planForm.tooth_numbers, toothTotal, toothData]);

  // wizard-discount-rule-v1: one rule everywhere (same as the saved plan):
  // discount = round(total * % / 100), total after discount = total - discount.
  // Math.floor(total * (1 - %/100)) showed 7 699 999 for 11 000 000 at 30%.
  const discountPct = discountPercent > 0 ? discountPercent : 0;
  const discountSum = Math.round((grandTotal * discountPct) / 100);
  const discountedGrandTotal = Math.max(0, grandTotal - discountSum);

  // receiptServicesTotal = asl xizmat narxlari yig'indisi (chegirmasiz)
  // Bu qiymat chekda "Xizmatlar" qatorida ko'rsatiladi
  // Muhim: createdPlan.total_price allaqachon chegirmali bo'lishi mumkin,
  // shuning uchun uni EMAS, balki services yig'indisini yoki grandTotal ni ishlatamiz
  const receiptServicesTotal = useMemo(() => {
    if (createdPlan?.services?.length > 0) {
      const fromServices = createdPlan.services.reduce((s, svc) => s + (Number(svc.price) || 0), 0);
      if (fromServices > 0) return fromServices;
    }
    // allPlansObjects dan original narxni tiklash (total_price + discount_amount)
    if (createdPlan?.allPlansObjects?.length > 0) {
      const fromPlans = createdPlan.allPlansObjects.reduce(
        (s, p) => s + (Number(p.total_price) || 0) + (Number(p.discount_amount) || 0), 0
      );
      if (fromPlans > 0) return fromPlans;
    }
    return grandTotal || 0;
  }, [createdPlan, grandTotal]);

  const receiptRows = useMemo(() => {
    const rows = [];
    (createdPlan?.services || []).forEach((s, i) => {
      const cleanName = (s.service_name || '').replace(/^#general/i, '').trim();
      rows.push({
        key: i,
        name: cleanName || s.service_name,
        tooth: s.tooth_number ? (/^\d+$/.test(String(s.tooth_number)) ? t('patients.fdiTooth', { number: s.tooth_number }) : String(s.tooth_number)) : null,
        price: Number(s.price) || 0,
      });
    });
    if (rows.length === 0) {
      rows.push({
        key: 0,
        name: createdPlan?.name || t('patients.wizard.treatmentPlan'),
        tooth: null,
        price: Number(createdPlan?.total_price) || 0,
      });
    }
    return rows;
  }, [createdPlan, t]);

  const receiptNo = createdPlan?.id
    ? String(createdPlan.id).split('-').pop()?.toUpperCase()
    : fallbackReceiptNoRef.current;
  const receiptNow = new Date();
  const receiptDateLabel = formatReceiptDate(receiptNow, t);
  const receiptTimeLabel = receiptNow.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
  const receiptDueTotal = Math.max(0, receiptServicesTotal - appliedDiscountAmount - createdPlanAdvanceTotal);
  const closeReceipt = useCallback(() => setReceiptOpen(false), []);

  useEffect(() => {
    if (step !== 4) setReceiptOpen(false);
  }, [step]);

  const receiptBaseTotal = Number(createdPlan?.total_price || grandTotal || 0);
  const customDiscountPercentValue = Math.max(0, Math.min(100, Number(customDiscountAmount) || 0));
  const customDiscountPreviewAmount = Math.round((receiptBaseTotal * customDiscountPercentValue) / 100);
  const customDiscountPreviewTotal = Math.max(0, receiptBaseTotal - customDiscountPreviewAmount);

  /**
   * Memoize all currently selected services across all teeth
   */
  const allSelectedServices = useMemo(() => {
    const list = [];
    Object.keys(toothData).forEach(toothId => {
      (toothData[toothId]?.services || []).forEach(s => {
        list.push({ 
          ...s, 
          toothId, 
          key: `${toothId}:${s.service_id}` 
        });
      });
    });
    return list;
  }, [toothData]);

  /**
   * Calculate total for services included in installment
   */
  const installmentTotal = useMemo(() => {
    const effectiveKeys = isInstallment && installmentServiceKeys.length === 0
      ? allSelectedServices.map(s => s.key)
      : installmentServiceKeys;

    return allSelectedServices
      .filter(s => effectiveKeys.includes(s.key))
      .reduce((sum, s) => sum + (s.price || 0), 0);
  }, [allSelectedServices, installmentServiceKeys, isInstallment]);

  /**
   * Toggle all services for installment
   */
  const handleToggleInstallment = useCallback((checked) => {
    setIsInstallment(checked);
    if (checked) {
      // Auto-select all current services when turning ON
      setInstallmentServiceKeys(allSelectedServices.map(s => s.key));
    } else {
      setInstallmentServiceKeys([]);
    }
  }, [allSelectedServices]);

  const handlePhotoChange = useCallback((e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPatientForm(prev => ({ ...prev, photo_url: reader.result }));
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const validatePatientFields = useCallback(() => {
    const errors = patientStepFieldErrors({
      lastName: normalizedLastName,
      firstName: normalizedFirstName,
      phoneDigits: normalizedPatientPhone,
      gender: isPhone ? normalizePatientGender(patientForm.gender) : 'ok',
      doctorId: patientForm.main_treatment_provider,
    });
    const missingDoctor = getPatientDoctorRequiredError(patientForm.main_treatment_provider, t);
    if (missingDoctor) errors.doctor = missingDoctor;
    else delete errors.doctor;
    setStepErrors(errors);
    setDoctorError(errors.doctor || '');
    if (Object.keys(errors).length) {
      const order = ['last_name', 'first_name', 'phone', 'gender', 'doctor'];
      const anchors = { last_name: 'last-name', first_name: 'first-name', phone: 'phone', gender: 'gender', doctor: 'doctor-field' };
      const first = order.find((key) => errors[key]);
      if (first) toast.error(errors[first]);
      if (typeof document !== 'undefined' && first) {
        document.querySelector(`[data-patient-${anchors[first]}]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return false;
    }
    // birth-date-invalid-visible-v1: do not create the patient while a typed birth date cannot be read.
    if (typeof document !== 'undefined' && document.querySelector('#new_patient_birth_date[aria-invalid="true"]')) {
      toast.error(t('patients.wizard.birthDateInvalid'));
      return false;
    }
    const birthDateDraft = (patientForm.birth_year && patientForm.birth_month && patientForm.birth_day)
      ? `${patientForm.birth_year}-${String(patientForm.birth_month).padStart(2, '0')}-${String(patientForm.birth_day).padStart(2, '0')}`
      : '';
    const birthDateError = clinicDateError(birthDateDraft, { label: t('newPatient.birthDate') });
    if (birthDateError) {
      toast.error(birthDateError);
      return false;
    }
    if (typeof document !== 'undefined' && document.querySelector('#new_patient_registration_date[aria-invalid="true"]')) {
      toast.error(t('patients.wizard.registrationDateInvalid'));
      return false;
    }
    const registrationDateError = clinicDateError(patientForm.registration_date, { required: true, label: t('patients.wizard.registrationDate') });
    if (registrationDateError) {
      toast.error(registrationDateError);
      return false;
    }
    if (patientForm.address && !validateAddress(patientForm.address)) {
      toast.error(t('patients.addressError'));
      return false;
    }
    return true;
  }, [normalizedLastName, normalizedFirstName, normalizedPatientPhone, patientForm.gender, patientForm.main_treatment_provider, patientForm.address, patientForm.birth_year, patientForm.birth_month, patientForm.birth_day, patientForm.registration_date, isPhone, t]);

  const persistPatient = useCallback(async () => {
    if (createdPatient?.id) {
      // birth-date-post-create-v1: the patient already exists (user went back to step 1);
      // a birth date entered/changed now used to be ignored. Save it.
      const birthDateNow = (patientForm.birth_year && patientForm.birth_month && patientForm.birth_day)
        ? serializeDateOnly(
          `${patientForm.birth_year}-${String(patientForm.birth_month).padStart(2, '0')}-${String(patientForm.birth_day).padStart(2, '0')}`,
          { label: t('newPatient.birthDate') },
        )
        : '';
      if (birthDateNow && String(createdPatient.birth_date || '').slice(0, 10) !== birthDateNow) {
        try {
          await base44.entities.Patient.update(createdPatient.id, { birth_date: birthDateNow });
          const updated = { ...createdPatient, birth_date: birthDateNow };
          setCreatedPatient(updated);
          return updated;
        } catch (error) {
          console.error('Failed to update birth date:', error);
        }
      }
      return createdPatient;
    }
    if (!validatePatientFields()) return null;
    try {
      const phoneValue = canonicalPhone(normalizedPatientPhone) || normalizedPatientPhone;
      const [phoneRows, nameRows] = await Promise.all([
        phoneValue
          ? base44.entities.Patient.filter({ phone: phoneValue }, '-created_date', 20).catch(() => [])
          : Promise.resolve([]),
        normalizedPatientName
          ? base44.entities.Patient.filter({ full_name: normalizedPatientName }, '-created_date', 20).catch(() => [])
          : Promise.resolve([]),
      ]);
      const phoneHits = findPhoneDuplicates(phoneRows, normalizedPatientPhone);
      const nameHits = findNameDuplicates(nameRows, normalizedPatientName);
      if (phoneHits.length || nameHits.length) {
        const proceed = await askDuplicatePatients([...phoneHits, ...nameHits]);
        if (!proceed) return null;
      }
      const birthDate = (patientForm.birth_year && patientForm.birth_month && patientForm.birth_day)
        ? `${patientForm.birth_year}-${String(patientForm.birth_month).padStart(2, '0')}-${String(patientForm.birth_day).padStart(2, '0')}`
        : '';
      const dates = patientDatePayload({
        birthDate,
        registrationDate: patientForm.registration_date,
      });

      // i18n-allow: stored clinical status
      const notesText = [
        // i18n-allow: stored clinical status
        patientForm.important_info ? `⚠️ MUHIM OGOHLANTIRISH: ${patientForm.important_info}` : '',
        // i18n-allow: stored clinical status
        patientForm.comment ? `Izoh: ${patientForm.comment}` : ''
      ].filter(Boolean).join('\n');

      const gender = patientGenderForDb(patientForm.gender);

      if (!patientSaveIdRef.current) patientSaveIdRef.current = createPatientSaveId();
      const payload = {
        id: patientSaveIdRef.current,
        photo_url: patientForm.photo_url || '',
        first_name: normalizedFirstName,
        last_name: normalizedLastName,
        full_name: normalizedPatientName,
        status: patientForm.status || 'New',
        phone: canonicalPhone(normalizedPatientPhone) || normalizedPatientPhone,
        phone_secondary: (patientForm.phone_secondary || '').replace(/\D/g, ''),
        email: patientForm.email || '',
        address: patientForm.address || '',
        ...(gender ? { gender } : {}),
        birth_date: dates.birth_date,
        important_info: patientForm.important_info || '',
        comment: patientForm.comment || '',
        payer: patientForm.payer || '',
        discount_percent: Number(patientForm.discount_percent) || 0,
        contact: patientForm.contact || '',
        main_treatment_provider: patientForm.main_treatment_provider || '',
        card_number: patientForm.card_number || '',
        registration_date: dates.registration_date,
        notes: notesText,
        ...(prefillData?.branch_id != null && String(prefillData.branch_id) !== ''
          ? { branch_id: prefillData.branch_id }
          : {}),
      };

      const patient = await base44.entities.Patient.create(payload, { silent: true });
      if (patient?.error) {
        setSavingError(t('common.saveFailedRetry'));
        toast.error(t('common.saveFailedRetry'));
        return null;
      }
      
      // Lead yaratish - agar "Qayerdan topdi" (contact) tanlangan bo'lsa
      if (patientForm.contact && String(user?.role || '').toLowerCase() !== 'doctor') {
        try {
          await base44.entities.Lead.create({
            name: normalizedPatientName,
            phone: patientForm.phone,
            source: patientForm.contact,
            status: 'converted',
            notes: t('patients.wizard.registeredLog', { source: patientForm.contact }),
          }, { silent: true });
        } catch (leadError) {
          console.error('Failed to create lead:', leadError);
          toast.warning(t('patients.wizard.leadRecordFailed'));
        }
      }
      
      setCreatedPatient(patient);
      return patient;
    } catch (error) {
      console.error('Failed to create patient:', error);
      const message = userFacingWriteError(error, t('common.saveFailedRetry'));
      setSavingError(message);
      if (!error?.notified) toast.error(message);
      return null;
    }
  }, [createdPatient, patientForm, validatePatientFields, normalizedFirstName, normalizedLastName, normalizedPatientName, normalizedPatientPhone, t]);

  const persistWalkInBilling = useCallback(async (patientRecord) => {
    if (!walkInCharge.ok) {
      toast.error(walkInCharge.reason === 'needService'
        ? t('patients.quick.needService')
        : walkInCharge.reason === 'needAmount'
          ? t('patients.quick.needAmount')
          : t('patients.quick.amountInvalid'));
      return false;
    }
    if (!walkIn || !walkInCharge.bill || walkInBilledRef.current || createdPlan?.id) {
      if (createdPlan?.id) walkInBilledRef.current = true;
      return true;
    }
    const today = new Date().toISOString();
    const doctorId = patientForm.main_treatment_provider || '';
    const selectedDoc = doctors.find((d) => d.id === doctorId);
    const stamp = Date.now();
    const catalogHit = services.find((row) => String(row.id) === String(walkInServiceId))
      || findExactWalkInService(services, walkInCharge.name);
    const consolidated = [{
      service_id: catalogHit?.id || walkInServiceId || `svc_walkin_0_${stamp}`,
      service_name: walkInCharge.name,
      price: walkInCharge.amount,
      tooth_number: '',
      status: 'completed',
      completed: true,
    }];
    const displayCategory = walkInCharge.name || t('patients.wizard.treatmentPlan');
    const paid = walkInCharge.paid;
    const walkInTotal = walkInCharge.amount;

    try {
      const plan = await base44.entities.TreatmentPlan.create({
        name: displayCategory,
        patient_id: patientRecord.id,
        patient_name: patientRecord.full_name,
        doctor_id: doctorId,
        doctor_name: clinicianDisplayName(selectedDoc),
        status: 'completed',
        priority: 'Medium',
        total_price: walkInTotal,
        discount_amount: 0,
        discount_percent: 0,
        paid_amount: paid,
        notes: '',
        start_date: today,
        tooth_number: '',
        services: consolidated,
        installment_plan: null,
      }, { silent: true });
      if (!plan || plan.error) throw new Error(plan?.error || t('patients.quick.planCreateFailed'));

      const linkedContext = `Linked to Plan: ${plan.id}`;
      if (walkInTotal > 0) {
        await base44.entities.Payment.create({
          patient_id: patientRecord.id,
          patient_name: patientRecord.full_name,
          doctor_id: doctorId,
          type: 'Debt',
          category: displayCategory,
          amount: walkInTotal,
          method: '—',
          date: today,
          notes: linkedContext,
        }, { silent: true });
      }
      if (paid > 0) {
        await base44.entities.Payment.create({
          patient_id: patientRecord.id,
          patient_name: patientRecord.full_name,
          doctor_id: doctorId,
          type: 'Income',
          category: displayCategory,
          amount: paid,
          method: walkInCharge.method === 'Card' ? 'Card' : 'Cash',
          date: today,
          notes: linkedContext,
        }, { silent: true });
      }

      try {
        await syncPatientBalance(patientRecord.id, { silent: true });
      } catch (balanceError) {
        console.error('Walk-in balance sync failed:', balanceError);
        toast.warning(t('payments.balanceUpdateFailed'));
      }

      for (const row of consolidated) {
        const name = String(row.service_name || '').toLowerCase();
        const svc = catalogHit;
        if (!name.includes('implant') && !String(svc?.category || '').toLowerCase().includes('implant')) continue;
        try {
          await base44.entities.Implant.create({
            patient_id: patientRecord.id,
            patient_name: patientRecord.full_name,
            patient_phone: patientRecord.phone || '',
            doctor: clinicianDisplayName(selectedDoc),
            doctor_id: doctorId,
            tooth_numbers: [],
            tooth_number: '',
            // i18n-allow: stored clinical status
            service_name: row.service_name || "Implantat o'rnatish",
            price: row.price || 4000000,
            narxi: row.price || 4000000,
            lifecycle_status: 'planned',
            placement_date: today.split('T')[0],
            incomplete_data: true,
            needs_fill: true,
            created_at: today,
            // i18n-allow: stored clinical status
            notes: "Yangi bemor rejasi orqali yaratilgan — texnik ma'lumotlar kiritilishi kutilmoqda",
          }, { silent: true });
        } catch (implantError) {
          console.error('Walk-in implant create failed:', implantError);
          toast.warning(t('patients.quick.implantRecordFailed'));
        }
      }

      walkInBilledRef.current = true;
      setCreatedPlan({ ...plan, total_price: walkInTotal, services: consolidated });
      return true;
    } catch (error) {
      console.error('[NewPatientFlow] walk-in billing failed:', error);
      const message = userFacingWriteError(error, t('patients.quick.billingFailed'));
      setSavingError(message);
      if (!error?.notified) toast.error(message);
      return false;
    }
  }, [walkIn, walkInCharge, walkInServiceId, services, patientForm.main_treatment_provider, doctors, createdPlan?.id, t]);

  const handleSavePatient = useCallback(async () => {
    if (!patientSaveLockRef.current.tryAcquire()) return;
    if (saving) {
      patientSaveLockRef.current.release();
      return;
    }
    if (walkIn && !walkInCharge.ok) {
      toast.error(walkInCharge.reason === 'needService'
        ? t('patients.quick.needService')
        : walkInCharge.reason === 'needAmount'
          ? t('patients.quick.needAmount')
          : t('patients.quick.amountInvalid'));
      patientSaveLockRef.current.release();
      return;
    }
    setSaving(true);
    setSavingError(null);
    try {
      const patient = await persistPatient();
      if (!patient) return;
      if (walkIn && walkInCharge.bill) {
        const billed = await persistWalkInBilling(patient);
        if (!billed) return;
        onSaved?.(patient);
        toast.success(t('patients.quick.createdWithPlan'));
        setStep(1);
        onClose?.();
        return;
      }
      onSaved?.(patient);
      toast.success(t('patients.wizard.saveSuccess'));
      if (walkIn) {
        setStep(1);
        onClose?.();
        return;
      }
      setStep(2);
    } finally {
      setSaving(false);
      patientSaveLockRef.current.release();
    }
  }, [saving, persistPatient, persistWalkInBilling, onSaved, onClose, t, walkIn, walkInCharge]);

  const pickWalkInService = useCallback((service, opts = {}) => {
    if (!service) return;
    setWalkInServiceName(service.name || '');
    setWalkInServiceId(service.id || '');
    if (!opts.keepAmount) {
      const price = Number(service.price) || 0;
      setWalkInAmountRaw(price > 0 ? formatMoneyAmount(price) : '');
    }
  }, []);

  const changeWalkInServiceName = useCallback((value) => {
    setWalkInServiceName(value);
    const exact = findExactWalkInService(services, value);
    setWalkInServiceId(exact?.id || '');
    if (exact && !String(walkInAmountRaw || '').trim()) {
      const price = Number(exact.price) || 0;
      if (price > 0) setWalkInAmountRaw(formatMoneyAmount(price));
    }
  }, [services, walkInAmountRaw]);

  /**
   * Save treatment plan (Step 2)
   * Davolash rejasini yaratadi, to'lovni (qarz) qo'shadi va bemor statistikani yangilaydi
   */
  const handleSavePlan = useCallback(async () => {
    if (walkInBilledRef.current) {
      setStep(4);
      return;
    }
    if (!planSaveLockRef.current.tryAcquire()) return;
    if (!patientForm.main_treatment_provider) {
      toast.error(t('patients.wizard.errorDoctorRequired'));
      planSaveLockRef.current.release();
      return;
    }
    setSaving(true);
    setSavingError(null);
    let patientRecord;
    try {
      patientRecord = createdPatient?.id ? createdPatient : await withTimeout(persistPatient(), 12000, t('patients.wizard.patient'));
    } catch (error) {
      setSavingError(userFacingWriteError(error, t('patients.wizard.saveTimeout')));
      toast.error(userFacingWriteError(error, t('patients.wizard.saveTimeout')));
      setSaving(false);
      planSaveLockRef.current.release();
      return;
    }
    if (!patientRecord?.id) {
      setSaving(false);
      planSaveLockRef.current.release();
      return;
    }
    let teethList = [...planForm.tooth_numbers];
    if (toothData['general']?.services?.length > 0) {
      teethList.push('general');
    }
    if (teethList.length === 0) {
      teethList.push(null); // empty plan fallback
    }

    let lastPlan = null;
    let allCreatedPlans = [];
    let totalDebt = 0;
    const today = new Date().toISOString();

    try {
      const effectiveInstallmentServiceKeys = isInstallment && installmentServiceKeys.length === 0
        ? allSelectedServices.map(s => s.key)
        : installmentServiceKeys;

      // Consolidate all services across all teeth into a single array
      const consolidatedServices = [];
      const teethNumbersUsed = [];

      teethList.forEach(tooth => {
        const svcs = tooth ? (toothData[tooth]?.services || []) : [];
        const fdiNum = tooth ? idToFdi(tooth) : '';
        svcs.forEach((s, sIdx) => {
          consolidatedServices.push({
            ...s,
            service_id: s.service_id || `svc_${tooth}_${sIdx}_${Date.now()}`,
            tooth_number: tooth === 'general' ? '' : String(fdiNum || tooth)
          });
        });
        if (tooth && tooth !== 'general') {
          teethNumbersUsed.push(fdiNum || tooth);
        }
      });

      const jawRows = collectJawRows(toothData);
      jawRows.forEach((row) => {
        consolidatedServices.push(row);
        teethNumbersUsed.push(row.tooth_number);
      });

      const price = consolidatedServices.reduce((s, sv) => s + (sv.price || 0), 0);
      const advance = planAdvanceDecision({ serviceCount: consolidatedServices.length, price });
      if (!advance.createPlan) {
        setStep(advance.step);
        return;
      }
      const teethSuffix = teethNumbersUsed.length > 0 ? ` (#${teethNumbersUsed.join(', ')})` : '';

      // Consolidate name
      const allSvcNames = consolidatedServices.map(s => s.service_name || s.name).filter(Boolean);
      const MAX_SHOW = 2;
      const serviceNames = allSvcNames.length > MAX_SHOW
        ? allSvcNames.slice(0, MAX_SHOW).join(', ') + ` +& ${allSvcNames.length - MAX_SHOW} ta`
        : allSvcNames.join(', ');

      const displayCategory = planForm.name || (serviceNames ? `${serviceNames}${teethSuffix}` : t('patients.wizard.treatmentPlan'));

      // 1. Create a single treatment plan containing all services
      const planDiscountAmt = Math.round((price * discountPercent) / 100);
      const planFinalPrice = Math.max(0, price - planDiscountAmt);

      const selectedDoc = doctors.find(d => d.id === patientForm.main_treatment_provider);
      const plan = await withTimeout(base44.entities.TreatmentPlan.create({
        name: displayCategory,
        patient_id: patientRecord.id,
        patient_name: patientRecord.full_name,
        doctor_id: patientForm.main_treatment_provider || '',
        doctor_name: selectedDoc?.name || selectedDoc?.full_name || '',
        status: 'Planned',
        priority: planForm.priority || 'Medium',
        total_price: planFinalPrice,
        discount_amount: planDiscountAmt,
        discount_percent: discountPercent,
        paid_amount: isInstallment ? (installmentAdvance || 0) : 0,
        notes: planForm.notes,
        start_date: today,
        tooth_number: teethNumbersUsed.join(', '),
        services: consolidatedServices,
        installment_plan: isInstallment ? {
          total: installmentTotal,
          months: installmentMonths,
          advance_payment: installmentAdvance,
          start_date: installmentStartDate,
          payment_day: installmentDay,
          monthly_amount: Math.round((installmentTotal - installmentAdvance) / installmentMonths),
          service_ids: consolidatedServices.map(s => s.service_id)
        } : null
      }, { silent: true }), 12000, t('patients.wizard.plan'));

      if (!plan || plan.error) {
        throw new Error(plan?.error || t('patients.wizard.planCreateFailed'));
      }

      plan.services = consolidatedServices;
      lastPlan = plan;
      allCreatedPlans.push(plan);
      const linkedContext = `Linked to Plan: ${plan.id}`;
      const paymentWrites = [];

      // 2. Debt and optional advance are independent writes.
      if (planFinalPrice > 0) {
        paymentWrites.push(base44.entities.Payment.create({
          patient_id: patientRecord.id,
          patient_name: patientRecord.full_name,
          doctor_id: patientForm.main_treatment_provider || '',
          type: 'Debt',
          category: displayCategory,
          amount: planFinalPrice,
          method: '—',
          date: today,
          notes: linkedContext,
        }, { silent: true }));
        totalDebt += planFinalPrice;
      }

      if (isInstallment && installmentAdvance > 0) {
        paymentWrites.push(base44.entities.Payment.create({
          patient_id: patientRecord.id,
          patient_name: patientRecord.full_name,
          doctor_id: patientForm.main_treatment_provider || '',
          type: 'Income',
          category: `${t('patients.wizard.downPayment')}: ${displayCategory}`,
          amount: installmentAdvance,
          method: 'Cash',
          date: today,
          notes: linkedContext,
        }, { silent: true }));
      }
      if (paymentWrites.length) await Promise.all(paymentWrites);

      // A new patient has no earlier payments, so the rows just written are the balance.
      if (totalDebt > 0 || installmentAdvance > 0) {
        const advance = isInstallment ? (installmentAdvance || 0) : 0;
        await base44.entities.Patient.update(patientRecord.id, {
          total_paid: advance,
          total_debt: Math.max(0, totalDebt - advance),
        }, { silent: true });
        toast.success(t('patients.wizard.planCreatedWithDebt', { amount: formatMoneyAmount(totalDebt) }));
      } else {
        toast.success(t('patients.wizard.planCreated'));
      }
      
      // Prepare complete plan data with all services
      const allServices = [];
      const allPlans = [];
      const implantEntries = [];
      
      teethList.forEach(tooth => {
        const toothSvcs = tooth ? (toothData[tooth]?.services || []) : [];
        const fdiNum = tooth ? idToFdi(tooth) : '';
        const planName = tooth && tooth !== 'general'
          ? `${patientRecord.full_name} — ${t('patients.fdiTooth', { number: tooth })}`
          : planForm.name || `${patientRecord.full_name} — ${t('patients.wizard.treatmentPlan')}`;
        
        allPlans.push({
          name: planName,
          tooth: tooth === 'general' ? t('patients.wizard.general') : tooth,
          services: toothSvcs
        });
        
        toothSvcs.forEach(s => {
          allServices.push({
            service_name: s.service_name,
            price: s.price,
            // i18n-allow: stored clinical status
            tooth: tooth === 'general' ? 'Umumiy' : tooth,
            tooth_number: tooth === 'general' ? '' : String(fdiNum || tooth || '')
          });

          // Check if this service is an implant service
          const sName = (s.service_name || s.name || '').toLowerCase();
          const sCat = (s.category || '').toLowerCase();
          if (sName.includes('implant') || sCat.includes('implant')) {
            implantEntries.push({
              toothNumber: fdiNum || (tooth === 'general' ? '' : tooth),
              service: s
            });
          }
        });
      });

      jawRows.forEach((row) => {
        allServices.push({
          service_name: row.service_name,
          price: row.price,
          tooth: row.tooth_number, tooth_number: row.tooth_number,
        });
      });

      // Avtomatik ravishda Implant bo'limida kiritish kutilayotgan yozuvlarni yaratish
      if (implantEntries.length > 0) {
        const implantResults = await Promise.all(implantEntries.map((entry) => base44.entities.Implant.create({
          patient_id: patientRecord.id,
          patient_name: patientRecord.full_name,
          patient_phone: patientRecord.phone || '',
          doctor: selectedDoc?.name || selectedDoc?.full_name || '',
          doctor_id: patientForm.main_treatment_provider || '',
          tooth_numbers: entry.toothNumber ? [entry.toothNumber] : [],
          tooth_number: entry.toothNumber || '',
          // i18n-allow: stored clinical status
          service_name: entry.service.service_name || entry.service.name || "Implantat o'rnatish",
          price: entry.service.price || 4000000,
          narxi: entry.service.price || 4000000,
          lifecycle_status: 'planned',
          placement_date: today.split('T')[0],
          incomplete_data: true,
          needs_fill: true,
          created_at: today,
          // i18n-allow: stored clinical status
          notes: "Yangi bemor rejasi orqali yaratilgan — texnik ma'lumotlar kiritilishi kutilmoqda",
        }, { silent: true }).then(() => true).catch((impErr) => {
          console.error('Failed to create linked implant in NewPatientFlow:', impErr);
          return false;
        })));
        if (implantResults.some((ok) => !ok)) {
          toast.warning(t('patients.wizard.implantRecordFailed'));
        }
      }
      
      const assignedDoctorName = selectedDoc?.name || selectedDoc?.full_name || lastPlan?.doctor_name || '';
      setCreatedPlan({ 
        ...lastPlan, 
        doctor_name: assignedDoctorName,
        doctor_id: patientForm.main_treatment_provider || lastPlan?.doctor_id || '',
        total_price: totalDebt, 
        _count: teethList.length,
        services: allServices,
        allPlans: allPlans,
        allPlansObjects: allCreatedPlans, // Store real DB objects
        allToothData: { ...toothData }
      });

      // Agar implant tanlangan bo'lsa - maxsus taklif oynasi chiqadi
      if (implantEntries.length > 0) {
        setImplantPrompt({
          open: true,
          patientName: patientRecord.full_name,
          teeth: teethNumbersUsed.join(', ') || '—',
          count: implantEntries.length
        });
      } else {
        setStep(4);
      }
      onSaved?.();
    } catch (error) {
      console.error('[NewPatientFlow] ' + t('patients.wizard.saveError') + ':', error);
      const message = userFacingWriteError(error, t('common.saveFailedRetry'));
      setSavingError(message);
      if (!error?.notified) {
        toast.error(message);
      }
    } finally {
      setSaving(false);
      planSaveLockRef.current.release();
    }
  }, [
    planForm, toothData, createdPatient, persistPatient, onSaved,
    isInstallment, installmentMonths, installmentAdvance, 
    installmentStartDate, installmentDay, installmentServiceKeys, installmentTotal, allSelectedServices,
    discountPercent, t
  ]);

  /**
   * Download receipt as image (Mobile Friendly)
   */
  const handleDownloadImage = useCallback(async () => {
    try {
      toast.info(t('patients.wizard.receiptPreparing'), { id: "img-download" });
      const element = document.getElementById('new-patient-receipt');
      if (!element) {
        toast.error(t('common.errorSave'), { id: 'img-download' });
        return;
      }
      const href = await captureInvoicePng(element);
      const link = document.createElement('a');
      link.download = `${t('patients.wizard.downloadReceiptPrefix')}_${createdPatient?.full_name?.replace(/\s+/g, '_') || t('patients.wizard.patient')}.png`;
      link.href = href;
      link.click();
      toast.success(t('common.success'), { id: "img-download" });
    } catch (e) {
      console.error(e);
      toast.error(t('common.errorSave'), { id: "img-download" });
    }
  }, [createdPatient, t]);

  /**
   * Skip plan creation
   */
  const handleSkipPlan = useCallback(() => {
    setStep(4);
    onSaved();
  }, [onSaved]);

  /**
   * Close dialog with confirmation if dirty
   */
  const handleClose = useCallback((next) => {
    if (handleClose.lock) return;
    handleClose.lock = true;
    try {
      if (next === true) return;
      const dirty = wizardCloseNeedsConfirm({
        saved: Boolean(createdPatient?.id),
        step,
        fullName: patientForm.full_name || `${patientForm.last_name || ''} ${patientForm.first_name || ''}`,
        phone: patientForm.phone,
        address: patientForm.address,
      });
      if (dirty && !confirm(t('patients.wizard.closeConfirm'))) {
        return;
      }
      setStep(1);
      onClose();
    } finally {
      setTimeout(() => { handleClose.lock = false; }, 0);
    }
  }, [onClose, step, patientForm.full_name, patientForm.first_name, patientForm.last_name, patientForm.phone, patientForm.address, createdPatient?.id, t]);

  const handleApplyDiscount = useCallback(async (val, mode = 'pct') => {
    try {
      if (!createdPatient) return;
      
      const originalTotal = createdPlan?.total_price || grandTotal || 0;
      let discountAmount = 0;
      let label = "";
      
      if (mode === 'pct') {
        setDiscountPercent(val);
        discountAmount = (originalTotal * val) / 100;
        label = val === 0 ? t('patients.wizard.noDiscount') : t('patients.wizard.discountPercentLabel', { val });
      } else {
        // Use a unique number to identify custom amount in UI
        setDiscountPercent(-1); 
        discountAmount = val;
        label = t('patients.wizard.discountAmountLabel', { val: val.toLocaleString() });
      }
      setAppliedDiscountAmount(discountAmount);
      
      if (discountPaymentId) {
        if (val === 0 && mode === 'pct') {
          await base44.entities.Payment.delete(discountPaymentId);
          setDiscountPaymentId(null);
        } else {
          await base44.entities.Payment.update(discountPaymentId, {
            amount: -discountAmount,
            category: label,
            // i18n-allow: stored clinical status
            notes: `Avtomatik chegirma: ${label}`
          }, { silent: true });
        }
      } else if (discountAmount > 0) {
        const pay = await base44.entities.Payment.create({
          patient_id: createdPatient.id,
          patient_name: createdPatient.full_name,
          type: 'Discount',
          category: label,
          amount: -discountAmount,
          method: '—',
          date: new Date().toISOString(),
          // i18n-allow: stored clinical status
          notes: `Avtomatik chegirma: ${label}`
        }, { silent: true });
        if (pay && pay.id) {
          setDiscountPaymentId(pay.id);
        }
      }
      
      // TreatmentPlan yozuvlarini ham net summa bilan yangilaymiz
      const plansToUpdate = createdPlan?.allPlansObjects?.length
        ? createdPlan.allPlansObjects
        : (createdPlan?.id ? [createdPlan] : []);
      if (plansToUpdate.length > 0) {
        const planOriginals = plansToUpdate.map((plan) => {
          const currentTotal = Number(plan.total_price) || 0;
          const existingDiscount = Number(plan.discount_amount) || 0;
          return {
            ...plan,
            original_price: currentTotal + existingDiscount
          };
        });

        for (const plan of plansToUpdate) {
            const sourcePlan = planOriginals.find((p) => p.id === plan.id) || plan;
            const planOriginalPrice = Number(sourcePlan.original_price) || 0;
            if (planOriginalPrice <= 0) continue;
            
            // Distribute discount proportionally
            let planDiscountAmt = 0;
            if (mode === 'pct') {
                planDiscountAmt = (planOriginalPrice * val) / 100;
            } else {
                // If it's a fixed amount, distribute it based on weight
                const totalOriginal = planOriginals.reduce((s, p) => s + (Number(p.original_price) || 0), 0);
                planDiscountAmt = totalOriginal > 0 ? (planOriginalPrice / totalOriginal) * val : 0;
            }
            
            const roundedDiscountAmt = Math.max(0, Math.round(planDiscountAmt));
            const planDiscountPct = mode === 'pct' ? val : (planOriginalPrice > 0 ? Math.round((roundedDiscountAmt / planOriginalPrice) * 100) : 0);
            const discountedPlanTotal = Math.max(0, Math.round(planOriginalPrice - roundedDiscountAmt));

            await base44.entities.TreatmentPlan.update(plan.id, {
                total_price: discountedPlanTotal,
                discount_amount: roundedDiscountAmt,
                discount_percent: planDiscountPct
            }, { silent: true });
        }

        setCreatedPlan(prev => {
          if (!prev) return prev;

          const updatedPlanObjects = (prev.allPlansObjects || []).map((plan) => {
            const existingDiscount = Number(plan.discount_amount) || 0;
            const originalPrice = (Number(plan.total_price) || 0) + existingDiscount;

            let distributedDiscount = 0;
            if (mode === 'pct') {
              distributedDiscount = (originalPrice * val) / 100;
            } else {
              const totalOriginal = (prev.allPlansObjects || []).reduce((sum, p) => {
                const pExistingDiscount = Number(p.discount_amount) || 0;
                return sum + ((Number(p.total_price) || 0) + pExistingDiscount);
              }, 0);
              distributedDiscount = totalOriginal > 0 ? (originalPrice / totalOriginal) * val : 0;
            }

            const roundedDiscount = Math.max(0, Math.round(distributedDiscount));

            return {
              ...plan,
              total_price: Math.max(0, Math.round(originalPrice - roundedDiscount)),
              discount_amount: roundedDiscount,
              discount_percent: mode === 'pct' ? val : (originalPrice > 0 ? Math.round((roundedDiscount / originalPrice) * 100) : 0)
            };
          });

          return {
            ...prev,
            allPlansObjects: updatedPlanObjects
          };
        });
      }
      
      const allPays = await base44.entities.Payment.filter(
        { patient_id: createdPatient.id }, 
        '-date', 
        500
      );
      const paid = allPays.filter(p => p.type?.toLowerCase() === 'income').reduce((s, p) => s + (p.amount || 0), 0);
      const debt = allPays.filter(p => p.type?.toLowerCase() === 'debt').reduce((s, p) => s + (p.amount || 0), 0);
      const refund = allPays.filter(p => p.type?.toLowerCase() === 'refund').reduce((s, p) => s + (p.amount || 0), 0);
      const discount = allPays.filter(p => p.type?.toLowerCase() === 'discount').reduce((s, p) => s + (p.amount || 0), 0);
      
      await base44.entities.Patient.update(createdPatient.id, {
        total_paid: paid, 
        total_debt: Math.max(0, debt + discount - paid - refund),
      }, { silent: true });
      
      if (onSaved) onSaved();
      
      toast.success(val === 0 && mode === 'pct' ? t('patients.wizard.discountRemoved') : t('patients.wizard.discountApplied', { label }), isPhone ? { duration: 2500 } : undefined);
    } catch (error) {
      console.error('Discount update failed:', error);
      toast.error(t('patients.wizard.discountError'));
    }
  }, [createdPatient, createdPlan, grandTotal, discountPaymentId, onSaved]);

  const goToStep = (target) => {
    if (target === step || (target === 3 && step === 4)) return;
    if (target === 3 && !createdPatient?.id) return;
    if (target < step) {
      setStep(target);
      return;
    }
    if (target > 1 && !createdPatient?.id && !validatePatientFields()) return;
    setStep(target);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className={cn(
          "new-patient-dialog dialog-shell-fluid !flex !flex-col !p-0 !gap-0 overflow-hidden border-0 shadow-2xl",
          "app-modal-fullscreen max-md:!fixed max-md:!inset-0 max-md:!left-0 max-md:!top-0 max-md:!h-[var(--app-vvh,100lvh)] max-md:!max-h-[var(--app-vvh,100lvh)] max-md:!w-screen max-md:!max-w-none max-md:!translate-x-0 max-md:!translate-y-0 max-md:!rounded-none",
          "md:!left-1/2 md:!top-1/2 md:!-translate-x-1/2 md:!-translate-y-1/2 md:w-[min(1120px,94vw)] md:max-w-[1120px] md:rounded-[2rem]",
          "md:!h-[min(900px,calc(100dvh-32px))] md:!max-h-[calc(100dvh-32px)] md:!min-h-0"
        )}
        data-new-patient-shell={step === 2 ? "reja-notebook-fluid-v1" : "default"}
        data-testid={walkIn ? 'tezkor-modal' : 'new-patient-flow'}
        data-walk-in={walkIn ? '1' : '0'}
        onPointerDownOutside={(e) => { e.preventDefault(); }}
        onFocusOutside={(e) => { if (receiptOpen) e.preventDefault(); }}
        onInteractOutside={(e) => { e.preventDefault(); }}
        onEscapeKeyDown={(e) => {
          if (!receiptOpen) return;
          e.preventDefault();
          setReceiptOpen(false);
        }}
      >

         {/* Header. Short laptops fold the stepper into this bar. */}
         <div className="wizard-header bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 px-4 pb-0 flex items-center justify-between gap-3 shrink-0 rounded-t-[2rem] sm:rounded-t-[2.5rem] text-white no-print" style={{ paddingTop: 'calc(max(20px, var(--app-safe-top)) + 8px)' }}>
            <div className="wizard-header-brand flex items-center gap-3 pb-4 min-w-0">
              {step > 1 ? (
                <button 
                  onClick={() => {
                    if (step > 1 && step < 4) setStep(step - 1);
                    else if (step === 4) setStep(2);
                    else handleClose();
                  }}
                  className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center backdrop-blur-sm transition-all active:scale-95 border-none cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5 stroke-[2.5]" />
                </button>
              ) : (
                <div className={cn("w-10 h-10 bg-white/20 flex items-center justify-center text-white backdrop-blur-sm shadow-sm shrink-0", isPhone ? "rounded-full w-11 h-11" : "rounded-xl")}>
                  {isPhone ? <UserPlus className="w-5 h-5" /> : <User className="w-5 h-5 stroke-[2.5]" />}
                </div>
              )}
              <div className="min-w-0">
                <DialogTitle className={cn("text-base font-black text-white tracking-tight truncate", isPhone && step === 1 ? "text-[18px] font-bold normal-case" : "uppercase")}>
                  {isPhone && step === 1 ? t('patients.addNew') : t('patients.addNew')}
                </DialogTitle>
                <DialogDescription className={cn("wizard-subtitle text-white/80 mt-0.5", isPhone && step === 1 ? "text-[12.5px] font-medium" : "text-[9px] font-bold uppercase tracking-widest")}>{t('patients.wizard.registrationTitle')}</DialogDescription>
              </div>
            </div>
            {!walkIn && <div className="wizard-stepper-inline items-center justify-center gap-0 shrink-0">
              {STEPS.map((s, i) => {
                const Icon = s.icon;
                const done = step > s.id || (step === 4 && s.id === 3);
                const active = step === s.id || (step === 4 && s.id === 3);
                return (
                  <div key={s.id} className="flex items-center">
                    <button
                      type="button"
                      onClick={() => goToStep(s.id)}
                      disabled={s.id === 3 && !createdPatient?.id}
                      className={cn(
                        "flex items-center gap-1.5 bg-transparent border-none px-1.5",
                        s.id === 3 && !createdPatient?.id ? "cursor-not-allowed opacity-50" : "cursor-pointer"
                      )}
                    >
                      <span className={cn(
                        "w-6 h-6 rounded-full flex items-center justify-center border",
                        done || active ? "bg-white text-emerald-600 border-white" : "bg-white/15 text-white/80 border-white/30"
                      )}>
                        {done && !active ? <Check className="w-3 h-3 stroke-[3px]" /> : <Icon className="w-3 h-3" />}
                      </span>
                      <span className={cn("text-[10px] font-black uppercase tracking-wide", active || done ? "text-white" : "text-white/70")}>
                        {t(s.label)}
                      </span>
                    </button>
                    {i < STEPS.length - 1 && <span className={cn("w-4 h-px", step > s.id ? "bg-white" : "bg-white/35")} />}
                  </div>
                );
              })}
            </div>}
            <button 
              onClick={handleClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center backdrop-blur-sm transition-all active:scale-95 border-none cursor-pointer shrink-0"
            >
              <X className="w-4.5 h-4.5" />
            </button>
         </div>

         {/* Stepper — full row on taller screens and phones */}
         {!walkIn && <div className="wizard-stepper-full bg-white border-b border-slate-100 px-4 py-3.5 shrink-0 z-10 shadow-sm no-print">
           <div className="flex items-center justify-center gap-0">
             {STEPS.map((s, i) => {
               const Icon = s.icon;
               const done = step > s.id || (step === 4 && s.id === 3);
               const active = step === s.id || (step === 4 && s.id === 3);
               return (
                 <div key={s.id} className="flex items-center">
                   <button
                     type="button"
                     onClick={() => goToStep(s.id)}
                     disabled={s.id === 3 && !createdPatient?.id}
                     aria-disabled={s.id === 3 && !createdPatient?.id}
                     title={s.id === 3 && !createdPatient?.id ? t('patients.wizard.saveFirst') : undefined}
                     className={cn(
                       "flex flex-col items-center gap-1 min-w-[60px] bg-transparent border-none",
                       s.id === 3 && !createdPatient?.id ? "cursor-not-allowed opacity-50" : "cursor-pointer"
                     )}
                   >
                     <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center border-2 transition-all duration-300
                       ${done ? 'bg-emerald-500 border-emerald-500 text-white shadow-lg shadow-emerald-100' :
                         active ? 'bg-emerald-500 border-emerald-500 text-white shadow-lg shadow-emerald-100' :
                         isPhone ? 'bg-white border-slate-300 text-slate-500' : 'bg-slate-100 border-slate-200 text-slate-400'}`}>
                       {done && !active ? <Check className="w-4 h-4 stroke-[3px]" /> : isPhone ? (s.id === 3 && step === 4 ? <Check className="w-4 h-4 stroke-[3px]" /> : <span className="text-[13px] font-bold">{s.id}</span>) : <Icon className="w-3.5 h-3.5 sm:w-5 sm:h-5" />}
                     </div>
                     <span className={`${isPhone && step === 1 ? 'text-[12px] font-semibold' : 'text-[9px] sm:text-[11px] font-bold uppercase tracking-wider'} ${active || done ? 'text-emerald-600' : 'text-slate-400'}`}>
                       {t(s.label)}
                     </span>
                   </button>
                   {i < STEPS.length - 1 && (
                     <div className={`h-[2px] w-12 sm:w-20 mx-[-4px] mb-5 rounded transition-colors duration-300 ${step > s.id ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                   )}
                 </div>
               );
             })}
           </div>
         </div>}

        <div className="flex-1 min-h-0 overflow-hidden bg-white sm:bg-slate-50/50 flex flex-col">

          {step === 1 && isPhone && (
            <div className="flex flex-col h-full min-h-0 bg-[#f4f7f9]" data-wizard-mobile="step1">
              <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 overflow-x-hidden">
                <section className="bg-white rounded-[20px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <h3 className="text-[16px] font-bold text-[#0f1f4b]">{t('patients.wizard.basicInfo')}</h3>
                      <p className="text-[11.5px] text-slate-500">{t('patients.wizard.basicInfoHint')}</p>
                    </div>
                    <label className="relative w-[84px] h-[84px] -mt-1 rounded-full border-2 border-dashed border-emerald-300 bg-emerald-50/60 flex flex-col items-center justify-center text-emerald-600 cursor-pointer shrink-0 overflow-hidden">
                      {patientForm.photo_url
                        ? <img src={patientForm.photo_url} alt="" className="absolute inset-0 w-full h-full object-cover" />
                        : <><Camera className="w-5 h-5" /><span className="text-[9.5px] font-medium mt-1 text-emerald-700">{t('patientProfile.mobile.addPhoto')}</span></>}
                      <input type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />
                    </label>
                  </div>
                  <div className="space-y-3 -mt-4">
                    <div className="pr-[92px]" />
                    <WizField label={t('patients.wizard.lastName')} required icon={User}>
                      <input data-patient-last-name value={patientForm.last_name} onChange={e => { setStepErrors((prev) => ({ ...prev, last_name: '' })); setPatientForm({ ...patientForm, last_name: capitalizeAsYouType(e.target.value) }); }}
                        onBlur={e => setPatientForm(prev => ({ ...prev, last_name: capitalizeName(e.target.value) }))}
                        placeholder={t('patients.wizard.lastName')} className={cn('wiz-input', stepErrors.last_name && 'border-rose-400')} autoFocus />
                      {stepErrors.last_name ? <p className="mt-1 text-[11px] font-bold text-rose-600">{stepErrors.last_name}</p> : null}
                    </WizField>
                    <WizField label={t('patients.wizard.firstName')} required icon={User}>
                      <input data-patient-first-name value={patientForm.first_name} onChange={e => { setStepErrors((prev) => ({ ...prev, first_name: '' })); setPatientForm({ ...patientForm, first_name: capitalizeAsYouType(e.target.value) }); }}
                        onBlur={e => setPatientForm(prev => ({ ...prev, first_name: capitalizeName(e.target.value) }))}
                        placeholder={t('patients.wizard.firstName')} className={cn('wiz-input', stepErrors.first_name && 'border-rose-400')} />
                      {stepErrors.first_name ? <p className="mt-1 text-[11px] font-bold text-rose-600">{stepErrors.first_name}</p> : null}
                    </WizField>
                    <WizField label={t('common.phone')} required icon={Phone}>
                      <input data-patient-phone type="tel" inputMode="tel" value={patientForm.phone}
                        onChange={e => { setStepErrors((prev) => ({ ...prev, phone: '' })); setPatientForm({ ...patientForm, phone: readPhoneMaskChange(patientForm.phone, e) }); }}
                        placeholder="+998 (__) ___-__-__" maxLength={19} className={cn('wiz-input', stepErrors.phone && 'border-rose-400')} />
                      {stepErrors.phone ? <p className="mt-1 text-[11px] font-bold text-rose-600">{stepErrors.phone}</p> : null}
                    </WizField>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div data-patient-gender>
                        <p className="wiz-label">{t('patients.gender')} <span className="text-red-500">*</span></p>
                        <div className="grid grid-cols-2 gap-1.5">
                          {[['male', t('patients.male'), '♂'], ['female', t('patients.female'), '♀']].map(([g, label, sym]) => {
                            const on = normalizePatientGender(patientForm.gender) === g;
                            return (
                              <button key={g} type="button" onClick={() => { setStepErrors((prev) => ({ ...prev, gender: '' })); setPatientForm({ ...patientForm, gender: g }); }}
                                className={cn('h-11 rounded-xl border text-[13px] font-semibold inline-flex items-center justify-center gap-1', on ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-600')}>
                                <span className="text-[16px] leading-none">{sym}</span>{label}
                              </button>
                            );
                          })}
                        </div>
                        {stepErrors.gender ? <p className="mt-1 text-[11px] font-bold text-rose-600">{stepErrors.gender}</p> : null}
                      </div>
                      <div className="min-w-0">
                        <p className="wiz-label">{t('patients.birthDate')}</p>
                        <ClinicDateField
                          id="new_patient_birth_date"
                          value={(patientForm.birth_year && patientForm.birth_month && patientForm.birth_day)
                            ? `${patientForm.birth_year}-${String(patientForm.birth_month).padStart(2, '0')}-${String(patientForm.birth_day).padStart(2, '0')}`
                            : ''}
                          onChange={(e) => {
                            const match = String(e?.target?.value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
                            setPatientForm((prev) => ({ ...prev, birth_year: match ? match[1] : '', birth_month: match ? String(Number(match[2])) : '', birth_day: match ? String(Number(match[3])) : '' }));
                          }}
                        />
                      </div>
                    </div>
                    <div data-patient-doctor-field>
                      <p className="wiz-label">{t('common.doctor')} <span className="text-red-500">*</span></p>
                      <Select value={patientForm.main_treatment_provider} onValueChange={v => { setPatientForm({ ...patientForm, main_treatment_provider: v }); setDoctorError(''); }}>
                        <SelectTrigger aria-invalid={doctorError ? true : undefined} className={cn('h-12 rounded-xl text-[14px] w-full bg-white pl-3', doctorError ? 'border-rose-400' : 'border-slate-200')}>
                          <SelectValue placeholder={t('common.select')} />
                        </SelectTrigger>
                        <SelectContent position="popper" side="bottom" className="z-[220] max-h-60 overflow-y-auto" data-patient-doctor-select>
                          {doctors.map(d => (
                            <SelectItem key={d.id || d.name || d.full_name} value={String(d.id || d.name || d.full_name)}>{clinicianDisplayName(d) || d.username}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {doctorError && <p role="alert" data-patient-doctor-error className="mt-1 text-[11px] font-bold text-rose-600">{doctorError}</p>}
                    </div>
                  </div>
                </section>

                <section className="bg-white rounded-[20px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-4 space-y-3">
                  <div>
                    <h3 className="text-[16px] font-bold text-[#0f1f4b] flex items-center gap-1.5">{t('patients.wizard.importantInfo')} <span className="w-4 h-4 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold flex items-center justify-center">i</span></h3>
                    <p className="text-[11.5px] text-slate-500">{t('patients.wizard.importantInfoHint')}</p>
                  </div>
                  <WizField icon={patientForm.important_info ? AlertTriangle : FileText} iconClass={patientForm.important_info ? 'text-rose-500' : ''}>
                    <input value={patientForm.important_info} onChange={e => setPatientForm({ ...patientForm, important_info: e.target.value })}
                      placeholder={t('patients.importantInfoPlaceholder')}
                      className={cn('wiz-input', patientForm.important_info && 'text-rose-700 font-medium')} />
                  </WizField>
                  <AllergyChips value={patientForm.important_info} onChange={(next) => setPatientForm((prev) => ({ ...prev, important_info: next }))} />
                  <div>
                    <p className="wiz-label flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" />{t('common.note')}</p>
                    <textarea value={patientForm.comment} onChange={e => setPatientForm({ ...patientForm, comment: e.target.value })}
                      placeholder={t('patients.wizard.notesPlaceholder')}
                      className="w-full min-h-[76px] p-3 rounded-xl text-[14px] border border-slate-200 focus:border-emerald-400 outline-none resize-y" />
                  </div>
                </section>

                <details className="bg-white rounded-[20px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-4 group" data-testid="wizard-extra-fields">
                  <summary className="list-none flex items-center justify-between cursor-pointer">
                    <span className="text-[14px] font-bold text-[#0f1f4b]">{t('patients.wizard.extraInfo')}</span>
                    <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="space-y-3 mt-3">
                    <WizField label={t('patients.wizard.registrationDate')} required icon={Calendar}>
                      <ClinicDateField
                        id="new_patient_registration_date"
                        value={patientForm.registration_date}
                        onChange={e => setPatientForm({ ...patientForm, registration_date: e.target.value })}
                        className="wiz-input h-12 rounded-xl"
                      />
                    </WizField>
                    <WizField label={t('patients.wizard.phone2')} icon={Phone}>
                      <input type="tel" inputMode="tel" value={patientForm.phone_secondary} onChange={e => setPatientForm({ ...patientForm, phone_secondary: readPhoneMaskChange(patientForm.phone_secondary, e) })} placeholder="+998 (__) ___-__-__" maxLength={19} className="wiz-input" />
                    </WizField>
                    <WizField label={t('common.address')}>
                      <input value={patientForm.address} onChange={e => setPatientForm({ ...patientForm, address: e.target.value })} placeholder={t('patients.addressPlaceholder')} className="wiz-input !pl-3" />
                    </WizField>
                    <div>
                      <p className="wiz-label">{t('patients.sourceLabel')}</p>
                      <Select value={patientForm.contact} onValueChange={v => setPatientForm({ ...patientForm, contact: v })}>
                        <SelectTrigger className="h-12 rounded-xl border-slate-200 text-[14px] w-full"><SelectValue placeholder={t('common.select')} /></SelectTrigger>
                        <SelectContent position="popper" className="z-[110]">
                          {WIZARD_SOURCES.map(s => (<SelectItem key={s.value} value={s.value}>{t(`patients.sources.${s.labelKey}`)}</SelectItem>))}
                        </SelectContent>
                      </Select>
                    </div>
                    <WizField label={t('patients.wizard.cardNumber')}>
                      <input value={patientForm.card_number} onChange={e => setPatientForm({ ...patientForm, card_number: e.target.value })} placeholder={t('patients.wizard.cardNumberPlaceholder')} className="wiz-input !pl-3" />
                    </WizField>
                  </div>
                </details>
                {walkIn && (
                  <section className="bg-white rounded-[20px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-4">
                    <WalkInIntakeSections
                      compact
                      services={services}
                      serviceName={walkInServiceName}
                      onServiceNameChange={changeWalkInServiceName}
                      amountRaw={walkInAmountRaw}
                      onAmountRawChange={setWalkInAmountRaw}
                      method={walkInMethod}
                      onMethodChange={setWalkInMethod}
                      onPickService={pickWalkInService}
                    />
                  </section>
                )}
              </div>

              <div className="shrink-0 bg-white border-t border-slate-100 px-3 pt-3 space-y-2" style={{ paddingBottom: 'calc(12px + var(--app-safe-bottom))' }}>
                <WizardSaveError message={savingError} onRetry={handleSavePatient} prefix={t('patients.wizard.saveError')} />
                <div className="grid grid-cols-[0.8fr_1.2fr] gap-2.5">
                  <button type="button" onClick={handleClose} className="h-12 rounded-xl bg-slate-100 text-slate-800 text-[14px] font-semibold inline-flex items-center justify-center gap-2">
                    <ChevronLeft className="w-4 h-4" />{t('common.cancel')}
                  </button>
                  <button type="button" onClick={handleSavePatient} disabled={saving} data-testid="wizard-step1-next"
                    className="h-12 rounded-xl text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-emerald-700 disabled:opacity-50">
                    {saving ? t('common.saving') : walkIn ? <>{t('common.save')} <Check className="w-4 h-4" /></> : <>{t('patients.wizard.nextStep')} <ArrowRight className="w-4 h-4" /></>}
                  </button>
                </div>
              </div>
            </div>
          )}
          {/* STEP 1: Patient */}
          {step === 1 && !isPhone && (
            <div className="flex flex-col h-full min-h-0 bg-white">

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 max-w-5xl mx-auto w-full max-md:overflow-x-hidden">

                {/* Top Section: Photo + Name fields side by side */}
                <div className="flex gap-4 mb-4">
                  {/* Photo - compact */}
                  <div className="flex-shrink-0">
                    <div className="relative w-20 h-20 sm:w-24 sm:h-24 bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden group shadow-inner flex items-center justify-center">
                      {patientForm.photo_url ? (
                        <img src={patientForm.photo_url} alt={t('patients.wizard.patient')} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-300">
                          <svg className="w-12 h-12" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M24 20.993V24H0v-2.996A14.977 14.977 0 0112.004 15c4.904 0 9.26 2.354 11.996 5.993zM16.002 8.999a4 4 0 11-8 0 4 4 0 018 0z" />
                          </svg>
                        </div>
                      )}
                      <label className="absolute inset-0 flex items-center justify-center bg-black/0 hover:bg-black/20 transition-all cursor-pointer group-hover:opacity-100 opacity-0">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                        <input type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />
                      </label>
                      {patientForm.photo_url && (
                        <button type="button" onClick={() => setPatientForm(prev => ({ ...prev, photo_url: '' }))}
                          className="absolute top-1 right-1 w-5 h-5 bg-white/90 text-rose-500 rounded-full flex items-center justify-center border border-slate-100">
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <p className="text-[9px] font-bold text-slate-400 text-center mt-1 uppercase tracking-wider">{t('patients.wizard.photo')}</p>
                  </div>

                  {/* Name fields right of photo */}
                  <div className="flex-1 grid grid-cols-1 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">{t('patients.wizard.lastName')} <span className="text-red-500">*</span></label>
                      <Input value={patientForm.last_name} onChange={e => setPatientForm({ ...patientForm, last_name: capitalizeAsYouType(e.target.value) })}
                        onBlur={e => setPatientForm(prev => ({ ...prev, last_name: capitalizeName(e.target.value) }))}
                        placeholder={t('patients.wizard.lastName')} className="h-9 rounded-lg text-sm border-slate-200 focus:border-slate-400 focus:ring-0 w-full" autoFocus />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">{t('patients.wizard.firstName')} <span className="text-red-500">*</span></label>
                      <Input value={patientForm.first_name} onChange={e => setPatientForm({ ...patientForm, first_name: capitalizeAsYouType(e.target.value) })}
                        onBlur={e => setPatientForm(prev => ({ ...prev, first_name: capitalizeName(e.target.value) }))}
                        placeholder={t('patients.wizard.firstName')} className="h-9 rounded-lg text-sm border-slate-200 focus:border-slate-400 focus:ring-0 w-full" />
                    </div>
                  </div>
                </div>

                {/* Main 2-column compact grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">

                  {/* Phone */}
                  <div className="order-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">{t('common.phone')} <span className="text-red-500">*</span></label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Phone className="w-4 h-4" /></span>
                      <Input type="tel" inputMode="tel" value={patientForm.phone}
                        onChange={e => setPatientForm({ ...patientForm, phone: readPhoneMaskChange(patientForm.phone, e) })}
                        placeholder="+998 (__) ___-__-__" maxLength={19}
                        className="h-9 rounded-lg text-sm border-slate-200 focus:border-slate-400 focus:ring-0 pl-10 w-full" />
                    </div>
                  </div>

                  {/* Phone 2 */}
                  <div className="order-8">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">{t('patients.wizard.phone2')}</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Phone className="w-4 h-4" /></span>
                      <Input type="tel" inputMode="tel" value={patientForm.phone_secondary}
                        onChange={e => setPatientForm({ ...patientForm, phone_secondary: readPhoneMaskChange(patientForm.phone_secondary, e) })}
                        placeholder="+998 (__) ___-__-__" maxLength={19}
                        className="h-9 rounded-lg text-sm border-slate-200 focus:border-slate-400 focus:ring-0 pl-10 w-full" />
                    </div>
                  </div>


                  {/* Gender */}
                  <div className="order-6">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">{t('patients.gender')}</label>
                    <div className="flex items-center gap-4 h-9">
                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input type="radio" name="gender" value="male" checked={normalizePatientGender(patientForm.gender) === 'male'}
                          onChange={() => setPatientForm({ ...patientForm, gender: 'male' })}
                          className="w-4 h-4 text-emerald-600 border-slate-300 focus:ring-0" />
                        <span className="text-sm font-medium text-slate-700">{t('patients.male')}</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input type="radio" name="gender" value="female" checked={normalizePatientGender(patientForm.gender) === 'female'}
                          onChange={() => setPatientForm({ ...patientForm, gender: 'female' })}
                          className="w-4 h-4 text-emerald-600 border-slate-300 focus:ring-0" />
                        <span className="text-sm font-medium text-slate-700">{t('patients.female')}</span>
                      </label>
                    </div>
                  </div>

                  {/* Date of birth */}
                  <div className="order-7">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">{t('patients.birthDate')}</label>
                    <ClinicDateField
                      id="new_patient_birth_date"
                      value={(patientForm.birth_year && patientForm.birth_month && patientForm.birth_day)
                        ? `${patientForm.birth_year}-${String(patientForm.birth_month).padStart(2, '0')}-${String(patientForm.birth_day).padStart(2, '0')}`
                        : ''}
                      onChange={(e) => {
                        const match = String(e?.target?.value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
                        setPatientForm((prev) => ({
                          ...prev,
                          birth_year: match ? match[1] : '',
                          birth_month: match ? String(Number(match[2])) : '',
                          birth_day: match ? String(Number(match[3])) : '',
                        }));
                      }}
                    />
                  </div>


                  {/* Address - full width */}
                  <div className="md:col-span-2 order-9">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">{t('common.address')}</label>
                    <Input value={patientForm.address} onChange={e => setPatientForm({ ...patientForm, address: e.target.value })}
                      placeholder={t('patients.addressPlaceholder')}
                      className="h-9 rounded-lg text-sm border-slate-200 focus:border-slate-400 focus:ring-0 w-full" />
                  </div>

                  {/* Contact/Source */}
                  <div className="order-10">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">{t('patients.sourceLabel')}</label>
                    <Select value={patientForm.contact} onValueChange={v => setPatientForm({ ...patientForm, contact: v })}>
                      <SelectTrigger className="h-9 rounded-lg border-slate-200 text-sm w-full"><SelectValue placeholder={t('common.select')} /></SelectTrigger>
                      <SelectContent position="popper" className="z-[110]">
                        {WIZARD_SOURCES.map(s => (
                          <SelectItem key={s.value} value={s.value}>{t(`patients.sources.${s.labelKey}`)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Main treatment provider — required to create a patient */}
                  <div className="order-2" data-patient-doctor-field>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                      {t('common.doctor')} <span className="text-red-500 font-bold">*</span>
                    </label>
                    <Select
                      value={patientForm.main_treatment_provider}
                      onValueChange={v => {
                        setPatientForm({ ...patientForm, main_treatment_provider: v });
                        setDoctorError('');
                      }}
                    >
                      <SelectTrigger
                        aria-invalid={doctorError ? true : undefined}
                        className={`h-9 rounded-lg text-sm w-full font-medium ${doctorError ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200'}`}
                      >
                        <SelectValue placeholder={t('common.select')} />
                      </SelectTrigger>
                      <SelectContent position="popper" side="bottom" className="z-[220] max-h-60 overflow-y-auto" data-patient-doctor-select>
                        {doctors.map(d => (
                          <SelectItem key={d.id || d.name || d.full_name} value={String(d.id || d.name || d.full_name)}>
                            {clinicianDisplayName(d) || d.username}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {doctorError && (
                      <p role="alert" data-patient-doctor-error className="mt-1 text-[11px] font-bold text-rose-600">
                        {doctorError}
                      </p>
                    )}
                  </div>

                  {/* Card number */}
                  <div className="order-11">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">{t('patients.wizard.cardNumber')}</label>
                    <Input value={patientForm.card_number} onChange={e => setPatientForm({ ...patientForm, card_number: e.target.value })}
                      placeholder={t('patients.wizard.cardNumberPlaceholder')}
                      className="h-9 rounded-lg text-sm border-slate-200 focus:border-slate-400 focus:ring-0 w-full" />
                  </div>

                  {/* Registration date */}
                  <div className="order-3">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">{t('patients.wizard.registrationDate')} <span className="text-red-500">*</span></label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Calendar className="w-4 h-4" /></span>
                      <ClinicDateField
                        id="new_patient_registration_date"
                        value={patientForm.registration_date}
                        onChange={e => setPatientForm({ ...patientForm, registration_date: e.target.value })}
                        className="h-9 rounded-lg text-sm border-slate-200 focus:border-slate-400 focus:ring-0 pl-10 w-full font-medium"
                      />
                    </div>
                  </div>

                  {/* Important info - full width */}
                  <div className="md:col-span-1 order-4">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                      {t('patients.importantInfo')}
                      <span className="text-[9px] bg-slate-100 text-slate-500 rounded-full w-4 h-4 flex items-center justify-center cursor-help font-bold" title={t('patients.importantInfoPlaceholder')}>i</span>
                    </label>
                    <div className="relative">
                      {patientForm.important_info ? (
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-rose-500"><AlertTriangle className="w-4 h-4" /></span>
                      ) : null}
                      <Input value={patientForm.important_info} onChange={e => setPatientForm({ ...patientForm, important_info: e.target.value })}
                        placeholder={t('patients.importantInfoPlaceholder')}
                        className={cn(
                          'h-9 rounded-lg text-sm border-slate-200 focus:border-slate-400 focus:ring-0 w-full placeholder:text-slate-400 placeholder:italic placeholder:font-normal',
                          patientForm.important_info ? 'pl-10 text-rose-700 font-medium' : 'text-slate-800'
                        )} />
                    </div>
                    <AllergyChips
                      value={patientForm.important_info}
                      onChange={(next) => setPatientForm((prev) => ({ ...prev, important_info: next }))}
                    />
                  </div>


                  {/* Comment - full width */}
                  <div className="md:col-span-2 order-5">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 block">{t('common.note')}</label>
                    <textarea value={patientForm.comment} onChange={e => setPatientForm({ ...patientForm, comment: e.target.value })}
                      placeholder={t('common.details')}
                      className="w-full min-h-[60px] p-2.5 rounded-lg text-sm border border-slate-200 focus:border-slate-400 outline-none transition-all resize-y" />
                  </div>

                </div>
                {walkIn && (
                  <div className="mt-4">
                    <WalkInIntakeSections
                      services={services}
                      serviceName={walkInServiceName}
                      onServiceNameChange={changeWalkInServiceName}
                      amountRaw={walkInAmountRaw}
                      onAmountRawChange={setWalkInAmountRaw}
                      method={walkInMethod}
                      onMethodChange={setWalkInMethod}
                      onPickService={pickWalkInService}
                    />
                  </div>
                )}
              </div>


              
              {/* Cancel / Save actions (Matching color of screenshot) */}
              <div className="flex-shrink-0 flex flex-col gap-3 p-4 border-t bg-slate-50 z-30 shadow-[0_-4px_10px_rgba(0,0,0,0.03)] w-full max-md:sticky max-md:bottom-0" style={{ paddingBottom: 'calc(12px + var(--app-safe-bottom))' }}>
                <WizardSaveError
                  message={savingError}
                  onRetry={handleSavePatient}
                  prefix={t('patients.wizard.saveError')}
                  className="bg-rose-50 border border-rose-100 rounded-2xl p-3 text-xs font-bold text-rose-600 w-full shadow-inner"
                />
                <div className="flex justify-center gap-3 w-full">
                  <Button 
                    variant="outline" 
                    onClick={handleClose} 
                    className="h-10 px-8 rounded-lg font-bold border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 transition-all text-sm min-w-[120px]"
                  >
                    {t('common.cancel')}
                  </Button>
                  <Button
                    onClick={handleSavePatient}
                    disabled={saving}
                    className="bg-[#2ea44f] hover:bg-[#2c974b] text-white gap-2 h-10 px-8 rounded-lg font-bold shadow-md transition-all text-sm border-none flex items-center justify-center min-w-[120px]"
                  >
                    {saving ? (
                      t('common.saving')
                    ) : (
                      <>
                        <Check className="w-4.5 h-4.5 stroke-[3px]" />
                        {t('common.save')}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          )}

        {/* STEP 2: Treatment Plan */}
        {!walkIn && step === 2 && (() => {
            const UPPER_RIGHT = ADULT_UPPER_ROW.slice(0, 8).map(String);
            const UPPER_LEFT  = ADULT_UPPER_ROW.slice(8).map(String);
            const LOWER_LEFT  = ADULT_LOWER_ROW.slice(0, 8).map(String);
            const LOWER_RIGHT = ADULT_LOWER_ROW.slice(8).map(String);

            const upperRight = UPPER_RIGHT;
            const upperLeft  = UPPER_LEFT;
            const lowerRight = LOWER_RIGHT;
            const lowerLeft  = LOWER_LEFT;

            const getCategoryName = (cat) => {
              if (!cat) return "";
              const upper = cat.toUpperCase();
              // i18n-allow: stored clinical status
              if (upper.includes("TERAPIYA") || upper.includes("ENDO")) return t('patients.wizard.catTherapy');
              if (upper.includes("ORTOPEDIYA") || upper.includes("PROTEZ")) return t('patients.wizard.catOrtho');
              if (upper.includes("ESTETIK") || upper.includes("OQARTIRISH")) return t('patients.wizard.catAesthetic');
              if (upper.includes("XIRURG") || upper.includes("OLISH")) return t('patients.wizard.catSurgery');
              if (upper.includes("ORTODONT") || upper.includes("BREKET")) return t('patients.wizard.catOrthodontics');
              if (upper.includes("IMPLANT")) return t('patients.wizard.catImplant');
              return cat;
            };
            const availableCategories = ["terapiya", "ortopediya", "estetika", "xirurgiya", "ortodontiya", "implantatsiya"];

            const wizardTintKind = (internalId) => {
              const kinds = (toothData[internalId]?.services || []).map((sv) => crownTintKind(sv.name || sv.service_name));
              return kinds.includes('caries') ? 'caries' : kinds.includes('plomba') ? 'plomba' : null;
            };
            const ToothBtn = ({ fdi }) => {
              const internalId = fdiToInternal(String(fdi));
              const isSelected = planForm.tooth_numbers.includes(internalId);
              const isActive   = activeTooth === internalId;
              const jawMarked = jawsCoveringFdi(toothData, fdi).length > 0;
              const mark = isActive ? '#1499AD' : jawMarked ? '#db2777' : isSelected ? '#10b981' : null;
              return (
                <button
                  type="button"
                  data-fdi={fdi}
                  aria-label={t('patients.wizard.toothAria', { number: fdi })}
                  title={t('patients.wizard.toothAria', { number: fdi })}
                  onClick={() => {
                    const isActive = activeTooth === internalId;
                    let next;
                    if (isActive) {
                       next = planForm.tooth_numbers.filter(tooth => tooth !== internalId);
                    } else {
                      next = planForm.tooth_numbers.includes(internalId)
                        ? planForm.tooth_numbers
                        : [...planForm.tooth_numbers, internalId];
                    }
                    handleTeethChange(next);
                    setActiveTooth(next.includes(internalId) ? internalId : null);
                  }}
                  className={cn(
                    "odontogram-tooth wizard-tooth-hit relative w-full overflow-hidden rounded-md flex items-end justify-center transition-colors cursor-pointer leading-none p-0.5 border touch-manipulation bg-white",
                    isActive    ? "border-[#1499AD] ring-2 ring-[#1499AD]/30" :
                    jawMarked   ? "border-pink-400" :
                    isSelected  ? "border-emerald-500" :
                                  "border-slate-200 hover:bg-slate-50 hover:border-slate-300"
                  )}
                >
                  <img
                    src={getToothIllustrationSrc(fdi, 'healthy')}
                    alt=""
                    draggable={false}
                    className={cn('h-full w-full object-contain pointer-events-none', fdiChartImageFlip(fdi) && 'tooth-art-mirror')}
                  />
                  <CrownTint kind={wizardTintKind(internalId)} crownDown={[1, 2, 5, 6].includes(Math.floor(Number(fdi) / 10))} />
                  {mark && (
                    <span aria-hidden="true" className="absolute bottom-0.5 left-1 right-1 h-[3px] rounded-full" style={{ background: mark }} />
                  )}
                </button>
              );
            };

            const quadTemplate = () => 'repeat(8, minmax(0, 1fr))';
            const draftPatientName = (createdPatient?.full_name || `${patientForm.last_name || ''} ${patientForm.first_name || ''}`).replace(/\s+/g, ' ').trim();
            const WIZARD_QUADS = [
              { id: 'ur', title: t('patients.wizard.quadUpperRight'), teeth: upperRight },
              { id: 'ul', title: t('patients.wizard.quadUpperLeft'), teeth: upperLeft },
              { id: 'lr', title: t('patients.wizard.quadLowerRight'), teeth: lowerLeft },
              { id: 'll', title: t('patients.wizard.quadLowerLeft'), teeth: lowerRight },
            ];
            const activeQuad = WIZARD_QUADS.find((quad) => quad.id === wizardQuad) || WIZARD_QUADS[0];

            const toothArch = (
              <div className="odonto-fit-frame wizard-arch w-full min-w-0" data-compact="true">
                <div className="odonto-scroll">
                  <div className="odonto-cross">
                    <div className="odonto-jaw-band">
                      <div className="flex justify-between px-1 pb-1 text-[10px] font-black tracking-wide text-rose-600">
                        <span>{t('patients.wizard.sideRight')}</span>
                        <span>{t('patients.wizard.sideLeft')}</span>
                      </div>
                      <div className="odonto-jaw odonto-jaw-upper">
                        <div className="odonto-quad" style={{ gridTemplateColumns: quadTemplate() }}>
                          {upperRight.map((n) => <ToothBtn key={n} fdi={n} />)}
                        </div>
                        <div className="odonto-midline" aria-hidden="true" />
                        <div className="odonto-quad" style={{ gridTemplateColumns: quadTemplate() }}>
                          {upperLeft.map((n) => <ToothBtn key={n} fdi={n} />)}
                        </div>
                      </div>
                    </div>
                    <div className="odonto-bite-line" aria-hidden="true" />
                    <div className="odonto-jaw-band">
                      <div className="flex justify-between px-1 pt-1 text-[10px] font-black tracking-wide text-rose-600">
                        <span>{t('patients.wizard.sideRight')}</span>
                        <span>{t('patients.wizard.sideLeft')}</span>
                      </div>
                      <div className="odonto-jaw odonto-jaw-lower">
                        <div className="odonto-quad" style={{ gridTemplateColumns: quadTemplate() }}>
                          {lowerLeft.map((n) => <ToothBtn key={n} fdi={n} />)}
                        </div>
                        <div className="odonto-midline" aria-hidden="true" />
                        <div className="odonto-quad" style={{ gridTemplateColumns: quadTemplate() }}>
                          {lowerRight.map((n) => <ToothBtn key={n} fdi={n} />)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );

            return (
              <div className="flex flex-col h-full min-h-0 bg-white overflow-hidden" data-reja-layout="notebook-fluid-v1">
                
                {/* === DESKTOP / NOTEBOOK (≥ lg): two columns with readable targets === */}
                <div className="wizard-reja-desktop hidden lg:grid flex-1 min-h-0 bg-white overflow-hidden">
                    <div className="wizard-reja-head pl-4 pr-3 py-1.5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white gap-2 min-w-0">
                      <span className="text-sm font-bold text-slate-700">{t('patients.wizard.treatmentPlan')}</span>
                      {draftPatientName ? (
                        <span className="text-xs font-medium text-slate-500 truncate">{t('patients.wizard.patient')}: {draftPatientName}</span>
                      ) : null}
                    </div>

                    <div className="wizard-reja-chart shrink-0 bg-white border-b border-slate-100 py-1 px-1.5 min-w-0">
                      {toothArch}
                      <div className="flex items-center justify-center gap-4 mt-1 shrink-0">
                        <span className="flex items-center gap-1.5 text-[11px] text-slate-500"><span className="w-2.5 h-2.5 rounded-full bg-[#f87171] inline-block" />{t('patients.wizard.selected')}</span>
                        <span className="flex items-center gap-1.5 text-[11px] text-slate-500"><span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" />{t('common.active')}</span>
                        <span className="flex items-center gap-1.5 text-[11px] text-slate-500"><span className="w-2.5 h-2.5 rounded-full bg-slate-200 inline-block" />{t('patients.wizard.select')}</span>
                      </div>
                    </div>

                  <div className="wizard-reja-services flex flex-col min-h-0 min-w-0 overflow-hidden bg-white border-r border-slate-100">
                    {/* Services table header */}
                    <div className="pl-5 pr-4 py-2 bg-slate-50 border-b border-slate-100 grid grid-cols-[minmax(0,1fr)_36px_minmax(7.5rem,auto)_36px_minmax(7.5rem,auto)_24px] gap-1.5 shrink-0">
                      <span className="text-[11px] font-black text-slate-400 uppercase">{t('patients.wizard.services')}</span>
                      <span className="text-[11px] font-black text-slate-400 uppercase text-center">T#</span>
                      <span className="text-[11px] font-black text-slate-400 uppercase text-right">{t('common.price')}</span>
                      <span className="text-[11px] font-black text-slate-400 uppercase text-center">%</span>
                      <span className="text-[11px] font-black text-slate-400 uppercase text-right">{t('common.total')}</span>
                      <span />
                    </div>

                    {/* Services list */}
                    <div className="wizard-service-rows flex-1 overflow-y-auto min-h-[120px] overscroll-contain">
                      {allSelectedServices.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full gap-1.5 text-slate-300 py-10">
                          <ClipboardList className="w-8 h-8" />
                          <p className="text-xs font-bold">{t('patients.wizard.noServiceSelected')}</p>
                        </div>
                      ) : (
                        allSelectedServices.map((s, idx) => {
                          const discPrice = (s.price || 0) - Math.round(((s.price || 0) * discountPct) / 100);
                          const dotColors = ['#4285f4','#ea4335','#34a853','#fbbc04','#9c27b0','#00bcd4','#ff5722'];
                          const dotColor  = dotColors[idx % dotColors.length];
                          return (
                            <div
                              key={idx}
                              onClick={() => setActiveTooth(s.toothId)}
                              className={cn(
                                "pl-5 pr-4 py-2 min-h-[40px] grid grid-cols-[minmax(0,1fr)_36px_minmax(7.5rem,auto)_36px_minmax(7.5rem,auto)_24px] gap-1.5 items-center border-b border-slate-50 cursor-pointer transition-colors",
                                activeTooth === s.toothId ? "bg-blue-50" : "hover:bg-slate-50"
                              )}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
                                <span className="text-xs font-medium text-slate-700 truncate">{s.service_name}</span>
                              </div>
                              <span className="text-xs text-slate-500 text-center font-bold">{toothSlotLabel(s.toothId) || idToFdi(s.toothId)}</span>
                              <span className="text-xs text-slate-600 text-right tabular-nums">{formatCurrency(s.price || 0)}</span>
                              <span className="text-xs text-slate-400 text-center">{discountPercent > 0 ? `${discountPercent}%` : '—'}</span>
                              <span className="text-xs font-bold text-slate-900 text-right tabular-nums">{formatCurrency(discPrice)}</span>
                              <button type="button"
                                onClick={e => { e.stopPropagation(); toggleToothService({ id: s.service_id, name: s.service_name, price: s.price }, s.toothId); }}
                                className="w-6 h-6 rounded-full hover:bg-red-50 flex items-center justify-center text-slate-300 hover:text-red-400 transition-colors border-none bg-transparent cursor-pointer p-0">
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Bottom: discount + total */}
                    <div className="pl-5 pr-4 pt-2.5 pb-3 border-t border-slate-100 bg-white shrink-0">
                      <div className="flex items-center gap-1.5 flex-wrap mb-2">
                        <span className="text-[11px] font-black text-slate-400 uppercase tracking-wider">{t('patients.wizard.discount')}:</span>
                        {[0,10,20,30].map(val => (
                          <button key={val} onClick={() => { handleApplyDiscount(val); setShowCustomDiscount(false); setCustomDiscountAmount(''); }}
                            className={cn("px-2.5 py-1 min-h-[28px] rounded-md text-[11px] font-black transition-all border-none cursor-pointer",
                              discountPercent === val && !showCustomDiscount ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                            )}>
                            {val === 0 ? t('patients.wizard.noDiscount') : `${val}%`}
                          </button>
                        ))}
                        <button onClick={() => setShowCustomDiscount(!showCustomDiscount)}
                          className={cn("px-2.5 py-1 min-h-[28px] rounded-md text-[11px] font-black transition-all border-none cursor-pointer",
                            showCustomDiscount ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200")}>
                          {t('common.other')}
                        </button>
                        {showCustomDiscount && (
                          <div className="flex gap-1">
                            <input type="text" inputMode="numeric" value={customDiscountAmount}
                              onChange={e => setCustomDiscountAmount(e.target.value.replace(/\D/g,''))}
                              placeholder="%" className="w-14 h-8 rounded border border-slate-200 text-center text-xs font-bold outline-none" />
                            <button onClick={() => { const v=parseInt(customDiscountAmount); if(v>=0&&v<=100){handleApplyDiscount(v);setShowCustomDiscount(false);}}}
                              className="h-8 px-2.5 rounded bg-slate-900 text-white text-[11px] font-black border-none cursor-pointer">OK</button>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex flex-col gap-0.5 text-left">
                          <div>
                            <span className="font-black text-slate-900 text-base tabular-nums">{formatCurrency(discountedGrandTotal)}</span>
                            {discountPercent > 0 && <span className="ml-2 text-[11px] text-slate-400 line-through tabular-nums">{formatMoneyAmount(grandTotal)}</span>}
                          </div>
                          {discountPercent > 0 && (
                            <span className="text-[11px] font-bold text-rose-500">
                              {t('patients.wizard.discountAmountSummary', { amount: formatMoneyAmount(discountSum), percent: discountPercent })}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* ═══ RIGHT PANEL: Price list ═══ */}
                  <div className="wizard-reja-prices min-w-0 flex flex-col overflow-hidden bg-white min-h-0 border-l border-slate-100">
                    <div className="pl-3 pr-5 py-2.5 border-b border-slate-100 shrink-0 bg-white">
                      <div className="flex items-center justify-between mb-2 gap-2">
                        <span className="text-xs font-bold text-slate-600">{t('patients.wizard.priceList')}</span>
                        {activeTooth ? (
                          <span className="text-xs text-blue-500 font-bold">{t('patients.wizard.forTooth', { number: idToFdi(activeTooth) })}</span>
                        ) : (
                          <span className="text-xs text-amber-500 font-bold">{t('patients.wizard.selectToothFirst')}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 bg-slate-50 rounded-lg px-2.5 h-9 border border-slate-100">
                        <Search className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                        <input type="text" value={serviceSearch} onChange={e => setServiceSearch(e.target.value)}
                          placeholder={t('patients.wizard.serviceSearch')}
                          className="flex-1 bg-transparent border-none text-sm text-slate-700 placeholder:text-slate-300 outline-none font-medium" />
                        {serviceSearch && (
                          <button onClick={() => setServiceSearch('')} className="text-slate-300 hover:text-slate-500 border-none bg-transparent cursor-pointer"><X className="w-3 h-3" /></button>
                        )}
                      </div>
                    </div>
                    <div className="flex-1 overflow-y-auto pl-2 pr-4 pt-2 pb-6 space-y-1.5 min-h-0 bg-white overscroll-contain">
                      {jawPrompt && (
                        <JawChoice
                          title={jawPrompt.title}
                          preset={jawPrompt.preset} family={jawPrompt.family} services={services}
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
                            activeTooth={activeTooth} toothData={toothData} toggleService={toggleToothService}
                            isBulkMode={isBulkMode} selectedTeeth={planForm.tooth_numbers} />
                        ));
                      })()}
                    </div>
                  </div>
                </div>

                {/* === PHONE / NARROW (< lg): design cards (wizard-1012) === */}
                {(() => {
                  const isRightSide = wizardQuad !== 'ul' && wizardQuad !== 'll';
                  const thumbFdi = activeTooth ? idToFdi(activeTooth) : '36';
                  const thumbKind = (name) => {
                    const n = String(name || '').toLowerCase();
                    if (n.includes('implant')) return 'implant';
                    if (n.includes('kanal') || n.includes('endo') || n.includes('pulp')) return 'endo';
                    if (n.includes('sirkon') || n.includes('zircon')) return 'sirkon';
                    if (n.includes('koronka') || n.includes('keramik') || n.includes('toj')) return 'metal-keramika';
                    if (n.includes('breket')) return 'breket';
                    if (n.includes('olish') || n.includes('ekstrak')) return 'missing';
                    if (n.includes('plomba') || n.includes('restavr') || n.includes('kariyes') || n.includes('karies')) return 'plomba';
                    return 'healthy';
                  };
                  const PhoneTooth = ({ fdi, lower }) => {
                    const internalId = fdiToInternal(String(fdi));
                    const isSelected = planForm.tooth_numbers.includes(internalId);
                    const isActive = activeTooth === internalId;
                    const jawMarked = jawsCoveringFdi(toothData, fdi).length > 0;
                    return (
                      <button type="button" data-fdi={fdi} aria-label={t('patients.wizard.toothAria', { number: fdi })} aria-pressed={isActive}
                        onClick={() => {
                          const next = isActive
                            ? planForm.tooth_numbers.filter((tooth) => tooth !== internalId)
                            : (planForm.tooth_numbers.includes(internalId) ? planForm.tooth_numbers : [...planForm.tooth_numbers, internalId]);
                          handleTeethChange(next);
                          setActiveTooth(next.includes(internalId) ? internalId : null);
                        }}
                        className={cn('wizard-tooth-hit relative flex min-w-0 min-h-[72px] flex-col items-center justify-end rounded-lg border-2 px-px pt-0.5 pb-0.5 touch-manipulation',
                          isActive ? 'border-emerald-500 bg-emerald-50' : jawMarked ? 'border-pink-300 bg-pink-50/50' : isSelected ? 'border-emerald-300 bg-emerald-50/40' : 'border-transparent bg-transparent')}>
                        <span className="relative block h-[48px] w-full">
                          <img src={getToothIllustrationSrc(fdi, 'healthy')} alt="" draggable={false} className="h-[48px] w-full object-contain pointer-events-none" style={{ transform: [lower ? 'rotate(180deg)' : '', fdiChartImageFlip(fdi) ? 'scaleX(-1)' : ''].filter(Boolean).join(' ') || undefined }} />
                          <CrownTint kind={wizardTintKind(internalId)} crownDown={!lower} />
                        </span>
                        <span className={cn('text-[13px] font-semibold leading-none mt-1 tabular-nums', isActive || isSelected ? 'text-emerald-600 font-bold' : 'text-slate-700')}>{fdi}</span>
                      </button>
                    );
                  };
                  const filtered = (services || []).filter(s => {
                    const q = serviceSearch.trim().toLowerCase();
                    if (q && !(s.name || '').toLowerCase().includes(q)) return false;
                    if (!isServiceCompatibleWithTooth(s, activeTooth)) return false;
                    // i18n-allow: stored clinical status
                    if (!selectedCategory || selectedCategory === "all" || selectedCategory === "barchasi") return true;
                    const cat = (s.category || autoCategorize(s.name)).toLowerCase().trim();
                    const sel = selectedCategory.toLowerCase().trim();
                    const selName = getCategoryName(selectedCategory).toLowerCase().trim();
                    return cat === sel || cat === selName || (cat.includes(sel) && sel.length > 3) || (sel.includes(cat) && cat.length > 3);
                  });
                  return (
                <div className="flex lg:hidden flex-col h-full min-h-0 w-full overflow-hidden bg-[#f4f7f9]" data-wizard-mobile="step2">
                  <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5 space-y-2.5">
                    <section className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-3 flex items-center gap-3" data-testid="wizard-patient-card">
                      <span className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 grid place-items-center text-[15px] font-bold shrink-0">{(normalizedPatientName || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[16px] font-bold text-slate-900 truncate">{normalizedPatientName || '—'}</p>
                        <p className="text-[13px] text-slate-500 truncate">{patientForm.phone || ''}</p>
                      </div>
                      <button type="button" onClick={() => setStep(1)} className="h-11 px-3 rounded-xl border border-slate-200 bg-white text-[13px] font-medium text-slate-600 inline-flex items-center gap-1 shrink-0">{t('patients.wizard.changePatient')}<ChevronRight className="w-4 h-4" /></button>
                    </section>

                    <section className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-3 wizard-phone-arch select-none">
                      <div className="flex items-center gap-2 mb-2.5">
                        <span className="text-emerald-500 text-[16px]">🦷</span>
                        <h3 className="flex-1 text-[15px] font-bold text-slate-900">{t('services.modals.toothSelection')}</h3>
                        <span className="text-[13px] font-medium text-slate-400">{t('patients.wizard.swipeHint')}</span>
                      </div>
                      {/* One swipeable strip: upper 18–11 | 21–28, lower 48–41 | 31–38 (aligned columns) */}
                      <div className="overflow-x-auto no-scrollbar snap-x snap-mandatory rounded-xl bg-slate-50 touch-pan-x overscroll-x-contain" data-testid="wizard-tooth-strip">
                        <div className="flex w-max px-1 py-1">
                          {ADULT_UPPER_ROW.map((up, i) => [up, ADULT_LOWER_ROW[i]]).map(([up, low]) => (
                            <div key={up} className={cn('w-[44px] shrink-0 snap-start flex flex-col gap-1', up === 21 && 'border-l-2 border-rose-300 ml-0.5 pl-0.5')}>
                              <PhoneTooth fdi={up} />
                              <div className="h-px bg-slate-200 mx-0.5" />
                              <PhoneTooth fdi={low} lower />
                            </div>
                          ))}
                        </div>
                      </div>
                      {activeTooth && <p className="mt-1 text-[13px] font-semibold text-blue-600 text-right">#{idToFdi(activeTooth)} · {t('patients.wizard.servicesCount', { count: (toothData[activeTooth]?.services || []).length })}</p>}
                    </section>

                    <section className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-3">
                      <div className="flex items-center gap-2 mb-2.5">
                        <ClipboardList className="w-5 h-5 text-emerald-500" />
                        <h3 className="text-[14px] font-bold text-slate-900">{t('patients.wizard.catalog')}</h3>
                      </div>
                      <div className="flex gap-2">
                        <div className="flex-1 flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 h-10 min-w-0">
                          <Search className="w-4 h-4 text-slate-400 shrink-0" />
                          <input type="text" value={serviceSearch} onChange={e => setServiceSearch(e.target.value)} placeholder={t('patients.wizard.serviceSearch')}
                            className="flex-1 min-w-0 bg-transparent border-none text-[12.5px] text-slate-800 placeholder:text-slate-400 outline-none" />
                          {serviceSearch && <button type="button" onClick={() => setServiceSearch('')} className="text-slate-400 p-0 bg-transparent border-none"><X className="w-3.5 h-3.5" /></button>}
                        </div>
                        <button type="button" onClick={() => { setSelectedCategory(''); setServiceSearch(''); }} aria-label={t('patients.wizard.clearFilter')} className="w-10 h-10 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-600 shrink-0">
                          <SlidersHorizontal className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex gap-1.5 overflow-x-auto no-scrollbar mt-2.5 -mx-1 px-1">
                        {['', ...availableCategories].map(cat => {
                          const on = (selectedCategory || '').toLowerCase() === cat;
                          return (
                            <button key={cat || 'all'} type="button" onClick={() => setSelectedCategory(cat)}
                              className={cn('h-8 px-3.5 rounded-lg text-[12px] font-semibold whitespace-nowrap border shrink-0', on ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200 text-slate-600')}>
                              {cat ? getCategoryName(cat) : t('common.all')}
                            </button>
                          );
                        })}
                      </div>
                      {jawPrompt && (
                        <div className="fixed inset-0 z-[80] bg-slate-900/40 flex items-end" data-testid="wizard-jaw-prompt" onClick={() => setJawPrompt(null)}>
                          <div className="w-full bg-white rounded-t-[24px] p-3 max-h-[80dvh] overflow-y-auto" style={{ paddingBottom: 'calc(12px + var(--app-safe-bottom))' }} onClick={(e) => e.stopPropagation()}>
                            <JawChoice title={jawPrompt.title} preset={jawPrompt.preset} family={jawPrompt.family} services={services} onChoose={confirmJawChoice} onClose={() => setJawPrompt(null)} />
                          </div>
                        </div>
                      )}
                      <div className="mt-2.5 space-y-1.5" data-testid="wizard-service-list">
                        {filtered.length === 0 ? (
                          <p className="text-center py-8 text-slate-400 text-xs">{t('patients.wizard.servicesNotFound')}</p>
                        ) : filtered.map(svc => {
                          const isAdded = activeTooth !== null && (toothData[activeTooth]?.services || []).some(s => s.service_id === svc.id);
                          return (
                            <div key={svc.id} onClick={activeTooth ? () => toggleToothService(svc) : () => toast.error(t('patients.wizard.selectToothFromChart'))}
                              className={cn('flex items-center gap-2.5 rounded-xl border px-3 py-2 min-h-[52px] cursor-pointer active:scale-[0.99]', isAdded ? 'border-emerald-300 bg-emerald-50/50' : 'border-slate-100 bg-white')}>
                              <span className="flex-1 min-w-0">
                                <span className="block text-[12.5px] font-bold text-slate-900 leading-tight line-clamp-2">{svc.name}</span>
                                <span className="block text-[11px] text-slate-500">{getCategoryName(svc.category || autoCategorize(svc.name))}</span>
                              </span>
                              <span className="text-[12.5px] font-bold text-slate-900 whitespace-nowrap tabular-nums">{formatCurrency(svc.price || 0)}</span>
                              <span className={cn('w-8 h-8 rounded-full flex items-center justify-center shrink-0', isAdded ? 'bg-emerald-500 text-white' : 'bg-emerald-50 text-emerald-600')}>
                                {isAdded ? <Check className="w-4 h-4 stroke-[3px]" /> : <Plus className="w-4 h-4" />}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    {allSelectedServices.length > 0 && (
                      <section className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-3" data-testid="wizard-selected-services">
                        <div className="flex items-center gap-2 mb-2">
                          <ClipboardList className="w-5 h-5 text-emerald-500" />
                          <h3 className="flex-1 text-[15px] font-bold text-slate-900">{t('patients.wizard.selectedServicesCount', { count: allSelectedServices.length })}</h3>
                          <button type="button" onClick={() => { handleTeethChange([]); setActiveTooth(null); }} className="h-11 px-3 rounded-xl border border-slate-200 bg-white text-[13px] font-medium text-slate-700 inline-flex items-center gap-1">
                            <Trash2 className="w-4 h-4" />{t('common.clear')}
                          </button>
                        </div>
                        <div className="rounded-xl border border-slate-100 divide-y divide-slate-100">
                          {allSelectedServices.map((s) => (
                            <div key={s.key} className="flex items-center gap-2 px-2.5 py-2 min-h-[56px]">
                              <span className="text-slate-300 text-[13px]">⋮⋮</span>
                              <div className="flex-1 min-w-0">
                                <p className="text-[14px] font-semibold text-slate-900 truncate">{s.service_name}</p>
                                <p className="text-[13px] text-slate-500">{toothSlotLabel(s.toothId) || t('patients.fdiTooth', { number: idToFdi(s.toothId) })}</p>
                              </div>
                              <span className="text-[14px] font-bold text-slate-900 whitespace-nowrap tabular-nums">{formatCurrency(s.price || 0)}</span>
                              <button type="button" onClick={() => toggleToothService({ id: s.service_id, name: s.service_name, price: s.price }, s.toothId)} aria-label={t('common.delete')}
                                className="w-11 h-11 rounded-lg text-rose-500 flex items-center justify-center shrink-0 border-none bg-transparent"><Trash2 className="w-4 h-4" /></button>
                            </div>
                          ))}
                        </div>
                      </section>

                    )}
                    <section className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-3 space-y-2" data-testid="wizard-plan-name">
                      <div className="flex items-center gap-2">
                        <FileText className="w-5 h-5 text-emerald-500" />
                        <h3 className="text-[15px] font-bold text-slate-900">{t('patients.wizard.planNameAndNotes')}</h3>
                      </div>
                      <input type="text" value={planForm.name} onChange={(e) => setPlanForm((p) => ({ ...p, name: e.target.value }))} placeholder={t('patients.wizard.planNameOptional')}
                        className="w-full h-12 rounded-xl border border-slate-200 bg-white px-3 text-[14px] text-slate-900 outline-none focus:border-emerald-400" />
                      <textarea value={planForm.notes} onChange={(e) => setPlanForm((p) => ({ ...p, notes: e.target.value }))} placeholder={t('patients.wizard.notesOptional')} rows={2}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[14px] text-slate-900 outline-none focus:border-emerald-400 resize-none" />
                    </section>

                    <section className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-2.5" data-testid="wizard-discount">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11.5px] font-bold text-slate-600 shrink-0 pr-0.5">{t('patients.wizard.discountColon')}</span>
                        <div className="grid grid-cols-5 gap-1 flex-1">
                          {[0, 10, 20, 30].map(val => (
                            <button key={val} type="button" onClick={() => { handleApplyDiscount(val); setShowCustomDiscount(false); setCustomDiscountAmount(''); }}
                              className={cn('h-9 rounded-lg text-[12px] font-semibold', discountPercent === val && !showCustomDiscount ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600')}>
                              {val === 0 ? t('patients.wizard.noDiscount') : `${val}%`}
                            </button>
                          ))}
                          <button type="button" onClick={() => setShowCustomDiscount(!showCustomDiscount)}
                            className={cn('h-9 rounded-lg text-[12px] font-semibold', showCustomDiscount || (discountPercent > 0 && ![10, 20, 30].includes(discountPercent)) ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600')}>{t('common.other')}</button>
                        </div>
                      </div>
                      {showCustomDiscount && (
                        <div className="flex items-center gap-1.5 mt-2 justify-end">
                          <input type="text" inputMode="numeric" value={customDiscountAmount} onChange={e => setCustomDiscountAmount(e.target.value.replace(/\D/g, ''))} placeholder="%"
                            className="w-16 h-9 rounded-lg border border-slate-200 text-center text-sm font-bold outline-none focus:border-emerald-400" />
                          <button type="button" onClick={() => { const v = parseInt(customDiscountAmount); if (v >= 0 && v <= 100) { handleApplyDiscount(v); setShowCustomDiscount(false); } }}
                            className="h-9 px-3 rounded-lg bg-slate-900 text-white text-[12px] font-bold border-none">OK</button>
                        </div>
                      )}
                    </section>

                    <section className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-3 flex items-center gap-2.5" data-testid="wizard-totals">
                      <span className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0"><Receipt className="w-5 h-5 text-slate-600" /></span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[10px] font-bold text-slate-500 uppercase">{t('patients.wizard.planAmount')}</p>
                        <p className="text-[15px] font-extrabold text-slate-900 whitespace-nowrap tabular-nums" data-testid="wizard-total-base">{formatCurrency(grandTotal)}</p>
                      </div>
                      <div className="text-left shrink-0 border-l border-slate-100 pl-2.5">
                        <p className="text-[10px] font-bold text-slate-500 uppercase">{t('patients.wizard.discount')}</p>
                        <p className="text-[12px] font-bold text-slate-700 whitespace-nowrap tabular-nums" data-testid="wizard-total-discount">{discountSum > 0 ? `-${formatCurrency(discountSum)}` : formatCurrency(0)}</p>
                      </div>
                      <div className="text-left shrink-0 border-l border-slate-100 pl-2.5">
                        <p className="text-[10px] font-bold text-slate-500 uppercase">{t('common.total')}</p>
                        <p className="text-[13px] font-extrabold text-emerald-600 whitespace-nowrap tabular-nums" data-testid="wizard-total-due">{formatCurrency(discountedGrandTotal)}</p>
                      </div>
                    </section>
                  </div>

                  <div className="shrink-0 bg-white border-t border-slate-100 px-3 pt-2.5 space-y-2" style={{ paddingBottom: 'calc(10px + var(--app-safe-bottom))' }}>
                    <WizardSaveError message={savingError} onRetry={handleSavePlan} prefix={t('patients.wizard.saveError')} className="bg-rose-50 border border-rose-100 rounded-xl p-2 text-xs font-bold text-rose-600" />
                    <div className="flex items-center gap-2.5">
                      <button type="button" onClick={() => setStep(1)} aria-label={t('patients.wizard.prevStep')} className="w-12 h-12 rounded-xl bg-white border border-slate-200 text-slate-700 grid place-items-center shrink-0">
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-500 uppercase whitespace-normal">{t('patients.wizard.inPlanCount', { count: allSelectedServices.length })}</p>
                        <p className="text-[18px] font-extrabold text-slate-900 whitespace-nowrap tabular-nums">{formatCurrency(discountedGrandTotal)}</p>
                      </div>
                      <button type="button" onClick={handleSavePlan} disabled={saving} data-testid="wizard-save-plan"
                        className="h-12 px-4 rounded-xl text-white text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 bg-gradient-to-r from-emerald-500 to-emerald-700 disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-400 shrink-0">
                        {saving ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <><Check className="w-4 h-4" />{t('patients.wizard.nextFinish')}<ChevronRight className="w-4 h-4" /></>}
                      </button>
                    </div>
                  </div>
                </div>
                  );
                })()}

                {/* Bottom Navigation buttons (Desktop / notebook) */}

                <div className="wizard-reja-footer hidden lg:flex flex-shrink-0 flex-col gap-2 px-4 py-2.5 border-t bg-white z-30 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] w-full">
                  <WizardSaveError
                    message={savingError}
                    onRetry={handleSavePlan}
                    prefix={t('patients.wizard.saveError')}
                    className="bg-rose-50 border border-rose-100 rounded-2xl p-3 text-xs font-bold text-rose-600 w-full shadow-inner"
                  />
                  <div className="flex items-center justify-between w-full gap-2">
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={handleSkipPlan} 
                      className="hidden sm:flex text-muted-foreground h-11 px-3 sm:px-4 rounded-xl font-medium"
                    >
                      {t('patients.wizard.skipPlan')}
                    </Button>
                    <div className="flex gap-2 w-full sm:w-auto justify-end">
                      <Button variant="outline" onClick={() => setStep(1)} className="h-12 sm:h-11 px-4 sm:px-6 rounded-xl font-bold">
                        <ArrowLeft className="w-4 h-4" />
                      </Button>
                      <Button
                        onClick={handleSavePlan}
                        disabled={saving}
                        className="flex-1 sm:flex-none bg-primary hover:bg-primary/90 gap-1.5 h-12 sm:h-11 px-4 sm:px-8 rounded-xl font-bold shadow-sm"
                      >
                        {saving ? t('common.saving') : (
                          <>
                            <span>{t('common.save')}{planForm.tooth_numbers.length > 1 ? ` (${planForm.tooth_numbers.length})` : ''}</span>
                            <Check className="w-4 h-4" />
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        {!walkIn && step === 3 && (
          <div className="flex flex-col h-full min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center text-center p-6 sm:p-10">
            <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mb-6 shadow-inner">
              <CheckCircle2 className="w-10 h-10 text-emerald-600" />
            </div>
            <div>
              <h3 className="text-lg font-bold">{t('common.success')}</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {t('patients.wizard.patientAdded', { name: createdPatient?.full_name })}
                {createdPlan && (
                  <> {t('common.and')} <span className="font-semibold text-primary">
                    {createdPlan._count > 1 ? t('patients.wizard.plansCreatedCount', { count: createdPlan._count }) : `${createdPlan.name} ${t('patients.wizard.planCreatedLog')}`}
                  </span></>
                )}
                {createdPlan?.total_price > 0 && (
                  <>
                    <br />
                    <span className="text-amber-600 font-medium">
                      {formatCurrency(createdPlan.total_price)}
                    </span> {t('patients.wizard.addedToDebt')}
                  </>
                )}
              </p>
            </div>

            {/* Telegram Bot Connection (New Section) */}
            <div className="mt-8 bg-blue-50 border border-blue-100 rounded-2xl p-4 w-full max-w-sm">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center text-white">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div className="text-left">
                  <p className="text-[13px] font-bold text-blue-900">{t('patients.wizard.reminderSystem')}</p>
                  <p className="text-[10px] text-blue-700">{t('patients.wizard.connectBot')}</p>
                </div>
              </div>
              
              <div className="bg-white p-3 rounded-xl border border-blue-100 mb-3 flex items-center justify-between gap-2 overflow-hidden">
                <span className="text-[11px] font-mono text-blue-600 truncate flex-1 text-left">
                   {getTelegramDeepLink(createdPatient?.id) || t('patients.wizard.botLinkMissing')}
                </span>
                <button 
                  type="button"
                  onClick={() => {
                    const link = getTelegramDeepLink(createdPatient?.id);
                    if (!link) return;
                    navigator.clipboard.writeText(link);
                    toast.success(t('patients.wizard.linkCopied'));
                  }}
                  className="p-1.5 hover:bg-slate-50 text-blue-500 rounded-md transition-colors"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
              
              <Button 
                type="button"
                onClick={() => {
                  const link = getTelegramDeepLink(createdPatient?.id);
                  if (!link) return;
                  window.open(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(t('patients.wizard.botPrompt'))}`, '_blank');
                }}
                className="w-full bg-blue-600 hover:bg-blue-700 h-10 rounded-xl text-xs font-bold gap-2"
              >
                <Share2 className="w-4 h-4" />
                {t('patients.wizard.sendToTelegram')}
              </Button>
            </div>
          </div>
            <div className="shrink-0 flex flex-col sm:flex-row gap-3 p-4 border-t bg-white w-full">
              <Button 
                variant="outline" 
                onClick={() => setStep(4)} 
                className="border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 hover:text-emerald-800 px-8 font-bold h-12 rounded-xl transition-all w-full sm:w-auto"
              >
                <Printer className="w-5 h-5 mr-2" /> {t('patients.wizard.viewReceipt')}
              </Button>
              <Button onClick={handleClose} className="bg-primary hover:bg-primary/90 px-10 h-12 rounded-xl font-bold shadow-md w-full sm:w-auto text-base">
                {t('common.close')}
              </Button>
            </div>
          </div>
        )}

        {!walkIn && step === 4 && isPhone && (() => {
          const link = getTelegramDeepLink(createdPatient?.id);
          const pid = createdPatient?.id;
          const tel = String(createdPatient?.phone || '').replace(/\D/g, '');
          const initials = String(createdPatient?.full_name || '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
          const openPatient = () => { if (!pid) return; handleClose(); navigate(`/patients/${pid}`); };
          const actions = [
            ['call', t('common.call'), Phone, () => { if (tel) window.location.href = `tel:+${tel}`; }, !tel],
            ['telegram', t('common.telegram'), Send, () => { if (link) window.open(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(t('patients.wizard.botPrompt'))}`, '_blank'); }, !link],
            ['edit', t('common.edit'), Pencil, openPatient, !pid],
            ['profile', t('common.profile'), User, openPatient, !pid],
          ];
          return (
          <div className="flex flex-col h-full min-h-0 bg-[#f4f7f9]" data-new-patient-receipt="compact-v1" data-wizard-mobile="step3">
            <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5 space-y-2.5">
              <div className="bg-emerald-50 border border-emerald-100 rounded-2xl px-3 py-2.5 flex items-center gap-3">
                <span className="w-9 h-9 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0"><CheckCircle2 className="w-5 h-5" /></span>
                <div className="min-w-0">
                  <p className="text-[12px] font-extrabold text-emerald-800 uppercase">{t('common.success')}</p>
                  <p className="text-[11.5px] text-emerald-700">{t('patients.wizard.successPlanSaved')}</p>
                </div>
              </div>

              <section className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-3">
                <div className="flex items-start gap-3">
                  <span className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[15px] font-bold flex items-center justify-center shrink-0">{initials || '—'}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[16px] font-bold text-slate-900 truncate" data-testid="wizard-done-name">{createdPatient?.full_name}</p>
                    <p className="text-[12.5px] text-slate-500">{createdPatient?.phone || '—'}</p>
                  </div>
                  <div className="text-right shrink-0">
                    {createdPatient?.card_number ? <span className="inline-block text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">#{createdPatient.card_number}</span> : null}
                    <p className="text-[11px] text-slate-500 mt-1 inline-flex items-center gap-1"><Calendar className="w-3 h-3" />{receiptDateLabel}</p>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1 mt-3 pt-2 border-t border-slate-100">
                  {actions.map(([id, label, Icon, fn, dis]) => (
                    <button key={id} type="button" onClick={fn} disabled={dis} className="flex flex-col items-center gap-1 py-1 disabled:opacity-40">
                      <span className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center"><Icon className={cn('w-4.5 h-4.5', id === 'telegram' ? 'text-blue-500' : id === 'profile' || id === 'edit' ? 'text-slate-600' : 'text-emerald-600')} /></span>
                      <span className="text-[11px] text-slate-600">{label}</span>
                    </button>
                  ))}
                </div>
              </section>

              <button type="button" onClick={() => setReceiptOpen(true)} data-testid="new-patient-receipt-open"
                className="w-full bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-3 flex items-center gap-3 text-left">
                <span className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0"><FileText className="w-5 h-5" /></span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] font-bold text-slate-900 uppercase">{t('patients.wizard.invoice')}</span>
                  <span className="block text-[11.5px] text-slate-500">{receiptDateLabel} · № {receiptNo}</span>
                </span>
                <ChevronRight className="w-5 h-5 text-slate-400" />
              </button>

              <section className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
                <div className="flex items-center gap-2 px-3 pt-3 pb-2">
                  <ClipboardList className="w-4 h-4 text-emerald-600" />
                  <p className="flex-1 text-[12.5px] font-bold text-slate-700 uppercase">{t('patients.wizard.treatmentPlan')}</p>
                  <span className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">{t('patients.wizard.servicesCount', { count: receiptRows.length })}</span>
                </div>
                <div className="px-3 divide-y divide-slate-100" data-testid="wizard-done-rows">
                  {(createdPlan?.services?.length ? createdPlan.services : []).map((s, i) => (
                    <div key={i} className="flex items-center gap-2 py-1.5">
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md shrink-0 min-w-[42px] text-center">{s.tooth_number ? (/^\d+$/.test(String(s.tooth_number)) ? `#${s.tooth_number}` : String(s.tooth_number)) : '—'}</span>
                      <span className="flex-1 min-w-0 text-[12.5px] text-slate-800 truncate">{(s.service_name || '').replace(/^#general/i, '').trim()}</span>
                      <span className="text-[12.5px] font-bold text-slate-900 whitespace-nowrap tabular-nums">{formatCurrency(Number(s.price) || 0)}</span>
                    </div>
                  ))}
                  {!createdPlan?.services?.length && receiptRows.map((r) => (
                    <div key={r.key} className="flex items-center gap-2 py-1.5">
                      <span className="flex-1 min-w-0 text-[12.5px] text-slate-800 truncate">{r.name}</span>
                      <span className="text-[12.5px] font-bold text-slate-900 tabular-nums">{formatCurrency(r.price)}</span>
                    </div>
                  ))}
                </div>
                {appliedDiscountAmount > 0 && (
                  <div className="flex items-center justify-between px-3 py-1.5 text-[12px] border-t border-slate-100">
                    <span className="text-rose-500 font-semibold">{t('patients.wizard.discount')}{discountPercent > 0 ? ` (${discountPercent}%)` : ''}</span>
                    <span className="text-rose-500 font-bold tabular-nums">-{formatCurrency(appliedDiscountAmount)}</span>
                  </div>
                )}
                <div className="flex items-center gap-2 bg-emerald-50 px-3 py-2.5 mt-1">
                  <Receipt className="w-4 h-4 text-slate-600" />
                  <span className="flex-1 text-[12.5px] font-semibold text-slate-800">{t('patients.wizard.totalPaymentDebt')}</span>
                  <span className="text-[17px] font-extrabold text-emerald-700 tabular-nums" data-testid="wizard-done-due">{formatCurrency(receiptDueTotal)}</span>
                </div>
              </section>

              <section className="rounded-[18px] border border-blue-100 bg-blue-50/70 p-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center text-white shrink-0"><MessageCircle className="w-4 h-4" /></span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px] font-extrabold text-blue-900 uppercase">{t('patients.wizard.reminderSystem')}</p>
                    <p className="text-[11px] text-blue-700 leading-snug">{t('patients.wizard.connectBot')}</p>
                  </div>
                  <button type="button" disabled={!link} onClick={() => { if (link) window.open(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(t('patients.wizard.botPrompt'))}`, '_blank'); }}
                    className="h-10 px-3 rounded-xl bg-white border border-blue-200 text-blue-600 text-[12px] font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-40">
                    <Send className="w-3.5 h-3.5" />{t('patients.wizard.sendToTelegram')}
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <span className="flex-1 min-w-0 truncate text-[11px] font-mono text-blue-600">{link || t('patients.wizard.botLinkMissing')}</span>
                  <button type="button" disabled={!link} onClick={() => { if (!link) return; navigator.clipboard.writeText(link); toast.success(t('patients.wizard.linkCopied')); }} className="w-8 h-8 rounded-lg text-blue-500 bg-white flex items-center justify-center"><Copy className="w-4 h-4" /></button>
                  <button type="button" disabled={!link} onClick={() => setShowQr(v => !v)} className="w-8 h-8 rounded-lg text-blue-500 bg-white flex items-center justify-center" aria-label="QR"><QrCode className="w-4 h-4" /></button>
                </div>
                {showQr && link && (
                  <div className="flex justify-center pt-2"><div className="bg-white p-2 rounded-xl border border-blue-100"><QRCodeSVG id="flow-qr-svg" value={link} size={128} level="M" includeMargin={false} /></div></div>
                )}
              </section>
            </div>
            <div className="shrink-0 bg-white border-t border-slate-100 px-3 pt-2.5 grid grid-cols-[0.8fr_1.2fr] gap-2.5" style={{ paddingBottom: 'calc(10px + var(--app-safe-bottom))' }}>
              <button type="button" onClick={() => setReceiptOpen(true)} className="h-12 rounded-xl bg-slate-100 text-slate-800 text-[13.5px] font-semibold inline-flex items-center justify-center gap-2">
                <Printer className="w-4 h-4" />{t('patients.wizard.viewReceipt')}
              </button>
              <button type="button" onClick={handleClose} className="h-12 rounded-xl bg-slate-900 text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2">
                <Check className="w-4 h-4" />{t('common.finish')}
              </button>
            </div>
          </div>
          );
        })()}
        {/* STEP 4: compact hisob-faktura. Full paper opens in NewPatientReceiptOverlay. */}
        {!walkIn && step === 4 && !isPhone && (
          <div className="flex-1 overflow-y-auto w-full p-3 sm:p-4 bg-slate-50/50" data-new-patient-receipt="compact-v1">
            <div className="max-w-lg mx-auto space-y-3">
              <div className="bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2.5 flex items-center gap-3">
                <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center text-white shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-black text-emerald-900 uppercase tracking-tight">{t('common.success')}</h4>
                  <p className="text-[11px] text-emerald-700 font-medium leading-snug">{t('patients.wizard.successMsg')}</p>
                </div>
              </div>

              <NewPatientReceiptTeaser
                patientName={createdPatient?.full_name}
                dateLabel={receiptDateLabel}
                receiptNo={receiptNo}
                rows={receiptRows}
                dueTotal={receiptDueTotal}
                currency={t('common.currency')}
                invoiceLabel={t('patients.wizard.invoice')}
                openLabel={t('patients.wizard.viewReceipt')}
                totalLabel={t('patients.wizard.totalDebt')}
                onOpen={() => setReceiptOpen(true)}
              />

              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3">
                <div className="flex items-center gap-2.5 mb-2.5">
                  <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center text-white shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 text-left">
                    <p className="text-xs font-black text-blue-900 uppercase tracking-tight">{t('patients.wizard.reminderSystem')}</p>
                    <p className="text-[11px] text-blue-700 font-medium">{t('patients.wizard.connectBot')}</p>
                  </div>
                </div>
                <div className="bg-white px-3 py-2 rounded-lg border border-blue-100 flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-mono text-blue-600 truncate flex-1 font-bold">
                    {getTelegramDeepLink(createdPatient?.id) || t('patients.wizard.botLinkMissing')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const link = getTelegramDeepLink(createdPatient?.id);
                      if (!link) return;
                      navigator.clipboard.writeText(link);
                      toast.success(t('patients.wizard.linkCopied'));
                    }}
                    className="h-8 w-8 shrink-0 rounded-lg text-blue-500 hover:bg-blue-50 flex items-center justify-center"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-col gap-2">
                  <Button
                    type="button"
                    onClick={() => {
                      const link = getTelegramDeepLink(createdPatient?.id);
                      if (!link) return;
                      window.open(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(t('patients.wizard.botPrompt'))}`, '_blank');
                    }}
                    className="w-full bg-blue-600 hover:bg-blue-700 h-10 rounded-xl text-xs font-bold gap-2"
                  >
                    <Share2 className="w-4 h-4" />
                    {t('patients.wizard.sendToTelegram')}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setShowQr(v => !v)}
                    className="w-full flex items-center justify-center gap-2 h-9 rounded-xl border border-blue-200 text-blue-600 text-[11px] font-bold hover:bg-blue-50 transition-colors"
                  >
                    <QrCode className="w-4 h-4" />
                    {showQr ? t('patients.wizard.qrHide') : t('patients.wizard.qrShow')}
                  </button>
                  {showQr && getTelegramDeepLink(createdPatient?.id) && (
                    <div className="flex flex-col items-center gap-1.5 pt-1">
                      <div className="bg-white p-2 rounded-xl border border-blue-100">
                        <QRCodeSVG
                          id="flow-qr-svg"
                          value={getTelegramDeepLink(createdPatient?.id)}
                          size={128}
                          level="M"
                          includeMargin={false}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
                <button
                  type="button"
                  data-testid="new-patient-receipt-open"
                  onClick={() => setReceiptOpen(true)}
                  className="h-10 px-4 rounded-xl border border-emerald-200 bg-white text-emerald-800 text-xs font-bold hover:bg-emerald-50 inline-flex items-center justify-center gap-2"
                >
                  <Printer className="w-4 h-4" />
                  {t('patients.wizard.viewReceipt')}
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="h-10 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <Check className="w-4 h-4 text-emerald-400" />
                  {t('common.finish')}
                </button>
              </div>
            </div>
          </div>
        )}
        </div>
      </DialogContent>
    </Dialog>

    <NewPatientReceiptOverlay
      open={step === 4 && receiptOpen}
      onClose={closeReceipt}
      onDownload={handleDownloadImage}
      t={t}
      mobile={isPhone}
      patientPhone={createdPatient?.phone || ''}
      clinicInfo={clinicInfo}
      patientName={createdPatient?.full_name}
      dateLabel={receiptDateLabel}
      timeLabel={receiptTimeLabel}
      receiptNo={receiptNo}
      rows={receiptRows}
      treatmentName={createdPlan?.services?.[0]?.service_name || createdPlan?.name || t('patients.wizard.treatmentPlan')}
      doctorName={createdPlan?.doctor_name || resolveAssignedDoctorName(createdPatient, doctors) || ''}
      servicesTotal={receiptServicesTotal}
      discountAmount={appliedDiscountAmount}
      discountPercent={discountPercent}
      advanceTotal={createdPlanAdvanceTotal}
      dueTotal={receiptDueTotal}
      isInstallment={isInstallment}
      installmentMonths={installmentMonths}
      installmentStartDate={installmentStartDate}
      installmentDay={installmentDay}
    />

    {/* ─── Implant Bo'limiga O'tish Taklifi Dialogi ─── */}
    {implantPrompt && (
      <Dialog open={implantPrompt.open} onOpenChange={(open) => !open && setImplantPrompt(null)}>
        <DialogContent className="max-w-md p-0 overflow-hidden rounded-[2rem] border-none shadow-3xl bg-white z-[9999]">
          <div className="bg-gradient-to-r from-teal-500 via-[#1499AD] to-indigo-600 px-6 py-6 text-white text-center relative overflow-hidden">
            <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-3xl shadow-inner border border-white/30 animate-pulse">
              🔩
            </div>
            <DialogTitle className="text-lg font-black uppercase tracking-tight">
              {t('patients.wizard.implantPromptTitle')}
            </DialogTitle>
            <DialogDescription className="text-xs font-bold text-white/80 mt-1">
              {t('patients.wizard.implantPromptDesc')}
            </DialogDescription>
          </div>

          <div className="p-6 space-y-4">
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-2.5">
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-slate-400 uppercase tracking-wider">{t('patients.wizard.patient')}:</span>
                <span className="font-black text-slate-900">{implantPrompt.patientName}</span>
              </div>
              {implantPrompt.teeth && (
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-slate-400 uppercase tracking-wider">{t('appointments.toothNumber')}:</span>
                  <span className="font-black text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-lg border border-teal-200 font-mono">
                    #{implantPrompt.teeth}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-slate-400 uppercase tracking-wider">{t('common.status')}:</span>
                <span className="font-black text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-lg border border-amber-300 flex items-center gap-1">
                  ⚠️ {t('implants.desktop.needsEntry')}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 text-center leading-relaxed">
              {t('patients.wizard.implantPromptBody')}
            </p>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setImplantPrompt(null);
                  onClose();
                  navigate('/implants');
                }}
                className="flex-1 h-12 rounded-2xl bg-gradient-to-r from-teal-500 to-[#1499AD] hover:opacity-95 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-teal-500/25 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>{t('common.continue')}</span>
                <span>→</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setImplantPrompt(null);
                  setStep(4);
                }}
                className="h-12 px-6 rounded-2xl border-2 border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 font-bold text-xs uppercase tracking-wider active:scale-95 transition-all cursor-pointer"
              >
                {t('patients.wizard.implantLater')}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    )}
  </>
  );
}
