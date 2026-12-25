import { useState, useEffect, useCallback, useMemo, useRef, memo } from 'react';
import { 
  Globe, Copy, ExternalLink, Send, Instagram, MapPin, 
  Clock, Download, AlertCircle,
  Smartphone, Monitor, CheckCircle2,
  Table, Sparkles, Check, ImagePlus,
  Trash2, Building2
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { useTranslation } from '@/i18n/LanguageContext';
import { addressesMatchName, visibleClinicAddress } from '@/lib/clinicAddress';
import { formatClinicHoursLabel } from '@/lib/clinicHours';
import {
  displayPublicWorkingHours,
  formatPublicWorkingHours,
  isValidPublicHours,
  scheduleFromClinic,
} from '@/lib/publicWorkingHours';
import WorkingHoursSelector from './WorkingHoursSelector';
import { publicPagePrefix, publicPageUrl } from '@/lib/publicPageUrl';
import { useClinic } from '@/lib/ClinicContext';
import { clinicNameInputValue, clinicNameSaveValue } from '@/lib/clinicNameSave';
import { isPublicPagePublished, publicPageHoursForSave, usableLegacyHoursText } from '@/lib/publicPageStatus';
import LocationMapPickerModal from './LocationMapPickerModal';

function TelegramIcon({ className = "w-4 h-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="m20.665 3.717-17.73 6.837c-1.21.486-1.203 1.161-.222 1.462l4.552 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701h-.002l-.002.001-.314 4.692c.46 0 .663-.211.921-.46l2.211-2.15 4.599 3.397c.848.467 1.457.227 1.668-.785l3.019-14.228c.309-1.239-.473-1.8-1.282-1.434z" />
    </svg>
  );
}

// ─── Memoized Live Preview Panel ─────────────────────────────────────────────
// Faqat preview uchun kerakli ma'lumotlar o'zgarganda qayta render bo'ladi.
// Form inputlardagi har bir tugma bosish bu panelni qayta render qilmaydi.
const LivePreviewPanel = memo(function LivePreviewPanel({
  previewMode, setPreviewMode, clinicName, clinicLogo, address,
  description, workingHours, socialLinks, t
}) {
  return (
    <div className="lg:col-span-5">
      <div className="sticky top-6 border border-slate-300 rounded-2xl bg-white shadow-sm overflow-hidden">
        
        {/* Inspection Header */}
        <div className="bg-slate-100 border-b border-slate-300 px-4 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <h4 className="font-bold text-slate-900 text-xs">{t('settings.publicPage.livePreview')}</h4>
          </div>

          <div className="flex bg-white border border-slate-300 rounded-lg p-0.5">
            <button 
              onClick={() => setPreviewMode('mobile')}
              className={`px-2 py-1 rounded text-xs font-bold transition-all flex items-center gap-1 ${previewMode === 'mobile' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
              title={t('settings.publicPage.mobilePreview')}
            >
              <Smartphone className="w-3.5 h-3.5" /> {t('settings.publicPage.mobile')}
            </button>
            <button 
              onClick={() => setPreviewMode('desktop')}
              className={`px-2 py-1 rounded text-xs font-bold transition-all flex items-center gap-1 ${previewMode === 'desktop' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
              title={t('settings.publicPage.desktopPreview')}
            >
              <Monitor className="w-3.5 h-3.5" /> {t('settings.publicPage.desktop')}
            </button>
          </div>
        </div>

        {/* Preview Container */}
        <div className="p-4 bg-slate-50 flex items-center justify-center min-h-[560px]">
          <div className={`bg-white rounded-2xl shadow-xl border-4 border-slate-800 overflow-hidden transition-all duration-300 ${previewMode === 'mobile' ? 'w-[280px] h-[520px]' : 'w-full h-[520px]'}`}>
            <div className="h-full overflow-y-auto bg-slate-50 custom-scrollbar text-left">
              
              {/* Clinic Header Banner */}
              <div className="bg-[#1499AD] p-6 text-center text-white">
                <div className="w-16 h-16 bg-white/20 rounded-2xl mx-auto mb-3 border border-white/30 backdrop-blur-md flex items-center justify-center font-black text-xl shadow-inner overflow-hidden">
                  {clinicLogo ? (
                    <img src={clinicLogo} alt="Logo" className="w-full h-full object-contain p-1 rounded-xl" />
                  ) : (
                    clinicName?.[0]?.toUpperCase() || 'C'
                  )}
                </div>
                <h4 className="font-black text-base tracking-tight">{clinicName || t('settings.publicPage.clinicNameFallback')}</h4>
                <p className="text-[11px] text-white/80 mt-1 flex items-center justify-center gap-1">
                  <MapPin className="w-3 h-3" /> {address || t('settings.publicPage.defaultAddress')}
                </p>
              </div>

              {/* Content Cards */}
              <div className="p-4 space-y-3">
                
                {/* About Card */}
                <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-xs space-y-1">
                  <h5 className="font-black text-[9px] text-slate-400 uppercase tracking-wider">{t('settings.publicPage.aboutClinic')}</h5>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {description || t('settings.publicPage.defaultDesc')}
                  </p>
                </div>

                {/* Hours & Address */}
                <div className="space-y-2">
                  <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-2.5">
                    <Clock className="w-4 h-4 text-indigo-500 shrink-0" />
                    <div>
                      <p className="text-[9px] text-slate-400 font-bold uppercase">{t('settings.publicPage.workingHours')}</p>
                      <p className="text-[11px] font-bold text-slate-800">{workingHours || displayPublicWorkingHours({}) || formatClinicHoursLabel(9, 18)}</p>
                    </div>
                  </div>

                  <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 text-rose-500 shrink-0" />
                    <div>
                      <p className="text-[9px] text-slate-400 font-bold uppercase">{t('settings.publicPage.address')}</p>
                      <p className="text-[11px] font-bold text-slate-800 leading-tight">{address || t('settings.publicPage.defaultAddress')}</p>
                    </div>
                  </div>
                </div>

                {/* Online Appointment CTA */}
                <Button className="w-full h-10 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs shadow-sm">
                  {t('settings.publicPage.onlineAppointment')}
                </Button>

                {/* Social Icons */}
                <div className="flex justify-center gap-3 pt-2 border-t border-slate-200">
                  {socialLinks.instagram && <Instagram className="w-4 h-4 text-pink-500" />}
                  {socialLinks.telegram && <TelegramIcon className="w-4 h-4 text-[#229ED9]" />}
                  {socialLinks.yandexMap && <MapPin className="w-4 h-4 text-amber-500" />}
                </div>

              </div>

            </div>
          </div>
        </div>

      </div>
    </div>
  );
});
// ─────────────────────────────────────────────────────────────────────────────

export default function PublicPageSettings() {
  const { t, language } = useTranslation();
  const { refresh: refreshClinic } = useClinic();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clinic, setClinic] = useState(null);
  const [clinicName, setClinicName] = useState('');
  const storedClinicNameRef = useRef('');
  const clinicNameTouchedRef = useRef(false);
  const [clinicLogo, setClinicLogo] = useState(null);
  const [slug, setSlug] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [addressWasName, setAddressWasName] = useState(false);
  const [workingDays, setWorkingDays] = useState([1, 2, 3, 4, 5, 6]);
  const [openTime, setOpenTime] = useState('09:00');
  const [closeTime, setCloseTime] = useState('18:00');
  const [legacyHoursText, setLegacyHoursText] = useState('');
  const workingHours = legacyHoursText || formatPublicWorkingHours({ days: workingDays, open: openTime, close: closeTime });
  const [socialLinks, setSocialLinks] = useState({
    telegram: '',
    instagram: '',
    whatsapp: '',
    yandexMap: ''
  });
  const [copied, setCopied] = useState(false);
  const [previewMode, setPreviewMode] = useState('mobile');
  const [generatingAI, setGeneratingAI] = useState(false);
  const [aiVariantIndex, setAiVariantIndex] = useState(0);
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);

  const handleSelectMapLocation = useCallback(({ address: newAddress, yandexMap: newYandexMap }) => {
    if (newAddress) setAddress(newAddress);
    if (newYandexMap) setSocialLinks(prev => ({ ...prev, yandexMap: newYandexMap }));
  }, []);

  const handleGenerateAIDescription = useCallback(() => {
    const rawName = clinicName?.trim() || clinic?.name?.trim() || t('settings.publicPage.ourClinic');
    setGeneratingAI(true);
    
    setTimeout(() => {
      // 1. Dynamic Openings tailored to clinic name
      const intros = [1,2,3,4,5,6,7,8].map((n) => t(`settings.publicPage.ai.intro${n}`, { name: rawName }));

      // 2. Core Treatments & Advantages
      const cores = [1,2,3,4,5,6].map((n) => t(`settings.publicPage.ai.core${n}`));

      // 3. Patient Trust & Guarantees
      const outros = [1,2,3,4,5,6].map((n) => t(`settings.publicPage.ai.outro${n}`));

      const intro = intros[(aiVariantIndex + Math.floor(Math.random() * 2)) % intros.length];
      const core = cores[(aiVariantIndex * 2 + Math.floor(Math.random() * 2)) % cores.length];
      const outro = outros[(aiVariantIndex * 3 + Math.floor(Math.random() * 2)) % outros.length];

      const generatedText = `${intro} ${core} ${outro}`;

      setDescription(generatedText);
      setAiVariantIndex(prev => prev + 1);
      setGeneratingAI(false);
      toast.success(t('settings.publicPage.aiCreated'));
    }, 280);
  }, [clinicName, clinic?.name, aiVariantIndex, t]);

  const handleClinicNameChange = useCallback((newName) => {
    clinicNameTouchedRef.current = true;
    setClinicName(newName);
    setAddress(prev => {
      if (prev?.trim()) {
        const query = [newName?.trim(), prev.trim()].filter(Boolean).join(', ');
        const mapUrl = `https://yandex.uz/maps/?text=${encodeURIComponent(query)}`;
        setSocialLinks(s => ({ ...s, yandexMap: mapUrl }));
      }
      return prev;
    });
  }, []);

  const handleAddressChange = useCallback((newAddress) => {
    setAddress(newAddress);
    setClinicName(prevName => {
      const query = [prevName?.trim(), newAddress?.trim()].filter(Boolean).join(', ');
      setSocialLinks(s => ({ ...s, yandexMap: query ? `https://yandex.uz/maps/?text=${encodeURIComponent(query)}` : '' }));
      return prevName;
    });
  }, []);

  useEffect(() => {
    const loadData = async () => {
      try {
        const data = await base44.clinic.getCurrentClinic();
        if (data) {
          setClinic(data);
          storedClinicNameRef.current = clinicNameInputValue(data.name);
          clinicNameTouchedRef.current = false;
          setClinicName(clinicNameInputValue(data.name));
          setClinicLogo(data.logo || null);
          setSlug(data.slug || '');
          setIsPublished(isPublicPagePublished(data.is_public));
          setDescription(data.description || '');
          setAddress(visibleClinicAddress(data));
          setAddressWasName(addressesMatchName(data.address, data.name));
          const schedule = scheduleFromClinic(data);
          setWorkingDays(schedule.days);
          setOpenTime(schedule.open);
          setCloseTime(schedule.close);
          setLegacyHoursText(schedule.ok === false ? usableLegacyHoursText(data.working_hours) : '');
          setSocialLinks({
            telegram: data.telegram_link || '',
            instagram: data.instagram_link || '',
            whatsapp: data.whatsapp_link || '',
            yandexMap: data.yandex_map_link || ''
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

  const handleTogglePublished = useCallback(async () => {
    setIsPublished(prev => {
      const nextState = !prev;
      const clinicId = clinic?.id || localStorage.getItem('current_clinic_id') || 'default_clinic';
      base44.clinic.updateClinic(clinicId, { is_public: nextState })
        .then(() => {
          setClinic(c => ({ ...(c || {}), is_public: nextState }));
          if (refreshClinic) refreshClinic();
          toast.success(nextState ? t('settings.publicPage.statusPublished') : t('settings.publicPage.statusUnpublished'));
        })
        .catch(e => console.warn('Auto-save publish state error:', e));
      return nextState;
    });
  }, [clinic?.id, refreshClinic, t]);

  const handleLogoUpload = useCallback((e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setClinicLogo(reader.result);
        toast.success(t('settings.publicPage.logoSelected'));
      };
      reader.readAsDataURL(file);
    }
  }, [t]);

  const handleSave = useCallback(async () => {
    const finalSlug = (slug || clinicName || clinic?.name || 'klinika' /* i18n-allow: stored slug token */)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .replace(/\s+/g, '-');

    if (!finalSlug) {
      toast.error(t('settings.publicPage.errorSlugFull'));
      return;
    }
    
    setSlug(finalSlug);
    setSaving(true);
    try {
      const clinicId = clinic?.id || localStorage.getItem('current_clinic_id') || 'default_clinic';
      if (!legacyHoursText) {
        if (!workingDays.length) {
          toast.error(t('settings.publicPage.needOneDay'));
          setSaving(false);
          return;
        }
        if (!isValidPublicHours({ days: workingDays, open: openTime, close: closeTime })) {
          toast.error(t('settings.publicPage.closeAfterOpen'));
          setSaving(false);
          return;
        }
      }
      const hoursSave = publicPageHoursForSave({
        workingDays,
        openTime,
        closeTime,
        legacyHoursText,
        clinic,
      });
      const updatePayload = {
        id: clinicId,
        name: clinicNameSaveValue(storedClinicNameRef.current, clinicName, { touched: clinicNameTouchedRef.current }) || clinic?.name || '',
        logo: clinicLogo,
        slug: finalSlug,
        is_public: isPublished,
        description: description?.trim() || '',
        address: addressWasName && !address?.trim() ? (clinic?.address || '') : (address?.trim() || ''),
        working_hours: hoursSave.working_hours,
        calendar_start_hour: hoursSave.calendar_start_hour,
        calendar_end_hour: hoursSave.calendar_end_hour,
        telegram_link: socialLinks.telegram?.trim() || '',
        instagram_link: socialLinks.instagram?.trim() || '',
        yandex_map_link: socialLinks.yandexMap?.trim() || ''
      };

      await base44.clinic.updateClinic(clinicId, updatePayload);
      if (!legacyHoursText) setLegacyHoursText('');
      setClinic(prev => ({ ...(prev || {}), ...updatePayload }));
      if (refreshClinic) await refreshClinic();
      toast.success(t('settings.publicPage.savedAll'));
    } catch (err) {
      console.error('Save error:', err);
      toast.error(t('settings.publicPage.errorSave'));
    } finally {
      setSaving(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicName, clinicLogo, slug, isPublished, description, address, addressWasName, workingDays, openTime, closeTime, legacyHoursText, socialLinks, clinic?.id, clinic?.address, clinic?.name, t]);

  const copyLink = useCallback(() => {
    const link = publicPageUrl(slug);
    navigator.clipboard.writeText(link);
    setCopied(true);
    toast.success(t('settings.publicPage.linkCopied'));
    setTimeout(() => setCopied(false), 2000);
  }, [slug, t]);

  const qrImageUrl = useMemo(
    () => `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(publicPageUrl(slug))}`,
    [slug]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: Excel Grid Settings Form */}
      <div className="lg:col-span-7 space-y-6">
        
        {/* Main Settings Excel Table */}
        <div className="border border-slate-300 rounded-2xl bg-white shadow-sm overflow-hidden">
          
          {/* Excel Table Title Bar */}
          <div className="bg-slate-100 border-b border-slate-300 px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-emerald-700 text-white flex items-center justify-center font-black text-xs shadow-sm">
                <Table className="w-4 h-4" />
              </div>
              <h3 className="font-bold text-slate-900 text-sm">
                {t('settings.publicPage.title')}
              </h3>
            </div>

            {/* Publication Status Switch */}
            <div className="flex items-center gap-2">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${isPublished ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                {isPublished ? `● ${t('settings.publicPage.statusActive')}` : `○ ${t('settings.publicPage.statusInactive')}`}
              </span>
              <Switch
                checked={isPublished}
                onCheckedChange={() => handleTogglePublished()}
                aria-label={t('settings.publicPage.toggleAria')}
              />
            </div>
          </div>

          {/* Column Headers */}
          <div className="grid grid-cols-12 bg-slate-50/80 border-b border-slate-300 text-[10px] font-black uppercase tracking-wider text-slate-500 font-mono">
            <div className="col-span-1 py-1.5 px-2 border-r border-slate-200 text-center">#</div>
            <div className="col-span-4 py-1.5 px-3 border-r border-slate-200">{t('settings.parameter')}</div>
            <div className="col-span-7 py-1.5 px-3">{t('settings.publicPage.valueSetting')}</div>
          </div>

          {/* Cells Body */}
          <div className="divide-y divide-slate-200 text-xs font-medium">
            
            {/* Row 1: Clinic Name */}
            <div className="grid grid-cols-12 hover:bg-slate-50/50 transition-colors">
              <div className="col-span-1 bg-slate-50 border-r border-slate-200 font-mono text-[11px] text-slate-400 flex items-center justify-center font-bold">
                1
              </div>
              <div className="col-span-4 p-3 border-r border-slate-200 bg-slate-50/40 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-bold text-slate-800">{t('settings.clinicName')}</span>
              </div>
              <div className="col-span-7 p-2">
                <Input 
                  type="text"
                  value={clinicName}
                  onChange={(e) => handleClinicNameChange(e.target.value)}
                  placeholder="Smile Dental"
                  className="h-9 text-xs font-bold border-slate-200 rounded-lg focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Row 2: Clinic Logo */}
            <div className="grid grid-cols-12 hover:bg-slate-50/50 transition-colors">
              <div className="col-span-1 bg-slate-50 border-r border-slate-200 font-mono text-[11px] text-slate-400 flex items-center justify-center font-bold">
                2
              </div>
              <div className="col-span-4 p-3 border-r border-slate-200 bg-slate-50/40 flex items-center gap-2">
                <ImagePlus className="w-4 h-4 text-indigo-600 shrink-0" />
                <div>
                  <span className="font-bold text-slate-800 block">{t('settings.publicPage.clinicLogo')}</span>
                  <span className="text-[10px] text-slate-400 font-normal">{t('settings.logoHint')}</span>
                </div>
              </div>
              <div className="col-span-7 p-2 flex items-center gap-3">
                <Input 
                  type="file" 
                  accept="image/*" 
                  id="public-logo-upload"
                  className="hidden"
                  onChange={handleLogoUpload} 
                />
                <Button variant="outline" size="sm" className="h-8 rounded-lg px-3 bg-white border-slate-300 font-bold text-xs text-slate-700" asChild>
                  <label htmlFor="public-logo-upload" className="cursor-pointer flex items-center gap-1.5">
                    <ImagePlus className="w-3.5 h-3.5 text-indigo-600" />
                    {t('settings.publicPage.uploadLogo')}
                  </label>
                </Button>
                {clinicLogo && (
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg border border-slate-200 bg-white p-0.5 overflow-hidden">
                      <img src={clinicLogo} alt="Logo preview" className="w-full h-full object-contain" />
                    </div>
                    <button 
                      type="button" 
                      onClick={() => setClinicLogo(null)}
                      className="text-rose-500 hover:text-rose-700 p-1 rounded"
                      title={t('settings.publicPage.removeLogo')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Row 3: Slug */}
            <div className="grid grid-cols-12 hover:bg-slate-50/50 transition-colors">
              <div className="col-span-1 bg-slate-50 border-r border-slate-200 font-mono text-[11px] text-slate-400 flex items-center justify-center font-bold">
                3
              </div>
              <div className="col-span-4 p-3 border-r border-slate-200 bg-slate-50/40 flex items-center gap-2">
                <Globe className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="font-bold text-slate-800">{t('settings.publicPage.linkAddress')}</span>
              </div>
              <div className="col-span-7 p-2 flex items-center">
                <div className="flex items-center w-full border border-slate-200 rounded-lg overflow-hidden bg-white focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500">
                  <span className="px-2.5 py-1.5 bg-slate-100 text-slate-500 font-mono text-[11px] font-bold border-r border-slate-200 select-none">
                    {publicPagePrefix()}
                  </span>
                  <input 
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    placeholder={t('settings.publicPage.slugPlaceholder')}
                    className="w-full px-2.5 py-1.5 font-mono font-bold text-slate-900 text-xs focus:outline-none bg-transparent"
                  />
                </div>
              </div>
            </div>

            {/* Row 4: Description */}
            <div className="grid grid-cols-12 hover:bg-slate-50/50 transition-colors">
              <div className="col-span-1 bg-slate-50 border-r border-slate-200 font-mono text-[11px] text-slate-400 flex items-center justify-center font-bold">
                4
              </div>
              <div className="col-span-4 p-3 border-r border-slate-200 bg-slate-50/40 flex items-start gap-2 pt-3">
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-slate-800 block">{t('settings.publicPage.description')}</span>
                  <span className="text-[10px] text-slate-400 font-normal">{t('settings.publicPage.shownOnPage')}</span>
                </div>
              </div>
              <div className="col-span-7 p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400">{t('settings.publicPage.descriptionText')}</span>
                  <button
                    type="button"
                    onClick={handleGenerateAIDescription}
                    disabled={generatingAI}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 text-white font-bold text-[11px] shadow-xs hover:opacity-90 active:scale-95 transition-all cursor-pointer"
                    title={t('settings.publicPage.aiTitle')}
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${generatingAI ? 'animate-spin' : ''}`} />
                    {generatingAI ? t('settings.publicPage.aiGenerating') : t('settings.publicPage.aiGenerate')}
                  </button>
                </div>
                <Textarea 
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t('settings.publicPage.descriptionPlaceholder')}
                  className="min-h-[85px] text-xs font-normal border-slate-200 rounded-lg focus:border-indigo-500 p-2.5 resize-none leading-relaxed"
                />
              </div>
            </div>

            {/* Row 5: Address */}
            <div className="grid grid-cols-12 hover:bg-slate-50/50 transition-colors">
              <div className="col-span-1 bg-slate-50 border-r border-slate-200 font-mono text-[11px] text-slate-400 flex items-center justify-center font-bold">
                5
              </div>
              <div className="col-span-4 p-3 border-r border-slate-200 bg-slate-50/40 flex items-start gap-2 pt-3">
                <MapPin className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-slate-800 block">{t('settings.publicPage.address')}</span>
                  <span className="text-[10px] text-slate-400 font-normal">{t('settings.publicPage.clinicLocation')}</span>
                </div>
              </div>
              <div className="col-span-7 p-2.5 space-y-2">
                <Input 
                  value={address}
                  onChange={(e) => handleAddressChange(e.target.value)}
                  placeholder={t('settings.publicPage.addressPlaceholder')}
                  className="h-9 text-xs border-slate-200 rounded-lg focus:border-indigo-500"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setIsMapModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-xs transition-all cursor-pointer"
                    title={t('settings.publicPage.pickOnMapTitle')}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    {t('settings.publicPage.pickOnMap')}
                  </button>

                  {socialLinks.yandexMap && (
                    <a
                      href={socialLinks.yandexMap}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" /> {t('settings.publicPage.checkOnMap')}
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Row 6: Working Hours */}
            <div className="grid grid-cols-12 hover:bg-slate-50/50 transition-colors">
              <div className="col-span-1 bg-slate-50 border-r border-slate-200 font-mono text-[11px] text-slate-400 flex items-center justify-center font-bold">
                6
              </div>
              <div className="col-span-4 p-3 border-r border-slate-200 bg-slate-50/40 flex items-start gap-2 pt-3">
                <Clock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-slate-800 block">{t('settings.publicPage.workingHours')}</span>
                  <span className="text-[10px] text-slate-400 font-normal">{t('settings.publicPage.workingHoursHint')}</span>
                </div>
              </div>
              <div className="col-span-7 p-2.5">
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

            {/* Row 7: Instagram */}
            <div className="grid grid-cols-12 hover:bg-slate-50/50 transition-colors">
              <div className="col-span-1 bg-slate-50 border-r border-slate-200 font-mono text-[11px] text-slate-400 flex items-center justify-center font-bold">
                7
              </div>
              <div className="col-span-4 p-3 border-r border-slate-200 bg-slate-50/40 flex items-center gap-2">
                <Instagram className="w-4 h-4 text-pink-600 shrink-0" />
                <span className="font-bold text-slate-800">Instagram</span>
              </div>
              <div className="col-span-7 p-2">
                <Input 
                  value={socialLinks.instagram}
                  onChange={(e) => { const v = e.target.value; setSocialLinks(s => ({ ...s, instagram: v })); }}
                  placeholder={t('settings.publicPage.instagramPlaceholder')}
                  className="h-9 text-xs border-slate-200 rounded-lg focus:border-indigo-500 font-mono"
                />
              </div>
            </div>

            {/* Row 8: Telegram */}
            <div className="grid grid-cols-12 hover:bg-slate-50/50 transition-colors">
              <div className="col-span-1 bg-slate-50 border-r border-slate-200 font-mono text-[11px] text-slate-400 flex items-center justify-center font-bold">
                8
              </div>
              <div className="col-span-4 p-3 border-r border-slate-200 bg-slate-50/40 flex items-center gap-2">
                <Send className="w-4 h-4 text-sky-500 shrink-0" />
                <span className="font-bold text-slate-800">Telegram</span>
              </div>
              <div className="col-span-7 p-2">
                <Input 
                  value={socialLinks.telegram}
                  onChange={(e) => { const v = e.target.value; setSocialLinks(s => ({ ...s, telegram: v })); }}
                  placeholder={t('settings.publicPage.telegramPlaceholder')}
                  className="h-9 text-xs border-slate-200 rounded-lg focus:border-indigo-500 font-mono"
                />
              </div>
            </div>

            {/* Row 9: Yandex Map */}
            <div className="grid grid-cols-12 hover:bg-slate-50/50 transition-colors">
              <div className="col-span-1 bg-slate-50 border-r border-slate-200 font-mono text-[11px] text-slate-400 flex items-center justify-center font-bold">
                9
              </div>
              <div className="col-span-4 p-3 border-r border-slate-200 bg-slate-50/40 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="font-bold text-slate-800">{t('settings.publicPage.yandexMap')}</span>
              </div>
              <div className="col-span-7 p-2 flex items-center gap-2">
                <Input 
                  value={socialLinks.yandexMap}
                  onChange={(e) => { const v = e.target.value; setSocialLinks(s => ({ ...s, yandexMap: v })); }}
                  placeholder="https://yandex.uz/maps/..."
                  className="h-9 text-xs border-slate-200 rounded-lg focus:border-indigo-500 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => setIsMapModalOpen(true)}
                  className="shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                  title={t('settings.publicPage.pickOnMapShort')}
                >
                  <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                  {t('settings.publicPage.pickOnMapShort')}
                </button>
              </div>
            </div>

          </div>

          {/* Excel Action Toolbar Footer */}
          <div className="bg-slate-50 p-3 border-t border-slate-300 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button 
                onClick={handleSave}
                disabled={saving || loading}
                className="h-9 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold text-xs px-5 shadow-sm flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                {saving ? t('settings.publicPage.saving') : t('settings.publicPage.save')}
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button 
                variant="outline"
                size="sm"
                onClick={() => window.open(`/p/${slug}`, '_blank')}
                className="h-9 px-3 rounded-lg font-bold text-xs border-slate-300 bg-white hover:bg-slate-100 text-slate-700"
              >
                <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
                {t('settings.publicPage.open')}
              </Button>
              <Button 
                variant="outline"
                size="sm"
                onClick={copyLink}
                className="h-9 px-3 rounded-lg font-bold text-xs border-slate-300 bg-white hover:bg-slate-100 text-slate-700"
              >
                {copied ? <Check className="w-3.5 h-3.5 mr-1.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 mr-1.5" />}
                {copied ? t('settings.publicPage.copied') : t('settings.publicPage.copy')}
              </Button>
            </div>
          </div>

        </div>

        {/* QR Code Box */}
        <div className="border border-slate-300 rounded-2xl bg-white shadow-sm overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-4 py-2.5 flex items-center justify-between">
            <h4 className="font-bold text-slate-900 text-xs flex items-center gap-2">
              <Download className="w-4 h-4 text-indigo-600" />
              {t('settings.publicPage.qrTitle')}
            </h4>
            <Button 
              size="sm" 
              variant="outline" 
              className="h-7 text-xs font-bold text-slate-700 bg-white border-slate-300"
              onClick={() => window.open(qrImageUrl, '_blank')}
            >
              <Download className="w-3.5 h-3.5 mr-1" /> {t('settings.publicPage.download')}
            </Button>
          </div>

          <div className="p-4 flex items-center gap-5">
            <div className="w-24 h-24 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-center p-1 shrink-0">
              {isPublished ? (
                <img src={qrImageUrl} alt="QR Code" className="w-full h-full object-contain" />
              ) : (
                <AlertCircle className="w-8 h-8 text-slate-300" />
              )}
            </div>
            <div className="space-y-1 text-xs">
              <p className="font-bold text-slate-800">{t('settings.publicPage.lobbyPlacement')}</p>
              <p className="text-slate-500 leading-relaxed text-[11px]">
                {t('settings.publicPage.qrDesc')}
              </p>
              <p className="font-mono text-[10px] text-indigo-600 font-bold">
                {publicPageUrl(slug || 'klinika') /* i18n-allow: stored slug token */}
              </p>
            </div>
          </div>
        </div>

      </div>

      {/* Right Column: Live Mobile / Desktop Preview Frame (Memoized) */}
      <LivePreviewPanel
        previewMode={previewMode}
        setPreviewMode={setPreviewMode}
        clinicName={clinicName}
        clinicLogo={clinicLogo}
        address={address}
        description={description}
        workingHours={workingHours}
        socialLinks={socialLinks}
        t={t}
      />

      {/* Interactive Map Picker Modal */}
      <LocationMapPickerModal
        isOpen={isMapModalOpen}
        onClose={() => setIsMapModalOpen(false)}
        onSelectLocation={handleSelectMapLocation}
        initialAddress={address}
        clinicName={clinicName}
      />

    </div>
  );
}
