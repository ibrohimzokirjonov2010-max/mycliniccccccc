import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { BackClose } from '@/hooks/useBackClose';
import { useRestorableState } from '@/hooks/useRestorableState';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Search, Activity, AlertTriangle, CheckCircle2,
  ChevronRight, TrendingUp, Bell, Target, Phone, Calendar, MessageCircle, X, SlidersHorizontal, Clock, ArrowUpRight, Sparkles
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import PullToRefresh from '@/components/ui/PullToRefresh';
import ImplantForm, { EXTRA_SERVICES } from '@/components/implants/ImplantForm';
import ExtraServiceModal from '@/components/implants/ExtraServiceModal';
import ExtraServicesManagerModal from '@/components/implants/ExtraServicesManagerModal';
import ImplantBrandsModal, { getOrSeedImplantBrands, calculateBrandStockStats } from '@/components/implants/ImplantBrandsModal';
import { useFeature } from '@/hooks/useFeature';
import { Package } from 'lucide-react';

const ImplantGlyph = ({ className = '' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M7 3h10l-1 4H8z" /><path d="M8.5 9h7M9 12h6M9.5 15h5M10 18h4M11 21h2" /><path d="M8 7l1.5 14M16 7l-1.5 14" />
  </svg>
);
import Paywall from '@/components/layout/Paywall';
import { useTranslation } from '@/i18n/LanguageContext';
import { HeaderAction, PageHeader } from '@/components/layout/PageHeader';
import { addDaysKey, formatClinicDate, tashkentToday } from '@/lib/clinicTime';
import { formatCurrency } from '@/lib/utils';
import { toast } from 'sonner';
import { useAuth } from '@/lib/AuthContext';
import { doctorSeesClinicalRow } from '@/lib/doctorScope';
import { autoSyncImplantPlan } from '@/lib/implantPlan';
import ImplantBackfillPanel from '@/components/implants/ImplantBackfillPanel';
import { implantMatchesBrand, isAllBrands, mobileImplantTab } from '@/lib/implantListFilters';
import { implantStatusClass, implantStatusLabel, normalizeImplantStatus } from '@/lib/implantStatus';
import { implantUnitPrice } from '@/components/implants/linkedImplantServices';
import { implantBrandNames } from '@/components/implants/implantFactura';
import { 
  ImplantIcon, CrownIcon, FormerIcon, AbutmentIcon, 
  BoneGraftIcon, SinusLiftIcon, DentalSurgicalIcon, KiritishTalabIcon 
} from '@/components/ui/Icons';

// ─── Constants ────────────────────────────────────────────────────────────────
const LIFECYCLE_MAPPING = {
  'Rejalashtirilgan': 'planned',
  "O'rnatildi": 'placed', // i18n-allow: stored clinical status value
  'Healing jarayoni': 'healing',
  "Abutment qo'yildi": 'abutment', // i18n-allow: stored clinical status value
  'Crown tayyor': 'crown',
  'Tugallangan': 'completed',
  'Failure': 'failure',
};

const LIFECYCLE_CONFIG = {
  planned:   { label: 'Rejalashtirilgan', bg: 'bg-blue-50',    text: 'text-blue-700',    dot: 'bg-blue-500',    border: 'border-blue-200' },
  placed:    { labelKey: 'implants.status.placed',        bg: 'bg-teal-50',    text: 'text-teal-700',    dot: 'bg-teal-500',    border: 'border-teal-200' },
  healing:   { label: 'Healing',           bg: 'bg-amber-50',   text: 'text-amber-800',   dot: 'bg-amber-500',   border: 'border-amber-200' },
  abutment:  { label: 'Abutment',          bg: 'bg-purple-50',  text: 'text-purple-700',  dot: 'bg-purple-500',  border: 'border-purple-200' },
  crown:     { label: 'Crown tayyor',      bg: 'bg-indigo-50',  text: 'text-indigo-700',  dot: 'bg-indigo-500',  border: 'border-indigo-200' },
  completed: { label: 'Tugallangan',       bg: 'bg-emerald-50', text: 'text-emerald-700', dot: 'bg-emerald-500', border: 'border-emerald-200' },
  failure:   { label: 'Failure',           bg: 'bg-rose-50',    text: 'text-rose-700',    dot: 'bg-rose-500',    border: 'border-rose-200' },
};

const BRAND_COLORS = [
  { bar: 'from-indigo-500 to-blue-500',   bg: 'bg-indigo-50',  text: 'text-indigo-600',  dot: 'bg-indigo-500' },
  { bar: 'from-violet-500 to-purple-500', bg: 'bg-violet-50',  text: 'text-violet-600',  dot: 'bg-violet-500' },
  { bar: 'from-teal-500 to-emerald-500',  bg: 'bg-teal-50',    text: 'text-teal-600',    dot: 'bg-teal-500' },
  { bar: 'from-amber-500 to-orange-500',  bg: 'bg-amber-50',   text: 'text-amber-600',   dot: 'bg-amber-500' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
const getLifecycleKey = (status) => normalizeImplantStatus(status);

const getLifecycleCfg = (status) =>
  LIFECYCLE_CONFIG[getLifecycleKey(status)] || LIFECYCLE_CONFIG.placed;

const toothIdToFdi = (id) => {
  if (!id) return id;
  const s = String(id);
  const match = s.match(/^(ur|ul|lr|ll)(\d+)$/);
  if (!match) return s;
  const [, quad, num] = match;
  return { ur: '1', ul: '2', ll: '3', lr: '4' }[quad] + num;
};

const safeRender = (val, fallback = '—') => {
  if (val == null || val === '') return fallback;
  if (typeof val === 'string' || typeof val === 'number') return val;
  if (typeof val === 'object') return val.label || val.name || fallback;
  return String(val);
};

const formatReminderDays = (reminder_date) => {
  if (!reminder_date) return null;
  const today = new Date();
  const rd = new Date(reminder_date);
  const days = Math.ceil((rd - today) / 86400000);
  return days;
};

// ─── Skeleton Loader ──────────────────────────────────────────────────────────
const SkeletonCard = () => (
  <div className="bg-white rounded-[1.75rem] p-4 border border-slate-100 animate-pulse">
    <div className="flex items-center gap-3 mb-4">
      <div className="w-12 h-12 bg-slate-100 rounded-2xl" />
      <div className="flex-1 space-y-2">
        <div className="h-4 bg-slate-200 rounded-lg w-3/4" />
        <div className="h-3 bg-slate-100 rounded-lg w-1/2" />
      </div>
      <div className="w-20 h-7 bg-slate-100 rounded-xl" />
    </div>
    <div className="grid grid-cols-2 gap-2">
      <div className="h-10 bg-slate-50 rounded-xl" />
      <div className="h-10 bg-slate-50 rounded-xl" />
    </div>
  </div>
);

// ─── Status Badge ─────────────────────────────────────────────────────────────
const StatusPill = ({ status, language }) => {
  const code = normalizeImplantStatus(status);
  return (
    <span data-testid="implant-list-status" data-implant-status={code} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold border ${implantStatusClass(code)}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
      {implantStatusLabel(code, language)}
    </span>
  );
};

// ─── Resolve Service & Price ──────────────────────────────────────────────
const resolveService = (implant) => {
  if (implant.service_name && implant.service_name.trim()) return implant.service_name.trim();
  if (implant.hizmat_turi && implant.hizmat_turi.trim()) return implant.hizmat_turi.trim();
  const status = (implant.lifecycle_status || '').toLowerCase();
  if (status.includes('crown') || status.includes('karonka') || status.includes('koronka')) return 'Koronka';
  if (status.includes('abutment')) return 'Abutment';
  if (status.includes('healing') || status.includes('formik')) return 'Formik';
  return 'Implant';
};

const resolvePrice = (implant) => implantUnitPrice(implant);

const getServiceIcon = (serviceName) => {
  const s = (serviceName || '').toLowerCase();
  if (s.includes('karonka') || s.includes('crown') || s.includes('toj')) return CrownIcon;
  if (s.includes('formik') || s.includes('healing')) return FormerIcon;
  if (s.includes('abutment') || s.includes('abatment')) return AbutmentIcon;
  if (s.includes('sinus')) return SinusLiftIcon;
  if (s.includes('suyak') || s.includes('graft') || s.includes('membrana')) return BoneGraftIcon;
  if (s.includes('implant')) return ImplantIcon;
  return DentalSurgicalIcon;
};

// ─── Implant Card ─────────────────────────────────────────────────────────────
const ImplantCard = ({ implant, onStatusChange, onNavigate, today, language, t }) => {
  const cfg = getLifecycleCfg(implant.lifecycle_status);
  const teeth = [...new Set((implant.tooth_numbers || (implant.tooth_number ? [implant.tooth_number] : [])).map(String))];
  const daysLeft = formatReminderDays(implant.reminder_date);
  const isOverdue = daysLeft !== null && daysLeft < 0;
  const isUrgent = daysLeft !== null && daysLeft >= 0 && daysLeft <= 7;
  const isSoon = daysLeft !== null && daysLeft > 7 && daysLeft <= 14;

  const serviceName = resolveService(implant);
  const SvcIcon = getServiceIcon(serviceName);
  const priceVal = resolvePrice(implant);
  const firmaName = implantBrandNames(implant).join(' · ') || (implant.firma === 'Boshqa' ? (implant.firma_custom || t('common.other')) : (implant.firma || 'Dentium'));

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      className="bg-white rounded-[1.75rem] border border-slate-100 shadow-sm shadow-slate-100/60 overflow-hidden active:scale-[0.99] transition-transform"
      onClick={() => onNavigate(implant.id)}
    >
      {/* Card Top */}
      <div className="p-4">
        <div className="flex items-start justify-between gap-2 mb-3">
          {/* Avatar + Info */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Tooth Badge */}
            <div className="relative flex-shrink-0">
              <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-100 flex items-center justify-center text-teal-700">
                <SvcIcon className="w-6 h-6" />
              </div>
              {teeth.length > 0 && (
                <div className="absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] px-1 bg-teal-50 text-teal-800 rounded-lg text-[9px] font-bold border border-teal-200 ring-2 ring-white flex items-center justify-center dark:bg-teal-900 dark:text-teal-100 dark:border-teal-700 dark:ring-slate-900">
                  #{toothIdToFdi(teeth[0])}{teeth.length > 1 ? `+${teeth.length - 1}` : ''}
                </div>
              )}
            </div>

            {/* Name & Service & Firm */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-slate-900 text-white uppercase tracking-wider">
                  {serviceName}
                </span>
                {(implant.incomplete_data === true || implant.needs_fill === true || (!implant.firma && !implant.brend && !implant.firma_custom)) ? (
                  <span className="inline-flex items-center gap-1 text-[9px] font-black px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-300 animate-pulse">
                    <KiritishTalabIcon className="w-2.5 h-2.5 text-amber-600" />
                    {t('implants.needsFill')}
                  </span>
                ) : (
                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider truncate">
                    {firmaName}
                  </span>
                )}
              </div>
              <p className="text-sm font-black text-slate-900 tracking-tight truncate mt-1">
                {safeRender(implant.patient_name)}
              </p>
            </div>
          </div>

          {/* Price Tag Badge */}
          <div className="flex flex-col items-end shrink-0">
            <span className="font-mono font-black text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200">
              {formatCurrency(priceVal)}
            </span>
          </div>
        </div>

        {/* Details Row: Sana, Tish, Firma, Holat */}
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-slate-50/80 rounded-xl p-2.5 border border-slate-100/60">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">{t('implants.procedureDate')}</p>
            <div className="flex items-center gap-1">
              <Calendar className="w-3 h-3 text-slate-400" />
              <p className="text-[11px] font-bold text-slate-700 font-mono">{formatClinicDate(implant.placement_date)}</p>
            </div>
          </div>

          <div className="bg-slate-50/80 rounded-xl p-2.5 border border-slate-100/60 flex items-center justify-between">
            <div>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">{t('implants.table.status')}</p>
              <StatusPill status={implant.lifecycle_status} language={language} />
            </div>
          </div>
        </div>

        {/* Extra Services */}
        {implant.extra_services?.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {implant.extra_services.slice(0, 2).map(sid => (
              <span key={sid} className="px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-lg text-[9px] font-bold border border-indigo-100">
                {EXTRA_SERVICES.find(s => s.id === sid)?.label?.split(' ')[0] || sid}
              </span>
            ))}
            {implant.extra_services.length > 2 && (
              <span className="px-2 py-0.5 bg-slate-100 text-slate-500 rounded-lg text-[9px] font-bold">
                +{implant.extra_services.length - 2}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Card Footer — Quick Actions */}
      <div className="px-4 py-2.5 bg-slate-50/60 border-t border-slate-100/80 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {implant.patient_phone && (
            <button
              onClick={(e) => { e.stopPropagation(); window.location.href = `tel:${implant.patient_phone}`; }}
              className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100 active:scale-90 transition-transform"
            >
              <Phone className="w-3.5 h-3.5" />
            </button>
          )}
          {implant.patient_phone && (
            <button
              onClick={(e) => { e.stopPropagation(); window.open(`https://t.me/${implant.patient_phone.replace(/\D/g, '')}`, '_blank'); }}
              className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-100 active:scale-90 transition-transform"
            >
              <MessageCircle className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1 text-slate-400">
          <span className="text-xs font-bold">{t('common.details')}</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </div>
      </div>
    </motion.div>
  );
};

// ─── Stat Card ─────────────────────────────────────────────────────────────────
const StatCard = ({ value, label, icon: Icon, color, bg, delay = 0, badge }) => (
  <motion.div
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay }}
    className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-sm relative overflow-hidden"
  >
    <div className={`absolute -right-2 -top-2 w-14 h-14 ${bg} opacity-30 rounded-full blur-xl`} />
    <div className={`w-8 h-8 rounded-xl ${bg} flex items-center justify-center mb-2`}>
      <Icon className={`w-4 h-4 ${color}`} />
    </div>
    <p className="text-lg font-[900] text-slate-900 leading-none tracking-tighter">
      {value}
      {badge && <span className="text-[10px] font-bold text-slate-400 ml-0.5">{badge}</span>}
    </p>
    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mt-0.5">{label}</p>
  </motion.div>
);

// ─── Filter Sheet ─────────────────────────────────────────────────────────────
const FilterSheet = ({ open, onClose, filterStatus, setFilterStatus, filterFirma, setFilterFirma, onReset }) => {
  const { t, language } = useTranslation();
  const sheet = (
  <AnimatePresence>
    {open && (
      <>
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          data-app-overlay=""
          className="app-overlay-fill fixed inset-0 bg-black/40 backdrop-blur-[2px] z-[100]"
          onClick={onClose}
        />
        <motion.div
          initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 28, stiffness: 320 }}
          className="fixed bottom-0 left-0 right-0 bg-white rounded-t-[2.5rem] z-[110] pb-safe"
        >
          <div className="flex flex-col p-5 pb-8">
            {/* Handle */}
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-5" />

            <div className="flex items-center justify-between mb-5">
              <h3 className="text-base font-[900] text-slate-900 uppercase tracking-tight">{t('common.filter')}</h3>
              <button
                onClick={onReset}
                className="text-[11px] font-bold text-rose-500 uppercase tracking-wider"
              >
                {t('common.clear')}
              </button>
            </div>

            {/* Status Filter */}
            <div className="mb-5">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2.5">{t('implants.table.status')}</p>
              <div className="flex flex-wrap gap-2">
                {[null, ...Object.keys(LIFECYCLE_CONFIG)].map(s => {
                  const isActive = filterStatus === s;
                  return (
                    <button
                      key={s || 'all'}
                      onClick={() => setFilterStatus(s)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                        isActive
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-600 border-slate-100'
                      }`}
                    >
                      {s ? implantStatusLabel(s, language) : t('implants.all')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Brand Filter */}
            <div className="mb-5">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2.5">{t('implants.wizard.brand')}</p>
              <div className="flex flex-wrap gap-2">
                {[null, 'Nobel', 'Osstem', 'Straumann', 'Nucleoss', 'Boshqa'].map(f => {
                  const isActive = filterFirma === f;
                  return (
                    <button
                      key={f || 'all'}
                      onClick={() => setFilterFirma(f)}
                      className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all ${
                        isActive
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-600 border-slate-100'
                      }`}
                    >
                      {f === 'Boshqa' ? t('common.other') : (f || t('implants.all'))}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-full py-3.5 bg-slate-900 text-white rounded-2xl font-black text-sm uppercase tracking-wider"
            >
              {t('implants.applyFilter')}
            </button>
          </div>
        </motion.div>
      </>
    )}
  </AnimatePresence>
  );
  if (typeof document === 'undefined') return sheet;
  return createPortal(sheet, document.body);
};

// ─── Status Update Sheet ──────────────────────────────────────────────────────
const StatusUpdateSheet = ({ open, implant, onClose, onUpdate, updating }) => {
  const { t, language } = useTranslation();
  const sheet = (
  <AnimatePresence>
    {open && implant && (
      <>
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          data-app-overlay=""
          className="app-overlay-fill fixed inset-0 bg-black/40 backdrop-blur-[2px] z-[100]"
          onClick={onClose}
        />
        <motion.div
          initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 28, stiffness: 320 }}
          className="fixed bottom-0 left-0 right-0 bg-white rounded-t-[2.5rem] z-[110] pb-safe"
        >
          <div className="flex flex-col p-5 pb-8">
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-5" />
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-[900] text-slate-900">{t('implants.changeStatus')}</h3>
              <button onClick={onClose} className="p-2 rounded-xl bg-slate-100">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <p className="text-[11px] font-bold text-slate-400 mb-4">
              {safeRender(implant.patient_name)} — #{(implant.tooth_numbers || [implant.tooth_number]).map(toothIdToFdi).join(', #')}
            </p>

            <div className="space-y-2">
              {Object.entries(LIFECYCLE_CONFIG).map(([key, cfg]) => {
                const currentKey = getLifecycleKey(implant.lifecycle_status);
                const isActive = currentKey === key;
                return (
                  <button
                    key={key}
                    onClick={() => onUpdate(implant, key)}
                    disabled={updating || isActive}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl border transition-all ${
                      isActive
                        ? `${cfg.bg} ${cfg.border} ${cfg.text}`
                        : 'bg-slate-50 border-slate-100 text-slate-700 active:scale-[0.98]'
                    }`}
                  >
                    <span className="text-lg">{cfg.emoji}</span>
                    <span className="text-sm font-bold flex-1 text-left">{implantStatusLabel(key, language)}</span>
                    {isActive && (
                      <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shadow-sm">
                        <CheckCircle2 className={`w-3.5 h-3.5 ${cfg.text}`} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </motion.div>
      </>
    )}
  </AnimatePresence>
  );
  if (typeof document === 'undefined') return sheet;
  return createPortal(sheet, document.body);
};

// ─── Main Component ───────────────────────────────────────────────────────────
export default function MobileImplants() {
  const navigate = useNavigate();
  const { t, language } = useTranslation();
  const { user, isDoctor } = useAuth();
  const hasImplantsAccess = useFeature('implants');

  const [implants, setImplants] = useState([]);
  const [showAllControl, setShowAllControl] = useState(false);
  const [patients, setPatients] = useState([]);
  const [services, setServices] = useState([]);
  const [brands, setBrands] = useState([]);
  const [brandsModalOpen, setBrandsModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const hasLoadedInitial = useRef(false);
  const loadingTimerRef = useRef(null);

  const [search, setSearch] = useRestorableState('mImplantSearch', '');
  const [storedTab, setActiveTab] = useRestorableState('mImplantTab', 'list');
  const activeTab = mobileImplantTab(storedTab);
  const [filterStatus, setFilterStatus] = useRestorableState('mImplantStatus', null);
  const [storedFirma, setFilterFirma] = useRestorableState('mImplantFirma', null);
  const filterFirma = isAllBrands(storedFirma) ? null : storedFirma;
  const [showFilter, setShowFilter] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [extraServiceModalOpen, setExtraServiceModalOpen] = useState(false);
  const [editingExtraService, setEditingExtraService] = useState(null);
  const [extraServicesManagerOpen, setExtraServicesManagerOpen] = useState(false);
  const [statusSheet, setStatusSheet] = useState({ open: false, implant: null });
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const today = useMemo(() => new Date(), []);

  // ── Load Data ──
  const load = useCallback(async () => {
    if (!hasImplantsAccess) return;
    try {
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);
      if (!hasLoadedInitial.current) {
        loadingTimerRef.current = setTimeout(() => setLoading(true), 150);
      }
      const [imps, pats] = await Promise.all([
        base44.entities.Implant.list('-created_date', 300),
        base44.entities.Patient.list('full_name', 100),
      ]);
      // Doktor bo'lsa faqat o'z bemorlarining implantlarini ko'rsin
      let filteredImps = imps || [];
      if (isDoctor && user?.id) {
        const patientById = new Map((pats || []).map((patient) => [String(patient.id), patient]));
        filteredImps = filteredImps.filter((implant) => doctorSeesClinicalRow(
          implant,
          user,
          patientById.get(String(implant.patient_id)),
        ));
      }
      setImplants(filteredImps);
      setPatients(pats || []);
      setLoading(false);
      const [svcs, brnds] = await Promise.all([
        base44.entities.Service.filter({ is_active: true }, 'name', 100),
        getOrSeedImplantBrands(),
      ]);
      // Viewing must not create treatment plans, debt payments, or update patients.total_debt.
      // The owner dialog on this page is the only backfill entry.
      setServices(svcs || []);
      setBrands(brnds || []);
      hasLoadedInitial.current = true;
    } catch (err) {
      if (err?.code === 'session_expired' || err?.code === 403) return;
      console.error('Failed to load implants:', err);
      toast.error(t('implants.wizard.implantsLoadError'));
    } finally {
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);
      setLoading(false);
    }
  }, [hasImplantsAccess, isDoctor, user?.id]);

  useEffect(() => { load(); }, [load]);

  // ── FAB custom event ──
  useEffect(() => {
    const handler = () => setAddOpen(true);
    window.addEventListener('open-implants-add', handler);
    return () => window.removeEventListener('open-implants-add', handler);
  }, []);

  // ── Stats ──
  const stats = useMemo(() => {
    const total = implants.length;
    const thirtyAgo = addDaysKey(tashkentToday(), -30);
    const recent = implants.filter(i => i.placement_date >= thirtyAgo).length;
    const failures = implants.filter(i => getLifecycleKey(i.lifecycle_status) === 'failure').length;
    const completed = implants.filter(i => getLifecycleKey(i.lifecycle_status) === 'completed').length;
    const finished = completed + failures;
    const successRate = finished > 0 ? Math.round((completed / finished) * 100) : null;
    const needsControl = implants.filter(i => {
      if (!i.reminder_date) return false;
      const diff = (new Date(i.reminder_date) - today) / 86400000;
      return diff <= 14 && diff >= -7;
    });

    const brandMap = {};
    implants.forEach(i => {
      const b = i.firma === 'Boshqa' ? (i.firma_custom || t('common.other')) : i.firma;
      if (b) brandMap[b] = (brandMap[b] || 0) + 1;
    });
    const topBrands = Object.entries(brandMap).sort((a, b) => b[1] - a[1]).slice(0, 4);

    const statusDist = {};
    implants.forEach(i => {
      const k = getLifecycleKey(i.lifecycle_status);
      statusDist[k] = (statusDist[k] || 0) + 1;
    });

    return { total, recent, failures, completed, successRate, needsControl, topBrands, statusDist };
  }, [implants, today]);

  // ── Filtered ──
  const filtered = useMemo(() => {
    return implants.filter(i => {
      const teeth = i.tooth_numbers || (i.tooth_number ? [i.tooth_number] : []);
      const matchSearch = !search ||
        i.patient_name?.toLowerCase().includes(search.toLowerCase()) ||
        teeth.some(n => String(n).includes(search));
      const matchStatus = !filterStatus ||
        getLifecycleKey(i.lifecycle_status) === filterStatus;
      const matchFirma = implantMatchesBrand(i, filterFirma, implantBrandNames(i));
      return matchSearch && matchStatus && matchFirma;
    });
  }, [implants, search, filterStatus, filterFirma]);

  const activeFilters = (filterStatus ? 1 : 0) + (filterFirma ? 1 : 0);

  // ── Status Update ──
  const handleStatusUpdate = async (implant, newStatusKey) => {
    const statusLabel = Object.keys(LIFECYCLE_MAPPING).find(k => LIFECYCLE_MAPPING[k] === newStatusKey) || newStatusKey;
    setUpdatingStatus(true);
    const oldImplants = [...implants];
    setImplants(prev => prev.map(item =>
      item.id === implant.id ? { ...item, lifecycle_status: statusLabel } : item
    ));
    try {
      await base44.entities.Implant.update(implant.id, { lifecycle_status: statusLabel }, { silent: true });
      toast.success(t('implants.statusUpdated'));
      await autoSyncImplantPlan({ ...implant, lifecycle_status: statusLabel })
        .catch((planErr) => {
          console.error('Implant plan status sync failed:', planErr);
          toast.warning(t('remaining.implants.form.planSyncFailed'));
        });
      setStatusSheet({ open: false, implant: null });
    } catch (e) {
      setImplants(oldImplants);
      toast.error(t('common.error'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  // ── Paywall ──
  if (!hasImplantsAccess) return <Paywall featureName="implants" />;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F8FAFC] pb-28">
      <PullToRefresh onRefresh={load}>
        {/* ── Header ── */}
        <div className="overflow-x-hidden px-4 pt-2 pb-3">
          <PageHeader
            className="mb-2"
            actions={<HeaderAction onClick={() => setAddOpen(true)} ariaLabel={t('implants.addNew')} />}
          >
            <div className="min-w-0">
              <h1 className="flex min-w-0 items-center gap-2 text-xl font-[900] tracking-tight text-slate-900">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 shadow-md shadow-indigo-200">
                  <ImplantIcon className="h-4 w-4 text-white" />
                </span>
                <span className="min-w-0">{t('implants.title')}</span>
              </h1>
              <p className="mt-1 truncate text-xs font-bold text-slate-500">
                {t('implants.opsSummary', { count: filtered.length, rate: stats.successRate == null ? '—' : `${stats.successRate}%` })}
              </p>
            </div>
          </PageHeader>
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => setExtraServicesManagerOpen(true)}
            aria-label={t('implants.extraPriceList')}
            title={t('implants.extraPriceList')}
            className="mb-3 inline-flex h-9 items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-bold text-indigo-700"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-indigo-600" />
            <span>{t('implants.prices')}</span>
          </motion.button>
          <ImplantBackfillPanel
            user={user}
            implants={implants}
            patients={patients}
            ready={!loading}
            onChanged={load}
          />

          {/* ── Tabs ── */}
          <div className="flex gap-2 mb-3">
            {[
              { key: 'list', label: t('implants.list') },
              { key: 'stats', label: t('implants.statsTab') }
            ].map(tab => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex-1 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${
                  activeTab === tab.key
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white text-slate-500 border border-slate-100'
                }`}
              >
                {tab.label}
                {tab.key === 'list' && (
                  <span className="ml-1">({filtered.length})</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* ── LIST TAB ── */}
        {activeTab === 'list' && (
          <div className="px-4 pb-28 space-y-3">
            {/* Search + Filter Row */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder={t('implants.searchPatientOrTooth')}
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 placeholder-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-200"
                />
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2"
                  >
                    <X className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                )}
              </div>
              <button
                onClick={() => setShowFilter(true)}
                className={`relative w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0 transition-all ${
                  activeFilters > 0
                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-200'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                {activeFilters > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-rose-500 text-white rounded-full text-[9px] font-black flex items-center justify-center border-2 border-white">
                    {activeFilters}
                  </span>
                )}
              </button>
            </div>

            {/* Urgent Alerts Strip */}
            <AnimatePresence>
              {stats.needsControl.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="space-y-2"
                >
                  <button type="button" onClick={() => setShowAllControl((v) => !v)} className="w-full flex items-center gap-3 bg-[#FFF8E8] border border-amber-200 rounded-2xl px-3 py-3 text-left active:scale-[0.99]">
                    <span className="w-9 h-9 bg-amber-500 rounded-full flex items-center justify-center shrink-0"><AlertTriangle className="w-5 h-5 text-white" /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[16px] font-extrabold text-orange-600 uppercase">{t('implants.followUpCount', { count: stats.needsControl.length })}</span>
                      <span className="block text-[13px] text-slate-600">{t('implants.followUpSoon')}</span>
                    </span>
                    <ChevronRight className={`w-5 h-5 text-orange-500 shrink-0 transition-transform ${showAllControl ? 'rotate-90' : ''}`} />
                  </button>
                  {stats.needsControl.slice(0, showAllControl ? 50 : 3).map(i => {
                    const days = formatReminderDays(i.reminder_date);
                    const teeth = (i.tooth_numbers || [i.tooth_number]).filter(Boolean).map(toothIdToFdi).join(', ');
                    const brand = i.firma === 'Boshqa' ? (i.firma_custom || t('common.other')) : (i.firma || i.brend || '');
                    const placed = i.placement_date ? formatClinicDate(i.placement_date) : '';
                    return (
                      <button
                        key={i.id}
                        onClick={() => navigate(`/implants/${i.id}`)}
                        className="w-full flex items-center gap-3 bg-[#FFFCF3] rounded-2xl px-3 py-3 border border-amber-100 text-left active:scale-[0.99] transition-transform"
                      >
                        <span className="min-w-[52px] h-10 px-2 rounded-full bg-amber-100 text-orange-600 text-[15px] font-extrabold flex items-center justify-center shrink-0">#{teeth.replace(/\s/g, '')}</span>
                        <span className="flex-1 min-w-0">
                          <span className="block wrap-words text-[15px] font-extrabold text-slate-900">{i.patient_name}</span>
                          <span className="block text-[13px] text-slate-500 truncate">{[brand, implantStatusLabel(i.lifecycle_status, language)].filter(Boolean).join(' · ') || t('implants.title')}</span>
                          <span className="flex items-center gap-3 mt-0.5 text-[13px] text-slate-600">
                            {placed && <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{placed}</span>}
                            {teeth && <span className="flex items-center gap-1">🦷 {teeth}</span>}
                          </span>
                        </span>
                        <span className={`shrink-0 flex items-center gap-1 h-8 px-2.5 rounded-full text-[13px] font-bold ${days < 0 ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-orange-600'}`}>
                          <Clock className="w-3.5 h-3.5" />{days < 0 ? t('implants.alerts.overdue', { days: Math.abs(days) }) : days === 0 ? t('common.today') : t('implants.daysLeft', { count: days })}
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Results info */}
            {(search || filterStatus || filterFirma) && (
              <p className="text-[13px] font-black text-slate-400 uppercase tracking-widest px-1">
                {filtered.length} ta natija
                {search && ` · "${search}"`}
              </p>
            )}

            {/* Cards */}
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map(i => <SkeletonCard key={i} />)}
              </div>
            ) : filtered.length === 0 ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="py-10 flex flex-col items-center gap-2 text-center"
              >
                <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center">
                  <ImplantGlyph className="w-10 h-10 text-slate-300" />
                </div>
                <p className="text-[17px] font-extrabold text-slate-700 uppercase">
                  {search ? t('implants.noResults') : t('implants.noneYet')}
                </p>
                {!search && <p className="text-[14px] text-slate-500 max-w-[240px]">{t('implants.startList')}</p>}
                {!search && (
                  <button
                    onClick={() => setAddOpen(true)}
                    className="mt-2 h-12 flex items-center gap-2 bg-indigo-600 text-white px-8 rounded-2xl text-[15px] font-extrabold uppercase shadow-lg shadow-indigo-600/25"
                  >
                    <Plus className="w-5 h-5" /> {t('common.add')}
                  </button>
                )}
              </motion.div>
            ) : (
              <AnimatePresence mode="popLayout">
                <div className="space-y-3">
                  {filtered.map(implant => (
                    <div key={implant.id} className="relative">
                      <ImplantCard
                        implant={implant}
                        today={today}
                        language={language}
                        t={t}
                        onNavigate={(id) => navigate(`/implants/${id}`)}
                        onStatusChange={(imp) => setStatusSheet({ open: true, implant: imp })}
                      />
                      {/* Long press / swipe hint — status change button */}
                      <button
                        onClick={(e) => { e.stopPropagation(); setStatusSheet({ open: true, implant }); }}
                        className="absolute top-3 right-3 w-7 h-7 bg-slate-100 rounded-xl flex items-center justify-center z-10 active:scale-90 transition-transform"
                        style={{ display: 'none' }}
                      />
                    </div>
                  ))}
                </div>
              </AnimatePresence>
            )}
          </div>
        )}

        {/* ── STATS TAB ── */}
        {activeTab === 'stats' && (
          <div className="px-4 pb-4 space-y-4">
            {/* Stats Grid */}
            <div className="grid grid-cols-2 gap-3">
              <StatCard value={stats.total}        label={t('implants.stats.total')}   icon={ImplantIcon}          color="text-indigo-600" bg="bg-indigo-50"  delay={0.05} />
              <StatCard value={stats.recent}       label={t('implants.stats.recent')}       icon={TrendingUp}   color="text-blue-600"   bg="bg-blue-50"   delay={0.10} />
              <StatCard value={stats.successRate == null ? '—' : `${stats.successRate}%`} label={t('implants.stats.success')} icon={CheckCircle2} color="text-emerald-600" bg="bg-emerald-50" delay={0.15} badge={stats.failures > 0 ? t('implants.failedCount', { count: stats.failures }) : ''} />
              <StatCard value={stats.needsControl.length} label={t('implants.stats.control')} icon={Bell} color="text-amber-600"  bg="bg-amber-50"  delay={0.20} />
            </div>

            {/* Brand Performance & Stock */}
            <motion.div
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
              className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-xl bg-indigo-50 flex items-center justify-center">
                    <Target className="w-3.5 h-3.5 text-indigo-600" />
                  </div>
                  <h3 className="text-xs font-[900] text-slate-900 uppercase tracking-tight">{t('implants.brandsStock')}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setBrandsModalOpen(true)}
                  className="px-2.5 py-1 rounded-xl bg-indigo-50 text-indigo-700 font-black text-[10px] uppercase tracking-wider flex items-center gap-1 border border-indigo-200/50"
                >
                  <Package className="w-3 h-3" />
                  {t('nav.manage')}
                </button>
              </div>

              {(() => {
                const brandsWithStats = calculateBrandStockStats(brands, implants);
                const placedBrands = brandsWithStats.filter(b => b.used_count > 0).sort((a, b) => b.used_count - a.used_count);

                if (placedBrands.length === 0) {
                  return (
                    <div className="py-6 text-center space-y-1">
                      <p className="text-xs font-bold text-slate-500">{t('implants.noneYet')}</p>
                      <p className="text-[10px] text-slate-400">{t('implants.shareHint')}</p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {placedBrands.map((brand, idx) => {
                      const col = BRAND_COLORS[idx % BRAND_COLORS.length];
                      const sharePct = stats.total > 0 ? Math.round((brand.used_count / stats.total) * 100) : 0;

                      return (
                        <div key={brand.id || brand.name} className="p-1.5 rounded-xl">
                          <div className="flex items-center justify-between mb-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={`w-2 h-2 rounded-full ${col.dot} shrink-0`} />
                              <span className="text-xs font-[900] text-slate-800 uppercase tracking-wide truncate">{brand.name}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className={`text-[10px] font-black ${col.text} ${col.bg} px-1.5 py-0.5 rounded-md`}>
                                {sharePct}%
                              </span>
                              <span className="text-xs font-black text-slate-900">{brand.used_count} {t('common.countUnit')}</span>
                              <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-md ${
                                brand.is_out_of_stock 
                                  ? 'bg-rose-100 text-rose-700' 
                                  : brand.is_low_stock 
                                    ? 'bg-amber-100 text-amber-800' 
                                    : 'bg-emerald-50 text-emerald-700'
                              }`}>
                                {t('implants.stockLeft', { count: brand.remaining_stock })}
                              </span>
                            </div>
                          </div>
                          <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${sharePct}%` }}
                              transition={{ duration: 0.8, delay: idx * 0.1, ease: 'easeOut' }}
                              className={`h-full bg-gradient-to-r ${col.bar} rounded-full`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              <button
                type="button"
                onClick={() => setBrandsModalOpen(true)}
                className="w-full pt-2 border-t border-slate-100 text-center text-xs font-black text-indigo-600 tracking-tight"
              >
                {t('implants.viewBrandsStock', { count: brands.length })}
              </button>
            </motion.div>

            {/* Lifecycle Distribution */}
            <motion.div
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.30 }}
              className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm"
            >
              <div className="flex items-center gap-2 mb-4">
                <div className="w-7 h-7 rounded-xl bg-emerald-50 flex items-center justify-center">
                  <Activity className="w-3.5 h-3.5 text-emerald-600" />
                </div>
                <h3 className="text-xs font-[900] text-slate-900 uppercase tracking-tight">{t('implants.lifecycleStates')}</h3>
              </div>
              <div className="space-y-2">
                {Object.entries(LIFECYCLE_CONFIG).map(([key, cfg]) => {
                  const cnt = stats.statusDist[key] || 0;
                  if (cnt === 0) return null;
                  return (
                    <div key={key} className={`flex items-center justify-between px-3 py-2.5 rounded-xl ${cfg.bg} border ${cfg.border}`}>
                      <div className="flex items-center gap-2">
                        <span>{cfg.emoji}</span>
                        <span className={`text-[11px] font-bold ${cfg.text} uppercase tracking-wide`}>{implantStatusLabel(key, language)}</span>
                      </div>
                      <span className={`text-sm font-[900] ${cfg.text}`}>{cnt}</span>
                    </div>
                  );
                })}
                {stats.total === 0 && (
                  <p className="text-center text-[11px] font-bold text-slate-400 py-6">{t('implants.noData')}</p>
                )}
              </div>
            </motion.div>

            {/* Quick Nav to List */}
            {stats.total > 0 && (
              <button
                onClick={() => setActiveTab('list')}
                className="w-full flex items-center justify-between bg-slate-900 text-white rounded-2xl px-5 py-3.5"
              >
                <span className="text-sm font-black uppercase tracking-wider">{t('implants.viewList')}</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </PullToRefresh>

      {/* ── Filter Sheet ── */}
      <BackClose open={!!showFilter} onClose={() => setShowFilter(false)} />
      <FilterSheet
        open={showFilter}
        onClose={() => setShowFilter(false)}
        filterStatus={filterStatus}
        setFilterStatus={setFilterStatus}
        filterFirma={filterFirma}
        setFilterFirma={setFilterFirma}
        onReset={() => { setFilterStatus(null); setFilterFirma(null); }}
      />

      {/* ── Status Update Sheet ── */}
      <BackClose open={!!(statusSheet.open && statusSheet.implant)} onClose={() => setStatusSheet({ open: false, implant: null })} />
      <StatusUpdateSheet
        open={statusSheet.open}
        implant={statusSheet.implant}
        onClose={() => setStatusSheet({ open: false, implant: null })}
        onUpdate={handleStatusUpdate}
        updating={updatingStatus}
      />

      {/* ── Add Implant Modal ── */}
      <ImplantForm
        open={addOpen}
        onClose={() => setAddOpen(false)}
        patients={patients}
        services={services}
        onSaved={() => { load(); setAddOpen(false); toast.success(t('implants.added')); }}
      />

      {/* ── Add/Edit Extra Service Modal (Patient operation) ── */}
      <ExtraServiceModal
        open={extraServiceModalOpen || !!editingExtraService}
        onClose={() => { setExtraServiceModalOpen(false); setEditingExtraService(null); }}
        patients={patients}
        serviceItem={editingExtraService}
        onSaved={() => { load(); setExtraServiceModalOpen(false); setEditingExtraService(null); }}
      />

      {/* ── Extra Services & Price List Management Modal ── */}
      <ExtraServicesManagerModal
        open={extraServicesManagerOpen}
        onClose={() => setExtraServicesManagerOpen(false)}
        onServicesUpdated={load}
      />

      {/* ── Brands & Stock Management Modal ── */}
      <ImplantBrandsModal
        open={brandsModalOpen}
        onClose={() => setBrandsModalOpen(false)}
        implants={implants}
        onBrandsUpdated={load}
      />
    </div>
  );
}
