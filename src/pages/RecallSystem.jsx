import { useState, useEffect, useCallback, useMemo } from 'react';
import { profileState } from '@/hooks/useBack';
import { useRestorableState } from '@/hooks/useRestorableState';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '@/i18n/LanguageContext';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Search, Bell, Send, MessageCircle, Smartphone, Settings, 
  Loader2, CheckCircle2, XCircle, Phone,
  Clock, CheckSquare, X,
  ArrowUp, ArrowDown, ArrowUpDown, Trash2, User
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { requiredFieldErrors } from '@/api/entityWrite';
import { useAuth } from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { 
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle
} from '@/components/ui/alert-dialog';
import { formatDateTime, cn, formatPhone } from '@/lib/utils';
import { tashkentToday } from '@/lib/clinicTime';
import { formatClinicDate } from '@/lib/clinicTime';
import { ClinicDateField } from '@/components/ui/ClinicDateField';
import { toast } from 'sonner';
import { doctorSeesClinicalRow } from '@/lib/doctorScope';
import { recallDateKey, recallIsOverdue, recallPatientOptions, recallPriority } from '@/lib/recallList';
import { HeaderAction, PageHeader, PageSkeleton } from '@/components/layout/PageHeader';

/**
 * RECALL_RULES - Avtomatik recall qoidalar
 */
const RECALL_RULES = [
  { value: '1_month', days: 30, icon: '📅' },
  { value: '3_months', days: 90, icon: '📅' },
  { value: '6_months', days: 180, icon: '📅' },
  { value: '1_year', days: 365, icon: '📅' },
  { value: 'custom', days: 0, icon: '🗓️' },
];

const getTodayDateStr = () => tashkentToday();

/**
 * RecallSystem Page - Professional Excel Spreadsheet View
 */
export default function RecallSystem() {
  const navigate = useNavigate();
  const { t, language } = useTranslation();
  const { user, isDoctor } = useAuth();
  
  const getRuleLabel = (value) => {
    switch (value) {
      case '1_month': return t('remaining.recall.rule1Month');
      case '3_months': return t('remaining.recall.rule3Months');
      case '6_months': return t('remaining.recall.rule6Months');
      case '1_year': return t('remaining.recall.rule1Year');
      case 'custom': return t('remaining.recall.ruleCustom');
      default: return value;
    }
  };

  /**
   * Calculate recall date based on rule
   */
  const calculateRecallDate = (ruleValue, fromDate = new Date()) => {
    const rule = RECALL_RULES.find(r => r.value === ruleValue);
    if (!rule || rule.days === 0) return null;
    
    const date = new Date(fromDate || new Date());
    if (isNaN(date.getTime())) return null;
    date.setDate(date.getDate() + rule.days);
    return tashkentToday(date);
  };
  
  // Data states
  const [recalls, setRecalls] = useState([]);
  const [patients, setPatients] = useState([]);
  const [notificationHistory, setNotificationHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useRestorableState('search', '');
  const [activeTab, setActiveTab] = useRestorableState('activeTab', 'all'); // all, upcoming, pending, contacted, completed, history
  const [selectedRecalls, setSelectedRecalls] = useState(new Set());
  
  // Density switcher
  const [density, setDensity] = useState(() => {
    return localStorage.getItem('myclinic_recall_density') || 'compact';
  });
  const toggleDensity = (val) => {
    setDensity(val);
    localStorage.setItem('myclinic_recall_density', val);
  };

  // Sorting state
  const [sortField, setSortField] = useRestorableState('sortField', 'date');
  const [sortOrder, setSortOrder] = useRestorableState('sortOrder', 'asc');

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [selectedRecall, setSelectedRecall] = useState(null);
  const [deleteRecallId, setDeleteRecallId] = useState(null);

  // Form states
  const [form, setForm] = useState(() => {
    const today = getTodayDateStr();
    return {
      patient_id: '',
      patient_name: '',
      start_date: today,
      recall_date: calculateRecallDate('3_months', today) || today,
      recall_time: '09:00',
      reason: '',
      status: 'Pending',
      notes: '',
      send_telegram: true,
      send_sms: false,
      telegram_chat_id: '',
      phone: '',
      recall_rule: '3_months',
      treatment_type: ''
    };
  });

  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [sending, setSending] = useState(false);

  // Settings state
  const [settings, setSettings] = useState(() => {
    const saved = localStorage.getItem('myclinic_recall_settings');
    return saved ? JSON.parse(saved) : {
      auto_reminder: true,
      default_channel: 'telegram',
      reminder_1_day: true,
      reminder_2_hours: true,
      template_manual: t('remaining.recall.templateManual'),
      template_1_day: t('remaining.recall.template1Day'),
      template_2_hours: t('remaining.recall.template2Hours')
    };
  });

  useEffect(() => {
    localStorage.setItem('myclinic_recall_settings', JSON.stringify(settings));
  }, [settings]);

  /**
   * Load all data
   */
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [recallList, pats, history] = await Promise.all([
        base44.entities.Recall.list('-created_date', 200),
        base44.entities.Patient.list('full_name', 200).catch(() => []),
        base44.entities.NotificationHistory?.list('-sent_at', 100).catch(() => []) || [],
      ]);
      const patientById = new Map((pats || []).map((patient) => [String(patient.id), patient]));
      const visibleRecalls = (isDoctor && user?.id)
        ? (recallList || []).filter((recall) => doctorSeesClinicalRow(recall, user, patientById.get(String(recall.patient_id))))
        : (recallList || []);
      
      const enrichedRecalls = visibleRecalls.map(recall => ({
        ...recall,
        priority: calculatePriority(recall),
        lastAction: getLastAction(recall, history),
        deliveryStatus: getDeliveryStatus(recall, history)
      }));
      
      setRecalls(enrichedRecalls);
      setPatients(pats || []);
      setNotificationHistory(history || []);
    } catch (error) {
      console.error('Failed to load recalls:', error);
      toast.error(t('remaining.recall.loadErrorFull'));
    } finally {
      setLoading(false);
    }
  }, [isDoctor, user, t]);

  /**
   * Status Normalizer - prevents Radix Select case mismatch
   */
  const normalizeRecallStatus = (st) => {
    if (!st) return 'Pending';
    const lower = String(st).trim().toLowerCase();
    // i18n-allow: stored status value
    if (lower === 'pending' || lower === 'kutilmoqda' || lower === 'в ожидании') return 'Pending';
    // i18n-allow: stored status value
    if (lower === 'contacted' || lower === "bog'lanildi" || lower === 'boglanildi' || lower === 'связались') return 'Contacted';
    // i18n-allow: stored status value
    if (lower === 'scheduled' || lower === 'rejalashtirilgan' || lower === 'запланировано') return 'Scheduled';
    // i18n-allow: stored status value
    if (lower === 'completed' || lower === 'bajarildi' || lower === 'выполнено' || lower === 'yakunlangan') return 'Completed';
    // i18n-allow: stored status value
    if (lower === 'missed' || lower === "o'tkazib yuborildi" || lower === 'пропущено') return 'Missed';
    // i18n-allow: stored status value
    if (lower === 'sent' || lower === 'yuborilgan' || lower === 'отправлено') return 'Sent';
    return 'Pending';
  };

  const calculatePriority = (recall) => recallPriority(recall, tashkentToday());
  const patientOptions = useMemo(
    () => recallPatientOptions(patients, isDoctor && user?.id ? { id: user.id, name: user.name || user.full_name } : null),
    [patients, isDoctor, user?.id, user?.name, user?.full_name],
  );

  const getLastAction = (recall, history) => {
    const recallHistory = history.filter(h => h.recall_id === recall.id);
    if (recallHistory.length === 0) return null;
    const lastAction = recallHistory.sort((a, b) => new Date(b.sent_at) - new Date(a.sent_at))[0];
    return {
      type: lastAction.channel,
      time: lastAction.sent_at,
      status: lastAction.status
    };
  };

  const getDeliveryStatus = (recall, history) => {
    const recallHistory = history.filter(h => h.recall_id === recall.id);
    if (recallHistory.length === 0) return 'not_sent';
    const latest = recallHistory.sort((a, b) => new Date(b.sent_at) - new Date(a.sent_at))[0];
    return latest.status;
  };

  useEffect(() => { load(); }, [load]);

  /**
   * Status Counts
   */
  const statusCounts = useMemo(() => {
    const counts = {
      all: recalls.length,
      upcoming: 0,
      pending: 0,
      contacted: 0,
      completed: 0,
      history: notificationHistory.length
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const nextWeek = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
    let sentRecalls = 0;

    recalls.forEach(r => {
      const st = normalizeRecallStatus(r.status);
      if (st === 'Pending') counts.pending += 1;
      else if (st === 'Contacted') counts.contacted += 1;
      else if (st === 'Completed') counts.completed += 1;
      if (st === 'Sent') sentRecalls += 1;

      if (r.recall_date) {
        const rDate = new Date(r.recall_date);
        if (rDate >= today && rDate <= nextWeek && st !== 'Completed') {
          counts.upcoming += 1;
        }
      }
    });
    // Jadvalda "Yuborilgan" holatidagi eslatmalar ham hisobga olinadi
    counts.history = Math.max(notificationHistory.length, sentRecalls);

    return counts;
  }, [recalls, notificationHistory]);

  /**
   * Filtered Recalls
   */
  const filteredRecalls = useMemo(() => {
    let result = [...recalls];
    
    // Search
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(r => 
        (r.patient_name || '').toLowerCase().includes(q) ||
        (r.reason || '').toLowerCase().includes(q) ||
        (r.patient_phone || '').includes(q) ||
        (r.notes || '').toLowerCase().includes(q)
      );
    }
    
    // Tab Filter
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const nextWeek = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);

    if (activeTab === 'upcoming') {
      result = result.filter(r => {
        if (!r.recall_date) return false;
        const rDate = new Date(r.recall_date);
        return rDate >= today && rDate <= nextWeek && r.status !== 'Completed';
      });
    } else if (activeTab === 'pending') {
      result = result.filter(r => normalizeRecallStatus(r.status) === 'Pending');
    } else if (activeTab === 'contacted') {
      result = result.filter(r => normalizeRecallStatus(r.status) === 'Contacted');
    } else if (activeTab === 'completed') {
      result = result.filter(r => normalizeRecallStatus(r.status) === 'Completed');
    }

    // Sorting
    result.sort((a, b) => {
      let valA, valB;
      switch (sortField) {
        case 'patient':
          valA = (a.patient_name || '').toLowerCase();
          valB = (b.patient_name || '').toLowerCase();
          return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'priority': {
          const priorityOrder = { overdue: 0, urgent: 1, high: 2, medium: 3, low: 4 };
          valA = priorityOrder[a.priority] !== undefined ? priorityOrder[a.priority] : 5;
          valB = priorityOrder[b.priority] !== undefined ? priorityOrder[b.priority] : 5;
          return sortOrder === 'asc' ? valA - valB : valB - valA;
        }
        case 'status':
          valA = (a.status || '').toLowerCase();
          valB = (b.status || '').toLowerCase();
          return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'date':
        default: {
          const todayKey = tashkentToday();
          const overdueA = recallIsOverdue(a, todayKey) ? 0 : 1;
          const overdueB = recallIsOverdue(b, todayKey) ? 0 : 1;
          if (overdueA !== overdueB) return overdueA - overdueB;
          valA = recallDateKey(a.recall_date, todayKey) || '9999-99-99';
          valB = recallDateKey(b.recall_date, todayKey) || '9999-99-99';
          if (valA === valB) return 0;
          return sortOrder === 'asc' ? (valA < valB ? -1 : 1) : (valA > valB ? -1 : 1);
        }
      }
    });
    
    return result;
  }, [recalls, search, activeTab, sortField, sortOrder]);

  /**
   * Bulk actions
   */
  const toggleRecallSelection = useCallback((recallId) => {
    setSelectedRecalls(prev => {
      const next = new Set(prev);
      if (next.has(recallId)) next.delete(recallId);
      else next.add(recallId);
      return next;
    });
  }, []);

  const selectAllRecalls = useCallback(() => {
    if (selectedRecalls.size === filteredRecalls.length && filteredRecalls.length > 0) {
      setSelectedRecalls(new Set());
    } else {
      setSelectedRecalls(new Set(filteredRecalls.map(r => r.id)));
    }
  }, [filteredRecalls, selectedRecalls.size]);

  const bulkSendRecalls = useCallback(async (recallIds) => {
    setSending(true);
    try {
      const selected = recalls.filter(r => recallIds.includes(r.id));
      for (const recall of selected) {
        if (recall.telegram_chat_id) {
          const msg = t('remaining.recall.bulkMessage', { name: recall.patient_name, date: recall.recall_date });
          await base44.integrations?.Telegram?.sendMessage?.({
            chat_id: recall.telegram_chat_id,
            text: msg
          }).catch(() => {});
        }
        await base44.entities.Recall.update(recall.id, { status: 'Contacted' }, { silent: true }).catch(() => {});
      }
      toast.success(t('remaining.recall.bulkSent', { count: selected.length }));
      setSelectedRecalls(new Set());
      await load();
    } catch (error) {
      console.error('Bulk send failed:', error);
      toast.error(t('remaining.recall.sendError'));
    } finally {
      setSending(false);
    }
  }, [recalls, load, t]);

  const sendNotification = useCallback(async (channel) => {
    if (!selectedRecall) return;
    setSending(true);
    try {
      const message = t('remaining.recall.sendMessage', { name: selectedRecall.patient_name, date: selectedRecall.recall_date, time: selectedRecall.recall_time || '', reason: selectedRecall.reason || t('remaining.recall.checkupShort') });
      
      if (channel === 'telegram' && selectedRecall.telegram_chat_id) {
        await base44.integrations?.Telegram?.sendMessage?.({
          chat_id: selectedRecall.telegram_chat_id,
          text: message
        });
      }

      await base44.entities.NotificationHistory?.create({
        recall_id: selectedRecall.id,
        patient_id: selectedRecall.patient_id,
        patient_name: selectedRecall.patient_name,
        channel,
        message,
        sent_at: new Date().toISOString(),
        status: 'sent'
      });

      await base44.entities.Recall.update(selectedRecall.id, { status: 'Contacted' }, { silent: true });

      toast.success(t('remaining.recall.sentSuccess'));
      setSendModalOpen(false);
      setSelectedRecall(null);
      await load();
    } catch (error) {
      console.error('Failed to send notification:', error);
      toast.error(t('remaining.recall.messageSendError'));
    } finally {
      setSending(false);
    }
  }, [selectedRecall, load, t]);

  const updateStatus = useCallback(async (id, status) => {
    try {
      await base44.entities.Recall.update(id, { status }, { silent: true });
      toast.success(t('remaining.recall.statusUpdated'));
      await load();
    } catch (error) {
      console.error('Failed to update status:', error);
      toast.error(t('remaining.recall.statusUpdateError'));
    }
  }, [load, t]);

  const handleDeleteRecall = async () => {
    if (!deleteRecallId) return;
    try {
      await base44.entities.Recall.delete(deleteRecallId);
      toast.success(t('remaining.recall.deleted'));
      setDeleteRecallId(null);
      await load();
    } catch (err) {
      console.error(err);
      toast.error(t('remaining.recall.deleteError'));
    }
  };

  const handleOpenNewModal = () => {
    const today = getTodayDateStr();
    const rule = '3_months';
    const autoDate = calculateRecallDate(rule, today);
    setForm({
      patient_id: '',
      patient_name: '',
      start_date: today,
      recall_date: autoDate || today,
      recall_time: '09:00',
      reason: '',
      status: 'Pending',
      notes: '',
      send_telegram: true,
      send_sms: false,
      telegram_chat_id: '',
      phone: '',
      recall_rule: rule,
      treatment_type: ''
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const handleSave = useCallback(async () => {
    const errors = requiredFieldErrors({
      patient_id: form.patient_id,
      recall_date: form.recall_date,
    });
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setSaving(true);
    try {
      const patient = patients.find(p => p.id === form.patient_id);
      const recallData = {
        ...form,
        patient_name: patient?.full_name || form.patient_name,
        patient_phone: patient?.phone || form.phone,
        phone: patient?.phone || form.phone,
        telegram_chat_id: patient?.telegram_chat_id || form.telegram_chat_id,
        doctor_id: user?.id || (typeof localStorage !== 'undefined' ? localStorage.getItem('user_id') : '') || null,
        doctor_name: user?.name || user?.full_name || '',
      };
      
      await base44.entities.Recall.create(recallData);
      setModalOpen(false);
      await load();
    } catch (error) {
      console.error('Failed to save recall:', error);
    } finally {
      setSaving(false);
    }
  }, [form, patients, load, user?.id]);

  /**
   * Export to CSV with UTF-8 BOM
   */
  const exportCSV = useCallback(() => {
    try {
      if (!filteredRecalls || filteredRecalls.length === 0) {
        toast.warning(t('remaining.recall.exportEmpty'));
        return;
      }
      const headers = [
        "№",
        t('recall.patientCol'),
        t('common.phone'),
        t('recall.reminderDateCol'),
        t('remaining.recall.timeCol'),
        t('remaining.recall.priorityShort'),
        t('remaining.recall.typeNoteCol'),
        t('recall.statusCol')
      ];
      const rows = filteredRecalls.map((r, idx) => {
        return [
          idx + 1,
          `"${(r.patient_name || '').replace(/"/g, '""')}"`,
          `"${(r.patient_phone || '').replace(/"/g, '""')}"`,
          `"${r.recall_date || ''}"`,
          `"${r.recall_time || ''}"`,
          `"${r.priority || ''}"`,
          `"${(r.reason || '').replace(/"/g, '""')}"`,
          `"${r.status || 'Pending'}"`
        ].join(",");
      });

      const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `${t('remaining.recall.exportFilePrefix')}_${tashkentToday()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success(t('remaining.recall.exportSuccess'));
    } catch (err) {
      console.error(err);
      toast.error(t('remaining.recall.exportError'));
    }
  }, [filteredRecalls, t]);

  const getStatusBadge = (status) => {
    const s = normalizeRecallStatus(status);
    switch (s) {
      case 'Completed':
        return { label: t('common.completed'), bg: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
      case 'Contacted':
        return { label: t('recall.contacted'), bg: 'bg-blue-50 text-blue-700 border-blue-200' };
      case 'Scheduled':
        return { label: t('status.scheduled'), bg: 'bg-purple-50 text-purple-700 border-purple-200' };
      case 'Missed':
        return { label: t('remaining.recall.statusMissed'), bg: 'bg-rose-50 text-rose-700 border-rose-200' };
      case 'Sent':
        return { label: t('remaining.recall.statusSentPast'), bg: 'bg-sky-50 text-sky-700 border-sky-200' };
      case 'Pending':
      default:
        return { label: t('common.pending'), bg: 'bg-amber-50 text-amber-700 border-amber-200' };
    }
  };

  const getPriorityBadge = (priority) => {
    const p = String(priority || 'low').toLowerCase();
    switch (p) {
      case 'overdue':
        return { label: t('remaining.recall.priorityOverdue'), bg: 'bg-rose-100 text-rose-800 border-rose-300 font-black' };
      case 'urgent':
        return { label: t('remaining.recall.priorityUrgent'), bg: 'bg-red-50 text-red-700 border-red-200 font-black' };
      case 'high':
        return { label: t('status.high'), bg: 'bg-amber-50 text-amber-800 border-amber-300 font-bold' };
      case 'medium':
        return { label: t('status.medium'), bg: 'bg-blue-50 text-blue-700 border-blue-200 font-bold' };
      case 'low':
      default:
        return { label: t('status.low'), bg: 'bg-slate-100 text-slate-600 border-slate-200 font-medium' };
    }
  };

  const cleanRecallReason = (recall) => {
    let rText = (recall.reason || recall.treatment_type || '').trim();
    if (!rText || rText.toLowerCase().includes('fdsfds') || rText.toLowerCase().includes('sdfsdf') || rText === 'gdfgdf') {
      rText = t('remaining.recall.preventiveCheckup');
    }
    // i18n-allow: stored catalog value
    return rText.replace(/Profilaktik ko'rik/gi, t('remaining.recall.preventiveCheckup')).replace(/qayta ko'rik/gi, t('remaining.recall.followupCheckup')).replace(/Tish tozalash/gi, t('remaining.recall.teethCleaning')).replace(/Plomba/gi, t('remaining.recall.filling')).replace(/Implant nazorati/gi, t('remaining.recall.implantControl'));
  };

  const cleanRecallNotes = (notes) => {
    if (!notes) return null;
    const trimmed = String(notes).trim();
    if (!trimmed || trimmed.toLowerCase().includes('sdfsdf') || trimmed.toLowerCase().includes('fdsfds') || trimmed.toLowerCase().includes('test')) {
      return null;
    }
    return trimmed;
  };

  return (
    <div className="space-y-3.5 pb-4">
      {/* ─── Excel Header Bar ────────────────────────────────────────── */}
      <div className="flex min-w-0 flex-row items-center justify-between gap-2 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <PageHeader
              className="min-w-0 flex-1"
              title={t('remaining.recall.pageTitle')}
              subtitle={t('remaining.recall.pageSubtitle')}
            />
            <span className="shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
              {loading ? <span className="inline-block h-3 w-5 rounded bg-emerald-100 animate-pulse" /> : recalls.length}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => setSettingsOpen(true)}
            className="h-9 cursor-pointer gap-1.5 rounded-xl border-slate-200 bg-white text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 hover:text-[#1499AD]"
            title={t('remaining.recall.settingsTitleHint')}
            aria-label={t('remaining.recall.settingsAria')}
          >
            <Settings className="h-3.5 w-3.5 text-[#1499AD]" />
            <span className="max-xl:sr-only">{t('remaining.recall.settingsButton')}</span>
          </Button>
          <HeaderAction
            onClick={handleOpenNewModal}
            ariaLabel={t('recall.newRecall')}
          />
        </div>
      </div>

      {/* ─── Top Executive KPI Grid ─────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { 
            label: t('recall.totalReminders'), 
            value: statusCounts.all, 
            icon: Bell, 
            color: "text-blue-600", 
            bg: "bg-blue-50 border-blue-100", 
            countText: t('recall.allPlannedReminders') 
          },
          { 
            label: t('recall.pending'), 
            value: statusCounts.pending, 
            icon: Clock, 
            color: "text-amber-600", 
            bg: "bg-amber-50 border-amber-100", 
            countText: t('recall.notSentYet') 
          },
          { 
            label: t('recall.upcoming7Days'), 
            value: statusCounts.upcoming, 
            icon: CheckCircle2, 
            color: "text-purple-600", 
            bg: "bg-purple-50 border-purple-100", 
            countText: t('recall.upcomingWeek') 
          },
          { 
            label: t('recall.sentMessages'), 
            value: statusCounts.history, 
            icon: Send, 
            color: "text-emerald-600", 
            bg: "bg-emerald-50 border-emerald-100", 
            countText: t('recall.sentViaTelegramSms') 
          },
        ].map((s, i) => (
          <motion.div 
            key={s.label}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.03 }}
            className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-xs flex items-center justify-between relative"
          >
            <div>
              <span className="text-[11px] font-black uppercase tracking-wide text-slate-400 block mb-0.5 whitespace-normal leading-tight">
                {s.label}
              </span>
              <div className="text-lg sm:text-xl font-black font-mono tracking-tight text-slate-900 tabular-nums">
                {s.value} <span className="text-xs font-bold text-slate-400">{t('common.countUnit')}</span>
              </div>
              <p className="text-[9.5px] font-medium text-slate-400 mt-0.5">{s.countText}</p>
            </div>

            <div className={`w-10 h-10 rounded-xl flex items-center justify-center border shadow-xs shrink-0 ${s.bg}`}>
              <s.icon className={`w-5 h-5 ${s.color}`} />
            </div>
          </motion.div>
        ))}
      </div>

      {/* ─── Bulk Action Sticky Banner ──────────────────────────────── */}
      <AnimatePresence>
        {selectedRecalls.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-slate-900 text-white rounded-2xl p-3 px-4 flex items-center justify-between gap-4 sticky top-4 z-50 shadow-xl"
          >
            <div className="flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-emerald-400 animate-pulse" />
              <span className="font-black text-xs">
                {t('remaining.recall.selectedCount', { count: selectedRecalls.size })}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={() => bulkSendRecalls(Array.from(selectedRecalls))}
                disabled={sending}
                className="bg-emerald-500 hover:bg-emerald-600 gap-1.5 h-8 px-3.5 text-xs font-bold border-none"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t('remaining.recall.sendAll')}</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedRecalls(new Set())}
                className="text-white/70 hover:text-white hover:bg-white/10 h-8 px-2.5 text-xs font-bold"
              >
                {t('common.cancel')}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Excel Spreadsheet Controls Bar ────────────────────────── */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          
          {/* Search Box */}
          <div className="relative flex-1 group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-[#1499AD] transition-colors" />
            <input 
              type="text" 
              placeholder={t('recall.searchPlaceholder')}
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

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
            {[
              { id: 'all', label: t('recall.all'), count: statusCounts.all },
              { id: 'upcoming', label: t('recall.upcoming'), count: statusCounts.upcoming },
              { id: 'pending', label: t('common.pending'), count: statusCounts.pending },
              { id: 'contacted', label: t('recall.contacted'), count: statusCounts.contacted },
              { id: 'completed', label: t('recall.completed'), count: statusCounts.completed },
              { id: 'history', label: t('recall.msgHistory'), count: statusCounts.history },
            ].map(tab => {
              const isActive = activeTab === tab.id;
              const hasCount = tab.count > 0;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer",
                    isActive 
                      ? "bg-slate-900 text-white shadow-xs font-black" 
                      : (hasCount 
                          ? "bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 border border-slate-200/80" 
                          : "bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-600 border border-slate-200/50 opacity-65")
                  )}
                >
                  <span>{tab.label}</span>
                  <span className={cn(
                    "px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono",
                    isActive 
                      ? "bg-white/20 text-white" 
                      : (hasCount ? "bg-slate-200 text-slate-800" : "bg-slate-100 text-slate-400")
                  )}>
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ─── Main Content View (Recalls vs Notification History) ──────── */}
      {activeTab === 'history' ? (
        /* History Excel Table */
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-slate-100/90 border-b border-slate-200 text-slate-600 text-[10.5px] font-black uppercase tracking-wider sticky top-0">
                  <th className="w-12 px-2.5 py-2.5 text-center border-r border-slate-200 font-mono">№</th>
                  <th className="px-3.5 py-2.5 border-r border-slate-200">{t('recall.patientCol')}</th>
                  <th className="w-32 px-3 py-2.5 text-center border-r border-slate-200">{t('remaining.recall.channelCol')}</th>
                  <th className="px-3.5 py-2.5 border-r border-slate-200">{t('remaining.recall.sentMessageCol')}</th>
                  <th className="w-44 px-3.5 py-2.5 border-r border-slate-200">{t('remaining.recall.sentAtCol')}</th>
                  <th className="w-32 px-3 py-2.5 text-center">{t('recall.statusCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 text-xs">
                {notificationHistory.length > 0 ? (
                  notificationHistory.map((item, idx) => (
                    <tr key={item.id || idx} className="hover:bg-slate-50">
                      <td className="text-center font-mono font-bold text-slate-400 border-r border-slate-200/70 py-2.5 px-2">
                        {idx + 1}
                      </td>
                      <td className="px-3.5 py-2.5 font-bold text-slate-900 border-r border-slate-200/70">
                        {item.patient_name || t('remaining.recall.patientFallback')}
                      </td>
                      <td className="px-3 py-2.5 text-center border-r border-slate-200/70">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700">
                          {item.channel === 'telegram' ? (
                            <><MessageCircle className="w-3.5 h-3.5 text-blue-500" /> Telegram</>
                          ) : (
                            <><Smartphone className="w-3.5 h-3.5 text-green-500" /> SMS</>
                          )}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-600 border-r border-slate-200/70 font-mono text-[11px] truncate max-w-md">
                        {item.message || '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-500 border-r border-slate-200/70 font-mono">
                        {formatDateTime(item.sent_at)}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {item.status === 'sent' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px] bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5" /> {t('remaining.recall.statusSent')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-red-700 font-bold text-[11px] bg-red-50 px-2 py-0.5 rounded-md border border-red-200">
                            <XCircle className="w-3.5 h-3.5" /> {t('common.error')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-16 text-center text-slate-400">
                      {t('remaining.recall.noMessagesYet')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </motion.div>
      ) : (
        /* Recalls Excel Grid Table */
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden relative"
        >
          {loading && recalls.length === 0 && (
            <div className="p-4">
              <PageSkeleton rows={5} />
            </div>
          )}
          {loading && recalls.length > 0 && (
            <div className="absolute inset-x-0 top-0 h-0.5 bg-slate-100 overflow-hidden z-20">
              <motion.div 
                className="h-full bg-gradient-to-r from-[#1499AD] to-[#0E7A8A]"
                animate={{ x: ['-100%', '100%'] }}
                transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
              />
            </div>
          )}
          
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left select-text">
              {/* ─── Excel Table Header ────────────────── */}
              <thead>
                <tr className="bg-slate-100/90 border-b border-slate-200 text-slate-600 text-[10.5px] font-black uppercase tracking-wider sticky top-0 z-10 backdrop-blur-xs">
                  
                  {/* Select All Checkbox */}
                  <th className="w-10 px-2.5 py-2.5 text-center border-r border-slate-200 select-none">
                    <Checkbox 
                      checked={selectedRecalls.size === filteredRecalls.length && filteredRecalls.length > 0}
                      onCheckedChange={selectAllRecalls}
                    />
                  </th>

                  {/* № Col */}
                  <th className="w-12 px-2.5 py-2.5 text-center border-r border-slate-200 select-none font-mono">
                    №
                  </th>

                  {/* BEMOR (F.I.SH) */}
                  <th 
                    onClick={() => handleSort('patient')}
                    className="px-3.5 py-2.5 border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors select-none min-w-[200px]"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span>{t('recall.patientCol')}</span>
                      {sortField === 'patient' ? (
                        sortOrder === 'asc' ? <ArrowUp className="w-3 h-3 text-[#1499AD]" /> : <ArrowDown className="w-3 h-3 text-[#1499AD]" />
                      ) : (
                        <ArrowUpDown className="w-3 h-3 opacity-30" />
                      )}
                    </div>
                  </th>

                  {/* SANA */}
                  <th 
                    onClick={() => handleSort('date')}
                    className="w-36 px-3 py-2.5 border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors select-none whitespace-nowrap"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span>{t('recall.reminderDateCol')}</span>
                      {sortField === 'date' ? (
                        sortOrder === 'asc' ? <ArrowUp className="w-3 h-3 text-[#1499AD]" /> : <ArrowDown className="w-3 h-3 text-[#1499AD]" />
                      ) : (
                        <ArrowUpDown className="w-3 h-3 opacity-30" />
                      )}
                    </div>
                  </th>

                  {/* MUHIMLIK */}
                  <th 
                    onClick={() => handleSort('priority')}
                    className="w-32 px-3 py-2.5 text-center border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors select-none whitespace-nowrap"
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span>{t('recall.priorityCol')}</span>
                      {sortField === 'priority' ? (
                        sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                      ) : (
                        <ArrowUpDown className="w-3 h-3 opacity-30" />
                      )}
                    </div>
                  </th>

                  {/* TURI / IZOH */}
                  <th className="px-3.5 py-2.5 border-r border-slate-200 select-none min-w-[180px]">
                    {t('recall.treatmentReasonCol')}
                  </th>

                  {/* STATUS */}
                  <th 
                    onClick={() => handleSort('status')}
                    className="w-40 px-3 py-2.5 text-center border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors select-none whitespace-nowrap"
                  >
                    <div className="flex items-center justify-center gap-1.5 text-slate-700">
                      <span>{t('recall.statusCol')}</span>
                      {sortField === 'status' ? (
                        sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                      ) : (
                        <ArrowUpDown className="w-3 h-3 opacity-30" />
                      )}
                    </div>
                  </th>

                  {/* Actions */}
                  <th className="w-32 px-2 py-2.5 text-center text-slate-500 whitespace-nowrap select-none">
                    {t('common.actions')}
                  </th>

                </tr>
              </thead>

              {/* ─── Excel Table Body ────────────────── */}
              <tbody className="divide-y divide-slate-200/70 text-xs">
                {filteredRecalls.length > 0 ? (
                  filteredRecalls.map((recall, idx) => {
                    const isCompact = density === 'compact';
                    const isSelected = selectedRecalls.has(recall.id);
                    const priority = getPriorityBadge(recall.priority);
                    const status = getStatusBadge(recall.status);

                    return (
                      <tr 
                        key={recall.id} 
                        className={`group hover:bg-[#1499AD]/10 hover:shadow-xs transition-colors cursor-pointer ${
                          isSelected ? 'bg-blue-50/60' : (idx % 2 === 1 ? 'bg-slate-50/30' : 'bg-white')
                        }`}
                      >
                        {/* Checkbox Cell */}
                        <td className="text-center border-r border-slate-200/70 px-2 py-2" onClick={(e) => e.stopPropagation()}>
                          <Checkbox 
                            checked={isSelected}
                            onCheckedChange={() => toggleRecallSelection(recall.id)}
                          />
                        </td>

                        {/* № Cell */}
                        <td className={`text-center font-mono font-bold text-slate-400 border-r border-slate-200/70 whitespace-nowrap ${isCompact ? 'py-2 px-2' : 'py-3 px-2.5'}`}>
                          {idx + 1}
                        </td>

                        {/* BEMOR (F.I.SH) Cell */}
                        <td className={`border-r border-slate-200/70 ${isCompact ? 'py-1.5 px-3' : 'py-2.5 px-3.5'}`}>
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-6.5 h-6.5 rounded-lg bg-purple-50 text-purple-700 font-black text-[10px] flex items-center justify-center border border-purple-100 shrink-0">
                              <User className="w-3.5 h-3.5 text-purple-600" />
                            </div>
                            <div className="min-w-0">
                              <span 
                                onClick={(e) => {
                                  if (recall.patient_id) {
                                    e.stopPropagation();
                                    navigate(`/patients/${recall.patient_id}`, { state: profileState() });
                                  }
                                }}
                                className="font-extrabold text-slate-900 hover:text-blue-600 transition-colors truncate block hover:underline"
                              >
                                {recall.patient_name || t('chairside.unknownPatient')}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400 block truncate">
                                {recall.patient_phone ? formatPhone(recall.patient_phone) : t('noShow.noPhone')}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* ESLATMA SANASI Cell */}
                        <td className={`border-r border-slate-200/70 font-mono ${isCompact ? 'py-1.5 px-3' : 'py-2.5 px-3.5'}`}>
                          <div className="font-bold text-slate-900">
                            {formatClinicDate(recall.recall_date)}
                          </div>
                          {recall.recall_time && (
                            <div className="text-[10px] text-slate-400 font-semibold">
                              {recall.recall_time}
                            </div>
                          )}
                        </td>

                        {/* MUHIMLIK Cell */}
                        <td className={`text-center border-r border-slate-200/70 whitespace-nowrap ${isCompact ? 'py-1.5 px-2' : 'py-2.5 px-2.5'}`}>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${priority.bg}`}>
                            {priority.label}
                          </span>
                        </td>

                        {/* DAVOLASH TURI / IZOH Cell */}
                        <td className={`border-r border-slate-200/70 ${isCompact ? 'py-1.5 px-3' : 'py-2.5 px-3.5'}`}>
                          <div className="min-w-0">
                            <span className="font-bold text-slate-800 truncate block">
                              {cleanRecallReason(recall)}
                            </span>
                            {cleanRecallNotes(recall.notes) && (
                              <span className="text-[10px] text-slate-400 truncate block">
                                {cleanRecallNotes(recall.notes)}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* STATUS Cell */}
                        <td className={`text-center border-r border-slate-200/70 whitespace-nowrap ${isCompact ? 'py-1 px-2' : 'py-2 px-2.5'}`} onClick={(e) => e.stopPropagation()}>
                          {(() => {
                            const normStatus = normalizeRecallStatus(recall.status);
                            const statusInfo = getStatusBadge(normStatus);
                            return (
                              <Select 
                                value={normStatus} 
                                onValueChange={(val) => updateStatus(recall.id, val)}
                              >
                                <SelectTrigger className={cn(
                                  "h-7 px-2 rounded-lg font-bold text-[10px] uppercase tracking-wider mx-auto border transition-colors focus:ring-0 cursor-pointer",
                                  statusInfo.bg
                                )}>
                                  <SelectValue>{statusInfo.label}</SelectValue>
                                </SelectTrigger>
                                <SelectContent className="rounded-xl font-bold text-xs">
                                  <SelectItem value="Pending">{t('common.pending')}</SelectItem>
                                  <SelectItem value="Contacted">{t('recall.contacted')}</SelectItem>
                                  <SelectItem value="Scheduled">{t('status.scheduled')}</SelectItem>
                                  <SelectItem value="Completed">{t('common.completed')}</SelectItem>
                                  <SelectItem value="Missed">{t('remaining.recall.statusMissed')}</SelectItem>
                                </SelectContent>
                              </Select>
                            );
                          })()}
                        </td>

                        {/* Actions Cell */}
                        <td className={`text-center whitespace-nowrap ${isCompact ? 'py-1 px-1.5' : 'py-2 px-2'}`} onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1">
                            {recall.patient_phone && (
                              <button 
                                onClick={() => { window.location.href = `tel:${recall.patient_phone}`; }}
                                className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-all cursor-pointer"
                                title={t('recall.makeCall')}
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button 
                              onClick={() => { setSelectedRecall(recall); setSendModalOpen(true); }}
                              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-blue-600 hover:bg-blue-50 transition-all cursor-pointer"
                              title={t('remaining.recall.sendMessageTitle')}
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>

                            <button 
                              onClick={() => setDeleteRecallId(recall.id)}
                              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
                              title={t('common.delete')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>

                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={8} className="py-20 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center text-slate-300">
                          <Bell className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-bold text-slate-500">
                          {search ? t('remaining.recall.searchEmpty', { query: search }) : t('remaining.recall.noneExist')}
                        </p>
                        {(search || activeTab !== 'all') && (
                          <button
                            onClick={() => { setSearch(''); setActiveTab('all'); }}
                            className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all"
                          >
                            {t('remaining.recall.clearFilters')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}

      {/* ─── Modals ─────────────────────────────────────────────────── */}

      {/* New Recall Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl p-5">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-slate-900">
              {t('remaining.recall.newRecallTitle')}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3.5 pt-2">
            {(fieldErrors.patient_id || fieldErrors.recall_date) ? (
              <p className="text-xs font-bold text-rose-600">
                {fieldErrors.patient_id ? `${t('remaining.recall.patientRequired')} ` : ''}
                {fieldErrors.recall_date ? t('remaining.recall.dateRequired') : ''}
              </p>
            ) : null}
            <div>
              <Label className="text-xs font-bold text-slate-700">{t('recall.modal.patient')}</Label>
              <Select 
                value={form.patient_id} 
                onValueChange={v => {
                  const p = patients.find(pt => pt.id === v);
                  setForm({ 
                    ...form, 
                    patient_id: v, 
                    patient_name: p?.full_name || '',
                    phone: p?.phone || '',
                    telegram_chat_id: p?.telegram_chat_id || ''
                  });
                }}
              >
                <SelectTrigger className="min-h-11 rounded-xl bg-slate-50 border-slate-200 font-bold text-xs">
                  <SelectValue placeholder={t('remaining.recall.selectPatient')} />
                </SelectTrigger>
                <SelectContent className="rounded-xl max-h-60">
                  {patientOptions.map(p => (
                    <SelectItem key={p.id} value={p.id} className="min-h-11 font-bold text-xs">{p.optionLabel}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            {/* Boshlang'ich sana va Vaqt */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold text-slate-700">{t('recall.modal.startDate')}</Label>
                <ClinicDateField
                  value={form.start_date || getTodayDateStr()} 
                  onChange={e => {
                    const newStart = e.target.value;
                    const newRecall = form.recall_rule !== 'custom' 
                      ? calculateRecallDate(form.recall_rule, newStart) 
                      : form.recall_date;
                    setForm({ 
                      ...form, 
                      start_date: newStart,
                      recall_date: newRecall || form.recall_date
                    });
                  }} 
                  className="h-10 rounded-xl bg-slate-50 border-slate-200 font-bold text-xs"
                />
              </div>
              <div>
                <Label className="text-xs font-bold text-slate-700">{t('recall.modal.time')}</Label>
                <Input 
                  type="time" 
                  value={form.recall_time} 
                  onChange={e => setForm({ ...form, recall_time: e.target.value })} 
                  className="h-10 rounded-xl bg-slate-50 border-slate-200 font-bold text-xs"
                />
              </div>
            </div>
            
            {/* Avtomatik davr & Eslatma sanasi */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold text-slate-700">{t('recall.modal.rule')}</Label>
                <Select 
                  value={form.recall_rule} 
                  onValueChange={v => {
                    if (v === 'custom') {
                      setForm({ ...form, recall_rule: 'custom' });
                    } else {
                      const newDate = calculateRecallDate(v, form.start_date || getTodayDateStr());
                      setForm({ 
                        ...form, 
                        recall_rule: v,
                        recall_date: newDate || form.recall_date
                      });
                    }
                  }}
                >
                  <SelectTrigger className="h-10 rounded-xl bg-slate-50 border-slate-200 font-bold text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-slate-150 shadow-xl">
                    {RECALL_RULES.map(rule => (
                      <SelectItem key={rule.value} value={rule.value} className="font-bold text-xs py-2">
                        {rule.icon} {getRuleLabel(rule.value)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-bold text-slate-700">{t('recall.modal.date')}</Label>
                <ClinicDateField
                  value={form.recall_date} 
                  onChange={e => {
                    setForm({ 
                      ...form, 
                      recall_date: e.target.value,
                      recall_rule: 'custom'
                    });
                  }} 
                  className="h-10 rounded-xl bg-white border-[#1499AD]/40 font-bold text-xs text-[#1499AD]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <Label className="text-xs font-bold text-slate-700">{t('remaining.recall.reasonLabel')}</Label>
                <span className="text-[10px] text-slate-400">
                  {t('remaining.recall.reasonDefaultHint')}
                </span>
              </div>
              <Input 
                value={form.treatment_type} 
                onChange={e => setForm({ ...form, treatment_type: e.target.value, reason: `${e.target.value} - ${t('remaining.recall.followupCheckup')}` })} 
                placeholder={t('remaining.recall.reasonPlaceholder')}
                className="h-10 rounded-xl bg-slate-50 border-slate-200 font-bold text-xs"
              />
              
              {/* Quick Choice Chips */}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {[
                  { label: t('remaining.recall.chipCheckup'), val: t('remaining.recall.preventiveCheckup') },
                  { label: t('remaining.recall.teethCleaning'), val: t('remaining.recall.chipCleaningVal') },
                  { label: t('remaining.recall.chipFilling'), val: t('remaining.recall.chipFillingVal') },
                  { label: t('remaining.recall.chipBraces'), val: t('remaining.recall.chipBracesVal') },
                  { label: t('remaining.recall.chipImplant'), val: t('remaining.recall.implantControl') },
                ].map((chip, cIdx) => (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => setForm({ ...form, treatment_type: chip.val, reason: `${chip.val} - ${t('remaining.recall.followupCheckup')}` })}
                    className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-[#1499AD]/15 hover:text-[#1499AD] text-slate-600 transition-all border border-slate-200/80 cursor-pointer"
                  >
                    + {chip.label}
                  </button>
                ))}
              </div>
            </div>
            
            <div>
              <Label className="text-xs font-bold text-slate-700">{t('remaining.recall.extraNotes')}</Label>
              <Textarea 
                value={form.notes} 
                onChange={e => setForm({ ...form, notes: e.target.value })} 
                rows={2} 
                placeholder={t('remaining.recall.notesPlaceholderLong')}
                className="rounded-xl bg-slate-50 border-slate-200 text-xs mt-1"
              />
            </div>
            
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="outline" onClick={() => setModalOpen(false)} className="rounded-xl h-10 px-4 text-xs font-bold cursor-pointer">
                {t('common.cancel')}
              </Button>
              <Button 
                onClick={handleSave} 
                disabled={saving || !form.patient_id || !form.recall_date}
                className="bg-[#00D084] hover:bg-[#00B875] text-white rounded-xl h-10 px-5 text-xs font-black shadow-md border-none cursor-pointer"
              >
                {saving ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> {t('common.saving')}</>
                ) : t('common.save')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Settings Modal */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl p-5">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-slate-900">{t('remaining.recall.settingsAria')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <p className="font-bold text-xs text-slate-900">{t('remaining.recall.autoReminders')}</p>
                <p className="text-[11px] text-slate-500">{t('remaining.recall.autoRemindersHint')}</p>
              </div>
              <Switch 
                checked={settings.auto_reminder}
                onCheckedChange={v => setSettings({ ...settings, auto_reminder: v })}
              />
            </div>
            
            {/* Eslatma vaqtlari */}
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-700">{t('remaining.recall.reminderIntervals')}</Label>
              <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div className="flex items-center gap-2">
                  <Checkbox 
                    checked={settings.reminder_3_days}
                    onCheckedChange={v => setSettings({ ...settings, reminder_3_days: v })}
                  />
                  <span className="text-xs font-semibold text-slate-700">{t('remaining.recall.daysBefore3')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox 
                    checked={settings.reminder_1_day}
                    onCheckedChange={v => setSettings({ ...settings, reminder_1_day: v })}
                  />
                  <span className="text-xs font-semibold text-slate-700">{t('remaining.recall.daysBefore1')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox 
                    checked={settings.reminder_2_hours}
                    onCheckedChange={v => setSettings({ ...settings, reminder_2_hours: v })}
                  />
                  <span className="text-xs font-semibold text-slate-700">{t('remaining.recall.hoursBefore2')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox 
                    checked={settings.reminder_morning}
                    onCheckedChange={v => setSettings({ ...settings, reminder_morning: v })}
                  />
                  <span className="text-xs font-semibold text-slate-700">{t('remaining.recall.morningOfVisit')}</span>
                </div>
              </div>
            </div>

            {/* Asosiy xabar kanali va Fallback */}
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-700">{t('remaining.recall.mainChannel')}</Label>
              <Select 
                value={settings.default_channel || 'telegram_with_fallback'}
                onValueChange={v => setSettings({ ...settings, default_channel: v })}
              >
                <SelectTrigger className="h-10 rounded-xl bg-slate-50 border-slate-200 font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="telegram_with_fallback" className="text-xs font-bold">
                    {t('remaining.recall.channelTelegramFallback')}
                  </SelectItem>
                  <SelectItem value="sms" className="text-xs font-bold">
                    {t('remaining.recall.channelSms')}
                  </SelectItem>
                  <SelectItem value="telegram" className="text-xs font-bold">
                    {t('remaining.recall.channelTelegramOnly')}
                  </SelectItem>
                  <SelectItem value="both" className="text-xs font-bold">
                    {t('remaining.recall.channelBoth')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Smart Fallback Switch */}
            <div className="flex items-center justify-between p-3 bg-blue-50/60 rounded-xl border border-blue-200/80">
              <div>
                <p className="font-bold text-xs text-blue-900">{t('remaining.recall.smsFallbackTitle')}</p>
                <p className="text-[11px] text-blue-700/80">{t('remaining.recall.smsFallbackHint')}</p>
              </div>
              <Switch 
                checked={settings.fallback_sms !== false}
                onCheckedChange={v => setSettings({ ...settings, fallback_sms: v })}
              />
            </div>
            
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="outline" onClick={() => setSettingsOpen(false)} className="rounded-xl h-10 px-4 text-xs font-bold cursor-pointer">
                {t('common.cancel')}
              </Button>
              <Button 
                onClick={() => {
                  setSettingsOpen(false);
                  toast.success(t('remaining.recall.settingsSaved'));
                }} 
                className="rounded-xl h-10 px-5 text-xs font-black bg-[#00D084] hover:bg-[#00B875] text-white shadow-md border-none cursor-pointer"
              >
                {t('common.save')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Send Notification Modal */}
      <Dialog open={sendModalOpen} onOpenChange={setSendModalOpen}>
        <DialogContent className="sm:max-w-sm rounded-2xl p-5">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-slate-900">{t('remaining.recall.sendReminder')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            {selectedRecall && (
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                <p className="font-bold text-xs text-slate-900">{selectedRecall.patient_name}</p>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                  {selectedRecall.recall_date} {selectedRecall.recall_time} ({selectedRecall.reason || t('remaining.recall.checkupShort')})
                </p>
              </div>
            )}
            
            <p className="text-xs font-semibold text-slate-600">
              {t('remaining.recall.chooseChannel')}
            </p>
            
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                className="flex-col h-20 gap-2 rounded-xl border-slate-200 hover:border-blue-500 hover:bg-blue-50/50"
                onClick={() => sendNotification('telegram')}
                disabled={sending || !selectedRecall?.telegram_chat_id}
              >
                <MessageCircle className="w-6 h-6 text-blue-500" />
                <span className="text-xs font-bold">Telegram</span>
              </Button>
              <Button
                variant="outline"
                className="flex-col h-20 gap-2 rounded-xl border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50"
                onClick={() => sendNotification('sms')}
                disabled={sending || !selectedRecall?.patient_phone}
              >
                <Smartphone className="w-6 h-6 text-emerald-500" />
                <span className="text-xs font-bold">SMS</span>
              </Button>
            </div>
            
            {sending && (
              <div className="flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#1499AD]" />
                {t('technicians.smsModal.sending')}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteRecallId} onOpenChange={() => setDeleteRecallId(null)}>
        <AlertDialogContent className="rounded-2xl border-none shadow-3xl bg-white max-w-md p-6">
          <AlertDialogHeader>
            <div className="w-14 h-14 bg-rose-50 rounded-xl flex items-center justify-center text-rose-500 mb-3 mx-auto">
              <Trash2 className="w-7 h-7" />
            </div>
            <AlertDialogTitle className="text-xl font-bold text-slate-900 text-center uppercase tracking-tight">
              {t('common.confirmDelete')}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-500 text-center font-medium pt-1.5 text-sm">
              {t('remaining.recall.deleteConfirmBody')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-6 flex gap-3">
            <AlertDialogCancel className="h-10 rounded-xl border-slate-200 font-bold uppercase text-[10px] tracking-wider flex-1 m-0">
              {t('common.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteRecall} className="h-10 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold uppercase text-[10px] tracking-wider flex-1 m-0 shadow-md">
              {t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
