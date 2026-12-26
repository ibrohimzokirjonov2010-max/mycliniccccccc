import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useBackClose } from '@/hooks/useBackClose';
import { BackClose } from '@/hooks/useBackClose';
import { createPortal } from 'react-dom';
import {
  Check, Plus, Printer, X,
  ChevronRight, LayoutGrid, Clock, Image as ImageIcon, CloudUpload, FileText, Calendar,
} from 'lucide-react';
import { toast } from 'sonner';
import { SurfaceDiagram } from '@/components/patients/ToothSurfaceOverlay';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { useTranslation } from '@/i18n/LanguageContext';
import { cn, currencySuffix, formatCurrency, formatMoneyAmount, resolveDoctorId } from '@/lib/utils';
import { clinicianDisplayName, isTreatingClinician } from '@/lib/treatingDoctor';
import {
  ADULT_LOWER_ROW,
  ADULT_UPPER_ROW,
  CHILD_LOWER_ROW,
  CHILD_UPPER_ROW,
  fdiChartImageFlip,
  fdiCrownDown,
  fdiGridTemplate,
  fdiLengthWeight,
  fdiWidthWeight,
  internalIdToFdi,
} from '@/lib/fdiNotation';
import { getToothIllustrationSrc, matchIllustrationKind } from '@/utils/toothIllustration';
import { compressClinicalImage } from '@/utils/imageUpload';
import { displayServiceName, formatDoctorName } from '@/lib/displayText';
import { implantStatusLabel, normalizeImplantStatus } from '@/lib/implantStatus';
import { toothGroupBilling, toothGroupCharge, withOncePricing } from '@/lib/toothPlanCharge';
import { isPlanLocked, PLAN_LOCKED_ADD_PROMPT } from '@/lib/planLock';
import { dentitionSwitchSelection, dentitionToothWarning } from '@/lib/dentitionGuard';
import { planDraftError } from '@/lib/planDraft';
import { createSubmitLock } from '@/lib/submitLock';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { syncPatientBalance } from '@/lib/treatmentDelete';
import { isCompletedVisitStatus } from '@/lib/clinicTime';
import { findCatalogService, parsePriceInput } from '@/lib/quickAddPricing';
import JawChoice from '@/components/patients/JawChoice';
import {
  buildJawPlanLines,
  expandJawToothNumbers,
  jawFamilyTitle,
  jawFromFdi,
  jawIllustration,
  jawLegendKind,
  jawMarkForService,
  jawServiceName,
  priceForJawService,
} from '@/lib/jawServices';
import { tashkentToday } from '@/lib/clinicTime';

const ADULT_UPPER = ADULT_UPPER_ROW;
const ADULT_LOWER = ADULT_LOWER_ROW;
const CHILD_UPPER = CHILD_UPPER_ROW;
const CHILD_LOWER = CHILD_LOWER_ROW;

const LEGEND = [
  { id: 'caries', color: '#E11D48' },
  { id: 'plomba', color: '#2563EB' },
  { id: 'endo', color: '#7C3AED' },
  { id: 'sirkon', color: '#CA8A04' },
  { id: 'implant', color: '#64748B' },
  { id: 'missing', color: '#94A3B8' },
  { id: 'breket', color: '#DB2777' },
  { id: 'protez', color: '#0F766E' },
  { id: 'babochka', color: '#C2410C' },
];

const QUICK = [
  { id: 'caries', service: 'Karies' }, // i18n-allow: stored clinical status
  { id: 'plomba', service: 'Plomba' },
  { id: 'endo', service: 'Kanal davolash' }, // i18n-allow: stored clinical status
  { id: 'sirkon', service: 'Sirkon toj' },
  { id: 'implant', service: 'Implant' },
  { id: 'missing', service: 'Tish olish' },
  { id: 'breket', service: 'Breket', jaw: 'breket' },
  { id: 'protez', service: 'Protez', jaw: 'protez' },
  { id: 'babochka', service: 'Babochka protez', jaw: 'babochka' },
];

function ToothGlyph({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M7 3c-2.5 0-4 2-4 4.5 0 2 .8 3.4 1.5 5 .7 1.7.9 3.6 1.3 5.6.3 1.6.9 2.9 2 2.9 1.4 0 1.6-2.2 2-4 .3-1.4.9-2.5 2.2-2.5s1.9 1.1 2.2 2.5c.4 1.8.6 4 2 4 1.1 0 1.7-1.3 2-2.9.4-2 .6-3.9 1.3-5.6.7-1.6 1.5-3 1.5-5C21 5 19.5 3 17 3c-2 0-3 1-5 1S9 3 7 3z" />
    </svg>
  );
}

// i18n-allow: stored clinical status
const GROUP_PRICE_LABEL = { bridge: 'Ko‘prik (protez)', same: 'Plomba', implant: 'Implant' };
const GROUP_PRICE_KIND = { bridge: 'sirkon', same: 'plomba', implant: 'implant' };

const KIND_COLOR = Object.fromEntries(LEGEND.map((k) => [k.id, k.color]));

const TOOTH_NAME_KEYS = {
  1: 'toothChart.names.centralIncisor',
  2: 'toothChart.names.lateralIncisor',
  3: 'toothChart.names.canine',
  4: 'toothChart.names.firstPremolar',
  5: 'toothChart.names.secondPremolar',
  6: 'toothChart.names.firstMolar',
  7: 'toothChart.names.secondMolar',
  8: 'toothChart.names.wisdom',
};

function legendOf(kind) {
  if (!kind || kind === 'healthy') return null;
  if (kind === 'metal-keramika' || kind === 'protez-syomniy' || kind === 'protez-babochka') return 'sirkon';
  if (kind === 'protez-implant') return 'implant';
  if (kind === 'shtift') return 'endo';
  return LEGEND.some((k) => k.id === kind) ? kind : null;
}

function isDoneStatus(status) {
  const s = String(status || '').toLowerCase().trim();
  // i18n-allow: stored clinical status
  return s === 'completed' || s === 'bajarildi' || s === 'bajarilgan' || s === 'paid' || s === 'done' || s === 'yakunlangan' || s === 'yakunlandi';
}

function serviceIsDone(svc, plan) {
  if (svc?.completed === true) return true;
  if (isDoneStatus(svc?.status) || isDoneStatus(svc?.payment_status)) return true;
  if (svc?.status || svc?.payment_status) return false;
  return isDoneStatus(plan?.status);
}

function tokenToFdi(raw) {
  const text = String(raw || '').trim().replace(/^#/, '');
  if (!text) return '';
  const internal = internalIdToFdi(text);
  if (internal) return internal;
  const digits = text.replace(/[^\d]/g, '');
  return digits.length >= 2 ? digits : '';
}

function flattenPlanServices(plan) {
  const raw = Array.isArray(plan?.services) ? plan.services : [];
  const rows = [];
  if (!raw.length) {
    if (plan?.tooth_number || plan?.name) {
      rows.push({
        service_name: plan.name || plan.title || '',
        status: plan.status,
        price: plan.total_price,
        tooth_number: plan.tooth_number,
        notes: plan.notes,
        category: plan.category,
        path: null,
      });
    }
    return rows;
  }
  raw.forEach((item, parent) => {
    if (item && Array.isArray(item.items)) {
      item.items.forEach((svc, itemIndex) => {
        rows.push({
          ...svc,
          service_name: svc.service_name || svc.name || item.service_name || plan.name,
          tooth_number: svc.tooth_number || svc.tooth_id || svc.tooth || item.tooth_number || item.tooth_id || item.tooth || plan.tooth_number,
          status: svc.status || item.status,
          payment_status: svc.payment_status || item.payment_status,
          price: svc.price ?? item.price,
          notes: svc.notes || item.notes || '',
          category: svc.category || item.category || plan.category,
          path: { parent, item: itemIndex },
        });
      });
      return;
    }
    if (!item) return;
    rows.push({
      ...item,
      service_name: item.service_name || item.name || plan.name,
      tooth_number: item.tooth_number || item.tooth_id || item.tooth || plan.tooth_number,
      category: item.category || plan.category,
      notes: item.notes || '',
      path: { parent, item: null },
    });
  });
  return rows;
}

function parseSurfaces(text) {
  const m = String(text || '').match(/yuza:\s*([vmodl,\s]+)/i);
  if (!m) return [];
  const out = m[1].split(/[,\s]+/).map((s) => s.trim().toUpperCase()).filter((s) => ['V', 'M', 'O', 'D', 'L'].includes(s));
  return ['V', 'M', 'O', 'D', 'L'].filter((s) => out.includes(s));
}

// Faqat "Yuza: ..." dan iborat (xizmatsiz) eski yozuvlar — reja/tarix sifatida ko'rsatilmaydi.
function isSurfaceOnlyRecord(rec) {
  if (rec.condition || rec.treatment) return false;
  const rest = String(rec.notes || '').replace(/yuza:\s*[vmodl,\s]*/ig, '').replace(/[.\s]+/g, '');
  return rest === '';
}

// Yuzaga chiziladigan xizmatlar (qolganlari butun tish belgisi bilan ko'rsatiladi).
const WHOLE_TOOTH_KINDS = new Set(['implant', 'sirkon', 'missing', 'endo', 'breket', 'protez', 'babochka']);
function surfaceColorMap(entries) {
  const map = {};
  [...(entries || [])]
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    .forEach((e) => {
      if (!e.surfaces?.length || WHOLE_TOOTH_KINDS.has(e.kind)) return;
      const color = KIND_COLOR[e.kind] || '#64748B';
      e.surfaces.forEach((sf) => { map[sf] = color; });
    });
  return map;
}


function fmtDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

function money(n) {
  const v = Number(n) || 0;
  if (v <= 0) return null;
  return formatCurrency(v);
}

function toothTitle(fdi, t) {
  const n = Number(fdi);
  const pos = n % 10;
  const q = Math.floor(n / 10);
  const jaw = q === 1 || q === 2 || q === 5 || q === 6 ? t('toothChart.upperShort') : t('toothChart.lowerShort');
  const side = q === 1 || q === 4 || q === 5 || q === 8 ? t('toothChart.rightShort') : t('toothChart.leftShort');
  const raw = t(TOOTH_NAME_KEYS[pos] || 'toothChart.toothWord');
  const named = raw.charAt(0).toUpperCase() + raw.slice(1);
  const title = /tish$/i.test(named) || named.toLowerCase() === t('toothChart.toothWord') ? named : t('toothChart.namedTooth', { name: named });
  return t('toothChart.toothTitle', { name: title, jaw, side });
}

function withSurfaceNote(notes, surfaces) {
  const base = String(notes || '')
    .replace(/yuza:\s*[vmodl,\s]*/ig, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\.\s*\./g, '.')
    .trim()
    .replace(/[.\s]+$/, '');
  // i18n-allow: stored clinical status
  const tag = surfaces.length ? `Yuza: ${surfaces.join(', ')}` : '';
  return [base, tag].filter(Boolean).join('. ');
}

function patchServiceNotes(services, servicePath, nextNotes) {
  return (services || []).map((svc, index) => {
    if (Array.isArray(svc?.items)) {
      return {
        ...svc,
        items: svc.items.map((inner, itemIndex) => (
          servicePath?.parent === index && servicePath?.item === itemIndex
            ? { ...inner, notes: nextNotes }
            : inner
        )),
      };
    }
    if (servicePath?.parent === index && servicePath?.item == null) {
      return { ...svc, notes: nextNotes };
    }
    return svc;
  });
}

function patientAgeYears(patient, today = new Date()) {
  const raw = patient?.birth_date;
  if (raw != null && String(raw).trim()) {
    const dateStr = String(raw).trim();
    if (/^\d{4}$/.test(dateStr)) return today.getFullYear() - parseInt(dateStr, 10);
    const parsed = new Date(dateStr);
    if (!Number.isNaN(parsed.getTime())) {
      let age = today.getFullYear() - parsed.getFullYear();
      const month = today.getMonth() - parsed.getMonth();
      if (month < 0 || (month === 0 && today.getDate() < parsed.getDate())) age -= 1;
      return age;
    }
    const yearMatch = dateStr.match(/\d{4}/);
    if (yearMatch) return today.getFullYear() - parseInt(yearMatch[0], 10);
  }
  const numeric = Number(patient?.age);
  if (Number.isFinite(numeric) && numeric >= 0 && numeric < 130) return Math.floor(numeric);
  return null;
}

function dentitionForAge(age) {
  if (age == null) return 'adult';
  return age < 12 ? 'child' : 'adult';
}

function dentitionHint(age, t) {
  if (age == null) return '';
  if (age < 12) return t('toothChart.agePrimary', { age });
  return t('toothChart.agePermanent', { age });
}

function collectEntries(plans, implants, toothRecords, t, language) {
  const byTooth = {};
  const add = (fdiRaw, entry) => {
    String(fdiRaw || '').split(/[,·]/).forEach((part) => {
      const fdi = tokenToFdi(part);
      if (!fdi) return;
      if (!byTooth[fdi]) byTooth[fdi] = [];
      byTooth[fdi].push(entry);
    });
  };

  (plans || []).forEach((plan) => {
    flattenPlanServices(plan).forEach((svc) => {
      const blob = `${svc.service_name || svc.name || plan.name || ''} ${svc.category || ''} ${plan.category || ''}`;
      const jawMark = jawMarkForService(svc, plan);
      const jawScope = jawMark?.scope || null;
      const jawKind = jawMark?.family || null;
      const illustration = jawKind ? jawIllustration(jawKind) : matchIllustrationKind(blob, svc.category || plan.category);
      const kind = jawKind ? jawLegendKind(jawKind) : legendOf(illustration);
      const entry = {
        kind,
        illustration: illustration || kind,
        done: serviceIsDone(svc, plan),
        name: displayServiceName(svc.service_name || svc.name || plan.name || kind || t('toothChart.recordFallback')),
        price: Number(svc.price || svc.cost || 0),
        doctor: formatDoctorName(plan.doctor_name || ''),
        date: svc.completion_date || plan.updated_date || plan.updated_at || plan.created_date || plan.date,
        planId: plan.id,
        servicePath: svc.path,
        surfaces: parseSurfaces(svc.notes || '').length ? parseSurfaces(svc.notes || '') : parseSurfaces(plan.notes || ''),
        notes: svc.notes || '',
      };
      if (jawScope && jawKind) {
        const chargeKey = `${plan.id || ''}:${entry.name}:${jawScope}`;
        expandJawToothNumbers(jawScope).forEach((fdi) => {
          add(fdi, { ...entry, chargeKey });
        });
        return;
      }
      add(svc.tooth_number || plan.tooth_number, entry);
    });
  });

  (implants || []).forEach((imp) => {
    const nums = Array.isArray(imp.tooth_numbers)
      ? imp.tooth_numbers
      : String(imp.tooth_numbers || imp.tooth_number || '').split(',');
    const statusCode = normalizeImplantStatus(imp.lifecycle_status || imp.status);
    nums.forEach((num) => add(num, {
      kind: 'implant',
      illustration: 'implant',
      done: statusCode === 'completed',
      statusCode,
      statusLabel: implantStatusLabel(statusCode, language),
      name: t('toothChart.legend.implant'),
      price: 0,
      doctor: formatDoctorName(imp.doctor || imp.doctor_name || ''),
      date: imp.placement_date || imp.created_date,
      planId: null,
      surfaces: [],
      notes: '',
    }));
  });

  (toothRecords || []).forEach((rec) => {
    if (isSurfaceOnlyRecord(rec)) return;
    const blob = `${rec.condition || ''} ${rec.treatment || ''} ${rec.notes || ''}`;
    const illustration = matchIllustrationKind(blob);
    const kind = legendOf(illustration);
    const finding = /\[finding\]/i.test(String(rec.notes || ''));
    add(rec.tooth_number, {
      kind,
      illustration: illustration || kind,
      finding,
      recordId: rec.id,
      done: finding ? false : (isDoneStatus(rec.status) || !/reja|plan/i.test(String(rec.status || ''))),
      name: displayServiceName(rec.treatment || rec.condition || rec.notes || kind || t('toothChart.recordFallback')),
      price: finding ? 0 : Number(rec.price || 0),
      doctor: formatDoctorName(rec.doctor || ''),
      date: rec.updated_date || rec.created_date,
      planId: null,
      surfaces: parseSurfaces(rec.notes),
      notes: rec.notes || '',
    });
  });

  return byTooth;
}

function primaryEntry(entries, filter) {
  const list = (entries || []).filter((e) => {
    if (!e.kind) return false;
    if (filter === 'plan') return !e.done && !e.finding;
    if (filter === 'done') return e.done && !e.finding;
    return true;
  });
  if (!list.length) return null;
  const rank = { implant: 8, missing: 7, breket: 6, babochka: 6, protez: 6, sirkon: 5, endo: 4, plomba: 3, caries: 2 };
  return [...list].sort((a, b) => (rank[b.kind] || 0) - (rank[a.kind] || 0))[0];
}

function mentionsTooth(text, fdi) {
  return new RegExp(`(^|[^\\d])${fdi}([^\\d]|$)`).test(String(text || ''));
}

export default function ToothChartCard({
  patient,
  plans = [],
  payments = [],
  appointments = [],
  doctors = [],
  services = [],
  implants = [],
  toothRecords = [],
  onReload,
  onBookAppointment,
  sheetOffset = 0,
  fullArch = false,
  search = '',
  sideRailId = '',
}) {
  const { user } = useAuth();
  const { t, language } = useTranslation();
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  const [wideDesktop, setWideDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches);
  const ageYears = patientAgeYears(patient);
  const dentitionTouched = useRef(false);
  const [dentition, setDentition] = useState(() => dentitionForAge(patientAgeYears(patient)));
  const [filter, setFilter] = useState('all');
  const multi = false;
  const [fullTools, setFullTools] = useState(false);
  const [selected, setSelected] = useState([]);
  const [active, setActive] = useState(null);
  const [surfaces, setSurfaces] = useState([]);
  const [doctorOverride, setDoctorOverride] = useState('');
  const [groupAction, setGroupAction] = useState('breket');
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);
  const planSaveLockRef = useRef(createSubmitLock());
  const [jawPrompt, setJawPrompt] = useState(null);
  const [confirmAsk, setConfirmAsk] = useState(null);
  // Katalogda narxi yo'q xizmat: narxni qo'lda kiritish so'rovi.
  const [priceAsk, setPriceAsk] = useState(null);
  const [xrays, setXrays] = useState([]);
  const [viewer, setViewer] = useState(null);
  const archScrollRef = useRef(null);
  const [archHalf, setArchHalf] = useState('right');

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const wide = window.matchMedia('(min-width: 1280px)');
    const onChange = () => {
      setPhone(mq.matches);
      setWideDesktop(wide.matches);
    };
    mq.addEventListener('change', onChange);
    wide.addEventListener('change', onChange);
    return () => {
      mq.removeEventListener('change', onChange);
      wide.removeEventListener('change', onChange);
    };
  }, []);

  const useExternalRail = Boolean(sideRailId) && wideDesktop && !phone;
  const [railNode, setRailNode] = useState(null);
  useLayoutEffect(() => {
    if (!useExternalRail) {
      setRailNode(null);
      return;
    }
    setRailNode(document.getElementById(sideRailId));
  }, [useExternalRail, sideRailId]);

  useEffect(() => {
    if (!active || phone || wideDesktop) return;
    const panel = document.querySelector('[data-tooth-panel]');
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    const fullyIn = rect.top >= 72 && rect.bottom <= window.innerHeight - 12;
    if (fullyIn) return;
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [active, phone, wideDesktop]);

  const loadXrays = useCallback(async () => {
    if (!patient?.id) return;
    try {
      const rows = await base44.entities.Xray.filter({ patient_id: patient.id }, '-created_date', 200);
      setXrays(rows || []);
    } catch {
      setXrays([]);
    }
  }, [patient?.id]);

  useEffect(() => { loadXrays(); }, [loadXrays]);

  useEffect(() => {
    dentitionTouched.current = false;
    setDentition(dentitionForAge(patientAgeYears(patient)));
  }, [patient?.id]);

  useEffect(() => {
    if (dentitionTouched.current) return;
    setDentition(dentitionForAge(ageYears));
  }, [patient?.id, patient?.birth_date, patient?.age, ageYears]);

  const pricedPlans = useMemo(() => withOncePricing(plans), [plans]);
  const byTooth = useMemo(
    () => collectEntries(pricedPlans, implants, toothRecords, t, language),
    [pricedPlans, implants, toothRecords, t, language],
  );

  const upper = dentition === 'child' ? CHILD_UPPER : ADULT_UPPER;
  const lower = dentition === 'child' ? CHILD_LOWER : ADULT_LOWER;

  const entryFor = useCallback((fdi) => primaryEntry(byTooth[String(fdi)], filter), [byTooth, filter]);

  const summary = useMemo(() => {
    const teeth = new Set([...upper, ...lower].map(String));
    let done = 0;
    let planned = 0;
    let plannedSum = 0;
    const seenCharges = new Set();
    teeth.forEach((fdi) => {
      const list = byTooth[fdi] || [];
      if (list.some((e) => e.done && !e.finding)) done += 1;
      const open = list.filter((e) => !e.done && !e.finding);
      if (open.length) {
        planned += 1;
        open.forEach((entry) => {
          if (entry.chargeKey) {
            if (seenCharges.has(entry.chargeKey)) return;
            seenCharges.add(entry.chargeKey);
          }
          plannedSum += Number(entry.price) || 0;
        });
      }
    });
    const dateKey = (value) => {
      const raw = String(value || '');
      const iso = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
      if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
      const dmy = raw.match(/(\d{2})\.(\d{2})\.(\d{4})/);
      if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
      const parsed = new Date(raw);
      if (Number.isNaN(parsed.getTime())) return '';
      return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
    };
    const dates = (appointments || [])
      .filter((visit) => isCompletedVisitStatus(visit?.status))
      .map((visit) => visit.date || visit.appointment_date)
      .map(dateKey)
      .filter(Boolean)
      .sort();
    const lastVisit = dates.length ? dates[dates.length - 1] : null;
    return { done, planned, plannedSum, lastVisit };
  }, [byTooth, appointments, plans, patient?.last_visit, upper, lower]);

  const plannedItem = useMemo(() => {
    const pool = [];
    Object.entries(byTooth).forEach(([fdi, list]) => {
      list.filter((e) => !e.done).forEach((e) => pool.push({ fdi, ...e }));
    });
    if (active) {
      const mine = pool.find((e) => e.fdi === String(active));
      if (mine) return mine;
    }
    return pool[0] || null;
  }, [byTooth, active]);

  const history = useMemo(() => {
    if (!active) return [];
    const fdi = String(active);
    const rows = (byTooth[fdi] || []).map((e, i) => ({
      id: `${e.planId || 'rec'}-${i}`,
      color: KIND_COLOR[e.kind] || '#64748B',
      title: e.surfaces?.length ? `${e.name} (${e.surfaces.join(', ')})` : e.name,
      kind: e.kind,
      note: withSurfaceNote(String(e.notes || e.note || '').replace(/\[finding\]\s*/i, ''), []),
      price: e.price,
      open: !e.done,
      doctor: formatDoctorName(e.doctor || ''),
      status: e.statusLabel || (e.done ? t('toothChart.statusDone') : t('toothChart.statusPlan')),
      dateLabel: fmtDate(e.date),
      date: e.date || '',
    }));
    (payments || []).forEach((p) => {
      const type = String(p.type || '').toLowerCase();
      if (type === 'debt' || type === 'discount') return;
      const notes = String(p.notes || '');
      if (/linked to plan/i.test(notes)) return;
      const blob = `${p.category || ''} ${notes} ${p.tooth_number || ''}`;
      if (!mentionsTooth(blob, fdi)) return;
      rows.push({
        id: `pay-${p.id}`,
        color: '#0F172A',
        title: p.category || p.service_name || p.type || t('toothChart.payment'),
        price: p.amount,
        doctor: formatDoctorName(p.doctor_name || ''),
        status: p.type || t('toothChart.paymentLower'),
        dateLabel: fmtDate(p.date),
        date: p.date || '',
      });
    });
    return rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }, [active, byTooth, payments, t]);

  const toothXrays = useMemo(() => (
    xrays.filter((x) => String(x.tooth_number || '') === String(active))
  ), [xrays, active]);


  const toggleSurface = (s) => {
    if (!active) return;
    const next = surfaces.includes(s) ? surfaces.filter((x) => x !== s) : [...surfaces, s];
    // Faqat tanlov: saqlash xizmat/yozuv qo'shilganda shu yuzalar bilan bo'ladi.
    setSurfaces(['V', 'M', 'O', 'D', 'L'].filter((x) => next.includes(x)));
  };

  const onTooth = (fdi) => {
    if (multi) {
      setSelected((prev) => (prev.includes(fdi) ? prev.filter((n) => n !== fdi) : [...prev, fdi]));
      setActive(null);
      return;
    }
    setActive(fdi);
    setSurfaces([]);
    setNoteOpen(false);
  };

  // Narx Services katalogidan: nom -> sinonim -> kategoriya bo'yicha; shifokorga alohida narx bo'lsa o'sha.
  const resolveCatalog = (label, kindHint = '') => findCatalogService(services, label, {
    kindHint,
    doctorId: doctorFields().doctor_id,
  });
  const catalogPrice = (label, kindHint = '') => resolveCatalog(label, kindHint).price;

  // Shifokor: qo'lda tanlangan -> bemorning biriktirilgan shifokori (yoki rejalaridagi) -> kirgan foydalanuvchi faqat shifokor bo'lsa.
  const doctorFields = () => {
    const list = doctors || [];
    const pick = (id) => (id ? list.find((d) => String(d.id) === String(id)) : null);
    let doc = pick(doctorOverride);
    if (!doc) doc = pick(resolveDoctorId(patient, plans, list, null, false));
    if (!doc && user?.id && isTreatingClinician(user)) doc = pick(user.id) || { id: user.id, full_name: clinicianDisplayName(user) };
    return {
      doctor_id: doc?.id || '',
      doctor_name: clinicianDisplayName(doc),
    };
  };

  const visibleJawTeeth = (scope) => {
    const child = dentition === 'child';
    return expandJawToothNumbers(scope).filter((fdi) => {
      const quad = Math.floor(Number(fdi) / 10);
      return child ? quad >= 5 : quad >= 1 && quad <= 4;
    });
  };

  const saveFinding = async (fdi, serviceName, kindHint) => {
    const tooth = String(fdi);
    // i18n-allow: stored clinical status
    const surfaceNote = surfaces.length && tooth === String(active) ? `Yuza: ${surfaces.join(', ')}` : '';
    const existing = (toothRecords || []).find((row) => (
      String(row.tooth_number) === tooth
      && /\[finding\]/i.test(String(row.notes || ''))
      && (row.condition === kindHint || row.treatment === serviceName)
    ));
    const payload = {
      patient_id: patient.id,
      clinic_id: patient.clinic_id || user?.clinic_id || 'default_clinic',
      tooth_number: tooth,
      condition: kindHint || '',
      treatment: serviceName,
      notes: ['[finding]', surfaceNote].filter(Boolean).join(' '),
    };
    if (existing?.id) await base44.entities.ToothRecord.update(existing.id, payload, { silent: true });
    else await base44.entities.ToothRecord.create(payload, { silent: true });
  };

  const markFindings = async (fdis, serviceName, kindHint) => {
    if (!patient?.id || patient.id === 'patient-y2ii8ynf2') return;
    const teeth = [...new Set((fdis || []).map((fdi) => String(fdi)).filter(Boolean))];
    if (!teeth.length) return;
    setBusy(true);
    try {
      for (const fdi of teeth) {
        await saveFinding(fdi, serviceName, kindHint);
      }
      toast.success(t('toothChart.statusSaved'));
      setNoteOpen(false);
      setNoteText('');
      setJawPrompt(null);
      if (onReload) await onReload();
    } catch (err) {
      console.error(err);
      toast.error(t('toothChart.statusSaveFailed'));
    } finally {
      setBusy(false);
    }
  };

  const appendLinesToActivePlan = async (lines, total, opts = {}) => {
    if (!patient?.id || patient.id === 'patient-y2ii8ynf2') return;
    if (!planSaveLockRef.current.tryAcquire()) return;
    try {
    const doc = doctorFields();
    if (!doc.doctor_id) {
      toast.error(t('toothChart.noDoctor'));
      return;
    }
    const rows = (lines || []).map((row) => ({
      ...row,
      tooth: row.tooth || row.tooth_number,
      status: row.status || (opts.completed ? 'completed' : 'planned'),
      ...(opts.completed ? { completed: true } : {}),
    }));
    const toothLabel = [];
    rows.forEach((row) => {
      const label = String(row.tooth_number || '').trim();
      if (label && !toothLabel.includes(label)) toothLabel.push(label);
    });
    const serviceNames = [...new Set(rows.map((row) => String(row.service_name || '').trim()).filter(Boolean))];
    const shownNames = serviceNames.slice(0, 2).join(', ') + (serviceNames.length > 2 ? ` ${t('toothChart.moreServices', { count: serviceNames.length - 2 })}` : '');
    // i18n-allow: stored clinical status
    const planName = [shownNames || 'Davolash rejasi', toothLabel.length ? `· ${toothLabel.join(', ')}` : ''].filter(Boolean).join(' ');
    const planTotal = Number(total) || 0;
    const draftError = planDraftError(rows, planTotal);
    if (draftError) {
      toast.error(draftError);
      return;
    }
    // Saqlangan reja qulflangan: unga xizmat qo'shilmaydi. Har doim YANGI reja yaratiladi.
    const hasSavedPlan = (plans || []).some((existing) => isPlanLocked(existing));
    if (hasSavedPlan && !opts.skipLock) {
      setConfirmAsk({
        title: t('toothChart.newPlan'),
        body: PLAN_LOCKED_ADD_PROMPT,
        confirmLabel: t('toothChart.createNewPlan'),
        onConfirm: () => appendLinesToActivePlan(lines, total, { ...opts, skipLock: true }),
      });
      return;
    }
    setBusy(true);
    try {
      const plan = await base44.entities.TreatmentPlan.create({
        name: planName,
        patient_id: patient.id,
        patient_name: patient.full_name || '',
        doctor_id: doc.doctor_id,
        doctor_name: doc.doctor_name || '',
        status: opts.completed ? 'completed' : 'planned',
        priority: 'medium',
        tooth_number: toothLabel.join(', '),
        services: rows,
        total_price: planTotal,
        discount_percent: 0,
        discount_amount: 0,
        // i18n-allow: stored clinical status
        notes: `Davolash rejasi: ${toothLabel.join(', ')}`,
        installment_plan: null,
      }, { silent: true });
      if (planTotal > 0 && plan?.id) {
        const debt = await base44.entities.Payment.create({
          patient_id: patient.id,
          patient_name: patient.full_name || '',
          doctor_id: doc.doctor_id,
          type: 'Debt',
          // i18n-allow: stored clinical status
          category: `Reja: ${toothLabel.join(', ')}`,
          amount: planTotal,
          method: '—',
          date: tashkentToday(),
          notes: `Linked to Plan: ${plan.id}`,
        }, { silent: true });
        await syncPatientBalance(patient.id, {
          payments: [...(payments || []), debt].filter(Boolean),
          plans: [...(plans || []), plan].filter(Boolean),
          silent: true,
        });
      }
      if (opts.removeRecordId) {
        try {
          await base44.entities.ToothRecord.delete(opts.removeRecordId);
        } catch (err) {
          console.error(err);
          toast.warning(t('toothChart.recordRemoveFailed'));
        }
      }
      toast.success(opts.completed ? t('toothChart.planCompletedToast', { name: plan?.name || planName }) : t('toothChart.planCreated', { name: plan?.name || planName }));
      setNoteOpen(false);
      setNoteText('');
      setJawPrompt(null);
      if (onReload) await onReload();
    } catch (err) {
      console.error(err);
      toast.error(t('toothChart.planCreateFailed'));
    } finally {
      setBusy(false);
    }
    } finally {
      planSaveLockRef.current.release();
    }
  };

  // Narxi yo'q qatorlar uchun narxni qo'lda kiritishni so'raydi, so'ng yangi rejaga qo'shadi.
  const submitPlanLines = async (lines, opts = {}) => {
    const missing = (lines || [])
      .map((line, index) => [line, index])
      .filter(([line]) => !(Number(line.price) > 0));
    if (missing.length && !opts.allowZero) {
      setPriceAsk({
        title: t('toothChart.priceMissingEnter', { label: t('toothChart.priceUnset') }),
        items: missing.map(([line, index]) => ({
          key: String(index),
          label: [line.service_name, line.tooth_number].filter(Boolean).join(' · '),
        })),
        onSubmit: (values) => submitPlanLines(
          lines.map((line, index) => (values[String(index)]
            ? { ...line, price: values[String(index)], price_source: 'manual' }
            : line)),
          opts,
        ),
        onSkip: () => submitPlanLines(lines, { ...opts, allowZero: true }),
      });
      return;
    }
    const total = (lines || []).reduce((sum, line) => sum + (Number(line.price) || 0), 0);
    await appendLinesToActivePlan(lines, total, opts);
  };

  const addToActivePlan = async (fdis, serviceName, kindHint, billing = 'each', opts = {}) => {
    const teeth = (fdis || []).map(String).filter(Boolean);
    if (!teeth.length) return;
    const outside = teeth.find((fdi) => dentitionToothWarning(fdi, dentition));
    if (outside) {
      toast.warning(dentitionToothWarning(outside, dentition));
      return;
    }
    const found = resolveCatalog(opts.priceLabel || serviceName, kindHint);
    const manual = Number(opts.manualPrice) || 0;
    const price = found.price || manual;
    const lineName = found.service?.name || serviceName;
    if (!(price > 0) && !opts.allowZero) {
      setPriceAsk({
        title: t('toothChart.priceMissingEnter', { label: t('toothChart.priceUnset') }),
        items: [{
          key: 'unit',
          label: `${lineName} · ${teeth.join(', ')}${billing === 'once' ? ` ${t('toothChart.onceBilling')}` : teeth.length > 1 ? ` ${t('toothChart.eachToothBilling')}` : ''}`,
        }],
        onSubmit: (values) => addToActivePlan(fdis, serviceName, kindHint, billing, { ...opts, manualPrice: values.unit }),
        onSkip: () => addToActivePlan(fdis, serviceName, kindHint, billing, { ...opts, allowZero: true }),
      });
      return;
    }
    const charge = toothGroupCharge(price, teeth.length, billing);
    // i18n-allow: stored clinical status
    const surfaceNote = surfaces.length ? `Yuza: ${surfaces.join(', ')}` : '';
    const lines = teeth.map((fdi, index) => ({
      service_id: found.service?.id || undefined,
      service_name: lineName,
      tooth_number: fdi,
      price: charge.linePrices[index] || 0,
      price_source: found.price ? 'catalog' : (manual ? 'manual' : 'missing'),
      status: 'planned',
      category: kindHint || '',
      notes: surfaceNote,
    }));
    await appendLinesToActivePlan(lines, charge.total);
  };

  // Tezkor qo'shish: xizmat katalog narxi bilan yangi rejaga tushadi (narx bo'lmasa - qo'lda kiritiladi).
  const quickAdd = (item) => {
    if (!active) return;
    const dentitionWarning = dentitionToothWarning(active, dentition);
    if (dentitionWarning) {
      toast.warning(dentitionWarning);
      return;
    }
    if (item.jaw) {
      openJawPrompt(item.jaw, active, 'plan');
      return;
    }
    addToActivePlan([active], item.service, item.id);
  };

  // Eski narxsiz "tish holati" yozuvi bajarilganda: narx bilan bajarilgan reja yaratiladi.
  const completeFinding = async (item) => {
    const found = resolveCatalog(item.name, item.kind || '');
    const manual = Number(item.manualPrice) || 0;
    const price = found.price || manual;
    if (!(price > 0) && !item.allowZero) {
      setPriceAsk({
        title: t('toothChart.priceMissingEnter', { label: t('toothChart.priceUnset') }),
        items: [{ key: 'unit', label: `${item.name} · ${item.fdi}` }],
        onSubmit: (values) => completeFinding({ ...item, manualPrice: values.unit }),
        onSkip: () => completeFinding({ ...item, allowZero: true }),
      });
      return;
    }
    await appendLinesToActivePlan([{
      service_id: found.service?.id || undefined,
      service_name: found.service?.name || item.name,
      tooth_number: String(item.fdi),
      price,
      price_source: found.price ? 'catalog' : (manual ? 'manual' : 'missing'),
      status: 'completed',
      completed: true,
      category: item.kind || '',
      notes: String(item.notes || '').replace(/\[finding\]\s*/i, ''),
    }], price, { completed: true, removeRecordId: item.recordId });
  };

  const openJawPrompt = (family, fdi, mode = 'finding') => {
    setJawPrompt({
      family,
      title: family === 'babochka'
        ? t('toothChart.legend.babochka')
        : family === 'protez'
          ? t('toothChart.legend.protez')
          : t('toothChart.legend.breket'),
      preset: jawFromFdi(fdi),
      mode,
    });
  };

  const applyJawChoice = async (family, choice, mode) => {
    if (mode === 'plan') {
      const lines = buildJawPlanLines(family, choice, services);
      await submitPlanLines(lines);
      return;
    }
    const scopes = choice === 'both' ? ['upper', 'lower'] : [choice === 'lower' ? 'lower' : 'upper'];
    const teeth = scopes.flatMap((scope) => visibleJawTeeth(scope));
    const label = scopes.length === 1 ? jawServiceName(family, scopes[0]) : jawFamilyTitle(family);
    await markFindings(teeth, label, family);
  };

  const markDone = async (item) => {
    if (!item?.planId) {
      if (item?.finding && item.recordId && item.kind) {
        await completeFinding(item);
        return;
      }
      toast.error(t('toothChart.cannotClose'));
      return;
    }
    const plan = (plans || []).find((p) => p.id === item.planId);
    if (!plan) return;
    const markRow = (svc) => ({ ...svc, status: 'completed', completed: true });
    const services = (plan.services || []).map((svc, index) => {
      if (Array.isArray(svc.items)) {
        return {
          ...svc,
          items: svc.items.map((inner, itemIndex) => (
            item.servicePath && item.servicePath.parent === index && item.servicePath.item === itemIndex
              ? markRow(inner)
              : inner
          )),
        };
      }
      const hit = item.servicePath
        ? item.servicePath.parent === index && item.servicePath.item == null
        : false;
      return hit ? markRow(svc) : svc;
    });
    const allDone = flattenPlanServices({ ...plan, services }).every((row) => row.completed === true || isDoneStatus(row.status) || isDoneStatus(row.payment_status));
    setBusy(true);
    try {
      await base44.entities.TreatmentPlan.update(plan.id, {
        services,
        status: allDone || services.length === 0 ? 'completed' : plan.status,
      }, { silent: true });
      toast.success(t('common.completed'));
      if (onReload) await onReload();
    } catch (err) {
      console.error(err);
      toast.error(t('toothChart.updateFailed'));
    } finally {
      setBusy(false);
    }
  };

  const uploadXray = async (file) => {
    if (!file || !patient?.id || !active) return;
    const dataUrl = await compressClinicalImage(file);
    setBusy(true);
    try {
      await base44.entities.Xray.create({
        patient_id: patient.id,
        image_url: dataUrl,
        // i18n-allow: stored clinical status
        description: `${active}-tish rentgeni`,
        tooth_number: String(active),
        xray_type: 'xray',
        date: tashkentToday(),
      }, { silent: true });
      toast.success(t('toothChart.xrayUploaded'));
      await loadXrays();
    } catch (err) {
      console.error(err);
      toast.error(t('toothChart.xrayUploadFailed'));
    } finally {
      setBusy(false);
    }
  };

  const createRecord = async () => {
    if (!patient?.id || !active) return;
    // i18n-allow: stored clinical status
    const text = noteText.trim() || 'Yangi yozuv';
    // i18n-allow: stored clinical status
    const surfaceNote = surfaces.length ? `Yuza: ${surfaces.join(', ')}` : '';
    setBusy(true);
    try {
      await base44.entities.ToothRecord.create({
        patient_id: patient.id,
        clinic_id: patient.clinic_id || user?.clinic_id || 'default_clinic',
        tooth_number: String(active),
        treatment: text,
        notes: [text, surfaceNote].filter(Boolean).join('. '),
        status: 'planned',
        doctor: doctorFields().doctor_name,
      }, { silent: true });
      toast.success(t('toothChart.recordAdded'));
      setNoteOpen(false);
      setNoteText('');
      if (onReload) await onReload();
    } catch (err) {
      console.error(err);
      toast.error(t('toothChart.recordSaveFailed'));
    } finally {
      setBusy(false);
    }
  };

  const activeEntry = active ? primaryEntry(byTooth[String(active)], 'all') : null;
  const showPanel = !phone;
  const showSheet = phone && (active || (multi && selected.length > 0));
  const doctorLabel = doctorFields().doctor_name || '';
  const query = String(search || '').trim().toLowerCase().replace(/^#/, '');
  const toothMatches = (fdi, entry) => {
    if (!query) return true;
    if (String(fdi).includes(query)) return true;
    return `${entry?.name || ''} ${entry?.kind || ''}`.toLowerCase().includes(query);
  };

  const printChart = () => {
    const node = document.getElementById('tooth-chart-print');
    if (!node) return;
    const host = document.createElement('div');
    host.id = 'tooth-chart-print-host';
    host.appendChild(node.cloneNode(true));
    document.body.appendChild(host);
    document.body.classList.add('printing-tooth-chart');
    const cleanup = () => {
      document.body.classList.remove('printing-tooth-chart');
      host.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
  };

  const full = Boolean(fullArch);
  const renderHalf = (fdis, isUpper) => (
    <div
      className="odonto-quad"
      style={{
        gridTemplateColumns: full
          ? fdis.map((n) => `minmax(0, ${fdiWidthWeight(n)}fr)`).join(' ')
          : phone
            ? fdis.map((n) => `minmax(40px, ${fdiWidthWeight(n)}fr)`).join(' ')
            : fdiGridTemplate(fdis),
      }}
    >
      {fdis.map((n) => {
        const entry = entryFor(n);
        return (
          <ToothCell
            key={n}
            fdi={n}
            isUpper={isUpper}
            entry={entry}
            active={active === n}
            picked={selected.includes(n)}
            dim={!toothMatches(n, entry)}
            onClick={() => onTooth(n)}
          />
        );
      })}
    </div>
  );

  const splitAt = (list) => Math.ceil(list.length / 2);

  const groupUnitPrice = groupAction === 'breket'
    ? priceForJawService(services, 'breket', 'upper')
    : catalogPrice(GROUP_PRICE_LABEL[groupAction] || '', GROUP_PRICE_KIND[groupAction] || '');
  const quickPriceOf = (item) => (item.jaw
    ? priceForJawService(services, item.jaw, 'upper')
    : catalogPrice(item.service, item.id));

  return (
    <div id="tooth-chart-print" className={cn('tooth-chart-root min-w-0 max-w-full overflow-x-hidden', full && 'tooth-chart-full', showSheet && 'is-sheet-open')}>
      <div className={cn('tooth-chart-grid min-w-0', phone && 'grid gap-3', railNode && 'tooth-chart-grid--solo')}>
        <div className="tooth-chart-main min-w-0 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:p-3">
          <div className="tooth-chart-toolbar">
          <div className="flex flex-wrap items-center gap-2">
            {!phone && <h3 className="mr-1 text-sm font-extrabold text-slate-900">{t('toothChart.cardTitle')}</h3>}
            <Seg
              testid="dentition-toggle"
              value={dentition}
              onChange={(id) => {
                dentitionTouched.current = true;
                const next = dentitionSwitchSelection(selected, active, id);
                setDentition(id);
                setSelected(next.selected);
                setActive(next.active);
                setSurfaces([]);
                if (next.dropped) {
                  const dropped = active != null && next.active == null
                    ? active
                    : (selected || []).find((fdi) => !next.selected.includes(fdi));
                  const warning = dentitionToothWarning(dropped, id);
                  if (warning) toast.warning(warning);
                }
              }}
              options={[
                { id: 'adult', label: t('toothChart.adultShort') },
                { id: 'child', label: t('toothChart.childShort') },
              ]}
            />
            {!full && dentitionHint(ageYears, t) && (
              <p className="basis-full text-[11px] font-semibold text-slate-500" data-testid="dentition-age-hint">
                {dentitionHint(ageYears, t)}
              </p>
            )}
            {!phone && (
              <div className="ml-auto flex items-center gap-2">
                <Seg
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { id: 'all', label: t('toothChart.filterAll') },
                    { id: 'plan', label: t('toothChart.filterPlan') },
                    { id: 'done', label: t('toothChart.filterDone') },
                  ]}
                />
                <button type="button" onClick={printChart} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-600" aria-label={t('toothChart.print')}>
                  <Printer className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {phone && (
            <div className={cn('mt-2 flex items-center', full && 'tooth-full-tools')} data-testid="chart-more-tools">
              <button type="button" onClick={printChart} className="compact-hit grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-600" aria-label={t('toothChart.print')}>
                <Printer className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {(!phone || full) && (
          <div className={cn('tooth-legend mt-2', phone && !full && 'chip-rail', full && 'tooth-legend-full flex items-center gap-1.5')}>
            <div className={cn(full ? 'flex min-w-0 flex-1 gap-1.5 overflow-x-auto no-scrollbar' : phone ? 'chip-rail-scroll' : 'tooth-legend-row flex flex-wrap gap-1.5')}>
              {LEGEND.map((k) => (
                <span key={k.id} className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full border border-solid border-slate-200 bg-white text-slate-600', full ? 'h-8 px-2.5 text-[12px] font-medium' : 'px-2 py-1 text-[11px] font-semibold')}>
                  <i className={cn(full ? 'h-2.5 w-2.5 rounded-full' : 'h-2 w-2 rounded-sm')} style={{ background: k.color }} />
                  {t(`toothChart.legend.${k.id}`)}
                </span>
              ))}
            </div>
            {full && (
              <button type="button" onClick={() => setFullTools((v) => !v)} aria-expanded={fullTools} aria-label={t('toothChart.moreTools')} data-testid="chart-more-toggle"
                className="compact-hit grid h-8 w-8 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-blue-600">
                <ChevronRight className={cn('h-4 w-4 transition-transform', fullTools && 'rotate-90')} />
              </button>
            )}
          </div>
          )}
          </div>

          <div className="odonto-fit-frame mt-2" data-compact={phone ? 'true' : 'false'}>
              <div className={cn('odonto-scroll-shell', phone && !full && 'is-hint')}>
                {phone && !full && (
                  <>
                    <div className="mb-2 grid grid-cols-2 gap-1.5" data-testid="arch-half-tabs">
                      <button
                        type="button"
                        data-testid="arch-half-right"
                        onClick={() => {
                          setArchHalf('right');
                          archScrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
                        }}
                        className={cn(
                          'h-9 rounded-xl text-[12px] font-extrabold',
                          archHalf === 'right' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700',
                        )}
                      >
                        {dentition === 'child' ? t('toothChart.archRightChild') : t('toothChart.archRightAdult')}
                      </button>
                      <button
                        type="button"
                        data-testid="arch-half-left"
                        onClick={() => {
                          setArchHalf('left');
                          const node = archScrollRef.current;
                          if (!node) return;
                          node.scrollTo({ left: Math.max(0, node.scrollWidth - node.clientWidth), behavior: 'smooth' });
                        }}
                        className={cn(
                          'h-9 rounded-xl text-[12px] font-extrabold',
                          archHalf === 'left' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700',
                        )}
                      >
                        {dentition === 'child' ? t('toothChart.archLeftChild') : t('toothChart.archLeftAdult')}
                      </button>
                    </div>
                    <p className="odonto-scroll-hint">
                      {dentition === 'child'
                        ? t('toothChart.leftHalfHintChild')
                        : t('toothChart.leftHalfHintAdult')}
                    </p>
                  </>
                )}
                <div
                  ref={archScrollRef}
                  className="odonto-scroll"
                  data-arch="scroll"
                  onScroll={(event) => {
                    if (!phone) return;
                    const node = event.currentTarget;
                    const max = node.scrollWidth - node.clientWidth;
                    if (max <= 8) return;
                    setArchHalf(node.scrollLeft > max / 2 ? 'left' : 'right');
                  }}
                >
                  <div className="odonto-cross">
                    <div className="odonto-jaw-band odonto-jaw-scroll" data-testid="jaw-scroll-upper">
                      <span className="odonto-side odonto-side-r">{t('toothChart.right')}</span>
                      <span className="odonto-side odonto-side-l">{t('odontogram.left')}</span>
                      <div className="odonto-jaw odonto-jaw-upper">
                        {renderHalf(upper.slice(0, splitAt(upper)), true)}
                        <div className="odonto-midline" aria-hidden="true" />
                        {renderHalf(upper.slice(splitAt(upper)), true)}
                      </div>
                    </div>
                    <div className="odonto-bite-line" aria-hidden="true" />
                    <div className="odonto-jaw-band odonto-jaw-scroll" data-testid="jaw-scroll-lower">
                      <span className="odonto-side odonto-side-r">{t('odontogram.left')}</span>
                      <span className="odonto-side odonto-side-l">{t('toothChart.right')}</span>
                      <div className="odonto-jaw odonto-jaw-lower">
                        {renderHalf(lower.slice(0, splitAt(lower)), false)}
                        <div className="odonto-midline" aria-hidden="true" />
                        {renderHalf(lower.slice(splitAt(lower)), false)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
          </div>
          {(phone || full || !full || fullTools) && (<>
          {phone && (summary.planned > 0 || summary.done > 0) && (
            <p className="mt-1 px-1 text-[11px] text-slate-500">
              {summary.planned > 0 && <b className="text-rose-600">{t('toothChart.plannedCount', { count: summary.planned })}</b>}
              {summary.planned > 0 && summary.done > 0 ? ' · ' : ''}
              {summary.done > 0 ? t('toothChart.doneCount', { count: summary.done }) : ''}
            </p>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
              <Stat label={t('toothChart.statDone')} value={`${summary.done}`} unit={t('toothChart.toothUnit')} />
              <Stat label={t('toothChart.statPlan')} value={`${summary.planned}`} unit={t('toothChart.toothUnit')} accent="#E11D48" />
              <Stat label={t('toothChart.statPlanSum')} value={summary.plannedSum > 0 ? formatMoneyAmount(summary.plannedSum) : '0'} unit={currencySuffix()} />
              <Stat label={t('toothChart.statLastVisit')} value={summary.lastVisit ? fmtDate(summary.lastVisit) : '—'} />
            </div>

          {plannedItem && (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-rose-100 bg-rose-50/70 px-2 py-2">
              <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-[11px] font-extrabold text-white">{plannedItem.fdi}</span>
              <b className="text-xs font-bold text-slate-900">{plannedItem.name}</b>
              <span className="text-[11px] text-slate-500">
                {t('toothChart.filterPlan')}{plannedItem.doctor ? ` · ${plannedItem.doctor}` : ''}{money(plannedItem.price) ? ` · ${money(plannedItem.price)}` : ''}
              </span>
              {!money(plannedItem.price) && (
                <span data-testid="price-missing" className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800" title={t('toothChart.noCatalogPrice')}>{t('toothChart.priceUnset')}</span>
              )}
              <span className="ml-auto flex gap-1.5">
                <button type="button" onClick={() => onBookAppointment && onBookAppointment(plannedItem)} className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700">{t('toothChart.bookAppointment')}</button>
                <button type="button" disabled={busy} onClick={() => markDone(plannedItem)} className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-bold text-white disabled:opacity-60">
                  <Check className="h-3.5 w-3.5" /> {t('common.completed')}
                </button>
              </span>
            </div>
          )}

          {!plannedItem && (
            <p className="mt-2 rounded-xl border border-dashed border-slate-200 px-3 py-2 text-xs font-semibold text-slate-400">{t('toothChart.noPlanWork')}</p>
          )}
          </>)}

        </div>

        {showPanel && !phone && !railNode && (
          <SidePanel
            active={active}
            activeEntry={activeEntry}
            multi={multi}
            selected={selected}
            groupAction={groupAction}
            setGroupAction={setGroupAction}
            surfaces={surfaces}
            toggleSurface={toggleSurface}
            history={history}
            toothXrays={toothXrays}
            busy={busy}
            noteOpen={noteOpen}
            noteText={noteText}
            setNoteText={setNoteText}
            setNoteOpen={setNoteOpen}
            onClose={() => { setActive(null); setSelected([]); }}
            onQuick={quickAdd}
            quickPrice={quickPriceOf}
            onNote={() => markFindings([active], noteText.trim() || 'Izoh', 'note')} // i18n-allow: stored clinical status
            onGroup={() => {
              if (groupAction === 'breket') {
                openJawPrompt('breket', selected[0], 'plan');
                return;
              }
              const map = {
                // i18n-allow: stored clinical status
                bridge: ["Ko‘prik (protez)", 'sirkon', 'once'],
                // i18n-allow: stored clinical status
                same: ['Bir xil davolash', 'plomba', 'each'],
                implant: ['Implant', 'implant', 'each'],
              };
              const [name, kind, billing] = map[groupAction];
              addToActivePlan(selected, name, kind, billing, { priceLabel: GROUP_PRICE_LABEL[groupAction] });
            }}
            doctorName={doctorLabel} doctorId={doctorFields().doctor_id} doctorOptions={doctors} onDoctor={setDoctorOverride}
            unitPrice={groupUnitPrice}
            jawPrompt={jawPrompt} jawServices={services}
            onJawChoose={(choice) => jawPrompt && applyJawChoice(jawPrompt.family, choice, jawPrompt.mode)}
            onJawClose={() => setJawPrompt(null)}
            onUpload={uploadXray}
            onView={setViewer}
            onAddToPlan={() => addToActivePlan([active], activeEntry?.name || t('toothChart.treatment'), activeEntry?.kind || '')}
            onNewRecord={createRecord}
          />
        )}
      </div>
      {showPanel && !phone && railNode && createPortal(
        <SidePanel
          embedded
          active={active}
          activeEntry={activeEntry}
          multi={multi}
          selected={selected}
          groupAction={groupAction}
          setGroupAction={setGroupAction}
          surfaces={surfaces}
          toggleSurface={toggleSurface}
          history={history}
          toothXrays={toothXrays}
          busy={busy}
          noteOpen={noteOpen}
          noteText={noteText}
          setNoteText={setNoteText}
          setNoteOpen={setNoteOpen}
          onClose={() => { setActive(null); setSelected([]); }}
          onQuick={quickAdd}
            quickPrice={quickPriceOf}
          onNote={() => markFindings([active], noteText.trim() || 'Izoh', 'note')} // i18n-allow: stored clinical status
          onGroup={() => {
            if (groupAction === 'breket') {
              openJawPrompt('breket', selected[0], 'plan');
              return;
            }
            const map = {
              // i18n-allow: stored clinical status
              bridge: ["Ko‘prik (protez)", 'sirkon', 'once'],
              // i18n-allow: stored clinical status
              same: ['Bir xil davolash', 'plomba', 'each'],
              implant: ['Implant', 'implant', 'each'],
            };
            const [name, kind, billing] = map[groupAction];
            addToActivePlan(selected, name, kind, billing, { priceLabel: GROUP_PRICE_LABEL[groupAction] });
          }}
          doctorName={doctorLabel} doctorId={doctorFields().doctor_id} doctorOptions={doctors} onDoctor={setDoctorOverride}
          unitPrice={groupUnitPrice}
          jawPrompt={jawPrompt} jawServices={services}
          onJawChoose={(choice) => jawPrompt && applyJawChoice(jawPrompt.family, choice, jawPrompt.mode)}
          onJawClose={() => setJawPrompt(null)}
          onUpload={uploadXray}
          onView={setViewer}
          onAddToPlan={() => addToActivePlan([active], activeEntry?.name || t('toothChart.treatment'), activeEntry?.kind || '')}
          onNewRecord={createRecord}
        />,
        railNode,
      )}

      <BackClose open={!!showSheet} onClose={() => { setActive(null); setSelected([]); }} />
      {showSheet && typeof document !== 'undefined' && createPortal(
        <>
          <button
            type="button"
            data-testid="tooth-sheet-overlay"
            data-app-overlay=""
            aria-label={t('common.close')}
            className="app-overlay-fill fixed inset-0 z-[100] bg-slate-900/40"
            onClick={() => { setActive(null); setSelected([]); }}
          />
          <div
            data-testid="tooth-sheet"
            data-app-sheet=""
            role="dialog"
            aria-modal="true"
            className="fixed inset-x-0 z-[110] mx-auto flex w-full max-w-[480px] flex-col overflow-hidden rounded-t-3xl bg-white shadow-[0_-12px_40px_rgba(15,23,42,0.25)]"
            style={{
              bottom: sheetOffset,
              '--tooth-sheet-bottom': `${Number(sheetOffset) || 0}px`,
              maxHeight: `calc(var(--app-vvh, 100lvh) - var(--app-safe-top) - ${Number(sheetOffset) || 0}px - 8px)`,
            }}
          >
            <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-slate-200" />
            <SidePanel
              sheet
              activeSurfaceColors={active ? surfaceColorMap(byTooth[String(active)]) : {}}
              active={active}
              activeEntry={activeEntry}
              multi={multi}
              selected={selected}
              groupAction={groupAction}
              setGroupAction={setGroupAction}
              surfaces={surfaces}
              toggleSurface={toggleSurface}
              history={history}
              toothXrays={toothXrays}
              busy={busy}
              noteOpen={noteOpen}
              noteText={noteText}
              setNoteText={setNoteText}
              setNoteOpen={setNoteOpen}
              onClose={() => { setActive(null); setSelected([]); }}
              onQuick={quickAdd}
              quickPrice={quickPriceOf}
              onNote={() => markFindings([active], noteText.trim() || 'Izoh', 'note')} // i18n-allow: stored clinical status
              onGroup={() => {
                if (groupAction === 'breket') {
                  openJawPrompt('breket', selected[0], 'plan');
                  return;
                }
                const map = {
                  // i18n-allow: stored clinical status
                  bridge: ["Ko‘prik (protez)", 'sirkon', 'once'],
                  // i18n-allow: stored clinical status
                  // i18n-allow: stored clinical status
                same: ['Bir xil davolash', 'plomba', 'each'],
                  implant: ['Implant', 'implant', 'each'],
                };
                const [name, kind, billing] = map[groupAction];
                addToActivePlan(selected, name, kind, billing, { priceLabel: GROUP_PRICE_LABEL[groupAction] });
              }}
              doctorName={doctorLabel} doctorId={doctorFields().doctor_id} doctorOptions={doctors} onDoctor={setDoctorOverride}
              unitPrice={groupUnitPrice}
              jawPrompt={jawPrompt} jawServices={services}
              onJawChoose={(choice) => jawPrompt && applyJawChoice(jawPrompt.family, choice, jawPrompt.mode)}
              onJawClose={() => setJawPrompt(null)}
              onUpload={uploadXray}
              onView={setViewer}
              onAddToPlan={() => addToActivePlan([active], activeEntry?.name || t('toothChart.treatment'), activeEntry?.kind || '')}
              onNewRecord={createRecord}
            />
          </div>
        </>,
        document.body,
      )}

      <PriceAskDialog
        ask={priceAsk}
        onClose={() => setPriceAsk(null)}
      />

      <AlertDialog open={!!confirmAsk} onOpenChange={(open) => { if (!open) setConfirmAsk(null); }}>
        <AlertDialogContent className="max-w-md rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmAsk?.title || t('toothChart.confirm')}</AlertDialogTitle>
            <AlertDialogDescription>{confirmAsk?.body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('recall.bulkActions.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const run = confirmAsk?.onConfirm;
                setConfirmAsk(null);
                if (run) run();
              }}
            >
              {confirmAsk?.confirmLabel || t('common.continue')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <BackClose open={!!viewer} onClose={() => setViewer(null)} />
      {viewer && typeof document !== 'undefined' && createPortal(
        <button
          type="button"
          data-app-overlay=""
          className="app-overlay-fill fixed inset-0 z-[120] grid place-items-center bg-black/70 p-4"
          style={{
            paddingTop: 'max(16px, var(--app-safe-top))',
            paddingBottom: 'max(16px, var(--app-safe-bottom))',
          }}
          onClick={() => setViewer(null)}
        >
          <img src={viewer} alt={t('toothChart.xrayAlt')} className="max-h-[80vh] max-w-full rounded-xl" />
        </button>,
        document.body,
      )}
    </div>
  );
}

function PriceAskDialog({ ask, onClose }) {
  const { t } = useTranslation();
  useBackClose(!!ask, onClose);
  const [raw, setRaw] = useState({});
  useEffect(() => { setRaw({}); }, [ask]);
  if (!ask) return null;
  const parsed = Object.fromEntries(ask.items.map((item) => [item.key, parsePriceInput(raw[item.key])]));
  const ready = ask.items.every((item) => parsed[item.key] > 0);
  const submit = async (event) => {
    event?.preventDefault?.();
    if (!ready) return;
    onClose();
    await ask.onSubmit(parsed);
  };
  const skip = async () => {
    onClose();
    await ask.onSkip();
  };
  const dialog = (
    <div
      data-testid="price-ask"
      data-app-overlay=""
      className="app-overlay-fill fixed inset-0 z-[120] grid place-items-center bg-black/40 p-4"
      style={{
        paddingTop: 'max(16px, var(--app-safe-top))',
        paddingBottom: 'max(16px, var(--app-safe-bottom))',
      }}
      onClick={onClose}
    >
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-4 shadow-2xl">
        <div>
          <b className="block text-sm font-extrabold text-slate-900">{ask.title}</b>
          <p className="mt-0.5 text-[11px] text-slate-500">{t('toothChart.priceMissingHint')}</p>
        </div>
        {ask.items.map((item, index) => (
          <label key={item.key} className="block">
            <span className="mb-1 block text-xs font-bold text-slate-700">{item.label}</span>
            <input
              autoFocus={index === 0}
              inputMode="numeric"
              value={parsed[item.key] > 0 ? parsed[item.key].toLocaleString('ru-RU') : ''}
              onChange={(e) => setRaw((prev) => ({ ...prev, [item.key]: e.target.value }))}
              placeholder={t('toothChart.priceLabel')}
              className="h-9 w-full rounded-lg border border-slate-200 px-2 text-sm font-bold tabular-nums"
            />
          </label>
        ))}
        <div className="flex flex-wrap justify-end gap-1.5">
          <button type="button" onClick={onClose} className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-600">{t('common.cancel')}</button>
          <button type="button" onClick={skip} className="h-8 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-bold text-amber-800">{t('toothChart.addWithoutPrice')}</button>
          <button type="submit" disabled={!ready} className="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white disabled:opacity-50">{t('common.add')}</button>
        </div>
      </form>
    </div>
  );
  if (typeof document === 'undefined') return dialog;
  return createPortal(dialog, document.body);
}

function Seg({ value, onChange, options, testid }) {
  return (
    <div className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-50 p-0.5" data-testid={testid}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          data-testid={testid ? `${testid}-${o.id}` : undefined}
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn('compact-hit h-7 shrink-0 rounded-md px-2 text-[11px] font-bold whitespace-nowrap', value === o.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Stat({ label, value, unit, accent }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-2.5 py-2">
      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</div>
      <div className="text-sm font-extrabold tabular-nums" style={{ color: accent || '#0F172A' }}>
        {value} {unit && <small className="text-[10px] font-bold text-slate-400">{unit}</small>}
      </div>
    </div>
  );
}

function toothStatusColor(entry, active, picked) {
  if (entry?.kind && entry.kind !== 'healthy') {
    if (entry.done) return '#16A34A';
    return KIND_COLOR[entry.kind] || '#E11D48';
  }
  if (active || picked) return '#0F766E';
  return null;
}

function ToothCell({ fdi, isUpper, entry, active, picked, dim, onClick }) {
  const { t } = useTranslation();
  const color = toothStatusColor(entry, active, picked);
  const src = getToothIllustrationSrc(fdi, entry?.illustration && entry.illustration !== 'missing' ? entry.illustration : (entry?.kind === 'missing' ? 'missing' : 'healthy'));
  const crownDown = fdiCrownDown(fdi);
  const label = t('toothChart.toothN', { n: fdi });
  return (
    <button
      type="button"
      onClick={onClick}
      data-fdi={fdi}
      aria-label={entry?.name ? `${label} · ${entry.name}` : label}
      className={cn('compact-hit odontogram-tooth odonto-fit-tooth flex w-full min-w-0 max-w-full flex-col', isUpper ? 'justify-end' : 'justify-start', dim && 'opacity-30')}
      style={{ '--fdi-len': fdiLengthWeight(fdi), '--tooth-status': color || 'transparent' }}
      data-tooth-kind={entry?.kind || 'healthy'}
      data-tooth-done={entry?.done ? 'true' : 'false'}
      title={entry?.name ? `${label} · ${entry.name}` : label}
    >
      {isUpper && <span className="tooth-fdi-num" aria-hidden="true">{fdi}</span>}
      <span
        className={cn('tooth-face relative flex w-full max-w-full items-center justify-center overflow-visible rounded-md', color && 'has-status', (active || picked) && 'is-selected')}
        style={{
          boxSizing: 'border-box',
          opacity: entry?.kind === 'missing' ? 0.45 : 1,
          alignItems: crownDown ? 'flex-end' : 'flex-start',
        }}
      >
        {color && <span className="tooth-status-glow" aria-hidden="true" />}
        {src && (
          <img
            src={src}
            alt=""
            draggable={false}
            className={cn('relative z-[1] h-full w-full max-w-full min-w-0 object-contain', fdiChartImageFlip(fdi) && 'tooth-art-mirror')}
            style={{ objectPosition: crownDown ? 'center bottom' : 'center top' }}
          />
        )}
        {color && (
          <span
            className={cn('tooth-status-bar', crownDown ? 'is-upper' : 'is-lower')}
            aria-hidden="true"
          />
        )}
        {entry?.kind === 'missing' && (
          <X className="absolute z-[2] h-4 w-4 text-slate-500" strokeWidth={2.5} />
        )}
      </span>
      {!isUpper && <span className="tooth-fdi-num mt-auto" aria-hidden="true">{fdi}</span>}
    </button>
  );
}

function SidePanel(props) {
  const { t } = useTranslation();
  const {
    sheet, embedded, active, activeEntry, multi, selected, groupAction, setGroupAction,
    surfaces, toggleSurface, history, toothXrays, busy, noteOpen, noteText,
    setNoteText, setNoteOpen, onClose, onQuick, quickPrice, onNote, onGroup, onUpload, onView,
    doctorName, unitPrice, onAddToPlan, onNewRecord,
    jawPrompt, onJawChoose, onJawClose, jawServices, activeSurfaceColors = {},
    doctorId = '', doctorOptions = [], onDoctor,
  } = props;
  const doctorSelect = (cls) => (onDoctor && (doctorOptions || []).length > 0 ? (
    <label className={cn('flex items-center gap-2', cls)}>
      <span className="shrink-0 font-bold text-slate-500">{t('toothChart.doctor')}</span>
      <select
        data-testid="tooth-doctor-select"
        value={doctorId || ''}
        onChange={(e) => onDoctor(e.target.value)}
        className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2 font-semibold text-slate-900"
      >
        {!doctorId && <option value="">{t('toothChart.selectDoctor')}</option>}
        {(doctorOptions || []).map((d) => (
          <option key={d.id} value={d.id}>{clinicianDisplayName(d) || d.id}</option>
        ))}
      </select>
    </label>
  ) : null);
  const [showAllHistory, setShowAllHistory] = useState(false);
  useEffect(() => { setShowAllHistory(false); }, [active]);
  const group = multi && selected.length > 0 && !active;
  const groupCharge = toothGroupCharge(unitPrice, selected.length, toothGroupBilling(groupAction));
  const historyRows = showAllHistory ? history : history.slice(0, 3);
  const statusLabel = activeEntry
    ? (activeEntry.kind ? t(`toothChart.legend.${activeEntry.kind}`) : activeEntry.name)
    : '';
  if (sheet && active && !group) {
    const statusText = activeEntry
      ? (activeEntry.kind === 'implant' ? (activeEntry.statusLabel || t('odontogram.statuses.planned')) : `${statusLabel} · ${activeEntry.done ? t('toothChart.statusDone') : t('toothChart.statusPlan')}`)
      : '';
    const activeQuick = activeEntry ? (QUICK.find((q) => q.id === activeEntry.kind)?.id) : null;
    const sectionTitle = 'flex items-center gap-2 text-[15px] font-extrabold text-slate-900';
    return (
      <aside data-tooth-panel="sheet" className="flex w-full min-h-0 max-h-full min-w-0 flex-col overflow-hidden bg-white">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="flex items-start gap-3 px-4 pb-4 pt-2">
            <div className="flex shrink-0 flex-col items-center gap-2">
              <div className={cn('grid h-[124px] w-[84px] place-items-center rounded-full', activeEntry && 'bg-sky-50')}>
                <img
                  src={getToothIllustrationSrc(active, activeEntry?.illustration && activeEntry.illustration !== 'missing' ? activeEntry.illustration : (activeEntry?.kind === 'missing' ? 'missing' : (activeEntry?.kind || 'healthy')))}
                  alt=""
                  className={cn('h-[120px] w-[76px] object-contain', fdiChartImageFlip(active) && 'tooth-art-mirror')}
                  style={{ objectPosition: fdiCrownDown(active) ? 'center bottom' : 'center top' }}
                />
              </div>
              <SurfaceDiagram fdi={active} colors={activeSurfaceColors} selected={surfaces} onToggle={toggleSurface} size={72} labels />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h4 className="rounded-xl bg-emerald-50 px-3 py-1 text-xl font-extrabold text-slate-900">{t('toothChart.toothN', { n: active })}</h4>
                <button type="button" onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white" aria-label={t('common.close')}>
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mt-1.5 text-[13px] leading-snug text-slate-500">{toothTitle(active, t)}</p>
              {activeEntry && (
                <span data-testid="tooth-status-label" className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-bold text-white" style={{ background: KIND_COLOR[activeEntry.kind] || '#64748B' }}>
                  <ToothGlyph className="h-4 w-4" /> {statusText}
                </span>
              )}
              <div className="mt-3 flex gap-1.5">
                {['V', 'M', 'O', 'D', 'L'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => toggleSurface(s)}
                    className={cn('grid h-11 w-11 place-items-center rounded-xl border text-sm font-bold', surfaces.includes(s) ? 'border-emerald-400 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-white text-slate-700')}
                    aria-pressed={surfaces.includes(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="space-y-4 rounded-t-3xl border-t border-slate-100 px-4 pb-4 pt-4">
            {jawPrompt && (
              <JawChoice
                title={jawPrompt.title}
                preset={jawPrompt.preset} family={jawPrompt.family} services={jawPrompt.mode === 'plan' ? jawServices : undefined}
                busy={busy}
                onChoose={onJawChoose}
                onClose={onJawClose}
              />
            )}
            <section>
              <div className={cn(sectionTitle, 'mb-2.5')}><LayoutGrid className="h-5 w-5 text-blue-600" /> {t('toothChart.quickAdd')}</div>
              <div className="grid grid-cols-3 gap-2">
                {QUICK.map((item) => {
                  const price = quickPrice ? quickPrice(item) : 0;
                  return (
                    <button key={item.id} type="button" disabled={busy} onClick={() => onQuick(item)} className={cn('flex min-h-[60px] min-w-0 items-center rounded-2xl border px-3 py-2 text-left disabled:opacity-50', activeQuick === item.id ? 'border-violet-300 bg-violet-50' : 'border-slate-200 bg-white')}>
                      <span className="min-w-0">
                        <b className="block text-[13px] font-bold leading-tight text-slate-900">{t(`toothChart.legend.${item.id === 'missing' ? 'extract' : item.id}`)}</b>
                        {quickPrice && (price > 0
                          ? <span className="block whitespace-nowrap text-[13px] tabular-nums leading-tight tracking-tight text-slate-500" title={`${formatMoneyAmount(price)} ${t('common.currency')}`}>{formatMoneyAmount(price)}</span>
                          : <span data-testid="price-missing" title={t('toothChart.enterPriceOnAdd')} className="block text-[13px] font-semibold leading-tight text-orange-500">{t('toothChart.noPrice')}</span>)}
                      </span>
                    </button>
                  );
                })}
                <button type="button" onClick={() => setNoteOpen(true)} className="col-span-3 flex min-h-[60px] items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-left">
                  <span className="min-w-0">
                    <b className="block text-[13px] font-bold text-slate-900">{t('common.notes')}</b>
                    <span className="block text-[13px] text-slate-500">{t('toothChart.addToothNote')}</span>
                  </span>
                </button>
              </div>
              {noteOpen && (
                <div className="mt-2 flex gap-2">
                  <input value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder={t('common.notes')} className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-[14px]" />
                  <button type="button" disabled={busy || !noteText.trim()} onClick={onNote} className="h-11 rounded-xl bg-slate-900 px-4 text-[13px] font-bold text-white disabled:opacity-50">{t('common.save')}</button>
                </div>
              )}
            </section>
            <section className="border-t border-slate-100 pt-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className={sectionTitle}><Clock className="h-5 w-5 text-blue-600" /> {t('patientProfile.mobile.toothHistoryTitle')}</div>
                {history.length > 0 && (
                  <button type="button" onClick={() => setShowAllHistory((v) => !v)} className="inline-flex min-h-11 items-center gap-1 text-[13px] font-bold text-blue-600">
                    {t('toothChart.showAll', { count: history.length })} <ChevronRight className="h-4 w-4" />
                  </button>
                )}
              </div>
              {history.length === 0 ? (
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 px-3 py-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-slate-400"><FileText className="h-5 w-5" /></span>
                  <span className="min-w-0">
                    <b className="block text-[13px] font-semibold text-slate-500">{t('toothChart.noRecords')}</b>
                    <span className="block text-[13px] text-slate-400">{t('toothChart.recordsHint')}</span>
                  </span>
                </div>
              ) : (
                <div className="space-y-2">
                  {historyRows.map((row) => (
                    <div key={row.id} className="rounded-2xl border border-slate-200 bg-white p-3">
                      <div className="flex items-start gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `${row.color}14`, color: row.color }}><ToothGlyph className="h-5 w-5" /></span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <b className="min-w-0 text-[14px] font-bold text-slate-900">{row.title}</b>
                            {money(row.price)
                              ? <span className="shrink-0 text-[14px] font-bold tabular-nums text-slate-900">{money(row.price)}</span>
                              : row.open && <span data-testid="price-missing" className="shrink-0 rounded bg-amber-50 px-1.5 text-[13px] font-bold text-amber-700" title={t('toothChart.noCatalogPrice')}>{t('toothChart.priceUnset')}</span>}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-slate-500">
                            <span>{[row.dateLabel, row.doctor].filter(Boolean).join(' · ')}</span>
                            {row.status && <span className="rounded-md px-2 py-0.5 text-[13px] font-bold text-white" style={{ background: row.color }}>{String(row.status).charAt(0).toUpperCase() + String(row.status).slice(1)}</span>}
                          </div>
                        </div>
                      </div>
                      {row.note && (
                        <div className="mt-2 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[13px] text-slate-500">
                          <FileText className="mt-0.5 h-4 w-4 shrink-0" /> <span>{t('toothChart.notePrefix', { note: row.note })}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
            <section className="border-t border-slate-100 pt-4">
              <div className="mb-2.5 flex items-center justify-between">
                <div className={sectionTitle}><ImageIcon className="h-5 w-5 text-blue-600" /> {t('toothChart.xraySection')}</div>
                <label className="inline-flex min-h-11 cursor-pointer items-center text-[13px] font-bold text-blue-600">
                  + {t('settings.clinic.upload')}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ''; }} />
                </label>
              </div>
              {toothXrays.length === 0 ? (
                <label data-testid="xray-empty" className="flex min-h-[72px] cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-slate-300 px-3 py-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-blue-50 text-blue-600"><CloudUpload className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <b className="block text-[14px] font-bold text-slate-900">{t('common.uploadPhoto')}</b>
                    <span className="block text-[13px] text-slate-500">{t('toothChart.uploadHint')}</span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-slate-500" />
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ''; }} />
                </label>
              ) : (
                <div className="flex gap-2 overflow-x-auto">
                  <label className="flex h-[72px] w-[104px] shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-slate-300 text-[13px] text-slate-700">
                    <CloudUpload className="h-5 w-5 text-blue-600" /> {t('common.uploadPhoto')}
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ''; }} />
                  </label>
                  {toothXrays.map((x) => (
                    <button key={x.id} type="button" onClick={() => onView(x.image_url)} className="h-[72px] w-[104px] shrink-0 overflow-hidden rounded-2xl bg-slate-900" aria-label={fmtDate(x.date)}>
                      <img src={x.image_url} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
        {doctorSelect('border-t border-slate-100 px-4 pt-3 text-[13px] [&_select]:h-11 [&_select]:text-[14px]')}
        <div className="tooth-sheet-actions flex gap-3 border-t border-slate-100 bg-white px-4 py-3">
          <button type="button" disabled={busy} onClick={onAddToPlan} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 text-[14px] font-bold text-white disabled:opacity-60">
            <Calendar className="h-5 w-5" /> {t('toothChart.addToPlan')}
          </button>
          <button type="button" disabled={busy} onClick={onNewRecord} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-[14px] font-bold text-slate-900 disabled:opacity-60">
            <Plus className="h-5 w-5" /> {t('patientProfile.mobile.newEntry')}
          </button>
        </div>
      </aside>
    );
  }
  return (
    <aside data-tooth-panel={sheet ? 'sheet' : 'side'} className={cn('flex min-w-0 flex-col self-start bg-white', sheet ? 'w-full min-h-0 max-h-full overflow-hidden rounded-none border-0' : embedded ? 'h-full min-h-0 max-h-full overflow-hidden rounded-2xl border border-slate-200' : 'max-h-[min(760px,calc(100dvh-8rem))] overflow-hidden rounded-2xl border border-slate-200')}>
      <div className="flex items-start gap-2 border-b border-slate-100 p-3">
        {active && !group && (
          <img
            src={getToothIllustrationSrc(active, activeEntry?.illustration && activeEntry.illustration !== 'missing' ? activeEntry.illustration : (activeEntry?.kind === 'missing' ? 'missing' : (activeEntry?.kind || 'healthy')))}
            alt=""
            className={cn('h-16 w-11 shrink-0 object-contain', fdiChartImageFlip(active) && 'tooth-art-mirror')}
            style={{ objectPosition: fdiCrownDown(active) ? 'center bottom' : 'center top' }}
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-sm font-extrabold text-slate-900">
              {group ? t('toothChart.groupAction', { count: selected.length }) : active ? t('toothChart.toothN', { n: active }) : t('toothChart.cardTitle')}
            </h4>
            {(active || group) && (
              <button type="button" onClick={onClose} className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-slate-200" aria-label={t('common.close')}>
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <p className="text-[11px] leading-snug text-slate-500">
            {group ? selected.join(' · ') : active ? toothTitle(active, t) : t('patientProfile.mobile.selectTooth')}
          </p>
          {activeEntry && !group && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span data-testid="tooth-status-label" className="rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white" style={{ background: KIND_COLOR[activeEntry.kind] || '#64748B' }}>
                {activeEntry.kind === 'implant'
                  ? (activeEntry.statusLabel || t('odontogram.statuses.planned'))
                  : `${statusLabel} · ${activeEntry.done ? t('toothChart.statusDone') : t('toothChart.statusPlan')}`}
              </span>
            </div>
          )}
          {active && !group && (
            <div className="mt-2 flex gap-1">
              {['V', 'M', 'O', 'D', 'L'].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleSurface(s)}
                  className={cn('grid h-7 w-7 place-items-center rounded-md border text-[11px] font-extrabold', surfaces.includes(s) ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-200 text-slate-600')}
                  aria-pressed={surfaces.includes(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {jawPrompt && (
          <JawChoice
            title={jawPrompt.title}
            preset={jawPrompt.preset} family={jawPrompt.family} services={jawPrompt.mode === 'plan' ? jawServices : undefined}
            busy={busy}
            onChoose={onJawChoose}
            onClose={onJawClose}
          />
        )}
        {!active && !group && (
          <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-xs font-semibold text-slate-400">{t('patientProfile.mobile.selectTooth')}</p>
        )}
        {group && (
          <div className="space-y-1.5">
            {[
              ['breket', '#DB2777', t('toothChart.legend.breket'), t('toothChart.wholeJawOnce')],
              ['bridge', '#CA8A04', t('toothChart.bridge'), t('toothChart.bridgeHint')],
              ['same', '#2563EB', t('toothChart.sameTreatment'), t('toothChart.sameHint')],
              ['implant', '#64748B', t('toothChart.implantSeries'), t('toothChart.implantSeriesHint')],
            ].map(([id, color, title, sub]) => (
              <button key={id} type="button" onClick={() => setGroupAction(id)} className="flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left" style={{ borderColor: groupAction === id ? color : '#E2E8F0' }}>
                <i className="h-3 w-3 rounded" style={{ background: color }} />
                <span className="min-w-0 flex-1">
                  <b className="block text-xs font-bold">{title}</b>
                  <span className="text-[11px] text-slate-500">{sub}</span>
                </span>
                {groupAction === id && <Check className="h-4 w-4" style={{ color }} />}
              </button>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <div className="rounded-lg border border-slate-100 px-2 py-1.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">{t('toothChart.doctor')}</div>
                <div className="truncate text-xs font-bold">{doctorName || '—'}</div>
              </div>
              <div className="rounded-lg border border-slate-100 px-2 py-1.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">{t('toothChart.status')}</div>
                <div className="text-xs font-bold">{t('toothChart.filterPlan')}</div>
              </div>
              <div className="rounded-lg border border-slate-100 px-2 py-1.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">{t('toothChart.priceLabel')}</div>
                <div className="text-xs font-bold">{groupCharge.total > 0 ? (groupCharge.billing === 'once' ? money(unitPrice) : `${selected.length} × ${unitPrice.toLocaleString('uz-UZ')}`) : '—'}</div>
              </div>
              <div className="rounded-lg border border-slate-100 px-2 py-1.5">
                <div className="text-[10px] font-bold uppercase text-slate-400">{t('toothChart.total')}</div>
                <div className="text-xs font-bold">{groupCharge.total > 0 ? money(groupCharge.total) : '—'}</div>
              </div>
            </div>
          </div>
        )}
        {active && !group && (
          <>
            <div>
              <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wide text-slate-400">{t('toothChart.quickAdd')}</div>
              <div className="grid grid-cols-4 gap-1.5">
                {QUICK.map((item) => (
                  <button key={item.id} type="button" disabled={busy} onClick={() => onQuick(item)} className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl border border-slate-200 px-0.5 py-1 text-center text-[9px] font-bold leading-tight text-slate-700 disabled:opacity-50">
                    <i className="h-2.5 w-2.5 rounded-sm" style={{ background: KIND_COLOR[item.id] }} />
                    {t(`toothChart.legend.${item.id === 'missing' ? 'extract' : item.id}`)}
                    {quickPrice && (quickPrice(item) > 0
                      ? <span className="text-[11px] font-semibold tabular-nums text-slate-500">{formatMoneyAmount(quickPrice(item))}</span>
                      : <span data-testid="price-missing" title={t('toothChart.enterPriceOnAdd')} className="text-[11px] font-bold text-amber-600">{t('toothChart.noPrice')}</span>)}
                  </button>
                ))}
                <button type="button" onClick={() => setNoteOpen(true)} className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl border border-slate-200 px-0.5 py-1 text-center text-[9px] font-bold leading-tight text-slate-700">
                  <i className="h-2.5 w-2.5 rounded-sm bg-slate-900" />
                  {t('common.notes')}
                </button>
              </div>
              {noteOpen && (
                <div className="mt-2 flex gap-1.5">
                  <input value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder={t('common.notes')} className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 px-2 text-xs" />
                  <button type="button" disabled={busy || !noteText.trim()} onClick={onNote} className="h-8 rounded-lg bg-slate-900 px-2 text-xs font-bold text-white disabled:opacity-50">{t('common.save')}</button>
                </div>
              )}
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wide text-slate-400">
                <span>{t('patientProfile.mobile.toothHistoryTitle')}</span>
                {history.length > 0 && (
                  <button type="button" onClick={() => setShowAllHistory((v) => !v)} className="font-bold normal-case tracking-normal text-sky-600">
                    {t('toothChart.showAll', { count: history.length })}
                  </button>
                )}
              </div>
              {history.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400">{t('toothChart.noRecords')}</p>
              ) : (
                <div className="space-y-2">
                  {historyRows.map((row) => (
                    <div key={row.id} className="border-l-2 pl-2" style={{ borderColor: row.color }}>
                      <div className="flex items-baseline justify-between gap-2">
                        <b className="text-xs font-bold text-slate-900">{row.title}</b>
                        {money(row.price)
                          ? <span className="shrink-0 text-[11px] font-bold tabular-nums">{money(row.price)}</span>
                          : row.open && <span data-testid="price-missing" className="shrink-0 rounded bg-amber-50 px-1 text-[10px] font-bold text-amber-700" title={t('toothChart.noCatalogPrice')}>{t('toothChart.priceUnset')}</span>}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {[row.dateLabel, row.doctor, row.status].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wide text-slate-400">
                <span>{t('toothChart.xraySection')}</span>
                <label className="cursor-pointer font-bold normal-case tracking-normal text-sky-600">
                  + {t('settings.clinic.upload')}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ''; }} />
                </label>
              </div>
              {toothXrays.length === 0 ? (
                <div data-testid="xray-empty" className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center">
                  <p className="text-xs font-bold text-slate-600">{t('toothChart.noXray')}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{t('toothChart.uploadToAdd')}</p>
                </div>
              ) : (
                <div className="flex gap-2 overflow-x-auto">
                  {toothXrays.map((x) => (
                    <button key={x.id} type="button" onClick={() => onView(x.image_url)} className="w-16 shrink-0">
                      <img src={x.image_url} alt="" className="h-14 w-16 rounded-lg object-cover" />
                      <span className="mt-0.5 block truncate text-[10px] text-slate-500">{fmtDate(x.date)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {group && (
        <div className="flex gap-2 border-t border-slate-100 bg-white p-3">
          <button type="button" onClick={onClose} className="h-9 flex-1 rounded-xl border border-slate-200 text-xs font-bold">{t('common.cancel')}</button>
          <button type="button" disabled={busy} onClick={onGroup} className="inline-flex h-9 flex-[1.4] items-center justify-center gap-1 rounded-xl bg-slate-900 text-xs font-bold text-white disabled:opacity-60">
            <Plus className="h-3.5 w-3.5" /> {t('toothChart.addToPlanCount', { count: selected.length })}
          </button>
        </div>
      )}
      {active && !group && doctorSelect('border-t border-slate-100 px-4 pt-2 text-[12px] [&_select]:h-8 [&_select]:text-xs')}
      {active && !group && (
        <div className="tooth-sheet-actions flex gap-2 border-t border-slate-100 bg-white px-4 py-3">
          <button type="button" disabled={busy} onClick={onAddToPlan} className="h-9 flex-1 rounded-xl bg-slate-900 text-xs font-bold text-white disabled:opacity-60">
            {t('toothChart.addToPlan')}
          </button>
          <button type="button" disabled={busy} onClick={onNewRecord} className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 disabled:opacity-60">
            <Plus className="h-3.5 w-3.5" /> {t('patientProfile.mobile.newEntry')}
          </button>
        </div>
      )}
    </aside>
  );
}
