import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createSubmitLock } from '@/lib/submitLock';
import { useRestorableState } from '@/hooks/useRestorableState';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { 
  Plus, Search, Check, X, ArrowLeft, User, Sparkles, Trash2, ClipboardList, Info,
  Activity, Scissors, Layers, TrendingUp, Syringe, Baby, CheckCircle2, Lock, SlidersHorizontal, FileText, ChevronRight, FilePlus2, ArrowRight
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { FINANCE_LIST_LIMIT } from '@/lib/clinicFinance';
import { isPlanLocked } from '@/lib/planLock';
import { Button } from '@/components/ui/button';
import PullToRefresh from '@/components/ui/PullToRefresh';
import ProfessionalOdontogram from '@/components/patients/ProfessionalOdontogram';
import { formatCurrency, formatMoneyAmount, formatPhone } from '@/lib/utils';
import { deleteTreatmentPlan, planAllocatedPaid } from '@/lib/treatmentDelete';
import { formatClinicDate } from '@/lib/clinicTime';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  PLAN_ODONTOGRAM_CHROME,
  PLAN_WIZARD_STEPS,
  applyPlanToothTap,
  planServicesTooth,
  planWizardAdvance,
  planWizardBack,
  planWizardCanOpenStep,
  shouldShowPlanServices,
} from '@/lib/treatmentPlanWizard';
import { Label } from '@/components/ui/label';
import TreatmentPlanInvoice from '@/components/treatments/TreatmentPlanInvoice';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n/LanguageContext';
import { HeaderAction } from '@/components/layout/PageHeader';
import { useClinic } from '@/lib/ClinicContext';
import PatientSelect from '@/components/patients/PatientSelect';
import { useAuth } from '@/lib/AuthContext';
import { resolveTreatingDoctor } from '@/lib/treatingDoctor';
import JawChoice from '@/components/patients/JawChoice';
import {
  buildJawPlanLines,
  isJawStorageKey,
  jawFamily,
  jawFamilyTitle,
  jawFromFdi,
  jawLabel,
  jawPlanTotal,
  jawScopeFromLabel,
  jawStorageKey,
} from '@/lib/jawServices';

// Internal tish ID ('ur6') ni FDI raqamga ('16') aylantirish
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

const CATEGORY_MAP = {
  'TERAPIYA (ENDO + PLOMBA)': { icon: Activity, color: 'text-blue-500', bg: 'bg-blue-50', border: 'border-l-blue-500' }, // i18n-allow: stored status value
  'TERAPIYA( ENDO +PLOMBA)': { icon: Activity, color: 'text-blue-500', bg: 'bg-blue-50', border: 'border-l-blue-500' }, // i18n-allow: stored status value
  'XIRURGIYA': { icon: Scissors, color: 'text-rose-500', bg: 'bg-rose-50', border: 'border-l-rose-500' }, // i18n-allow: stored status value
  'ORTOPEDIYA': { icon: Layers, color: 'text-violet-500', bg: 'bg-violet-50', border: 'border-l-violet-500' }, // i18n-allow: stored status value
  'ORTODONTIYA': { icon: TrendingUp, color: 'text-emerald-500', bg: 'bg-emerald-50', border: 'border-l-emerald-500' }, // i18n-allow: stored status value
  'GIGIENA VA PROFILAKTIKA': { icon: Sparkles, color: 'text-cyan-500', bg: 'bg-cyan-50', border: 'border-l-cyan-500' }, // i18n-allow: stored status value
  'ESTETIK STOMATOLOGIYA': { icon: Sparkles, color: 'text-pink-500', bg: 'bg-pink-50', border: 'border-l-pink-500' }, // i18n-allow: stored status value
  'BOLALAR STOMATOLOGIYASI': { icon: Baby, color: 'text-orange-500', bg: 'bg-orange-50', border: 'border-l-orange-500' }, // i18n-allow: stored status value
  'IMPLANTATSIYA': { icon: Syringe, color: 'text-indigo-500', bg: 'bg-indigo-50', border: 'border-l-indigo-500' }, // i18n-allow: stored status value
  'ENDODONTIYA': { icon: Activity, color: 'text-teal-500', bg: 'bg-teal-50', border: 'border-l-teal-500' } // i18n-allow: stored status value
};

const CATEGORY_LABEL_KEYS = {
  'TERAPIYA (ENDO + PLOMBA)': 'treatmentPlan.catTherapy', // i18n-allow: stored status value
  'TERAPIYA( ENDO +PLOMBA)': 'treatmentPlan.catTherapy', // i18n-allow: stored status value
  'XIRURGIYA': 'treatmentPlan.catSurgery', // i18n-allow: stored status value
  'ORTOPEDIYA': 'treatmentPlan.catOrthopedics', // i18n-allow: stored status value
  'ORTODONTIYA': 'treatmentPlan.catOrthodontics', // i18n-allow: stored status value
  'GIGIENA VA PROFILAKTIKA': 'treatmentPlan.catHygiene', // i18n-allow: stored status value
  'ESTETIK STOMATOLOGIYA': 'treatmentPlan.catEsthetics', // i18n-allow: stored status value
  'BOLALAR STOMATOLOGIYASI': 'treatmentPlan.catPediatric', // i18n-allow: stored status value
  'IMPLANTATSIYA': 'treatmentPlan.catImplant', // i18n-allow: stored status value
  'ENDODONTIYA': 'treatmentPlan.catEndodontics' // i18n-allow: stored status value
};

const getCategoryStyle = (cat) => {
  return CATEGORY_MAP[cat] || { icon: ClipboardList, color: 'text-slate-500', bg: 'bg-slate-50', border: 'border-l-slate-400' };
};

const getInitials = (name) => {
  if (!name) return 'B';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
};

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}.${month}.${year}`;
  } catch(e) {
    return '';
  }
};

const formatCompactCurrency = (value) => formatMoneyAmount(value);

export default function MobileTreatmentPlansV2() {
  const { t } = useTranslation();
  const categoryLabel = (cat) => {
    if (!cat || cat === 'all') return t('common.all');
    const key = CATEGORY_LABEL_KEYS[cat];
    return key ? t(key) : cat;
  };
  const wizardStepLabel = (stepKey) => {
    if (stepKey === 'patient') return t('patients.wizard.patient');
    if (stepKey === 'services') return t('patients.wizard.services');
    return t('common.finish');
  };
  const { clinicName } = useClinic();
  const { user, isDoctor } = useAuth();
  const [plans, setPlans] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [patients, setPatients] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useRestorableState('searchQuery', '');
  const [statusFilter, setStatusFilter] = useRestorableState('statusFilter', 'all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showInvoice, setShowInvoice] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [saving, setSaving] = useState(false);
  const saveLockRef = useRef(createSubmitLock());
  const [completedServices, setCompletedServices] = useState([]);
  const [step, setStep] = useState(1);
  const [selectedTeeth, setSelectedTeeth] = useState([]);
  const [toothServices, setToothServices] = useState({});
  const [jawPrompt, setJawPrompt] = useState(null);
  const [focusedTooth, setFocusedTooth] = useState(null);
  const [activeCategory, setActiveCategory] = useState('all');
  const [formData, setFormData] = useState({ patient_id: '', name: '', status: 'Planned', total_price: '' });

  const groupedServices = useMemo(() => {
    if (!selectedPlan?.services) return [];
    
    // Check if it is already grouped (mobile V2 format)
    const isGrouped = selectedPlan.services.some(s => s.items || s.tooth_id);
    if (isGrouped) {
      return selectedPlan.services.map((s, idx) => ({
        tooth_id: s.tooth_id || s.tooth || 'general',
        items: (s.items || [s]).map((item, sI) => ({
          ...item,
          originalIndex: s.items ? `${idx}-${sI}` : `${idx}`
        }))
      }));
    }
    
    // Flat format (desktop format) -> Group by tooth
    const groups = {};
    selectedPlan.services.forEach((s, idx) => {
      const tId = s.tooth || s.tooth_number || s.tooth_id || 'general';
      if (!groups[tId]) {
        groups[tId] = [];
      }
      groups[tId].push({ ...s, originalIndex: `${idx}` });
    });
    
    return Object.entries(groups).map(([tId, items]) => ({
      tooth_id: tId,
      items
    }));
  }, [selectedPlan]);

  // Sync completedServices state with database plan status
  useEffect(() => {
    if (selectedPlan && showDetailModal) {
      const completed = [];
      (selectedPlan.services || []).forEach(toothGroup => {
        (toothGroup.items || []).forEach(item => {
          if (item.status === 'Completed') {
            completed.push(`${toothGroup.tooth_id}_${item.service_id}`);
          }
        });
      });
      setCompletedServices(completed);
    } else {
      setCompletedServices([]);
    }
  }, [selectedPlan, showDetailModal]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const planFilter = isDoctor && user?.id ? { doctor_id: user.id } : {};
      const [pl, pa, se] = await Promise.all([
        isDoctor && user?.id ? base44.entities.TreatmentPlan.filter(planFilter, '-created_date', FINANCE_LIST_LIMIT) : base44.entities.TreatmentPlan.list('-created_date', FINANCE_LIST_LIMIT),
        base44.entities.Patient.list('-created_date', 50),
        base44.entities.Service.list('name', 500)
      ]);
      setPlans(pl || []); setPatients(pa || []); setServices(se || []);
      base44.entities.User.filter({ role: 'doctor' }, 'name').then((d) => setDoctors(d || [])).catch(() => setDoctors([]));
    } catch (e) { console.error(e); } finally { setLoading(false); }
  }, [isDoctor, user]);

  useEffect(() => { loadData(); }, [loadData]);

  const dynamicCategories = useMemo(() => {
    const categories = new Set(['all']);
    services.forEach(s => { if (s.category) categories.add(s.category); });
    return Array.from(categories);
  }, [services]);

  const handleSaveInternal = async () => {
    if (!saveLockRef.current.tryAcquire()) return;
    if (!formData.patient_id) { toast.error(t('treatmentPlan.selectPatientRequired')); saveLockRef.current.release(); return; }
    setSaving(true);
    try {
      const p = patients.find(x => x.id === formData.patient_id);
      const targetDoc = resolveTreatingDoctor({ pickedId: formData.doctor_id, patient: p, plans: plans.filter((pl) => pl.patient_id === p?.id), doctors, user });
      const targetDoctorId = targetDoc?.id || '';
      const allSvcNames = Object.values(toothServices).flat().map(it => services.find(x => x.id === it.service_id)?.name).filter(Boolean);
      const MAX_SHOW = 2;
      const compactName = allSvcNames.length > MAX_SHOW
        ? allSvcNames.slice(0, MAX_SHOW).join(', ') + ` +${allSvcNames.length - MAX_SHOW} ${t('treatmentPlan.countUnit')}`
        : allSvcNames.join(', ');

      const data = { 
          ...formData, 
          name: formData.name || compactName || t('treatmentPlan.planSuffix'),
          patient_name: p?.full_name || '', 
          doctor_id: targetDoctorId,
          doctor_name: targetDoc?.name || '',
          total_price: Number(formData.total_price) || 0,
          services: Object.entries(toothServices).map(([tId, svcs]) => ({
              tooth_id: isJawStorageKey(tId) ? (svcs[0]?.tooth_number || jawLabel(tId === '__jaw_lower' ? 'lower' : 'upper')) : tId,
              tooth_number: isJawStorageKey(tId) ? (svcs[0]?.tooth_number || jawLabel(tId === '__jaw_lower' ? 'lower' : 'upper')) : idToFdi(tId),
              items: svcs.map(s => {
                  const svc = services.find(x => x.id === s.service_id);
                  return {
                    ...s,
                    service_name: s.service_name || svc?.name,
                    price: s.price ?? svc?.price,
                    tooth_number: s.tooth_number || (isJawStorageKey(tId) ? jawLabel(tId === '__jaw_lower' ? 'lower' : 'upper') : idToFdi(tId)),
                  };
              })
          }))
      };
      const res = await base44.entities.TreatmentPlan.create(data);
      await loadData(); 
      setSelectedPlan(res); 
      setShowAddModal(false); 
      // Reset creation state
      setFormData({ patient_id: '', name: '', status: 'Planned', total_price: '' });
      setToothServices({});
      setSelectedTeeth([]);
      setFocusedTooth(null);
      setTimeout(() => setShowInvoice(true), 400); 
    } catch (e) { console.error(e); } finally { setSaving(false); saveLockRef.current.release(); }
  };

  const handleDeletePlan = async (planId) => {
    const plan = plans.find((item) => item.id === planId) || (selectedPlan?.id === planId ? selectedPlan : null);
    if (!plan) {
      toast.error(t('treatmentPlan.planNotFound'));
      return;
    }
    if (plan.patient_id === 'patient-y2ii8ynf2') {
      toast.error(t('treatmentPlan.testLocked'));
      return;
    }
    let paidAmount = 0;
    try {
      const info = await planAllocatedPaid(plan);
      paidAmount = info.paidAmount || 0;
    } catch { /* warning still optional */ }
    const warning = paidAmount > 0
      ? t('treatmentPlan.deletePaidWarning', { amount: formatCurrency(paidAmount) })
      : t('treatmentPlan.deleteConfirmMobile');
    if (!window.confirm(warning)) return;
    try {
      await deleteTreatmentPlan(plan);
      toast.success(t('treatmentPlan.deleted'));
      setShowDetailModal(false);
      loadData();
    } catch (e) {
      toast.error(e?.message === 'locked'
        ? t('treatmentPlan.testLocked')
        : t('treatmentPlan.deleteError'));
    }
  };

  const serviceTotal = (map) => Object.values(map).flat().reduce((sum, it) => {
    const catalog = services.find(s => s.id === it.service_id);
    return sum + (Number(it.price ?? catalog?.price) || 0);
  }, 0);

  const toggleServiceForTooth = (tId, svcId) => {
    const catalog = services.find(s => s.id === svcId);
    const family = jawFamily(catalog?.name);
    if (family && !isJawStorageKey(tId)) {
      const namedScope = jawScopeFromLabel(catalog?.name);
      setJawPrompt({
        family,
        serviceId: svcId,
        title: jawFamilyTitle(family),
        preset: namedScope || jawFromFdi(idToFdi(tId || focusedTooth || selectedTeeth[0])),
      });
      return;
    }
    const nt = { ...toothServices }; const cur = nt[tId] || [];
    if (!cur.some(i => i.service_id === svcId)) nt[tId] = [...cur, { service_id: svcId, status: 'planned' }];
    else { nt[tId] = cur.filter(i => i.service_id !== svcId); if (nt[tId].length === 0) delete nt[tId]; }
    setToothServices(nt);
    setFormData(prev => ({ ...prev, total_price: serviceTotal(nt).toString() }));
  };

  const confirmJawChoice = (choice) => {
    if (!jawPrompt?.family) return;
    const lines = buildJawPlanLines(jawPrompt.family, choice, services);
    const nt = { ...toothServices };
    ['upper', 'lower'].forEach((jaw) => {
      const key = jawStorageKey(jaw);
      if (!nt[key]) return;
      nt[key] = nt[key].filter(item => jawFamily(item.service_name) !== jawPrompt.family);
      if (nt[key].length === 0) delete nt[key];
    });
    lines.forEach((line) => {
      const key = jawStorageKey(line.jaw);
      nt[key] = [...(nt[key] || []), {
        service_id: line.service_id,
        service_name: line.service_name,
        price: line.price,
        tooth_number: line.tooth_number,
        status: 'planned',
      }];
    });
    setToothServices(nt);
    const jawTotal = jawPlanTotal(lines);
    setFormData(prev => ({
      ...prev,
      name: prev.name || lines.map(line => line.service_name).join(', '),
      total_price: serviceTotal(nt).toString() || String(jawTotal),
    }));
    setJawPrompt(null);
  };

  const filteredPlans = useMemo(() => {
    return plans.filter(p => {
      const matchesSearch = ((p.name || '') + (p.patient_name || '')).toLowerCase().includes(searchQuery.toLowerCase());
      if (statusFilter === 'all') return matchesSearch;
      return matchesSearch && p.status === statusFilter;
    });
  }, [plans, searchQuery, statusFilter]);

  const planCode = useMemo(() => {
    return 'PLAN-' + Math.random().toString(36).substr(2, 6).toUpperCase();
  }, [formData.patient_id, formData.total_price]);

  const openNewPlan = () => {
    setFormData({ patient_id: '', name: '', status: 'Planned', total_price: '' });
    setToothServices({});
    setSelectedTeeth([]);
    setFocusedTooth(null);
    setShowAddModal(true);
    setStep(1);
  };

  const handleToothTap = (toothId) => {
    const next = applyPlanToothTap({ selectedTeeth, focusedTooth, toothId });
    setSelectedTeeth(next.selectedTeeth);
    setFocusedTooth(next.focusedTooth);
  };

  const goToPlanStep = (target) => {
    if (!planWizardCanOpenStep(target, step, { patientId: formData.patient_id })) {
      if (!formData.patient_id) toast.error(t('treatmentPlan.selectPatientRequired'));
      return;
    }
    setStep(target);
  };

  const goPlanNext = () => {
    const next = planWizardAdvance(step, { patientId: formData.patient_id });
    if (next.error === 'patient') {
      toast.error(t('treatmentPlan.selectPatientRequired'));
      return;
    }
    if (next.save) {
      handleSaveInternal();
      return;
    }
    setStep(next.step);
  };

  return (
    <PullToRefresh onRefresh={loadData}>
      <div className="min-h-screen bg-[#F4F6F9] pb-32">
        
        {/* Page Header (design extra-06) */}
        <div className="px-4 pt-4 pb-3">
           <div className="mb-3 flex min-w-0 items-center justify-between gap-1.5">
              <div className="min-w-0 flex-1">
                <h1 className="whitespace-nowrap text-[22px] font-extrabold leading-tight text-slate-900">{t('treatmentPlan.title')}</h1>
                <p className="truncate text-[13px] font-semibold uppercase tracking-widest text-slate-400">{t('navigation.systemName')}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                 <button
                    type="button"
                    aria-label={t('common.filter')}
                    aria-pressed={statusFilter !== 'all'}
                    onClick={() => setStatusFilter(statusFilter === 'all' ? 'In Progress' : 'all')}
                    className={`inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border px-2 text-[12px] font-bold max-[379px]:w-10 max-[379px]:justify-center max-[379px]:px-0 ${
                       statusFilter !== 'all'
                          ? 'border-[#1499AD]/40 bg-[#1499AD]/10 text-[#0E7A8A]'
                          : 'border-slate-200 bg-white text-[#1499AD]'
                    }`}
                 >
                    <SlidersHorizontal className="h-4 w-4" />
                    <span className="max-[379px]:sr-only">{t('common.filter')}</span>
                 </button>
                 <HeaderAction ariaLabel={t('treatmentPlan.addNew')} onClick={openNewPlan} className="px-2.5 max-[369px]:w-10 max-[369px]:gap-0 max-[369px]:px-0 max-[369px]:[&>span]:sr-only" />
              </div>
           </div>

           <div className="grid grid-cols-3 gap-1.5 mb-3" data-testid="treatment-plan-kpis">
              {[
                { icon: FileText, cls: 'bg-blue-50/70 border-blue-100', ic: 'bg-blue-100 text-blue-600', v: plans.length, l: t('treatmentPlan.totalPlans') },
                { icon: Activity, cls: 'bg-emerald-50/70 border-emerald-100', ic: 'bg-emerald-100 text-emerald-600', v: plans.filter(p => p.status === 'In Progress').length, l: t('treatmentPlan.inProgressShort') },
                { icon: CheckCircle2, cls: 'bg-violet-50/70 border-violet-100', ic: 'bg-violet-100 text-violet-600', v: formatCompactCurrency(plans.reduce((sum, p) => sum + (p.total_price || 0), 0)), l: t('treatmentPlan.totalEstimate') },
              ].map((k) => (
                <div key={k.l} className={`rounded-2xl border ${k.cls} px-1 py-1.5 flex flex-col items-center justify-center gap-0.5 min-w-0`}>
                  <span className="flex max-w-full items-center justify-center gap-1 min-w-0">
                    <span className={`w-5 h-5 rounded-full ${k.ic} flex items-center justify-center shrink-0`}><k.icon className="w-3 h-3" /></span>
                    <span className="text-[11px] font-extrabold text-slate-900 leading-tight whitespace-nowrap tabular-nums">{k.v}</span>
                  </span>
                  <span className="block w-full text-center text-[10px] font-bold text-slate-500 uppercase leading-tight tracking-tight">{k.l}</span>
                </div>
              ))}
           </div>

           <div className="flex gap-2">
             <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  placeholder={t('treatmentPlan.mobileSearchPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-12 pl-11 pr-3 rounded-2xl border border-slate-200 bg-white text-[15px] font-medium text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#1499AD]/40"
                />
             </div>
             <button type="button" aria-label={t('common.clear')} onClick={() => { setSearchQuery(''); setStatusFilter('all'); }} className="w-12 h-12 rounded-2xl bg-white border border-slate-200 text-slate-500 flex items-center justify-center shrink-0"><SlidersHorizontal className="w-5 h-5" /></button>
           </div>
        </div>

        {/* Status Filters — one horizontal row; swipe to reveal the rest */}
        <div
           className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar overscroll-x-contain px-4 pb-3"
           data-testid="treatment-plan-status-chips"
           style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y' }}
        >
           {[
              { id: 'all', label: t('common.all'), count: plans.length },
              { id: 'Planned', label: t('treatmentPlan.plannedShort'), count: plans.filter(p => p.status === 'Planned').length },
              { id: 'In Progress', label: t('treatmentPlan.inProgressShort'), count: plans.filter(p => p.status === 'In Progress').length },
              { id: 'Completed', label: t('treatmentPlan.completedShort'), count: plans.filter(p => p.status === 'Completed').length }
           ].map(f => (
              <button
                 key={f.id}
                 type="button"
                 onClick={() => setStatusFilter(f.id)}
                 className={`shrink-0 whitespace-nowrap flex items-center gap-1.5 h-11 px-3.5 rounded-2xl text-[14px] font-bold transition-all border ${
                    statusFilter === f.id ? 'bg-slate-900 border-slate-900 text-white shadow-md' : 'bg-white border-slate-200 text-slate-600'
                 }`}
              >
                 <span>{f.label}</span>
                 <span className={`px-1.5 py-0.5 rounded-full text-[12px] font-bold ${statusFilter === f.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>{f.count}</span>
              </button>
           ))}
        </div>

        {/* Treatment Plans List */}
        <div className="px-3 space-y-2">
           {loading ? [1,2,3,4].map(i => <div key={i} className="h-[7.25rem] bg-white rounded-2xl animate-pulse" />) : filteredPlans.length > 0 ? (
              filteredPlans.map((plan) => {
                 const svcs = (plan.services || []).flatMap(s => s.items || [s]);
                 const progress = Math.round((svcs.filter(s => s.status === 'completed').length / (svcs.length || 1)) * 100);
                 const initials = getInitials(plan.patient_name);
                 const teethSet = new Set();
                 (plan.services || []).forEach(s => {
                    const tId = s.tooth_id || s.tooth || s.tooth_number || 'general';
                    if (tId && tId !== 'general') teethSet.add(idToFdi(tId));
                 });
                 const teethList = Array.from(teethSet);
                 const statusColors = {
                    'Planned': { bar: 'bg-amber-400', pill: 'bg-amber-50 text-amber-600', dot: 'bg-amber-500', av: 'bg-amber-50 text-amber-700', label: t('treatmentPlan.plannedShort') },
                    'In Progress': { bar: 'bg-[#1499AD]', pill: 'bg-sky-50 text-[#1172a3]', dot: 'bg-[#1499AD]', av: 'bg-sky-50 text-[#1172a3]', label: t('treatmentPlan.inProgressShort') },
                    'Completed': { bar: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500', av: 'bg-emerald-50 text-emerald-700', label: t('treatmentPlan.completedShort') }
                 };
                 const st = statusColors[plan.status] || statusColors['Planned'];
                 const pat = patients.find((p) => String(p.id) === String(plan.patient_id));
                 const teethSummary = teethList.length > 0 ? teethList.map((n) => `#${n}`).join(', ') : t('common.general');
                 return (
                    <motion.div
                      key={plan.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={() => { setSelectedPlan(plan); setShowDetailModal(true); }}
                      data-testid="treatment-plan-card"
                      className="bg-white rounded-2xl p-3 border border-slate-100 shadow-sm relative overflow-hidden active:scale-[0.99] transition-all cursor-pointer"
                    >
                       <div className={`absolute top-0 left-0 w-1 h-full ${st.bar}`} />
                       <div className="flex items-start gap-2 min-w-0">
                          <div className={`w-9 h-9 rounded-full ${st.av} flex items-center justify-center shrink-0 text-[12px] font-bold`}>{initials}</div>
                          <p className="min-w-0 flex-1 wrap-words text-[16px] font-extrabold leading-snug text-slate-900 line-clamp-2">{plan.patient_name || t('treatmentPlan.patient')}</p>
                          <ChevronRight className="mt-1 w-4 h-4 text-slate-400 shrink-0" />
                       </div>
                       <div className="mt-1.5 flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
                          {pat?.phone ? <p className="min-w-0 truncate text-xs text-slate-500 leading-tight" title={formatPhone(pat.phone)}>{formatPhone(pat.phone)}</p> : <span className="min-w-0" />}
                          <div className="ml-auto flex shrink-0 items-center gap-1.5">
                            <span className={`inline-flex items-center gap-1 h-5 px-1.5 rounded-full text-[10px] font-bold uppercase ${st.pill}`}><span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />{st.label}</span>
                            {plan.created_date && <span className="whitespace-nowrap text-[11px] text-slate-500">{formatDate(plan.created_date)}</span>}
                          </div>
                       </div>
                       <div className="mt-2 flex items-start justify-between gap-2 min-w-0">
                          <div className="min-w-0 flex-1">
                             <p className="text-xs font-bold text-slate-800 uppercase leading-tight flex items-center gap-1 min-w-0">
                                {isPlanLocked(plan) && (
                                  <span data-testid="plan-locked-icon" title={t('treatmentPlan.lockedTooltip')} aria-label={t('treatmentPlan.lockedBadge')} className="inline-flex text-amber-600 shrink-0"><Lock className="w-3.5 h-3.5" /></span>
                                )}
                                <span className="min-w-0 truncate">{plan.name || t('treatmentPlan.planSuffix')}</span>
                             </p>
                             <p className="mt-0.5 truncate text-xs text-slate-500 leading-tight" title={teethList.length > 0 ? t('treatmentPlan.teethTitle', { teeth: `#${teethList.join(', #')}` }) : t('common.general')}>{t('treatmentPlan.serviceCount', { count: svcs.length })} · {teethSummary}</p>
                          </div>
                          <b className="shrink-0 whitespace-nowrap text-xs font-extrabold leading-tight text-slate-800">{formatCurrency(plan.total_price || 0)}</b>
                       </div>
                       <div className="flex items-center gap-2 mt-1.5">
                          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                             <div className={`h-full rounded-full ${progress === 100 ? 'bg-emerald-500' : 'bg-[#1499AD]'}`} style={{ width: `${progress}%` }} />
                          </div>
                          <span className="text-[11px] font-bold text-slate-700 w-8 text-right">{progress}%</span>
                       </div>
                    </motion.div>
                 );
              })
           ) : (
              <div className="text-center py-12 bg-white rounded-2xl border border-slate-100 p-6">
                 <ClipboardList className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                 <p className="text-[11px] font-bold text-slate-455 uppercase tracking-widest leading-none">{t('treatmentPlan.dataNotFound')}</p>
                 <p className="text-[10px] text-slate-400 mt-1.5 italic">{t('treatmentPlan.emptySection')}</p>
              </div>
           )}
        </div>


        {/* Dialog for Adding New Treatment Plan */}
        <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
           <DialogContent
              className="new-patient-dialog treatment-plan-dialog app-modal-fullscreen dialog-shell-fluid !flex !flex-col !p-0 !gap-0 overflow-hidden border-0 shadow-2xl max-md:!fixed max-md:!inset-0 max-md:!left-0 max-md:!top-0 max-md:!h-[var(--app-vvh,100lvh)] max-md:!max-h-[var(--app-vvh,100lvh)] max-md:!w-screen max-md:!max-w-none max-md:!translate-x-0 max-md:!translate-y-0 max-md:!rounded-none md:!left-1/2 md:!top-1/2 md:!-translate-x-1/2 md:!-translate-y-1/2 md:w-[min(720px,94vw)] md:max-w-[720px] md:rounded-[2rem] md:!h-[min(900px,calc(100dvh-32px))] md:!max-h-[calc(100dvh-32px)]"
              style={{ paddingBottom: 0 }}
              onPointerDownOutside={(e) => e.preventDefault()}
              onInteractOutside={(e) => e.preventDefault()}
           >
              <div className="wizard-header treatment-plan-header modal-header-safe bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 px-4 pb-0 flex items-center justify-between gap-3 shrink-0 text-white no-print" style={{ paddingTop: 'calc(max(16px, var(--app-safe-top)) + 8px)' }}>
                 <div className="wizard-header-brand flex items-center gap-3 pb-4 min-w-0">
                    {step > 1 ? (
                       <button type="button" aria-label={t('common.back')} onClick={() => setStep(planWizardBack(step))} className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center shrink-0 active:scale-95">
                          <ArrowLeft className="w-5 h-5 stroke-[2.5]" />
                       </button>
                    ) : (
                       <span className="w-11 h-11 rounded-full bg-white/20 flex items-center justify-center shrink-0"><FilePlus2 className="w-5 h-5" /></span>
                    )}
                    <div className="min-w-0">
                       <DialogTitle className="text-[18px] font-bold leading-tight text-white truncate">{t('treatmentPlan.createNew')}</DialogTitle>
                       <DialogDescription className="wizard-subtitle text-[12.5px] font-medium text-white/80 mt-0.5">{t('treatmentPlan.addPlan')}</DialogDescription>
                    </div>
                 </div>
                 <button type="button" aria-label={t('common.close')} onClick={() => setShowAddModal(false)} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 active:scale-95">
                    <X className="w-4.5 h-4.5" />
                 </button>
              </div>
              <div className="wizard-stepper-full bg-white border-b border-slate-100 px-4 py-3.5 shrink-0 z-10 shadow-sm no-print">
                 <div className="flex items-center justify-center gap-0">
                    {PLAN_WIZARD_STEPS.map((s, i) => {
                       const done = step > s.id;
                       const active = step === s.id;
                       return (
                          <div key={s.id} className="flex items-center">
                             <button
                                type="button"
                                onClick={() => goToPlanStep(s.id)}
                                className="flex flex-col items-center gap-1 min-w-[60px] bg-transparent border-none cursor-pointer"
                             >
                                <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${
                                   done || active ? 'bg-emerald-500 border-emerald-500 text-white shadow-lg shadow-emerald-100' : 'bg-white border-slate-300 text-slate-500'
                                }`}>
                                   {done && !active ? <Check className="w-4 h-4 stroke-[3px]" /> : <span className="text-[13px] font-bold">{s.id}</span>}
                                </div>
                                <span className={`text-[12px] font-semibold ${active || done ? 'text-emerald-600' : 'text-slate-400'}`}>{wizardStepLabel(s.key)}</span>
                             </button>
                             {i < PLAN_WIZARD_STEPS.length - 1 && (
                                <div className={`h-[2px] w-12 sm:w-20 mx-[-4px] mb-5 rounded transition-colors duration-300 ${step > s.id ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                             )}
                          </div>
                       );
                    })}
                 </div>
              </div>

              {/* Step Contents */}
              <div className="flex-1 overflow-y-auto px-3 py-3 bg-[#f4f7f9] no-scrollbar">
                 {step === 1 && (
                    <div className="space-y-3">
                       <div className="p-4 bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] relative z-20">
                          <Label className="text-[16px] font-bold text-slate-900 mb-3 flex items-center gap-2">
                             <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 inline-flex items-center justify-center shrink-0"><User className="w-5 h-5" /></span> {t('treatmentPlan.choosePatient')} <span className="text-rose-500">*</span>
                          </Label>
                          <PatientSelect patients={patients} value={formData.patient_id} onChange={id => setFormData({...formData, patient_id: id})} placeholder={t('treatmentPlan.searchPatientPlaceholder')} inputClassName="h-12 rounded-xl text-[15px] border-slate-200 bg-white focus:border-emerald-400 transition-all" />
                       </div>
                       <div className="p-4 bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] relative z-10">
                          <Label className="text-[16px] font-bold text-slate-900 mb-3 flex items-center gap-2">
                             <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 inline-flex items-center justify-center shrink-0"><FileText className="w-5 h-5" /></span> {t('treatmentPlan.planName')}
                          </Label>
                          <Input
                             placeholder={t('treatmentPlan.planNamePlaceholder')}
                             value={formData.name}
                             onChange={e => setFormData({...formData, name: e.target.value})}
                             className="h-12 rounded-xl font-medium bg-white border-slate-200 focus:border-emerald-400 px-4 text-[15px] placeholder:text-slate-400"
                          />
                       </div>
                       <div className="bg-sky-50/60 p-4 rounded-2xl border border-sky-100 flex items-start gap-3">
                          <Info className="w-5 h-5 text-[#1172a3] mt-0.5 shrink-0" />
                          <div>
                             <h5 className="text-[15px] font-bold text-sky-900 mb-1">{t('treatmentPlan.guide')}</h5>
                             <p className="text-[14px] text-slate-600 leading-relaxed">
                                {t('treatmentPlan.guideBody')}
                             </p>
                          </div>
                       </div>
                    </div>
                 )}
                 
                 {step === 2 && (() => {
                    const activeTooth = planServicesTooth(focusedTooth, selectedTeeth);
                    const showServices = shouldShowPlanServices(focusedTooth, selectedTeeth);
                    return (
                    <div className="space-y-2.5 pb-6" data-plan-wizard-step="services">
                       <section className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-3">
                          <div className="flex items-center gap-2 mb-2">
                             <span className="text-emerald-500 text-[16px]">🦷</span>
                             <h3 className="flex-1 text-[15px] font-bold text-slate-900">{t('treatmentPlan.selectToothTitle')}</h3>
                             {activeTooth ? (
                                <span className="text-[13px] font-semibold text-blue-600">#{idToFdi(activeTooth)}</span>
                             ) : (
                                <span className="text-[12px] font-medium text-slate-400">{t('treatmentPlan.tapTooth')}</span>
                             )}
                          </div>
                          <ProfessionalOdontogram
                             selectedTeeth={selectedTeeth}
                             focusedTooth={focusedTooth}
                             multi={PLAN_ODONTOGRAM_CHROME.multi}
                             onChange={() => {}}
                             onToothClick={handleToothTap}
                             compact={PLAN_ODONTOGRAM_CHROME.compact}
                             hideHeader
                             hideLegend={PLAN_ODONTOGRAM_CHROME.hideLegend}
                             hideStats={PLAN_ODONTOGRAM_CHROME.hideStats}
                          />
                       </section>

                       {!showServices && (
                          <section className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-4 text-center">
                             <p className="text-[13px] font-medium text-slate-500">{t('treatmentPlan.selectToothForService')}</p>
                          </section>
                       )}
                       
                       {showServices && (
                          <div className="space-y-2.5" data-testid="plan-tooth-services">
                             <section className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-3">
                             <div className="flex items-center gap-2 mb-2.5">
                                <ClipboardList className="w-5 h-5 text-emerald-500" />
                                <h3 className="text-[14px] font-bold text-slate-900">{t('treatmentPlan.servicesCatalog')}</h3>
                             </div>
                             {/* Categories List */}
                             <div className="mb-2.5">
                                <div className="flex gap-2 overflow-x-auto no-scrollbar scroll-smooth">
                                   {dynamicCategories.map(cat => {
                                      const catStyle = getCategoryStyle(cat);
                                      const CatIcon = catStyle.icon;
                                      const isAct = activeCategory === cat;
                                      return (
                                         <button 
                                            key={cat} 
                                            onClick={() => setActiveCategory(cat)} 
                                            className={`flex-none flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all border ${
                                               isAct 
                                               ? 'bg-slate-900 border-slate-900 text-white shadow-sm' 
                                               : `bg-slate-50 border-slate-100 ${catStyle.color} hover:border-slate-200`
                                            }`}
                                         >
                                            {CatIcon && <CatIcon className="w-3.5 h-3.5" />}
                                            <span>{categoryLabel(cat)}</span>
                                         </button>
                                      );
                                   })}
                                </div>
                             </div>

                             <div className="space-y-1.5" data-testid="plan-service-list">
                                {jawPrompt && (
                                  <JawChoice
                                    title={jawPrompt.title}
                                    preset={jawPrompt.preset} family={jawPrompt.family} services={services}
                                    onChoose={confirmJawChoice}
                                    onClose={() => setJawPrompt(null)}
                                  />
                                )}
                                {services.filter(s => {
                                   const categoryMatch = activeCategory === 'all' || s.category === activeCategory;
                                   if (!categoryMatch) return false;
                                   const svcTeeth = s.tooth_numbers || [];
                                   if (svcTeeth.length === 0) return true;
                                   if (!activeTooth) return true;
                                   const currentFdi = idToFdi(activeTooth) || String(activeTooth);
                                   return svcTeeth.some(t => String(t) === String(currentFdi));
                                }).map(svc => {
                                   const family = jawFamily(svc.name);
                                   const scope = jawScopeFromLabel(svc.name);
                                   const has = family
                                     ? ['upper', 'lower'].some((jaw) => (
                                       (!scope || scope === jaw)
                                       && (toothServices[jawStorageKey(jaw)] || []).some((item) => jawFamily(item.service_name) === family)
                                     ))
                                     : toothServices[activeTooth]?.some(i => i.service_id === svc.id);
                                   const catStyle = getCategoryStyle(svc.category);
                                   return (
                                      <button 
                                         key={svc.id} 
                                         type="button"
                                         onClick={() => toggleServiceForTooth(activeTooth, svc.id)} 
                                         className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all ${
                                            has 
                                            ? 'bg-emerald-50/40 border-emerald-500 shadow-sm' 
                                            : 'bg-white border-slate-100 shadow-sm hover:border-slate-200'
                                         }`}
                                      >
                                         <div className="flex items-center gap-3 min-w-0 flex-1">
                                            <div className={`w-8.5 h-8.5 rounded-lg flex items-center justify-center shrink-0 transition-all ${
                                               has ? 'bg-emerald-500 text-white' : 'bg-slate-50 text-slate-400 border border-slate-100'
                                            }`}>
                                               {has ? <Check className="w-4 h-4 stroke-[4]" /> : <Plus className="w-4 h-4" />}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                               <p className={`text-xs font-bold uppercase tracking-tight mb-0.5 truncate ${has ? 'text-emerald-700' : 'text-slate-800'}`}>
                                                  {svc.name}
                                               </p>
                                               <div className="flex items-center gap-2">
                                                  <span className="text-[10px] font-semibold text-slate-400">
                                                     {formatCurrency(svc.price)}
                                                  </span>
                                                  {svc.category && (
                                                     <span className={`text-[8px] font-bold uppercase px-1.5 py-0.5 rounded ${catStyle.bg} ${catStyle.color}`}>
                                                        {categoryLabel(svc.category)}
                                                     </span>
                                                  )}
                                               </div>
                                            </div>
                                         </div>
                                      </button>
                                   );
                                })}
                             </div>
                             </section>

                             <section className="bg-white rounded-[18px] border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-3">
                                <div className="flex items-center gap-1.5 mb-3">
                                   <span className="w-8 h-8 bg-emerald-500 text-white rounded-xl flex items-center justify-center font-bold text-xs">
                                      #{idToFdi(activeTooth) || t('common.general')}
                                   </span>
                                   <h4 className="text-[13px] font-bold text-slate-800">{t('treatmentPlan.toothAttachedServices')}</h4>
                                </div>
                                <div className="space-y-2">
                                   {toothServices[activeTooth]?.length > 0 ? (
                                      toothServices[activeTooth]?.map(ts => {
                                         const s = services.find(x => x.id === ts.service_id);
                                         return (
                                            <div key={ts.service_id} className="flex justify-between items-center bg-slate-50/50 p-2.5 pl-3.5 rounded-xl border border-slate-100/50">
                                               <div className="min-w-0 pr-2">
                                                  <p className="text-xs font-bold uppercase text-slate-800 mb-0.5 truncate">{s?.name}</p>
                                                  <p className="text-[11px] font-black text-emerald-600">{formatCurrency(s?.price || 0)}</p>
                                               </div>
                                               <button type="button" onClick={() => toggleServiceForTooth(activeTooth, ts.service_id)} className="w-8 h-8 bg-red-50 text-red-500 rounded-lg flex items-center justify-center shrink-0 hover:bg-red-100 active:scale-90 transition-all"><Trash2 className="w-3.5 h-3.5" /></button>
                                            </div>
                                         );
                                      })
                                   ) : (
                                      <p className="text-center text-[12px] text-slate-400 py-2">{t('treatmentPlan.noServices')}</p>
                                   )}
                                </div>
                             </section>
                          </div>
                       )}
                    </div>
                    );
                 })()}
                 
                 {step === 3 && (() => {
                    const p = patients.find(x => x.id === formData.patient_id);
                    const flatSvcs = Object.entries(toothServices).flatMap(([tId, svcs]) => 
                       svcs.map(s => {
                          const svc = services.find(x => x.id === s.service_id);
                          return { ...s, tooth_id: tId, service_name: svc?.name, price: svc?.price };
                       })
                    );

                    return (
                       <div className="space-y-4">
                          {/* Mini Premium Receipt */}
                          <div className="bg-white rounded-2xl border border-slate-100 shadow-md overflow-hidden text-left relative">
                             {/* Decorative cutouts at side */}
                             <div className="absolute top-24 -left-2.5 w-5 h-5 bg-[#F9FAFB] rounded-full border border-slate-100 z-10" />
                             <div className="absolute top-24 -right-2.5 w-5 h-5 bg-[#F9FAFB] rounded-full border border-slate-100 z-10" />

                             {/* Header */}
                             <div className="bg-slate-900 text-white p-5 flex justify-between items-center">
                                <div>
                                   <h4 className="text-xs font-black tracking-widest uppercase leading-none">{clinicName}</h4>
                                   <span className="text-[8px] text-white/50 font-bold block mt-1 uppercase tracking-wider">{t('treatmentPlan.estimate')}</span>
                                </div>
                                <span className="text-[9px] font-black text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-lg uppercase tracking-wider">{t('treatmentPlan.readyBadge')}</span>
                             </div>

                             <div className="p-5 space-y-4">
                                {/* Patient Info */}
                                <div className="bg-slate-50 rounded-xl p-3 border border-slate-100/50 flex justify-between items-center">
                                   <div>
                                      <span className="text-[7px] font-black text-slate-400 uppercase tracking-widest block">{t('treatmentPlan.patient')}</span>
                                      <span className="text-[10px] font-black text-slate-800 uppercase leading-none block mt-1">{p?.full_name || t('treatmentPlan.patientNotSelected')}</span>
                                   </div>
                                   <div className="text-right">
                                      <span className="text-[7px] font-black text-slate-400 uppercase tracking-widest block">{t('common.date')}</span>
                                      <span className="text-[9px] font-bold text-slate-600 leading-none block mt-1">{formatClinicDate(new Date())}</span>
                                   </div>
                                </div>

                                {/* Services Table */}
                                <div>
                                   <div className="grid grid-cols-[auto_1fr_auto] gap-2 px-3 py-1.5 bg-slate-100/80 rounded-t-xl">
                                      <span className="text-[8px] font-black text-slate-455 uppercase tracking-wider">{t('treatmentPlan.tooth')}</span>
                                      <span className="text-[8px] font-black text-slate-455 uppercase tracking-wider">{t('treatmentPlan.serviceNameHeader')}</span>
                                      <span className="text-[8px] font-black text-slate-455 uppercase tracking-wider text-right">{t('treatmentPlan.price')}</span>
                                   </div>
                                   <div className="border border-t-0 border-slate-100 rounded-b-xl divide-y divide-slate-100/60 max-h-[22vh] overflow-y-auto no-scrollbar">
                                      {flatSvcs.length > 0 ? flatSvcs.map((s, idx) => {
                                         const fdi = idToFdi(s.tooth_id);
                                         return (
                                            <div key={idx} className="grid grid-cols-[auto_1fr_auto] gap-2 items-center px-3 py-2.5 bg-white hover:bg-slate-50/50 transition-colors">
                                               <span className="text-[9px] font-black text-blue-600 bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded-lg leading-none">
                                                  {fdi ? `#${fdi}` : t('common.general')}
                                               </span>
                                               <span className="text-[10px] font-bold text-slate-800 uppercase truncate mr-2">{s.service_name}</span>
                                               <span className="text-[10px] font-black text-slate-900 text-right whitespace-nowrap">{formatCurrency(s.price || 0)}</span>
                                            </div>
                                         );
                                      }) : (
                                         <div className="p-4 text-center text-[10px] text-slate-400 italic">{t('treatmentPlan.noServicesSelected')}</div>
                                      )}
                                   </div>
                                </div>

                                <div className="border-t border-dashed border-slate-200 my-2" />

                                {/* Totals */}
                                <div className="bg-slate-900 rounded-2xl p-4 flex justify-between items-center text-white shadow-md relative overflow-hidden">
                                   <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500 rounded-full blur-[40px] opacity-15 pointer-events-none" />
                                   <div>
                                      <span className="text-[8px] font-bold text-white/50 uppercase tracking-widest">{t('treatmentPlan.totalToPay')}</span>
                                      <h3 className="text-base font-black tracking-tight mt-1">{formatCurrency(Number(formData.total_price))}</h3>
                                   </div>
                                   <div className="bg-emerald-500/25 border border-emerald-500/35 rounded-lg px-2.5 py-1 text-[8px] font-black text-emerald-400 uppercase tracking-widest leading-none">
                                      {t('treatmentPlan.approvedBadge')}
                                   </div>
                                </div>

                                {/* Barcode cutouts */}
                                <div className="flex flex-col items-center justify-center pt-2 mt-2">
                                   <div className="h-6 flex items-center justify-center gap-0.5 opacity-30 select-none">
                                      {[1, 2, 4, 1, 3, 2, 1, 5, 2, 1, 3, 1, 4, 2].map((w, idx) => (
                                         <div key={idx} className="h-full bg-slate-900" style={{ width: `${w}px` }} />
                                      ))}
                                   </div>
                                   <span className="text-[7px] text-slate-455 font-black tracking-widest mt-1">{planCode}</span>
                                </div>
                             </div>
                          </div>
                       </div>
                    );
                 })()}
              </div>
              
              <div className="modal-footer-safe shrink-0 bg-white border-t border-slate-100 px-3 pt-2.5" style={{ paddingBottom: 'calc(10px + var(--app-safe-bottom))' }}>
                 <div className="flex items-center gap-2.5">
                    {step === 1 ? (
                       <Button
                          variant="outline"
                          onClick={() => setShowAddModal(false)}
                          className="h-12 px-5 rounded-xl border border-slate-200 text-slate-700 font-bold text-[14px] active:scale-95 transition-all"
                       >
                          {t('common.cancel')}
                       </Button>
                    ) : (
                       <button
                          type="button"
                          onClick={() => setStep(planWizardBack(step))}
                          aria-label={t('common.back')}
                          className="w-12 h-12 rounded-xl bg-white border border-slate-200 text-slate-700 grid place-items-center shrink-0"
                       >
                          <ArrowLeft className="w-5 h-5" />
                       </button>
                    )}
                    {step > 1 && (
                       <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-slate-500 uppercase">{t('common.total')}</p>
                          <p className="text-[16px] font-extrabold text-slate-900 whitespace-nowrap tabular-nums">{formatCurrency(Number(formData.total_price) || 0)}</p>
                       </div>
                    )}
                    <Button
                       disabled={saving}
                       onClick={goPlanNext}
                       className="flex-1 h-12 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-700 hover:from-emerald-600 hover:to-emerald-800 text-white font-semibold text-[14px] shadow-md active:scale-95 transition-all gap-2"
                    >
                       {saving ? '...' : (step === 3 ? t('common.finish') : <>{t('common.continue')} <ArrowRight className="w-5 h-5" /></>)}
                    </Button>
                 </div>
              </div>
           </DialogContent>
        </Dialog>

        {/* Invoice Generator component */}
        <TreatmentPlanInvoice open={showInvoice} onClose={() => setShowInvoice(false)} plan={selectedPlan} />
        {/* Dialog for Viewing Plan Details */}
        <Dialog open={showDetailModal} onOpenChange={setShowDetailModal}>
         <DialogContent className="max-w-md w-full max-h-[92vh] p-0 border-none rounded-[2rem] bg-white outline-none overflow-hidden flex flex-col shadow-2xl">
              {/* ── Yashil Header ── */}
               <div className="bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 px-5 pt-5 pb-4 rounded-t-[2rem] shrink-0 text-white">
                  {/* Title row */}
                  <div className="flex items-start justify-between mb-4">
                     <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center shadow-sm">
                           <ClipboardList className="w-5 h-5 text-white" />
                        </div>
                        <div>
                           <DialogTitle className="text-[15px] font-black text-white uppercase leading-none tracking-tight">{t('treatmentPlan.planDetailsTitle')}</DialogTitle>
                           <DialogDescription className="text-[9px] font-bold text-white/70 uppercase tracking-widest mt-0.5">{t('navigation.systemName')}</DialogDescription>
                        </div>
                     </div>
                     <button onClick={() => setShowDetailModal(false)} className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center active:scale-90 transition-all">
                        <X className="w-4 h-4" />
                     </button>
                  </div>

                  {/* Bemor info + progress ring */}
                  <div className="flex items-center justify-between">
                     <div className="min-w-0 flex-1 pr-3">
                        <span className="text-[9px] font-black text-white/60 uppercase tracking-widest block leading-none">{t('treatmentPlan.patient')}</span>
                        <h4 className="wrap-words text-[14px] font-black text-white uppercase leading-tight">{selectedPlan?.patient_name}</h4>
                        <span className="text-[9px] font-black text-white/60 uppercase tracking-widest block leading-none mt-1.5">{t('treatmentPlan.planName')}</span>
                        <h3 className="wrap-words text-[11px] font-bold text-white/90 uppercase tracking-tight leading-tight">{selectedPlan?.name}</h3>
                     </div>
                     {/* Circular Progress Ring */}
                     <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                        <svg className="w-full h-full transform -rotate-90">
                           <circle cx="28" cy="28" r="23" stroke="rgba(255,255,255,0.2)" strokeWidth="4.5" fill="transparent" />
                           <circle cx="28" cy="28" r="23" stroke="white" strokeWidth="4.5" fill="transparent"
                              strokeDasharray={144.5}
                              strokeDashoffset={144.5 - (144.5 * (completedServices.length / (groupedServices.flatMap(g => g.items).length || 1)))}
                              strokeLinecap="round"
                              className="transition-all duration-300"
                           />
                        </svg>
                        <span className="absolute text-[11px] font-black text-white">
                           {Math.round((completedServices.length / (groupedServices.flatMap(g => g.items).length || 1)) * 100)}%
                        </span>
                     </div>
                  </div>

                  {/* Jami smeta qiymati */}
                  <div className="flex justify-between items-center mt-3 p-2.5 bg-white/15 backdrop-blur-sm text-white rounded-xl border border-white/20">
                     <div className="flex flex-col">
                        <span className="text-[9px] font-bold uppercase opacity-70">{t('treatmentPlan.totalEstimateValue')}</span>
                        <span className="text-[14px] font-black tracking-tight">{formatCurrency(selectedPlan?.total_price || 0)}</span>
                     </div>
                     <div className="bg-white/20 px-2.5 py-1 rounded-lg text-[9px] font-black tracking-wide uppercase">
                        {t('treatmentPlan.completedOfTotal', { done: completedServices.length, total: groupedServices.flatMap(g => g.items).length })}
                     </div>
                  </div>
               </div>
                 
               {/* Xizmatlar ro'yxati — oq fon */}
               <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2 no-scrollbar bg-slate-50">
                   {/* Grouped Services List */}
                   <div className="space-y-2">
                     {groupedServices.map((item, idx) => {
                        const displayTooth = idToFdi(item.tooth_id);
                        const titleText = displayTooth ? t('treatmentPlan.toothServicesTitle', { tooth: displayTooth }) : t('treatmentPlan.generalServices');
                        return (
                           <div key={idx} className="bg-white rounded-2xl border border-slate-100 overflow-hidden shadow-sm">
                              <div className="px-3 py-2 bg-slate-50/50 border-b font-bold text-[9px] text-[#1499AD] uppercase tracking-wider flex items-center gap-1.5">
                                 <span className="w-1.5 h-1.5 rounded-full bg-[#1499AD]" />
                                 <span>{titleText}</span>
                              </div>
                              {item.items.map((svc) => {
                                  const k = svc.originalIndex;
                                  const isCh = completedServices.includes(k);
                                  const originalService = services.find(x => x.id === svc.service_id || x.name === (svc.service_name || svc.name));
                                  const catStyle = originalService?.category ? getCategoryStyle(originalService.category) : null;
                                  return (
                                    <div key={k} className={`w-full flex items-center justify-between py-2 px-3 border-b last:border-0 transition-colors ${isCh ? 'bg-emerald-50/10' : 'bg-white'}`}>
                                       <div className="flex items-center gap-2.5 text-left min-w-0 flex-1">
                                          <button 
                                            onClick={() => { setCompletedServices(p => p.includes(k) ? p.filter(x => x !== k) : [...p, k]); }} 
                                            className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-all duration-300 ${isCh ? 'bg-emerald-500 border-emerald-500 text-white shadow-md shadow-emerald-500/10' : 'bg-slate-50/50 border-slate-200 text-transparent active:scale-90'}`}
                                          >
                                            <Check className="w-3.5 h-3.5 stroke-[4]" />
                                          </button>
                                          <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                               <p className={`text-[11px] font-bold uppercase leading-tight truncate ${isCh ? 'line-through text-slate-400' : 'text-slate-800'}`}>{svc.service_name || svc.name || t('treatmentPlan.defaultService')}</p>
                                               {originalService?.category && catStyle && (
                                                  <span className={`text-[7px] font-black uppercase px-1 py-0.5 rounded leading-none shrink-0 ${catStyle.bg} ${catStyle.color}`}>
                                                     {categoryLabel(originalService.category)}
                                                  </span>
                                               )}
                                            </div>
                                            <p className={`text-[10px] font-black ${isCh ? 'text-emerald-500/60' : 'text-emerald-600'}`}>{formatCurrency(svc.price || 0)}</p>
                                          </div>
                                       </div>
                                    </div>
                                  );
                               })}
                           </div>
                        );
                     })}
                  </div>
               </div>
               {/* Detail Modal Action Controls */}
               <div className="px-4 py-3 bg-white border-t border-slate-100 flex gap-2 shrink-0 shadow-lg">
                  <button 
                     onClick={() => handleDeletePlan(selectedPlan.id)} 
                     className="w-10 h-10 bg-rose-50 border border-rose-100 text-rose-500 rounded-xl flex items-center justify-center shrink-0 active:scale-95 active:bg-rose-100 transition-all"
                     title={t('treatmentPlan.deletePlan')}
                  >
                     <Trash2 className="w-4 h-4" />
                  </button>
                  <Button onClick={() => { setShowDetailModal(false); setTimeout(() => setShowInvoice(true), 300); }} className="flex-1 h-10 bg-slate-50 text-slate-800 border border-slate-200 rounded-xl font-bold text-[9px] uppercase tracking-wider active:scale-95 transition-all">{t('common.invoice')}</Button>
                  <Button onClick={async () => {
                      try {
                         const svcs = JSON.parse(JSON.stringify(selectedPlan.services || [])); let done = true;
                         svcs.forEach((item, i) => { if (item.items) item.items.forEach((s, sI) => { if (completedServices.includes(`${i}-${sI}`)) s.status = 'completed'; else { s.status = 'planned'; done = false; } }); else { if (completedServices.includes(`${i}`)) item.status = 'completed'; else { item.status = 'planned'; done = false; } } });
                         await base44.entities.TreatmentPlan.update(selectedPlan.id, { services: svcs, status: done ? 'Completed' : 'In Progress' }, { silent: true });
                         toast.success(t('treatmentPlan.savedSuccess')); setShowDetailModal(false); loadData();
                      } catch (e) { toast.error(t('treatmentPlan.updateError')); }
                   }} className="flex-[2] h-10 bg-[#1499AD] text-white rounded-xl font-bold text-[9px] uppercase tracking-wider shadow-md active:scale-95 transition-all border-none">{t('common.update')}</Button>
               </div>
           </DialogContent>
        </Dialog>

      </div>
    </PullToRefresh>
  );
}
