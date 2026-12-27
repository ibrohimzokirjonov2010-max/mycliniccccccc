import { useState, useEffect, useMemo, useCallback } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { 
  Plus, Layers, Trash2, Edit2, X, 
  Search, Sparkles, DollarSign
} from 'lucide-react';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';

import { useTranslation } from '@/i18n/LanguageContext';
import { ExtraServiceCategoryFilters, ExtraServiceCategorySelect } from './ExtraServiceCategoryControls';
import {
  ADD_EXTRA_CATEGORY_VALUE,
  defaultAssignableExtraCategory,
  extraCategoryKey,
  extraCategoryLabel,
  extraServiceMatchesCategory,
  getOrSeedExtraServiceCatalog,
  isAllExtraCategory,
  listCustomExtraCategories,
  readClinicExtraCategoryState,
  writeExtraServiceCatalog,
} from '@/lib/extraServiceCategories';

export const DEFAULT_EXTRA_SERVICES = [
  // 1. Ortopediya & Karonkalar
  { id: 'zirkon_crown', name: 'Zirkon Karonka', price: 1500000, category: 'Ortopediya', description: 'Yuqori aniqlikdagi zirkon keramika toji', is_active: true },
  { id: 'metal_crown', name: 'Metallokeramika Karonka', price: 800000, category: 'Ortopediya', description: 'Klassik metallokeramika qoplamasi', is_active: true },
  { id: 'emax_crown', name: 'E-Max Press Karonka', price: 1800000, category: 'Ortopediya', description: 'Estetik litoborosilikat keramika toji', is_active: true },
  { id: 'temp_crown', name: 'Vaqtinchalik toj (Provisional)', price: 200000, category: 'Ortopediya', description: 'Implantatsiya davridagi vaqtinchalik toj', is_active: true },
  { id: 'veneer', name: 'Vinir (E-Max Press)', price: 1600000, category: 'Ortopediya', description: 'Estetik oldi tishlar viniri', is_active: true },

  // 2. Abatment & Komponentlar
  { id: 'standard_abutment', name: 'Standart Abutment', price: 300000, category: 'Komponent', description: 'Titanium standart implant abutmenti', is_active: true },
  { id: 'zirkon_abutment', name: 'Individual Zirkon Abutment', price: 600000, category: 'Komponent', description: 'Shaxsiy CAD/CAM zirkon abutment', is_active: true },
  { id: 'multi_unit', name: 'Multi-unit Abatment', price: 500000, category: 'Komponent', description: 'All-on-4 / All-on-6 uchun multi-unit', is_active: true },
  { id: 'healing_abutment', name: 'Formik (Healing Abutment)', price: 100000, category: 'Komponent', description: 'Milya shakllantiruvchi qopqoq', is_active: true },
  { id: 'cover_screw', name: 'Zaglushka (Cover screw)', price: 100000, category: 'Komponent', description: 'Implant ichki himoya vinti', is_active: true },

  // 3. Sinus & Jarrohlik
  { id: 'open_sinus', name: 'Ochiq sinus-lifting', price: 2500000, category: 'Jarrohlik', description: 'Yon oynali ochiq gaymor bo\'shlig\'ini ko\'tarish', is_active: true }, // i18n-allow: seed catalog value
  { id: 'closed_sinus', name: 'Yopiq sinus-lifting', price: 1500000, category: 'Jarrohlik', description: 'Vertikal yopiq sinus ko\'tarish', is_active: true }, // i18n-allow: seed catalog value
  { id: 'surgical_guide', name: 'Jarrohlik shabloni (Surgical Guide)', price: 500000, category: 'Jarrohlik', description: '3D navigatsion implant shabloni', is_active: true },
  { id: 'piezo', name: 'Piezosurgery (Ultrasonik jarrohlik)', price: 400000, category: 'Jarrohlik', description: 'Ultratovushli nozik suyak jarrohligi', is_active: true },
  { id: 'extraction', name: 'Atravmatik tish olish', price: 250000, category: 'Jarrohlik', description: 'Implant uchun suyakni saqlagan holda tish olish', is_active: true },
  { id: 'explantation', name: 'Implantni olib tashlash', price: 500000, category: 'Jarrohlik', description: 'Muvaffaqiyatsiz implantni olib tashlash', is_active: true }, // i18n-allow: seed catalog value

  // 4. Suyak & Regeneratsiya
  { id: 'bone_graft', name: 'Sun\'iy suyak ekish (Bone graft)', price: 1200000, category: 'Regeneratsiya', description: 'Osteoplastik material (0.5g - 1g)', is_active: true },
  { id: 'membrane', name: 'Membrana qo\'yish (Kollagen)', price: 800000, category: 'Regeneratsiya', description: 'Resorblanuvchi himoya membranasi', is_active: true }, // i18n-allow: seed catalog value
  { id: 'prf', name: 'PRF / A-PRF (Plazmolifting)', price: 300000, category: 'Regeneratsiya', description: 'Bemor qonidan olingan o\'sish omillari membranasi', is_active: true }, // i18n-allow: seed catalog value
  { id: 'nkr', name: 'NKR qo\'yish (GBR)', price: 1000000, category: 'Regeneratsiya', description: 'Yo\'naltirilgan suyak regeneratsiyasi', is_active: true }, // i18n-allow: seed catalog value
  { id: 'sst', name: 'SST ko\'chirish (Soft Tissue Graft)', price: 800000, category: 'Regeneratsiya', description: 'Yumshoq to\'qima autotransplantatsiyasi', is_active: true }, // i18n-allow: seed catalog value
  { id: 'gingivoplasty', name: 'Gingivoplastika', price: 400000, category: 'Regeneratsiya', description: 'Milya konturini to\'g\'rilash va plastikasi', is_active: true } // i18n-allow: seed catalog value
];

const QUICK_PRICES = [100000, 200000, 300000, 500000, 800000, 1000000, 1200000, 1500000, 1800000, 2000000, 2500000, 3000000];

/**
 * Fetch or auto-seed extra services catalog for the current clinic only.
 */
export async function getOrSeedExtraServices() {
  try {
    return getOrSeedExtraServiceCatalog({ defaults: DEFAULT_EXTRA_SERVICES });
  } catch (e) {
    console.error('Error fetching extra services:', e);
    return DEFAULT_EXTRA_SERVICES;
  }
}

export default function ExtraServicesManagerModal({
  open,
  onClose,
  onServicesUpdated
}) {
  const { t } = useTranslation();
  const [services, setServices] = useState([]);
  const [customCategories, setCustomCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Barchasi'); // i18n-allow: stored catalog category id
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [saving, setSaving] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    price: 500000,
    category: 'Ortopediya', // i18n-allow: stored catalog category id
    description: '',
    is_active: true
  });

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getOrSeedExtraServices();
      const categories = listCustomExtraCategories({ services: list });
      setServices(list);
      setCustomCategories(categories);
      setFormData((prev) => ({
        ...prev,
        category: categories.some((name) => extraCategoryKey(name) === extraCategoryKey(prev.category))
          ? prev.category
          : defaultAssignableExtraCategory(categories),
      }));
    } catch (e) {
      console.error(e);
      toast.error(t('remaining.implants.extra.loadError'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      loadServices();
      setShowAddForm(false);
      setEditingService(null);
    }
  }, [open, loadServices]);

  const filteredServices = useMemo(() => {
    const clinicState = readClinicExtraCategoryState();
    return services.filter(s => {
      if (!isAllExtraCategory(selectedCategory) && !extraServiceMatchesCategory(s, selectedCategory, clinicState)) return false;
      if (search) {
        const q = search.toLowerCase();
        const nameMatch = (s.name || '').toLowerCase().includes(q);
        const descMatch = (s.description || '').toLowerCase().includes(q);
        const catMatch = (s.category || '').toLowerCase().includes(q)
          || extraCategoryLabel(s.category, t).toLowerCase().includes(q);
        if (!nameMatch && !descMatch && !catMatch) return false;
      }
      return true;
    });
  }, [services, selectedCategory, search, t]);

  const stats = useMemo(() => {
    const total = services.length;
    const active = services.filter(s => s.is_active !== false).length;
    const avgPrice = total > 0 ? Math.round(services.reduce((acc, curr) => acc + (Number(curr.price) || 0), 0) / total) : 0;
    return { total, active, avgPrice };
  }, [services]);

  const handleSaveService = async (e) => {
    e?.preventDefault();
    if (!formData.name?.trim()) {
      toast.warning(t('remaining.implants.extra.needName'));
      return;
    }
    const numPrice = Number(formData.price);
    if (isNaN(numPrice) || numPrice < 0) {
      toast.warning(t('remaining.implants.extra.needPrice'));
      return;
    }
    if (!formData.category || formData.category === ADD_EXTRA_CATEGORY_VALUE) {
      toast.warning(t('remaining.implants.extra.categoryNeedName'));
      return;
    }

    setSaving(true);
    try {
      let updatedList = [];
      if (editingService) {
        // Update existing service
        updatedList = services.map(s => s.id === editingService.id ? {
          ...s,
          name: formData.name.trim(),
          price: numPrice,
          category: formData.category || defaultAssignableExtraCategory(customCategories),
          description: formData.description?.trim() || '',
          is_active: formData.is_active !== false
        } : s);
        toast.success(t('remaining.implants.extra.priceUpdated', { name: formData.name }));
      } else {
        // Add new service
        const newSvc = {
          id: 'extra_' + Date.now(),
          name: formData.name.trim(),
          price: numPrice,
          category: formData.category || defaultAssignableExtraCategory(customCategories),
          description: formData.description?.trim() || '',
          is_active: true
        };
        updatedList = [newSvc, ...services];
        toast.success(t('remaining.implants.extra.added', { name: newSvc.name, price: numPrice.toLocaleString(), currency: t('common.currency') }));
      }

      writeExtraServiceCatalog(updatedList);
      setServices(updatedList);
      setCustomCategories(listCustomExtraCategories({ services: updatedList }));
      setShowAddForm(false);
      setEditingService(null);
      setFormData({ name: '', price: 500000, category: defaultAssignableExtraCategory(customCategories), description: '', is_active: true });
      onServicesUpdated?.(updatedList);
    } catch (err) {
      console.error(err);
      toast.error(t('remaining.implants.extra.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteService = (service) => {
    if (!window.confirm(t('remaining.implants.extra.confirmDelete', { name: service.name }))) return;
    try {
      const updatedList = services.filter(s => s.id !== service.id);
      writeExtraServiceCatalog(updatedList);
      setServices(updatedList);
      setCustomCategories(listCustomExtraCategories({ services: updatedList }));
      toast.success(t('remaining.implants.extra.deleted', { name: service.name }));
      onServicesUpdated?.(updatedList);
    } catch (e) {
      console.error(e);
      toast.error(t('remaining.implants.extra.deleteError'));
    }
  };

  const startEdit = (svc) => {
    setEditingService(svc);
    setFormData({
      name: svc.name || '',
      price: Number(svc.price) || 0,
      category: svc.category || defaultAssignableExtraCategory(customCategories),
      description: svc.description || '',
      is_active: svc.is_active !== false
    });
    setShowAddForm(true);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent 
        className="w-[95vw] max-w-4xl max-h-[92vh] p-0 overflow-hidden rounded-[2rem] border-none shadow-2xl flex flex-col bg-white" 
      >
        {/* Header */}
        <DialogHeader className="shrink-0">
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-4 sm:px-6 py-4 flex items-center justify-between gap-2 text-white rounded-t-[2rem] min-w-0">
            <div className="flex min-w-0 items-center gap-3">
              <div className="w-10 h-10 shrink-0 rounded-2xl bg-indigo-600/30 border border-indigo-400/30 backdrop-blur-sm flex items-center justify-center shadow-xs">
                <Sparkles className="w-5 h-5 text-amber-300" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base font-black text-white uppercase tracking-tight flex min-w-0 items-center gap-2">
                  <span className="truncate">{t('remaining.implants.extra.catalogTitle')}</span>
                  <span className="text-[10px] font-black bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 px-2 py-0.5 rounded-full">
                    {t('remaining.implants.extra.serviceCount', { count: stats.total })}
                  </span>
                </DialogTitle>
                <DialogDescription className="text-[10px] font-bold text-slate-300 mt-0.5">
                  {t('remaining.implants.extra.catalogSubtitle')}
                </DialogDescription>
              </div>
            </div>
            
            <div className="flex shrink-0 items-center gap-2">
              <Button
                onClick={() => {
                  if (showAddForm && !editingService) {
                    setShowAddForm(false);
                  } else {
                    setEditingService(null);
                    setFormData({ name: '', price: 500000, category: defaultAssignableExtraCategory(customCategories), description: '', is_active: true });
                    setShowAddForm(true);
                  }
                }}
                className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl h-9 max-w-[9.5rem] px-2.5 sm:max-w-none sm:px-3.5 text-xs font-black gap-1.5 shadow-md shadow-indigo-500/20 active:scale-95 transition-all cursor-pointer"
              >
                {showAddForm && !editingService ? (
                  <>
                    <X className="w-4 h-4" />
                    <span>{t('common.close')}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span className="truncate">{t('remaining.implants.extra.addNew')}</span>
                  </>
                )}
              </Button>

              <button 
                onClick={onClose} 
                className="w-8 h-8 shrink-0 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center active:scale-90 transition-all border-none cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </DialogHeader>

        {/* Body Content */}
        <div className="flex-1 min-w-0 overflow-x-hidden overflow-y-auto p-5 space-y-4 text-xs no-scrollbar">

          {/* Quick KPI Cards */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3">
              <span className="text-[9.5px] font-black uppercase text-slate-400 block tracking-wider">{t('remaining.implants.extra.totalServices')}</span>
              <span className="text-base font-black font-mono text-slate-900 block my-0.5">{stats.total} {t('common.countUnit')}</span>
            </div>

            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3">
              <span className="text-[9.5px] font-black uppercase text-slate-400 block tracking-wider">{t('remaining.implants.extra.activeServices')}</span>
              <span className="text-base font-black font-mono text-emerald-700 block my-0.5">{stats.active} {t('common.countUnit')}</span>
            </div>

            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3">
              <span className="text-[9.5px] font-black uppercase text-slate-400 block tracking-wider">{t('remaining.implants.extra.avgPrice')}</span>
              <span className="text-base font-black font-mono text-indigo-700 block my-0.5">{stats.avgPrice.toLocaleString()} {t('common.currency')}</span>
            </div>
          </div>

          {/* ─── ADD / EDIT SERVICE FORM (Collapsible) ─── */}
          <AnimatePresence>
            {showAddForm && (
              <motion.form
                initial={{ opacity: 0, height: 0, scale: 0.98 }}
                animate={{ opacity: 1, height: 'auto', scale: 1 }}
                exit={{ opacity: 0, height: 0, scale: 0.98 }}
                onSubmit={handleSaveService}
                className="bg-gradient-to-br from-indigo-50/70 via-white to-purple-50/50 p-4 sm:p-5 rounded-2xl border-2 border-indigo-200 shadow-sm space-y-3.5 overflow-hidden"
              >
                <div className="flex items-center justify-between border-b border-indigo-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                      {editingService ? <Edit2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    </div>
                    <h3 className="font-black text-slate-900 text-xs sm:text-sm uppercase tracking-wide">
                      {editingService ? t('remaining.implants.extra.editNamed', { name: editingService.name }) : t('remaining.implants.extra.addAndPrice')}
                    </h3>
                  </div>
                  <button 
                    type="button" 
                    onClick={() => { setShowAddForm(false); setEditingService(null); }}
                    className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* 1. Xizmat Nomi */}
                  <div className="sm:col-span-2 space-y-1">
                    <Label className="text-[10px] font-black text-slate-700 uppercase tracking-wider block">
                      {t('remaining.implants.extra.serviceNameRequired')}
                    </Label>
                    <Input
                      placeholder={t('remaining.implants.extra.nameExample')}
                      value={formData.name}
                      onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
                      className="bg-white border-slate-200 focus:border-indigo-500 h-10 rounded-xl font-bold text-xs shadow-2xs"
                      autoFocus
                    />
                  </div>

                  {/* 2. Kategoriya */}
                  <ExtraServiceCategorySelect
                    value={formData.category}
                    customCategories={customCategories}
                    services={services}
                    onChange={(val) => setFormData(prev => ({ ...prev, category: val }))}
                    onCategoriesChanged={setCustomCategories}
                  />
                </div>

                {/* 3. Narx kiritish */}
                <div className="space-y-2 bg-white/80 p-3 rounded-xl border border-indigo-100">
                  <div className="flex items-center justify-between">
                    <Label className="text-[10px] font-black text-emerald-800 uppercase tracking-wider flex items-center gap-1">
                      <DollarSign className="w-3.5 h-3.5 text-emerald-600" /> {t('remaining.implants.extra.priceSom')}
                    </Label>
                    <span className="text-xs font-mono font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                      {(Number(formData.price) || 0).toLocaleString()} UZS
                    </span>
                  </div>

                  <div className="relative">
                    <Input
                      type="number"
                      step="10000"
                      value={formData.price}
                      onChange={e => setFormData(prev => ({ ...prev, price: e.target.value }))}
                      placeholder="1500000"
                      className="bg-white border-emerald-300 focus:border-emerald-500 h-10 rounded-xl font-mono font-black text-slate-900 text-sm pr-14 shadow-2xs"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-black text-emerald-700">
                      {t('remaining.implants.currencyUpper')}
                    </span>
                  </div>

                  {/* Quick Price Buttons */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    <span className="text-[9.5px] font-bold text-slate-400 mr-1">{t('remaining.implants.extra.quickPrices')}</span>
                    {QUICK_PRICES.map(amt => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, price: amt }))}
                        className={cn(
                          "px-2 py-0.5 rounded-lg text-[9.5px] font-mono font-bold border transition-all cursor-pointer",
                          Number(formData.price) === amt 
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs scale-105" 
                            : "bg-white text-slate-600 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50"
                        )}
                      >
                        {amt >= 1000000 ? `${amt / 1000000} mln` : `${amt / 1000}k`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4. Tavsif & Saqlash */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
                  <div className="flex-1">
                    <Input
                      placeholder={t('remaining.implants.extra.descPlaceholder')}
                      value={formData.description}
                      onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
                      className="bg-white border-slate-200 h-9.5 rounded-xl font-semibold text-xs text-slate-700"
                    />
                  </div>

                  <div className="flex items-center gap-2 justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => { setShowAddForm(false); setEditingService(null); }}
                      className="h-9.5 rounded-xl font-bold text-xs"
                    >
                      {t('common.cancel')}
                    </Button>
                    <Button
                      type="submit"
                      disabled={saving}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white h-9.5 px-5 rounded-xl font-black text-xs shadow-md shadow-indigo-500/20 cursor-pointer"
                    >
                      {saving ? t('common.saving') : editingService ? t('remaining.implants.extra.saveChanges') : t('remaining.implants.extra.savePlus')}
                    </Button>
                  </div>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Search & Category Filter Bar */}
          <div className="flex min-w-0 max-w-full flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-slate-50 p-2.5 rounded-2xl border border-slate-200/80">
            {/* Search */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder={t('remaining.implants.extra.searchPlaceholder')}
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full h-9 pl-9 pr-8 bg-white rounded-xl border border-slate-200 focus:border-indigo-500 font-semibold text-xs outline-none"
              />
              {search && (
                <button 
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Categories */}
            <ExtraServiceCategoryFilters
              selectedCategory={selectedCategory}
              customCategories={customCategories}
              services={services}
              onSelect={setSelectedCategory}
              onCatalogChanged={(result) => {
                setServices(result.services);
                setCustomCategories(result.categories || listCustomExtraCategories({ services: result.services }));
                onServicesUpdated?.(result.services);
              }}
            />
          </div>

          {/* ─── SERVICES LIST / DATA GRID ─── */}
          <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
            <div className="max-w-full min-w-0 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/80 border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase tracking-wider">
                    <th className="w-12 py-3 px-3 text-center border-r border-slate-200">№</th>
                    <th className="py-3 px-3.5 border-r border-slate-200 min-w-[200px]">{t('remaining.implants.extra.serviceNamePlain')}</th>
                    <th className="w-32 py-3 px-3 text-center border-r border-slate-200">{t('remaining.implants.extra.categoryShort')}</th>
                    <th className="w-44 py-3 px-3.5 text-right border-r border-slate-200 bg-emerald-50/40 text-emerald-900">
                      {t('remaining.implants.extra.priceHeader')}
                    </th>
                    <th className="py-3 px-3 border-r border-slate-200 min-w-[180px]">{t('remaining.implants.extra.description')}</th>
                    <th className="w-28 py-3 px-3 text-center">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 text-xs font-semibold">
                  {filteredServices.length > 0 ? (
                    filteredServices.map((svc, idx) => {
                      const numPrice = Number(svc.price) || 0;
                      return (
                        <tr 
                          key={svc.id} 
                          className={`hover:bg-indigo-50/30 transition-colors ${idx % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'}`}
                        >
                          <td className="text-center font-mono font-bold text-slate-400 py-2.5 px-3 border-r border-slate-200/70">
                            {idx + 1}
                          </td>

                          {/* Service Name */}
                          <td className="py-2.5 px-3.5 border-r border-slate-200/70">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                              <span className="font-black text-slate-900 text-xs">
                                {svc.name}
                              </span>
                            </div>
                          </td>

                          {/* Category */}
                          <td className="py-2.5 px-3 text-center border-r border-slate-200/70">
                            <span className={cn(
                              "px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border",
                              extraCategoryKey(svc.category) === extraCategoryKey('Ortopediya') ? "bg-indigo-50 text-indigo-700 border-indigo-200" :
                              extraCategoryKey(svc.category) === extraCategoryKey('Komponent') ? "bg-purple-50 text-purple-700 border-purple-200" :
                              extraCategoryKey(svc.category) === extraCategoryKey('Jarrohlik') ? "bg-sky-50 text-sky-700 border-sky-200" :
                              extraCategoryKey(svc.category) === extraCategoryKey('Regeneratsiya') ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                              "bg-slate-100 text-slate-700 border-slate-200"
                            )}>
                              {extraCategoryLabel(svc.category || 'Ortopediya', t)}
                            </span>
                          </td>

                          {/* Price */}
                          <td className="py-2.5 px-3.5 text-right font-mono font-black text-emerald-700 border-r border-slate-200/70 bg-emerald-50/20 text-xs sm:text-sm">
                            {numPrice.toLocaleString()} <span className="text-[10px] font-bold text-emerald-600/80 uppercase">{t('remaining.implants.currencyUpper')}</span>
                          </td>

                          {/* Description */}
                          <td className="py-2.5 px-3 text-slate-500 border-r border-slate-200/70 text-[11px] truncate max-w-[220px]">
                            {svc.description || '—'}
                          </td>

                          {/* Actions */}
                          <td className="py-2.5 px-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEdit(svc)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-all cursor-pointer"
                                title={t('remaining.implants.extra.editPrice')}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteService(svc)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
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
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center gap-2">
                          <Layers className="w-8 h-8 text-slate-300" />
                          <p className="text-xs font-bold">{t('remaining.implants.extra.noneFound')}</p>
                          <Button 
                            size="sm" 
                            onClick={() => {
                              setShowAddForm(true);
                              setEditingService(null);
                              setFormData({ name: '', price: 500000, category: defaultAssignableExtraCategory(customCategories), description: '', is_active: true });
                            }}
                            className="bg-indigo-600 text-white rounded-xl text-xs font-black h-8 mt-1 cursor-pointer gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            {t('remaining.implants.extra.addNew')}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      </DialogContent>
    </Dialog>
  );
}
