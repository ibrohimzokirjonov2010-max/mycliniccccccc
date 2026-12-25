import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, Send, Sparkles,
  Link2, CheckCircle2, AlertCircle,
  Globe, Instagram, MapPin, 
  Clock, FileText, Info
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { publicPagePrefix, publicPageUrl } from '@/lib/publicPageUrl';
import { useTranslation } from '@/i18n/LanguageContext';
import {
  isValidPublicHours,
  scheduleFromClinic,
} from '@/lib/publicWorkingHours';
import WorkingHoursSelector from '@/components/settings/WorkingHoursSelector';
import { isPublicPagePublished, publicPageHoursForSave, usableLegacyHoursText } from '@/lib/publicPageStatus';

/**
 * Premium Mobile Public Page Settings
 * Allows clinics to manage their public landing page and sharing
 */
export default function MobilePublicPage() {
  const navigate = useNavigate();
  const { t, language } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clinic, setClinic] = useState(null);
  const [slug, setSlug] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  
  // Additional Info Fields
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [workingDays, setWorkingDays] = useState([1, 2, 3, 4, 5, 6]);
  const [openTime, setOpenTime] = useState('09:00');
  const [closeTime, setCloseTime] = useState('18:00');
  const [legacyHoursText, setLegacyHoursText] = useState('');
  const [socialLinks, setSocialLinks] = useState({
    telegram: '',
    instagram: '',
    whatsapp: ''
  });

  useEffect(() => {
    const loadData = async () => {
      try {
        const data = await base44.clinic.getCurrentClinic();
        if (data) {
          setClinic(data);
          setSlug(data.slug || '');
          setIsPublished(isPublicPagePublished(data.is_public));
          setDescription(data.description || '');
          setAddress(data.address || '');
          const schedule = scheduleFromClinic(data);
          setWorkingDays(schedule.days);
          setOpenTime(schedule.open);
          setCloseTime(schedule.close);
          setLegacyHoursText(schedule.ok === false ? usableLegacyHoursText(data.working_hours) : '');
          setSocialLinks({
            telegram: data.telegram_link || '',
            instagram: data.instagram_link || '',
            whatsapp: data.whatsapp_link || ''
          });
        }
      } catch (err) {
        console.error('Failed to load clinic public settings:', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const handleSave = async () => {
    if (!slug) {
      toast.error(t('settings.publicPage.errorSlug'));
      return;
    }
    
    if (!legacyHoursText) {
      if (!workingDays.length) {
        toast.error(t('settings.publicPage.needOneDay'));
        return;
      }
      if (!isValidPublicHours({ days: workingDays, open: openTime, close: closeTime })) {
        toast.error(t('settings.publicPage.closeAfterOpen'));
        return;
      }
    }

    setSaving(true);
    try {
      const hoursSave = publicPageHoursForSave({
        workingDays,
        openTime,
        closeTime,
        legacyHoursText,
        clinic,
      });
      await base44.clinic.updateClinic(clinic.id, {
        slug: slug.toLowerCase().replace(/\s+/g, '-'),
        is_public: isPublished,
        description,
        address,
        working_hours: hoursSave.working_hours,
        calendar_start_hour: hoursSave.calendar_start_hour,
        calendar_end_hour: hoursSave.calendar_end_hour,
        telegram_link: socialLinks.telegram,
        instagram_link: socialLinks.instagram,
        whatsapp_link: socialLinks.whatsapp
      });
      if (!legacyHoursText) setLegacyHoursText('');
      toast.success(t('settings.publicPage.successSave'));
    } catch (err) {
      toast.error(t('settings.publicPage.errorSave'));
    } finally {
      setSaving(false);
    }
  };

  const copyLink = () => {
    if (!slug) return toast.error(t('remaining.public.needSlugFirst'));
    const link = `${publicPageUrl(slug)}`;
    navigator.clipboard.writeText(link);
    toast.success(t('settings.publicPage.linkCopied'));
  };

  const openPage = () => {
    if (!slug) return toast.error(t('remaining.public.needSlugFirst'));
    window.open(`${publicPageUrl(slug)}`, '_blank');
  };

  const shareViaTelegram = () => {
    const text = t('remaining.public.shareInvite', { clinic: clinic?.name || t('remaining.public.clinicFallback'), address, url: publicPageUrl(slug) });
    window.open(`https://t.me/share/url?url=${publicPageUrl(slug)}&text=${encodeURIComponent(text)}`, '_blank');
  };

  const shareViaWhatsApp = () => {
    const text = t('remaining.public.shareInviteShort', { clinic: clinic?.name || t('remaining.public.clinicFallback'), url: publicPageUrl(slug) });
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: clinic?.name || t('remaining.public.ourClinic'),
          text: t('remaining.public.shareLinkHint'),
          url: `${publicPageUrl(slug)}`,
        });
      } catch (err) {
        console.error('Share failed:', err);
      }
    } else {
      copyLink();
    }
  };

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(`${publicPageUrl(slug)}`)}`;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
         <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-4 border-slate-200 border-t-[#1499AD] rounded-full animate-spin" />
            <p className="text-xs font-black text-slate-300 uppercase tracking-widest">{t('common.loading')}</p>
         </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24">
      {/* Premium Gradient Header */}
      <div className="bg-white border-b border-slate-100 sticky top-0 z-50 px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate(-1)}
            className="p-2 -ml-2 rounded-xl hover:bg-slate-50 active:scale-90 transition-all"
          >
            <ArrowLeft className="w-6 h-6 text-slate-700" />
          </button>
          <div>
            <h1 className="text-xl font-[900] text-slate-900 leading-tight">{t('remaining.public.professionalPage')}</h1>
            <div className="flex items-center gap-1.5 mt-0.5">
              <div className={`w-2 h-2 rounded-full ${isPublished ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                {isPublished ? t('remaining.public.linkOpen') : t('remaining.public.linkClosed')}
              </p>
            </div>
          </div>
        </div>
        <button className="w-10 h-10 bg-gradient-to-br from-[#1499AD] to-[#0E7A8A] rounded-xl flex items-center justify-center text-white shadow-lg shadow-[#1499AD]/20 active:scale-90 transition-all">
          <Sparkles className="w-5 h-5" />
        </button>
      </div>

      <div className="p-5 space-y-6">
        {/* Status Badges - EXACTLY AS IN SCREENSHOT */}
        <div className="flex flex-wrap gap-2 px-1">
          <div className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 ${
            isPublished ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
          }`}>
             {isPublished ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
             {isPublished ? t('remaining.public.pageActive') : t('remaining.public.linkClosed')}
          </div>
          {!slug && (
            <div className="px-4 py-1.5 rounded-full bg-amber-50 text-amber-600 text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
               <Link2 className="w-3 h-3" />
               {t('remaining.public.needSlugSave')}
            </div>
          )}
        </div>

        {/* Action Buttons Grid - PREMIUM STYLE AS IN SCREENSHOT */}
        <div className="space-y-3">
          <Button 
            onClick={copyLink}
            className="w-full h-16 bg-[#86C4E1] hover:bg-[#75B5D2] text-white rounded-2xl border-none font-bold text-base shadow-sm active:scale-[0.98] transition-all"
          >
            {t('remaining.public.copyLink')}
          </Button>

          <Button 
            onClick={openPage}
            className="w-full h-16 bg-[#A79CFF] hover:bg-[#9689FF] text-white rounded-2xl border-none font-bold text-base shadow-sm active:scale-[0.98] transition-all"
          >
            {t('remaining.public.openPage')}
          </Button>

          <Button 
            onClick={shareViaTelegram}
            className="w-full h-16 bg-[#87CEEB] hover:bg-[#78BFDC] text-white rounded-2xl border-none font-bold text-base shadow-sm active:scale-[0.98] transition-all"
          >
            Telegram
          </Button>

          <Button 
            onClick={shareViaWhatsApp}
            className="w-full h-16 bg-[#8CD2AC] hover:bg-[#7DC19B] text-white rounded-2xl border-none font-bold text-base shadow-sm active:scale-[0.98] transition-all"
          >
            WhatsApp
          </Button>

          <Button 
            onClick={handleNativeShare}
            className="w-full h-16 bg-[#9FA7AF] hover:bg-[#8F979F] text-white rounded-2xl border-none font-bold text-base shadow-sm active:scale-[0.98] transition-all"
          >
            {t('remaining.public.share')}
          </Button>
        </div>

        {/* QR Code Container - EXACTLY AS IN SCREENSHOT */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-[2.5rem] p-8 shadow-xl shadow-slate-200/40 border border-slate-100"
        >
          <div className="space-y-1 mb-6">
            <h3 className="font-black text-slate-900 text-lg tracking-tight">{t('remaining.public.qrCode')}</h3>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest leading-relaxed">
              {t('remaining.public.qrReady')}
            </p>
          </div>

          <div className="space-y-6">
            <Button 
              variant="outline"
              className="w-full h-12 rounded-xl border-slate-100 text-slate-400 font-bold"
              disabled={!isPublished}
              onClick={() => window.open(qrImageUrl, '_blank')}
            >
              {t('remaining.public.downloadQr')}
            </Button>

            <div className="aspect-square bg-slate-50 rounded-[2rem] border-2 border-dashed border-slate-100 flex items-center justify-center relative overflow-hidden">
              {!isPublished ? (
                <div className="flex flex-col items-center gap-3 p-10 text-center bg-slate-400/10 w-full h-full justify-center">
                   <p className="text-sm font-black text-slate-500 uppercase tracking-widest">
                      {t('remaining.public.linkClosedEnable')}
                   </p>
                </div>
              ) : (
                <img 
                  src={qrImageUrl} 
                  alt="Clinic QR Code" 
                  className="w-full h-full p-8 object-contain"
                />
              )}
            </div>
          </div>
        </motion.div>

        {/* Data Input Section - NEW PROFESSIONAL FIELDS */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white rounded-[2.5rem] p-8 shadow-xl shadow-slate-200/40 border border-slate-100 space-y-6"
        >
          <div className="flex items-center gap-3 pb-4 border-b border-slate-50">
            <div className="w-10 h-10 bg-[#1499AD]/10 rounded-xl flex items-center justify-center text-[#1499AD]">
              <Info className="w-5 h-5" />
            </div>
            <h3 className="font-black text-slate-900 text-lg">{t('remaining.public.pageDetails')}</h3>
          </div>

          <div className="flex items-center justify-between mb-8 p-4 bg-slate-50 rounded-2xl">
            <div className="flex items-center gap-3">
              <span className={`text-[10px] font-black uppercase tracking-widest ${
                isPublished ? 'text-emerald-600' : 'text-slate-400'
              }`}>
                {t('remaining.public.pageStatus', { status: isPublished ? t('remaining.public.statusOpen') : t('remaining.public.statusClosed') })}
              </span>
            </div>
            <div 
              onClick={() => setIsPublished(!isPublished)}
              className={`w-14 h-8 rounded-full p-1 cursor-pointer transition-colors duration-300 ${
                isPublished ? 'bg-emerald-500' : 'bg-slate-200'
              }`}
            >
              <div className={`w-6 h-6 bg-white rounded-full shadow-md transition-transform duration-300 ${
                isPublished ? 'translate-x-6' : 'translate-x-0'
              }`} />
            </div>
          </div>

          <div className="space-y-4">
            {/* Slug Input */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4 flex items-center gap-2">
                <Globe className="w-3 h-3" /> {t('settings.publicPage.linkAddress')}
              </label>
              <div className="relative group">
                <div className="absolute left-6 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">{publicPagePrefix()}</div>
                <Input 
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  placeholder={t('remaining.public.slugPlaceholder')}
                  className="h-14 pl-[5.5rem] rounded-2xl border-none bg-slate-50 font-black text-slate-900 shadow-inner focus:bg-white focus:ring-2 focus:ring-[#1499AD]/10 transition-all"
                />
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4 flex items-center gap-2">
                <FileText className="w-3 h-3" /> {t('settings.publicPage.description')}
              </label>
              <Textarea 
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('remaining.public.descPlaceholder')}
                className="min-h-[100px] rounded-2xl border-none bg-slate-50 font-medium text-slate-900 shadow-inner focus:bg-white focus:ring-2 focus:ring-[#1499AD]/10 transition-all p-4"
              />
            </div>

            {/* Address */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4 flex items-center gap-2">
                <MapPin className="w-3 h-3" /> {t('common.address')}
              </label>
              <Input 
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t('remaining.public.addressPlaceholder')}
                className="h-14 rounded-2xl border-none bg-slate-50 font-black text-slate-900 shadow-inner focus:bg-white focus:ring-2 focus:ring-[#1499AD]/10 transition-all px-6"
              />
            </div>

            {/* Working Hours */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4 flex items-center gap-2">
                <Clock className="w-3 h-3" /> {t('settings.publicPage.workingHours')}
              </label>
              <div className="rounded-2xl bg-slate-50 p-4">
                <WorkingHoursSelector
                  days={workingDays}
                  open={openTime}
                  close={closeTime}
                  language={language}
                  t={t}
                  legacyText={legacyHoursText}
                  onChange={({ days, open, close }) => {
                    setWorkingDays(days);
                    setOpenTime(open);
                    setCloseTime(close);
                    setLegacyHoursText('');
                  }}
                />
              </div>
            </div>

            {/* Social Links */}
            <div className="grid grid-cols-2 gap-3 pt-4">
               <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4 flex items-center gap-2">
                    <Instagram className="w-3 h-3" /> Instagram
                  </label>
                  <Input 
                    value={socialLinks.instagram}
                    onChange={(e) => setSocialLinks({...socialLinks, instagram: e.target.value})}
                    placeholder="@clinic"
                    className="h-12 rounded-xl border-none bg-slate-50 font-bold text-slate-900 shadow-inner focus:bg-white"
                  />
               </div>
               <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4 flex items-center gap-2">
                    <Send className="w-3 h-3" /> Telegram
                  </label>
                  <Input 
                    value={socialLinks.telegram}
                    onChange={(e) => setSocialLinks({...socialLinks, telegram: e.target.value})}
                    placeholder="@clinic_tg"
                    className="h-12 rounded-xl border-none bg-slate-50 font-bold text-slate-900 shadow-inner focus:bg-white"
                  />
               </div>
            </div>

            <p className="text-[10px] font-medium text-slate-400 text-center px-4 uppercase tracking-wider pt-2">
              {t('remaining.public.saveReminder')}
            </p>
            
            <Button 
               onClick={handleSave}
               disabled={saving}
               className="w-full h-16 rounded-2xl bg-slate-900 text-white font-bold uppercase text-xs tracking-[0.2em] shadow-xl active:scale-[0.98] transition-all"
            >
              {saving ? t('common.saving') : t('remaining.public.saveSettings')}
            </Button>
          </div>
        </motion.div>
      </div>

      {/* Footer hint */}
      <div className="px-10 text-center py-8">
        <p className="text-[10px] font-black text-slate-300 uppercase tracking-[0.3em]">
          EvroDent Professional Public Links
        </p>
      </div>
    </div>
  );
}
