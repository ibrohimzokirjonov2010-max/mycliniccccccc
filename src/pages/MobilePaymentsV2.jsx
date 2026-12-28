import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRestorableState } from '@/hooks/useRestorableState';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  ArrowUpRight, ArrowDownRight, TrendingDown,
  FileText, Stethoscope, X, User, Receipt, Eye, Download
} from 'lucide-react';
import TreatmentPlanInvoice from '@/components/treatments/TreatmentPlanInvoice';
import { base44 } from '@/api/base44Client';
import { userFacingWriteError } from '@/api/entityWrite';
import { compressImage, validateImage } from '@/utils/imageUpload';
import { formatCurrency, resolveDoctorId, getTreatmentTypeLabel } from '@/lib/utils';
import { paymentStamp, formatClinicDateTime, tashkentToday } from '@/lib/clinicTime';
import { commissionRateOf, commissionRateSpecified, paymentDayKey, paymentMatchesSearch, sumIncomeInMonth, sumIncomeOnDay } from '@/lib/clinicFinance';
import { computePatientBalances, unionPayments, isLinkedPlanInternal, ledgerForPatient, paymentDetailFigures } from '@/lib/paymentDebt';
import { clinicLedgerKpis, lastPaymentDateLabel, paymentDebtValue, paymentServiceCount } from '@/lib/paymentsBoardStats';
import {
  PaymentListCard, PaymentsEmpty, PaymentsFilterPills,
  PaymentsFooter, PaymentsHero, PaymentsKpiRow, PaymentsSearchRow,
} from '@/components/payments/PaymentsBoard';
import { Input } from '@/components/ui/input';
import { ClinicDateTimeField } from '@/components/ui/ClinicDateField';
import { allocateInvoicePayment } from '@/lib/invoiceAllocation';
import { getPlanPayRows } from '@/lib/paymentPlanServices';
import { namesFromPayment, noteForDisplay } from '@/lib/noteDisplay';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/lib/AuthContext';
import { toast } from 'sonner';
import PatientSelect from '@/components/patients/PatientSelect';
import { useTranslation } from '@/i18n/LanguageContext';
import PullToRefresh from '@/components/ui/PullToRefresh';
import { HeaderAction } from '@/components/layout/PageHeader';
import MobilePayView from '@/components/payments/MobilePayView';
import { formatPatientPayMethod } from '@/lib/patientPayMethods';
import '@/components/payments/paymentAddModal.css';
import '@/components/payments/paymentsPage.css';

const PAYMENT_ADD_MARKER = 'payment-add-teal-v5-single-center';
const PAYMENT_QUICK_AMOUNTS = [50000, 100000, 500000, 1000000];
const paymentAddDialogStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 0,
  padding: 0,
  paddingBottom: 0,
  overflow: 'hidden',
  minHeight: 0,
};

const CATEGORY_KEYS = {
  'treatment': 'payments.categories.treatment',
  'consultation': 'payments.categories.consultation',
  'implant': 'payments.categories.implant',
  'crown': 'payments.categories.crown',
  'bridge': 'payments.categories.bridge',
  'whitening': 'payments.categories.whitening',
  'orthodontics': 'payments.categories.orthodontics',
  'surgery': 'payments.categories.surgery',
  'x-ray': 'payments.categories.xray',
  'lab fee': 'payments.categories.labFee',
  'material': 'payments.categories.material',
  'materials': 'payments.categories.materials',
  'equipment': 'payments.categories.equipment',
  'salary': 'payments.categories.salary',
  'rent': 'payments.categories.rent',
  'utilities': 'payments.categories.utilities',
  'marketing': 'payments.categories.marketing',
  'esthetics': 'payments.categories.esthetics',
  'hygiene': 'payments.categories.hygiene',
  'other': 'payments.categories.other'
};

const displayCategoryPrefix = (prefix, t) => {
  const raw = String(prefix || '').trim().replace(/:$/, '');
  // i18n-allow: stored category prefix match
  if (/^Muddatli to'lov$/i.test(raw)) return t('payments.methods.installment');
  // i18n-allow: stored category prefix match
  if (/^Boshlang'ich to'lov$/i.test(raw)) return t('payments.initialPayment');
  // i18n-allow: stored category prefix match
  if (/^Reja yangilandi$/i.test(raw)) return t('payments.planUpdated');
  // i18n-allow: stored category prefix match
  if (/^Reja$/i.test(raw)) return t('payments.planPrefix');
  return raw;
};

const formatCategory = (category, t, language) => {
  if (!category) return '—';
  // i18n-allow: stored deposit category
  if (category === "Oldindan to'lov") return t('payments.prepayment');
  
  // i18n-allow: stored category prefixes used to parse saved strings
  const prefixMatch = category.match(/^(Muddatli to'lov:\s*|Boshlang'ich to'lov:\s*|Reja yangilandi:\s*|Reja:\s*)/i);
  const prefix = prefixMatch ? prefixMatch[0] : '';
  const remaining = prefixMatch ? category.slice(prefixMatch[0].length) : category;
  
  const toothMatch = remaining.match(/\s*\(#\d+\)$/);
  const toothSuffix = toothMatch ? toothMatch[0] : '';
  
  const baseName = toothMatch ? remaining.slice(0, toothMatch.index) : remaining;
  
  const parts = baseName.split(',').map(p => {
    const trimmed = p.trim();
    const cleanWord = trimmed.toLowerCase();
    return CATEGORY_KEYS[cleanWord] ? t(CATEGORY_KEYS[cleanWord]) : getTreatmentTypeLabel(trimmed, language);
  }).filter(Boolean);
  
  let translatedBase = '';
  if (parts.length <= 2) {
    translatedBase = parts.join(', ');
  } else {
    translatedBase = parts.slice(0, 2).join(', ') + ` ${t('payments.moreItems', { count: parts.length - 2 })}`;
  }
  
  return prefix ? `${displayCategoryPrefix(prefix, t)}: ${translatedBase}${toothSuffix}` : translatedBase + toothSuffix;
};

  const extractPaymentProcedures = (payment) => {
  const raw = payment?.service_name || payment?.category || '';
  if (!raw) return [];

  const cleaned = raw
    // i18n-allow: stored category prefixes used to parse saved strings
    .replace(/^(Muddatli to'lov:\s*|Boshlang'ich to'lov:\s*|Reja yangilandi:\s*|Reja:\s*)/i, '')
    .replace(/\s*\(#\d+\)$/i, '')
    .replace(/\r?\n+/g, ', ')
    .replace(/\s+—\s+/g, ', ');

  const items = cleaned
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  return items.length ? items : [cleaned.trim()];
};

const getPaymentMethodLabel = (method) => formatPatientPayMethod(method);

const sanitizeAmountInput = (value) => String(value || '').replace(/[^\d]/g, '');

const formatAmountInput = (value) => {
  const digits = sanitizeAmountInput(value);
  if (!digits) return '';
  return Number(digits).toLocaleString('ru-RU');
};

const parseAmountInput = (value) => Number(sanitizeAmountInput(value)) || 0;

const getLocalDatetimeString = () => {
  const tzoffset = (new Date()).getTimezoneOffset() * 60000;
  return (new Date(Date.now() - tzoffset)).toISOString().slice(0, 16);
};

/**
 * Premium SaaS Mobile Payments
 * Modern financial dashboard with transaction management
 */
export default function MobilePaymentsV2() {
  const { t, language } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isDoctor } = useAuth();
  const [payments, setPayments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(false);
  const loadingTimerRef = useRef(null);
  const hasLoadedInitial = useRef(false);
  const [searchQuery, setSearchQuery] = useRestorableState('searchQuery', '');
  const [filterType, setFilterType] = useRestorableState('filterType', 'all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [formError, setFormError] = useState('');
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [saving, setSaving] = useState(false);
  const [patientBalances, setPatientBalances] = useState({});
  const [patientCurrentTotals, setPatientCurrentTotals] = useState({});
  const [stats, setStats] = useState({ totalRevenue: 0, monthRevenue: 0, todayRevenue: 0 });
  const [balanceSource, setBalanceSource] = useState([]);

  const loadStats = useCallback(async () => {
    try {
      const today = tashkentToday();
      const allPays = isDoctor && user?.id
        ? await base44.entities.Payment.filter({ doctor_id: user.id }, '-date', 2000, 0).catch(() => [])
        : await base44.entities.Payment.list('-date', 2000, 0);
      const filteredStats = (allPays || []).filter(p => {
        if (isDoctor && user?.id && String(p.doctor_id) !== String(user.id)) return false;
        return true;
      });
      const incomePays = filteredStats.filter(p => !p.type || p.type?.toLowerCase() === 'income');

      const totalRevenue = incomePays.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
      const monthRevenue = sumIncomeInMonth(incomePays, today.slice(0, 7));
      const todayRevenue = sumIncomeOnDay(incomePays, today);

      setBalanceSource(filteredStats);
      setStats({ totalRevenue, monthRevenue, todayRevenue });
    } catch (err) {
      console.error('Stats load error:', err);
    }
  }, [isDoctor, user]);

  useEffect(() => {
    if (!payments.length && !balanceSource.length) return;
    let active = true;
    (async () => {
      try {
        const allPlans = await base44.entities.TreatmentPlan.list('-created_date', 500).catch(() => []);
        const { balances, totals } = computePatientBalances(unionPayments(balanceSource, payments), allPlans || []);
        if (active) {
          setPatientBalances(balances);
          setPatientCurrentTotals(totals);
        }
      } catch (err) {
        console.error("Error calculating patient running balances:", err);
      }
    })();
    return () => { active = false; };
  }, [payments, balanceSource]);

  const [selectedPaymentPatientData, setSelectedPaymentPatientData] = useState(null);

  useEffect(() => {
    if (!selectedPayment?.patient_id) {
      setSelectedPaymentPatientData(null);
      return;
    }
    let isMounted = true;
    (async () => {
      try {
        const [allPays, allPlans] = await Promise.all([
          base44.entities.Payment.filter({ patient_id: selectedPayment.patient_id }, 'date', 5000),
          base44.entities.TreatmentPlan.filter({ patient_id: selectedPayment.patient_id }, '-created_date', 100).catch(() => [])
        ]);
        if (!isMounted) return;
        const paysList = allPays || [];
        const plansList = allPlans || [];

        const getPlanOriginalPrice = (plan) => {
          if (!plan) return 0;
          const sSum = (plan.services || []).reduce((acc, item) => {
            if (item.price) return acc + (Number(item.price) || 0);
            if (item.items && Array.isArray(item.items)) {
              return acc + item.items.reduce((iAcc, i) => iAcc + (Number(i.price) || 0), 0);
            }
            return acc;
          }, 0);
          const dAmt = Number(plan.discount_amount) || 0;
          const pTot = Number(plan.total_price) || 0;
          const pct = Number(plan.discount_percent) || 0;
          if (sSum > 0 && sSum >= pTot) return sSum;
          if (dAmt > 0) return pTot + dAmt;
          if (pct > 0 && pTot > 0 && pct < 100) return Math.round(pTot / (1 - pct / 100));
          return pTot || sSum;
        };

        const linkedPlan = plansList.find(pl => (selectedPayment.plan_id && pl.id === selectedPayment.plan_id) || (selectedPayment.notes && selectedPayment.notes.includes(pl.id)));
        const targetPlans = linkedPlan ? [linkedPlan] : plansList;

        let originalPrice = 0;
        let finalPlanTotal = 0;
        let discountAmount = 0;
        let discountPercent = 0;

        if (targetPlans.length > 0) {
          originalPrice = targetPlans.reduce((sum, pl) => sum + getPlanOriginalPrice(pl), 0);
          finalPlanTotal = targetPlans.reduce((sum, pl) => sum + (Number(pl.total_price) || getPlanOriginalPrice(pl)), 0);
          discountAmount = Math.max(0, originalPrice - finalPlanTotal);
          if (discountAmount === 0) {
            discountAmount = targetPlans.reduce((sum, pl) => sum + (Number(pl.discount_amount) || 0), 0);
            if (discountAmount > 0) originalPrice = finalPlanTotal + discountAmount;
          }
          discountPercent = originalPrice > 0 ? Math.round((discountAmount / originalPrice) * 100) : (targetPlans[0]?.discount_percent || 0);
        } else {
          const totalDebts = paysList.filter(pay => pay.type?.toLowerCase() === 'debt').reduce((s, pay) => s + (Number(pay.amount) || 0), 0);
          const totalDiscountPayments = paysList.filter(pay => pay.type?.toLowerCase() === 'discount').reduce((s, pay) => s + Math.abs(Number(pay.amount) || 0), 0);
          originalPrice = totalDebts > 0 ? totalDebts + totalDiscountPayments : (Number(selectedPayment.amount) || 0);
          discountAmount = totalDiscountPayments;
          finalPlanTotal = Math.max(0, originalPrice - discountAmount);
          discountPercent = originalPrice > 0 ? Math.round((discountAmount / originalPrice) * 100) : 0;
        }

        const figures = paymentDetailFigures(unionPayments(paysList, [selectedPayment]), plansList, selectedPayment.patient_id);
        setSelectedPaymentPatientData({
          ready: true,
          total: figures.total,
          totalPaid: figures.paid,
          currentDebt: figures.debt,
          originalPrice: figures.total || originalPrice,
          finalPlanTotal: figures.total || finalPlanTotal,
          totalDiscount: discountAmount,
          discountPercent,
        });
      } catch (err) {
        console.error('Error loading mobile payment patient data:', err);
      }
    })();
    return () => { isMounted = false; };
  }, [selectedPayment]);

  const [patientPlans, setPatientPlans] = useState([]);
  const [patientAllPlans, setPatientAllPlans] = useState([]);
  const [patientPayments, setPatientPayments] = useState([]);
  const [patientLedgerReady, setPatientLedgerReady] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [selectedPlanServiceIds, setSelectedPlanServiceIds] = useState([]);
  const [payMode, setPayMode] = useState('services');
  const [paySelKeys, setPaySelKeys] = useState([]);
  const [patientServices, setPatientServices] = useState([]);
  const [selectedPlanForInvoice, setSelectedPlanForInvoice] = useState(null);
  const [showPlanInvoiceModal, setShowPlanInvoiceModal] = useState(false);
  
  // Automatically open modal if requested in navigation state
  // Open the pay sheet when navigated here with openAddModal (e.g. from Bosh sahifa).
  // The page can mount more than once right after navigation, so a request stays
  // valid for a few seconds (per location.key, in sessionStorage); later reloads of
  // the same history entry do not reopen it. We no longer navigate() to clear the
  // state, which remounted the page and closed the sheet.
  const openRequestKey = location.state?.openAddModal ? `payments-open-consumed:${location.key}` : null;
  useEffect(() => {
    if (!openRequestKey) return;
    try {
      const seen = Number(sessionStorage.getItem(openRequestKey) || 0);
      if (seen && Date.now() - seen > 4000) return;
      if (!seen) sessionStorage.setItem(openRequestKey, String(Date.now()));
    } catch { /* ignore */ }
    setShowAddModal(true);
  }, [openRequestKey]);
  const closeAddModal = () => {
    if (openRequestKey) { try { sessionStorage.setItem(openRequestKey, '1'); } catch { /* ignore */ } }
    setShowAddModal(false);
  };

  // Handle modal opening, reset, and prefill
  useEffect(() => {
    if (showAddModal) {
      toast.dismiss('implant-incomplete-notification');
      setFormError('');
      const prefillPatient = location.state?.prefillPatient || '';
      const prefillAmount = location.state?.prefillAmount || '';
      const prefillCategory = location.state?.prefillCategory || 'Treatment';
      const prefillDoctor = location.state?.prefillDoctor || '';
      const prefillNotes = location.state?.prefillNotes || '';

      setFormData({
        patient_id: prefillPatient,
        doctor_id: prefillDoctor,
        type: 'Income',
        amount: prefillAmount,
        method: 'Cash',
        category: prefillCategory,
        date: getLocalDatetimeString(),
        notes: prefillNotes,
        receipt_url: ''
      });
      setPayMode('services');
      setPaySelKeys([]);
      setSelectedPlanId('');
      setSelectedPlanServiceIds([]);
      setPatientPlans([]);
      setPatientAllPlans([]);
      setPatientServices([]);
      setPatientPayments([]);
      setPatientLedgerReady(false);

    }
  }, [showAddModal]);

  // Form state
  const [formData, setFormData] = useState({
    patient_id: '',
    doctor_id: '',
    type: 'Income',
    amount: '',
    method: 'Cash',
    category: 'Treatment',
    date: getLocalDatetimeString(),
    notes: '',
    receipt_url: ''
  });
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState(null);
  const receiptFileInputRef = useRef(null);

  const loadData = useCallback(async () => {
    try {
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);
      if (!hasLoadedInitial.current) {
        loadingTimerRef.current = setTimeout(() => {
          setLoading(true);
        }, 150);
      }
      const filter = isDoctor ? { doctor_id: user.id } : {};
      const [pays, pats, allUsers] = await Promise.all([
        base44.entities.Payment.filter(filter, '-date', 500),
        base44.entities.Patient.list('-created_date', 50),
        base44.entities.User.list('name', 100).catch(() => base44.entities.User.filter({ role: 'doctor' }, 'name', 50)),
        loadStats()
      ]);
      const docs = (allUsers || []).filter(u => u.role?.toLowerCase() === 'doctor' || u.role?.toLowerCase() === 'admin');
      setPayments([...(pays || [])].sort((a, b) => paymentDayKey(b).localeCompare(paymentDayKey(a)) || String(b.created_date || '').localeCompare(String(a.created_date || ''))));
      setPatients(pats);
      setDoctors(docs.length > 0 ? docs : (allUsers || []));
      hasLoadedInitial.current = true;
    } catch (error) {
      console.error('Failed to load payments:', error);
    } finally {
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current);
      setLoading(false);
    }
  }, [isDoctor, user, loadStats]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Filter payments
  const listedPayments = payments.filter(p => {
    const type = String(p.type || 'Income').toLowerCase();
    // Desktop only allows income, expense, and refund in displayPayments
    return type === 'income' || type === 'expense' || type === 'refund';
  });

  const filteredPayments = listedPayments.filter(p => {
    const matchesSearch = paymentMatchesSearch(p, searchQuery);
    if (!matchesSearch) return false;
    if (filterType === 'paid') return paymentDebtValue(p, patientBalances, patients) <= 0;
    if (filterType === 'hasDebt') return paymentDebtValue(p, patientBalances, patients) > 0;
    if (filterType === 'today') return paymentDayKey(p) === tashkentToday();
    if (filterType === 'Income') return p.type === 'Income';
    return true;
  });

  const selectedPatient = useMemo(
    () => patients.find((patient) => patient.id === formData.patient_id) || null,
    [patients, formData.patient_id]
  );

  const selectedPatientDebt = useMemo(() => {
    if (!formData.patient_id || !patientLedgerReady) return 0;
    return ledgerForPatient(patientPayments, patientAllPlans, formData.patient_id).debt;
  }, [formData.patient_id, patientPayments, patientAllPlans, patientLedgerReady]);

  const isIncomeBlockedForPatient = formData.type === 'Income' && patientLedgerReady && !!formData.patient_id && selectedPatientDebt <= 0;

  // Type configurations
  const typeConfig = {
    'Income': { 
      bg: 'bg-emerald-50', 
      border: 'border-emerald-200',
      text: 'text-emerald-700',
      icon: ArrowUpRight,
      label: t('payments.types.Income'),
      color: '#10b981'
    },
    'Expense': { 
      bg: 'bg-slate-100', 
      border: 'border-slate-200',
      text: 'text-slate-700',
      icon: ArrowDownRight,
      label: t('payments.types.Expense'),
      color: '#64748b'
    },
    'Debt': { 
      bg: 'bg-rose-50', 
      border: 'border-rose-200',
      text: 'text-rose-700',
      icon: ArrowDownRight,
      label: t('payments.types.Debt'),
      color: '#f43f5e'
    },
    'Refund': { 
      bg: 'bg-amber-50', 
      border: 'border-amber-200',
      text: 'text-amber-700',
      icon: ArrowDownRight,
      label: t('payments.types.Refund'),
      color: '#f59e0b'
    },
    'Discount': { 
      bg: 'bg-teal-50', 
      border: 'border-teal-200',
      text: 'text-teal-700',
      icon: TrendingDown,
      label: t('status.Discount'),
      color: '#a855f7'
    }
  };

  const getTypeStyle = (type) => typeConfig[type] || typeConfig['Income'];

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '';
    const text = formatClinicDateTime(dateStr);
    return text === '—' ? '' : text.replace(' ', ' • ');
  };

  // Fetch patient plans, payments and services when patient changes
  useEffect(() => {
    if (formData.patient_id && (formData.type === 'Income' || formData.type === 'Debt')) {
      setPatientLedgerReady(false);
      const fetchPlansAndServices = async () => {
        try {
          const [plans, patientPays] = await Promise.all([
            base44.entities.TreatmentPlan.filter({ patient_id: formData.patient_id }, '-created_date', 50),
            base44.entities.Payment.filter({ patient_id: formData.patient_id }, '-date', 500)
          ]);
          
          setPatientAllPlans(plans || []);
          setPatientPlans((plans || []).filter(p => (p.paid_amount || 0) < p.total_price));
          setPatientPayments(patientPays || []);
          setPatientLedgerReady(true);
          
          const unpaidServices = [];
          (plans || []).forEach(plan => {
            (plan.services || []).forEach(svc => {
              if (svc.payment_status !== 'paid') {
                unpaidServices.push({
                  id: `${plan.id}_${svc.service_id || svc.service_name}`,
                  service_name: svc.service_name || svc.name || '—',
                  price: svc.price || 0,
                  plan_id: plan.id,
                  plan_name: plan.name,
                  tooth_number: plan.tooth_number || '',
                });
              }
            });
          });
          setPatientServices(unpaidServices);

          const incomes = (patientPays || []).filter(p => p.type?.toLowerCase() === 'income').reduce((s, p) => s + (Number(p.amount) || 0), 0);
          const debts = (patientPays || []).filter(p => p.type?.toLowerCase() === 'debt').reduce((s, p) => s + (Number(p.amount) || 0), 0);
          const refunds = (patientPays || []).filter(p => p.type?.toLowerCase() === 'refund').reduce((s, p) => s + (Number(p.amount) || 0), 0);
          const discounts = (patientPays || []).filter(p => p.type?.toLowerCase() === 'discount').reduce((s, p) => s + Math.abs(Number(p.amount) || 0), 0);
          const plansPrice = (plans || []).reduce((sum, plan) => sum + (Number(plan.total_price) || 0), 0);
          let openedDebt = 0;
          if (debts > 0) {
            const net = incomes + discounts - debts - refunds;
            openedDebt = net < 0 ? Math.abs(net) : 0;
          } else if ((plans || []).length > 0) {
            const net = incomes + discounts - plansPrice;
            openedDebt = net < 0 ? Math.abs(net) : 0;
          } else {
            const net = incomes - refunds;
            openedDebt = net < 0 ? Math.abs(net) : 0;
          }
          if (false && openedDebt > 0) { // audit: never prefill the whole debt
            setFormData(prev => {
              if (String(prev.patient_id) !== String(formData.patient_id)) return prev;
              if (selectedPlanId) return prev;
              if (prev.amount !== '' && prev.amount != null && Number(prev.amount) !== 0) return prev;
              return { ...prev, amount: String(Math.round(openedDebt)) };
            });
          }

          // Shifokorni avtomatik biriktirish (agar tanlanmagan bo'lsa yoki noto'g'ri bo'lsa)
          const currentPat = patients.find(p => p.id === formData.patient_id);
          const autoDocId = resolveDoctorId(currentPat, plans, doctors, user, isDoctor);
          if (autoDocId) {
            setFormData(prev => {
              const currentIsValid = prev.doctor_id && doctors.some(d => String(d.id) === String(prev.doctor_id));
              if (!prev.doctor_id || !currentIsValid) {
                return { ...prev, doctor_id: autoDocId };
              }
              return prev;
            });
          }
        } catch (error) {
          console.error('Error fetching patient plans & services:', error);
          setPatientServices([]);
        }
      };
      fetchPlansAndServices();
    } else {
      setPatientPlans([]);
      setPatientAllPlans([]);
      setPatientServices([]);
      setPatientPayments([]);
      setPatientLedgerReady(false);
      setSelectedPlanId('');
    }
  }, [formData.patient_id, formData.type, doctors, isDoctor, patients, user]);

  const handlePlanSelect = (planId) => {
    setSelectedPlanId(planId);
    const plan = patientPlans.find(p => p.id === planId);
    if (plan) {
      const serviceIds = (plan.services || [])
        .map((s, i) => s.payment_status !== 'paid' ? i : -1)
        .filter(i => i !== -1);
      setSelectedPlanServiceIds(serviceIds);
      
      if (!patientLedgerReady) return;
      const row = getPlanPayRows(patientAllPlans, patientPayments).find((item) => String(item.plan.id) === String(plan.id));
      const remainingAmount = row ? row.remaining : 0;
      
      // Build category from plan name + tooth
      const planCategory = plan.tooth_number
        ? `${plan.name} (#${plan.tooth_number})`
        : plan.name;
      const planDocId = resolveDoctorId(null, [plan], doctors, user, isDoctor);
      setFormData(prev => ({
        ...prev,
        amount: String(Math.round(remainingAmount)),
        category: planCategory,
        notes: t('payments.planSelect') + `: ${plan.name}`,
        doctor_id: planDocId || prev.doctor_id || ''
      }));
    } else {
      setSelectedPlanServiceIds([]);
      setFormData(prev => ({
        ...prev,
        amount: selectedPatientDebt > 0 ? String(selectedPatientDebt) : '',
        category: 'Treatment',
        notes: '',
      }));
    }
  };

  const togglePlanService = (idx) => {
    const plan = patientPlans.find(p => p.id === selectedPlanId);
    if (!plan) return;

    let newIds;
    if (selectedPlanServiceIds.includes(idx)) {
      newIds = selectedPlanServiceIds.filter(id => id !== idx);
    } else {
      newIds = [...selectedPlanServiceIds, idx];
    }
    setSelectedPlanServiceIds(newIds);
    
    // Recalculate amount
    const total = newIds.reduce((sum, i) => sum + (plan.services[i].price || 0), 0);
    const selectedNames = newIds.map(i => plan.services[i].service_name).join(', ');
    
    // Category = selected service names + tooth
    const serviceCategory = plan.tooth_number
      ? `${selectedNames} (#${plan.tooth_number})`
      : selectedNames || plan.name;
    setFormData(prev => ({
      ...prev,
      amount: String(Math.round(total)),
      category: serviceCategory,
      notes: `${t('payments.planSelect')} (${plan.name}): ${selectedNames}`
    }));
  };

  const doctorsById = useMemo(() => Object.fromEntries((doctors || []).map(d => [d.id, d])), [doctors]);

  // Services mode: amount = sum of selected open services. Explicit service marking
  // (payment_status) only within one plan, as before; across plans the payment is
  // distributed by allocateInvoicePayment.
  const applyServiceSelection = (keys, rows) => {
    setPaySelKeys(keys);
    setFormError('');
    const picked = rows.filter(r => keys.includes(r.key));
    const total = picked.reduce((s, r) => s + r.amount, 0);
    const planIds = [...new Set(picked.map(r => r.planId))];
    const onePlan = planIds.length === 1 ? patientAllPlans.find(p => p.id === planIds[0]) : null;
    setSelectedPlanId(onePlan ? onePlan.id : '');
    setSelectedPlanServiceIds(onePlan ? picked.map(r => r.idx) : []);
    const names = picked.map(r => r.name).join(', ');
    setFormData(prev => ({
      ...prev,
      amount: total > 0 ? String(Math.round(total)) : '',
      category: picked.length ? (onePlan?.tooth_number ? `${names} (#${onePlan.tooth_number})` : names) : 'Treatment',
      notes: picked.length ? `${t('payments.planSelect')}${onePlan ? ` (${onePlan.name})` : ''}: ${names}` : '',
      doctor_id: onePlan ? (resolveDoctorId(null, [onePlan], doctors, user, isDoctor) || prev.doctor_id || '') : prev.doctor_id,
    }));
  };

  // Handle add payment
  const handleAddPayment = async () => {
    const parsedAmount = parseAmountInput(formData.amount);

    if (!parsedAmount || parsedAmount <= 0) {
      setFormError(t('payments.formErrorAmount'));
      return;
    }

    setSaving(true);
    try {
      const patient = patients.find(p => p.id === formData.patient_id);
      
      let newDebt = 0;
      let newPaid = 0;
      let currentDebt = 0;

      if (formData.patient_id) {
        // Fetch all plans and payments to calculate actual remaining debt
        const [plans, patientPays] = await Promise.all([
          base44.entities.TreatmentPlan.filter({ patient_id: formData.patient_id }, '-created_date', 50),
          base44.entities.Payment.filter({ patient_id: formData.patient_id }, '-date', 500)
        ]);

        const totalIncomes = (patientPays || [])
          .filter(p => p.type?.toLowerCase() === 'income')
          .reduce((s, p) => s + (Number(p.amount) || 0), 0);

        const totalDebts = (patientPays || [])
          .filter(p => p.type?.toLowerCase() === 'debt')
          .reduce((s, p) => s + (Number(p.amount) || 0), 0);

        const totalRefunds = (patientPays || [])
          .filter(p => p.type?.toLowerCase() === 'refund')
          .reduce((s, p) => s + (Number(p.amount) || 0), 0);

        // Plan-linked discount rows (wizard "Avtomatik chegirma") are already inside that plan's Debt row.
        const totalDiscounts = (patientPays || [])
          .filter(p => p.type?.toLowerCase() === 'discount' && !isLinkedPlanInternal(p, 'discount'))
          .reduce((s, p) => s + Math.abs(Number(p.amount) || 0), 0);

        if (totalDebts > 0) {
          const net = totalIncomes + totalDiscounts - totalDebts - totalRefunds;
          currentDebt = net < 0 ? Math.abs(net) : 0;
        } else if ((plans || []).length > 0) {
          const totalPlansPrice = (plans || []).reduce((sum, plan) => sum + (Number(plan.total_price) || 0), 0);
          const net = totalIncomes + totalDiscounts - totalPlansPrice;
          currentDebt = net < 0 ? Math.abs(net) : 0;
        } else {
          const net = totalIncomes - totalRefunds;
          currentDebt = net < 0 ? Math.abs(net) : 0;
        }

        if (formData.type === 'Income' && currentDebt > 0 && parsedAmount > currentDebt) {
          setFormError(t('payments.formErrorOverDebt', { amount: currentDebt.toLocaleString() }));
          return;
        }

        // Calculate new paid/debt values for patient update
        const patientFilterRes = await base44.entities.Patient.filter({ id: formData.patient_id });
        const ptRecord = patientFilterRes?.[0] || null;
        const dbPaid = ptRecord ? (Number(ptRecord.total_paid) || 0) : 0;
        
        const payType = (formData.type || 'Income').toLowerCase();
        if (payType === 'income') {
          newPaid = dbPaid + parsedAmount;
          newDebt = Math.max(0, currentDebt - parsedAmount);
        } else if (payType === 'debt') {
          newDebt = currentDebt + parsedAmount;
          newPaid = dbPaid;
        } else if (payType === 'discount') {
          newDebt = Math.max(0, currentDebt - parsedAmount);
          newPaid = dbPaid;
        } else if (payType === 'refund') {
          newDebt = currentDebt + parsedAmount;
          newPaid = Math.max(0, dbPaid - parsedAmount);
        }
      }

      const selectedDocId = isDoctor ? user.id : (formData.doctor_id || patient?.main_treatment_provider || null);
      const selectedDoc = doctors.find(d => d.id === selectedDocId);
      
      await base44.entities.Payment.create({
        patient_id: formData.patient_id || null,
        patient_name: patient?.full_name || '',
        doctor_id: selectedDocId || null,
        commission_rate: selectedDoc && commissionRateSpecified(selectedDoc) ? commissionRateOf(null, selectedDoc) : null,
        type: formData.type,
        amount: parsedAmount,
        method: formData.method,
        category: formData.category,
        date: formData.date,
        notes: formData.notes,
        receipt_url: formData.receipt_url || null,
        debt_amount: formData.patient_id ? newDebt : null
      }, { silent: true });

      if ((formData.type || 'Income').toLowerCase() === 'income' && formData.patient_id && formData.patient_id !== 'patient-y2ii8ynf2') {
        try {
          const plans = patientAllPlans.length
            ? patientAllPlans
            : await base44.entities.TreatmentPlan.filter({ patient_id: formData.patient_id }, 'created_date', 50);
          const slices = allocateInvoicePayment(plans, parsedAmount, selectedPlanId || '');
          for (const slice of slices) {
            const plan = (plans || []).find(p => p.id === slice.id);
            const patch = { paid_amount: slice.paid_amount };
            if (plan && plan.id === selectedPlanId && selectedPlanServiceIds.length) {
              const newServices = JSON.parse(JSON.stringify(plan.services || []));
              selectedPlanServiceIds.forEach(idx => {
                if (newServices[idx]) newServices[idx].payment_status = 'paid';
              });
              patch.services = newServices;
            }
            await base44.entities.TreatmentPlan.update(slice.id, patch, { silent: true });
          }
        } catch (planErr) {
          console.error("Failed to automatically distribute payment to plans:", planErr);
          toast.warning(t('payments.planUpdateFailed'));
        }
      }

      // Update patient stats in DB
      if (formData.patient_id && formData.patient_id !== 'patient-y2ii8ynf2') {
        try {
          await base44.entities.Patient.update(formData.patient_id, {
            total_paid: newPaid,
            total_debt: newDebt
          }, { silent: true });
        } catch (balanceErr) {
          console.error('Patient balance update error:', balanceErr);
          toast.warning(t('payments.balanceUpdateFailed'));
        }

        // Update local patients state
        setPatients(prev => prev.map(pt =>
          pt.id === formData.patient_id
            ? { ...pt, total_paid: newPaid, total_debt: newDebt }
            : pt
        ));
      }

      closeAddModal();
      setFormData({
        patient_id: '',
        doctor_id: '',
        type: 'Income',
        amount: '',
        method: 'Cash',
        category: 'Treatment',
        date: getLocalDatetimeString(),
        notes: ''
      });
      setSelectedPlanId('');
      setSelectedPlanServiceIds([]);
      setPatientPlans([]);
      setPatientServices([]);
      toast.success(t('common.success'));
      loadData();
    } catch (error) {
      console.error('Failed to add payment:', error);
      const saveError = userFacingWriteError(error, t('common.saveFailedRetry'));
      setFormError(saveError);
      toast.error(saveError);
    } finally {
      setSaving(false);
    }
  };

  const paymentWhenLabel = (payment) => {
    const stamp = paymentStamp(payment);
    if (!stamp.date || stamp.date === '—') return '';
    return stamp.time ? `${stamp.date} • ${stamp.time}` : stamp.date;
  };

  const paymentServiceLine = (payment) => {
    const c = payment.category || payment.service_name || '';
    const cleaned = c.includes(' — ') ? c.split(' — ').slice(1).join(' — ') : c;
    const generic = ['treatment', 'income', 'expense', 'debt', 'discount', 'refund', ''];
    const raw = generic.includes(cleaned.toLowerCase())
      ? (noteForDisplay(payment.notes) || cleaned)
      : formatCategory(cleaned, t, language);
    const name = !raw || raw === '—' ? t('payments.serviceMissing') : raw;
    return t('payments.serviceWithCount', { name, count: paymentServiceCount(payment) });
  };

  // Payment Card (compact)
  const PaymentCard = ({ payment }) => {
    const debtVal = paymentDebtValue(payment, patientBalances, patients);
    return (
      <PaymentListCard
        name={payment.patient_name || '—'}
        service={paymentServiceLine(payment)}
        when={paymentWhenLabel(payment)}
        amount={payment.amount || 0}
        debt={debtVal}
        paidLabel={t('payments.statusPaid')}
        debtorLabel={t('payments.statusDebtor')}
        onOpen={() => setSelectedPayment(payment)}
      />
    );
  };

  // Skeleton
  const SkeletonCard = () => (
    <div className="bg-white rounded-2xl p-5 mb-3 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-2xl bg-slate-200 animate-pulse flex-shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="w-32 h-5 bg-slate-200 rounded animate-pulse" />
          <div className="w-20 h-4 bg-slate-200 rounded animate-pulse" />
        </div>
        <div className="w-24 h-6 bg-slate-200 rounded animate-pulse" />
      </div>
    </div>
  );

  return (
    <PullToRefresh onRefresh={loadData}>
      <div className="min-h-screen bg-[#F4F7F9] pt-2">
        <div className="payments-board px-4 pt-2" style={{ paddingBottom: 'calc(148px + env(safe-area-inset-bottom, 0px))' }}>
          <PaymentsHero title={t('payments.title')} subtitle={t('payments.heroSubtitle')} />
          <PaymentsKpiRow
            total={(stats.totalRevenue || 0) + clinicLedgerKpis(patientCurrentTotals).debt}
            paid={stats.totalRevenue || 0}
            debt={clinicLedgerKpis(patientCurrentTotals).debt}
            labels={{
              total: t('payments.kpiTotal'),
              paid: t('payments.kpiPaid'),
              debt: t('payments.kpiDebt'),
            }}
          />
          <PaymentsSearchRow
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={t('payments.searchPatientOrPay')}
            action={(
              <HeaderAction
                className="payments-add-btn"
                label={t('payments.addShort')}
                ariaLabel={t('payments.addPayment')}
                onClick={() => setShowAddModal(true)}
              />
            )}
          />
          <PaymentsFilterPills
            activeId={filterType}
            onChange={setFilterType}
            items={[
              { id: 'all', label: `${t('common.all')} (${listedPayments.length})` },
              { id: 'paid', label: t('payments.filterPaid') },
              { id: 'hasDebt', label: t('payments.filterDebtors') },
              { id: 'today', label: t('appointments.today'), icon: 'calendar' },
            ]}
          />
          {loading ? (
            <>
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </>
          ) : filteredPayments.length > 0 ? (
            <div className="payments-list">
              {filteredPayments.map((payment) => (
                <PaymentCard key={payment.id} payment={payment} />
              ))}
            </div>
          ) : (
            <PaymentsEmpty title={t('payments.noPayments')} hint={t('common.noData')} />
          )}
          {filteredPayments.length > 0 && (
            <PaymentsFooter
              countLabel={t('payments.footerCount', { count: filteredPayments.length })}
              lastLabel={(() => {
                const date = lastPaymentDateLabel(filteredPayments, paymentStamp);
                return date ? t('payments.lastPayment', { date }) : '';
              })()}
              total={filteredPayments.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)}
            />
          )}
        </div>

        {/* Add Payment — mobile "To'lov qilish" screen */}
        <MobilePayView
          open={showAddModal}
          onClose={closeAddModal}
          patient={selectedPatient}
          patientPicker={(
            <div className="space-y-2 relative z-50">
              <Label className="text-[12px] font-semibold text-slate-500">{t('payments.patient')}</Label>
              <PatientSelect
                patients={patients}
                value={formData.patient_id}
                initialName={location.state?.prefillPatientName || ''}
                onChange={(id, pat) => {
                  if (!id) {
                    setFormData(prev => ({ ...prev, patient_id: '', doctor_id: isDoctor ? user?.id : '' }));
                    setSelectedPlanId(''); setSelectedPlanServiceIds([]); setPaySelKeys([]);
                    return;
                  }
                  const p = pat || patients.find(x => x.id === id);
                  if (p && !patients.some(x => x.id === p.id)) setPatients(prev => [p, ...prev]);
                  const assignedDocId = resolveDoctorId(p, patientPlans, doctors, user, isDoctor);
                  setFormData(prev => ({ ...prev, patient_id: id, doctor_id: assignedDocId || prev.doctor_id || '' }));
                  setSelectedPlanId(''); setSelectedPlanServiceIds([]); setPaySelKeys([]);
                }}
                inputClassName="h-12 rounded-2xl border-slate-200 bg-slate-50 font-semibold text-sm"
              />
            </div>
          )}
          plansCount={patientAllPlans.length}
          onOpenProfile={() => { setShowAddModal(false); navigate(`/patients/${formData.patient_id}`); }}
          onOpenPlans={() => { setShowAddModal(false); navigate(`/patients/${formData.patient_id}?tab=plan`); }}
          onOpenCard={() => { setShowAddModal(false); navigate(`/patients/${formData.patient_id}`); }}
          onOpenHistory={() => { setShowAddModal(false); navigate(`/patients/${formData.patient_id}?tab=tarix`); }}
          mode={payMode}
          onModeChange={(m) => {
            setPayMode(m); setPaySelKeys([]); setSelectedPlanServiceIds([]); setSelectedPlanId('');
            setFormError('');
            setFormData(prev => ({ ...prev, amount: '', category: 'Treatment', notes: '' }));
          }}
          plans={patientAllPlans}
          payments={patientLedgerReady ? patientPayments : undefined}
          doctorsById={doctorsById}
          selectedKeys={paySelKeys}
          onToggleService={(row, rows) => applyServiceSelection(
            paySelKeys.includes(row.key) ? paySelKeys.filter(k => k !== row.key) : [...paySelKeys, row.key], rows)}
          onToggleAll={(rows) => applyServiceSelection(paySelKeys.length === rows.length ? [] : rows.map(r => r.key), rows)}
          selectedPlanId={selectedPlanId}
          onSelectPlan={(planId) => {
            setSelectedPlanId(planId);
            setSelectedPlanServiceIds([]);
            const plan = patientAllPlans.find(p => p.id === planId);
            setFormData(prev => ({
              ...prev,
              category: plan ? (plan.tooth_number ? `${plan.name} (#${plan.tooth_number})` : plan.name) : 'Treatment',
              notes: plan ? t('payments.planSelect') + `: ${plan.name}` : '',
              doctor_id: plan ? (resolveDoctorId(null, [plan], doctors, user, isDoctor) || prev.doctor_id || '') : prev.doctor_id,
            }));
          }}
          onOpenPlanDetail={() => {
            const plan = patientAllPlans.find(p => p.id === selectedPlanId) || patientPlans[0] || patientAllPlans[0];
            if (plan) { setSelectedPlanForInvoice(plan); setShowPlanInvoiceModal(true); }
          }}
          amount={formData.amount}
          onAmountChange={(v) => { setFormError(''); setFormData(prev => ({ ...prev, amount: v })); }}
          debt={selectedPatientDebt}
          method={formData.method}
          onMethodChange={(m) => setFormData(prev => ({ ...prev, method: m }))}
          receiptUrl={formData.receipt_url}
          receiptUploading={uploadingReceipt}
          onReceiptClear={() => setFormData(prev => ({ ...prev, receipt_url: '' }))}
          onReceiptPick={async (file) => {
            const validation = validateImage(file, { maxSizeMB: 10 });
            if (!validation.valid) { toast.error(validation.error); return; }
            try {
              setUploadingReceipt(true);
              const compressed = await compressImage(file, { maxWidth: 1200, maxHeight: 1600, quality: 0.8 });
              setFormData(prev => ({ ...prev, receipt_url: compressed }));
              toast.success(t('payments.receiptUploaded'));
            } catch (err) {
              console.error('Receipt upload error:', err);
              toast.error(t('payments.receiptUploadError'));
            } finally { setUploadingReceipt(false); }
          }}
          error={formError || (isIncomeBlockedForPatient ? t('payments.noActiveDebt') : '')}
          onDismissError={formError ? () => setFormError('') : undefined}
          extra={(
            <details className="mt-3 rounded-[20px] bg-white border border-slate-200 shadow-sm group" data-testid="mobile-pay-extra">
              <summary className="list-none cursor-pointer px-4 h-12 flex items-center justify-between text-[14px] font-semibold text-slate-700">
                {t('payments.extraFields')}
                <span className="text-slate-400 group-open:rotate-180 transition-transform">⌄</span>
              </summary>
              <div className="px-4 pb-4 space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-[12px] font-semibold text-slate-500">{t('payments.doctor')}</Label>
                  <Select
                    disabled={isDoctor}
                    value={isDoctor ? String(user?.id || '') : (doctors.some(d => String(d.id) === String(formData.doctor_id)) ? String(formData.doctor_id) : '')}
                    onValueChange={(v) => setFormData(prev => ({ ...prev, doctor_id: v }))}
                  >
                    <SelectTrigger className="h-12 rounded-2xl border-slate-200 bg-slate-50 font-semibold"><SelectValue placeholder={formData.doctor_id && doctors.length === 0 ? t('common.loading') : t('payments.doctor')} /></SelectTrigger>
                    <SelectContent className="rounded-2xl border-slate-100 z-[200]">
                      {isDoctor ? (
                        <SelectItem value={String(user?.id)}>{user?.name}</SelectItem>
                      ) : (
                        <>
                          {doctors.map(d => <SelectItem key={d.id} value={String(d.id)}>{d.name || d.full_name}</SelectItem>)}
                        </>
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px] font-semibold text-slate-500">{t('payments.date')}</Label>
                  <ClinicDateTimeField value={formData.date} onChange={(e) => setFormData(prev => ({ ...prev, date: e.target.value }))} className="h-12 rounded-2xl border-slate-200 bg-slate-50 font-semibold" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px] font-semibold text-slate-500">{t('payments.notes')}</Label>
                  <Input placeholder={t('payments.notes') + '...'} value={formData.notes} onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))} className="h-12 rounded-2xl border-slate-200 bg-slate-50 text-sm" />
                </div>
              </div>
            </details>
          )}
          saving={saving}
          onSubmit={handleAddPayment}
          disabled={
            isIncomeBlockedForPatient ||
            parseAmountInput(formData.amount) <= 0 ||
            !formData.patient_id ||
            parseAmountInput(formData.amount) > selectedPatientDebt
          }
        />

        {/* Standalone TreatmentPlanInvoice Modal */}
        {selectedPlanForInvoice && (
          <TreatmentPlanInvoice 
            open={showPlanInvoiceModal} 
onClose={() => { setShowPlanInvoiceModal(false); setSelectedPlanForInvoice(null); }} 
            plan={selectedPlanForInvoice} 
          />
        )}

        <Dialog open={!!selectedPayment} onOpenChange={(open) => !open && setSelectedPayment(null)}>
          <DialogContent className="w-full max-w-[calc(100vw-24px)] rounded-3xl p-0 overflow-x-hidden border-none shadow-2xl [&>button]:hidden">
            <DialogHeader className="sr-only">
              <DialogTitle>{t('payments.details')}</DialogTitle>
              <DialogDescription>{t('payments.detailsHint')}</DialogDescription>
            </DialogHeader>
            {selectedPayment && (() => {
              const sp = selectedPayment;
              const pat = patients.find(pt => pt.id === sp.patient_id);
              const named = namesFromPayment(sp, { patients, doctors });
              const doc = doctors.find(d => d.id === sp.doctor_id) || (named.doctorName ? { name: named.doctorName } : null);
              const procedures = extractPaymentProcedures(sp);
              const typeStyle = getTypeStyle(sp.type);
              const TypeIcon = typeStyle.icon;
              const rawAmt = Number(sp.amount || 0);

              const paidStamp = paymentStamp(sp);
              const paidWhen = paidStamp.time ? `${paidStamp.date}, ${paidStamp.time}` : paidStamp.date;

              const gradientMap = {
                Income:   'from-emerald-500 to-teal-600',
                Debt:     'from-rose-500 to-pink-600',
                Expense:  'from-slate-600 to-slate-800',
                Discount: 'from-[#1499AD] to-[#0E7A8A]',
                Refund:   'from-amber-500 to-orange-600',
              };
              const grad = gradientMap[sp.type] || gradientMap.Income;

              return (
                <div>
                  {/* GRADIENT HEADER */}
                  <div className={`bg-gradient-to-br ${grad} px-5 pt-5 pb-7 relative`}>
                    <button
                      onClick={() => setSelectedPayment(null)}
                      className="absolute right-4 top-4 w-8 h-8 rounded-full bg-white/20 flex items-center justify-center hover:bg-white/30 active:scale-95 transition-all"
                    >
                      <X className="w-4 h-4 text-white" />
                    </button>
                    <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center mb-3">
                      <TypeIcon className="w-6 h-6 text-white" />
                    </div>
                    <p className="text-[10px] font-black text-white/60 uppercase tracking-[0.25em] mb-0.5">{t('payments.amount')}</p>
                    <h2 className="text-3xl font-[900] text-white tracking-tight">
                      {formatCurrency(rawAmt)}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 mt-2.5">
                      <span className="bg-white/20 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                        {typeStyle.label}
                      </span>
                      <span className="bg-white/20 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                        {getPaymentMethodLabel(sp.method)}
                      </span>
                    </div>
                  </div>

                  {/* BODY */}
                  <div className="bg-white px-4 py-4 space-y-3 max-h-[55vh] overflow-y-auto">

                    {/* Bemor + Shifokor */}
                    <div className="rounded-2xl border border-slate-100 overflow-hidden">
                      <div className="px-4 py-2 bg-slate-50 border-b border-slate-100">
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{t('payments.patientAndDoctor')}</p>
                      </div>
                      <div className="divide-y divide-slate-50">
                        <div className="flex items-center justify-between px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
                              <User className="w-3.5 h-3.5 text-blue-600" />
                            </div>
                            <span className="text-[11px] text-slate-500 font-semibold">{t('appointments.patient')}</span>
                          </div>
                          <div className="text-right">
                            <p className="text-[13px] font-black text-slate-900 break-words">{named.patientName || pat?.full_name || '—'}</p>
                            {pat?.phone && <p className="text-[10px] text-slate-400 font-medium mt-0.5">📞 {pat.phone}</p>}
                          </div>
                        </div>
                        {doc && (
                          <div className="flex items-center justify-between px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-teal-50 flex items-center justify-center shrink-0">
                                <Stethoscope className="w-3.5 h-3.5 text-[#1499AD]" />
                              </div>
                              <span className="text-[11px] text-slate-500 font-semibold">{t('common.doctor')}</span>
                            </div>
                            <p className="text-[13px] font-black text-slate-900">{doc.name || doc.full_name || '—'}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 4 Financial Cards: Reja (asl narxi), {t('payments.discountApplied')}, Chegirmali jami summa, Qolgan qarz */}
                    {(() => {
                      const detailReady = selectedPaymentPatientData?.ready === true;
                      const origPrice = detailReady ? selectedPaymentPatientData.total : null;
                      const discAmt = selectedPaymentPatientData?.totalDiscount ?? 0;
                      const discPct = selectedPaymentPatientData?.discountPercent ?? (origPrice > 0 && discAmt > 0 ? Math.round((discAmt / origPrice) * 100) : 0);
                      const finTotal = detailReady ? selectedPaymentPatientData.total : null;
                      const qarzVal = detailReady ? Number(selectedPaymentPatientData.currentDebt) : null;

                      return (
                        <div className="grid grid-cols-1 min-w-0 gap-2">
                          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3">
                            <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">{t('payments.planOriginalPrice')}</p>
                            <p className="text-[12px] font-[900] text-slate-800 break-words">{origPrice == null ? '…' : formatCurrency(origPrice)}</p>
                          </div>
                          <div className="rounded-2xl bg-teal-50/60 border border-teal-100 p-3">
                            <p className="text-[8px] font-black text-[#0E7A8A] uppercase tracking-widest mb-1">{t('payments.discountApplied')}</p>
                            <p className="text-[12px] font-[900] text-[#0E7A8A]">{discPct}% ({discAmt.toLocaleString('ru-RU')} UZS)</p>
                          </div>
                          <div className="rounded-2xl bg-blue-50/60 border border-blue-100 p-3">
                            <p className="text-[8px] font-black text-blue-500 uppercase tracking-widest mb-1">{t('payments.totalAfterDiscount')}</p>
                            <p className="text-[12px] font-[900] text-blue-700 break-words">{finTotal == null ? '…' : formatCurrency(finTotal)}</p>
                          </div>
                          <div className={`rounded-2xl border p-3 ${qarzVal > 0 ? 'bg-rose-50 border-rose-100' : 'bg-slate-50 border-slate-100'}`}>
                            <p className={`text-[8px] font-black uppercase tracking-widest mb-1 ${qarzVal > 0 ? 'text-rose-400' : 'text-slate-500'}`}>{t('payments.remainingDebt')}</p>
                            <p className={`text-[12px] font-[900] break-words ${qarzVal > 0 ? 'text-rose-700' : 'text-slate-700'}`}>
                              {qarzVal == null ? '…' : qarzVal > 0 ? formatCurrency(qarzVal) : t('payments.fullyClosed')}
                            </p>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Xizmat */}

                    {/* {t('payments.totalPaid')} + {t('payments.paidAt')} */}
                    {(() => {
                      const displayPaid = selectedPaymentPatientData?.ready ? selectedPaymentPatientData.totalPaid : null;

                      return (
                        <div className="grid grid-cols-1 min-w-0 gap-2">
                          <div className="rounded-2xl bg-emerald-50 border border-emerald-100 p-3">
                            <p className="text-[8px] font-black text-emerald-500 uppercase tracking-widest mb-1">{t('payments.totalPaid')}</p>
                            <p className="text-[12px] font-[900] text-emerald-700 break-words" data-testid="payment-detail-paid">{displayPaid == null ? '…' : formatCurrency(displayPaid)}</p>
                          </div>
                          <div className="rounded-2xl border p-3 bg-amber-50 border-amber-100">
                            <p className="text-[8px] font-black uppercase tracking-widest mb-1 text-amber-500">{t('payments.paidAt')}</p>
                            <p className="text-[12px] font-[900] text-amber-700">{paidWhen}</p>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Chek rasmi */}
                    {(sp.receipt_url || sp.receipt_image || sp.check_image) && (
                      <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] font-black text-blue-700 uppercase tracking-widest flex items-center gap-1.5">
                            <Receipt className="w-3.5 h-3.5 text-blue-600" /> {t('payments.receiptVoucher')}
                          </p>
                          <button
                            type="button"
                            onClick={() => setPreviewReceiptUrl(sp.receipt_url || sp.receipt_image || sp.check_image)}
                            className="text-[10px] font-bold text-blue-700 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" /> {t('payments.enlarge')}
                          </button>
                        </div>
                        <div 
                          onClick={() => setPreviewReceiptUrl(sp.receipt_url || sp.receipt_image || sp.check_image)}
                          className="w-full h-44 rounded-xl overflow-hidden bg-slate-900/5 border border-blue-200 cursor-pointer relative group flex items-center justify-center"
                        >
                          <img src={sp.receipt_url || sp.receipt_image || sp.check_image} alt={t('payments.receipt')} className="w-full h-full object-contain" />
                          <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <span className="bg-slate-900/90 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5">
                              <Eye className="w-3.5 h-3.5" /> {t('payments.viewReceiptFull')}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Izoh */}
                    {sp.notes && (
                      <div className="rounded-2xl bg-blue-50 border border-blue-100 p-3">
                        <p className="text-[9px] font-black text-blue-400 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                          <FileText className="w-3 h-3" /> {t('payments.notesOrPlan')}
                        </p>
                        <p className="text-[12px] font-bold text-blue-800 whitespace-pre-wrap break-words leading-5">{noteForDisplay(sp.notes) || '—'}</p>
                      </div>
                    )}
                  </div>

                  {/* FOOTER */}
                  <div className="bg-white border-t border-slate-100 px-4 py-3">
                    <button
                      onClick={() => setSelectedPayment(null)}
                      className="w-full h-11 rounded-2xl bg-slate-900 text-white text-[13px] font-black uppercase tracking-widest active:scale-95 transition-all"
                    >
                      {t('common.close')}
                    </button>
                  </div>
                </div>
              );
            })()}
          </DialogContent>
        </Dialog>

        {/* Fullscreen Receipt Lightbox */}
        <Dialog open={!!previewReceiptUrl} onOpenChange={(open) => !open && setPreviewReceiptUrl(null)}>
          <DialogContent className="max-w-2xl w-[95vw] max-h-[92vh] p-0 overflow-hidden rounded-3xl border-none shadow-2xl bg-slate-950 flex flex-col [&>button]:hidden">
            <DialogTitle className="sr-only">{t('payments.receipt')}</DialogTitle>
            <DialogDescription className="sr-only">{t('payments.viewReceiptPhoto')}</DialogDescription>
            <div className="p-3.5 px-5 bg-slate-900 text-white flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-400" /> {t('payments.receiptVoucher')}
              </span>
              <button
                type="button"
                onClick={() => setPreviewReceiptUrl(null)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-black/40 min-h-[300px]">
              {previewReceiptUrl && (
                <img 
                  src={previewReceiptUrl} 
                  alt={t('payments.receiptAlt')} 
                  className="max-h-[72vh] max-w-full object-contain rounded-xl shadow-2xl" 
                />
              )}
            </div>
            <div className="p-3.5 px-5 bg-slate-900 flex justify-end gap-2">
              <a
                href={previewReceiptUrl}
                download={t('payments.receiptFilename')}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> {t('receipt.download')}
              </a>
              <button
                type="button"
                onClick={() => setPreviewReceiptUrl(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl transition-colors"
              >
                {t('common.close')}
              </button>
            </div>
          </DialogContent>
        </Dialog>

      </div>
    </PullToRefresh>
  );
}
