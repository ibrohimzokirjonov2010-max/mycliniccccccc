import { useState, useEffect, useCallback, useRef } from 'react';
import { profileState } from '@/hooks/useBack';
import { useNavigate, useLocation } from 'react-router-dom';
import { useRestorableState } from '@/hooks/useRestorableState';
import { roleSessionKey, shouldResetRoleFilters } from '@/lib/roleFilters';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, Users, Wallet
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
import { HeaderAction } from '@/components/layout/PageHeader';
import PatientsDirectoryChrome from '@/components/patients/PatientsDirectoryChrome';
import PatientDirectoryCard from '@/components/patients/PatientDirectoryCard';
import { patientMatchesQuery, resolvePatientListStatus } from '@/lib/patientListStatus';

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
  const [sortRecent, setSortRecent] = useRestorableState('sortRecent', false);
  const [filtersOpen, setFiltersOpen] = useState(false);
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
      toast.error(t('patients.loadError'));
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
    const matchesSearch = patientMatchesQuery(p, searchQuery);
    const fresh = isNewPatient(p, visitIndex);
    const matchesStatus = filterStatus === 'all' || (filterStatus === 'Debt' && (p.total_debt || 0) > 0)
      || (filterStatus === 'New' ? fresh : filterStatus === 'Active' ? isActiveTreatmentPatient(p) : p.status === filterStatus);
    return matchesSearch && matchesStatus;
  }).sort((a, b) => {
    if (!sortRecent) return 0;
    const valA = lastVisitKey(a, visitIndex) ? new Date(lastVisitKey(a, visitIndex)).getTime() : 0;
    const valB = lastVisitKey(b, visitIndex) ? new Date(lastVisitKey(b, visitIndex)).getTime() : 0;
    return valB - valA;
  });

  const scopedPatients = doctorFilter ? patients.filter((p) => patientMatchesDoctorFilter(p, doctorFilter)) : patients;
  const totalDebt = scopedPatients.reduce((sum, p) => sum + (p.total_debt || 0), 0);
  const allCount = loading ? totalCount : scopedPatients.length;

  return (
    <PullToRefresh onRefresh={loadPatients}>
      <div className="min-h-screen bg-[#F4F7F9] pb-2 pt-1">
        <PatientsDirectoryChrome
          t={t}
          search={searchQuery}
          onSearch={setSearchQuery}
          allCount={allCount}
          allActive={filterStatus === 'all'}
          recentActive={Boolean(sortRecent)}
          filterActive={filterStatus !== 'all'}
          filtersOpen={filtersOpen}
          onSelectAll={() => { setFilterStatus('all'); setSortRecent(false); }}
          onSelectRecent={() => setSortRecent(true)}
          onToggleFilters={() => setFiltersOpen((open) => !open)}
          doctorChip={doctorFilter ? (
            <div className="flex items-center justify-between gap-2 bg-[#EAF7F9] border border-[#1499AD]/20 rounded-xl px-3 py-1.5">
              <span className="text-[12px] font-black text-[#0E7A8A] truncate">{t('patients.doctorChip', { name: doctorFilter.name })}</span>
              <button
                type="button"
                onClick={() => setDoctorFilter(null)}
                className="compact-hit shrink-0 inline-flex items-center gap-1 h-8 px-2.5 bg-white rounded-lg text-[12px] font-bold text-slate-500 border border-slate-100 shadow-sm"
              >
                <X className="w-3.5 h-3.5" /> {t('common.clear')}
              </button>
            </div>
          ) : null}
          actions={(
            <>
              <button
                type="button"
                onClick={openQuickPatient}
                data-testid="mobile-patients-tezkor"
                aria-label={t('patients.quick.title')}
                className="compact-hit inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-[14px] font-bold text-white shadow-sm shadow-orange-500/25 active:scale-[0.98]"
              >
                ⚡
              </button>
              <HeaderAction
                onClick={() => setShowFlow(true)}
                ariaLabel={t('patients.addNew')}
                className="compact-hit h-[38px] min-h-[38px] max-h-[38px] rounded-full px-2.5 text-[13px]"
              />
            </>
          )}
          filterPanel={(
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: t('patients.allPatients') },
                { id: 'Active', label: t('patients.active') },
                { id: 'New', label: t('patients.new') },
                { id: 'Inactive', label: t('patients.inactive') },
                { id: 'Debt', label: `${t('patients.debtorsOnly')} · ${formatCurrency(totalDebt)}` },
              ].map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  aria-label={filter.id === 'Debt' ? t('patients.debtorsOnlyAria') : undefined}
                  onClick={() => setFilterStatus(filter.id)}
                  className={`compact-hit patients-directory-pill ${filterStatus === filter.id ? 'is-active' : ''}`}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          )}
        >
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-[100px] rounded-[14px] bg-white border border-slate-100 animate-pulse" />
              ))}
            </div>
          ) : filteredPatients.length > 0 ? (
            <AnimatePresence mode="popLayout">
              <div className="space-y-2">
                {filteredPatients.map((patient, index) => {
                  const lastVisit = lastVisitKey(patient, visitIndex);
                  const hasDebt = patient.total_debt > 0;
                  return (
                    <motion.div
                      key={patient.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: searchQuery ? 0 : Math.min(index, 6) * 0.02 }}
                    >
                      <PatientDirectoryCard
                        t={t}
                        name={capitalizeName(patient.full_name)}
                        phone={patient.phone ? formatPhone(patient.phone) : t('patients.noPhoneShort')}
                        photo={patient.photo_url || patient.photo}
                        statusKey={resolvePatientListStatus(patient, { isNew: isNewPatient(patient, visitIndex) })}
                        debtText={hasDebt ? formatPatientListDebt(patient.total_debt) : ''}
                        lastVisit={lastVisit ? formatDate(lastVisit) : '—'}
                        onOpen={() => navigate(`/patients/${patient.id}`, { state: profileState() })}
                        onCall={() => {
                          if (patient.phone) {
                            const cleaned = patient.phone.replace(/\D/g, '');
                            window.open(`tel:+${cleaned.startsWith('998') ? cleaned : '998' + cleaned}`, '_self');
                          } else toast.error(t('patients.noPhoneShort'));
                        }}
                        actions={(
                          <button aria-label={t('patients.pay')} onClick={(e) => { e.stopPropagation(); navigate('/payments', { state: { openAddModal: true, prefillPatient: patient.id, prefillPatientName: patient.full_name, prefillAmount: hasDebt ? patient.total_debt : undefined, prefillDoctor: patient.main_treatment_provider || '' } }); }} className="compact-hit h-8 w-8 rounded-lg bg-white border border-slate-200 text-slate-700 grid place-items-center"><Wallet className="w-3.5 h-3.5" /></button>
                        )}
                      />
                    </motion.div>
                  );
                })}
              </div>
            </AnimatePresence>
          ) : (
            <div className="text-center py-16 bg-white rounded-[1.5rem] border border-slate-100 shadow-sm">
              <div className="w-20 h-20 bg-[#EAF7F9] rounded-[1.5rem] flex items-center justify-center mx-auto mb-5">
                <Users className="w-10 h-10 text-[#1499AD]" />
              </div>
              <p className="text-slate-600 font-semibold text-lg">{patients.length > 0 ? t('patients.emptyFilter') : t('common.noData')}</p>
              <p className="text-sm text-slate-400 mt-1">{patients.length > 0 ? t('patients.clearFilter') : t('patients.searchPlaceholder')}</p>
            </div>
          )}
        </PatientsDirectoryChrome>

        <div className="h-4" />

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
