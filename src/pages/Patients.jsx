import { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { lazyWithRetry } from '@/utils/lazyWithRetry';
import { prefetchPatientProfileChunk } from '@/utils/routeChunkPrefetch';
import { useNavigate, useLocation } from 'react-router-dom';
import { useRestorableState } from '@/hooks/useRestorableState';
import { patientMatchesDoctorFilter } from '@/utils/doctorMatch';
import { 
  Plus, Search, Edit2, Trash2, Users, UserPlus,
  TrendingUp, Clock, ArrowUpDown, ArrowUp, ArrowDown, Copy, Check, 
  Phone, Eye, X
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useTranslation } from '@/i18n/LanguageContext';
import EmptyState from '../components/ui/EmptyState';
import { openQuickPatient } from '../components/patients/QuickPatientModal';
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
import { formatCurrency, formatDate, formatPhone } from '@/lib/utils';
import { debtByPatient, paidByPatient } from '@/lib/patientBalance';
import { canWrite } from '@/lib/staffRole';
import { useClinicId } from '@/hooks/useClinicId';
import { buildVisitIndex, isActiveTreatmentPatient, isNewPatient, lastVisitKey } from '@/lib/patientVisits';

const formatPhoneSingleLine = (phone) => formatPhone(phone);

export default function Patients() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { user, isDoctor } = useAuth();
  const allowWrite = canWrite(user);
  const clinicId = useClinicId();
  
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
  const [density, setDensity] = useState(() => localStorage.getItem('patients_table_density') || 'compact'); // 'compact' | 'comfortable'
  const [copiedId, setCopiedId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [flowOpen, setFlowOpen] = useState(false);
  const [editPatient, setEditPatient] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [prefillLead, setPrefillLead] = useState(null);
  
  const [allPatients, setAllPatients] = useState([]);
  const loaderRef = useRef(null);

  // Xodimlar sahifasidan kelgan "shifokor bo'yicha" filtr
  const [doctorFilter, setDoctorFilter] = useRestorableState('doctorFilter', () => location.state?.doctorFilter || null);
  useEffect(() => {
    const incoming = location.state?.doctorFilter;
    if (incoming) {
      setDoctorFilter(incoming);
      setPage(0);
      catchUpRef.current = 0;
      window.history.replaceState({ ...(window.history.state || {}), usr: null }, document.title);
    }
  }, [location.state]);

  // Save density preference
  const toggleDensity = (newDensity) => {
    setDensity(newDensity);
    localStorage.setItem('patients_table_density', newDensity);
  };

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
    queryKey: ['patients', clinicId, debouncedSearch, page, isDoctor, user?.id, doctorFilter?.id ?? null],
    enabled: !!user && !!clinicId,
    queryFn: async () => {
      const offset = page * PAGE_SIZE;
      if (doctorFilter) {
        const everyone = await base44.entities.Patient.list('-created_date', 1000).catch(() => []);
        let mine = (everyone || []).filter((p) => patientMatchesDoctorFilter(p, doctorFilter));
        if (debouncedSearch) {
          const q = debouncedSearch.toLowerCase();
          mine = mine.filter((p) => p.full_name?.toLowerCase().includes(q) || p.phone?.includes(q));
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
          const q = debouncedSearch.toLowerCase();
          return list.filter(p => p.full_name?.toLowerCase().includes(q) || p.phone?.includes(q));
        }
        return list.slice(offset, offset + PAGE_SIZE);
      }
      if (debouncedSearch) {
        return await base44.entities.Patient.search(debouncedSearch, PAGE_SIZE, offset);
      }
      return await base44.entities.Patient.list('-created_date', PAGE_SIZE, offset);
    },
    placeholderData: (previousData) => previousData,
    staleTime: 30000,
  });

  const { data: stats } = useQuery({
    queryKey: ['patients-stats', clinicId, isDoctor, user?.id],
    enabled: !!user && !!clinicId,
    queryFn: async () => {
      try {
        if (isDoctor && user?.id) {
          const allPats = await base44.entities.Patient.list('-created_date', 500).catch(() => []);
          const docPats = (allPats || []).filter(p =>
            String(p.main_treatment_provider) === String(user.id) ||
            String(p.main_treatment_provider) === String(user.name) ||
            String(p.created_by_id) === String(user.id)
          );

          const [appts, plans, pays] = await Promise.all([
            base44.entities.Appointment.list('-date', 1000).catch(() => []),
            base44.entities.TreatmentPlan.list('-created_date', 500).catch(() => []),
            base44.entities.Payment.list('-created_date', 1000).catch(() => []),
          ]);
          const visitIndex = buildVisitIndex(appts, plans);
          const newCount = docPats.filter((p) => isNewPatient(p, visitIndex)).length;

          const activeCount = docPats.filter(isActiveTreatmentPatient).length;
          const owed = debtByPatient(docPats, pays || [], plans || []);

          const debtorCount = docPats.filter(p => (owed[p.id] ?? (Number(p.total_debt) || 0)) > 0).length;
          const totalDebt = docPats.reduce((sum, p) => sum + (owed[p.id] ?? (Number(p.total_debt) || 0)), 0);
          const paidBy = paidByPatient(docPats, pays || []);
          const totalPaid = Object.values(paidBy).reduce((sum, n) => sum + n, 0);

          return {
            total: docPats.length,
            new: newCount,
            active: activeCount,
            debtors: debtorCount,
            debt: totalDebt,
            paid: totalPaid,
            paidBy,
            owed,
          };
        }

        const [allPatsRaw, appts, plans, pays] = await Promise.all([
          base44.entities.Patient.list('-created_date', 500).catch(() => []),
          base44.entities.Appointment.list('-date', 1000).catch(() => []),
          base44.entities.TreatmentPlan.list('-created_date', 500).catch(() => []),
          base44.entities.Payment.list('-created_date', 1000).catch(() => []),
        ]);
        const allPats = allPatsRaw || [];
        const total = allPats.length || (await base44.entities.Patient.count().catch(() => 0));
        const visitIndex = buildVisitIndex(appts, plans);
        const newCount = allPats.filter((p) => isNewPatient(p, visitIndex)).length;
        const activeCount = allPats.filter(isActiveTreatmentPatient).length;
        const owed = debtByPatient(allPats, pays || [], plans || []);
        const debtorCount = allPats.filter(p => (owed[p.id] ?? (Number(p.total_debt) || 0)) > 0).length;
        const totalDebt = allPats.reduce((sum, p) => sum + (owed[p.id] ?? (Number(p.total_debt) || 0)), 0);
        const paidBy = paidByPatient(allPats, pays || []);
        const totalPaid = Object.values(paidBy).reduce((sum, n) => sum + n, 0);

        return {
          total: total || 0,
          new: newCount,
          active: activeCount,
          debtors: debtorCount,
          debt: totalDebt,
          paid: totalPaid,
          paidBy,
          owed,
        };
      } catch (err) {
        console.error('Failed to fetch patient stats:', err);
        return { total: 0, new: 0, active: 0, debtors: 0, debt: 0, paid: 0 };
      }
    },
    staleTime: 60 * 1000,
  });

  const { data: visitIndex } = useQuery({
    queryKey: ['patient-visit-index'],
    enabled: !!user,
    queryFn: async () => {
      const [appts, plans] = await Promise.all([
        base44.entities.Appointment.list('-date', 1000).catch(() => []),
        base44.entities.TreatmentPlan.list('-created_date', 500).catch(() => []),
      ]);
      const index = buildVisitIndex(appts, plans);
      return { completed: [...index.completed], last: index.last };
    },
    staleTime: 60 * 1000,
  });

  const visits = useMemo(() => ({
    completed: new Set(visitIndex?.completed || []),
    last: visitIndex?.last || {},
  }), [visitIndex]);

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
      toast.success(t('common.deleted') || "Bemor o'chirildi");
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
    if (!Array.isArray(patientsData)) return;
    if (page === 0) {
      setAllPatients(patientsData);
      return;
    }
    if (isFetching) return;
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
  const filteredPatients = useMemo(() => {
    let list = allPatients.map((p) => {
      const debt = stats?.owed?.[p.id];
      return debt == null ? p : { ...p, total_debt: debt };
    });

    // Status filter
    if (activeFilter === 'debtors') {
      list = list.filter(p => (Number(p.total_debt) || 0) > 0);
    } else if (activeFilter === 'nodebt') {
      list = list.filter(p => (Number(p.total_debt) || 0) <= 0);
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
          valA = Number(a.total_debt) || 0;
          valB = Number(b.total_debt) || 0;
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
          valA = a.last_visit ? new Date(a.last_visit).getTime() : 0;
          valB = b.last_visit ? new Date(b.last_visit).getTime() : 0;
          return sortOrder === 'asc' ? valA - valB : valB - valA;
        case 'created_at':
        default:
          valA = new Date(a.created_at || a.created_date || 0).getTime();
          valB = new Date(b.created_at || b.created_date || 0).getTime();
          return sortOrder === 'asc' ? valA - valB : valB - valA;
      }
    });

    return list;
  }, [allPatients, activeFilter, sortField, sortOrder, stats?.owed]);

  const showAddressColumn = useMemo(() => {
    return filteredPatients.some(p => {
      const addr = String(p.address || p.region || '').trim().toLowerCase();
      return addr && addr !== 'null' && addr !== 'undefined' && addr !== '—';
    });
  }, [filteredPatients]);

  // Excel Summary Stats
  const tableSummary = useMemo(() => {
    const totalCount = filteredPatients.length;
    const sumDebt = filteredPatients.reduce((sum, p) => sum + (Number(p.total_debt) || 0), 0);
    const sumPaid = filteredPatients.reduce((sum, p) => sum + (Number(p.total_paid) || 0), 0);
    const debtorCount = filteredPatients.filter(p => (Number(p.total_debt) || 0) > 0).length;
    const avgPaid = totalCount > 0 ? Math.round(sumPaid / totalCount) : 0;
    return { totalCount, sumDebt, sumPaid, debtorCount, avgPaid };
  }, [filteredPatients]);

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
    toast.success(t('patients.copied') || "Raqam nusxalandi");
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Export to Excel / CSV (.csv with UTF-8 BOM)
  const handleExportExcel = () => {
    try {
      if (!filteredPatients || filteredPatients.length === 0) {
        toast.warning(t('common.noData') || "Eksport qilish uchun ma'lumot topilmadi");
        return;
      }

      const headers = [
        "№",
        "F.I.Sh (To'liq ism)",
        "Telefon",
        "Qarzdorlik holati",
        "Manzil",
        "Jami Qarz (UZS)",
        "Jami To'langan (UZS)",
        "Oxirgi Tashrif",
        "Ro'yxatdan O'tgan Sana"
      ];

      const csvRows = [];
      csvRows.push(headers.join(","));

      filteredPatients.forEach((p, idx) => {
        const row = [
          idx + 1,
          `"${(p.full_name || '').replace(/"/g, '""')}"`,
          `"${formatPhoneSingleLine(p.phone)}"`,
          (Number(p.total_debt) || 0) > 0 ? '"Qarzdor"' : '"To\'langan"',
          `"${(p.address || p.region || '').replace(/"/g, '""')}"`,
          Number(p.total_debt) || 0,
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
      const dateStr = new Date().toISOString().split("T")[0];
      link.setAttribute("href", url);
      link.setAttribute("download", `Bemorlar_Royxati_${dateStr}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success(t('patients.exportExcel') ? `${t('patients.exportExcel')} (${filteredPatients.length} ta)` : "Excel fayl muvaffaqiyatli yuklandi");
    } catch (err) {
      console.error("Excel export error:", err);
      toast.error("Excel eksport qilishda xatolik yuz berdi");
    }
  };

  const handleDelete = () => {
    if (deleteId) deleteMutation.mutate(deleteId);
  };

  return (
    <div className="space-y-3 pb-8">
      {/* ─── Top Header & Primary Action ───────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-sm">
        <motion.div initial={{ opacity: 0, x: -15 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-3.5">
          <div className="w-10 h-10 bg-slate-900 text-white rounded-xl flex items-center justify-center shadow-md ring-2 ring-slate-900/10">
            <Users className="w-5 h-5 text-[#1499AD]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 tracking-tight">{t('patients.title') || "Bemorlar"}</h1>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[11px] font-bold text-slate-500">
                {stats?.total || allPatients.length} {t('patients.patientList') || "bemorlar bazasi"}
              </span>
              <span className="w-1 h-1 rounded-full bg-slate-300" />
              <span className="text-[11px] font-bold text-rose-600">
                {stats?.debtors || 0} {t('patients.debtorsOnly') || "qarzdor"}
              </span>
            </div>
          </div>
        </motion.div>

        {allowWrite && <div className="flex items-center gap-2">
          {/* Tezkor (quick add) Button */}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={openQuickPatient}
            data-testid="patients-tezkor"
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-105 text-white rounded-xl text-[11px] font-black uppercase tracking-wider shadow-md shadow-orange-500/20 transition-all border-none"
          >
            <span aria-hidden>⚡</span>
            Tezkor
          </motion.button>
          {/* Add Patient Button */}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setFlowOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-[11px] font-black uppercase tracking-wider shadow-md transition-all border-none"
          >
            <Plus className="w-4 h-4 text-[#1499AD]" />
            {t('patients.addNew') || "Yangi bemor"}
          </motion.button>
        </div>}
      </div>

      {/* ─── Compact KPI Summary Cards ─────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[
          { label: t('patients.totalPatients') || 'Jami bemorlar', value: stats?.total || allPatients.length, color: 'text-blue-600', bg: 'bg-blue-50 border-blue-100', icon: Users },
          { label: t('patients.newPatients') || 'Yangi Bemorlar', value: stats?.new || 0, color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-100', icon: UserPlus },
          { label: t('patients.activeTreatment') || 'Faol Bemorlar', value: stats?.active || 0, color: 'text-[#1499AD]', bg: 'bg-cyan-50 border-cyan-100', icon: Clock },
          { label: t('patients.totalDebt') || 'Jami Qarz', value: formatCurrency(stats?.debt || 0), color: 'text-rose-600', bg: 'bg-rose-50 border-rose-100', icon: TrendingUp }
        ].map((stat, i) => (
          <motion.div 
            key={i} 
            initial={{ opacity: 0, y: 8 }} 
            animate={{ opacity: 1, y: 0 }} 
            transition={{ delay: i * 0.04 }}
            className={`bg-white rounded-xl p-3 border ${stat.bg} shadow-xs flex items-center gap-3`}
          >
            <div className={`w-8 h-8 rounded-lg ${stat.bg} ${stat.color} flex items-center justify-center shrink-0`}>
              <stat.icon className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">{stat.label}</p>
              <div className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight truncate">
                {isLoading && !stats ? <span className="inline-block h-4 w-16 animate-pulse rounded bg-slate-200" /> : stat.value}
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* ─── Excel Spreadsheet Controls Bar ────────────────────────── */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          
          {/* Search Box */}
          <div className="relative flex-1 group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-[#1499AD] transition-colors" />
            <input 
              type="text" 
              placeholder={t('patients.searchPlaceholder') || "Bemor ismi yoki telefon raqami bo'yicha tezkor qidiruv..."} 
              value={search} 
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-9 pl-9 pr-8 bg-slate-50 hover:bg-white focus:bg-white rounded-xl border border-slate-200 focus:border-[#1499AD] font-semibold text-slate-800 text-xs focus:ring-2 focus:ring-[#1499AD]/10 transition-all outline-none"
            />
            {search && (
              <button 
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {doctorFilter && (
            <button
              type="button"
              onClick={() => { setDoctorFilter(null); setPage(0); }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 whitespace-nowrap cursor-pointer"
              title="Shifokor filtrini olib tashlash"
            >
              Shifokor: {doctorFilter.name}
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Quick Filter Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
            {[
              { id: 'all', label: t('patients.allPatients') || "Barchasi", count: stats?.total || allPatients.length },
              { id: 'debtors', label: t('patients.debtorsOnly') || "Qarzdorlar", count: stats?.debtors || 0, badgeColor: 'bg-rose-500 text-white' },
              { id: 'nodebt', label: t('patients.noDebt') || "Qarzsiz" },
              { id: 'new', label: t('patients.newPatients') || "Yangi", count: stats?.new || 0 },
              { id: 'active', label: t('patients.activeTreatment') || "Faol", count: stats?.active || 0 }
            ].map((tab) => {
              const isActive = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveFilter(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    isActive 
                      ? 'bg-slate-900 text-white shadow-xs font-black' 
                      : 'bg-slate-100/70 text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black ${
                      isActive 
                        ? (tab.badgeColor || 'bg-white/20 text-white') 
                        : (tab.badgeColor || 'bg-slate-200 text-slate-600')
                    }`}>
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ─── Excel Spreadsheet Grid Table ──────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          {isLoading && allPatients.length === 0 ? (
            <div className="p-6 space-y-2">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <div key={i} className="h-10 bg-slate-100/70 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : filteredPatients.length === 0 ? (
            <div className="py-12 text-center">
              <EmptyState 
                icon={Users}
                variant="blue"
                title={t('patients.notFound') || "Bemorlar topilmadi"} 
                description={
                  search || activeFilter !== 'all'
                    ? "Qidiruv so'zi yoki tanlangan filtr bo'yicha bemorlar topilmadi."
                    : "Hali birorta bemor ro'yxatga olinmagan. Birinchi bemorni tizimga qo'shing."
                }
                actionText={allowWrite ? "+ Yangi bemor qo'shish" : undefined}
                onAction={allowWrite ? () => setIsNewPatientModalOpen(true) : undefined}
                secondaryActionText={(search || activeFilter !== 'all') ? "Filtrlarni tozalash" : undefined}
                onSecondaryAction={() => { setSearch(''); setActiveFilter('all'); }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left select-text min-w-[920px]">
                {/* ─── Excel Table Header ────────────────── */}
                <thead>
                  <tr className="bg-slate-100/95 border-b border-slate-300/80 text-slate-800 text-[11px] font-black uppercase tracking-wider sticky top-0 z-10 backdrop-blur-xs">
                    
                    {/* № Col */}
                    <th 
                      onClick={() => handleSort('created_at')}
                      className="w-12 px-3 py-2.5 text-center border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors select-none"
                      title="Tartib raqami"
                    >
                      <div className="flex items-center justify-center gap-1 font-mono">
                        <span>№</span>
                        {sortField === 'created_at' && (
                          sortOrder === 'asc' ? <ArrowUp className="w-2.5 h-2.5 text-[#1499AD]" /> : <ArrowDown className="w-2.5 h-2.5 text-[#1499AD]" />
                        )}
                      </div>
                    </th>

                    {/* Patient Full Name */}
                    <th 
                      onClick={() => handleSort('full_name')}
                      className="min-w-[200px] px-3.5 py-2.5 border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors select-none"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span>{t('patients.fullName') || "Bemor (F.I.Sh)"}</span>
                        {sortField === 'full_name' ? (
                          sortOrder === 'asc' ? <ArrowUp className="w-3 h-3 text-[#1499AD]" /> : <ArrowDown className="w-3 h-3 text-[#1499AD]" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-30" />
                        )}
                      </div>
                    </th>

                    {/* Phone (Single line guaranteed) */}
                    <th 
                      onClick={() => handleSort('phone')}
                      className="w-52 min-w-[200px] px-3.5 py-2.5 border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors select-none whitespace-nowrap"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span>{t('common.phone') || "Telefon"}</span>
                        {sortField === 'phone' ? (
                          sortOrder === 'asc' ? <ArrowUp className="w-3 h-3 text-[#1499AD]" /> : <ArrowDown className="w-3 h-3 text-[#1499AD]" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-30" />
                        )}
                      </div>
                    </th>

                    {/* Address / Region (Single line guaranteed) */}
                    {showAddressColumn && (
                      <th 
                        onClick={() => handleSort('address')}
                        className="min-w-[180px] px-3.5 py-2.5 border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors select-none whitespace-nowrap"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span>{t('common.address') || "Manzil"}</span>
                          {sortField === 'address' && (
                            sortOrder === 'asc' ? <ArrowUp className="w-3 h-3 text-[#1499AD]" /> : <ArrowDown className="w-3 h-3 text-[#1499AD]" />
                          )}
                        </div>
                      </th>
                    )}

                    {/* Total Debt */}
                    <th 
                      onClick={() => handleSort('total_debt')}
                      className="w-36 min-w-[130px] px-3.5 py-2.5 text-right border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors bg-rose-50/40 select-none whitespace-nowrap"
                    >
                      <div className="flex items-center justify-end gap-1.5 text-rose-600">
                        <span>{t('patients.totalDebt') || "Jami Qarz"}</span>
                        {sortField === 'total_debt' ? (
                          sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-40" />
                        )}
                      </div>
                    </th>

                    {/* Total Paid */}
                    <th 
                      onClick={() => handleSort('total_paid')}
                      className="w-36 min-w-[130px] px-3.5 py-2.5 text-right border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors bg-emerald-50/40 select-none whitespace-nowrap"
                    >
                      <div className="flex items-center justify-end gap-1.5 text-emerald-700">
                        <span>{t('patients.totalPaid') || "Jami To'lov"}</span>
                        {sortField === 'total_paid' ? (
                          sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-40" />
                        )}
                      </div>
                    </th>

                    {/* Last Visit */}
                    <th 
                      onClick={() => handleSort('last_visit')}
                      className="w-32 min-w-[110px] px-3 py-2.5 text-center border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors select-none whitespace-nowrap"
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        <span>{t('patients.lastVisit') || "Oxirgi Tashrif"}</span>
                        {sortField === 'last_visit' && (
                          sortOrder === 'asc' ? <ArrowUp className="w-3 h-3 text-[#1499AD]" /> : <ArrowDown className="w-3 h-3 text-[#1499AD]" />
                        )}
                      </div>
                    </th>

                    {/* Actions */}
                    <th className="sticky right-0 z-20 w-28 min-w-[112px] px-3 py-2.5 text-center text-slate-500 whitespace-nowrap select-none bg-slate-100 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.18)]">
                      {t('common.actions') || "Amallar"}
                    </th>

                  </tr>
                </thead>

                {/* ─── Excel Table Body ────────────────── */}
                <tbody className="divide-y divide-slate-200/70 text-xs">
                  {filteredPatients.map((p, idx) => {
                    const debtAmount = stats?.owed?.[p.id] ?? (Number(p.total_debt) || 0);
                    const paidAmount = stats?.paidBy ? (Number(stats.paidBy[p.id]) || 0) : null;
                    const isDebtor = debtAmount > 0;
                    const isCompact = density === 'compact';

                    return (
                      <tr
                        key={p.id}
                        onClick={() => { prefetchPatientProfileChunk(); navigate(`/patients/${p.id}`); }}
                        className={`group hover:bg-[#1499AD]/10 hover:shadow-xs transition-colors cursor-pointer ${
                          idx % 2 === 1 ? 'bg-slate-50/30' : 'bg-white'
                        }`}
                      >
                        {/* № Cell */}
                        <td className={`text-center font-mono font-bold text-slate-400 border-r border-slate-200/70 whitespace-nowrap ${isCompact ? 'py-2 px-2' : 'py-3.5 px-3'}`}>
                          {idx + 1}
                        </td>

                        {/* Patient Name Cell */}
                        <td className={`border-r border-slate-200/70 ${isCompact ? 'py-1.5 px-3' : 'py-3 px-3.5'}`}>
                          <div className="flex items-center gap-2.5 min-w-0">
                            {/* Avatar */}
                            <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 font-black text-[11px] shrink-0 border border-slate-200 overflow-hidden group-hover:bg-[#1499AD] group-hover:text-white transition-colors">
                              {(p.photo_url || p.photo) ? (
                                <img src={p.photo_url || p.photo} alt={p.full_name} className="w-full h-full object-cover" />
                              ) : (
                                <span>{(p.full_name || 'B').substring(0, 2).toUpperCase()}</span>
                              )}
                            </div>

                            {/* Name & Debtor badge */}
                            <div className="min-w-0 flex-1">
                              <span className="font-extrabold text-slate-900 group-hover:text-[#1499AD] transition-colors truncate block">
                                {p.full_name || 'Noma\'lum bemor'}
                              </span>
                              {isDebtor && (
                                <span className="inline-block mt-0.5 text-[9px] font-black text-rose-600 bg-rose-50 px-1 py-0.2 rounded border border-rose-100">
                                  {t('patients.debtor') || "Qarzdor"}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Phone Cell (Always 1 Single Line) */}
                        <td className={`border-r border-slate-200/70 whitespace-nowrap ${isCompact ? 'py-1.5 px-3' : 'py-3 px-3.5'}`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-800 font-mono text-[12px] tabular-nums whitespace-nowrap select-all tracking-tight">
                              {formatPhoneSingleLine(p.phone)}
                            </span>
                            {p.phone && (
                              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                <button
                                  onClick={(e) => handleCopyPhone(e, p.phone, p.id)}
                                  className="p-1 text-slate-400 hover:text-slate-800 hover:bg-slate-200/70 rounded transition-all"
                                  title="Raqamni nusxalash"
                                >
                                  {copiedId === p.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                </button>
                                <a
                                  href={`tel:${p.phone}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded transition-all"
                                  title="Qo'ng'iroq qilish"
                                >
                                  <Phone className="w-3 h-3" />
                                </a>
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Address Cell (Always 1 Single Line) */}
                        {showAddressColumn && (
                          <td className={`border-r border-slate-200/70 whitespace-nowrap ${isCompact ? 'py-1.5 px-3' : 'py-3 px-3.5'}`}>
                            <span 
                              className="text-slate-700 font-semibold text-xs whitespace-nowrap block truncate max-w-[280px]" 
                              title={p.address || p.region || ''}
                            >
                              {p.address || p.region || '—'}
                            </span>
                          </td>
                        )}

                        {/* Total Debt Cell */}
                        <td className={`text-right border-r border-slate-200/70 whitespace-nowrap ${isCompact ? 'py-1.5 px-3' : 'py-3 px-3.5'}`}>
                          <span className={`font-mono font-bold tabular-nums ${isDebtor ? 'text-rose-600' : 'text-slate-400'}`}>
                            {formatCurrency(debtAmount)}
                          </span>
                        </td>

                        {/* Total Paid Cell */}
                        <td className={`text-right border-r border-slate-200/70 whitespace-nowrap ${isCompact ? 'py-1.5 px-3' : 'py-3 px-3.5'}`}>
                          <span className={`font-mono font-bold tabular-nums ${paidAmount > 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                            {paidAmount == null ? '…' : formatCurrency(paidAmount)}
                          </span>
                        </td>

                        {/* Last Visit Cell */}
                        <td className={`text-center text-slate-500 font-medium border-r border-slate-200/70 whitespace-nowrap ${isCompact ? 'py-1.5 px-2' : 'py-3 px-2'}`}>
                          {lastVisitKey(p, visits) ? (
                            <span className="font-mono text-[11px]">{formatDate(lastVisitKey(p, visits))}</span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>

                        {/* Actions Cell */}
                        <td className={`sticky right-0 z-10 text-center whitespace-nowrap bg-white group-hover:bg-[#e7f6f8] shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.12)] ${isCompact ? 'py-1 px-2' : 'py-2 px-2'}`}>
                          <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <button 
                              onClick={() => { prefetchPatientProfileChunk(); navigate(`/patients/${p.id}`); }}
                              className="p-1 rounded-lg text-slate-400 hover:text-[#1499AD] hover:bg-[#1499AD]/10 transition-all"
                              title={t('patients.viewProfile') || "Profilni ochish"}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {allowWrite && <button 
                              onClick={() => { setEditPatient(p); setModalOpen(true); }}
                              className="p-1 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-amber-50 transition-all"
                              title={t('patients.editPatient') || "Tahrirlash"}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>}
                            {allowWrite && <button 
                              onClick={() => setDeleteId(p.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition-all"
                              title={t('patients.deletePatient') || "O'chirish"}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>}
                          </div>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </AnimatePresence>

        {/* Sentinel for Infinite Scrolling */}
        <div ref={loaderRef} className="py-2 flex justify-center min-h-[1px]">
          {hasMore && (
            <div className="flex items-center gap-2 text-xs font-bold text-slate-400 py-2">
              <motion.div 
                animate={{ rotate: 360 }} 
                transition={{ repeat: Infinity, duration: 1, ease: "linear" }} 
                className="w-4 h-4 border-2 border-slate-200 border-t-[#1499AD] rounded-full" 
              />
              <span>{t('patients.loading') || "Ko'proq bemorlar yuklanmoqda..."}</span>
            </div>
          )}
        </div>
      </div>

      {/* ─── Modals & Dialogs ──────────────────────────────────────── */}
      <Suspense fallback={<div className="sr-only">Yuklanmoqda…</div>}>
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
              {t('patients.deleteConfirmTitle') || "Bemorni o'chirish"}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs font-medium text-slate-500">
              {t('patients.deleteConfirmDesc') || "Haqiqatan ham bu bemorni va unga tegishli barcha ma'lumotlarni o'chirmoqchimisiz?"}
            </AlertDialogDescription>
            <div className="flex gap-3 mt-6">
              <AlertDialogCancel className="flex-1 h-11 rounded-xl border border-slate-200 font-bold uppercase text-[11px]">
                {t('common.no') || "Yo'q"}
              </AlertDialogCancel>
              <AlertDialogAction 
                onClick={handleDelete} 
                className="flex-1 h-11 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-bold uppercase text-[11px]"
              >
                {t('patients.confirmDeleteAction') || "O'chirish"}
              </AlertDialogAction>
            </div>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      </Suspense>
    </div>
  );
}
