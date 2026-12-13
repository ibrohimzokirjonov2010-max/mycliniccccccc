import { useState, useEffect, useMemo } from 'react';
import {
  Users, Facebook, Instagram, Zap, RefreshCw,
  Activity, Loader2,
  Server, ZapOff, CheckCircle, ArrowUpRight, Phone, MessageCircle, Search
} from 'lucide-react';
import LeadQuickView from '@/components/marketing/LeadQuickView';
import LeadWebhookCard from '@/components/marketing/LeadWebhookCard';
import HorizontalFadeScroll from '@/components/marketing/HorizontalFadeScroll';
import LeadSourceIcon from '@/components/ui/LeadSourceIcon';
import { PageHeader } from '@/components/layout/PageHeader';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AreaChart, Area, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n/LanguageContext';
import { supabase } from '@/api/supabaseClient';
import { base44 } from '@/api/base44Client';
import { BRANCH_EVENT } from '@/lib/clinicBranches';
import { assertServerFeature } from '@/lib/clinicPlan';
import { formatClinicDate } from '@/lib/clinicTime';
import { cn, formatPhone } from '@/lib/utils';
import {
  displayLeadName,
  filterMarketingLeads,
  isMarketingInboxLead,
  presentSourceKeys,
  resolveLeadSource,
  searchPlaceholder,
  sourceLabel,
} from '@/lib/leadSource';

const CHIP_CLASS = {
  facebook: 'bg-blue-50 text-blue-800',
  instagram: 'bg-rose-50 text-rose-800',
  telegram: 'bg-sky-50 text-sky-900',
  website: 'bg-indigo-50 text-indigo-800',
  phone: 'bg-emerald-50 text-emerald-800',
  manual: 'bg-slate-100 text-slate-700',
  whatsapp: 'bg-emerald-50 text-emerald-900',
  tiktok: 'bg-slate-100 text-slate-800',
  unknown: 'bg-slate-100 text-slate-700',
};

const iconButtonStyle = { width: 36, height: 36, minWidth: 36, minHeight: 36 };

function LeadActionButton({ label, onClick, children }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-800 shadow-sm active:scale-95"
      style={iconButtonStyle}
    >
      {children}
    </button>
  );
}

export default function MobileMarketing({ previewLeads = null, previewSegment = null } = {}) {
  const { t, language } = useTranslation();
  const isPreview = previewLeads != null;

  const [leads, setLeads] = useState(() => (isPreview ? previewLeads : []));
  const [chartData, setChartData] = useState([]);
  const [loading, setLoading] = useState(!isPreview);
  const [syncing, setSyncing] = useState(false);
  const [activeSegment, setActiveSegment] = useState(previewSegment || 'leads');
  const [selectedLead, setSelectedLead] = useState(null);
  const [query, setQuery] = useState('');
  const [sourceKey, setSourceKey] = useState('all');

  const clinicId = localStorage.getItem('current_clinic_id') || 'default_clinic';

  useEffect(() => {
    if (isPreview) {
      generateChartData(previewLeads || []);
      return undefined;
    }
    loadLeads();
    const onBranch = () => loadLeads();
    window.addEventListener(BRANCH_EVENT, onBranch);

    const channelId = `marketing_mobile_${clinicId}_${Date.now()}`;
    const channel = supabase
      .channel(channelId)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'leads',
        filter: `clinic_id=eq.${clinicId}`
      }, () => {
        loadLeads();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          console.log('Marketing Realtime: Subscribed');
        }
      });

    return () => {
      window.removeEventListener(BRANCH_EVENT, onBranch);
      supabase.removeChannel(channel);
    };
  }, [clinicId, isPreview]);

  const loadLeads = async () => {
    setLoading(true);
    try {
      await assertServerFeature('marketing');
      const data = await base44.entities.Lead.list('-created_date', 40);
      if (data) {
        setLeads(data);
        generateChartData(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const generateChartData = (leadsData) => {
    const daysOfWeek = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];
    const data = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dayName = daysOfWeek[d.getDay()];

      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dayStr = `${year}-${month}-${day}`;

      const count = (leadsData || []).filter(l => {
        const lDate = l.created_date || l.created_at;
        return lDate && lDate.startsWith(dayStr);
      }).length;

      data.push({
        name: dayName,
        leads: count
      });
    }

    setChartData(data);
  };

  const handleSync = async () => {
    if (isPreview) return;
    setSyncing(true);
    await loadLeads();
    setTimeout(() => setSyncing(false), 800);
  };

  const audienceData = useMemo(() => {
    let ageBuckets = { '18-24 yosh': 0, '25-34 yosh': 0, '35-50 yosh': 0, '50+ yosh': 0 };

    leads.forEach(l => {
      let fd = l.form_data;
      if (typeof fd === 'string') {
        try { fd = JSON.parse(fd); } catch (e) { fd = {}; }
      }
      if (!fd) return;

      Object.entries(fd).forEach(([key, val]) => {
         const k = key.toLowerCase();
         const vStr = String(val);
         if (k.includes('yosh')) {
           const ageMatch = vStr.match(/\d+/);
           if (ageMatch) {
             const age = parseInt(ageMatch[0]);
             if (age < 25) ageBuckets['18-24 yosh']++;
             else if (age <= 34) ageBuckets['25-34 yosh']++;
             else if (age <= 50) ageBuckets['35-50 yosh']++;
             else ageBuckets['50+ yosh']++;
           }
         }
      });
    });

    const totalAge = Object.values(ageBuckets).reduce((a, b) => a + b, 0);
    if (totalAge === 0) {
      return [
        { name: '35-50 yosh', value: 45, color: '#1499AD' },
        { name: '25-34 yosh', value: 30, color: '#6366F1' },
        { name: '50+ yosh', value: 25, color: '#F59E0B' },
      ];
    }

    const colors = { '18-24 yosh': '#38BDF8', '25-34 yosh': '#6366F1', '35-50 yosh': '#1499AD', '50+ yosh': '#F59E0B' };
    return Object.entries(ageBuckets)
      .filter(([_, count]) => count > 0)
      .map(([name, count]) => ({
         name,
         value: Math.round((count / totalAge) * 100),
         color: colors[name] || '#94A3B8'
      }));
  }, [leads]);

  const calculatedStats = useMemo(() => {
    const total = leads.length;
    const converted = leads.filter(l => l.status?.toLowerCase() === 'converted' || l.status?.toLowerCase() === 'bemorga aylandi').length;

    let totalSpend = 0;
    leads.forEach(l => {
      const src = (l.source || 'Facebook Ads').toLowerCase();
      let cpl = 32000;
      if (src.includes('instagram') || src.includes('insta')) cpl = 28000;
      else if (src.includes('google') || src.includes('site') || src.includes('sayt')) cpl = 45000;
      else if (src.includes('telegram') || src.includes('tg')) cpl = 18000;
      else if (src.includes('facebook')) cpl = 25000;
      else if (src.includes('import') || src.includes('csv')) cpl = 0;
      totalSpend += cpl;
    });
    const avgCpl = total > 0 ? Math.round(totalSpend / total) : 0;

    return {
      total,
      converted,
      avgCpl: avgCpl > 0 ? `${(avgCpl / 1000).toFixed(1)}K` : '0',
      conversionRate: total > 0 ? ((converted / total) * 100).toFixed(1) : '0.0'
    };
  }, [leads]);

  const inbox = useMemo(
    () => (leads || []).filter(isMarketingInboxLead),
    [leads],
  );
  const visibleLeads = useMemo(
    () => filterMarketingLeads(leads, { query, sourceKey, inboxOnly: true }),
    [leads, query, sourceKey],
  );
  const sourceKeys = useMemo(() => presentSourceKeys(inbox), [inbox]);
  const tabs = [
    { id: 'leads', label: t('marketing.tabs.leads') },
    { id: 'overview', label: t('marketing.tabs.overview') },
    { id: 'insights', label: t('marketing.tabs.insights') },
    { id: 'settings', label: t('marketing.tabs.settings') },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-3 overflow-x-hidden bg-[#F8FAFC] pb-4 pt-2">
      <PageHeader
        actions={(
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing || isPreview}
            aria-label={syncing ? t('marketing.syncing') : t('marketing.sync')}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm active:scale-95 disabled:opacity-50"
            style={{ width: 32, height: 32, minWidth: 32, minHeight: 32 }}
          >
            <RefreshCw className={syncing ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
          </button>
        )}
      >
        <h1 className="truncate text-xl font-black tracking-tight text-slate-900">
          {t('marketing.title')}
        </h1>
        <p className="mt-1 flex min-w-0 items-center gap-1.5 truncate text-xs font-semibold text-slate-500">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />
          <span className="truncate">{t('marketing.realtime')}</span>
        </p>
      </PageHeader>

      <div className="min-w-0 rounded-xl bg-slate-200/70 p-1">
        <HorizontalFadeScroll activeKey={activeSegment} fade="#e2e8f0">
          {tabs.map((seg) => (
            <button
              key={seg.id}
              type="button"
              data-active={activeSegment === seg.id ? 'true' : 'false'}
              aria-selected={activeSegment === seg.id}
              onClick={() => setActiveSegment(seg.id)}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold',
                activeSegment === seg.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600',
              )}
              style={{ minHeight: 36 }}
            >
              {seg.label}
            </button>
          ))}
        </HorizontalFadeScroll>
      </div>

      <AnimatePresence mode="wait">
         {activeSegment === 'leads' && (
            <motion.div
               key="leads"
               initial={{ opacity: 0, y: 8 }}
               animate={{ opacity: 1, y: 0 }}
               exit={{ opacity: 0, y: -8 }}
               className="min-w-0 space-y-2"
            >
               <div className="flex items-center justify-between gap-2">
                  <h2 className="min-w-0 truncate text-sm font-semibold text-slate-700">{t('marketing.leads.inboxTitle')}</h2>
                  <span className="shrink-0 text-sm font-semibold text-slate-600">{visibleLeads.length} ta</span>
               </div>

               <label className="relative block min-w-0">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={searchPlaceholder(language)}
                    aria-label={searchPlaceholder(language)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm font-medium text-slate-900 outline-none placeholder:text-slate-500 focus:border-[#1499AD]"
                  />
               </label>

               <HorizontalFadeScroll activeKey={sourceKey} fade="#F8FAFC">
                  <button
                    type="button"
                    data-active={sourceKey === 'all' ? 'true' : 'false'}
                    aria-pressed={sourceKey === 'all'}
                    onClick={() => setSourceKey('all')}
                    className={cn(
                      'shrink-0 rounded-full border px-2.5 text-[12px] font-semibold',
                      sourceKey === 'all' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700',
                    )}
                    style={{ minHeight: 32 }}
                  >
                    {sourceLabel('all', language)}
                  </button>
                  {sourceKeys.map((key) => (
                    <button
                      key={key}
                      type="button"
                      data-active={sourceKey === key ? 'true' : 'false'}
                      aria-pressed={sourceKey === key}
                      onClick={() => setSourceKey(key)}
                      className={cn(
                        'shrink-0 rounded-full border px-2.5 text-[12px] font-semibold',
                        sourceKey === key ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700',
                      )}
                      style={{ minHeight: 32 }}
                    >
                      {sourceLabel(key, language)}
                    </button>
                  ))}
               </HorizontalFadeScroll>

               {loading ? (
                  <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-300" /></div>
               ) : visibleLeads.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-4 py-10">
                     <ZapOff className="mb-2 h-8 w-8 text-slate-300" />
                     <p className="text-center text-sm font-medium text-slate-500">{t('marketing.leads.noLeadsFound')}</p>
                  </div>
               ) : (
                  <div className="space-y-2">
                  {visibleLeads.map((l, i) => {
                     const mapped = resolveLeadSource(l.source);
                     const label = sourceLabel(mapped.key, language);
                     const when = l.created_date || l.created_at;
                     return (
                     <motion.div
                        key={l.id || i}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(i, 6) * 0.02 }}
                        onClick={() => setSelectedLead(l)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            setSelectedLead(l);
                          }
                        }}
                        data-testid="marketing-lead-row"
                        data-source={mapped.key}
                        className="flex h-[76px] min-w-0 cursor-pointer items-center gap-2 overflow-hidden rounded-xl border border-slate-200 bg-white px-2 active:bg-slate-50"
                     >
                        <LeadSourceIcon source={l.source} className="h-8 w-8 rounded-lg" />
                        <div className="min-w-0 flex-1">
                           <p className="truncate text-sm font-semibold text-slate-900">{displayLeadName(l.name || l.full_name) || "Noma'lum"}</p>
                           <p className="truncate text-[13px] font-medium text-slate-600">{l.phone ? formatPhone(l.phone) : "Noma'lum"}</p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                           <span className="whitespace-nowrap text-[11px] font-medium text-slate-600">
                              {when ? formatClinicDate(when) : 'Yaqinda'}
                           </span>
                           <span className={cn('max-w-full truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold', CHIP_CLASS[mapped.key] || CHIP_CLASS.unknown)}>
                              {label}
                           </span>
                        </div>
                        <LeadActionButton label={t('leads.actionCall') || "Qo'ng'iroq"} onClick={() => window.open(`tel:${l.phone}`, '_self')}>
                           <Phone className="h-4 w-4" />
                        </LeadActionButton>
                        <LeadActionButton label="Xabar" onClick={() => window.open(`https://t.me/+${l.phone?.replace(/\D/g, '')}`, '_blank')}>
                           <MessageCircle className="h-4 w-4" />
                        </LeadActionButton>
                     </motion.div>
                     );
                  })}
                  </div>
               )}
            </motion.div>
         )}

         {activeSegment === 'overview' && (
            <motion.div
               key="overview"
               initial={{ opacity: 0, x: -8 }}
               animate={{ opacity: 1, x: 0 }}
               exit={{ opacity: 0, x: 8 }}
               className="min-w-0 space-y-3"
            >
               <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-3 text-white shadow-sm">
                  <div className="relative z-10 min-w-0">
                     <div className="mb-3 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/10 px-2.5 py-1">
                           <Zap className="h-3 w-3 shrink-0 text-amber-300" />
                           <span className="truncate text-[11px] font-semibold text-slate-200">{t('marketing.activeAds')}</span>
                        </div>
                        <div className="flex shrink-0 -space-x-1">
                           <div className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-800 bg-[#1877F2]"><Facebook className="h-3 w-3" /></div>
                           <div className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-800 bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600"><Instagram className="h-3 w-3" /></div>
                        </div>
                     </div>

                     <div className="grid grid-cols-2 gap-3">
                        <div className="min-w-0">
                           <p className="mb-0.5 text-[11px] font-semibold text-slate-300">Jami lidlar</p>
                           <h2 className="text-2xl font-black leading-none">{leads.length}</h2>
                           <span className="mt-1 inline-flex items-center text-[11px] font-semibold text-emerald-300">
                              <ArrowUpRight className="h-3 w-3" />
                              12%
                           </span>
                        </div>
                        <div className="min-w-0">
                           <p className="mb-0.5 text-[11px] font-semibold text-slate-300">CPL (o&apos;rtacha)</p>
                           <div className="flex items-baseline gap-1">
                              <h2 className="text-xl font-black">{calculatedStats.avgCpl}</h2>
                              <span className="text-[11px] font-semibold text-slate-300">so&apos;m</span>
                           </div>
                        </div>
                     </div>
                  </div>
               </div>

               <Card className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="mb-2 flex items-center justify-between gap-2">
                     <h3 className="min-w-0 truncate text-sm font-semibold text-slate-900">Haftalik dinamika</h3>
                     <Activity className="h-4 w-4 shrink-0 text-[#1499AD]" />
                  </div>
                  <div className="h-28 w-full min-w-0">
                     <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData}>
                           <defs>
                              <linearGradient id="mLeads" x1="0" y1="0" x2="0" y2="1">
                                 <stop offset="5%" stopColor="#1499AD" stopOpacity={0.2}/>
                                 <stop offset="95%" stopColor="#1499AD" stopOpacity={0}/>
                              </linearGradient>
                           </defs>
                           <Area type="monotone" dataKey="leads" stroke="#1499AD" strokeWidth={3} fill="url(#mLeads)" />
                        </AreaChart>
                     </ResponsiveContainer>
                  </div>
               </Card>

               <div className="min-w-0 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                     <span className="min-w-0 truncate text-sm font-semibold text-slate-700">So&apos;nggi arizalar</span>
                     <button type="button" className="shrink-0 text-sm font-semibold text-[#0E7A8A]">Barchasi</button>
                  </div>

                  {loading ? (
                     <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-slate-300" /></div>
                  ) : leads.map((l, i) => (
                     <div
                        key={l.id || i}
                        className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2"
                     >
                        <div className="flex min-w-0 items-center gap-2">
                           <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                              <Users className="h-4 w-4" />
                           </div>
                           <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">{displayLeadName(l.name || l.full_name) || "Noma'lum"}</p>
                              <p className="truncate text-[13px] font-medium text-slate-600">{l.phone ? formatPhone(l.phone) : "Noma'lum"}</p>
                           </div>
                        </div>
                        <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800">Yangi</span>
                     </div>
                  ))}
               </div>
            </motion.div>
         )}

         {activeSegment === 'insights' && (
            <motion.div
               key="insights"
               initial={{ opacity: 0, x: -8 }}
               animate={{ opacity: 1, x: 0 }}
               exit={{ opacity: 0, x: 8 }}
               className="min-w-0 space-y-3"
            >
               <Card className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">{t('marketing.audienceByAge')}</h3>
                  <div className="h-40 w-full min-w-0">
                     <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                              <Pie
                              data={audienceData}
                              innerRadius={35}
                              outerRadius={60}
                              paddingAngle={audienceData.length > 1 ? 6 : 0}
                              dataKey="value"
                           >
                              {audienceData.map((entry, index) => (
                                 <Cell key={`cell-${index}`} fill={entry.color} />
                              ))}
                           </Pie>
                        </PieChart>
                     </ResponsiveContainer>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                     {audienceData.map((a, i) => (
                        <div key={i} className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-slate-50 px-2 py-2">
                           <span className="min-w-0 truncate text-[12px] font-semibold text-slate-600">{a.name}</span>
                           <span className="shrink-0 text-sm font-semibold text-slate-900">{a.value}%</span>
                        </div>
                     ))}
                  </div>
               </Card>

               <Card className="rounded-xl bg-slate-900 p-3 text-white shadow-sm">
                  <div className="flex min-w-0 gap-3">
                     <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
                        <Zap className="h-4 w-4 text-amber-300" />
                     </div>
                     <p className="min-w-0 text-[13px] font-medium leading-relaxed text-slate-200">
                        <span className="mb-0.5 block text-sm font-semibold text-white">AI maslahat</span>
                        Implantat xizmati uchun 35+ yosh auditoriyasiga urg&apos;u bering. Konversiya bu segmentda 2x yuqori.
                     </p>
                  </div>
               </Card>
            </motion.div>
         )}

         {activeSegment === 'settings' && (
            <motion.div
               key="settings"
               initial={{ opacity: 0, x: -8 }}
               animate={{ opacity: 1, x: 0 }}
               exit={{ opacity: 0, x: 8 }}
               className="min-w-0 space-y-3"
            >
               <div className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <div className="flex min-w-0 items-center gap-2.5">
                     <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                        <Server className="h-4 w-4" />
                     </div>
                     <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-slate-900">API sozlamalari</h3>
                        <p className="truncate text-[12px] font-medium text-slate-600">Integratsiya uchun</p>
                     </div>
                  </div>

                  <LeadWebhookCard />
               </div>

               <div className="flex min-w-0 gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50 p-3">
                  <CheckCircle className="h-5 w-5 shrink-0 text-emerald-600" />
                  <div className="min-w-0">
                     <p className="text-sm font-semibold text-emerald-900">Tizim faol</p>
                     <p className="mt-0.5 text-[13px] font-medium leading-relaxed text-emerald-800">Hozirda Facebook va Instagramdan arizalar avtomatik qabul qilinmoqda.</p>
                  </div>
               </div>
            </motion.div>
         )}
       </AnimatePresence>

       <LeadQuickView
         lead={selectedLead}
         isOpen={!!selectedLead}
         onClose={() => setSelectedLead(null)}
       />
    </div>
  );
}
