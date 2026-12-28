import { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { lazyWithRetry } from '@/utils/lazyWithRetry';
import { prefetchPatientProfileChunk } from '@/utils/routeChunkPrefetch';
import { useNavigate, useLocation } from 'react-router-dom';
import { useRestorableState } from '@/hooks/useRestorableState';
import { roleSessionKey, shouldResetRoleFilters } from '@/lib/roleFilters';
import { patientMatchesDoctorFilter } from '@/utils/doctorMatch';
import { 
  Edit2, Trash2, Users, Copy, Check, 
  X
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useTranslation } from '@/i18n/LanguageContext';
import { HeaderAction } from '@/components/layout/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import { openQuickPatient } from '../components/patients/QuickPatientModal';
import PatientsDirectoryChrome from '@/components/patients/PatientsDirectoryChrome';
import PatientDirectoryCard from '@/components/patients/PatientDirectoryCard';
import { patientMatchesQuery, resolvePatientListStatus } from '@/lib/patientListStatus';
const PatientModal = lazyWithRetry(() => import('../components/patients/PatientModal'), 'chunk_patient_modal');
const NewPatientFlow = lazyWithRetry(() => import('../components/patients/NewPatientFlow'), 'chunk_new_patient_flow');
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from 'sonner';
import { useAuth } from '@/lib/AuthContext';
import { formatDate, formatPhone } from '@/lib/utils';
import { buildVisitIndex, isActiveTreatmentPatient, isNewPatient, lastVisitKey } from '@/lib/patientVisits';
import { tashkentToday } from '@/lib/clinicTime';
import {
  formatPatientListDebt,
  ledgerDebtByPatient,
  listAllEntityRows,
  listDebtForPatient,
  summarizeListDebt,
} from '@/lib/patientListDebt';

// Clean single-line phone number formatter (e.g. +998 90 123 45 67)
const formatPhoneSingleLine = (phone) => formatPhone(phone);

export default function Patients() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { user, isDoctor } = useAuth();
  
  // Orqaga qaytganda qidiruv/filtr/saralash holati tiklanadi (useRestorableState)
  const [search, setSearch] = useRestorableState('search', '');
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [page, setPage] = useState(0);
  const [loadedPages, setLoadedPages] = useRestorableState('loadedPages', 0);
  const catchUpRef = useRef(loadedPages); // qaytganda shuncha sahifagacha ro'yxatni qayta yuklaymiz (scroll joyi uchun)
  const PAGE_SIZE = 50;

  // Filter and Sorting state (Excel-like)
  const [activeFilter, setActiveFilter] = useRestorableState('activeFilter', 'all'); // 'all' | 'debtors' | 'nodebt' | 'new' | 'active'
  const [sortField, setSortField] = useRestorableState('sortField', 'created_at');
  const [sortOrder, setSortOrder] = useRestorableState('sortOrder', 'desc'); // 'asc' | 'desc'
  const [copiedId, setCopiedId] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [flowOpen, setFlowOpen] = useState(false);
  const [editPatient, setEditPatient] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [prefillLead, setPrefillLead] = useState(null);
  
  const [allPatients, setAllPatients] = useState([]);
  const loaderRef = useRef(null);

  // Xodimlar sahifasidan kelgan "shifokor bo'yicha" filtr
  const [doctorFilter, setDoctorFilter] = useRestorableState('doctorFilter', () => location.state?.doctorFilter || null);
  const roleKey = roleSessionKey(user);
  const roleKeyRef = useRef('');
  useEffect(() => {
    const previous = roleKeyRef.current;
    if (shouldResetRoleFilters(previous, roleKey)) {
      setDoctorFilter(null);
      setSearch('');
      setActiveFilter('all');
      setPage(0);
      setAllPatients([]);
      catchUpRef.current = 0;
    }
    roleKeyRef.current = roleKey;
  }, [roleKey]);
  useEffect(() => {
    const incoming = location.state?.doctorFilter;
    if (incoming) {
      setDoctorFilter(incoming);
      setPage(0);
      catchUpRef.current = 0;
      window.history.replaceState({ ...(window.history.state || {}), usr: null }, document.title);
    }
  }, [location.state]);

  // ─── Search Debouncing ──────────────────────────────────────────────────
  useEffect(() => {
    if (search === debouncedSearch) return undefined;
    catchUpRef.current = 0;
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(0);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  // ─── Queries (TanStack Query) ──────────────────────────────────────────
  const { data: patientsData, isLoading, isFetching } = useQuery({
    queryKey: ['patients', debouncedSearch, page, isDoctor, user?.id, doctorFilter?.id ?? null],
    enabled: !!user,
    queryFn: async () => {
      const offset = page * PAGE_SIZE;
      if (doctorFilter) {
        const everyone = await base44.entities.Patient.list('-created_date', 1000).catch(() => []);
        let mine = (everyone || []).filter((p) => patientMatchesDoctorFilter(p, doctorFilter));
        if (debouncedSearch) {
          mine = mine.filter((p) => patientMatchesQuery(p, debouncedSearch));
        }
        return mine;
      }
      if (isDoctor && user?.id) {
        // Shifokor bo'yicha filtr
        const allPats = await base44.entities.Patient.list('-created_date', 500).catch(() => []);
        let list = (allPats || []).filter(p =>
          String(p.main_treatment_provider) === String(user.id) ||
          String(p.main_treatment_provider) === String(user.name) ||
          String(p.created_by_id) === String(user.id)
        );
        if (debouncedSearch) {
          return list.filter(p => patientMatchesQuery(p, debouncedSearch));
        }
        return list.slice(offset, offset + PAGE_SIZE);
      }
      if (debouncedSearch) {
        return await base44.entities.Patient.search(debouncedSearch, PAGE_SIZE, offset);
      }
      return await base44.entities.Patient.list('-created_date', PAGE_SIZE, offset);
    },
    placeholderData: (previousData, previousQuery) => (
      previousQuery?.queryKey?.[4] === user?.id ? previousData : undefined
    ),
    staleTime: 30000,
  });

  const { data: stats } = useQuery({
    queryKey: ['patients-stats', isDoctor, user?.id],
    enabled: !!user && !isLoading,
    queryFn: async () => {
      try {
        const [allPatsRaw, appts, plans, payments] = await Promise.all([
          listAllEntityRows(base44.entities.Patient, '-created_date').catch(() => []),
          listAllEntityRows(base44.entities.Appointment, '-date').catch(() => []),
          listAllEntityRows(base44.entities.TreatmentPlan, '-created_date').catch(() => null),
          listAllEntityRows(base44.entities.Payment, '-date').catch(() => null),
        ]);
        let allPats = allPatsRaw || [];
        if (isDoctor && user?.id) {
          allPats = allPats.filter(p =>
            String(p.main_treatment_provider) === String(user.id) ||
            String(p.main_treatment_provider) === String(user.name) ||
            String(p.created_by_id) === String(user.id)
          );
        }
        const visitIndex = buildVisitIndex(appts, Array.isArray(plans) ? plans : []);
        // To'liq to'lov va reja ro'yxati. Qisman oyna kartadagi qarzni 150 000 qilib qo'ygan edi.
        const ledgerReady = Array.isArray(payments) && Array.isArray(plans);
        const debtById = ledgerReady ? ledgerDebtByPatient(payments, plans) : {};
        const debt = summarizeListDebt(allPats, debtById, { ledgerReady });
        const totalPaid = allPats.reduce((sum, p) => sum + Math.max(0, Number(p.total_paid) || 0), 0);
        const total = allPats.length || (isDoctor ? 0 : await base44.entities.Patient.count().catch(() => 0));
        return {
          total: total || 0,
          new: allPats.filter((p) => isNewPatient(p, visitIndex)).length,
          active: allPats.filter(isActiveTreatmentPatient).length,
          debtors: debt.debtorCount,
          debt: debt.totalDebt,
          paid: totalPaid,
          debtById: debt.byPatient || {},
          visitCompleted: [...(visitIndex.completed || [])],
          visitLast: visitIndex.last || {},
        };
      } catch (err) {
        console.error('Failed to fetch patient stats:', err);
        return { total: 0, new: 0, active: 0, debtors: 0, debt: 0, paid: 0 };
      }
    },
    staleTime: 60 * 1000,
  });

  const visits = useMemo(() => ({
    completed: new Set(stats?.visitCompleted || []),
    last: stats?.visitLast || {},
  }), [stats]);

  const [listExhausted, setListExhausted] = useState(false);

  useEffect(() => {
    setListExhausted(false);
  }, [debouncedSearch]);

  const hasMore = !listExhausted
    && !doctorFilter
    && !!patientsData
    && patientsData.length === PAGE_SIZE
    && (stats?.total == null || allPatients.length < Number(stats.total));

  // ─── Mutations ──────────────────────────────────────────────────────────
  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      // Remove the patient's own records too, so no orphan payments/plans/implants remain
      for (const ent of ['Payment', 'Implant', 'TreatmentPlan']) {
        try {
          const rows = await base44.entities[ent].filter({ patient_id: id }, '-created_date', 1000);
          for (const r of rows || []) { if (r?.id && r.patient_id === id) await base44.entities[ent].delete(r.id); }
        } catch (err) { console.error(`cascade delete ${ent} failed`, err); }
      }
      return base44.entities.Patient.delete(id);
    },
    onSuccess: () => {
      setPage(0);
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      queryClient.invalidateQueries({ queryKey: ['patients-stats'] });
      toast.success(t('patients.deleted'));
      setDeleteId(null);
    }
  });

  useEffect(() => {
    if (location.state?.openAddModal) {
      setPrefillLead(location.state?.leadData || null);
      setFlowOpen(true);
      window.history.replaceState({ ...(window.history.state || {}), usr: null }, document.title);
    }
  }, [location.state]);

  useEffect(() => {
    const handlePatientsRefresh = () => {
      setPage(0);
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      queryClient.invalidateQueries({ queryKey: ['patients-stats'] });
    };
    window.addEventListener('crm-data-updated', handlePatientsRefresh);
    return () => window.removeEventListener('crm-data-updated', handlePatientsRefresh);
  }, [queryClient]);

  // Accumulate patient list pages. Ignore the previous page while the next one is still loading,
  // otherwise a repeated page keeps "Ko'proq bemorlar yuklanmoqda..." on screen forever.
  useEffect(() => {
    if (!patientsData || isFetching) return;
    if (page === 0) {
      setAllPatients(patientsData);
      return;
    }
    setAllPatients(prev => {
      const existingIds = new Set(prev.map(p => p.id));
      const newItems = patientsData.filter(p => !existingIds.has(p.id));
      if (newItems.length === 0) queueMicrotask(() => setListExhausted(true));
      return newItems.length ? [...prev, ...newItems] : prev;
    });
  }, [patientsData, page, isFetching]);

  // Prevent double-increment while a fetch is in progress
  const fetchingRef = useRef(false);
  useEffect(() => {
    if (!isFetching) {
      fetchingRef.current = false;
    }
  }, [isFetching]);

  // Nechta sahifa yuklanganini eslab qolamiz; Orqaga qaytganda shu sahifagacha ketma-ket yuklaymiz
  useEffect(() => { setLoadedPages(page); }, [page, setLoadedPages]);
  useEffect(() => {
    const target = catchUpRef.current;
    if (!target) return;
    if (debouncedSearch !== search || !patientsData || isFetching) return;
    if (!hasMore || page >= target) { catchUpRef.current = 0; return; }
    fetchingRef.current = true;
    setPage((p) => p + 1);
  }, [debouncedSearch, search, patientsData, isFetching, hasMore, page]);

  // Intersection Observer
  useEffect(() => {
    const sentinel = loaderRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && hasMore && !fetchingRef.current) {
        fetchingRef.current = true;
        setPage(prev => prev + 1);
      }
    }, {
      rootMargin: '400px',
      threshold: 0,
    });

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore]);

  // ─── Filter & Sorting Logic (Excel Grid) ─────────────────────────────────
  const debtOf = (patient) => listDebtForPatient(patient, stats?.debtById, {
    ledgerReady: Boolean(stats?.debtById && Object.keys(stats.debtById).length),
  });

  const filteredPatients = useMemo(() => {
    let list = [...allPatients];

    if (debouncedSearch) {
      list = list.filter((p) => patientMatchesQuery(p, debouncedSearch));
    }

    // Status filter
    if (activeFilter === 'debtors') {
      list = list.filter(p => debtOf(p) > 0);
    } else if (activeFilter === 'nodebt') {
      list = list.filter(p => debtOf(p) <= 0);
    } else if (activeFilter === 'new') {
      list = list.filter(p => isNewPatient(p, visits));
    } else if (activeFilter === 'active') {
      list = list.filter(isActiveTreatmentPatient);
    }

    // Client-side sorting
    list.sort((a, b) => {
      let valA, valB;
      switch (sortField) {
        case 'full_name':
          valA = (a.full_name || '').toLowerCase();
          valB = (b.full_name || '').toLowerCase();
          return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'phone':
          valA = (a.phone || '').replace(/\D/g, '');
          valB = (b.phone || '').replace(/\D/g, '');
          return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'total_debt':
          valA = debtOf(a);
          valB = debtOf(b);
          return sortOrder === 'asc' ? valA - valB : valB - valA;
        case 'total_paid':
          valA = Number(a.total_paid) || 0;
          valB = Number(b.total_paid) || 0;
          return sortOrder === 'asc' ? valA - valB : valB - valA;
        case 'address':
          valA = (a.address || a.region || '').toLowerCase();
          valB = (b.address || b.region || '').toLowerCase();
          return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'last_visit':
          valA = lastVisitKey(a, visits) ? new Date(lastVisitKey(a, visits)).getTime() : 0;
          valB = lastVisitKey(b, visits) ? new Date(lastVisitKey(b, visits)).getTime() : 0;
          return sortOrder === 'asc' ? valA - valB : valB - valA;
        case 'created_at':
        default:
          valA = new Date(a.created_at || a.created_date || 0).getTime();
          valB = new Date(b.created_at || b.created_date || 0).getTime();
          return sortOrder === 'asc' ? valA - valB : valB - valA;
      }
    });

    return list;
  }, [allPatients, activeFilter, sortField, sortOrder, stats?.debtById, debouncedSearch, visits]);

  // Handle Sort Header Click
  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  // Copy Phone Helper
  const handleCopyPhone = (e, phone, id) => {
    e.stopPropagation();
    if (!phone) return;
    navigator.clipboard.writeText(phone);
    setCopiedId(id);
    toast.success(t('patients.copied'));
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Export to Excel / CSV (.csv with UTF-8 BOM)
  const handleExportExcel = () => {
    try {
      if (!filteredPatients || filteredPatients.length === 0) {
        toast.warning(t('implants.desktop.exportEmpty'));
        return;
      }

      const headers = [
        "№",
        t('patients.csvFullName'),
        t('common.phone'),
        t('patients.csvDebtStatus'),
        t('common.address'),
        t('patients.csvTotalDebtUzs'),
        t('patients.csvTotalPaidUzs'),
        t('patients.lastVisit'),
        t('patients.csvRegistered')
      ];

      const csvRows = [];
      csvRows.push(headers.join(","));

      filteredPatients.forEach((p, idx) => {
        const row = [
          idx + 1,
          `"${(p.full_name || '').replace(/"/g, '""')}"`,
          `"${formatPhoneSingleLine(p.phone)}"`,
          debtOf(p) > 0 ? `"${t('patients.debtor')}"` : `"${t('patients.paid')}"`,
          `"${(p.address || p.region || '').replace(/"/g, '""')}"`,
          debtOf(p),
          Number(p.total_paid) || 0,
          p.last_visit ? `"${new Date(p.last_visit).toLocaleDateString('uz-UZ')}"` : '""',
          p.created_at || p.created_date ? `"${new Date(p.created_at || p.created_date).toLocaleDateString('uz-UZ')}"` : '""'
        ];
        csvRows.push(row.join(","));
      });

      // Add UTF-8 BOM so Excel opens Cyrillic & special chars correctly
      const csvContent = "\uFEFF" + csvRows.join("\r\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const dateStr = tashkentToday();
      link.setAttribute("href", url);
      link.setAttribute("download", t('patients.exportFileName', { date: dateStr }));
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success(t('patients.exportDone', { name: t('patients.exportSuccess'), count: filteredPatients.length }));
    } catch (err) {
      console.error("Excel export error:", err);
      toast.error(t('patients.exportError'));
    }
  };

  const handleDelete = () => {
    if (deleteId) deleteMutation.mutate(deleteId);
  };

  const allCount = stats?.total || allPatients.length;
  const recentActive = sortField === 'last_visit' && sortOrder === 'desc';
  const filterActive = activeFilter !== 'all';

  return (
    <div className="space-y-3 pb-8">
      <PatientsDirectoryChrome
        t={t}
        search={search}
        onSearch={setSearch}
        allCount={allCount}
        allActive={activeFilter === 'all'}
        recentActive={recentActive}
        filterActive={filterActive}
        filtersOpen={filtersOpen}
        onSelectAll={() => { setActiveFilter('all'); setSortField('created_at'); setSortOrder('desc'); }}
        onSelectRecent={() => { setSortField('last_visit'); setSortOrder('desc'); }}
        onToggleFilters={() => setFiltersOpen((open) => !open)}
        doctorChip={doctorFilter ? (
          <button
            type="button"
            onClick={() => { setDoctorFilter(null); setPage(0); }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-[#EAF7F9] text-[#0E7A8A] border border-[#1499AD]/20 hover:bg-[#d8f1f4] whitespace-nowrap cursor-pointer"
            title={t('patients.clearDoctorFilter')}
          >
            {t('patients.doctorChip', { name: doctorFilter.name })}
            <X className="w-3.5 h-3.5" />
          </button>
        ) : null}
        actions={(
          <>
            <button
              type="button"
              onClick={openQuickPatient}
              data-testid="patients-tezkor"
              aria-label={t('patients.quick.title')}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border-none bg-gradient-to-r from-amber-400 to-orange-500 text-[15px] font-bold text-white shadow-sm shadow-orange-500/20"
            >
              <span aria-hidden>⚡</span>
            </button>
            <HeaderAction
              onClick={() => setFlowOpen(true)}
              ariaLabel={t('patients.addNew')}
              className="h-10 rounded-full px-4"
            />
          </>
        )}
        filterPanel={(
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: t('patients.allPatients') },
                { id: 'debtors', label: t('patients.debtorsOnly') },
                { id: 'nodebt', label: t('patients.noDebt') },
                { id: 'new', label: t('patients.new') },
                { id: 'active', label: t('patients.active') },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`patients-directory-pill ${activeFilter === tab.id ? 'is-active' : ''}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'full_name', label: t('patients.sortByName') },
                { id: 'last_visit', label: t('patients.lastVisit') },
                { id: 'total_debt', label: t('patients.sortByDebt') },
                { id: 'created_at', label: t('patients.sortByCreated') },
              ].map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleSort(option.id)}
                  className={`patients-directory-pill ${sortField === option.id ? 'is-active' : ''}`}
                >
                  {option.label}
                </button>
              ))}
              <button
                type="button"
                onClick={handleExportExcel}
                className="patients-directory-pill"
              >
                {t('patients.exportExcel')}
              </button>
            </div>
          </div>
        )}
      >

        <AnimatePresence mode="popLayout" initial={false}>
          {isLoading && allPatients.length === 0 ? (
            <div className="space-y-2">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-[88px] rounded-[1.25rem] bg-white border border-slate-100 animate-pulse" />
              ))}
            </div>
          ) : filteredPatients.length === 0 ? (
            <div className="py-12 text-center bg-white rounded-[1.25rem] border border-slate-100">
              <EmptyState 
                icon={Users}
                variant="blue"
                title={t('patients.notFound')} 
                description={
                  search || activeFilter !== 'all'
                    ? t('patients.emptySearch')
                    : t('patients.emptyNone')
                }
                actionText={t('patients.addNew')}
                onAction={() => setFlowOpen(true)}
                secondaryActionText={(search || activeFilter !== 'all') ? t('implants.desktop.clearFilters') : undefined}
                onSecondaryAction={() => { setSearch(''); setActiveFilter('all'); }}
              />
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredPatients.map((p) => {
                const debtAmount = debtOf(p);
                const lastVisit = lastVisitKey(p, visits);
                return (
                  <PatientDirectoryCard
                    key={p.id}
                    t={t}
                    name={p.full_name || t('chairside.unknownPatient')}
                    phone={p.phone ? formatPhoneSingleLine(p.phone) : t('patients.noPhoneShort')}
                    photo={p.photo_url || p.photo}
                    statusKey={resolvePatientListStatus(p, { isNew: isNewPatient(p, visits) })}
                    debtText={debtAmount > 0 ? formatPatientListDebt(debtAmount) : ''}
                    lastVisit={lastVisit ? formatDate(lastVisit) : '—'}
                    onOpen={() => { prefetchPatientProfileChunk(); navigate(`/patients/${p.id}`); }}
                    onCall={p.phone ? () => { window.open(`tel:${p.phone}`, '_self'); } : undefined}
                    actions={(
                      <>
                        {p.phone ? (
                          <button
                            type="button"
                            onClick={(e) => handleCopyPhone(e, p.phone, p.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100"
                            title={t('patients.copyPhone')}
                          >
                            {copiedId === p.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => { setEditPatient(p); setModalOpen(true); }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-amber-50"
                          title={t('patients.editPatient')}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteId(p.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50"
                          title={t('patients.deletePatient')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  />
                );
              })}
            </div>
          )}
        </AnimatePresence>

        <div ref={loaderRef} className="py-2 flex justify-center min-h-[1px]">
          {hasMore && (
            <div className="flex items-center gap-2 text-xs font-bold text-slate-400 py-2">
              <motion.div 
                animate={{ rotate: 360 }} 
                transition={{ repeat: Infinity, duration: 1, ease: "linear" }} 
                className="w-4 h-4 border-2 border-slate-200 border-t-[#1499AD] rounded-full" 
              />
              <span>{t('patients.loading')}</span>
            </div>
          )}
        </div>
      </PatientsDirectoryChrome>

      {/* ─── Modals & Dialogs ──────────────────────────────────────── */}
      <Suspense fallback={<div className="sr-only">{t('common.loading')}</div>}>
      <PatientModal 
        open={modalOpen} 
        onClose={() => setModalOpen(false)} 
        patient={editPatient} 
        onSaved={() => { 
          setPage(0); 
          queryClient.invalidateQueries({ queryKey: ['patients'] }); 
          queryClient.invalidateQueries({ queryKey: ['patients-stats'] });
        }} 
      />

      <NewPatientFlow 
        open={flowOpen} 
        onClose={() => setFlowOpen(false)} 
        onSaved={() => {
          setPage(0);
          queryClient.invalidateQueries({ queryKey: ['patients'] });
          queryClient.invalidateQueries({ queryKey: ['patients-stats'] });
        }} 
        prefillData={prefillLead} 
      />

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className="rounded-3xl p-0 overflow-hidden border-none bg-white max-w-sm">
          <div className="bg-rose-500 p-8 flex items-center justify-center text-white">
            <Trash2 className="w-12 h-12" />
          </div>
          <div className="p-6 text-center">
            <AlertDialogTitle className="text-xl font-black text-slate-900 uppercase mb-2">
              {t('patients.deletePatient')}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs font-medium text-slate-500">
              {t('patients.deleteConfirmAll')}
            </AlertDialogDescription>
            <div className="flex gap-3 mt-6">
              <AlertDialogCancel className="flex-1 h-11 rounded-xl border border-slate-200 font-bold uppercase text-[11px]">
                {t('common.no')}
              </AlertDialogCancel>
              <AlertDialogAction 
                onClick={handleDelete} 
                className="flex-1 h-11 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-bold uppercase text-[11px]"
              >
                {t('common.delete')}
              </AlertDialogAction>
            </div>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      </Suspense>
    </div>
  );
}
