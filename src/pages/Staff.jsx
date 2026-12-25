import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useBackClose } from '@/hooks/useBackClose';
import { useRestorableState } from '@/hooks/useRestorableState';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Users, UserPlus, Trash2, Shield, Search, Pencil, Phone, Send,
  Calendar, Download, LayoutGrid, List, ChevronRight,
  Award, KeyRound, X, UserCheck, Percent, ShieldCheck,
  SlidersHorizontal, MoreHorizontal, Settings as SettingsIcon, CreditCard, Database, Bell, LogOut, Copy,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from '@/components/ui/dialog';
import { useTranslation } from '@/i18n/LanguageContext';
import { HeaderAction } from '@/components/layout/PageHeader';
import { toast } from 'sonner';
import { useFeature } from '@/hooks/useFeature';
import { useIsMobile } from '@/hooks/useIsMobile';
import { applyPhoneMask, cn, readPhoneMaskChange } from '@/lib/utils';
import { clinicStaffLoginUrl } from '@/lib/clinicLoginUrl';
import { copyTextSafe } from '@/lib/copyText';
import { crmAuthApi } from '@/api/supabaseClient';
import { isStepUpRequired } from '@/lib/credentialStepUpClient';
import { QUERY_KEYS } from '@/lib/queryKeys';
import { staffFieldErrors } from '@/lib/staffValidation';
import { setStaffOverride, clearStaffOverride } from '@/lib/staffOverrides';
import { PAGE_ACCESS, PAGE_KEY_BY_LABEL, readPageAccess } from '@/lib/pageAccess';
import { formatDoctorName } from '@/lib/displayText';
import { notifyScheduleSaved } from '@/lib/staffSchedule';
import { FINANCE_LIST_LIMIT, commissionShare, earnsCommission } from '@/lib/clinicFinance';
import { formatClinicDateWithWeekday } from '@/lib/clinicTime';
import { buildStaffDay, appointmentStatusText } from '@/lib/staffDay';
import {
  dateKey, todayISO, timeToMinutes, minutesToLabel, fmtMoney, fmtCompact,
  personName, initials, avatarTone, userPhoto, isIncomePayment, isCompletedStatus,
  isCancelledStatus, isInProgressStatus, matchStaff, isScheduledOn, scheduleHoursLabel, scheduleForDay,
  WEEK_LABELS, startOfWeek, addDays, isoDate, roleAccess, roleLabel,
} from '@/utils/clinicMetrics';

const DAY_MS = 86400000;

function tx(language, uz, ru, en) {
  if (language === 'ru') return ru;
  if (language === 'en') return en;
  return uz;
}

function currentClinicId() {
  try {
    return localStorage.getItem('current_clinic_id') || 'default_clinic';
  } catch {
    return 'default_clinic';
  }
}

async function copyStaffValue(value, label) {
  const copied = await copyTextSafe(value);
  if (copied) toast.success(`${label} nusxalandi`);
  else toast.error("Nusxalab bo'lmadi. Ma'lumotni qo'lda ko'chirib oling.");
}

function StaffLoginInfo({ language, clinicId }) {
  const loginUrl = clinicStaffLoginUrl();
  const id = String(clinicId || currentClinicId());
  const row = (label, value, testid) => (
    <div className="min-w-0" data-testid={testid}>
      <div className="mb-0.5 flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</span>
        <button
          type="button"
          onClick={() => copyStaffValue(value, label)}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-600"
        >
          <Copy className="h-3.5 w-3.5" />
          {tx(language, 'Nusxa', 'Копия', 'Copy')}
        </button>
      </div>
      <div className="break-all rounded-lg border border-slate-100 bg-white px-2.5 py-1.5 font-mono text-[12px] font-bold leading-snug text-slate-800">
        {value}
      </div>
    </div>
  );
  return (
    <div
      data-testid="staff-login-info"
      className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2.5"
    >
      <p className="text-[12px] font-semibold leading-snug text-slate-600">
        {tx(language, "Shifokor shu havola, Klinika ID, login va parol bilan kiradi.", 'Врач входит по этой ссылке, ID клиники, логину и паролю.', 'The doctor signs in with this link, clinic ID, login, and password.')}
      </p>
      {row(tx(language, 'CRM kirish havolasi', 'Ссылка для входа в CRM', 'CRM login URL'), loginUrl, 'staff-login-url')}
      {row(tx(language, 'Klinika ID', 'ID клиники', 'Clinic ID'), id, 'staff-clinic-id')}
    </div>
  );
}

function Avatar({ user, size = 48, className }) {
  const name = personName(user);
  const src = userPhoto(user);
  const dim = size >= 60 ? 'w-16 h-16 text-lg rounded-2xl' : size >= 44 ? 'w-12 h-12 text-sm rounded-2xl' : size >= 32 ? 'w-8 h-8 text-[11px] rounded-xl' : 'w-6 h-6 text-[9px] rounded-lg';
  return (
    <div className={cn('overflow-hidden flex items-center justify-center font-extrabold shrink-0', dim, avatarTone(name), className)}>
      {src ? <img src={src} alt="" className="w-full h-full object-cover" /> : initials(name)}
    </div>
  );
}

function StatusPill({ kind, label }) {
  const map = {
    busy: 'text-teal-700',
    off: 'text-amber-700',
    inactive: 'text-slate-400',
    on: 'text-emerald-600',
  };
  const dot = {
    busy: 'bg-[#1499AD]',
    off: 'bg-amber-500',
    inactive: 'bg-slate-300',
    on: 'bg-emerald-500',
  };
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[11px] font-bold whitespace-nowrap', map[kind] || map.on)}>
      <span className={cn('w-1.5 h-1.5 rounded-full', dot[kind] || dot.on)} />
      {label}
    </span>
  );
}

function DayTimeline({ appointments, nowMinutes }) {
  let start = 9 * 60;
  let end = 18 * 60;
  appointments.forEach((a) => {
    const t = timeToMinutes(a.time);
    if (t == null) return;
    const dur = Number(a.duration) || 30;
    if (t < start) start = Math.floor(t / 30) * 30;
    if (t + dur > end) end = Math.ceil((t + dur) / 30) * 30;
  });
  if (end <= start) end = start + 60;
  const span = end - start;
  const blocks = appointments.map((a, i) => {
    const t = timeToMinutes(a.time);
    if (t == null) return null;
    const dur = Number(a.duration) || 30;
    const left = Math.max(0, Math.min(98, ((t - start) / span) * 100));
    const width = Math.max(2, Math.min(100 - left, (dur / span) * 100));
    return { left, width, done: isCompletedStatus(a.status), id: a.id || i };
  }).filter(Boolean);
  const nowLeft = nowMinutes != null && nowMinutes >= start && nowMinutes <= end
    ? ((nowMinutes - start) / span) * 100
    : null;
  const mid = start + Math.round(span / 2);
  return (
    <div>
      <div className="relative h-2.5 rounded-md overflow-hidden bg-[repeating-linear-gradient(90deg,#E8EDF3_0_calc(11.111%-1px),#fff_calc(11.111%-1px)_11.111%)]">
        {blocks.map((b) => (
          <i
            key={b.id}
            className={cn('absolute top-0 bottom-0 rounded-[3px]', b.done ? 'bg-teal-700/75' : 'bg-[#1499AD]')}
            style={{ left: `${b.left}%`, width: `${b.width}%` }}
          />
        ))}
        {nowLeft != null && (
          <span className="absolute -top-1 bottom-[-4px] w-0.5 bg-rose-500" style={{ left: `${nowLeft}%` }}>
            <span className="absolute -top-1 -left-[2px] w-1.5 h-1.5 rounded-full bg-rose-500" />
          </span>
        )}
      </div>
      <div className="flex justify-between text-[9.5px] font-semibold text-slate-400 mt-1">
        <span>{minutesToLabel(start)}</span>
        <span>{minutesToLabel(mid)}</span>
        <span>{minutesToLabel(end)}</span>
      </div>
    </div>
  );
}

function WeekChips({ flags, todayJs, onToggle }) {
  return (
    <div className="flex gap-1">
      {WEEK_LABELS.map((d) => {
        const on = !!flags[d.js];
        const cls = cn(
          'flex-1 text-center text-[10.5px] py-1 rounded-md border transition-colors',
          on
            ? 'bg-teal-600 border-teal-600 text-white font-extrabold'
            : 'bg-slate-100 border-slate-200 text-slate-400 font-semibold line-through decoration-slate-400',
          d.js === todayJs && 'outline outline-1 outline-[#1499AD] -outline-offset-1',
          onToggle && (on ? 'cursor-pointer hover:bg-teal-700' : 'cursor-pointer hover:bg-slate-200')
        );
        if (!onToggle) return <span key={d.js} className={cls}>{d.short}</span>;
        return (
          <button
            key={d.js}
            type="button"
            onClick={(e) => { e.stopPropagation(); onToggle(d.js); }}
            title={on ? `${d.short}: ish kuni — bosib dam olish kuni qiling` : `${d.short}: dam olish kuni — bosib ish kuni qiling`}
            aria-label={`${d.short}: ${on ? 'ish kuni' : 'dam olish kuni'}`}
            aria-pressed={on}
            className={cls}
          >
            {d.short}
          </button>
        );
      })}
    </div>
  );
}

export default function Staff() {
  const { t, language } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const phone = useIsMobile(641);
  const inMobileShell = useIsMobile(1024);
  const { logout, user: authUser } = useAuth();
  const canSeeStaffPasswords = authUser?.role === 'admin' || authUser?.role === 'owner';
  const hasStaffAccess = useFeature('staff');

  const [users, setUsers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useRestorableState('search', '');
  const [roleFilter, setRoleFilter] = useRestorableState('roleFilter', 'all');
  const [statusFilter, setStatusFilter] = useRestorableState('statusFilter', 'all');
  const [sortKey, setSortKey] = useRestorableState('sortKey', 'revenue');
  const [view, setView] = useRestorableState('view', () => localStorage.getItem('myclinic_staff_view') || 'grid');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [credentialsModal, setCredentialsModal] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [detailTab, setDetailTab] = useRestorableState('detailTab', 'general');
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const [newStaff, setNewStaff] = useState({
    full_name: '', username: '', password: '', phone: '', specialty: 'Stomatolog', role: 'doctor', commission: 30,
  });
  const [staffErrors, setStaffErrors] = useState({});
  const [editingStaff, setEditingStaff] = useState(null);
  const [editStaffForm, setEditStaffForm] = useState({
    full_name: '', username: '', password: '', phone: '', specialty: 'Stomatolog', role: 'doctor', commission: 30,
  });
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [focusRole, setFocusRole] = useState(false);
  const [staffSecrets, setStaffSecrets] = useState({});

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [allUsers, pays, appts] = await Promise.all([
        base44.entities.User.list('name', 100),
        base44.entities.Payment.list('-date', FINANCE_LIST_LIMIT),
        base44.entities.Appointment.list('-date', 500),
      ]);
      setUsers(allUsers || []);
      setPayments(pays || []);
      setAppointments(appts || []);
      setLoading(false);
      const planList = await base44.entities.TreatmentPlan.list('-created_date', FINANCE_LIST_LIMIT).catch(() => []);
      setPlans(planList || []);
    } catch (error) {
      console.error('Staff loading error:', error);
      toast.error(t('staff.addError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (!canSeeStaffPasswords) return undefined;
    let cancelled = false;
    (async () => {
      const result = await crmAuthApi('staff-credentials', { auth: true, body: {} });
      if (cancelled || result.status !== 200 || !result.data?.ok) return;
      const next = {};
      (result.data.staff || []).forEach((row) => {
        next[row.user_id] = {
          user_id: row.user_id,
          hasRecoverablePassword: !!(row.hasRecoverablePassword || row.recoverable),
          canReveal: row.canReveal !== false,
        };
      });
      setStaffSecrets(next);
    })();
    return () => { cancelled = true; };
  }, [canSeeStaffPasswords, credentialsModal]);

  useEffect(() => {
    if (!isEditModalOpen || !focusRole) return undefined;
    const timer = setTimeout(() => document.getElementById('staff-role-select')?.focus(), 220);
    return () => clearTimeout(timer);
  }, [isEditModalOpen, focusRole]);

  useEffect(() => {
    if (!detailId) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') setDetailId(null); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [detailId]);

  const now = new Date();
  const today = todayISO();
  const todayJs = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const weekStart = startOfWeek(now);

  const cards = useMemo(() => {
    const byId = new Map();
    users.forEach((raw) => {
      const u = { ...raw };
      if (typeof u.workingHours === 'string') {
        try { u.workingHours = JSON.parse(u.workingHours); } catch { u.workingHours = null; }
      }
      const name = personName(u);
      byId.set(String(u.id), {
        user: u,
        id: u.id,
        name,
        username: u.username || '',
        phone: u.phone || '',
        role: u.role || 'doctor',
        specialty: u.specialty || '',
        commission: Number(u.commission_rate ?? u.commission ?? 0),
        inactive: u.is_active === false,
        scheduleKnown: u.workingHours && typeof u.workingHours === 'object' && Object.keys(u.workingHours).length > 0,
        scheduledToday: isScheduledOn(u.workingHours, todayJs),
        appointments: 0,
        completed: 0,
        revenue: 0,
        patientIds: new Set(),
        todayAppts: [],
        weekdayHits: new Set(),
        weekCounts: {},
      });
    });

    const bump = (record) => {
      const staff = matchStaff(record, users);
      if (!staff) return null;
      return byId.get(String(staff.id)) || null;
    };

    payments.forEach((p) => {
      if (!isIncomePayment(p)) return;
      const staff = matchStaff(p, users);
      const row = staff ? byId.get(String(staff.id)) : null;
      if (!row) return;
      row.revenue += Number(p.amount) || 0;
      row.paymentCount = (row.paymentCount || 0) + 1;
      if (p.patient_id) row.patientIds.add(p.patient_id);
      if (earnsCommission(staff)) row.shareValue = (row.shareValue || 0) + commissionShare(p, staff);
    });

    appointments.forEach((a) => {
      const row = bump(a);
      if (!row) return;
      const cancelled = isCancelledStatus(a.status);
      if (!cancelled) row.appointments += 1;
      if (isCompletedStatus(a.status)) row.completed += 1;
      if (a.patient_id) row.patientIds.add(a.patient_id);
      const dk = dateKey(a.date);
      if (dk && !cancelled) {
        const dt = new Date(`${dk}T12:00:00`);
        if (!Number.isNaN(dt.getTime())) row.weekdayHits.add(dt.getDay());
        const diff = Math.round((dt - weekStart) / DAY_MS);
        if (diff >= 0 && diff < 7) row.weekCounts[dk] = (row.weekCounts[dk] || 0) + 1;
      }
      if (dk === today && !cancelled) row.todayAppts.push(a);
    });

    byId.forEach((row) => {
      row.todayAppts.sort((a, b) => (timeToMinutes(a.time) || 0) - (timeToMinutes(b.time) || 0));
      row.patients = row.patientIds.size;
      row.completion = row.appointments ? Math.round((row.completed / row.appointments) * 100) : 0;
      row.share = Math.round(row.shareValue || 0);
      row.avgCheck = row.paymentCount > 0 ? Math.round(row.revenue / row.paymentCount) : 0;

      const busy = row.todayAppts.some((a) => {
        if (isCompletedStatus(a.status) || isCancelledStatus(a.status)) return false;
        const t0 = timeToMinutes(a.time);
        if (t0 == null) return isInProgressStatus(a.status);
        const dur = Number(a.duration) || 30;
        if (isInProgressStatus(a.status)) return true;
        return nowMinutes >= t0 && nowMinutes < t0 + dur;
      });
      if (row.inactive) row.presence = 'inactive';
      else if (busy) row.presence = 'busy';
      else if (row.scheduledToday === false) row.presence = 'off';
      else row.presence = 'on';
      row.atWork = !row.inactive && (row.scheduledToday === true || row.todayAppts.length > 0 || busy);

      const flags = {};
      WEEK_LABELS.forEach((d) => {
        const scheduled = isScheduledOn(row.user.workingHours, d.js);
        if (scheduled != null) flags[d.js] = scheduled;
        else flags[d.js] = row.weekdayHits.has(d.js);
      });
      row.dayFlags = flags;

      const upcoming = row.todayAppts.find((a) => {
        if (isCompletedStatus(a.status) || isCancelledStatus(a.status)) return false;
        const t0 = timeToMinutes(a.time);
        if (t0 == null) return true;
        return t0 + (Number(a.duration) || 30) > nowMinutes;
      });
      row.nextAppt = upcoming || null;
    });

    return Array.from(byId.values());
  }, [users, payments, appointments, today, todayJs, nowMinutes, weekStart]);

  const topEarnerId = useMemo(() => {
    const ranked = cards.filter((c) => c.revenue > 0).sort((a, b) => b.revenue - a.revenue || b.completed - a.completed);
    return ranked[0]?.id || null;
  }, [cards]);

  const revenueRank = useMemo(() => {
    const m = new Map();
    cards.filter((c) => c.revenue > 0).sort((a, b) => b.revenue - a.revenue || b.completed - a.completed).forEach((c, i) => m.set(String(c.id), i + 1));
    return m;
  }, [cards]);

  const counts = useMemo(() => ({
    all: cards.length,
    doctor: cards.filter((c) => c.role === 'doctor').length,
    admin: cards.filter((c) => c.role === 'admin').length,
    receptionist: cards.filter((c) => c.role === 'receptionist').length,
  }), [cards]);

  const todayAppointments = useMemo(
    () => appointments.filter((a) => dateKey(a.date) === today && !isCancelledStatus(a.status)),
    [appointments, today]
  );
  const todayDone = todayAppointments.filter((a) => isCompletedStatus(a.status)).length;
  const workingToday = cards.filter((c) => c.atWork);
  const busyCount = cards.filter((c) => c.presence === 'busy').length;
  const doctorCount = counts.doctor;
  const adminCount = counts.admin;
  const receptionCount = counts.receptionist;
  const totalIncome = payments.filter(isIncomePayment).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const totalShare = cards.reduce((s, c) => s + c.share, 0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = cards.filter((c) => {
      if (roleFilter === 'doctor' && c.role !== 'doctor') return false;
      if (roleFilter === 'admin' && c.role !== 'admin') return false;
      if (roleFilter === 'receptionist' && c.role !== 'receptionist') return false;
      if (statusFilter === 'active' && c.presence !== 'on') return false;
      if (statusFilter === 'busy' && c.presence !== 'busy') return false;
      if (statusFilter === 'off' && c.presence !== 'off') return false;
      if (statusFilter === 'inactive' && c.presence !== 'inactive') return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q)
        || c.username.toLowerCase().includes(q)
        || String(c.phone).toLowerCase().includes(q);
    });
    list = [...list].sort((a, b) => {
      if (sortKey === 'name') return a.name.localeCompare(b.name, 'uz');
      if (sortKey === 'appointments') return b.appointments - a.appointments || b.revenue - a.revenue;
      if (sortKey === 'commission') return b.commission - a.commission || b.revenue - a.revenue;
      return b.revenue - a.revenue || b.appointments - a.appointments;
    });
    return list;
  }, [cards, search, roleFilter, statusFilter, sortKey]);

  const detail = cards.find((c) => String(c.id) === String(detailId)) || null;

  const openCreate = (e) => {
    if (!hasStaffAccess) {
      e?.preventDefault?.();
      toast.error("Yangi xodim qo'shish uchun PRO ta'rifiga o'ting!");
      return false;
    }
    return true;
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    const errors = staffFieldErrors(newStaff, { requirePassword: true });
    setStaffErrors(errors);
    if (Object.keys(errors).length) return;
    try {
      const clinicId = currentClinicId();
      const cleanUsername = newStaff.username.toLowerCase().replace(/\s+/g, '');
      const existing = users.find((u) => (u.username || '').toLowerCase() === cleanUsername);
      if (existing) {
        setStaffErrors({ username: t('staff.usernameTaken') || 'Bu login band' });
        return;
      }
      await base44.auth.addUser({
        id: `user-${Math.random().toString(36).substring(2, 9)}`,
        name: newStaff.full_name,
        username: cleanUsername,
        password: newStaff.password,
        phone: applyPhoneMask(newStaff.phone),
        specialty: newStaff.specialty,
        role: newStaff.role,
        commission_rate: Number(newStaff.commission || 0),
        clinic_id: clinicId,
      });
      toast.success(t('staff.addSuccessDetail'));
      setIsModalOpen(false);
      setStaffErrors({});
      setCredentialsModal({
        name: newStaff.full_name,
        clinicId,
        username: cleanUsername,
        password: newStaff.password,
      });
      setNewStaff({ full_name: '', username: '', password: '', phone: '', specialty: 'Stomatolog', role: 'doctor', commission: 30 });
      await loadData();
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.doctors });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    } catch (error) {
      console.error('Add staff error:', error);
      setStaffErrors({ form: error.message || t('common.error') });
    }
  };

  const handleDeleteStaff = async (id, name) => {
    if (!confirm(t('staff.deleteConfirm', { name }))) return;
    try {
      await base44.auth.deleteUser(id);
      toast.success(t('staff.deleteSuccess'));
      if (String(detailId) === String(id)) setDetailId(null);
      loadData();
    } catch {
      toast.error(t('common.error'));
    }
  };

  const handleOpenEditStaff = (user, opts = {}) => {
    setEditingStaff(user);
    setEditStaffForm({
      full_name: user.full_name || user.name || '',
      username: user.username || '',
      password: '',
      phone: user.phone || '',
      specialty: user.specialty || 'Stomatolog',
      role: user.role || 'doctor',
      commission: user.commission_rate ?? user.commission ?? 30,
    });
    setFocusRole(!!opts.focusRole);
    setIsEditModalOpen(true);
  };

  const openSchedule = (card, extra = {}) => {
    setDetailId(null);
    navigate('/appointments', { state: { doctorId: card.id, doctorName: card.name, ...extra } });
  };

  // "Qabullar" → shu shifokorning barcha qabullari (kartadagi son bekor qilinganlarni hisoblamaydi)
  const openDoctorAppointments = (card) => openSchedule(card, { listPeriod: 'all', excludeCancelled: true });

  // "Bemorlar soni" → Bemorlar sahifasi shu shifokor bo'yicha filtrlangan
  const openDoctorPatients = (card) => {
    setDetailId(null);
    navigate('/patients', {
      state: {
        doctorFilter: {
          id: card.id,
          name: card.name,
          patientIds: Array.from(card.patientIds || []).map(String),
        },
      },
    });
  };

  // Saves user fields, re-reads the row from the database and only reports success when it really
  // stored them. If the database does not keep the value, it is remembered on this device and the
  // user is told so (instead of a green toast followed by a revert after reload).
  const persistStaffFields = async (card, patch, matches) => {
    let verified = false;
    try {
      await base44.auth.updateUser(card.id, patch);
      const fresh = await base44.auth.readUserFresh(card.id);
      verified = !!fresh && !!matches(fresh);
    } catch (error) {
      console.error('Staff save error:', error);
    }
    if (verified) clearStaffOverride(card.id, Object.keys(patch));
    else setStaffOverride(card.id, patch);
    try {
      const fresh = await base44.entities.User.list('name', 100);
      setUsers(fresh || []);
    } catch (error) {
      console.error('Staff refetch error:', error);
    }
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.doctors });
    queryClient.invalidateQueries({ queryKey: ['users'] });
    return verified;
  };

  // Kirish huquqlari: sahifa ruxsatini saqlash (Sidebar va marshrutlar shu qiymatni o'qiydi)
  const toggleAccess = async (card, pageKey, next) => {
    if (!card?.user || card.role === 'admin') return;
    const page_access = { ...readPageAccess(card.user), [pageKey]: next };
    setUsers((prev) => prev.map((u) => (String(u.id) === String(card.id) ? { ...u, page_access } : u)));
    const label = PAGE_ACCESS.find((p) => p.key === pageKey)?.label || pageKey;
    const verified = await persistStaffFields(card, { page_access }, (fresh) => readPageAccess(fresh)[pageKey] === next);
    if (verified) toast.success(`${card.name}: ${label} — ${next ? 'ruxsat berildi' : 'yopildi'}`);
    else toast.warning(`${card.name}: ${label} faqat shu qurilmada saqlandi (bazada users.notes ustuni yo'q)`);
  };

  // Du–Ya tugmalari: ish kunini almashtirish va saqlash
  const toggleWorkingDay = async (card, jsDay) => {
    const WEEKDAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const prevWh = card.user.workingHours && typeof card.user.workingHours === 'object' ? card.user.workingHours : {};
    const wh = { ...prevWh };
    // Jadval umuman kiritilmagan bo'lsa, ko'rinib turgan holatni boshqa kunlar uchun ham saqlab qo'yamiz
    WEEK_LABELS.forEach((d) => {
      if (!scheduleForDay(wh, d.js)) {
        wh[String(d.js)] = { active: !!card.dayFlags?.[d.js], start: '09:00', end: '18:00' };
      }
    });
    const key = [jsDay, String(jsDay), WEEKDAY_KEYS[jsDay]].find((k) => wh[k] && typeof wh[k] === 'object') ?? String(jsDay);
    const day = { start: '09:00', end: '18:00', ...(wh[key] || {}) };
    const currentlyOn = isScheduledOn(wh, jsDay) ?? !!card.dayFlags?.[jsDay];
    const nextOn = !currentlyOn;
    if ('isOpen' in day && !('active' in day)) day.isOpen = nextOn; else day.active = nextOn;
    wh[key] = day;

    const label = WEEK_LABELS.find((d) => d.js === jsDay)?.short || '';
    setUsers((prev) => prev.map((u) => (String(u.id) === String(card.id) ? { ...u, workingHours: wh } : u)));
    try {
      const sameDays = (fresh) => {
        let stored = fresh.workingHours;
        if (typeof stored === 'string') { try { stored = JSON.parse(stored); } catch { stored = null; } }
        return WEEK_LABELS.every((d) => isScheduledOn(stored, d.js) === isScheduledOn(wh, d.js));
      };
      const verified = await persistStaffFields(card, { workingHours: wh }, sameDays);
      const msg = `${card.name}: ${label} — ${nextOn ? 'ish kuni' : 'dam olish kuni'}`;
      if (verified) {
        notifyScheduleSaved();
        toast.success(msg);
      }
      else toast.warning(`${msg} (faqat shu qurilmada saqlandi — bazada users.notes ustuni yo'q)`);
    } catch (error) {
      console.error('Toggle working day error:', error);
      setUsers((prev) => prev.map((u) => (String(u.id) === String(card.id) ? { ...u, workingHours: prevWh } : u)));
      toast.error("Ish kunini saqlashda xatolik yuz berdi");
    }
  };

  const followLink = (url) => {
    const anchor = document.createElement('a');
    anchor.href = url;
    if (/^https?:/i.test(url)) {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    }
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const handleUpdateStaff = async (e) => {
    e.preventDefault();
    if (!editStaffForm.full_name || !editStaffForm.username) {
      toast.error(t('staff.fillAll'));
      return;
    }
    try {
      const cleanUsername = editStaffForm.username.toLowerCase().replace(/\s+/g, '');
      const updatedData = {
        name: editStaffForm.full_name.trim(),
        full_name: editStaffForm.full_name.trim(),
        username: cleanUsername,
        phone: applyPhoneMask(editStaffForm.phone || ''),
        specialty: editStaffForm.specialty?.trim() || 'Stomatolog',
        role: editStaffForm.role || 'doctor',
        commission_rate: Number(editStaffForm.commission || 0),
      };
      if (editStaffForm.password && editStaffForm.password.trim()) {
        if (editStaffForm.password.trim().length < 8) {
          toast.error(t('settings.staff.errorMinPassword') || "Parol kamida 8 ta belgidan iborat bo'lishi kerak!");
          return;
        }
        updatedData.password = editStaffForm.password.trim();
      }
      await base44.auth.updateUser(editingStaff.id, updatedData);
      toast.success(t('settings.staff.doctorUpdated') || "Xodim ma'lumotlari muvaffaqiyatli yangilandi!");
      setIsEditModalOpen(false);
      setEditingStaff(null);
      loadData();
    } catch (error) {
      console.error('Update staff error:', error);
      toast.error(error.message || t('common.error'));
    }
  };

  const exportCsv = () => {
    const headers = ['Ism', 'Login', 'Telefon', 'Lavozim', 'Mutaxassislik', 'Holat', 'Komissiya %', 'Qabullar', 'Bajarilgan', 'Tushum'];
    const rows = filtered.map((c) => [
      `"${c.name.replace(/"/g, '""')}"`,
      c.username,
      `"${c.phone}"`,
      roleLabel(c.role, 'uz'),
      `"${(c.specialty || '').replace(/"/g, '""')}"`,
      presenceLabel(c.presence, 'uz'),
      c.commission,
      c.appointments,
      c.completed,
      c.revenue,
    ].join(','));
    const csv = `\uFEFF${[headers.join(','), ...rows].join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Xodimlar_${today}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('Xodimlar ro\'yxati yuklab olindi');
  };

  const callUser = (user) => {
    const phone = String(user.phone || '').trim();
    if (!phone) {
      toast.error(tx(language, 'Telefon raqami kiritilmagan', 'Телефон не указан', 'No phone number'));
      return;
    }
    followLink(`tel:${phone}`);
  };

  const messageUser = (user) => {
    const handle = String(user.telegram_username || user.telegram || '').replace(/^@/, '').trim();
    if (handle) {
      followLink(`https://t.me/${handle}`);
      return;
    }
    const phone = String(user.phone || '').trim();
    if (phone) {
      followLink(`sms:${phone}`);
      return;
    }
    toast.error(tx(language, 'Telegram yoki telefon topilmadi', 'Нет Telegram или телефона', 'No Telegram or phone'));
  };

  const openDetail = (id, tab = 'general') => {
    setDetailTab(tab);
    setDetailId(id);
  };

  const presenceLabel = (kind, lang = language) => {
    const labels = {
      on: tx(lang, 'Faol', 'Активен', 'Active'),
      busy: tx(lang, 'Qabulda', 'На приёме', 'In visit'),
      off: tx(lang, 'Ishda emas', 'Не на смене', 'Off today'),
      inactive: tx(lang, 'Nofaol', 'Неактивен', 'Inactive'),
    };
    return labels[kind] || labels.on;
  };

  const roleTabs = [
    { id: 'all', label: tx(language, 'Hammasi', 'Все', 'All'), count: counts.all },
    { id: 'doctor', label: tx(language, 'Shifokorlar', 'Врачи', 'Doctors'), count: counts.doctor },
    { id: 'admin', label: tx(language, 'Adminlar', 'Админы', 'Admins'), count: counts.admin },
    { id: 'receptionist', label: tx(language, 'Qabulxona', 'Регистратура', 'Reception'), count: counts.receptionist },
  ];

  const splitTotal = Math.max(1, doctorCount + adminCount + receptionCount);
  const anySchedule = cards.some((c) => c.scheduleKnown);
  const workingHint = anySchedule
    ? tx(language, 'jadval bo\'yicha', 'по графику', 'from schedule')
    : tx(language, 'bugungi qabul bo\'yicha', 'по сегодняшним приёмам', 'from today\'s visits');

  const setViewMode = (mode) => {
    setView(mode);
    localStorage.setItem('myclinic_staff_view', mode);
  };

  return (
    <div className={cn('min-w-0 max-w-full', inMobileShell && 'px-4', phone && 'pb-4')}>
      <div className="mb-4 flex min-w-0 items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex min-w-0 items-center gap-2 text-[22px] font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            {!phone && <Users className="h-5 w-5 shrink-0 text-emerald-600" />}
            <span className="truncate">{phone ? tx(language, 'Xodimlar', 'Сотрудники', 'Staff') : (t('staff.title') || 'Xodimlar va Shifokorlar')}</span>
          </h1>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {phone
              ? tx(language, 'Klinika jamoasi va kirish huquqlari', 'Команда клиники и доступы', 'Clinic team and access')
              : (t('staff.subtitle') || 'Klinika jamoasi, ish jadvali, komissiya va kirish huquqlari')}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {phone && (
            <HeaderAction
              icon={UserPlus}
              ariaLabel={tx(language, 'Yangi xodim', 'Новый сотрудник', 'New staff')}
              onClick={() => { if (openCreate()) setIsModalOpen(true); }}
            />
          )}
          {!phone && <button type="button" onClick={exportCsv} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <Download className="h-4 w-4" />
            Excel
          </button>}
          {!phone && (
            <Dialog open={isModalOpen} onOpenChange={(open) => { if (open && !openCreate()) return; setIsModalOpen(open); }}>
              <DialogTrigger asChild>
                <HeaderAction
                  icon={UserPlus}
                  ariaLabel={`${t('staff.addNew')}${hasStaffAccess ? '' : ' (PRO)'}`}
                  className={hasStaffAccess ? undefined : 'bg-slate-400 hover:bg-slate-500'}
                  onClick={(e) => { if (!hasStaffAccess) { e.preventDefault(); openCreate(e); } }}
                />
              </DialogTrigger>
              {renderCreateForm()}
            </Dialog>
          )}
        </div>
      </div>

      {phone ? (
        <>
          <div className="sticky top-0 z-20 -mx-4 px-4 py-2.5 bg-[#F8FAFC]/95 backdrop-blur-md space-y-2.5">
            <div className={cn('grid gap-2', roleTabs.filter((tb) => tb.id === 'all' || tb.count > 0).length > 3 ? 'grid-cols-4' : 'grid-cols-3')}>
              {roleTabs.filter((tb) => tb.id === 'all' || tb.count > 0).map((tab) => (
                <button key={tab.id} type="button" onClick={() => setRoleFilter(tab.id)}
                  className={cn('min-h-[44px] px-1 rounded-xl border text-[13px] font-semibold whitespace-nowrap truncate',
                    roleFilter === tab.id ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-white text-slate-600 border-slate-200')}>
                  {tab.id === 'all' ? tx(language, 'Barchasi', 'Все', 'All') : tab.id === 'admin' ? tx(language, 'Administrator', 'Админ', 'Admin') : tab.label} ({tab.count})
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input value={search} onChange={(e) => setSearch(e.target.value)}
                  placeholder={tx(language, 'Ism, login yoki telefon orqali qidirish…', 'Имя, логин или телефон…', 'Name, login or phone…')}
                  className="w-full h-12 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-[14px] outline-none focus:border-[#1499AD]" />
              </div>
              <button type="button" aria-label="Filtr" onClick={() => setShowMobileFilters((v) => !v)} className={cn('w-12 h-12 rounded-xl border grid place-items-center', showMobileFilters ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-white text-slate-600')}>
                <SlidersHorizontal className="w-5 h-5" />
              </button>
            </div>
            {showMobileFilters && (
              <div className="grid grid-cols-2 gap-2">
                <FilterSelect label={tx(language, 'Holat', 'Статус', 'Status')} value={statusFilter} onChange={setStatusFilter} options={statusOptions(language)} />
                <FilterSelect label={tx(language, 'Saralash', 'Сортировка', 'Sort')} value={sortKey} onChange={setSortKey} options={sortOptions(language)} />
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-4">
            <article className="bg-white border border-slate-200/80 rounded-2xl p-3.5 shadow-sm min-w-0">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{tx(language, 'Jami xodimlar', 'Всего сотрудников', 'Total staff')}</span>
                <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 grid place-items-center"><Users className="w-4 h-4" /></span>
              </div>
              <div className="text-[26px] font-extrabold tracking-tight mt-2 leading-none">{cards.length}</div>
              <div className="flex h-1.5 rounded overflow-hidden bg-slate-100 gap-0.5 mt-2.5">
                {doctorCount > 0 && <i className="block h-full bg-blue-500" style={{ width: `${(doctorCount / splitTotal) * 100}%` }} />}
                {adminCount > 0 && <i className="block h-full bg-amber-500" style={{ width: `${(adminCount / splitTotal) * 100}%` }} />}
                {receptionCount > 0 && <i className="block h-full bg-violet-500" style={{ width: `${(receptionCount / splitTotal) * 100}%` }} />}
              </div>
              <div className="text-[11.5px] text-slate-500 mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="inline-flex items-center gap-1"><i className="w-1.5 h-1.5 rounded-full bg-blue-500" />{doctorCount} {tx(language, 'shifokor', 'врач', 'doctors')}</span>
                <span className="inline-flex items-center gap-1"><i className="w-1.5 h-1.5 rounded-full bg-amber-500" />{adminCount} {tx(language, 'administrator', 'админ', 'admin')}</span>
                {receptionCount > 0 && <span className="inline-flex items-center gap-1"><i className="w-1.5 h-1.5 rounded-full bg-violet-500" />{receptionCount} {tx(language, 'registratura', 'регистратура', 'reception')}</span>}
              </div>
            </article>
            <article className="bg-white border border-slate-200/80 rounded-2xl p-3.5 shadow-sm min-w-0">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{tx(language, 'Bugun ishda', 'Сегодня на смене', 'On duty today')}</span>
                <span className="w-8 h-8 rounded-lg bg-teal-50 text-[#1499AD] grid place-items-center"><UserCheck className="w-4 h-4" /></span>
              </div>
              <div className="text-[26px] font-extrabold tracking-tight mt-2 leading-none">{loading ? <span className="inline-block h-7 w-16 rounded bg-slate-200 animate-pulse" /> : <>{workingToday.length} <small className="text-sm text-slate-400 font-bold">/ {cards.length}</small></>}</div>
              <div className="flex items-center gap-2 mt-2 text-[11.5px] text-slate-500 min-w-0">
                <div className="flex">
                  {workingToday.slice(0, 4).map((c) => (
                    <Avatar key={c.id} user={c.user} size={24} className="ring-2 ring-white -ml-1.5 first:ml-0" />
                  ))}
                </div>
                <span className="truncate">{busyCount ? `${busyCount} ${tx(language, 'tasi qabulda', 'на приёме', 'in a visit')}` : workingHint}</span>
              </div>
            </article>
            <article className="bg-white border border-slate-200/80 rounded-2xl p-3.5 shadow-sm min-w-0">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{tx(language, 'Bugungi qabullar', 'Приёмы сегодня', 'Visits today')}</span>
                <span className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 grid place-items-center"><Calendar className="w-4 h-4" /></span>
              </div>
              <div className="text-[26px] font-extrabold tracking-tight mt-2 leading-none">{loading ? <span className="inline-block h-7 w-10 rounded bg-slate-200 animate-pulse" /> : todayAppointments.length}</div>
              <p className="text-[11.5px] text-slate-500 mt-2">{todayDone} {tx(language, 'yakunlandi', 'завершено', 'completed')} · {Math.max(0, todayAppointments.length - todayDone)} {tx(language, 'kutilmoqda', 'ожидается', 'waiting')}</p>
            </article>
            <article className="bg-white border border-slate-200/80 rounded-2xl p-3.5 shadow-sm min-w-0">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{tx(language, 'Shifokorlar ulushi (komissiya)', 'Доля врачей', 'Doctors\' share')}</span>
                <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 grid place-items-center"><Percent className="w-4 h-4" /></span>
              </div>
              <div className="text-[22px] font-extrabold tracking-tight mt-2 leading-none break-all">{loading ? <span className="inline-block h-7 w-24 rounded bg-slate-200 animate-pulse" /> : fmtMoney(totalShare)}</div>
              <p className="text-[11.5px] text-slate-500 mt-2 leading-snug">{fmtMoney(totalIncome)} {tx(language, 'tushumdan hisoblangan', 'от выручки', 'of revenue')}</p>
            </article>
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-3.5 min-w-0">
            <div className="flex bg-slate-100/80 p-1 rounded-xl border border-slate-200/80 overflow-x-auto no-scrollbar max-w-full">
              {roleTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleFilter(tab.id)}
                  className={cn('h-8 px-3 rounded-lg text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5', roleFilter === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500')}
                >
                  {tab.label}
                  <span className={cn('text-[10px] px-1.5 rounded-md', roleFilter === tab.id ? 'bg-slate-100 text-slate-600' : 'text-slate-400')}>{tab.count}</span>
                </button>
              ))}
            </div>
            <div className="relative flex-1 min-w-[180px] max-w-[300px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tx(language, 'Ism, login yoki telefon…', 'Имя, логин или телефон…', 'Name, login or phone…')}
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-[#1499AD]"
              />
            </div>
            <div className="flex-1" />
            <FilterSelect label={tx(language, 'Holat', 'Статус', 'Status')} value={statusFilter} onChange={setStatusFilter} options={statusOptions(language)} />
            <FilterSelect label={tx(language, 'Saralash', 'Сортировка', 'Sort')} value={sortKey} onChange={setSortKey} options={sortOptions(language)} />
            <div className="flex bg-slate-100/80 p-1 rounded-xl border border-slate-200/80">
              <button type="button" onClick={() => setViewMode('grid')} className={cn('h-7 w-8 rounded-lg grid place-items-center', view === 'grid' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-400')} aria-label="Grid">
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => setViewMode('list')} className={cn('h-7 w-8 rounded-lg grid place-items-center', view === 'list' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-400')} aria-label="List">
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </>
      )}

      {loading && (
        <div className="grid grid-cols-1 min-[1100px]:grid-cols-2 min-[1380px]:grid-cols-3 gap-3.5">
          {[0, 1, 2].map((i) => <div key={i} className="h-64 rounded-2xl bg-white border border-slate-100 animate-pulse" />)}
        </div>
      )}

      {!loading && filtered.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center">
          <Users className="w-8 h-8 text-slate-200 mx-auto mb-3" />
          <p className="text-slate-500 font-medium">{t('staff.noStaff')}</p>
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div className={cn(phone || view === 'list' ? 'flex flex-col gap-2.5' : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5', phone && 'pb-2')}>
          {phone && filtered.map((c) => (
            <PhoneStaffRow key={c.id} card={c} rank={revenueRank.get(String(c.id))} language={language} presenceLabel={presenceLabel(c.presence)} onOpen={() => openDetail(c.id)} />
          ))}
          {!phone && filtered.map((c) => (
            <StaffCard
              key={c.id}
              card={c}
              phone={phone}
              compact={view === 'list' && !phone}
              lead={String(c.id) === String(topEarnerId)}
              selected={String(detailId) === String(c.id)}
              language={language}
              presenceLabel={presenceLabel(c.presence)}
              todayJs={todayJs}
              nowMinutes={nowMinutes}
              onOpen={() => openDetail(c.id)}
              onEdit={() => handleOpenEditStaff(c.user)}
              onCall={() => callUser(c.user)}
              onMessage={() => messageUser(c.user)}
              onSchedule={() => openSchedule(c)}
              onPerms={() => handleOpenEditStaff(c.user, { focusRole: true })}
              onToggleDay={(js) => toggleWorkingDay(c, js)}
              onOpenAppointments={() => openDoctorAppointments(c)}
              onOpenPatients={() => openDoctorPatients(c)}
            />
          ))}
        </div>
      )}

      {phone && (
        <section className="mt-5 pb-28" data-testid="staff-settings">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h2 className="text-[22px] font-extrabold text-slate-900">{tx(language, 'Sozlamalar', 'Настройки', 'Settings')}</h2>
              <p className="text-[13px] text-slate-500">{tx(language, 'Tizim sozlamalari va boshqaruv', 'Системные настройки', 'System settings')}</p>
            </div>
            <button type="button" onClick={() => logout?.()} className="min-h-[44px] px-2 text-rose-600 text-[14px] font-semibold inline-flex items-center gap-1.5"><LogOut className="w-5 h-5" />{tx(language, 'Chiqish', 'Выход', 'Log out')}</button>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              [SettingsIcon, 'bg-blue-50 text-blue-600', tx(language, 'Klinika sozlamalari', 'Настройки клиники', 'Clinic settings'), tx(language, "Umumiy ma'lumotlar", 'Общие данные', 'General info'), '/settings'],
              [ShieldCheck, 'bg-indigo-50 text-indigo-600', tx(language, 'Kirish huquqlari', 'Права доступа', 'Access rights'), tx(language, 'Rollar va ruxsatlar', 'Роли и права', 'Roles & permissions'), '/settings'],
              [CreditCard, 'bg-emerald-50 text-emerald-600', tx(language, "Tarif va to'lov", 'Тариф и оплата', 'Plan & billing'), tx(language, 'Obuna va limitlar', 'Подписка', 'Subscription'), '/settings'],
              [Users, 'bg-blue-50 text-blue-600', tx(language, "Bo'limlar", 'Отделы', 'Departments'), tx(language, 'Xizmat turlari', 'Виды услуг', 'Service types'), '/services'],
              [Database, 'bg-violet-50 text-violet-600', tx(language, "Ma'lumotlar zaxirasi", 'Резервная копия', 'Data backup'), 'Import / Export', '/settings'],
              [Bell, 'bg-amber-50 text-amber-600', tx(language, 'Bildirishnomalar', 'Уведомления', 'Notifications'), 'Telegram, SMS', '/sms-settings'],
            ].map(([Icon, tone, title, sub, to]) => (
              <button key={title} type="button" onClick={() => navigate(to)} className="min-h-[64px] bg-white border border-slate-200/80 rounded-2xl px-3 py-2.5 flex items-center gap-2.5 text-left min-w-0">
                <span className={cn('w-10 h-10 rounded-xl grid place-items-center shrink-0', tone)}><Icon className="w-5 h-5" /></span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] font-bold text-slate-900 leading-tight">{title}</span>
                  <span className="block text-[13px] text-slate-500 truncate">{sub}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}

      {phone && (
        <Dialog open={isModalOpen} onOpenChange={(open) => { if (open && !openCreate()) return; setIsModalOpen(open); }}>
          {renderCreateForm()}
        </Dialog>
      )}

      {renderCredentials()}
      {renderEditForm()}

      {detail && (
        <StaffDrawer
          key={detail.id}
          card={detail}
          users={users}
          payments={payments}
          appointments={appointments}
          plans={plans}
          phone={phone}
          language={language}
          tab={detailTab}
          setTab={setDetailTab}
          today={today}
          todayJs={todayJs}
          nowMinutes={nowMinutes}
          weekStart={weekStart}
          presenceLabel={presenceLabel(detail.presence)}
          secret={staffSecrets[detail.id] || null}
          canSeeStaffPasswords={canSeeStaffPasswords}
          onClose={() => setDetailId(null)}
          onEdit={() => handleOpenEditStaff(detail.user)}
          onDelete={() => handleDeleteStaff(detail.id, detail.name)}
          onCall={() => callUser(detail.user)}
          onMessage={() => messageUser(detail.user)}
          onSchedule={() => openSchedule(detail)}
          onPerms={() => handleOpenEditStaff(detail.user, { focusRole: true })}
          onToggleAccess={(pageKey, next) => toggleAccess(detail, pageKey, next)}
          onOpenAppointments={() => openDoctorAppointments(detail)}
          onOpenPatients={() => openDoctorPatients(detail)}
        />
      )}
    </div>
  );

  function renderCreateForm() {
    if (phone) {
      const F = ({ icon: Icon, label, children }) => (
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 grid place-items-center shrink-0"><Icon className="w-4 h-4" /></span>
            <span className="text-[13px] font-semibold text-slate-800 truncate">{label} <span className="text-rose-500">*</span></span>
          </div>
          {children}
        </div>
      );
      const inp = 'w-full h-12 rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-[14px] text-slate-900 outline-none focus:border-emerald-400 focus:bg-white';
      return (
        <DialogContent className="w-[calc(100%-24px)] max-w-[420px] rounded-[28px] p-5 max-h-[calc(var(--app-vvh,100lvh)-var(--app-safe-top)-var(--app-safe-bottom)-16px)] overflow-y-auto overflow-x-hidden [&>button]:hidden" data-testid="staff-create-phone">
          <div className="mx-auto -mt-2 mb-1 h-1.5 w-12 rounded-full bg-slate-200" />
          <div className="flex items-center gap-3">
            <span className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 grid place-items-center shrink-0"><UserPlus className="w-7 h-7" /></span>
            <div className="flex-1 min-w-0">
              <DialogTitle className="text-[20px] font-extrabold text-slate-900">{tx(language, 'Yangi xodim', 'Новый сотрудник', 'New staff')}</DialogTitle>
              <DialogDescription className="text-[13px] text-slate-500">{tx(language, "Xodim ma'lumotlarini kiriting", 'Введите данные сотрудника', 'Enter staff details')}</DialogDescription>
            </div>
            <button type="button" onClick={() => setIsModalOpen(false)} aria-label="Yopish" className="w-11 h-11 rounded-full bg-slate-100 text-slate-600 grid place-items-center shrink-0"><X className="w-5 h-5" /></button>
          </div>
          <form onSubmit={handleAddStaff} className="space-y-3.5 pt-2">
            {Object.values(staffErrors).length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] font-semibold text-rose-700" data-testid="staff-errors">
                {Object.values(staffErrors).map((msg) => <p key={msg}>{msg}</p>)}
              </div>
            )}
            <StaffLoginInfo language={language} clinicId={currentClinicId()} />
            {F({ icon: Users, label: t('staff.full_name'), children: <input placeholder="Dr. Alisher Toshmatov" value={newStaff.full_name} onChange={(e) => setNewStaff({ ...newStaff, full_name: e.target.value })} className={inp} /> })}
            <div className="grid grid-cols-2 gap-3">
              {F({ icon: Phone, label: t('staff.phone'), children: <input type="tel" inputMode="tel" autoComplete="tel" placeholder="+998 90 123 45 67" value={newStaff.phone} onChange={(e) => setNewStaff({ ...newStaff, phone: readPhoneMaskChange(newStaff.phone, e) })} className={inp} /> })}
              {F({ icon: Award, label: t('staff.specialty'), children: <input placeholder="Stomatolog" value={newStaff.specialty} onChange={(e) => setNewStaff({ ...newStaff, specialty: e.target.value })} className={inp} /> })}
              {F({ icon: UserCheck, label: t('staff.username'), children: <input placeholder="alisher_dr" autoCapitalize="none" value={newStaff.username} onChange={(e) => setNewStaff({ ...newStaff, username: e.target.value })} className={inp} /> })}
              {F({ icon: KeyRound, label: t('staff.password'), children: <PasswordInput autoComplete="new-password" placeholder="Kamida 6 belgi" value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} className="h-12 rounded-xl bg-slate-50/60 text-[14px]" /> })}
              {F({ icon: Shield, label: t('staff.role'), children: (
                <select className={inp} value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}>
                  <option value="doctor">{t('staff.roles.doctor')}</option>
                  <option value="admin">{t('staff.roles.admin')}</option>
                  <option value="receptionist">{t('staff.roles.receptionist')}</option>
                </select>
              ) })}
              {F({ icon: Percent, label: t('staff.commission_rate'), children: <input type="number" inputMode="numeric" value={newStaff.commission} onChange={(e) => setNewStaff({ ...newStaff, commission: e.target.value })} onWheel={(e) => e.target.blur()} className={inp} /> })}
            </div>
            <button type="submit" className="w-full h-14 rounded-2xl bg-[#0d9488] text-white text-[16px] font-bold mt-1">{t('common.save')}</button>
          </form>
        </DialogContent>
      );
    }
    return (
      <DialogContent className="sm:max-w-[425px] rounded-3xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-black tracking-tight">{t('staff.addNew')}</DialogTitle>
          <DialogDescription className="sr-only">{tx(language, "Yangi xodim ma'lumotlari, CRM kirish havolasi va Klinika ID", 'Данные нового сотрудника, ссылка CRM и ID клиники', 'New staff details, CRM login URL, and clinic ID')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleAddStaff} className="space-y-4 py-4">
          <StaffLoginInfo language={language} clinicId={currentClinicId()} />
          {Object.values(staffErrors).length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
              {Object.values(staffErrors).map((msg) => <p key={msg}>{msg}</p>)}
            </div>
          )}
          <div className="space-y-2">
            <Label>{t('staff.full_name')}</Label>
            <Input placeholder="Dr. Alisher Toshmatov" value={newStaff.full_name} onChange={(e) => setNewStaff({ ...newStaff, full_name: e.target.value })} className="rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>{t('staff.phone')}</Label>
              <Input type="tel" inputMode="tel" autoComplete="tel" placeholder="+998 90 123 45 67" value={newStaff.phone} onChange={(e) => setNewStaff({ ...newStaff, phone: readPhoneMaskChange(newStaff.phone, e) })} className="rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label>{t('staff.specialty')}</Label>
              <Input placeholder="Ortodont" value={newStaff.specialty} onChange={(e) => setNewStaff({ ...newStaff, specialty: e.target.value })} className="rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>{t('staff.username')}</Label>
              <Input placeholder="alisher_dr" value={newStaff.username} onChange={(e) => setNewStaff({ ...newStaff, username: e.target.value })} className="rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label>{t('staff.password')}</Label>
              <PasswordInput autoComplete="new-password" placeholder="Kamida 6 belgi" value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} className="rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>{t('staff.role')}</Label>
              <select className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm" value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}>
                <option value="doctor">{t('staff.roles.doctor')}</option>
                <option value="admin">{t('staff.roles.admin')}</option>
                <option value="receptionist">{t('staff.roles.receptionist')}</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label>{t('staff.commission_rate')}</Label>
              <Input type="number" value={newStaff.commission} onChange={(e) => setNewStaff({ ...newStaff, commission: e.target.value })} onWheel={(e) => e.target.blur()} className="rounded-xl" />
            </div>
          </div>
          <DialogFooter className="pt-4">
            <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl h-12 font-bold">{t('common.save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    );
  }

  function renderCredentials() {
    return (
      <Dialog open={!!credentialsModal} onOpenChange={() => setCredentialsModal(null)}>
        <DialogContent className="sm:max-w-[400px] rounded-3xl p-6 text-center border-emerald-100">
          <div className="mx-auto w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mb-4">
            <Shield className="w-8 h-8 text-emerald-600" />
          </div>
          <DialogHeader>
            <DialogTitle className="text-2xl font-black text-slate-900">{t('staff.addSuccess')}</DialogTitle>
            <DialogDescription className="sr-only">{tx(language, 'Yangi xodim kirish havolasi, Klinika ID, login va parol', 'Ссылка входа, ID клиники, логин и пароль нового сотрудника', 'New staff login URL, clinic ID, username, and password')}</DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4 text-left">
            <p className="text-sm text-slate-500 text-center">
              <strong className="text-slate-800">{credentialsModal?.name}</strong> {t('staff.addSuccessDetail')}. {t('staff.credentialsHint')}
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3">
              <CredRow label={tx(language, 'CRM kirish havolasi', 'Ссылка для входа в CRM', 'CRM login URL')} value={clinicStaffLoginUrl()} />
              <CredRow label="Klinika ID" value={credentialsModal?.clinicId} />
              <CredRow label={t('staff.username')} value={credentialsModal?.username} />
              <CredRow label={t('staff.password')} value={credentialsModal?.password} />
            </div>
          </div>
          <Button onClick={() => setCredentialsModal(null)} className="w-full bg-slate-900 hover:bg-slate-800 text-white rounded-xl h-12 font-bold">{t('staff.understand')}</Button>
        </DialogContent>
      </Dialog>
    );
  }

  function renderEditForm() {
    return (
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="sm:max-w-[450px] rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-black tracking-tight">{t('settings.staff.editDoctor') || "Xodim ma'lumotlarini tahrirlash"}</DialogTitle>
            <DialogDescription className="sr-only">{tx(language, "Xodim ma'lumotlarini tahrirlash oynasi", 'Окно редактирования сотрудника', 'Edit staff details')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateStaff} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-600">{t('staff.full_name')} *</Label>
              <Input value={editStaffForm.full_name} onChange={(e) => setEditStaffForm({ ...editStaffForm, full_name: e.target.value })} className="rounded-xl h-11" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-600">{t('staff.phone')}</Label>
                <Input type="tel" inputMode="tel" value={applyPhoneMask(editStaffForm.phone || '')} onChange={(e) => setEditStaffForm({ ...editStaffForm, phone: readPhoneMaskChange(editStaffForm.phone || '', e) })} className="rounded-xl h-11" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-600">{t('staff.specialty')}</Label>
                <Input value={editStaffForm.specialty} onChange={(e) => setEditStaffForm({ ...editStaffForm, specialty: e.target.value })} className="rounded-xl h-11" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-600">{t('staff.username')} *</Label>
                <Input value={editStaffForm.username} onChange={(e) => setEditStaffForm({ ...editStaffForm, username: e.target.value })} className="rounded-xl h-11 font-mono text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-600">{t('staff.password')}</Label>
                <PasswordInput autoComplete="new-password" placeholder="Bo'sh qoldirilsa o'zgarmaydi" value={editStaffForm.password} onChange={(e) => setEditStaffForm({ ...editStaffForm, password: e.target.value })} className="rounded-xl h-11" />
                <p className="text-[10px] text-slate-400">{t('staff.passwordHint')}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-600">{t('staff.role')}</Label>
                <select id="staff-role-select" autoFocus={focusRole} aria-label={t('staff.role')} className="flex h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm" value={editStaffForm.role} onChange={(e) => setEditStaffForm({ ...editStaffForm, role: e.target.value })}>
                  <option value="doctor">{t('staff.roles.doctor')}</option>
                  <option value="admin">{t('staff.roles.admin')}</option>
                  <option value="receptionist">{t('staff.roles.receptionist')}</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-600">{t('staff.commission_rate')} (%)</Label>
                <Input type="number" value={editStaffForm.commission} onChange={(e) => setEditStaffForm({ ...editStaffForm, commission: e.target.value })} onWheel={(e) => e.target.blur()} className="rounded-xl h-11" />
              </div>
            </div>
            <DialogFooter className="pt-2 flex gap-2">
              <Button type="button" variant="outline" onClick={() => setIsEditModalOpen(false)} className="h-11 rounded-xl">{t('common.cancel') || 'Bekor qilish'}</Button>
              <Button type="submit" className="h-11 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl">{t('common.save') || 'Saqlash'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    );
  }
}

function CredRow({ label, value }) {
  return (
    <div>
      <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 block mb-0.5">{label}</span>
      <div className="break-all font-mono text-base font-bold text-slate-800 bg-white px-3 py-1.5 rounded-lg border border-slate-100">{value}</div>
    </div>
  );
}

function FilterSelect({ label, value, onChange, options }) {
  return (
    <label className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 min-w-0">
      <span className="text-slate-400 font-medium shrink-0">{label}:</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="bg-transparent outline-none font-semibold pr-1 max-w-[120px]">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

function MiniStat({ label, value, hint }) {
  return (
    <div className="min-w-0 bg-white border border-slate-200/80 rounded-2xl p-2.5">
      <span className="block text-[10px] font-bold uppercase text-slate-400 leading-tight">{label}</span>
      <b className="block text-[17px] font-extrabold tracking-tight mt-1 leading-none">{value}</b>
      <span className="block text-[10.5px] text-slate-500 leading-snug mt-1">{hint}</span>
    </div>
  );
}

function statusOptions(language) {
  return [
    { value: 'all', label: tx(language, 'Barchasi', 'Все', 'All') },
    { value: 'active', label: tx(language, 'Faol', 'Активные', 'Active') },
    { value: 'busy', label: tx(language, 'Qabulda', 'На приёме', 'In visit') },
    { value: 'off', label: tx(language, 'Ishda emas', 'Не на смене', 'Off') },
    { value: 'inactive', label: tx(language, 'Nofaol', 'Неактивные', 'Inactive') },
  ];
}

function sortOptions(language) {
  return [
    { value: 'revenue', label: tx(language, 'Tushum', 'Выручка', 'Revenue') },
    { value: 'name', label: tx(language, 'Ism', 'Имя', 'Name') },
    { value: 'appointments', label: tx(language, 'Qabullar', 'Приёмы', 'Visits') },
    { value: 'commission', label: tx(language, 'Komissiya', 'Комиссия', 'Commission') },
  ];
}

function PhoneStaffRow({ card, rank, language, presenceLabel, onOpen }) {
  const inactive = card.inactive || card.presence === 'inactive';
  return (
    <article className="bg-white border border-slate-200/80 rounded-2xl p-3 flex items-start gap-3 min-w-0" data-testid="staff-row">
      <button type="button" onClick={onOpen} className="shrink-0"><Avatar user={card.user} size={46} className="rounded-full" /></button>
      <button type="button" onClick={onOpen} className="flex-1 min-w-0 text-left">
        <div className="font-bold text-[16px] text-slate-900 whitespace-normal break-words leading-tight">{formatDoctorName(card.name)}</div>
        <div className="text-[13px] text-slate-500 truncate"><span className="font-mono">@{card.username || '—'}</span>{card.phone ? ` · ${card.phone}` : ''}</div>
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          <RoleBadge role={card.role} language={language} />
          {card.specialty && card.role !== 'admin' && <span className="px-2 py-0.5 rounded-md text-[12px] font-medium bg-slate-100 text-slate-600">{card.specialty}</span>}
          {card.role === 'admin' && <span className="px-2 py-0.5 rounded-md text-[12px] font-medium bg-slate-100 text-slate-600">{tx(language, 'Boshqaruv', 'Управление', 'Management')}</span>}
          {rank && card.role !== 'admin' && <span className="px-2 py-0.5 rounded-md text-[12px] font-bold bg-amber-100 text-amber-800">№{rank} {tx(language, 'tushum', 'выручка', 'revenue')}</span>}
        </div>
      </button>
      <div className="flex items-center gap-2 shrink-0">
        <span className={cn('inline-flex items-center gap-1.5 text-[13px] font-semibold whitespace-nowrap', inactive ? 'text-slate-400' : 'text-emerald-600')}>
          <span className={cn('w-2 h-2 rounded-full', inactive ? 'bg-slate-300' : 'bg-emerald-500')} />
          {inactive ? tx(language, 'Nofaol', 'Неактивен', 'Inactive') : tx(language, 'Faol', 'Активен', 'Active')}
        </span>
        <button type="button" onClick={onOpen} aria-label={tx(language, 'Batafsil', 'Подробнее', 'Details')} className="w-11 h-11 rounded-xl border border-slate-200 grid place-items-center text-slate-600"><MoreHorizontal className="w-5 h-5" /></button>
      </div>
    </article>
  );
}

function StaffCard({ card, phone, compact, lead, selected, language, presenceLabel, todayJs, nowMinutes, onOpen, onEdit, onCall, onMessage, onSchedule, onPerms, onToggleDay, onOpenAppointments, onOpenPatients }) {
  const isAdmin = card.role === 'admin';
  return (
    <article className={cn('bg-white border rounded-2xl p-4 flex flex-col gap-3 min-w-0 shadow-sm', selected ? 'border-[#1499AD] ring-2 ring-[#1499AD]/20' : 'border-slate-200/80')}>
      <div className="flex gap-3 items-start min-w-0">
        <Avatar user={card.user} size={phone ? 46 : 48} />
        <div className="min-w-0 flex-1">
          <div className="font-bold text-[15px] text-slate-900 truncate leading-tight">{formatDoctorName(card.name)}</div>
          <div className="text-[11.5px] text-slate-400 font-mono truncate">@{card.username || '—'}</div>
          {!phone && (
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              <RoleBadge role={card.role} language={language} />
              {card.specialty && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">{card.specialty}</span>}
              {lead && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-gradient-to-b from-amber-100 to-amber-200 text-amber-900 inline-flex items-center gap-1">
                  <Award className="w-3 h-3" /> №1 {tx(language, 'tushum', 'выручка', 'revenue')}
                </span>
              )}
            </div>
          )}
        </div>
        <StatusPill kind={card.presence === 'on' ? 'on' : card.presence} label={presenceLabel} />
      </div>

      {phone && (
        <div className="flex flex-wrap gap-1.5">
          <RoleBadge role={card.role} language={language} />
          {card.specialty && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">{card.specialty}</span>}
          {lead && <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900">№1 {tx(language, 'tushum', 'выручка', 'revenue')}</span>}
        </div>
      )}

      {isAdmin ? (
        <div className="bg-amber-50 border border-amber-100 rounded-xl p-2.5 text-[11.5px] text-amber-900 flex gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <div><b>{tx(language, "To'liq kirish huquqi", 'Полный доступ', 'Full access')}</b> — {tx(language, "barcha bo'limlar, xodimlar va moliya.", 'все разделы, сотрудники и финансы.', 'every section, staff and finance.')}</div>
        </div>
      ) : card.presence === 'off' ? (
        <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5">
          <div className="text-[11.5px] text-slate-500 mb-2"><b className="text-slate-800">{tx(language, 'Bugun ishda emas', 'Сегодня не на смене', 'Off today')}</b></div>
          <div className="h-2.5 rounded-md bg-[repeating-linear-gradient(135deg,#F1F5F9_0_6px,#E9EEF4_6px_12px)]" />
        </div>
      ) : (
        <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5">
          <div className="flex justify-between text-[11.5px] text-slate-500 mb-2 gap-2">
            <span>{tx(language, 'Bugun', 'Сегодня', 'Today')}: <b className="text-slate-800">{card.todayAppts.length} {tx(language, 'ta qabul', 'приём', 'visits')}</b></span>
            <span className="truncate">
              {card.nextAppt
                ? <>{tx(language, 'keyingisi', 'след.', 'next')} <b className="text-slate-800">{card.nextAppt.time || '—'}</b></>
                : (card.todayAppts.length ? tx(language, 'navbat tugadi', 'очередь завершена', 'queue finished') : tx(language, 'qabul yo\'q', 'нет приёма', 'no visit'))}
            </span>
          </div>
          <DayTimeline appointments={card.todayAppts} nowMinutes={nowMinutes} />
        </div>
      )}

      <div className="grid grid-cols-4 border border-slate-100 rounded-xl overflow-hidden">
        <Metric onClick={onOpenAppointments} label={tx(language, 'Qabul', 'Приём', 'Visits')} value={card.appointments} />
        <Metric label={tx(language, 'Bajarilgan', 'Готово', 'Done')} value={<>{card.completed} <small className="text-[11px] text-slate-400 font-semibold">/ {card.completion}%</small></>} />
        <Metric onClick={onOpenPatients} label={tx(language, 'Bemor', 'Пациенты', 'Patients')} value={card.patients} />
        <Metric label={tx(language, 'Tushum', 'Выручка', 'Revenue')} value={fmtCompact(card.revenue)} />
      </div>

      {!isAdmin && (
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span>{tx(language, 'Komissiya', 'Комиссия', 'Commission')}</span>
          <b className="text-emerald-700">{card.commission}%</b>
          <div className="flex-1 h-1.5 rounded bg-slate-100 overflow-hidden"><i className="block h-full bg-emerald-500" style={{ width: `${Math.max(0, Math.min(100, card.commission))}%` }} /></div>
          <span>{tx(language, 'ulush', 'доля', 'share')} <b className="text-slate-800">{fmtCompact(card.share)}</b></span>
        </div>
      )}

      <WeekChips flags={card.dayFlags} todayJs={todayJs} onToggle={onToggleDay} />

      {phone ? (
        <div className="grid grid-cols-4 gap-1.5">
          <IconAction label={tx(language, "Qo'ng'iroq", 'Звонок', 'Call')} onClick={onCall}><Phone className="w-4 h-4" /></IconAction>
          <IconAction label={tx(language, 'Xabar', 'Сообщение', 'Message')} onClick={onMessage}><Send className="w-4 h-4" /></IconAction>
          <IconAction label={tx(language, 'Jadval', 'График', 'Schedule')} onClick={onSchedule}><Calendar className="w-4 h-4" /></IconAction>
          <IconAction label={tx(language, 'Batafsil', 'Подробнее', 'Details')} onClick={onOpen}><ChevronRight className="w-4 h-4" /></IconAction>
        </div>
      ) : (
        <div className={cn('flex items-center gap-1.5 border-t border-slate-100 pt-3', compact && 'pt-1 border-0')}>
          <RoundIcon title={tx(language, "Qo'ng'iroq", 'Звонок', 'Call')} onClick={onCall}><Phone className="w-3.5 h-3.5" /></RoundIcon>
          <RoundIcon title={tx(language, 'Xabar', 'Сообщение', 'Message')} onClick={onMessage}><Send className="w-3.5 h-3.5" /></RoundIcon>
          <RoundIcon title={tx(language, 'Jadval', 'График', 'Schedule')} onClick={onSchedule}><Calendar className="w-3.5 h-3.5" /></RoundIcon>
          <RoundIcon title={tx(language, 'Huquqlar', 'Права', 'Access')} onClick={onPerms}><Shield className="w-3.5 h-3.5" /></RoundIcon>
          <RoundIcon title={tx(language, 'Tahrirlash', 'Изменить', 'Edit')} onClick={onEdit}><Pencil className="w-3.5 h-3.5" /></RoundIcon>
          <button type="button" onClick={onOpen} className="ml-auto text-[12.5px] font-semibold text-teal-700 inline-flex items-center gap-0.5">
            {tx(language, 'Batafsil', 'Подробнее', 'Details')} <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </article>
  );
}

function RoleBadge({ role, language }) {
  const admin = role === 'admin';
  const reception = role === 'receptionist';
  return (
    <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide', admin ? 'bg-amber-50 text-amber-700' : reception ? 'bg-violet-50 text-violet-700' : 'bg-blue-50 text-blue-700')}>
      {roleLabel(role, language)}
    </span>
  );
}

function Metric({ label, value, onClick }) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
        <span className="truncate">{label}</span>
        {onClick && <ChevronRight className="w-3 h-3 shrink-0 text-slate-300 group-hover:text-[#1499AD] transition-colors" />}
      </span>
      <b className="block text-[15px] font-extrabold tracking-tight mt-0.5 truncate">{value}</b>
    </>
  );
  if (!onClick) return <div className="px-2.5 py-2 border-l border-slate-100 first:border-0 min-w-0">{body}</div>;
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className="group px-2.5 py-2 border-l border-slate-100 first:border-0 min-w-0 text-left cursor-pointer hover:bg-teal-50/60 active:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1499AD] -outline-offset-2 transition-colors"
    >
      {body}
    </button>
  );
}

function RoundIcon({ title, onClick, children }) {
  return (
    <button type="button" title={title} onClick={onClick} className="w-8 h-8 rounded-lg border border-slate-200 text-slate-500 grid place-items-center hover:bg-slate-50 hover:text-teal-700">
      {children}
    </button>
  );
}

function IconAction({ onClick, children, label }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="h-10 rounded-xl bg-slate-50 text-teal-700 grid place-items-center">
      {children}
    </button>
  );
}

function StaffDrawer({ card, phone, language, tab, setTab, todayJs, nowMinutes, weekStart, presenceLabel, onClose, onEdit, onDelete, onCall, onMessage, onSchedule, onPerms, onToggleAccess, onOpenAppointments, onOpenPatients, users, payments, appointments, plans, secret, canSeeStaffPasswords }) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [revealedPassword, setRevealedPassword] = useState('');
  const [stepUpToken, setStepUpToken] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  useEffect(() => () => {
    setRevealedPassword('');
    setPasswordVisible(false);
    setStepUpToken('');
    setOwnerPassword('');
  }, [card.id]);

  const confirmStaffReveal = async () => {
    const result = await crmAuthApi('credentials-step-up', { auth: true, body: { password: ownerPassword } });
    if (result.status === 200 && result.data?.step_up_token) {
      setStepUpToken(result.data.step_up_token);
      setOwnerPassword('');
      return result.data.step_up_token;
    }
    toast.error(tx(language, "Joriy parol noto'g'ri", 'Неверный текущий пароль', 'Current password is incorrect'));
    return '';
  };

  const revealStaffPassword = async () => {
    if (revealedPassword) return revealedPassword;
    let token = stepUpToken;
    if (!token) token = await confirmStaffReveal();
    if (!token) return '';
    const result = await crmAuthApi('reveal-credential', { auth: true, body: { user_id: card.id, step_up_token: token } });
    if (isStepUpRequired(result)) {
      setStepUpToken('');
      setRevealedPassword('');
      setPasswordVisible(false);
      return '';
    }
    const next = result.status === 200 && result.data?.password ? String(result.data.password) : '';
    if (next) setRevealedPassword(next);
    return next;
  };
  // Telefon/brauzer "Orqaga" tugmasi avval xodim panelini yopadi
  useBackClose(true, onClose);
  // Bu hafta: bosilgan kun shu panel ichida ochiladi (sahifaga o'tmaydi); qayta bossa yopiladi
  const [dayKey, setDayKey] = useState(null);
  const dayData = useMemo(
    () => buildStaffDay({ staffId: card.id, staff: users, payments, appointments, plans, dayKey }),
    [card.id, users, payments, appointments, plans, dayKey]
  );
  const clinicAmount = Math.max(0, card.revenue - card.share);
  const clinicPct = card.revenue > 0 ? Math.round((clinicAmount / card.revenue) * 100) : null;
  const doctorPct = card.revenue > 0 ? Math.max(0, 100 - clinicPct) : 0;
  const explicitAccess = readPageAccess(card.user);
  const isAdminRole = card.role === 'admin';
  const access = roleAccess(card.role).map(([name, template]) => {
    const key = PAGE_KEY_BY_LABEL[name];
    const explicit = key ? explicitAccess[key] : undefined;
    return [name, isAdminRole ? true : (typeof explicit === 'boolean' ? explicit : template), key];
  });
  const weekDays = WEEK_LABELS.map((d, i) => {
    const date = addDays(weekStart, i);
    const key = isoDate(date);
    const rawHours = scheduleHoursLabel(card.user.workingHours, d.js);
    const off = card.dayFlags?.[d.js] === false || rawHours === 'dam';
    const hours = off ? 'dam' : rawHours;
    return { ...d, date, key, count: card.weekCounts[key] || 0, hours, off, isToday: d.js === todayJs };
  });

  const tabs = [
    ['general', tx(language, 'Umumiy', 'Общее', 'Overview')],
    ['schedule', tx(language, 'Jadval', 'График', 'Schedule')],
    ['finance', tx(language, 'Moliya', 'Финансы', 'Finance')],
    ['access', tx(language, 'Huquqlar', 'Права', 'Access')],
    ['login', tx(language, 'Kirish', 'Вход', 'Login')],
  ];

  const drawer = (
    <div className="fixed inset-0 z-[110]" data-app-overlay="">
      <button type="button" className="absolute inset-0 bg-[#0C1222]/40" aria-label="Yopish" onClick={onClose} />
      <aside className={cn(
        'absolute bg-white flex flex-col shadow-2xl',
        phone ? 'left-0 right-0 bottom-0 top-16 rounded-t-[22px]' : 'top-0 right-0 bottom-0 w-[min(470px,100vw)]'
      )}>
        {phone && <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto mt-2" />}
        <div className="p-4 sm:p-5 border-b border-slate-100 bg-gradient-to-b from-teal-50/80 to-white relative">
          <button type="button" onClick={onClose} className="absolute right-3 top-3 w-8 h-8 rounded-full border border-slate-200 grid place-items-center text-slate-500 bg-white"><X className="w-4 h-4" /></button>
          <div className="flex gap-3 items-center pr-8">
            <Avatar user={card.user} size={phone ? 56 : 64} />
            <div className="min-w-0">
              <div className="text-lg font-extrabold tracking-tight truncate">{formatDoctorName(card.name)}</div>
              <div className="text-xs text-slate-500 font-mono truncate">@{card.username || '—'}{card.phone ? ` · ${card.phone}` : ''}</div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <RoleBadge role={card.role} language={language} />
                {card.specialty && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">{card.specialty}</span>}
                <StatusPill kind={card.presence === 'on' ? 'on' : card.presence} label={presenceLabel} />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2 mt-4">
            <QaButton onClick={onCall} icon={<Phone className="w-4 h-4" />} label={tx(language, "Qo'ng'iroq", 'Звонок', 'Call')} />
            <QaButton onClick={onMessage} icon={<Send className="w-4 h-4" />} label={tx(language, 'Xabar', 'Сообщение', 'Message')} />
            <QaButton onClick={onSchedule} icon={<Calendar className="w-4 h-4" />} label={tx(language, 'Jadval', 'График', 'Schedule')} />
            <QaButton onClick={onEdit} icon={<Pencil className="w-4 h-4" />} label={tx(language, 'Tahrirlash', 'Изменить', 'Edit')} primary />
          </div>
        </div>
        <div className="flex gap-4 px-4 border-b border-slate-100 overflow-x-auto no-scrollbar">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" onClick={() => setTab(id)} className={cn('py-2.5 text-[12.5px] font-semibold whitespace-nowrap border-b-2 -mb-px', tab === id ? 'border-[#1499AD] text-slate-900' : 'border-transparent text-slate-400')}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 min-h-0">
          {(tab === 'general' || tab === 'finance') && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Kpi onClick={onOpenAppointments} label={tx(language, 'Qabullar', 'Приёмы', 'Visits')} value={<>{card.appointments} <small className="text-[11px] text-slate-400 font-semibold">{tx(language, 'ta', 'шт', '')}</small></>} />
                <Kpi label={tx(language, 'Bajarilgan', 'Выполнено', 'Completed')} value={<>{card.completed} <small className="text-[11px] text-slate-400 font-semibold">· {card.completion}%</small></>} />
                <Kpi onClick={onOpenPatients} label={tx(language, 'Bemorlar soni', 'Пациенты', 'Patients')} value={<>{card.patients} <small className="text-[11px] text-slate-400 font-semibold">{tx(language, 'ta', 'чел', '')}</small></>} />
                <Kpi label={tx(language, "O'rtacha chek", 'Средний чек', 'Avg. check')} value={card.avgCheck ? fmtMoney(card.avgCheck) : '—'} />
              </div>
              <div>
                <div className="flex justify-between text-[12.5px] font-bold mb-2">
                  <span>{tx(language, 'Tushum taqsimoti', 'Распределение выручки', 'Revenue split')}</span>
                  <span className="text-[11px] text-slate-400 font-semibold">{tx(language, 'Foizli', 'Процент', 'Rate')} · {card.commission}%</span>
                </div>
                {card.revenue > 0 ? (
                  <>
                    <div className="flex h-7 rounded-lg overflow-hidden text-[11px] font-bold text-white">
                      <div className="bg-[#1499AD] flex items-center px-2 min-w-0 truncate" style={{ width: `${Math.max(clinicPct, 8)}%` }}>{tx(language, 'Klinika', 'Клиника', 'Clinic')} {fmtCompact(clinicAmount)}</div>
                      {doctorPct > 0 && <div className="bg-emerald-600 flex items-center px-2 min-w-0 truncate" style={{ width: `${Math.max(doctorPct, 8)}%` }}>{tx(language, 'Shifokor', 'Врач', 'Doctor')} {fmtCompact(card.share)}</div>}
                    </div>
                    <p className="text-[11.5px] text-slate-500 mt-1.5">{tx(language, 'Umumiy tushum', 'Общая выручка', 'Total')}: <b className="text-slate-800">{fmtMoney(card.revenue)}</b>{clinicPct != null && <> · {tx(language, 'klinika ulushi', 'доля клиники', 'clinic share')} {clinicPct}%</>}</p>
                  </>
                ) : (
                  <p className="text-xs text-slate-400 bg-slate-50 rounded-xl px-3 py-3">{tx(language, 'Bu xodimga bog\'langan tushum yo\'q.', 'Нет выручки, привязанной к сотруднику.', 'No revenue linked to this person.')}</p>
                )}
              </div>
            </>
          )}

          {(tab === 'general' || tab === 'schedule') && (
            <div>
              <div className="flex justify-between items-center text-[12.5px] font-bold mb-2">
                <span>{tx(language, 'Bu hafta', 'Эта неделя', 'This week')} <em className="not-italic text-[9px] font-extrabold tracking-wider text-violet-600 bg-violet-50 px-1.5 py-0.5 rounded ml-1">YANGI</em></span>
                <button type="button" onClick={onSchedule} className="text-[11.5px] font-semibold text-teal-700 inline-flex items-center gap-0.5">{tx(language, 'Jadvalni ochish', 'Открыть график', 'Open schedule')}<ChevronRight className="w-3.5 h-3.5" /></button>
              </div>
              <div className="grid grid-cols-7 gap-1">
                {weekDays.map((d) => {
                  const active = dayKey === d.key;
                  const light = active || d.isToday;
                  return (
                    <button
                      type="button"
                      key={d.key}
                      onClick={() => setDayKey((cur) => (cur === d.key ? null : d.key))}
                      aria-pressed={active}
                      title={`${d.short} ${d.date.getDate()} — ${active ? tx(language, 'yopish', 'закрыть', 'close') : tx(language, "shu kun ma'lumoti", 'данные за день', 'day details')}`}
                      className={cn(
                        'border rounded-lg py-1.5 text-center min-w-0 cursor-pointer active:scale-[0.97] transition-all',
                        active ? 'bg-[#0C1222] border-[#0C1222] text-white ring-2 ring-[#1499AD]/40'
                          : d.isToday ? 'bg-[#1499AD] border-[#1499AD] text-white hover:ring-2 hover:ring-[#1499AD]/30'
                            : d.off ? 'bg-slate-50 text-slate-400 border-slate-100 hover:border-[#1499AD]'
                              : 'border-slate-100 hover:border-[#1499AD] hover:bg-teal-50/50'
                      )}
                    >
                      <small className={cn('block text-[9.5px] font-semibold', light ? 'text-teal-50' : 'text-slate-400')}>{d.short}</small>
                      <b className="block text-[13px]">{d.date.getDate()}</b>
                      <div className={cn('text-[9px] font-semibold mt-0.5 truncate px-0.5', light ? 'text-teal-50' : 'text-slate-400')}>{d.hours || '—'}</div>
                      <div className={cn('text-[10px] font-bold', light ? 'text-white' : d.count ? 'text-teal-700' : 'text-slate-300')}>{d.count ? `${d.count}` : '—'}</div>
                    </button>
                  );
                })}
              </div>
              {dayKey && (
                <DayDetails dayKey={dayKey} data={dayData} language={language} onClose={() => setDayKey(null)} />
              )}
              {!card.scheduleKnown && (
                <p className="text-[11px] text-slate-400 mt-2">{tx(language, 'Ish soatlari sozlamalarda kiritilmagan. Kunlar qabullar bo\'yicha.', 'Часы работы не заданы. Дни отмечены по приёмам.', 'Working hours are not set. Days reflect recorded visits.')}</p>
              )}
            </div>
          )}

          {tab === 'general' && (
            <div>
              <div className="text-[12.5px] font-bold mb-1">{tx(language, 'Bugungi qabullar', 'Приёмы сегодня', 'Today\'s visits')}</div>
              {card.todayAppts.length === 0 && <p className="text-xs text-slate-400 py-2">{tx(language, 'Bugun qabul yozuvi yo\'q.', 'На сегодня записей нет.', 'No visits today.')}</p>}
              {card.todayAppts.map((a) => {
                const done = isCompletedStatus(a.status);
                const live = isInProgressStatus(a.status) || (!done && !isCancelledStatus(a.status) && timeToMinutes(a.time) != null && nowMinutes >= timeToMinutes(a.time) && nowMinutes < timeToMinutes(a.time) + (Number(a.duration) || 30));
                return (
                  <div key={a.id || `${a.time}-${a.patient_name}`} className="flex items-center gap-2.5 py-1.5 border-b border-dashed border-slate-100 last:border-0">
                    <span className="w-11 text-xs font-bold tabular-nums">{a.time || '—'}</span>
                    <div className="flex-1 min-w-0">
                      <b className="block text-[12.5px] font-semibold truncate">{a.patient_name || tx(language, 'Bemor', 'Пациент', 'Patient')}</b>
                      <span className="text-[11px] text-slate-400 truncate block">{[a.service_name, a.tooth_number ? `${a.tooth_number}-tish` : ''].filter(Boolean).join(' · ') || '—'}</span>
                    </div>
                    <span className={cn('text-[11px] font-semibold inline-flex items-center gap-1', done ? 'text-emerald-600' : live ? 'text-teal-700' : 'text-slate-500')}>
                      <i className={cn('w-1.5 h-1.5 rounded-full', done ? 'bg-emerald-500' : live ? 'bg-[#1499AD]' : 'bg-slate-300')} />
                      {done ? tx(language, 'Bajarildi', 'Готово', 'Done') : live ? tx(language, 'Qabulda', 'На приёме', 'Live') : (a.status || tx(language, 'Reja', 'План', 'Planned'))}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {(tab === 'general' || tab === 'access') && (
            <div>
              <div className="flex justify-between text-[12.5px] font-bold mb-2">
                <span>{tx(language, 'Kirish huquqlari', 'Права доступа', 'Access')} <em className="not-italic text-[9px] font-extrabold tracking-wider text-violet-600 bg-violet-50 px-1.5 py-0.5 rounded ml-1">YANGI</em></span>
                <span className="text-[11.5px] font-semibold text-slate-400">{tx(language, 'Lavozim andozasi', 'Шаблон роли', 'Role template')}: {roleLabel(card.role, language)}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-4">
                {access.map(([name, on, key]) => (
                  <div key={name} className="flex items-center justify-between gap-2 py-1.5 text-xs font-medium text-slate-700">
                    <span className="min-w-0">{name}</span>
                    <Switch
                      checked={on}
                      disabled={isAdminRole || !key}
                      aria-label={name}
                      onCheckedChange={(next) => onToggleAccess(key, next)}
                    />
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">{isAdminRole ? tx(language, 'Administratorda barcha sahifalar doim ochiq.', 'У администратора всегда открыты все страницы.', 'Administrators always have every page.') : tx(language, 'O\'zgartirilgan huquq saqlanadi: o\'chirilgan sahifa menyudan yashiriladi va havola orqali ham ochilmaydi.', 'Изменённое право сохраняется: выключенная страница скрыта из меню и недоступна по ссылке.', 'A changed permission is saved: a page switched off is hidden from the menu and blocked by URL.')}</p>
              <button type="button" onClick={onPerms} className="mt-2 h-9 px-3 rounded-xl bg-[#0C1222] text-white text-xs font-bold">
                {tx(language, 'Lavozimni o\'zgartirish', 'Изменить роль', 'Change role')}
              </button>
            </div>
          )}

          {tab === 'login' && (
            <div className="space-y-2 text-sm">
              <div className="rounded-xl border border-slate-100 p-3 min-w-0">
                <div className="mb-0.5 flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase font-bold text-slate-400">{tx(language, 'CRM kirish havolasi', 'Ссылка для входа в CRM', 'CRM login URL')}</span>
                  <button type="button" onClick={() => copyStaffValue(clinicStaffLoginUrl(), tx(language, 'CRM kirish havolasi', 'Ссылка для входа в CRM', 'CRM login URL'))} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-600"><Copy className="h-3.5 w-3.5" />{tx(language, 'Nusxa', 'Копия', 'Copy')}</button>
                </div>
                <div className="break-all font-mono font-bold">{clinicStaffLoginUrl()}</div>
              </div>
              <div className="rounded-xl border border-slate-100 p-3 min-w-0">
                <div className="mb-0.5 flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase font-bold text-slate-400">{tx(language, 'Klinika ID', 'ID клиники', 'Clinic ID')}</span>
                  <button type="button" onClick={() => copyStaffValue(currentClinicId(), tx(language, 'Klinika ID', 'ID клиники', 'Clinic ID'))} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-600"><Copy className="h-3.5 w-3.5" />{tx(language, 'Nusxa', 'Копия', 'Copy')}</button>
                </div>
                <div className="break-all font-mono font-bold">{currentClinicId()}</div>
              </div>
              <div className="rounded-xl border border-slate-100 p-3">
                <div className="mb-0.5 flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Login</span>
                  <button type="button" onClick={() => copyStaffValue(card.username, 'Login')} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-600"><Copy className="h-3.5 w-3.5" />{tx(language, 'Nusxa', 'Копия', 'Copy')}</button>
                </div>
                <div className="font-mono font-bold">@{card.username || '—'}</div>
              </div>
              {canSeeStaffPasswords && (
                <div className="rounded-xl border border-slate-100 p-3" data-testid="staff-login-password">
                  <div className="mb-0.5 flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase font-bold text-slate-400">{tx(language, 'Parol', 'Пароль', 'Password')}</span>
                    <div className="flex items-center gap-1">
                      {secret?.canReveal !== false && secret?.hasRecoverablePassword ? (
                        <button
                          type="button"
                          onClick={async () => {
                            if (passwordVisible) {
                              setPasswordVisible(false);
                              setRevealedPassword('');
                              return;
                            }
                            const next = await revealStaffPassword();
                            if (next) setPasswordVisible(true);
                          }}
                          className="text-[11px] font-bold text-slate-600"
                        >
                          {passwordVisible ? tx(language, 'Yashirish', 'Скрыть', 'Hide') : tx(language, "Ko'rsatish", 'Показать', 'Show')}
                        </button>
                      ) : null}
                      {secret?.canReveal !== false && secret?.hasRecoverablePassword ? (
                        <button
                          type="button"
                          onClick={async () => {
                            const next = await revealStaffPassword();
                            if (next) await copyStaffValue(next, tx(language, 'Parol', 'Пароль', 'Password'));
                          }}
                          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-600"
                        >
                          <Copy className="h-3.5 w-3.5" />{tx(language, 'Nusxa', 'Копия', 'Copy')}
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {secret?.canReveal === false ? (
                    <div className="font-mono font-bold tracking-widest text-slate-400">••••••••</div>
                  ) : secret?.hasRecoverablePassword ? (
                    <>
                      {!stepUpToken && (
                        <div className="mb-2 space-y-2">
                          <input
                            type="password"
                            value={ownerPassword}
                            onChange={(e) => setOwnerPassword(e.target.value)}
                            placeholder={tx(language, 'Joriy parol', 'Текущий пароль', 'Current password')}
                            className="h-10 w-full rounded-xl border border-slate-200 px-3 text-[13px] font-bold"
                          />
                        </div>
                      )}
                      <div className="font-mono font-bold">{passwordVisible && revealedPassword ? revealedPassword : '••••••••'}</div>
                    </>
                  ) : (
                    <p className="text-[12px] font-semibold text-amber-700">{tx(language, "Parol ko'rsatilmaydi — yangilang", 'Пароль не отображается — обновите', 'Password is hidden — update it')}</p>
                  )}
                </div>
              )}
              <div className="rounded-xl border border-slate-100 p-3"><span className="text-[10px] uppercase font-bold text-slate-400">{tx(language, 'Telefon', 'Телефон', 'Phone')}</span><div className="font-bold">{card.phone || '—'}</div></div>
              {!canSeeStaffPasswords && (
                <p className="text-[11px] text-slate-400">{tx(language, 'Parol ko\'rsatilmaydi. Yangilash uchun pastdagi tugmadan foydalaning.', 'Пароль скрыт. Обновите его кнопкой ниже.', 'The password is hidden. Use the button below to change it.')}</p>
              )}
            </div>
          )}
        </div>
        <div className="border-t border-slate-200 p-3 flex gap-2 bg-white">
          <button type="button" onClick={onEdit} className="h-11 px-3 rounded-xl border border-slate-200 text-sm font-semibold inline-flex items-center gap-1.5"><KeyRound className="w-4 h-4" />{phone ? tx(language, 'Parol', 'Пароль', 'Password') : tx(language, 'Parolni yangilash', 'Сменить пароль', 'Reset password')}</button>
          <button type="button" onClick={onDelete} className="w-11 h-11 rounded-xl border border-rose-100 text-rose-600 grid place-items-center"><Trash2 className="w-4 h-4" /></button>
          {!phone && <button type="button" onClick={onClose} className="ml-auto h-11 px-4 rounded-xl border border-slate-200 text-sm font-semibold">{tx(language, 'Yopish', 'Закрыть', 'Close')}</button>}
          <button type="button" onClick={onEdit} className={cn('h-11 px-4 rounded-xl bg-emerald-600 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5', phone && 'flex-1')}>
            <Pencil className="w-4 h-4" />{tx(language, 'Tahrirlash', 'Изменить', 'Edit')}
          </button>
        </div>
      </aside>
    </div>
  );
  if (typeof document === 'undefined') return drawer;
  return createPortal(drawer, document.body);
}

function DayDetails({ dayKey, data, language, onClose }) {
  const th = 'px-1.5 py-1 text-left text-[9.5px] font-extrabold uppercase tracking-wide text-slate-500 bg-slate-100 border border-slate-200';
  const td = 'px-1.5 py-1 border border-slate-200 align-top leading-tight break-words';
  const kindCls = { done: 'text-emerald-600', live: 'text-teal-700', plan: 'text-slate-500' };
  const dotCls = { done: 'bg-emerald-500', live: 'bg-[#1499AD]', plan: 'bg-slate-300' };
  return (
    <section className="mt-2.5 rounded-lg border border-slate-300 overflow-hidden bg-white" aria-label={tx(language, "Kun ma'lumoti", 'Данные за день', 'Day details')}>
      <header className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[#0C1222] text-white">
        <b className="text-[12px] font-extrabold truncate">{formatClinicDateWithWeekday(dayKey, language)}</b>
        <button type="button" onClick={onClose} aria-label={tx(language, 'Yopish', 'Закрыть', 'Close')} className="w-5 h-5 grid place-items-center rounded text-slate-300 hover:text-white"><X className="w-3.5 h-3.5" /></button>
      </header>
      <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50">
        <div className="px-2.5 py-1.5">
          <span className="block text-[9.5px] font-bold uppercase tracking-wide text-slate-400">{tx(language, 'Bemorlar', 'Пациенты', 'Patients')}</span>
          <b className="text-[14px] font-extrabold tabular-nums">{data.patients}</b>
        </div>
        <div className="px-2.5 py-1.5 border-l border-slate-200">
          <span className="block text-[9.5px] font-bold uppercase tracking-wide text-slate-400">{tx(language, 'Tushum', 'Выручка', 'Revenue')}</span>
          <b className="text-[14px] font-extrabold tabular-nums">{fmtMoney(data.income)}</b>
        </div>
      </div>
      <div className="p-2 space-y-2.5">
        <div>
          <div className="text-[11px] font-bold text-slate-700 mb-1">{tx(language, "Bemorlar ro'yxati", 'Список пациентов', 'Patients')} <span className="text-slate-400 font-semibold">({data.appointments.length})</span></div>
          {data.appointments.length === 0 ? (
            <p className="text-[11.5px] text-slate-400 py-1">{tx(language, "Bu kunda qabul yo'q.", 'В этот день приёмов нет.', 'No visits on this day.')}</p>
          ) : (
            <table className="w-full table-fixed border-collapse text-[11.5px]">
              <colgroup><col style={{ width: 42 }} /><col /><col /><col style={{ width: 78 }} /></colgroup>
              <thead>
                <tr>
                  <th className={th}>{tx(language, 'Vaqt', 'Время', 'Time')}</th>
                  <th className={th}>{tx(language, 'Bemor', 'Пациент', 'Patient')}</th>
                  <th className={th}>{tx(language, 'Xizmat', 'Услуга', 'Service')}</th>
                  <th className={th}>{tx(language, 'Holat', 'Статус', 'Status')}</th>
                </tr>
              </thead>
              <tbody>
                {data.appointments.map((a, i) => (
                  <tr key={a.id || `${a.time}-${a.patient}-${i}`}>
                    <td className={cn(td, 'font-bold tabular-nums')}>{a.time || '—'}</td>
                    <td className={cn(td, 'font-semibold')}>{a.patient || '—'}</td>
                    <td className={td}>{a.service || '—'}</td>
                    <td className={td}>
                      <span className={cn('inline-flex items-start gap-1 font-semibold', kindCls[a.kind])}>
                        <i className={cn('w-1.5 h-1.5 rounded-full mt-[5px] shrink-0', dotCls[a.kind])} />
                        {appointmentStatusText(a.status, language)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div>
          <div className="text-[11px] font-bold text-slate-700 mb-1">{tx(language, "To'lovlar", 'Платежи', 'Payments')} <span className="text-slate-400 font-semibold">({data.payments.length})</span></div>
          {data.payments.length === 0 ? (
            <p className="text-[11.5px] text-slate-400 py-1">{tx(language, "Bu kuni to'lov yo'q.", 'В этот день платежей нет.', 'No payments on this day.')}</p>
          ) : (
            <table className="w-full table-fixed border-collapse text-[11.5px]">
              <colgroup><col style={{ width: '34%' }} /><col style={{ width: 96 }} /><col /></colgroup>
              <thead>
                <tr>
                  <th className={th}>{tx(language, 'Bemor', 'Пациент', 'Patient')}</th>
                  <th className={cn(th, 'text-right')}>{tx(language, "To'lov", 'Сумма', 'Paid')}</th>
                  <th className={th}>{tx(language, 'Qaysi xizmat uchun', 'За какую услугу', 'Paid for')}</th>
                </tr>
              </thead>
              <tbody>
                {data.payments.map((r, i) => (
                  <tr key={r.id || `${r.patient}-${i}`}>
                    <td className={cn(td, 'font-semibold')}>
                      {r.patient || '—'}
                      {r.time && <span className="block text-[10px] font-medium text-slate-400 tabular-nums">{r.time}</span>}
                    </td>
                    <td className={cn(td, 'text-right font-bold tabular-nums text-emerald-700')}>{fmtMoney(r.amount)}</td>
                    <td className={td} title={r.approx ? tx(language, "Taxminiy: to'lov yozuvida xizmat saqlanmagan", 'Примерно: в платеже услуга не сохранена', 'Approximate: the payment has no saved service') : undefined}>
                      {r.service ? <>{r.approx && <span className="text-slate-400">≈ </span>}{r.service}</> : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className={cn(td, 'bg-slate-50 font-extrabold')}>{tx(language, 'Jami', 'Итого', 'Total')}</td>
                  <td className={cn(td, 'bg-slate-50 text-right font-extrabold tabular-nums')}>{fmtMoney(data.income)}</td>
                  <td className={cn(td, 'bg-slate-50')} />
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}

function QaButton({ onClick, icon, label, primary }) {
  return (
    <button type="button" onClick={onClick} className={cn('h-14 rounded-xl border text-[11px] font-semibold flex flex-col items-center justify-center gap-1', primary ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-slate-200 text-slate-700')}>
      <span className={primary ? 'text-white' : 'text-[#1499AD]'}>{icon}</span>
      {label}
    </button>
  );
}

function Kpi({ label, value, onClick }) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">
        <span className="truncate">{label}</span>
        {onClick && <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-300 group-hover:text-[#1499AD] group-hover:translate-x-0.5 transition-all" />}
      </span>
      <b className="block text-lg font-extrabold tracking-tight mt-0.5 truncate">{value}</b>
    </>
  );
  if (!onClick) return <div className="border border-slate-100 rounded-xl px-3 py-2.5 min-w-0">{body}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      className="group border border-slate-200 rounded-xl px-3 py-2.5 min-w-0 text-left cursor-pointer hover:border-[#1499AD] hover:bg-teal-50/50 hover:shadow-sm active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1499AD] transition-all"
    >
      {body}
    </button>
  );
}
