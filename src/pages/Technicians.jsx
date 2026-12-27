import { useState, useEffect } from 'react';
import { buildImplantChartStatuses } from '@/lib/implantChartStatuses';
import { BackClose } from '@/hooks/useBackClose';
import { useRestorableState } from '@/hooks/useRestorableState';
/* Technicians Management Module */
import { 
  Wrench, Plus, Search, Calendar, User, Clock, 
  CheckCircle2, Send, 
  UserPlus, Phone, Briefcase, X, PackageCheck, Truck, MessageCircle, Camera, Package, Home, ChevronRight, ArrowRight
} from 'lucide-react';
import { Tooth } from '@/components/ui/Icons';
import { base44 } from '@/api/base44Client';
import { requiredFieldErrors } from '@/api/entityWrite';
import { serverAccessToken } from '@/api/supabaseClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { cn, formatPhone, readPhoneMaskChange } from '@/lib/utils';
import { formatClinicDate } from '@/lib/clinicTime';
import { HeaderAction, PageFrame, PageHeader } from '@/components/layout/PageHeader';
import { useTranslation } from '@/i18n/LanguageContext';
import { useAuth } from '@/lib/AuthContext';
import PatientSelect from '@/components/patients/PatientSelect';
import { ClinicDateField } from '@/components/ui/ClinicDateField';
import ProfessionalOdontogram from '@/components/patients/ProfessionalOdontogram';
import { motion, AnimatePresence } from 'framer-motion';
import { tashkentToday } from '@/lib/clinicTime';
import { appearsOnSchedule } from '@/lib/scheduleDoctors';

const statusConfig = {
  Draft: { labelKey: 'technicians.status.Draft', color: 'bg-slate-100 text-slate-600 border-slate-200', icon: Clock },
  Sent: { labelKey: 'technicians.status.Sent', color: 'bg-blue-50 text-blue-600 border-blue-100', icon: Send },
  'In Progress': { labelKey: 'technicians.status.In Progress', color: 'bg-amber-50 text-amber-600 border-amber-100', icon: Truck },
  Received: { labelKey: 'technicians.status.Received', color: 'bg-indigo-50 text-indigo-600 border-indigo-100', icon: PackageCheck },
  Completed: { labelKey: 'technicians.status.Completed', color: 'bg-emerald-50 text-emerald-600 border-emerald-100', icon: CheckCircle2 }
};

const CONSTRUCTION_TYPES = [
  { value: "Karonka (Siyish)", labelKey: 'remaining.technicians.crown' }, // i18n-allow: seed catalog value
  { value: "Ko'prik (Bridge)", labelKey: 'remaining.technicians.bridge' }, // i18n-allow: seed catalog value
  { value: 'Vinir', labelKey: 'remaining.technicians.veneer' },
  { value: 'Inlay/Onlay', labelKey: 'remaining.technicians.inlay' },
  { value: "Protez (To'liq)", labelKey: 'remaining.technicians.fullDenture' }, // i18n-allow: seed catalog value
  { value: 'Byugel protez', labelKey: 'remaining.technicians.partialDenture' }, // i18n-allow: seed catalog value
  { value: 'Vaqtinchalik', labelKey: 'remaining.technicians.temporary' }, // i18n-allow: seed catalog value
];

export default function Technicians() {
  const { t } = useTranslation();
  const { isDoctor, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useRestorableState('activeTab', "jobs");
  const [jobs, setJobs] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useRestorableState('search', '');
  const [statusFilter, setStatusFilter] = useRestorableState('statusFilter', () => (isDoctor && !isAdmin ? 'active' : 'all'));
  const [expandedJobId, setExpandedJobId] = useState(null);
  const [smsModal, setSmsModal] = useState({ open: false, job: null });
  const [smsSending, setSmsSending] = useState(false);
  
  // Modals state
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [techModalOpen, setTechModalOpen] = useState(false);

  // Form states
  const [jobForm, setJobForm] = useState({
    patient_id: '',
    patient_name: '',
    work_type: '', // Material (Zirconia, Metal etc)
    construction_type: '', // Karonka, Ko'prik, Vinir...
    shade: '', // Rangi (A1, A2, B1...)
    technician_id: '',
    technician_name: '',
    doctor_id: '',
    doctor_name: '',
    tooth_number: '',
    cost: '',
    deadline: '',
    impression_date: tashkentToday(),
    status: 'Sent',
    notes: '',
    photo_urls: []
  });
  const [jobStep, setJobStep] = useState(1);

  const [techForm, setTechForm] = useState({
    name: '',
    phone: '',
    specialization: '',
    is_active: true
  });
  const [techFieldErrors, setTechFieldErrors] = useState({});

  const loadData = async () => {
    setLoading(true);
    try {
      const [jobsData, techsData, patientsData, staffData] = await Promise.all([
        base44.entities.TechnicianJob.list('-created_date', 100),
        base44.entities.Technician.list('name'),
        base44.entities.Patient.list('full_name', 200),
        base44.entities.User.list('name')
      ]);
      setJobs(jobsData);
      setTechnicians(techsData);
      setPatients(patientsData);
      setDoctors(staffData.filter(u => appearsOnSchedule(u)));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const [chartStatuses, setChartStatuses] = useState({});
  useEffect(() => {
    const pid = jobForm.patient_id;
    if (!pid) {
      setChartStatuses({});
      return undefined;
    }
    let cancelled = false;
    Promise.all([
      base44.entities.TreatmentPlan.filter({ patient_id: pid }, '-created_date', 100).catch(() => []),
      base44.entities.ToothRecord.filter({ patient_id: pid }, '-created_date', 200).catch(() => []),
    ]).then(([plans, records]) => {
      if (cancelled) return;
      setChartStatuses(buildImplantChartStatuses({ plans, toothRecords: records }).statuses);
    });
    return () => { cancelled = true; };
  }, [jobForm.patient_id]);

  const handleCreateJob = async () => {
    try {
      const patient = patients.find(p => p.id === jobForm.patient_id);
      const tech = technicians.find(t => t.id === jobForm.technician_id);
      const doc = doctors.find(d => d.id === jobForm.doctor_id);

      const saved = await base44.entities.TechnicianJob.create({
        ...jobForm,
        patient_name: patient?.full_name || jobForm.patient_name,
        technician_name: tech?.name || jobForm.technician_name,
        doctor_name: doc?.name || doc?.full_name || jobForm.doctor_name,
        cost: parseFloat(jobForm.cost) || 0
      });
      if (saved?.id) setJobs((prev) => [saved, ...(prev || []).filter((row) => row.id !== saved.id)]);
      setJobModalOpen(false);
      setJobForm({ 
        patient_id: '', patient_name: '', work_type: '', construction_type: '', shade: '',
        technician_id: '', technician_name: '', doctor_id: '', doctor_name: '',
        tooth_number: '', cost: '', deadline: '', impression_date: tashkentToday(),
        status: 'Sent', notes: '', photo_urls: [] 
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateTech = async () => {
    const name = String(techForm.name || '').trim();
    const errors = requiredFieldErrors({ name });
    setTechFieldErrors(errors);
    if (errors.name) return;
    try {
      await base44.entities.Technician.create({ ...techForm, name });
      setTechModalOpen(false);
      setTechForm({ name: '', phone: '', specialization: '', is_active: true });
      setTechFieldErrors({});
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const sendArrivalNotification = async (job) => {
    try {
      const patient = patients.find(p => p.id === job.patient_id);
      if (patient?.telegram_chat_id) {
        const BACKEND_URL = window.location.hostname === 'localhost' ? 'http://localhost:3000' : '';
        await fetch(`${BACKEND_URL}/notifications/send-custom`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${await serverAccessToken()}`
          },
          body: JSON.stringify({
            chatId: patient.telegram_chat_id,
            message: t('remaining.technicians.arrivalMessage', { name: patient.full_name, tooth: job.tooth_number })
          })
        });
      }
    } catch (e) {
      console.error('Failed to send notification:', e);
    }
  };

  const updateStatus = async (id, newStatus) => {
    try {
      await base44.entities.TechnicianJob.update(id, { status: newStatus });
      
      const job = jobs.find(j => j.id === id);
      if (newStatus === 'Received') {
        sendArrivalNotification(job);
      }
      
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const ACTIVE_STATUSES = ['Sent', 'In Progress', 'Received'];

  const statusCounts = {
    all: jobs.length,
    active: jobs.filter(j => ACTIVE_STATUSES.includes(j.status)).length,
    Sent: jobs.filter(j => j.status === 'Sent').length,
    'In Progress': jobs.filter(j => j.status === 'In Progress').length,
    Received: jobs.filter(j => j.status === 'Received').length,
    Completed: jobs.filter(j => j.status === 'Completed').length,
  };

  const filteredJobs = jobs.filter(j => {
    const q = search.toLowerCase().trim();
    const matchesSearch = !q ||
      j.patient_name?.toLowerCase().includes(q) ||
      j.work_type?.toLowerCase().includes(q) ||
      j.construction_type?.toLowerCase().includes(q) ||
      j.technician_name?.toLowerCase().includes(q) ||
      String(j.tooth_number || '').includes(q);
    if (!matchesSearch) return false;
    if (statusFilter === 'all') return true;
    if (statusFilter === 'active') return ACTIVE_STATUSES.includes(j.status);
    return j.status === statusFilter;
  });

  const statusChips = [
    { key: 'all', label: t('common.all'), count: statusCounts.all },
    { key: 'Sent', label: t(statusConfig.Sent.labelKey), count: statusCounts.Sent },
    { key: 'In Progress', label: t(statusConfig['In Progress'].labelKey), count: statusCounts['In Progress'] },
    { key: 'Received', label: t(statusConfig.Received.labelKey), count: statusCounts.Received },
    { key: 'Completed', label: t(statusConfig.Completed.labelKey), count: statusCounts.Completed },
  ];

  return (
    <PageFrame className="bg-[#F4F6F9] md:bg-transparent px-3 md:px-0">
      <PageHeader
        className="pt-1 md:pt-0"
        title={t('technicians.title')}
        subtitle={t('remaining.technicians.subtitle')}
        actions={activeTab === 'jobs' ? (
          <HeaderAction onClick={() => setJobModalOpen(true)} ariaLabel={t('remaining.technicians.newOrder')} />
        ) : (
          <HeaderAction onClick={() => setTechModalOpen(true)} ariaLabel={t('remaining.technicians.newTech')} icon={UserPlus} />
        )}
      />

      {/* Soft tabs */}
      <div className="flex items-center gap-1 p-1 bg-white rounded-xl border border-slate-200/80 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab('jobs')}
          className={cn(
            'flex-1 min-h-11 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5',
            activeTab === 'jobs'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-500 hover:bg-slate-50'
          )}
        >
          <Briefcase className="w-3.5 h-3.5" />
          {t('technicians.jobs')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('techs')}
          className={cn(
            'flex-1 min-h-11 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5',
            activeTab === 'techs'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-500 hover:bg-slate-50'
          )}
        >
          <User className="w-3.5 h-3.5" />
          {t('technicians.techs')}
        </button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsContent value="jobs" className="space-y-3 mt-0">
          {/* Status chips */}
          <div className="flex gap-2 overflow-x-auto pb-0.5 -mx-0.5 px-0.5 scrollbar-none">
            {isDoctor && !isAdmin && (
              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                className={cn(
                  'shrink-0 h-8 max-md:h-11 px-3 max-md:px-4 rounded-full max-md:rounded-xl text-[12px] max-md:text-[13px] font-bold border transition-all flex items-center gap-1.5',
                  statusFilter === 'active'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-500 border-slate-200'
                )}
              >
                {t('common.active')}
                <span className={cn(
                  'min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center',
                  statusFilter === 'active' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                )}>{statusCounts.active}</span>
              </button>
            )}
            {statusChips.map(chip => (
              <button
                type="button"
                key={chip.key}
                onClick={() => setStatusFilter(chip.key)}
                className={cn(
                  'shrink-0 h-8 max-md:h-11 px-3 max-md:px-4 rounded-full max-md:rounded-xl text-[12px] max-md:text-[13px] font-bold border transition-all flex items-center gap-1.5',
                  statusFilter === chip.key
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/20'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                )}
              >
                {chip.label}
                <span className={cn(
                  'min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center',
                  statusFilter === chip.key ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                )}>
                  {chip.count}
                </span>
              </button>
            ))}
          </div>

          {/* Phone KPI tiles (design extra-13) */}
          <div className="grid grid-cols-2 gap-2 md:hidden" data-testid="lab-kpis">
            {[
              [t('remaining.technicians.totalJobs'), statusCounts.all, 'bg-blue-50 border-blue-100 text-blue-700', Package],
              [t('technicians.status.In Progress'), statusCounts['In Progress'], 'bg-amber-50 border-amber-100 text-amber-700', Clock],
              [t('technicians.status.Sent'), statusCounts.Sent, 'bg-emerald-50 border-emerald-100 text-emerald-700', CheckCircle2],
              [t('technicians.status.Received'), statusCounts.Received, 'bg-violet-50 border-violet-100 text-violet-700', Home],
            ].map(([label, val, tone, Icon]) => (
              <div key={label} className={cn('rounded-2xl border p-3 flex items-center gap-3', tone)}>
                <span className="w-11 h-11 rounded-xl bg-white/80 grid place-items-center shrink-0"><Icon className="w-5 h-5" /></span>
                <div className="min-w-0">
                  <p className="text-[12px] font-bold uppercase truncate">{label}</p>
                  <p className="text-[20px] font-extrabold text-slate-900 leading-tight">{val} <small className="text-[13px] font-semibold opacity-70">{t('common.countUnit')}</small></p>
                </div>
              </div>
            ))}
          </div>

          {/* Sticky search */}
          <div className="sticky top-0 z-20 -mx-0.5 px-0.5 py-0.5 md:static md:p-0 bg-[#F4F6F9]/95 md:bg-transparent backdrop-blur-sm md:backdrop-blur-none">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder={t('remaining.technicians.searchPlaceholder')}
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-10 h-11 rounded-xl border-slate-200 bg-white shadow-sm font-medium text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 md:gap-4">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-28 bg-white rounded-2xl border border-slate-100 animate-pulse" />
              ))
            ) : filteredJobs.length === 0 ? (
              <div className="col-span-full flex flex-col items-center justify-center py-14 px-6 bg-white rounded-2xl border border-slate-100 shadow-sm">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                  <Wrench className="w-7 h-7" />
                </div>
                <p className="text-slate-800 font-bold text-base text-center">{t('remaining.technicians.emptyTitle')}</p>
                <p className="text-slate-500 text-sm text-center mt-1 max-w-xs">
                  {t('remaining.technicians.emptyHint')}
                </p>
                <button
                  type="button"
                  onClick={() => setJobModalOpen(true)}
                  className="mt-5 h-12 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center gap-2 active:scale-95 transition-all shadow-lg shadow-emerald-600/25"
                >
                  <Plus className="w-4 h-4" />
                  {t('remaining.technicians.newOrder')}
                </button>
              </div>
            ) : filteredJobs.map(job => {
              const cfg = statusConfig[job.status] || statusConfig.Draft;
              const StatusIcon = cfg.icon;
              const expanded = expandedJobId === job.id;
              return (
                <motion.div
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  key={job.id}
                  onClick={() => setExpandedJobId(expanded ? null : job.id)}
                  className="bg-white rounded-2xl border border-slate-200/80 p-3.5 md:p-5 shadow-sm active:shadow-md transition-all cursor-pointer md:cursor-default"
                >
                  <div className="flex items-start justify-between gap-2 mb-2.5">
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-slate-900 text-[15px] md:text-base leading-tight truncate">
                        {job.patient_name || t('remaining.technicians.patientFallback')}
                      </h3>
                      <p className="text-[12px] md:text-[13px] text-slate-600 font-medium mt-0.5 truncate">
                        {[job.construction_type, job.work_type].filter(Boolean).join(' · ') || t('remaining.technicians.workTypeMissing')}
                        {job.shade ? ` · ${job.shade}` : ''}
                      </p>
                    </div>
                    <div className={cn(
                      'shrink-0 px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 border',
                      cfg.color
                    )}>
                      <StatusIcon className="w-3 h-3" />
                      {t(cfg.labelKey)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] md:text-xs text-slate-500 font-medium mb-3">
                    <span className="inline-flex items-center gap-1 text-slate-700 font-semibold">
                      <Tooth className="w-3.5 h-3.5 text-emerald-600" />
                      #{job.tooth_number || '—'}
                    </span>
                    <span className="inline-flex items-center gap-1 truncate max-w-[140px]">
                      <Wrench className="w-3 h-3 text-slate-400" />
                      {job.technician_name || t('remaining.technicians.noTech')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-rose-400" />
                      {job.deadline ? formatClinicDate(job.deadline) : t('remaining.technicians.noDeadline')}
                    </span>
                    {job.cost != null && job.cost !== '' && (
                      <span className="text-emerald-700 font-bold ml-auto">
                        {Number(job.cost).toLocaleString()} {t('common.currency')}
                      </span>
                    )}
                  </div>

                  {job.notes && (
                    <p className="text-[11px] text-slate-500 italic mb-3 line-clamp-2 bg-slate-50 rounded-lg px-2.5 py-1.5">
                      {job.notes}
                    </p>
                  )}

                  {Array.isArray(job.photo_urls) && job.photo_urls.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-3" onClick={e => e.stopPropagation()}>
                      {job.photo_urls.map((url, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            const w = window.open();
                            if (w) w.document.write(`<img src="${url}" style="max-width:100%;margin:auto;display:block;" />`);
                          }}
                          className="w-10 h-10 rounded-lg border border-slate-200 overflow-hidden bg-slate-50"
                        >
                          <img src={url} alt="" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}

                  <div
                    className={cn('space-y-2 relative z-10', !expanded && 'hidden md:block')}
                    onClick={e => e.stopPropagation()}
                  >
                    {job.status === 'Sent' && (
                      <button
                        type="button"
                        onClick={() => updateStatus(job.id, 'In Progress')}
                        className="w-full flex items-center justify-center gap-2 h-11 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white font-bold text-sm transition-all"
                      >
                        <Truck className="w-4 h-4" />
                        {t('technicians.actions.sentToTech')}
                      </button>
                    )}
                    {job.status === 'In Progress' && (
                      <button
                        type="button"
                        onClick={() => updateStatus(job.id, 'Received')}
                        className="w-full flex items-center justify-center gap-2 h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white font-bold text-sm transition-all"
                      >
                        <PackageCheck className="w-4 h-4" />
                        {t('technicians.actions.arrivedAtClinic')}
                      </button>
                    )}
                    {job.status === 'Received' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setSmsModal({ open: true, job })}
                          className="flex-1 flex items-center justify-center gap-2 h-11 rounded-xl bg-emerald-500 hover:bg-emerald-600 active:scale-[0.98] text-white font-bold text-sm transition-all"
                        >
                          <MessageCircle className="w-4 h-4" />
                          {t('technicians.actions.sendSms')}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStatus(job.id, 'Completed')}
                          className="flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-slate-900 hover:bg-black active:scale-[0.98] text-white font-bold text-xs transition-all"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {t('technicians.actions.installed')}
                        </button>
                      </div>
                    )}
                    {job.status === 'Completed' && (
                      <div className="flex items-center justify-center gap-2 h-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 font-bold text-sm">
                        <CheckCircle2 className="w-4 h-4" /> {t('technicians.actions.completed')}
                      </div>
                    )}
                  </div>
                  {!expanded && job.status !== 'Completed' && (
                    <p className="md:hidden text-center text-[10px] text-slate-400 font-semibold mt-1">
                      {t('remaining.technicians.tapForActions')}
                    </p>
                  )}
                </motion.div>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="techs" className="mt-0">
           {loading && technicians.length === 0 ? (
             <div className="h-28 rounded-2xl bg-slate-100 animate-pulse" aria-busy="true" />
           ) : null}
           <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {technicians.map(tech => (
                <div key={tech.id} className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 flex flex-col gap-3 active:border-emerald-200 transition-all">
                  <div className="flex items-center justify-between">
                     <div className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center">
                       <User className="w-5 h-5 text-slate-400" />
                     </div>
                     <span className={cn("px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest", tech.is_active ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-400")}>
                        {tech.is_active ? t('technicians.techForm.active') : t('technicians.techForm.inactive')}
                     </span>
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base tracking-tight">{tech.name}</h3>
                    <p className="text-slate-400 text-xs font-semibold mt-1 flex items-center gap-1.5">
                       <Briefcase className="w-3 h-3" />
                       {tech.specialization || t('technicians.techForm.general')}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-50 flex items-center justify-between">
                     <p className="text-slate-500 font-semibold text-sm flex items-center gap-2">
                        <Phone className="w-4 h-4 text-emerald-500" />
                        {formatPhone(tech.phone)}
                     </p>
                  </div>
                </div>
              ))}
              <div
                onClick={() => setTechModalOpen(true)}
                className="p-4 sm:p-5 rounded-2xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center gap-2 text-slate-300 hover:border-emerald-300 hover:text-emerald-400 transition-all cursor-pointer min-h-[110px]"
              >
                  <UserPlus className="w-8 h-8" />
                  <span className="font-bold text-xs uppercase tracking-widest">{t('remaining.technicians.addTech')}</span>
              </div>
           </div>
        </TabsContent>
      </Tabs>

      <BackClose open={!!(smsModal.open && smsModal.job)} onClose={() => setSmsModal({ open: false, job: null })} />
      {/* === SMS Modal === */}
      {smsModal.open && smsModal.job && (() => {
        const job = smsModal.job;
        const patient = patients.find(p => p.id === job.patient_id);
        const smsText = t('technicians.smsModal.template', {
          name: job.patient_name,
          type: job.construction_type || job.work_type || '—',
          teeth: job.tooth_number || '—',
          shade: job.shade || '—',
        });

        return (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm">
            <div className="bg-white rounded-[3rem] shadow-2xl w-full max-w-md mx-4 overflow-hidden">
              <div className="bg-emerald-500 p-6 text-white">
                <div className="flex items-center gap-3 mb-1">
                  <MessageCircle className="w-7 h-7" />
                  <h2 className="text-xl font-black tracking-tight">{t('technicians.smsModal.title')}</h2>
                </div>
                <p className="text-emerald-100 text-xs font-bold uppercase tracking-widest">{t('technicians.smsModal.subtitle')}</p>
              </div>

              <div className="p-6 space-y-4">
                {/* Bemor info */}
                <div className="flex items-center gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center">
                    <User className="w-5 h-5 text-indigo-600" />
                  </div>
                  <div>
                    <p className="font-black text-slate-900">{job.patient_name}</p>
                    <p className="text-xs text-slate-400 font-bold">
                      {patient?.phone || patient?.telegram_chat_id ? `Tel: ${patient?.phone || '—'}` : t('technicians.smsModal.noPhone')}
                    </p>
                  </div>
                </div>

                {/* SMS Preview */}
                <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4">
                  <p className="text-[10px] font-black text-emerald-400 uppercase tracking-widest mb-2">{t('technicians.smsModal.messagePreview')}</p>
                  <p className="text-sm text-slate-700 font-medium whitespace-pre-line leading-relaxed">{smsText}</p>
                </div>

                {!patient?.telegram_chat_id && (
                  <div className="p-3 bg-amber-50 border border-amber-100 rounded-xl">
                    <p className="text-xs text-amber-600 font-bold">{t('technicians.smsModal.telegramHint')}</p>
                  </div>
                )}
              </div>

              <div className="px-6 pb-6 flex gap-3">
                <button
                  onClick={() => setSmsModal({ open: false, job: null })}
                  className="flex-1 h-12 rounded-2xl border border-slate-200 text-slate-500 font-black text-sm uppercase tracking-widest hover:bg-slate-50 transition-all"
                >
                  {t('common.cancel')}
                </button>
                <button
                  disabled={smsSending}
                  onClick={async () => {
                    setSmsSending(true);
                    try {
                      if (patient?.telegram_chat_id) {
                        const BACKEND_URL = window.location.hostname === 'localhost' ? 'http://localhost:3000' : '';
                        await fetch(`${BACKEND_URL}/notifications/send-custom`, {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${await serverAccessToken()}`
                          },
                          body: JSON.stringify({
                            chatId: patient.telegram_chat_id,
                            message: smsText
                          })
                        });
                      }
                      await updateStatus(job.id, 'Completed');
                      setSmsModal({ open: false, job: null });
                    } catch (e) {
                      console.error('SMS send error:', e);
                      await updateStatus(job.id, 'Completed');
                      setSmsModal({ open: false, job: null });
                    } finally {
                      setSmsSending(false);
                    }
                  }}
                  className="flex-1 h-12 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-sm uppercase tracking-widest transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg shadow-emerald-100"
                >
                  {smsSending ? (
                    <><span className="animate-spin">⏳</span> {t('technicians.smsModal.sending')}</>
                  ) : (
                    <><MessageCircle className="w-4 h-4" /> {t('technicians.smsModal.send')}</>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Creation Modal (Job) */}
      <Dialog open={jobModalOpen} onOpenChange={(open) => {
        setJobModalOpen(open);
        if (!open) {
          setJobStep(1);
          setJobForm({ patient_id: '', patient_name: '', work_type: '', construction_type: '', shade: '', technician_id: '', technician_name: '', doctor_id: '', doctor_name: '', tooth_number: '', cost: '', deadline: '', impression_date: tashkentToday(), status: 'Sent', notes: '', photo_urls: [] });
        }
      }}>
        <DialogContent className="fixed left-[50%] top-[50%] translate-x-[-50%] translate-y-[-50%] w-[95vw] max-w-4xl h-[85vh] sm:h-[90vh] p-0 border-none rounded-[2rem] overflow-hidden bg-white flex flex-col shadow-2xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95 data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-1/2">
          
          {/* Header */}
          <div className="bg-gradient-to-r from-emerald-500 via-emerald-600 to-teal-600 px-6 py-4 flex items-center justify-between shrink-0 rounded-t-[2rem]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-white backdrop-blur-sm shadow-sm">
                <Wrench className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <DialogTitle className="text-base font-black text-white uppercase tracking-tight">
                  {t('remaining.technicians.createOrder')}
                </DialogTitle>
                <p className="text-[9px] font-bold text-white/80 uppercase tracking-widest mt-0.5">{t('remaining.technicians.labVisit')}</p>
              </div>
            </div>
            <button 
              onClick={() => setJobModalOpen(false)}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center backdrop-blur-sm transition-all active:scale-95"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          {/* Compact Stepper Header */}
          <div className="bg-slate-50 border-b border-slate-100 px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-center shrink-0">
            <div className="flex items-center gap-2 sm:gap-4">
              {/* Step 1 */}
              <div className={cn("flex items-center gap-1 sm:gap-2 transition-all", jobStep === 1 ? "opacity-100" : "opacity-40")}>
                <div className={cn("w-6 h-6 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-black text-[10px] sm:text-xs shrink-0", jobStep === 1 ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-500")}>
                  {jobStep > 1 ? "✓" : "1"}
                </div>
                <span className="text-[8px] sm:text-[10px] font-black uppercase tracking-tight text-slate-700">{t('technicians.jobForm.step1')}</span>
              </div>
              <div className="w-3 sm:w-8 h-px bg-slate-200 shrink-0" />
              {/* Step 2 */}
              <div className={cn("flex items-center gap-1 sm:gap-2 transition-all", jobStep === 2 ? "opacity-100" : "opacity-40")}>
                <div className={cn("w-6 h-6 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-black text-[10px] sm:text-xs shrink-0", jobStep === 2 ? "bg-emerald-600 text-white" : jobStep > 2 ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-500")}>
                  {jobStep > 2 ? "✓" : "2"}
                </div>
                <span className="text-[8px] sm:text-[10px] font-black uppercase tracking-tight text-slate-700">{t('technicians.jobForm.step2')}</span>
              </div>
              <div className="w-3 sm:w-8 h-px bg-slate-200 shrink-0" />
              {/* Step 3 */}
              <div className={cn("flex items-center gap-1 sm:gap-2 transition-all", jobStep === 3 ? "opacity-100" : "opacity-40")}>
                <div className={cn("w-6 h-6 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-black text-[10px] sm:text-xs shrink-0", jobStep === 3 ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-500")}>3</div>
                <span className="text-[8px] sm:text-[10px] font-black uppercase tracking-tight text-slate-700">{t('technicians.jobForm.step3')}</span>
              </div>
            </div>
          </div>

          {/* Scrollable Content Area */}
          <div className="flex-1 overflow-y-auto">
            <AnimatePresence mode="wait">
              {jobStep === 1 && (
                <motion.div 
                  key="step1"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="flex flex-col items-center justify-start min-h-full px-4 pt-8 pb-4 sm:py-12 space-y-3 sm:space-y-6"
                >
                  <div className="w-11 h-11 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600 shadow-inner">
                     <UserPlus className="w-5 h-5" />
                  </div>
                  <div className="text-center space-y-0.5">
                     <h2 className="text-[15px] sm:text-xl font-bold text-slate-900 tracking-tight">{t('technicians.jobForm.selectPatient')}</h2>
                     <p className="text-slate-400 text-[10px] sm:text-sm font-medium">{t('technicians.jobForm.patientFor')}</p>
                  </div>
                  <div className="w-full max-w-sm px-2">
                    <PatientSelect 
                      patients={patients}
                      value={jobForm.patient_id}
                      onChange={(id, p) => {
                        setJobForm({...jobForm, patient_id: id, patient_name: p?.full_name || ''});
                        if (id) setTimeout(() => setJobStep(2), 300);
                      }}
                      inputClassName="h-11 max-md:h-12 rounded-xl bg-white border-slate-200 shadow-lg shadow-emerald-500/5 font-semibold text-xs max-md:text-[14px] text-emerald-600"
                    />
                  </div>
                  {!jobForm.patient_id && patients.length > 0 && (
                    <div className="w-full max-w-sm px-2 md:hidden" data-testid="lab-recent-patients">
                      <p className="text-[13px] font-bold uppercase tracking-wide text-slate-400 mb-2">{t('remaining.technicians.recentPatients')}</p>
                      <div className="space-y-2">
                        {[...patients].sort((a, b) => String(b.updated_date || b.created_date || '').localeCompare(String(a.updated_date || a.created_date || ''))).slice(0, 4).map((p, i) => (
                          <button key={p.id} type="button" onClick={() => { setJobForm({ ...jobForm, patient_id: p.id, patient_name: p.full_name || '' }); setTimeout(() => setJobStep(2), 200); }}
                            className="w-full min-h-[64px] rounded-2xl border border-slate-200 bg-white px-3 flex items-center gap-3 text-left">
                            <span className={cn('w-11 h-11 rounded-full grid place-items-center text-[14px] font-bold shrink-0', ['bg-sky-50 text-sky-600', 'bg-emerald-50 text-emerald-600', 'bg-violet-50 text-violet-600', 'bg-amber-50 text-amber-600'][i % 4])}>
                              {String(p.full_name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-[15px] font-bold text-slate-900 truncate">{p.full_name}</span>
                              <span className="block text-[13px] text-slate-500">{p.phone || '—'}</span>
                            </span>
                            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}

              {jobStep === 2 && (
                <motion.div 
                  key="step2"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="px-3 sm:px-6 py-4"
                >
                  {/* Header */}
                  <div className="flex items-center justify-between mb-3 px-1">
                    <div>
                      <h2 className="text-base sm:text-xl font-black text-slate-900 flex items-center gap-2">
                        <Tooth className="w-5 h-5 text-emerald-600" /> 
                        {t('technicians.jobForm.markTeeth')}
                      </h2>
                      <p className="text-slate-400 text-[10px] sm:text-xs font-bold mt-0.5 ml-7">{jobForm.patient_name}</p>
                    </div>
                    {jobForm.tooth_number && (
                      <div className="px-3 py-1.5 bg-emerald-600 text-white rounded-xl font-black text-sm">
                        {jobForm.tooth_number.split(', ').length} {t('common.countUnit')} ✓
                      </div>
                    )}
                  </div>

                  {/* Dental chart - no scale on mobile, just let it scroll */}
                  <div className="overflow-visible mt-4">
                    <ProfessionalOdontogram 
                      toothStatuses={chartStatuses}
                      selectedTeeth={jobForm.tooth_number ? jobForm.tooth_number.split(', ').map(fdi => {
                        const n = parseInt(fdi);
                        if (n >= 11 && n <= 18) return `ur${n - 10}`;
                        if (n >= 21 && n <= 28) return `ul${n - 20}`;
                        if (n >= 31 && n <= 38) return `ll${n - 30}`;
                        if (n >= 41 && n <= 48) return `lr${n - 40}`;
                        return fdi;
                      }) : []}
                      onChange={(ids) => {
                        const fdis = ids.map(id => {
                          if (id.startsWith('ur')) return 10 + parseInt(id.replace('ur', ''));
                          if (id.startsWith('ul')) return 20 + parseInt(id.replace('ul', ''));
                          if (id.startsWith('ll')) return 30 + parseInt(id.replace('ll', ''));
                          if (id.startsWith('lr')) return 40 + parseInt(id.replace('lr', ''));
                          return id;
                        });
                        setJobForm({...jobForm, tooth_number: fdis.sort((a,b) => a-b).join(', ')});
                      }}
                      multi={true}
                      hideChildren={false}
                    />
                  </div>

                </motion.div>
              )}

              {jobStep === 3 && (
                <motion.div 
                  key="step3"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="px-4 sm:px-8 py-4 sm:py-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-base sm:text-xl font-black text-slate-900">📋 {t('technicians.jobForm.instructions')}</h2>
                    <div className="flex flex-wrap gap-1 max-w-[150px] justify-end">
                      {jobForm.tooth_number?.split(', ').slice(0, 4).map(n => (
                        <span key={n} className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center font-black text-[10px]">{n}</span>
                      ))}
                      {jobForm.tooth_number?.split(', ').length > 4 && <span className="text-[10px] text-slate-400 font-bold self-center">+{jobForm.tooth_number.split(', ').length - 4}</span>}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-6">
                    <div className="space-y-1.5">
                      <Label className="text-[10px] max-md:text-[13px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('technicians.jobForm.constructionType')}</Label>
                      <Select onValueChange={(val) => setJobForm({...jobForm, construction_type: val})} value={jobForm.construction_type}>
                        <SelectTrigger className="h-12 sm:h-14 rounded-xl sm:rounded-2xl bg-white border-slate-100 font-bold shadow-sm">
                          <SelectValue placeholder={t('remaining.technicians.constructionPlaceholder')} />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl border-none shadow-xl">
                          {CONSTRUCTION_TYPES.map(item => (
                            <SelectItem key={item.value} value={item.value} className="rounded-xl font-bold">{t(item.labelKey)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[10px] max-md:text-[13px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('technicians.jobForm.material')}</Label>
                      <Select onValueChange={(val) => setJobForm({...jobForm, work_type: val})} value={jobForm.work_type}>
                        <SelectTrigger className="h-12 sm:h-14 rounded-xl sm:rounded-2xl bg-white border-slate-100 font-bold shadow-sm text-emerald-600">
                          <SelectValue placeholder="Zirconia, E-Max..." />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl border-none shadow-xl">
                          {["Zirconia", "E-Max", "Metal-Keramika", "Plastmassa", "Titan", "Kompozit"].map(m => (
                            <SelectItem key={m} value={m} className="rounded-xl font-bold">{m}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[10px] max-md:text-[13px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('technicians.jobForm.shade')}</Label>
                      <Select onValueChange={(val) => setJobForm({...jobForm, shade: val})} value={jobForm.shade}>
                        <SelectTrigger className="h-12 sm:h-14 rounded-xl sm:rounded-2xl bg-white border-slate-100 font-bold shadow-sm">
                          <SelectValue placeholder="A1, A2, B1..." />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl border-none shadow-xl">
                          {["A1", "A2", "A3", "A3.5", "B1", "B2", "C1", "C2", "D2", "BL1", "BL2", "BL3", "BL4"].map(s => (
                            <SelectItem key={s} value={s} className="rounded-xl font-bold">{s}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[10px] max-md:text-[13px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('technicians.jobForm.doctor')}</Label>
                      <Select onValueChange={(val) => setJobForm({...jobForm, doctor_id: val})} value={jobForm.doctor_id}>
                        <SelectTrigger className="h-12 sm:h-14 rounded-xl sm:rounded-2xl bg-white border-slate-100 font-bold shadow-sm">
                          <SelectValue placeholder={t('remaining.technicians.selectDoctor')} />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl border-none shadow-xl">
                          {doctors.map(d => (
                            <SelectItem key={d.id} value={d.id} className="rounded-xl font-bold">{d.name || d.full_name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[10px] max-md:text-[13px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('technicians.jobForm.technician')}</Label>
                      <Select onValueChange={(val) => setJobForm({...jobForm, technician_id: val})} value={jobForm.technician_id}>
                        <SelectTrigger className="h-12 sm:h-14 rounded-xl sm:rounded-2xl bg-white border-slate-100 font-bold shadow-sm text-emerald-600">
                          <SelectValue placeholder={t('remaining.technicians.selectTech')} />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl border-none shadow-xl">
                          {technicians.map(t => <SelectItem key={t.id} value={t.id} className="rounded-xl font-bold">{t.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-[10px] max-md:text-[13px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('technicians.jobForm.cost')}</Label>
                        <Input inputMode="numeric" placeholder="0" className="h-12 sm:h-14 rounded-xl sm:rounded-2xl bg-white border-slate-100 font-bold shadow-sm" value={jobForm.cost ? String(jobForm.cost).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : ''} onChange={e => setJobForm({...jobForm, cost: e.target.value.replace(/\D/g, '')})} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[10px] max-md:text-[13px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('technicians.jobForm.deadline')}</Label>
                        <ClinicDateField className="h-12 sm:h-14 rounded-xl sm:rounded-2xl bg-white border-slate-100 font-bold shadow-sm" value={jobForm.deadline} onChange={e => setJobForm({...jobForm, deadline: e.target.value})} />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] max-md:text-[13px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('technicians.jobForm.notes')}</Label>
                    <Input placeholder={t('remaining.technicians.notesPlaceholder')} className="h-12 sm:h-14 rounded-xl sm:rounded-2xl bg-white border-slate-100 font-medium shadow-sm" value={jobForm.notes} onChange={e => setJobForm({...jobForm, notes: e.target.value})} />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-[10px] max-md:text-[13px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('remaining.technicians.toothPhotos')}</Label>
                    <div className="flex flex-wrap gap-2.5 items-center pt-1">
                      {/* Upload Button */}
                      <label className="w-16 h-16 rounded-2xl border-2 border-dashed border-slate-200 hover:border-emerald-500 cursor-pointer flex flex-col items-center justify-center gap-1 text-slate-400 hover:text-emerald-600 transition-colors bg-slate-50/50">
                        <Camera className="w-5 h-5" />
                        <span className="text-[8px] font-bold uppercase tracking-tight">{t('remaining.technicians.cameraPhoto')}</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={async (e) => {
                            const files = Array.from(e.target.files || []);
                            if (files.length === 0) return;
                            
                            const loadedUrls = await Promise.all(
                              files.map(file => {
                                return new Promise((resolve) => {
                                  const reader = new FileReader();
                                  reader.onloadend = () => resolve(reader.result);
                                  reader.readAsDataURL(file);
                                });
                              })
                            );
                            setJobForm(prev => ({
                              ...prev,
                              photo_urls: [...(prev.photo_urls || []), ...loadedUrls]
                            }));
                          }}
                        />
                      </label>

                      {/* Thumbnails list */}
                      {jobForm.photo_urls?.map((url, idx) => (
                        <div key={idx} className="relative w-16 h-16 rounded-2xl overflow-hidden group border border-slate-100 shadow-sm shrink-0">
                          <img src={url} alt="Tooth" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => {
                              setJobForm(prev => ({
                                ...prev,
                                photo_urls: prev.photo_urls.filter((_, i) => i !== idx)
                              }));
                            }}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-md opacity-90 hover:opacity-100 hover:scale-105 transition-all cursor-pointer"
                          >
                            <span className="text-[10px] font-black leading-none">×</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* pb for footer */}
                  <div className="h-4" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Phone step-1 footer (design extra-14) */}
          {jobStep === 1 && (
            <div className="md:hidden border-t border-slate-100 bg-white px-4 py-3 grid grid-cols-2 gap-3 shrink-0">
              <button type="button" onClick={() => setJobModalOpen(false)} className="h-12 rounded-xl border border-slate-200 bg-slate-50 font-bold text-[13px] uppercase tracking-wider text-slate-500">{t('remaining.cases.cancelShort')}</button>
              <button type="button" disabled={!jobForm.patient_id} onClick={() => setJobStep(2)} className="h-12 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-400 text-white font-bold text-[13px] uppercase tracking-wider inline-flex items-center justify-center gap-2">{t('remaining.technicians.continue')} <ArrowRight className="w-4 h-4" /></button>
            </div>
          )}

          {/* Sticky Footer Navigation */}
          {jobStep > 1 && (
            <div className="border-t border-slate-100 bg-white px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between shrink-0 gap-3">
              <button
                onClick={() => setJobStep(prev => prev - 1)}
                className="h-12 px-5 sm:px-8 rounded-xl sm:rounded-2xl font-black uppercase tracking-widest text-slate-500 text-sm border border-slate-200 hover:bg-slate-50 active:scale-95 transition-all"
              >
                {t('technicians.jobForm.back')}
              </button>

              {jobStep === 2 ? (
                <button
                  onClick={() => setJobStep(3)}
                  disabled={!jobForm.tooth_number}
                  className="flex-1 h-12 rounded-xl sm:rounded-2xl bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-200 disabled:text-slate-400 text-white font-black text-sm uppercase tracking-widest active:scale-95 transition-all shadow-lg shadow-emerald-500/10 flex items-center justify-center gap-2"
                >
                  {t('technicians.jobForm.next')}
                  {jobForm.tooth_number && <span className="px-2 py-0.5 bg-white/20 rounded-lg text-xs">{jobForm.tooth_number.split(', ').length} {t('common.countUnit')}</span>}
                </button>
              ) : (
                <button
                  onClick={handleCreateJob}
                  className="flex-1 h-12 rounded-xl sm:rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-sm uppercase tracking-widest active:scale-95 transition-all shadow-lg shadow-emerald-500/10 flex items-center justify-center gap-2"
                >
                  ✅ {t('technicians.jobForm.finish')}
                </button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>



      {/* Creation Modal (Tech) */}
      <Dialog open={techModalOpen} onOpenChange={setTechModalOpen}>
        <DialogContent className="w-[95vw] sm:max-w-lg max-h-[90vh] p-0 rounded-[2.5rem] border-0 shadow-2xl bg-white/95 backdrop-blur-xl flex flex-col overflow-visible">
          
          {/* Header */}
          <div className="bg-gradient-to-r from-emerald-500 via-emerald-600 to-teal-600 px-6 py-4 flex items-center justify-between shrink-0 rounded-t-[2.5rem]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-white backdrop-blur-sm shadow-sm">
                <UserPlus className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <DialogTitle className="text-base font-black text-white uppercase tracking-tight">
                  {t('remaining.technicians.addTech')}
                </DialogTitle>
                <p className="text-[9px] font-bold text-white/80 uppercase tracking-widest mt-0.5">{t('remaining.technicians.techDetails')}</p>
              </div>
            </div>
            <button 
              onClick={() => setTechModalOpen(false)}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center backdrop-blur-sm transition-all active:scale-95"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          <div className="space-y-5 p-6 overflow-y-auto max-h-[60vh]">
            <div className="space-y-2">
               <Label className="text-[10px] max-md:text-[13px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('remaining.technicians.fullName')}</Label>
               <Input placeholder={t('remaining.technicians.namePlaceholder')} aria-invalid={techFieldErrors.name ? true : undefined} className="h-12 rounded-2xl bg-slate-50 border-none font-bold" value={techForm.name} onChange={e => { setTechFieldErrors((prev) => ({ ...prev, name: '' })); setTechForm({...techForm, name: e.target.value}); }} />
               {techFieldErrors.name ? <p className="text-xs font-bold text-rose-600 ml-1">{techFieldErrors.name}</p> : null}
            </div>
            <div className="space-y-2">
               <Label className="text-[10px] max-md:text-[13px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('technicians.techForm.phone')}</Label>
               <Input placeholder="+998 90 123 45 67" inputMode="tel" className="h-12 rounded-2xl bg-slate-50 border-none font-bold" value={techForm.phone} onChange={e => setTechForm({...techForm, phone: readPhoneMaskChange(techForm.phone, e)})} />
            </div>
            <div className="space-y-2">
               <Label className="text-[10px] max-md:text-[13px] font-black uppercase tracking-widest text-slate-400 ml-1">{t('remaining.technicians.specialization')}</Label>
               <Input placeholder={t('remaining.technicians.specPlaceholder')} className="h-12 rounded-2xl bg-slate-50 border-none font-bold" value={techForm.specialization} onChange={e => setTechForm({...techForm, specialization: e.target.value})} />
            </div>
          </div>

          <div className="flex gap-2 p-6 border-t border-slate-100 bg-slate-50 rounded-b-[2.5rem] shrink-0">
            <Button variant="ghost" onClick={() => setTechModalOpen(false)} className="flex-1 h-12 rounded-2xl font-bold uppercase text-[10px]">{t('common.cancel')}</Button>
            <Button onClick={handleCreateTech} className="flex-1 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white h-12 rounded-2xl font-bold uppercase text-[10px] shadow-md shadow-emerald-500/10 border-none transition-all active:scale-95">{t('common.save')}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageFrame>
  );
}
