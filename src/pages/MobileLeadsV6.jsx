import { useState, useEffect, useCallback } from 'react';
import { useRestorableState } from '@/hooks/useRestorableState';
import { motion } from 'framer-motion';
import { 
  Plus, Search, Phone, ChevronRight, 
  CheckCircle2,
  SlidersHorizontal, Palette, UserPlus, X, Calendar, FileText, MessageSquareText
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { doctorCanSeeLead, doctorLeadEmptyCopy } from '@/lib/leadAccess';
import { useTranslation } from '@/i18n/LanguageContext';
import { translate } from '@/i18n/translate';
import { HeaderAction } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import PullToRefresh from '@/components/ui/PullToRefresh';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { supabase } from '@/api/supabaseClient';
import LeadQuickView from '@/components/marketing/LeadQuickView';
import { formatPhone } from '@/lib/utils';
import { canDeleteLead } from '@/lib/leadAccess';
import { leadPhoneError, normalizeLeadPhone, readLeadPhoneChange } from '@/lib/leadPhone';
import { phoneKey } from '@/lib/phoneNumber';

// Relative time formatting helper (Uzbek language)
const formatRelativeTime = (dateStr) => {
  if (!dateStr) return '';
  const now = new Date();
  const created = new Date(dateStr);
  const diffMs = now - created;
  if (isNaN(diffMs) || diffMs < 0) return '';
  
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);
  
  if (diffMins < 1) return 'Hozirgina';
  if (diffMins < 60) return `${diffMins} daqiqa oldin`;
  if (diffHours < 24) return `${diffHours} soat oldin`;
  if (diffDays === 1) return 'Kecha';
  const day = String(created.getDate()).padStart(2, '0');
  const month = String(created.getMonth() + 1).padStart(2, '0');
  const year = created.getFullYear();
  return `${day}.${month}.${year}`;
};

// Color badge mapper based on dot color
const getStatusBadgeStyle = (dotColor) => {
  switch (dotColor) {
    case 'bg-emerald-500':
      return { bg: 'bg-emerald-50/90 border-emerald-100/50 text-emerald-700', dot: 'bg-emerald-500' };
    case 'bg-purple-500':
      return { bg: 'bg-purple-50/90 border-purple-100/50 text-purple-700', dot: 'bg-purple-500' };
    case 'bg-amber-500':
      return { bg: 'bg-amber-50/90 border-amber-100/50 text-amber-700', dot: 'bg-amber-500' };
    case 'bg-rose-500':
      return { bg: 'bg-rose-50/90 border-rose-100/50 text-rose-700', dot: 'bg-rose-500' };
    case 'bg-blue-500':
      return { bg: 'bg-blue-50/90 border-blue-100/50 text-blue-700', dot: 'bg-blue-500' };
    case 'bg-indigo-500':
      return { bg: 'bg-indigo-50/90 border-indigo-100/50 text-indigo-700', dot: 'bg-indigo-500' };
    case 'bg-slate-400':
    default:
      return { bg: 'bg-slate-50 border-slate-200/50 text-slate-600', dot: 'bg-slate-400' };
  }
};

// Lead Source metadata mapper — labels/colors; brand glyph via LeadSourceIcon
const getSourceBadgeInfo = (source) => {
  const src = (source || '').toLowerCase();
  if (src.includes('instagram') || src.includes('insta') || src === 'ig') {
    return { label: 'Instagram', bg: 'bg-rose-50 text-rose-700 border border-rose-100/40', avatarGrad: 'from-pink-500 via-rose-500 to-amber-500' };
  }
  if (src.includes('facebook') || src.includes('fb') || src.includes('meta')) {
    return { label: 'Facebook', bg: 'bg-blue-50 text-blue-700 border border-blue-100/40', avatarGrad: 'from-blue-600 to-indigo-700' };
  }
  if (src.includes('telegram') || src.includes('tg') || src.includes('bot')) {
    return { label: 'Telegram', bg: 'bg-sky-50 text-sky-700 border border-sky-100/40', avatarGrad: 'from-sky-400 to-blue-500' };
  }
  if (src.includes('whatsapp') || src === 'wa' || src.includes('whats')) {
    return { label: 'WhatsApp', bg: 'bg-emerald-50 text-emerald-700 border border-emerald-100/40', avatarGrad: 'from-emerald-500 to-green-600' };
  }
  if (src.includes('tiktok') || src.includes('tik tok') || src === 'tt') {
    return { label: 'TikTok', bg: 'bg-slate-900 text-white border border-slate-800', avatarGrad: 'from-slate-900 to-slate-700' };
  }
  if (src.includes('website') || src.includes('sayt') || src.includes('web') || src.includes('google') || src.includes('seo')) {
    return { label: translate('remaining.leads.sourceSite'), bg: 'bg-indigo-50 text-indigo-700 border border-indigo-100/40', avatarGrad: 'from-indigo-500 to-cyan-500' };
  }
  // i18n-allow: stored source alias
  if (src.includes('call') || src.includes("qo'ng'iroq") || src.includes('qongiroq') || src.includes('telefon') || src.includes('tel') || src.includes('direct')) {
    return { label: translate('common.call'), bg: 'bg-violet-50 text-violet-700 border border-violet-100/40', avatarGrad: 'from-violet-500 to-purple-600' };
  }
  if (src.includes('import')) {
    return { label: 'Import', bg: 'bg-amber-50 text-amber-700 border border-amber-100/40', avatarGrad: 'from-amber-500 to-orange-600' };
  }
  return { label: source || translate('remaining.leads.sourceReferral'), bg: 'bg-slate-50 border border-slate-100 text-slate-600', avatarGrad: 'from-slate-500 to-slate-700' };
};

export default function MobileLeadsV6() {
  const { t } = useTranslation();
  const { user, isDoctor } = useAuth();
  const mayDeleteLead = canDeleteLead(user);
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useRestorableState('searchQuery', '');
  const [filterStatus, setFilterStatus] = useRestorableState('filterStatus', 'all');
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [statusSelectionLead, setStatusSelectionLead] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [selectedLead, setSelectedLead] = useState(null);
  const [saving, setSaving] = useState(false);
  const [stats, setStats] = useState({ total: 0, new: 0, conversion: 0 });
  
  const clinicId = localStorage.getItem('current_clinic_id') || 'default_clinic';

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    source: 'Call',
    status: 'new',
    notes: '',
    clinic_id: clinicId
  });

  const loadLeads = useCallback(async () => {
    try {
      setLoading(true);
      const allData = await base44.entities.Lead.list('-created_date', 200);
      
      // Doktor bo'lsa faqat o'ziga tayinlangan yoki o'zi qo'shgan lidlarni ko'rsin
      let data = allData;
      if (isDoctor && user?.id) {
        data = (allData || []).filter((lead) => doctorCanSeeLead(lead, user));
      }
      
      setLeads(data);
      
      const total = data.length;
      const newCount = data.filter(l => (l.status?.toLowerCase() || 'new') === 'new').length;
      const converted = data.filter(l => l.status?.toLowerCase() === 'converted').length;
      const convRate = total > 0 ? Math.round((converted / total) * 100) : 0;
      
      setStats({ total, new: newCount, conversion: convRate });
    } catch (error) {
      console.error('Failed to load leads:', error);
    } finally {
      setLoading(false);
    }
  }, [isDoctor, user?.id]);

  useEffect(() => {
    loadLeads();

    // Supabase Real-time Sync
    const channelName = `leads_mobile_${clinicId}_${Math.random().toString(36).substring(7)}`;
    const channel = supabase
      .channel(channelName)
      .on('postgres_changes', {
        event: '*', 
        schema: 'public',
        table: 'leads',
        filter: `clinic_id=eq.${clinicId}`
      }, () => {
        loadLeads();
      });

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        console.log('Successfully subscribed to leads');
      }
    });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadLeads, clinicId]);

  // Professional Status Colors Palette
  const COLOR_PALETTE = [
    { name: 'Emerald', bg: 'bg-emerald-500', text: 'text-emerald-500' },
    { name: 'Purple', bg: 'bg-purple-500', text: 'text-purple-500' },
    { name: 'Amber', bg: 'bg-amber-500', text: 'text-amber-500' },
    { name: 'Rose', bg: 'bg-rose-500', text: 'text-rose-500' },
    { name: 'Blue', bg: 'bg-blue-500', text: 'text-blue-500' },
    { name: 'Slate', bg: 'bg-slate-400', text: 'text-slate-400' },
    { name: 'Indigo', bg: 'bg-indigo-500', text: 'text-indigo-500' }
  ];

  const [statusConfig, setStatusConfig] = useState(() => {
    const saved = localStorage.getItem(`leads_config_${clinicId}`);
    return saved ? JSON.parse(saved) : {
      'new': { dot: 'bg-emerald-500', label: t('leads.status.new'), next: 'contacted' },
      'contacted': { dot: 'bg-purple-500', label: t('leads.status.contacted'), next: 'qualified' },
      'qualified': { dot: 'bg-amber-500', label: t('leads.status.qualified'), next: 'converted' },
      'converted': { dot: 'bg-emerald-500', label: t('marketing.status.converted'), next: null },
      'lost': { dot: 'bg-slate-400', label: t('leads.columns.lost'), next: null }
    };
  });

  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const saveStatusSettings = (newConfig) => {
    setStatusConfig(newConfig);
    localStorage.setItem(`leads_config_${clinicId}`, JSON.stringify(newConfig));
    toast.success(t('remaining.leads.settingsSaved'));
    setShowSettingsModal(false);
  };

  const pipeline = ['new', 'contacted', 'qualified', 'converted'];

  const filteredLeads = leads.filter(lead => {
    const status = lead.status?.toLowerCase() || 'new';
    const nameMatch = (lead.name || lead.full_name || '').toLowerCase();
    const phoneMatch = (lead.phone || '');
    const matchesSearch = nameMatch.includes(searchQuery.toLowerCase()) || phoneMatch.includes(searchQuery);
    const matchesStatus = filterStatus === 'all' || status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const handleSave = async () => {
    if (!formData.name) return;
    const phoneErr = leadPhoneError(formData.phone);
    const unchanged = editingLead && phoneKey(formData.phone) === phoneKey(editingLead.phone);
    if (phoneErr && !unchanged) {
      toast.error(phoneErr);
      return;
    }
    const payload = { ...formData, phone: phoneErr ? formData.phone : normalizeLeadPhone(formData.phone) };
    setSaving(true);
    try {
      if (editingLead) {
        await base44.entities.Lead.update(editingLead.id, payload, { silent: true });
      } else {
        await base44.entities.Lead.create(payload, { silent: true });
      }
      setShowAddModal(false);
      resetForm();
      loadLeads();
      toast.success(t('remaining.leads.savedSuccessfully'));
    } catch (error) {
      toast.error(t('common.errorSave'));
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (leadId, newStatus) => {
    try {
      setLeads(prev => prev.map(l => l.id === leadId ? { ...l, status: newStatus } : l));
      await base44.entities.Lead.update(leadId, { status: newStatus }, { silent: true });
      toast.success(t('remaining.leads.statusUpdated'));
      setShowStatusModal(false);
      loadLeads();
    } catch (error) {
      toast.error(t('remaining.leads.statusUpdateError'));
      loadLeads();
    }
  };

  const resetForm = () => {
    setFormData({ name: '', phone: '', source: 'Call', status: 'new', notes: '', clinic_id: clinicId });
    setEditingLead(null);
  };

  const handleEditInit = (lead) => {
    setEditingLead(lead);
    setFormData({
      name: lead.name || lead.full_name || '',
      phone: lead.phone || '',
      source: lead.source || 'Call',
      status: lead.status || 'new',
      notes: lead.notes || '',
      clinic_id: lead.clinic_id || clinicId
    });
    setShowAddModal(true);
  };

  const copyPhoneNumber = (e, phone) => {
    e.stopPropagation();
    if (!phone) return;
    navigator.clipboard.writeText(phone);
    toast.success("Telefon raqami nusxalandi!");
  };

  const LeadCard = ({ lead, index }) => {
    const currentStatus = lead.status?.toLowerCase() || 'new';
    const status = statusConfig[currentStatus] || statusConfig['new'];
    const badgeStyle = getStatusBadgeStyle(status.dot);
    const timeAgo = formatRelativeTime(lead.created_date || lead.created_at);
    const sourceInfo = getSourceBadgeInfo(lead.source);
    
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: Math.min(index, 6) * 0.02 }}
        className="mx-3 mb-2.5 bg-white rounded-2xl p-3 shadow-sm border border-slate-200/70 flex flex-col gap-2.5 active:scale-[0.99] hover:border-slate-200 transition-all duration-200 content-visibility-auto"
        onClick={() => setSelectedLead(lead)}
      >
        <div className="flex items-start gap-3">
          <div className={`w-12 h-12 rounded-full grid place-items-center text-[15px] font-bold shrink-0 ${['bg-emerald-50 text-emerald-700','bg-violet-50 text-violet-700','bg-amber-50 text-amber-700','bg-blue-50 text-blue-700'][index % 4]}`}>
            {String(lead.name || lead.full_name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-slate-900 text-[16px] leading-snug truncate">{lead.name || lead.full_name || 'Ismsiz'}</h3>
            <button type="button" onClick={(e) => copyPhoneNumber(e, lead.phone)} className="block text-[14px] text-slate-700 tabular-nums">{formatPhone(lead.phone)}</button>
            {(lead.created_date || lead.created_at) && (
              <p className="text-[13px] text-slate-400 inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{new Date(lead.created_date || lead.created_at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '')}</p>
            )}
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={(e) => { e.stopPropagation(); setStatusSelectionLead(lead); setShowStatusModal(true); }}
              className={`flex items-center gap-1.5 px-2.5 h-8 rounded-full border text-[12px] font-bold uppercase ${badgeStyle.bg}`}>
              <span className={`w-2 h-2 rounded-full ${badgeStyle.dot}`} />
              <span>{status.label}</span>
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                <button aria-label={t('leads.actions')} className="w-9 h-11 rounded-lg flex items-center justify-center text-slate-400"><ChevronRight className="w-5 h-5" /></button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="rounded-xl border border-slate-100 shadow-xl bg-white p-1">
                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setSelectedLead(lead); }} className="font-semibold px-4 py-3 text-[14px] rounded-lg cursor-pointer">{t('common.details')}</DropdownMenuItem>
                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleEditInit(lead); }} className="font-semibold px-4 py-3 text-[14px] rounded-lg cursor-pointer">{t('common.edit')}</DropdownMenuItem>
                {mayDeleteLead && (
                <DropdownMenuItem onClick={async (e) => { e.stopPropagation(); if(confirm(t('common.confirmDelete'))) { await base44.entities.Lead.delete(lead.id); loadLeads(); toast.success(t('common.deleted')); } }} className="text-red-500 font-semibold px-4 py-3 text-[14px] rounded-lg cursor-pointer">{t('common.delete')}</DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0 h-11 rounded-xl bg-slate-50 px-3 flex items-center gap-2 text-[13px] text-slate-500">
            <FileText className="w-4 h-4 shrink-0 text-slate-400" />
            <span className="truncate">{lead.notes || sourceInfo.label || '—'}</span>
          </div>
          <button aria-label={t('common.call')} onClick={(e) => { e.stopPropagation(); window.open(`tel:${lead.phone}`, '_self'); }}
            className="w-12 h-11 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center"><Phone className="w-5 h-5" /></button>
          <button aria-label={t('remaining.leads.messageAction')} onClick={(e) => { e.stopPropagation(); const phoneClean = lead.phone?.replace(/\D/g, ''); window.open(`https://t.me/+${phoneClean}`, '_blank'); }}
            className="w-12 h-11 bg-slate-100 text-slate-600 rounded-xl flex items-center justify-center"><MessageSquareText className="w-5 h-5" /></button>
        </div>
      </motion.div>
    );
  };

  return (
    <PullToRefresh onRefresh={loadLeads}>
      <div className="min-h-screen bg-slate-50/20 pb-24">
        {/* Top Header */}
        <div className="bg-white px-4 pt-4 pb-3 z-20 border-b border-slate-100/60 shadow-sm shadow-slate-100/5">
          <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="truncate text-[24px] font-extrabold tracking-tight text-slate-900">{t('leads.title')}</h1>
              <p className="mt-0.5 truncate text-[13px] font-semibold uppercase tracking-[0.15em] text-slate-400">{t('remaining.leads.potentialPatientsAlt')}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button 
                type="button"
                onClick={() => setShowSettingsModal(true)}
                aria-label={t('common.settings')}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-100 bg-slate-50 text-slate-500 shadow-sm transition-all active:scale-95"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
              <HeaderAction
                onClick={() => { resetForm(); setShowAddModal(true); }}
                ariaLabel={t('leads.addNew')}
              />
            </div>
          </div>

          {/* Redesigned Stats Header */}
          <div className="grid grid-cols-3 gap-2 mb-3">
             <div className="bg-gradient-to-br from-white to-slate-50/50 border border-slate-100 p-2.5 rounded-2xl shadow-sm flex flex-col justify-between h-16">
                <div className="flex justify-between items-start">
                   <span className="text-[22px] font-black text-slate-900 leading-none">{stats.total}</span>
                   <span className="text-sm select-none">🎯</span>
                </div>
                <p className="text-[12px] font-black text-slate-400 uppercase tracking-wider leading-none">{t('leads.stats.total')}</p>
             </div>
             <div className="bg-gradient-to-br from-emerald-500 to-teal-600 p-2.5 rounded-2xl shadow-md shadow-emerald-500/10 flex flex-col justify-between h-16 text-white border border-emerald-600/30">
                <div className="flex justify-between items-start">
                   <span className="text-[22px] font-black leading-none">{stats.new}</span>
                   <span className="text-sm select-none">🔥</span>
                </div>
                <p className="text-[12px] font-black text-white/80 uppercase tracking-wider leading-none font-bold">{t('leads.stats.new')}</p>
             </div>
             <div className="bg-gradient-to-br from-slate-900 to-slate-800 p-2.5 rounded-2xl shadow-md shadow-slate-950/10 flex flex-col justify-between h-16 text-white border border-slate-800">
                <div className="flex justify-between items-start">
                   <span className="text-[22px] font-black leading-none">{stats.conversion}%</span>
                   <span className="text-sm select-none">📈</span>
                </div>
                <p className="text-[12px] font-black text-white/60 uppercase tracking-wider leading-none">{t('leads.stats.conversion')}</p>
             </div>
          </div>

          {/* Compact Search Bar */}
          <div className="relative mb-3">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder={t('remaining.leads.searchShort')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-12 pl-10 pr-4 rounded-xl bg-slate-50 border border-slate-100 text-[14px] font-medium focus:bg-white focus:border-slate-300 focus:ring-4 focus:ring-slate-900/5 transition-all placeholder:text-slate-400"
            />
          </div>

          {/* Redesigned Filter Tabs */}
          <div className="flex flex-wrap gap-2 pb-1">
            <button
              onClick={() => setFilterStatus('all')}
              className={`
                h-10 px-3.5 rounded-xl whitespace-nowrap transition-all border shrink-0 flex items-center gap-1.5
                ${filterStatus === 'all'
                  ? 'bg-slate-900 border-slate-900 text-white shadow-md' 
                  : 'bg-white border-slate-100 text-slate-500 hover:border-slate-200'}
              `}
            >
              <span className="text-[13px] font-bold uppercase">{t('leads.status.all')}</span>
            </button>
            {[...pipeline, 'lost'].map((s) => {
              const isActive = filterStatus === s;
              const config = statusConfig[s] || { label: s, dot: 'bg-slate-400' };
              return (
                <button
                  key={s}
                  onClick={() => setFilterStatus(s)}
                  className={`
                    h-10 px-3.5 rounded-xl whitespace-nowrap transition-all border shrink-0 flex items-center gap-1.5
                    ${isActive 
                      ? 'bg-slate-900 border-slate-900 text-white shadow-md' 
                      : 'bg-white border-slate-100 text-slate-500 hover:border-slate-200'}
                  `}
                >
                  <div className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-white' : config.dot}`} />
                  <span className="text-[13px] font-bold uppercase">{config.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Lead List Cards */}
        <div className="mt-2 space-y-0">
          {loading ? (
             <div className="px-3 space-y-2 mt-2">
                {[1,2,3].map(i => <div key={i} className="h-24 bg-white rounded-2xl animate-pulse border border-slate-100" />)}
             </div>
          ) : filteredLeads.length === 0 ? (
             <div className="py-16 px-6 text-center">
                <span className="text-3xl select-none">📭</span>
                {leads.length === 0 ? (
                  <>
                    <p className="text-sm font-black text-slate-700 mt-3">{doctorLeadEmptyCopy(user).title}</p>
                    {doctorLeadEmptyCopy(user).detail ? (
                      <p className="text-[13px] font-medium text-slate-500 mt-1 leading-snug">{doctorLeadEmptyCopy(user).detail}</p>
                    ) : null}
                    {doctorLeadEmptyCopy(user).canAdd ? (
                      <button type="button" onClick={() => { resetForm(); setShowAddModal(true); }} className="mt-4 h-11 px-4 rounded-xl bg-[#1499AD] text-white text-[14px] font-bold inline-flex items-center gap-2 active:scale-95">
                        <Plus className="w-4 h-4" /> {t('remaining.leads.addFirstLead')}
                      </button>
                    ) : null}
                  </>
                ) : (
                  <p className="text-xs font-black text-slate-400 uppercase tracking-widest mt-3">{t('remaining.leads.noLeadsInFilter')}</p>
                )}
             </div>
          ) : filteredLeads.map((lead, index) => (
             <LeadCard key={lead.id} lead={lead} index={index} />
          ))}
        </div>

        <LeadQuickView 
          lead={selectedLead} 
          isOpen={!!selectedLead} 
          onClose={() => setSelectedLead(null)} 
        />

        <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
          <DialogContent className="max-w-md w-full p-0 border-none rounded-[2rem] bg-white outline-none overflow-hidden flex flex-col shadow-2xl">
             {/* ── Yashil Header ── */}
             <div className="bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 px-5 py-4 flex items-center justify-between shrink-0 text-white">
                <div className="flex items-center gap-3">
                   <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center shadow-sm">
                      <UserPlus className="w-5 h-5 text-white" />
                   </div>
                   <div>
                      <DialogTitle className="text-[15px] font-black text-white uppercase leading-none tracking-tight">
                         {editingLead ? t('leads.editLead') : t('leads.newLead')}
                      </DialogTitle>
                      <p className="text-[9px] font-bold text-white/70 uppercase tracking-widest mt-0.5">{t('navigation.systemName')}</p>
                   </div>
                </div>
                <button 
                   onClick={() => { setShowAddModal(false); resetForm(); }} 
                   className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center active:scale-90 transition-all border-none cursor-pointer"
                >
                   <X className="w-4 h-4" />
                </button>
             </div>

             {/* ── Body ── */}
             <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4 bg-white">
                <div className="space-y-1.5">
                   <Label className="text-[9px] font-black text-slate-400 uppercase tracking-wider">{t('remaining.leads.clientName')}</Label>
                   <Input 
                      value={formData.name} 
                      onChange={e => setFormData({...formData, name: e.target.value})} 
                      placeholder={t('remaining.leads.fullName')} 
                      className="h-11 rounded-xl bg-slate-50 border-slate-100 font-bold text-xs" 
                   />
                </div>
                
                <div className="space-y-1.5">
                   <Label className="text-[9px] font-black text-slate-400 uppercase tracking-wider">{t('remaining.leads.phoneNumber')}</Label>
                   <Input 
                      value={formData.phone} 
                      onChange={e => setFormData({...formData, phone: readLeadPhoneChange(formData.phone, e)})} 
                      placeholder="+998 90 123 45 67"
                      inputMode="tel" 
                      className="h-11 rounded-xl bg-slate-50 border-slate-100 font-bold text-xs" 
                   />
                </div>

                <div className="space-y-1.5">
                   <Label className="text-[9px] font-black text-slate-400 uppercase tracking-wider">{t('remaining.leads.sourcePlatform')}</Label>
                   <select 
                      value={formData.source} 
                      onChange={e => setFormData({...formData, source: e.target.value})} 
                      className="w-full h-11 rounded-xl bg-slate-50 border border-slate-100 px-3 font-bold text-xs text-slate-700 outline-none"
                   >
                      <option value="Call">{t('common.call')}</option>
                      <option value="Instagram">Instagram</option>
                      <option value="Telegram">Telegram</option>
                      <option value="Facebook">Facebook</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="TikTok">TikTok</option>
                      <option value="Website">{t('remaining.leads.sourceWebsite')}</option>
                      <option value="Tavsiya">{t('remaining.leads.sourceReferral')}</option>
                   </select>
                </div>

                <div className="space-y-1.5">
                   <Label className="text-[9px] font-black text-slate-400 uppercase tracking-wider">{t('remaining.leads.extraInfoNote')}</Label>
                   <textarea 
                      value={formData.notes || ''} 
                      onChange={e => setFormData({...formData, notes: e.target.value})} 
                      placeholder={t('remaining.leads.notesExamplePlaceholder')} 
                      className="w-full h-20 rounded-xl bg-slate-50 border border-slate-100 p-3 font-bold text-xs text-slate-700 focus:bg-white focus:border-slate-300 outline-none resize-none"
                   />
                </div>
             </div>

             {/* ── Footer ── */}
             <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 flex gap-3 shrink-0">
                <Button 
                   variant="outline" 
                   onClick={() => { setShowAddModal(false); resetForm(); }}
                   className="flex-1 h-11 rounded-xl border-slate-200 font-bold text-xs uppercase tracking-wider text-slate-500 bg-white"
                >
                   {t('common.cancel')}
                </Button>
                <Button 
                   onClick={handleSave} 
                   disabled={saving || !formData.name || !formData.phone}
                   className="flex-1 h-11 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black uppercase tracking-wider text-xs shadow-md shadow-emerald-500/10 border-none transition-all disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-50"
                >
                   {saving ? t('common.saving') : t('common.save')}
                </Button>
             </div>
          </DialogContent>
        </Dialog>

        {/* Status Selection Dialog */}
        <Dialog open={showStatusModal} onOpenChange={setShowStatusModal}>
          <DialogContent className="rounded-3xl p-6 border-none max-w-[90vw]">
             <DialogHeader>
                <DialogTitle className="text-lg font-black text-slate-900">{t('remaining.leads.changeStatus')}</DialogTitle>
                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-relaxed">
                   {t('remaining.leads.chooseNewStage', { name: statusSelectionLead?.name || statusSelectionLead?.full_name })}
                </p>
             </DialogHeader>
             
             <div className="grid grid-cols-1 gap-2.5 mt-4">
                {Object.entries(statusConfig).map(([key, config]) => {
                  const isCurrent = statusSelectionLead?.status?.toLowerCase() === key;
                  return (
                    <button
                      key={key}
                      onClick={() => updateStatus(statusSelectionLead.id, key)}
                      className={`
                        w-full p-4 rounded-2xl flex items-center justify-between transition-all border
                        ${isCurrent 
                          ? 'bg-slate-900 border-slate-900 text-white shadow-lg' 
                          : 'bg-slate-50 border-slate-100 hover:border-slate-200'}
                      `}
                    >
                       <div className="flex items-center gap-3">
                          <div className={`w-2.5 h-2.5 rounded-full ${config.dot}`} />
                          <span className={`font-black text-[10px] uppercase tracking-wider ${isCurrent ? 'text-white' : 'text-slate-600'}`}>
                             {config.label}
                          </span>
                       </div>
                       {isCurrent && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                    </button>
                  );
                })}
             </div>
             
             <Button 
                variant="outline" 
                onClick={() => setShowStatusModal(false)}
                className="w-full h-12 mt-3 rounded-xl border-slate-100 font-bold text-xs text-slate-400 uppercase tracking-wider"
             >
                {t('common.cancel')}
             </Button>
          </DialogContent>
        </Dialog>

        {/* Settings Dialog */}
        <Dialog open={showSettingsModal} onOpenChange={setShowSettingsModal}>
          <DialogContent className="rounded-3xl p-6 border-none max-w-[95vw] max-h-[85vh] overflow-y-auto no-scrollbar pb-8">
            <DialogHeader>
              <DialogTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
                 <Palette className="w-5 h-5 text-emerald-500" /> {t('remaining.leads.sectionSettings')}
              </DialogTitle>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-relaxed">
                 {t('remaining.leads.customizeStages')}
              </p>
            </DialogHeader>

            <div className="space-y-5 mt-6">
              {Object.entries(statusConfig).map(([key, config]) => (
                <div key={key} className="space-y-3 p-4 bg-slate-50/50 rounded-2xl border border-slate-100">
                  <div className="space-y-1 px-1">
                    <Label className="text-[9px] font-black text-slate-400 uppercase tracking-wider">{t('remaining.leads.stageNameLabel', { key: key.toUpperCase() })}</Label>
                    <Input 
                      value={config.label} 
                      onChange={(e) => setStatusConfig({...statusConfig, [key]: {...config, label: e.target.value}})}
                      className="h-10 rounded-xl bg-white border-slate-200 font-bold focus:ring-4 focus:ring-slate-900/5 transition-all text-xs"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label className="text-[9px] font-black text-slate-400 uppercase tracking-wider px-1">{t('remaining.leads.chooseColor')}</Label>
                    <div className="flex flex-wrap gap-2">
                      {COLOR_PALETTE.map((color) => (
                        <button
                          key={color.bg}
                          onClick={() => setStatusConfig({...statusConfig, [key]: {...config, dot: color.bg}})}
                          className={`
                            w-8 h-8 rounded-lg transition-all flex items-center justify-center
                            ${color.bg} ${config.dot === color.bg ? 'ring-4 ring-slate-900/10 scale-105 shadow-sm' : 'opacity-40 hover:opacity-100'}
                          `}
                        >
                          {config.dot === color.bg && <CheckCircle2 className="w-4.5 h-4.5 text-white" />}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
              
              <Button 
                onClick={() => saveStatusSettings(statusConfig)}
                className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-600 active:bg-emerald-700 border-none text-white font-black uppercase text-[10px] tracking-wider shadow-lg active:scale-95 transition-all mt-4"
              >
                {t('remaining.leads.saveChangesUpper')}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

      </div>
    </PullToRefresh>
  );
}
