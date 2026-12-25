import { useState, useEffect, useCallback, useRef } from 'react';
import { profileState } from '@/hooks/useBack';
import { useNavigate, useLocation } from 'react-router-dom';
import { useRestorableState } from '@/hooks/useRestorableState';
import { roleSessionKey, shouldResetRoleFilters } from '@/lib/roleFilters';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Search, X,
  User, Phone, Users, SlidersHorizontal, Wallet
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import PullToRefresh from '@/components/ui/PullToRefresh';
import { capitalizeName, formatCurrency, formatDate, formatPhone } from '@/lib/utils';
import { patientMatchesDoctorFilter } from '@/utils/doctorMatch';
import { buildVisitIndex, isActiveTreatmentPatient, isNewPatient, lastVisitKey } from '@/lib/patientVisits';
import {
  applyListDebt,
  formatPatientListDebt,
  ledgerDebtByPatient,
  listAllEntityRows,
} from '@/lib/patientListDebt';
import NewPatientFlow from '@/components/patients/NewPatientFlow';
import { openQuickPatient } from '@/components/patients/QuickPatientModal';
import { useTranslation } from '@/i18n/LanguageContext';
import { toast } from 'sonner';
import { useAuth } from '@/lib/AuthContext';
import { BRANCH_EVENT } from '@/lib/clinicBranches';
import PersonAvatar from '@/components/ui/PersonAvatar';
import { HeaderAction, PageHeader } from '@/components/layout/PageHeader';

/**
 * Premium SaaS Mobile Patients List
 * Modern healthcare CRM design with strong hierarchy
 */
export default function MobilePatientsV2() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { user, isDoctor } = useAuth();
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const loadingTimerRef = useRef(null);
  const hasLoadedInitial = useRef(false);
  const [searchQuery, setSearchQuery] = useRestorableState('searchQuery', '');
  const [filterStatus, setFilterStatus] = useRestorableState('filterStatus', 'all');
  const [showFlow, setShowFlow] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [visitIndex, setVisitIndex] = useState({ completed: new Set(), last: {} });

  // Xodimlar sahifasidan kelgan "shifokor bo'yicha" filtr
  const [doctorFilter, setDoctorFilter] = useRestorableState('doctorFilter', () => location.state?.doctorFilter || null);
  const roleKey = roleSessionKey(user);
  const roleKeyRef = useRef('');
  useEffect(() => {
    const previous = roleKeyRef.current;
    if (shouldResetRoleFilters(previous, roleKey)) {
      setDoctorFilter(null);
      setSearchQuery('');
      setPatients([]);
      setTotalCount(0);
      setLoading(true);
      hasLoadedInitial.current = false;
    }
    roleKeyRef.current = roleKey;
  }, [roleKey]);
  useEffect(() => {
    const incoming = location.state?.doctorFilter;
    if (incoming) {
      setDoctorFilter(incoming);
      window.history.replaceState({ ...(window.history.state || {}), usr: null }, document.title);
    }
  }, [location.state]);

  useEffect(() => {
    if (location.state?.openAddModal) {
      setShowFlow(true);
      window.history.replaceState({ ...(window.history.state || {}), usr: null }, document.title);
    }
  }, [location.state]);

  const loadPatients = useCallback(async () => {
    // Auth race: do not paint empty list before user is ready
    if (!user) {
      setLoading(true);
      return;
    }
    try {
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);
      setLoading(true);
      let data = [];
      if (isDoctor && user?.id) {
        // Ikki shart: 1) biriktirilgan (main_treatment_provider)  2) qo'shgan (created_by_id)
        const allPats = await listAllEntityRows(base44.entities.Patient, '-created_date').catch(() => []);
        data = (allPats || []).filter(p =>
          String(p.main_treatment_provider) === String(user.id) ||
          String(p.main_treatment_provider) === String(user.name) ||
          String(p.created_by_id) === String(user.id)
        );
      } else {
        data = await listAllEntityRows(base44.entities.Patient, '-created_date');
      }
      const [appts, plans, payments] = await Promise.all([
        listAllEntityRows(base44.entities.Appointment, '-date').catch(() => []),
        listAllEntityRows(base44.entities.TreatmentPlan, '-created_date').catch(() => null),
        listAllEntityRows(base44.entities.Payment, '-date').catch(() => null),
      ]);
      const ledgerReady = Array.isArray(payments) && Array.isArray(plans);
      const debtById = ledgerReady ? ledgerDebtByPatient(payments, plans) : {};
      const withDebt = applyListDebt(data || [], debtById, { ledgerReady });
      setPatients(withDebt);
      setTotalCount(withDebt.length);
      hasLoadedInitial.current = true;
      setLoading(false);
      setVisitIndex(buildVisitIndex(appts, Array.isArray(plans) ? plans : []));
    } catch (error) {
      console.error('Failed to load patients:', error);
      toast.error('Bemorlarni yuklashda xatolik');
    } finally {
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);
      setLoading(false);
    }
  }, [isDoctor, user]);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  useEffect(() => {
    window.addEventListener('crm-data-updated', loadPatients);
    window.addEventListener(BRANCH_EVENT, loadPatients);
    return () => {
      window.removeEventListener('crm-data-updated', loadPatients);
      window.removeEventListener(BRANCH_EVENT, loadPatients);
    };
  }, [loadPatients]);

  const filteredPatients = patients.filter(p => {
    if (doctorFilter && !patientMatchesDoctorFilter(p, doctorFilter)) return false;
    const matchesSearch = p.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         p.phone?.includes(searchQuery);
    const fresh = isNewPatient(p, visitIndex);
    const matchesStatus = filterStatus === 'all' || (filterStatus === 'Debt' && (p.total_debt || 0) > 0)
      || (filterStatus === 'New' ? fresh : filterStatus === 'Active' ? isActiveTreatmentPatient(p) : p.status === filterStatus);
    return matchesSearch && matchesStatus;
  });

  const statusConfig = {
    'Active': { 
      bg: 'bg-emerald-50', 
      text: 'text-emerald-700',
      dot: 'bg-emerald-500',
      label: t('patients.active')
    },
    'New': { 
      bg: 'bg-blue-50', 
      text: 'text-blue-700',
      dot: 'bg-blue-500',
      label: t('patients.new')
    },
    'Inactive': { 
      bg: 'bg-slate-100', 
      text: 'text-slate-600',
      dot: 'bg-slate-400',
      label: t('patients.inactive')
    },
    'Waiting': { 
      bg: 'bg-amber-50', 
      text: 'text-amber-700',
      dot: 'bg-amber-500',
      label: t('common.pending')
    }
  };

  const getStatusStyle = (status) => statusConfig[status] || statusConfig['New'];



  const SkeletonCard = () => (
    <div className="bg-white rounded-[2.5rem] p-6 mb-4 border border-slate-50 shadow-sm">
      <div className="flex items-start gap-4 mb-5">
        <div className="w-16 h-16 rounded-[1.5rem] bg-slate-100 animate-pulse shrink-0" />
        <div className="flex-1 space-y-2 pt-1">
          <div className="w-3/4 h-5 bg-slate-100 rounded animate-pulse" />
          <div className="w-1/2 h-4 bg-slate-100 rounded animate-pulse" />
        </div>
      </div>
      <div className="flex gap-3 mb-5">
        <div className="flex-1 h-14 bg-slate-50 rounded-2xl animate-pulse" />
        <div className="flex-1 h-14 bg-slate-50 rounded-2xl animate-pulse" />
      </div>
      <div className="flex justify-between items-center">
        <div className="w-24 h-4 bg-slate-50 rounded animate-pulse" />
        <div className="w-20 h-8 bg-slate-50 rounded-2xl animate-pulse" />
      </div>
    </div>
  );

  const scopedPatients = doctorFilter ? patients.filter((p) => patientMatchesDoctorFilter(p, doctorFilter)) : patients;
  const totalDebt = scopedPatients.reduce((sum, p) => sum + (p.total_debt || 0), 0);
  const newCount = scopedPatients.filter(p => isNewPatient(p, visitIndex)).length;
  const activeCount = scopedPatients.filter(isActiveTreatmentPatient).length;

  return (
    <PullToRefresh onRefresh={loadPatients}>
      <div className="min-h-screen bg-[#F4F7F9]">
        <div className="bg-[#F4F7F9] sticky top-0 z-10">
          <div className="pt-3 pb-3">
            <PageHeader
              className="mb-3"
              actions={(
                <>
                  <button
                    type="button"
                    onClick={openQuickPatient}
                    data-testid="mobile-patients-tezkor"
                    aria-label={t('patients.quick')}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-[15px] font-bold text-white shadow-sm shadow-orange-500/25 active:scale-[0.98]"
                  >
                    ⚡
                  </button>
                  <HeaderAction onClick={() => setShowFlow(true)} ariaLabel={t('patients.addNew') || "Yangi bemor qo'shish"} />
                </>
              )}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1FB59A] to-[#13917C] text-white shadow-md shadow-emerald-600/20">
                  <Users className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-[22px] font-extrabold leading-tight text-slate-900">{t('patients.title')}</h1>
                  <p className="truncate text-[13px] leading-tight text-slate-500">
                    <span className="font-bold text-slate-800">{loading ? '…' : filteredPatients.length}</span> {t('patients.listSubtitle')}
                  </p>
                </div>
              </div>
            </PageHeader>

            {doctorFilter && (
              <div className="mb-3 flex items-center justify-between gap-2 bg-[#1499AD]/10 border border-[#1499AD]/20 rounded-2xl px-4 py-2.5">
                <span className="text-[13px] font-black text-[#1499AD] truncate">{t('patients.doctorChip', { name: doctorFilter.name })}</span>
                <button
                  type="button"
                  onClick={() => setDoctorFilter(null)}
                  className="shrink-0 inline-flex items-center gap-1 h-9 px-3 bg-white rounded-lg text-[13px] font-bold text-slate-500 border border-slate-100 shadow-sm"
                >
                  <X className="w-3.5 h-3.5" /> {t('common.clear')}
                </button>
              </div>
            )}

            <div className="flex gap-2 mb-3">
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder={t('patients.searchNamePhoneId')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-12 pr-4 h-12 bg-white border border-slate-200 rounded-2xl font-medium text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-emerald-500 outline-none text-[15px]"
                />
              </div>
              <button
                type="button"
                aria-label={t('patients.debtorsOnlyAria')}
                onClick={() => setFilterStatus(filterStatus === 'Debt' ? 'all' : 'Debt')}
                className={`w-12 h-12 shrink-0 rounded-2xl border flex items-center justify-center ${filterStatus === 'Debt' ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-white border-slate-200 text-slate-600'}`}
              >
                <SlidersHorizontal className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2 py-0.5">
              {[
                { id: 'all', label: t('patients.allPatients') },
                { id: 'Active', label: t('patients.active') },
                { id: 'New', label: t('patients.new') },
                { id: 'Inactive', label: t('patients.inactive') },
                ...(filterStatus === 'Debt' ? [{ id: 'Debt', label: `${t('patients.debtorsOnly')} · ${formatCurrency(totalDebt)}` }] : []),
              ].map(filter => (
                <button
                  key={filter.id}
                  onClick={() => setFilterStatus(filter.id)}
                  className={`h-11 px-4 rounded-2xl text-[14px] font-bold transition-all ${
                    filterStatus === filter.id
                      ? 'bg-slate-900 text-white shadow-md shadow-slate-300'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-3 pb-4">
          {loading ? (
            <>
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </>
          ) : filteredPatients.length > 0 ? (
            <AnimatePresence mode="popLayout">
              {filteredPatients.map((patient, index) => {
                const fresh = isNewPatient(patient, visitIndex);
                const status = getStatusStyle(fresh ? 'New' : (patient.status === 'New' || !patient.status ? 'Active' : patient.status));
                const lastVisit = lastVisitKey(patient, visitIndex);
                const hasDebt = patient.total_debt > 0;
                return (
                  <motion.div
                    key={patient.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: searchQuery ? 0 : Math.min(index, 6) * 0.02 }}
                    onClick={() => navigate(`/patients/${patient.id}`, { state: profileState() })}
                    className="bg-white rounded-2xl px-2.5 py-2 mb-2 border border-slate-100 active:scale-[0.99] transition-transform content-visibility-auto"
                  >
                    <div className="flex items-center gap-2 min-h-[64px]">
                      <PersonAvatar name={patient.full_name} src={patient.photo_url || patient.photo} className="h-9 w-9 text-[12px]" />
                      <div className="flex-1 min-w-0">
                        <h3 className="block w-full font-extrabold text-[14px] text-slate-900 leading-tight line-clamp-2 whitespace-normal" title={`${capitalizeName(patient.full_name)}${lastVisit ? ` · ${formatDate(lastVisit)}` : ''}`}>{capitalizeName(patient.full_name)}</h3>
                        <div className="flex items-center gap-1.5 min-w-0 mt-0.5">
                          <span className="text-[12px] font-semibold text-slate-600 truncate" title={patient.phone ? formatPhone(patient.phone) : ''}>{patient.phone ? formatPhone(patient.phone) : t('patients.noPhoneShort')}</span>
                          {!hasDebt && (
                            <span className="shrink-0 text-[11px] font-bold text-emerald-700">{status.label}</span>
                          )}
                        </div>
                        {hasDebt && (
                          <p className="mt-0.5 text-[11px] font-bold text-rose-500 tabular-nums leading-tight whitespace-normal break-words">
                            {formatPatientListDebt(patient.total_debt)}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button aria-label={t('patients.call')} onClick={(e) => { e.stopPropagation(); if (patient.phone) { const cleaned = patient.phone.replace(/\D/g, ''); window.open(`tel:+${cleaned.startsWith('998') ? cleaned : '998' + cleaned}`, '_self'); } else toast.error(t('patients.noPhoneShort')); }} className="h-8 w-8 rounded-lg bg-[#17A588] text-white grid place-items-center"><Phone className="w-3.5 h-3.5" /></button>
                        <button aria-label={t('patients.pay')} onClick={(e) => { e.stopPropagation(); navigate('/payments', { state: { openAddModal: true, prefillPatient: patient.id, prefillPatientName: patient.full_name, prefillAmount: hasDebt ? patient.total_debt : undefined, prefillDoctor: patient.main_treatment_provider || '' } }); }} className="h-8 w-8 rounded-lg bg-white border border-slate-200 text-slate-700 grid place-items-center"><Wallet className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          ) : (
            <div className="text-center py-16 bg-white rounded-[2rem] border border-slate-100 shadow-sm">
              <div className="w-20 h-20 bg-slate-50 rounded-[2rem] flex items-center justify-center mx-auto mb-5">
                <User className="w-10 h-10 text-slate-300" />
              </div>
              <p className="text-slate-600 font-semibold text-lg">{patients.length > 0 ? t('patients.emptyFilter') : t('common.noData')}</p>
              <p className="text-sm text-slate-400 mt-1">{patients.length > 0 ? t('patients.clearFilter') : t('patients.searchPlaceholder')}</p>
            </div>
          )}
        </div>

        <div className="h-8" />

        <NewPatientFlow 
          open={showFlow} 
          onClose={() => setShowFlow(false)}
          onSaved={() => {
            loadPatients();
          }}
        />
      </div>
    </PullToRefresh>
  );
}
