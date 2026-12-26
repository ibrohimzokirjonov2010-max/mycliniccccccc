import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useRestorableState } from '@/hooks/useRestorableState';
import { normalizeCategoryInput, normalizeCategoryName } from '@/lib/planDraft';
import { displayServiceName } from '@/lib/serviceLabel';
import { 
  Plus, Search, Stethoscope, Edit2, Trash2, Clock, 
  Activity, Scissors, Layers, Baby, Syringe, 
  Sparkles, Filter, TrendingUp, DollarSign, ListFilter,
  BarChart3, Settings2, CheckCircle2, ChevronRight, Pencil, Check,
  Eye, ArrowUp, ArrowDown, ArrowUpDown, X
} from 'lucide-react';
import { cn, cn as classNames, formatCurrency } from '@/lib/utils';
import { clampMoney, formatMoneyDigits, formatMoneyInput } from '@/lib/currencyLabel';
import { base44, DEFAULT_SERVICES_DATA } from '@/api/base44Client';
import { ensureJawCatalog } from '@/lib/jawServices';
import { isSeedableService } from '@/lib/serviceSeed';
import { serviceCategoryList } from '@/lib/clinicFinance';
import { useTranslation } from '@/i18n/LanguageContext';
import { HeaderAction } from '@/components/layout/PageHeader';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle
} from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Reorder } from 'framer-motion';
import {
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  sortableKeyboardCoordinates,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const DEFAULT_CATEGORIES = [
  'TERAPIYA (ENDO + PLOMBA)',
  'RESTAVRATSIYA',
  'ORTOPEDIYA',
  'XIRURGIYA',
  'ORTODONTIYA',
  'GIGIENA VA PROFILAKTIKA',
  'ESTETIK STOMATOLOGIYA', // i18n-allow: stored category id
  'BOLALAR STOMATOLOGIYASI', // i18n-allow: stored category id
  'IMPLANTATSIYA',
  'ENDODONTIYA'
];

const CATEGORY_MAP = {
  'TERAPIYA (ENDO + PLOMBA)': { icon: Activity, color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-100' },
  'TERAPIYA( ENDO +PLOMBA)': { icon: Activity, color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-100' },
  'RESTAVRATSIYA': { icon: Sparkles, color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-100' },
  'XIRURGIYA': { icon: Scissors, color: 'text-rose-600', bg: 'bg-rose-50', border: 'border-rose-100' },
  'ORTOPEDIYA': { icon: Layers, color: 'text-violet-600', bg: 'bg-violet-50', border: 'border-violet-100' },
  'ORTODONTIYA': { icon: TrendingUp, color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-100' },
  'GIGIENA VA PROFILAKTIKA': { icon: Sparkles, color: 'text-cyan-600', bg: 'bg-cyan-50', border: 'border-cyan-100' },
  'ESTETIK STOMATOLOGIYA': { icon: Sparkles, color: 'text-pink-600', bg: 'bg-pink-50', border: 'border-pink-100' }, // i18n-allow: stored category id
  'BOLALAR STOMATOLOGIYASI': { icon: Baby, color: 'text-orange-600', bg: 'bg-orange-50', border: 'border-orange-100' }, // i18n-allow: stored category id
  'IMPLANTATSIYA': { icon: Syringe, color: 'text-indigo-600', bg: 'bg-indigo-50', border: 'border-indigo-100' },
  'ENDODONTIYA': { icon: Activity, color: 'text-teal-600', bg: 'bg-teal-50', border: 'border-teal-100' }
};

export const normalizeCategory = (cat) => {
  if (!cat) return 'TERAPIYA (ENDO + PLOMBA)';
  const cleaned = String(cat).trim();
  const upper = cleaned.toUpperCase().replace(/\s+/g, ' ');
  
  if (
    upper.includes('TERAPIYA') || 
    upper.includes('THERAPY') || 
    (upper.includes('ENDO') && upper.includes('PLOMBA')) ||
    upper.includes('PLOMBA') ||
    upper.includes('KARIES')
  ) {
    return 'TERAPIYA (ENDO + PLOMBA)';
  }
  if (upper.includes('RESTAVRATSIYA') || upper.includes('RESTORATION')) {
    return 'RESTAVRATSIYA';
  }
  if (upper.includes('ORTOPEDIYA') || upper.includes('PROTHETIC') || upper.includes('PROTEZ') || upper.includes('KARONKA') || upper.includes('KORONKA')) {
    return 'ORTOPEDIYA';
  }
  if (upper.includes('XIRURGIYA') || upper.includes('SURGERY') || upper.includes('JARROHLIK') || upper.includes('TISH OLISH')) {
    return 'XIRURGIYA';
  }
  if (upper.includes('ORTODONTIYA') || upper.includes('ORTHODONTIC') || upper.includes('BREKET')) {
    return 'ORTODONTIYA';
  }
  if (upper.includes('GIGIENA') || upper.includes('GIGIYENA') || upper.includes('PROFILAKTIKA') || upper.includes('HYGIENE') || upper.includes('AIRFLOW') || upper.includes('TOZALASH')) {
    return 'GIGIENA VA PROFILAKTIKA';
  }
  if (upper.includes('ESTETIK') || upper.includes('ESTHETIC') || upper.includes('VINIYR') || upper.includes('VINIR') || upper.includes('OQARTIRISH')) {
    return 'ESTETIK STOMATOLOGIYA'; // i18n-allow: stored category id
  }
  if (upper.includes('BOLALAR') || upper.includes('CHILD') || upper.includes('PEDIA')) {
    return 'BOLALAR STOMATOLOGIYASI'; // i18n-allow: stored category id
  }
  if (upper.includes('IMPLANT')) {
    return 'IMPLANTATSIYA';
  }
  if (upper === 'ENDODONTIYA' || upper === 'ENDODONTICS') {
    return 'ENDODONTIYA';
  }
  
  return cleaned;
};

export const autoCategorize = (name, currentCat = '') => {
  if (currentCat) return normalizeCategory(currentCat);
  const n = (name || '').toLowerCase();
  if (n.includes('implant')) return 'IMPLANTATSIYA';
  if (n.includes('bolalar') || n.includes('child') || n.includes('pediatr')) return 'BOLALAR STOMATOLOGIYASI'; // i18n-allow: stored category id
  if (n.includes('gigiyena') || n.includes('gigiena') || n.includes('profilaktika') || n.includes('toshlarni') || n.includes('skaler') || n.includes('airflow') || n.includes('tozalash')) return 'GIGIENA VA PROFILAKTIKA'; // i18n-allow: stored category keyword
  if (n.includes('vinir') || n.includes('viniyr') || n.includes('oqartirish') || n.includes('bleaching') || n.includes('estetik')) return 'ESTETIK STOMATOLOGIYA'; // i18n-allow: stored category id
  if (n.includes('restavratsiya')) return 'RESTAVRATSIYA';
  if (n.includes('olish') || n.includes('sug\'urish') || n.includes('xirurg') || n.includes('anesteziya') || n.includes('jarrohlik')) return 'XIRURGIYA'; // i18n-allow: stored category keyword
  if (n.includes('karonka') || n.includes('koronka') || n.includes('protez') || n.includes('sirkoniy') || n.includes('ko\'prik') || n.includes('e-max')) return 'ORTOPEDIYA'; // i18n-allow: stored category keyword
  if (n.includes('breket') || n.includes('reteyner') || n.includes('plastinka') || n.includes('ortodont')) return 'ORTODONTIYA';
  if (n.includes('endo') || n.includes('kanal') || n.includes('pulpotomiya')) return 'TERAPIYA (ENDO + PLOMBA)';
  if (n.includes('plomba') || n.includes('karies') || n.includes('terapiya') || n.includes('shtif') || n.includes('rvg') || n.includes('rentgen')) return 'TERAPIYA (ENDO + PLOMBA)';
  return 'TERAPIYA (ENDO + PLOMBA)';
};

export const getServiceCategory = (s) => {
  if (!s) return 'TERAPIYA (ENDO + PLOMBA)';
  if (s.category) return normalizeCategory(s.category);
  return autoCategorize(s.name);
};

const getCategoryStyle = (cat) => {
  const norm = normalizeCategory(cat);
  return CATEGORY_MAP[norm] || CATEGORY_MAP[cat] || CATEGORY_MAP['TERAPIYA (ENDO + PLOMBA)'] || { icon: Activity, color: 'text-purple-600', bg: 'bg-purple-50', border: 'border-purple-100' };
};

const displayCategoryLabel = (cat, t) => {
  const raw = String(cat || '').trim();
  if (!raw) return '';
  const candidates = [raw, normalizeCategory(raw)];
  for (const candidate of candidates) {
    const key = `services.categories.${candidate}`;
    const label = t(key);
    if (label && label !== key) return label;
  }
  return raw;
};

// ─── Tish tugmasi ─────────────────────────────────────────────────────────────
function ToothButton({ num, selected, onClick }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      title={t('toothChart.toothN', { n: num })}
      className={classNames(
        "w-6.5 h-7.5 sm:w-7 sm:h-8 rounded-md text-[10px] font-bold transition-all border flex flex-col items-center justify-center cursor-pointer select-none active:scale-95",
        selected
          ? "bg-[#1499AD] border-[#1499AD] text-white shadow-xs scale-105 z-10"
          : "bg-white border-slate-200 text-slate-700 hover:border-[#1499AD]/60 hover:text-[#1499AD] hover:bg-[#1499AD]/5"
      )}
    >
      <span className="leading-none">{num}</span>
    </button>
  );
}

// ─── Xizmat kartochkasi kontent ───────────────────────────────────────────────
function ServiceCardContent({ service: s, isOverlay = false, onEdit, onDelete, onView }) {
  const { t } = useTranslation();
  return (
    <div
      className={classNames(
        "group relative bg-white rounded-2xl border p-4 shadow-sm overflow-hidden select-none w-full h-full",
        isOverlay
          ? "border-[#1499AD]/60 shadow-2xl rotate-1 scale-[1.04] cursor-grabbing ring-2 ring-[#1499AD]/30"
          : "border-slate-100"
      )}
      onClick={() => !isOverlay && onView?.()}
    >
      {/* Drag belgisi — overlay da ko'rinmaydi */}
      {!isOverlay && (
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 flex gap-[3px] opacity-0 group-hover:opacity-30 transition-opacity pointer-events-none">
          {[0,1,2,3,4,5].map(i => <div key={i} className="w-1 h-1 rounded-full bg-slate-500" />)}
        </div>
      )}

      {/* Edit / Delete tugmalari — SortableServiceCard da boshqariladi */}

      <div className="space-y-5 relative z-10 mt-2">
        <div>
          <h3 className={classNames("text-lg font-bold leading-tight line-clamp-2",
            isOverlay ? "text-[#1499AD]" : "text-slate-900 group-hover:text-[#1499AD] transition-colors"
          )}>{s.name}</h3>
          <p className="text-slate-400 text-[10px] font-medium mt-1 uppercase tracking-tight">{displayCategoryLabel(s.category, t)}</p>
        </div>
        <div className="pt-4 border-t border-slate-50 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t('services.price')}</p>
            <p className="text-xl font-bold text-slate-900 tracking-tight">
              {formatMoneyDigits(s.price)}
              <span className="text-[10px] font-bold text-slate-300 ml-1">{t('common.currency')}</span>
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400 bg-slate-50 px-2 py-0.5 rounded-full">
              <Clock className="w-3 h-3" />{s.duration} {t('services.minutesShort')}
            </div>
            <Badge className={s.is_active !== false
              ? 'bg-emerald-50 text-emerald-600 border-none text-[9px] px-2 py-0'
              : 'bg-slate-100 text-slate-400 border-none text-[9px] px-2 py-0'}>
              {s.is_active !== false ? t('services.active') : t('services.inactive')}
            </Badge>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Sortable wrapper ─────────────────────────────────────────────────────────
function SortableServiceCard({ service, onView, onEdit, onDelete, isDragging, isReorderMode }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isSorting,
  } = useSortable({ id: service.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition,
    opacity: isDragging ? 0.85 : 1,
    touchAction: 'none',
    zIndex: isDragging ? 50 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={classNames(
        "group relative rounded-[32px]",
        isReorderMode
          ? "ring-2 ring-emerald-400/60 ring-offset-2 cursor-grab active:cursor-grabbing shadow-lg shadow-emerald-100"
          : "hover:shadow-xl hover:-translate-y-1 cursor-pointer transition-all duration-350 ease-out",
        isDragging && "shadow-2xl scale-[1.03] ring-2 ring-[#1499AD]/40 border-[#1499AD]/60 cursor-grabbing pointer-events-none"
      )}
    >
      {/* Drag overlay — faqat reorder rejimida */}
      {isReorderMode && (
        <div
          {...attributes}
          {...listeners}
          className="absolute inset-0 rounded-[32px] z-10 cursor-grab active:cursor-grabbing"
        />
      )}

      {/* Reorder rejim ko'rsatkichi */}
      {isReorderMode && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 flex gap-[3px] pointer-events-none">
          {[0,1,2,3,4,5].map(i => <div key={i} className="w-1.5 h-1.5 rounded-full bg-emerald-400" />)}
        </div>
      )}

      {/* Kartochka kontent */}
      <div onClick={() => !isReorderMode && !isSorting && onView?.()}>
        <ServiceCardContent service={service} isOverlay={false} />
      </div>

      {/* Edit/Delete — reorder rejimida ko'rinmaydi */}
      {!isReorderMode && (
        <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-20">
          <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:bg-slate-100"
            onPointerDown={e => e.stopPropagation()}
            onClick={e => { e.stopPropagation(); onEdit?.(); }}>
            <Edit2 className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-400 hover:bg-rose-50"
            onPointerDown={e => e.stopPropagation()}
            onClick={e => { e.stopPropagation(); onDelete?.(); }}>
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}

export default function Services() {
  const { t } = useTranslation();
  const [services, setServices] = useState([]);
  const [dbCategories, setDbCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useRestorableState('selectedCategory', 'all');
  
  const [modalOpen, setModalOpen] = useState(false);
  const [editService, setEditService] = useState(null);
  const [viewService, setViewService] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  
  const [catEditOpen, setCatEditOpen] = useState(false);
  const [catToDelete, setCatToDelete] = useState(null);
  const [renamingCat, setRenamingCat] = useState({ old: '', new: '' });
  
  const [saving, setSaving] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [categoryOrder, setCategoryOrder] = useState([]);
  const [newCatModalOpen, setNewCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [isReordering, setIsReordering] = useState(false);
  // Har bir kategoriya uchun alohida reorder rejimi
  const [reorderingCat, setReorderingCat] = useState(null); // null = hech biri, catName = shu kategoriya reorder rejimida


  const [form, setForm] = useState({ 
    name: '', category: 'TERAPIYA (ENDO + PLOMBA)', price: '', duration: '30', is_active: true, requires_tooth: false, description: '', tooth_numbers: []
  });

  const [sortField, setSortField] = useRestorableState('sortField', 'name');
  const [sortOrder, setSortOrder] = useRestorableState('sortOrder', 'asc');

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const handleToggleActive = async (service) => {
    try {
      const updatedStatus = service.is_active === false ? true : false;
      await base44.entities.Service.update(service.id, { is_active: updatedStatus });
      setServices(prev => prev.map(s => s.id === service.id ? { ...s, is_active: updatedStatus } : s));
    } catch (err) {
      console.error('Failed to toggle service status:', err);
    }
  };

  const sortItems = useCallback((items) => {
    const list = [...items];
    list.sort((a, b) => {
      let valA, valB;
      if (sortField === 'price') {
        valA = Number(a.price) || 0;
        valB = Number(b.price) || 0;
        return sortOrder === 'asc' ? valA - valB : valB - valA;
      } else if (sortField === 'duration') {
        valA = Number(a.duration) || 0;
        valB = Number(b.duration) || 0;
        return sortOrder === 'asc' ? valA - valB : valB - valA;
      } else if (sortField === 'category') {
        valA = (a.category || autoCategorize(a.name) || '').toLowerCase();
        valB = (b.category || autoCategorize(b.name) || '').toLowerCase();
        return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      } else if (sortField === 'status') {
        valA = a.is_active !== false ? 1 : 0;
        valB = b.is_active !== false ? 1 : 0;
        return sortOrder === 'asc' ? valB - valA : valA - valB;
      } else {
        // 'name' default
        valA = (a.name || '').toLowerCase();
        valB = (b.name || '').toLowerCase();
        return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
    });
    return list;
  }, [sortField, sortOrder]);

  // Xizmatlar tartibi har bir kategoriya uchun localStorage da saqlanadi
  const [serviceOrders, setServiceOrders] = useState({});

  // serviceOrders ni localStorage dan yuklash
  useEffect(() => {
    try {
      const saved = localStorage.getItem('service_item_order');
      if (saved) setServiceOrders(JSON.parse(saved));
    } catch (e) { /* ignore */ }
  }, []);

  const handleServiceReorder = (catName, newItems) => {
    setServiceOrders(prev => {
      const updated = { ...prev, [catName]: newItems.map(s => s.id) };
      localStorage.setItem('service_item_order', JSON.stringify(updated));
      return updated;
    });
  };

  // Active drag item (overlay uchun)
  const [activeDragItem, setActiveDragItem] = useState(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragStart = useCallback((event, items) => {
    const { active } = event;
    // grouped dan emas, to'g'ridan-to'g'ri items dan olamiz
    const item = items.find(s => s.id === active.id);
    setActiveDragItem(item || null);
  }, []);

  const handleDragEnd = useCallback((event, catName, items) => {
    const { active, over } = event;
    setActiveDragItem(null);
    if (!over || active.id === over.id) return;
    const oldIndex = items.findIndex(s => s.id === active.id);
    const newIndex = items.findIndex(s => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const newItems = arrayMove(items, oldIndex, newIndex);
    handleServiceReorder(catName, newItems);
  }, [handleServiceReorder]);


  const loadData = async () => {
    try {
      setLoading(true);
      const [svcData, catData] = await Promise.all([
        base44.entities.Service.list('name', 500),
        base44.entities.ServiceCategory.list('name', 100)
      ]);

      let rawList = (svcData || []).map(s => ({
        ...s,
        category: getServiceCategory(s)
      }));
      setServices(rawList);
      setDbCategories(catData || []);
      setLoading(false);

      // Check if TERAPIYA or other categories are missing or if total list is low
      const therapyCount = rawList.filter(s => normalizeCategory(getServiceCategory(s)) === 'TERAPIYA (ENDO + PLOMBA)').length;
      if (therapyCount === 0 || rawList.length < 5) {
        for (const defaultSvc of DEFAULT_SERVICES_DATA) {
          if (!isSeedableService(defaultSvc)) continue;
          const alreadyExists = rawList.some(s => s.name?.toLowerCase().trim() === defaultSvc.name?.toLowerCase().trim());
          if (!alreadyExists) {
            try {
              const created = await base44.entities.Service.create({
                ...defaultSvc,
                category: normalizeCategory(defaultSvc.category)
              });
              rawList.push({
                ...created,
                category: getServiceCategory(created)
              });
            } catch (err) {
              console.error('Auto seed service failed:', err);
            }
          }
        }
      }

      try {
        const createdJaws = await ensureJawCatalog(base44.entities.Service, rawList);
        createdJaws.forEach((row) => {
          if (row?.name) rawList.push({ ...row, category: row.category });
        });
      } catch (err) {
        console.error('Jaw catalog seed failed:', err);
      }

      // De-duplicate services by name only (case-insensitive, trimmed)
      const seen = new Map();
      rawList.forEach(s => {
        const key = s.name?.toLowerCase().trim();
        if (!key) return;
        if (!seen.has(key)) {
          seen.set(key, s);
        } else {
          const existing = seen.get(key);
          if (!existing.category && s.category) {
            seen.set(key, s);
          }
        }
      });
      setServices(Array.from(seen.values()));
      setDbCategories(catData || []);
    } catch (error) {
      console.error('Failed to load services data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    const savedOrder = localStorage.getItem('service_category_order');
    let order = [];
    if (savedOrder) {
      try {
        order = JSON.parse(savedOrder);
      } catch (e) {
        order = [...DEFAULT_CATEGORIES];
      }
    } else {
      order = [...DEFAULT_CATEGORIES];
    }
    const named = (value) => {
      const raw = String(value || '').trim();
      if (!raw) return '';
      return normalizeCategory(raw);
    };
    setCategoryOrder(serviceCategoryList({
      order,
      defaults: DEFAULT_CATEGORIES,
      dbCategories,
      services: (services || []).map((service) => ({ ...service, category: getServiceCategory(service) })),
      normalize: named,
    }));
  }, [dbCategories, services]);

  const handleReorder = (newOrder) => {
    setCategoryOrder(newOrder);
    localStorage.setItem('service_category_order', JSON.stringify(newOrder));
  };

  useEffect(() => {
    if (editService) {
      setForm({ 
        name: editService.name || '', category: getServiceCategory(editService), 
        price: editService.price || '', duration: editService.duration || '30', 
        is_active: editService.is_active !== false, requires_tooth: editService.requires_tooth || false,
        description: editService.description || '',
        tooth_numbers: editService.tooth_numbers || []
      });
    } else if (!modalOpen) {
      setForm({ name: '', category: categoryOrder[0] || 'TERAPIYA (ENDO + PLOMBA)', price: '', duration: '30', is_active: true, requires_tooth: false, description: '', tooth_numbers: [] });
    }
  }, [editService, modalOpen, categoryOrder]);

  const filtered = useMemo(() => {
    return services.filter(s => {
      const sCat = getServiceCategory(s);
      const q = search.toLowerCase();
      const matchesSearch = s.name?.toLowerCase().includes(q) || 
                           sCat?.toLowerCase().includes(q) ||
                           displayCategoryLabel(sCat, t).toLowerCase().includes(q);
      if (selectedCategory === 'all') return matchesSearch;
      return matchesSearch && normalizeCategory(sCat) === normalizeCategory(selectedCategory);
    });
  }, [services, search, selectedCategory, t]);

  const grouped = useMemo(() => {
    const groups = {};
    filtered.forEach(s => {
      const cat = getServiceCategory(s);
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(s);
    });
    // Har bir kategoriyadagi xizmatlarni serviceOrders tartibiga qarab sort qilamiz
    const entries = Object.entries(groups).map(([catName, items]) => {
      const order = serviceOrders[catName];
      if (order && order.length) {
        const sorted = [...items].sort((a, b) => {
          const ai = order.indexOf(a.id);
          const bi = order.indexOf(b.id);
          if (ai === -1 && bi === -1) return 0;
          if (ai === -1) return 1;
          if (bi === -1) return -1;
          return ai - bi;
        });
        return [catName, sorted];
      }
      return [catName, items];
    });
    // Kategoriyalarni categoryOrder tartibida saralash
    return entries.sort(([a], [b]) => {
      const ai = categoryOrder.indexOf(normalizeCategory(a));
      const bi = categoryOrder.indexOf(normalizeCategory(b));
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [filtered, serviceOrders, categoryOrder]);


  const stats = useMemo(() => {
    return {
      total: services.length,
      active: services.filter(s => s.is_active !== false).length,
      avgPrice: services.length > 0 ? services.reduce((sum, s) => sum + (Number(s.price) || 0), 0) / services.length : 0,
      categories: categoryOrder.length
    };
  }, [services, categoryOrder]);

  const handleSaveService = async () => {
    if (!form.name || !form.price) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        category: normalizeCategory(form.category)
      };
      if (editService) {
        await base44.entities.Service.update(editService.id, payload);
      } else {
        await base44.entities.Service.create(payload);
      }
      setModalOpen(false);
      setEditService(null);
      loadData();
    } catch (e) { console.error(e); } finally { setSaving(false); }
  };

  const handleDeleteService = async () => {
    if (!deleteId) return;
    try {
      await base44.entities.Service.delete(deleteId);
      setDeleteId(null);
      loadData();
    } catch (e) {
      console.error('Failed to delete service:', e);
      setDeleteId(null);
    }
  };


  const loadTemplates = async () => {
    setLoadingTemplates(true);
    try {
      const missingServices = DEFAULT_SERVICES_DATA.filter(svc =>
        isSeedableService(svc) && !services.find(s => s.name?.toLowerCase().trim() === svc.name?.toLowerCase().trim())
      );
      if (missingServices.length > 0) {
        await Promise.all(missingServices.map(svc => base44.entities.Service.create({
          ...svc,
          category: normalizeCategory(svc.category)
        }, { silent: true })));
      }
      toast.success(t('services.templatesLoaded'));
    } catch (e) { 
      console.error(e); 
      toast.error(t('services.templatesLoadError'));
    } finally { 
      setLoadingTemplates(false); 
      loadData(); 
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Top Banner Header */}
      <div className="flex min-w-0 flex-row items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="bg-[#1499AD]/10 text-[#1499AD] border-[#1499AD]/30 font-black px-2.5 py-0.5 uppercase tracking-widest text-[9.5px]">
              {t('services.headerBadge')}
            </Badge>
          </div>
          <h1 className="truncate text-2xl font-black tracking-tight text-slate-900">
            {t('services.title')}
          </h1>
          <p className="truncate text-xs font-medium text-slate-500">
            {t('services.subtitle')}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button 
            variant="outline" 
            onClick={loadTemplates} 
            disabled={loadingTemplates} 
            className="h-9 px-3 rounded-xl border-slate-200/90 hover:border-[#1499AD]/40 hover:bg-[#1499AD]/5 font-bold active:scale-95 transition-all text-xs text-slate-700 gap-2 shadow-2xs"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#1499AD]" />
            <span className="max-[359px]:sr-only">{loadingTemplates ? t('services.loadingTemplates') : t('services.loadTemplates')}</span>
          </Button>
          <HeaderAction
            onClick={() => { 
              setEditService(null); 
              setForm(f => ({ ...f, category: selectedCategory === 'all' ? (categoryOrder[0] || 'TERAPIYA (ENDO + PLOMBA)') : selectedCategory }));
              setModalOpen(true); 
            }}
            ariaLabel={t('services.newService')}
          />
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { 
            label: t('services.stats.total'), 
            value: t('services.countItems', { count: stats.total }), 
            sub: t('services.stats.totalSub'),
            icon: ListFilter, 
            color: 'text-blue-600', 
            bg: 'bg-blue-50/80', 
            border: 'border-blue-100',
            cardBg: 'hover:border-blue-300/80' 
          },
          { 
            label: t('services.stats.active'), 
            value: t('services.countItems', { count: stats.active }), 
            sub: t('services.countInactive', { count: stats.total - stats.active }),
            icon: CheckCircle2, 
            color: 'text-emerald-600', 
            bg: 'bg-emerald-50/80', 
            border: 'border-emerald-100',
            cardBg: 'hover:border-emerald-300/80' 
          },
          { 
            label: t('services.stats.avgPrice'), 
            value: `${formatCurrency((Math.round(stats.avgPrice / 1000) * 1000))}`, 
            sub: t('services.stats.avgPriceSub'),
            icon: DollarSign, 
            color: 'text-amber-600', 
            bg: 'bg-amber-50/80', 
            border: 'border-amber-100',
            cardBg: 'hover:border-amber-300/80' 
          },
          { 
            label: t('services.stats.categories'), 
            value: t('services.countCategories', { count: categoryOrder.length }), 
            sub: t('services.stats.categoriesSub'),
            icon: BarChart3, 
            color: 'text-purple-600', 
            bg: 'bg-purple-50/80', 
            border: 'border-purple-100',
            cardBg: 'hover:border-purple-300/80' 
          },
        ].map((stat, i) => (
          <div 
            key={i} 
            className={`bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3.5 group hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 ${stat.cardBg}`}
          >
            <div className={`w-11 h-11 rounded-xl ${stat.bg} ${stat.color} border ${stat.border} flex items-center justify-center group-hover:scale-110 transition-transform flex-shrink-0 shadow-2xs`}>
              <stat.icon className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest leading-none mb-1">
                {stat.label}
              </p>
              <p className="text-base sm:text-lg font-black text-slate-900 tracking-tight truncate font-mono">
                {loading ? <span className="inline-block h-5 w-16 rounded bg-slate-200 animate-pulse" /> : stat.value}
              </p>
              <p className="text-[10px] font-medium text-slate-400 truncate mt-0.5">
                {stat.sub}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Main Workspace: Sidebar + Excel Data Grid */}
      <div className="flex flex-col lg:flex-row gap-4 items-start">
        {/* Left Categories Sidebar */}
        <div className="w-full lg:w-72 xl:w-80 flex-shrink-0 space-y-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs sticky top-3">
            {/* Sidebar Header */}
            <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                  <Filter className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 uppercase tracking-wider text-[11px]">
                    {t('services.sidebar.categories')}
                  </h3>
                  <span className="text-[9.5px] font-medium text-slate-400">
                    {loading ? <span className="inline-block h-3 w-14 rounded bg-slate-200 animate-pulse" /> : t('services.countCategories', { count: categoryOrder.length })}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button 
                  onClick={() => setNewCatModalOpen(true)} 
                  title={t('services.sidebar.addCategory')}
                  className="p-1.5 rounded-lg bg-slate-50 text-slate-600 hover:bg-[#1499AD]/10 hover:text-[#1499AD] transition-all cursor-pointer border border-slate-200/60"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button 
                  onClick={() => setIsReordering(!isReordering)} 
                  title={isReordering ? t('services.sidebar.saveOrder') : t('services.sidebar.reorder')}
                  className={classNames(
                    "p-1.5 rounded-lg transition-all cursor-pointer border", 
                    isReordering ? "bg-emerald-500 text-white border-emerald-600 shadow-sm" : "bg-slate-50 text-slate-600 border-slate-200/60 hover:bg-slate-100"
                  )}
                >
                  {isReordering ? <Check className="w-3.5 h-3.5" /> : <Settings2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Search input */}
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <Input 
                placeholder={t('services.sidebar.search')}
                value={search} 
                onChange={e => setSearch(e.target.value)} 
                className="pl-9 h-9 rounded-xl bg-slate-50 border-slate-200/80 focus:bg-white focus:ring-2 focus:ring-[#1499AD]/20 font-medium text-slate-800 text-xs" 
              />
              {search && (
                <button 
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Category Navigation List */}
            <div className="space-y-1 max-h-[520px] overflow-y-auto pr-1 custom-scrollbar">
              {/* All Services Tab */}
              <button 
                onClick={() => setSelectedCategory('all')} 
                title={t('services.sidebar.all')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all font-black text-xs cursor-pointer ${
                  selectedCategory === 'all' 
                    ? 'bg-slate-900 text-white shadow-md' 
                    : 'text-slate-700 hover:bg-slate-50 hover:text-[#1499AD]'
                }`}
              >
                <span className="truncate leading-tight">
                  {t('services.sidebar.all')}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <span className={`text-[10.5px] font-black px-2 py-0.5 rounded-full font-mono ${
                    selectedCategory === 'all' ? 'bg-[#1499AD] text-white shadow-2xs' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {services.length}
                  </span>
                  <ChevronRight className={`w-3.5 h-3.5 ${selectedCategory === 'all' ? 'text-white rotate-90' : 'opacity-30'}`} />
                </div>
              </button>

              {/* Categorized Tabs */}
              <Reorder.Group axis="y" values={categoryOrder} onReorder={handleReorder} className="space-y-1">
                {categoryOrder.map((cat) => {
                  const count = services.filter(s => normalizeCategory(getServiceCategory(s)) === normalizeCategory(cat)).length;
                  const isSelected = selectedCategory === cat;

                  return (
                    <Reorder.Item key={cat} value={cat} dragListener={isReordering}>
                      <div className="relative group">
                        <button
                          onClick={() => !isReordering && setSelectedCategory(cat)}
                          title={displayCategoryLabel(cat, t)}
                          className={classNames(
                            "w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all font-bold text-xs text-left border gap-2 cursor-pointer",
                            isSelected 
                              ? 'bg-slate-900 text-white border-slate-900 shadow-md' 
                              : 'text-slate-700 border-transparent hover:bg-slate-50 hover:border-slate-200/80 hover:text-slate-900',
                            isReordering && "border-emerald-500 bg-emerald-50 text-emerald-700 animate-pulse cursor-move ring-2 ring-emerald-500/20"
                          )}
                        >
                          <span className="truncate leading-snug flex-1">{displayCategoryLabel(cat, t)}</span>

                          {!isReordering && (
                            <div className="flex items-center gap-1 shrink-0">
                              <span className={classNames(
                                "text-[10.5px] font-black px-2 py-0.5 rounded-full font-mono",
                                isSelected 
                                  ? "bg-[#1499AD] text-white shadow-2xs" 
                                  : count > 0 ? "bg-slate-100 text-slate-700 group-hover:bg-[#1499AD]/10 group-hover:text-[#1499AD]" : "bg-slate-50 text-slate-400"
                              )}>
                                {count}
                              </span>
                              <ChevronRight className={classNames("w-3.5 h-3.5", isSelected ? "text-white" : "opacity-30")} />
                            </div>
                          )}
                        </button>

                        {isReordering && (
                          <div className="absolute top-1/2 -translate-y-1/2 right-2 flex gap-1 z-20">
                            <button 
                              onClick={(e) => { e.stopPropagation(); setRenamingCat({ old: cat, new: cat }); setCatEditOpen(true); }}
                              className="p-1.5 bg-white shadow-md rounded-lg text-blue-600 hover:bg-blue-50 transition-colors border border-slate-200"
                              title={t('services.sidebar.rename')}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              onClick={(e) => { e.stopPropagation(); setCatToDelete(cat); }}
                              className="p-1.5 bg-white shadow-md rounded-lg text-rose-600 hover:bg-rose-50 transition-colors border border-slate-200"
                              title={t('common.delete')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </Reorder.Item>
                  );
                })}
              </Reorder.Group>
            </div>
          </div>
        </div>

        {/* Right Excel Data Grid Table Area */}
        <div className="flex-1 min-w-0 w-full max-w-full overflow-hidden">
          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center shadow-xs">
              <div className="w-10 h-10 border-3 border-[#1499AD] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs font-bold text-slate-600">{t('services.loadingList')}</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-16 flex flex-col items-center justify-center text-center shadow-xs">
              <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mb-4 text-slate-300 border border-slate-100">
                <Stethoscope className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-black text-slate-900">{t('services.emptyTitle')}</h3>
              <p className="text-slate-400 text-xs mt-1 max-w-sm">{t('services.emptyHint')}</p>
              <div className="flex items-center gap-3 mt-6">
                <Button 
                  onClick={() => {
                    setEditService(null);
                    setForm(f => ({ ...f, category: selectedCategory === 'all' ? (categoryOrder[0] || 'TERAPIYA (ENDO + PLOMBA)') : selectedCategory }));
                    setModalOpen(true);
                  }}
                  className="rounded-xl bg-[#1499AD] hover:bg-[#0E7A8A] text-white px-5 h-10 font-bold text-xs gap-1.5 cursor-pointer active:scale-95 border-none shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t('services.newService')}</span>
                </Button>
                <Button 
                  variant="outline"
                  onClick={loadTemplates}
                  className="rounded-xl border-slate-200 px-4 h-10 font-bold text-xs gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#1499AD]" />
                  <span>{t('services.restoreTemplates')}</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
              {/* Excel Table Top Header Bar */}
              <div className="px-5 py-3.5 bg-gradient-to-r from-slate-50 via-white to-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#1499AD]/10 text-[#1499AD] border border-[#1499AD]/20 flex items-center justify-center shadow-2xs">
                    <Stethoscope className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <span>{selectedCategory === 'all' ? t('services.allServices') : displayCategoryLabel(selectedCategory, t)}</span>
                      <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-[#1499AD]/10 text-[#1499AD] border border-[#1499AD]/20 font-mono">
                        {t('services.countServices', { count: filtered.length })}
                      </span>
                    </h2>
                    <p className="text-[10.5px] font-medium text-slate-400">
                      {selectedCategory === 'all' ? t('services.listSubtitleAll') : t('services.listSubtitleCategory', { name: displayCategoryLabel(selectedCategory, t) })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button 
                    onClick={() => {
                      setEditService(null);
                      setForm(f => ({ ...f, category: selectedCategory === 'all' ? (categoryOrder[0] || 'TERAPIYA (ENDO + PLOMBA)') : selectedCategory }));
                      setModalOpen(true);
                    }} 
                    className="h-10 px-5 rounded-xl bg-gradient-to-r from-[#1499AD] to-[#0E7A8A] hover:from-[#118596] hover:to-[#0b6370] text-white font-black text-xs sm:text-[13px] gap-2 shadow-md hover:shadow-lg hover:scale-[1.02] cursor-pointer active:scale-95 border-none transition-all uppercase tracking-wider"
                  >
                    <Plus className="w-4.5 h-4.5 stroke-[2.5]" />
                    <span>{t('services.newService')}</span>
                  </Button>
                </div>
              </div>

              {/* Excel Spreadsheet Table */}
              <div className="overflow-x-auto max-w-full">
                <table className="w-full min-w-0 table-fixed border-collapse text-left select-text">
                  <thead>
                    <tr className="bg-slate-100/90 border-b-2 border-slate-200/90 text-slate-700 text-[11px] font-extrabold uppercase tracking-wider sticky top-0 z-10 backdrop-blur-xs">
                      <th className="w-12 px-2.5 py-3 text-center border-r border-slate-200 select-none">
                        №
                      </th>
                      <th 
                        onClick={() => handleSort('name')}
                        className="px-4 py-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors select-none w-[28%]"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span>{t('services.modals.name')}</span>
                          {sortField === 'name' ? (
                            sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-[#1499AD]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#1499AD]" />
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 opacity-30" />
                          )}
                        </div>
                      </th>
                      <th 
                        onClick={() => handleSort('category')}
                        className="w-[16%] px-3.5 py-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors select-none"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span>{t('services.modals.category')}</span>
                          {sortField === 'category' ? (
                            sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-[#1499AD]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#1499AD]" />
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 opacity-30" />
                          )}
                        </div>
                      </th>
                      <th 
                        onClick={() => handleSort('price')}
                        className="w-[16%] px-4 py-3 text-right border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors bg-emerald-50/50 select-none text-emerald-900"
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          <span>{t('services.modals.basePrice')}</span>
                          {sortField === 'price' ? (
                            sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-emerald-700" /> : <ArrowDown className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 opacity-40" />
                          )}
                        </div>
                      </th>
                      <th 
                        onClick={() => handleSort('duration')}
                        className="w-[14%] px-3 py-3 text-center border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors select-none"
                      >
                        <div className="flex items-center justify-center gap-1.5">
                          <span>{t('services.modals.duration')}</span>
                          {sortField === 'duration' && (
                            sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-[#1499AD]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#1499AD]" />
                          )}
                        </div>
                      </th>
                      <th 
                        onClick={() => handleSort('status')}
                        className="w-[12%] px-3 py-3 text-center border-r border-slate-200 cursor-pointer hover:bg-slate-200/60 transition-colors select-none"
                      >
                        <div className="flex items-center justify-center gap-1.5">
                          <span>{t('common.status')}</span>
                          {sortField === 'status' && (
                            sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-[#1499AD]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#1499AD]" />
                          )}
                        </div>
                      </th>
                      <th className="w-[10%] px-2 py-3 text-center text-slate-600 select-none">
                        {t('common.actions')}
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200 text-xs">
                    {selectedCategory === 'all' ? (
                      grouped.map(([catName, catItems]) => {
                        const sortedCatItems = sortItems(catItems);
                        return (
                          <React.Fragment key={catName}>
                            {/* Category Group Header Row */}
                            <tr className="bg-slate-100/90 border-y-2 border-slate-200/90 font-black text-slate-800 text-[11px] uppercase tracking-wider select-none">
                              <td colSpan={7} className="py-2.5 px-3.5">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <span className="text-slate-900 font-extrabold text-xs">{displayCategoryLabel(catName, t)}</span>
                                    <span className="text-[10px] font-black text-slate-600 bg-white px-2.5 py-0.5 rounded-full border border-slate-200 font-mono shadow-2xs">
                                      {t('services.countServices', { count: catItems.length })}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditService(null);
                                      setForm(f => ({ ...f, category: catName }));
                                      setModalOpen(true);
                                    }}
                                    className="text-[10.5px] font-bold text-[#1499AD] hover:text-[#0E7A8A] flex items-center gap-1 cursor-pointer bg-white px-2.5 py-1 rounded-lg border border-slate-200 shadow-2xs hover:bg-[#1499AD]/5 transition-all"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>{t('services.addToCategory')}</span>
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {/* Service Rows inside this category */}
                            {sortedCatItems.map((s, idx) => {
                              const itemStyle = getCategoryStyle(s.category || catName);
                              return (
                                <tr
                                  key={s.id}
                                  onClick={() => setViewService(s)}
                                  className={`group hover:bg-[#1499AD]/5 hover:shadow-2xs transition-colors cursor-pointer ${
                                    idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'
                                  }`}
                                >
                                  {/* № */}
                                  <td className="text-center font-mono font-bold text-slate-400 border-r border-slate-200/70 py-2.5 px-2 whitespace-nowrap">
                                    {idx + 1}
                                  </td>

                                  {/* Xizmat Nomi */}
                                  <td className="border-r border-slate-200/70 py-2.5 px-4">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <div className="min-w-0 flex-1">
                                        <span className="font-bold text-slate-900 group-hover:text-[#1499AD] transition-colors block text-[12.5px] truncate">
                                          {displayServiceName(s.name)}
                                        </span>
                                        {s.requires_tooth && (
                                          <span className="inline-flex items-center gap-1 text-[9.5px] font-black text-[#1499AD] bg-[#1499AD]/10 px-2 py-0.2 rounded-md mt-0.5">
                                            🦷 {t('services.toothLinked')}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </td>

                                  {/* Kategoriya */}
                                  <td className="border-r border-slate-200/70 py-2.5 px-3.5 whitespace-nowrap">
                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-[10.5px] font-bold border truncate max-w-[170px] ${itemStyle.bg} ${itemStyle.color} ${itemStyle.border}`} title={displayCategoryLabel(s.category || catName, t)}>
                                      {displayCategoryLabel(s.category || catName, t)}
                                    </span>
                                  </td>

                                  {/* Asosiy Narx */}
                                  <td className="text-right border-r border-slate-200/70 py-2.5 px-4 bg-emerald-50/25 whitespace-nowrap">
                                    <span className="font-mono font-black text-slate-900 text-sm tabular-nums tracking-tight">
                                      {formatMoneyDigits(s.price)}
                                    </span>
                                    <span className="text-[10px] font-bold text-slate-400 ml-1">{t('common.currency')}</span>
                                  </td>

                                  {/* Davomiyligi */}
                                  <td className="text-center border-r border-slate-200/70 py-2.5 px-3 whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg text-[11px] border border-slate-200/60">
                                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                                      {s.duration || 30} {t('services.minutesShort')}
                                    </span>
                                  </td>

                                  {/* Holati */}
                                  <td className="text-center border-r border-slate-200/70 py-2.5 px-2.5 whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleToggleActive(s);
                                      }}
                                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10.5px] font-bold border transition-all cursor-pointer shadow-2xs ${
                                        s.is_active !== false
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                                          : 'bg-slate-100 text-slate-500 border-slate-300 hover:bg-slate-200'
                                      }`}
                                      title={t('services.toggleStatus')}
                                    >
                                      <span className={`w-1.5 h-1.5 rounded-full ${s.is_active !== false ? 'bg-emerald-500 ring-2 ring-emerald-300' : 'bg-slate-400'}`} />
                                      <span>{s.is_active !== false ? t('services.active') : t('services.inactive')}</span>
                                    </button>
                                  </td>

                                  {/* Amallar */}
                                  <td className="text-center py-2.5 px-2 whitespace-nowrap">
                                    <div className="flex items-center justify-center gap-1.5" onClick={e => e.stopPropagation()}>
                                      <button
                                        onClick={() => setViewService(s)}
                                        className="w-7.5 h-7.5 rounded-lg flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-all cursor-pointer border border-transparent hover:border-blue-200"
                                        title={t('services.viewDetails')}
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        onClick={() => { setEditService(s); setModalOpen(true); }}
                                        className="w-7.5 h-7.5 rounded-lg flex items-center justify-center text-slate-400 hover:text-[#1499AD] hover:bg-[#1499AD]/10 transition-all cursor-pointer border border-transparent hover:border-[#1499AD]/30"
                                        title={t('common.edit')}
                                      >
                                        <Edit2 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        onClick={() => setDeleteId(s.id)}
                                        className="w-7.5 h-7.5 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer border border-transparent hover:border-rose-200"
                                        title={t('common.delete')}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </React.Fragment>
                        );
                      })
                    ) : (
                      sortItems(filtered).map((s, idx) => {
                        const cat = s.category || autoCategorize(s.name);
                        const itemStyle = getCategoryStyle(cat);
                        return (
                          <tr
                            key={s.id}
                            onClick={() => setViewService(s)}
                            className={`group hover:bg-[#1499AD]/5 hover:shadow-2xs transition-colors cursor-pointer ${
                              idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'
                            }`}
                          >
                            {/* № */}
                            <td className="text-center font-mono font-bold text-slate-400 border-r border-slate-200/70 py-2.5 px-2 whitespace-nowrap">
                              {idx + 1}
                            </td>

                            {/* Xizmat Nomi */}
                            <td className="border-r border-slate-200/70 py-2.5 px-4">
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="min-w-0 flex-1">
                                  <span className="font-bold text-slate-900 group-hover:text-[#1499AD] transition-colors block text-[12.5px] truncate">
                                    {displayServiceName(s.name)}
                                  </span>
                                  {s.requires_tooth && (
                                    <span className="inline-flex items-center gap-1 text-[9.5px] font-black text-[#1499AD] bg-[#1499AD]/10 px-2 py-0.2 rounded-md mt-0.5">
                                      🦷 {t('services.toothLinked')}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>

                            {/* Kategoriya */}
                            <td className="border-r border-slate-200/70 py-2.5 px-3.5 whitespace-nowrap">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-[10.5px] font-bold border truncate max-w-[170px] ${itemStyle.bg} ${itemStyle.color} ${itemStyle.border}`} title={displayCategoryLabel(cat, t)}>
                                {displayCategoryLabel(cat, t)}
                              </span>
                            </td>

                            {/* Asosiy Narx */}
                            <td className="text-right border-r border-slate-200/70 py-2.5 px-4 bg-emerald-50/25 whitespace-nowrap">
                              <span className="font-mono font-black text-slate-900 text-sm tabular-nums tracking-tight">
                                {formatMoneyDigits(s.price)}
                              </span>
                              <span className="text-[10px] font-bold text-slate-400 ml-1">{t('common.currency')}</span>
                            </td>

                            {/* Davomiyligi */}
                            <td className="text-center border-r border-slate-200/70 py-2.5 px-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg text-[11px] border border-slate-200/60">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                {s.duration || 30} {t('services.minutesShort')}
                              </span>
                            </td>

                            {/* Holati */}
                            <td className="text-center border-r border-slate-200/70 py-2.5 px-2.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleActive(s);
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10.5px] font-bold border transition-all cursor-pointer shadow-2xs ${
                                  s.is_active !== false
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                                    : 'bg-slate-100 text-slate-500 border-slate-300 hover:bg-slate-200'
                                }`}
                                title={t('services.toggleStatus')}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${s.is_active !== false ? 'bg-emerald-500 ring-2 ring-emerald-300' : 'bg-slate-400'}`} />
                                <span>{s.is_active !== false ? t('services.active') : t('services.inactive')}</span>
                              </button>
                            </td>

                            {/* Amallar */}
                            <td className="text-center py-2.5 px-2 whitespace-nowrap">
                              <div className="flex items-center justify-center gap-1.5" onClick={e => e.stopPropagation()}>
                                <button
                                  onClick={() => setViewService(s)}
                                  className="w-7.5 h-7.5 rounded-lg flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-all cursor-pointer border border-transparent hover:border-blue-200"
                                  title={t('services.viewDetails')}
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => { setEditService(s); setModalOpen(true); }}
                                  className="w-7.5 h-7.5 rounded-lg flex items-center justify-center text-slate-400 hover:text-[#1499AD] hover:bg-[#1499AD]/10 transition-all cursor-pointer border border-transparent hover:border-[#1499AD]/30"
                                  title={t('common.edit')}
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => setDeleteId(s.id)}
                                  className="w-7.5 h-7.5 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer border border-transparent hover:border-rose-200"
                                  title={t('common.delete')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Excel Table Summary Footer */}
              <div className="px-5 py-3 bg-gradient-to-r from-slate-50 via-slate-100/70 to-slate-50 border-t-2 border-slate-200 flex flex-wrap items-center justify-between text-xs font-bold text-slate-700 gap-3">
                <div className="flex items-center gap-4 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400 uppercase text-[10px] font-extrabold tracking-wider">{t('services.footer.total')}</span>
                    <strong className="text-slate-900 font-mono text-sm font-black">{t('services.countServices', { count: filtered.length })}</strong>
                  </div>
                  <span className="text-slate-300">|</span>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                    <span className="text-slate-400 uppercase text-[10px] font-extrabold tracking-wider">{t('services.footer.active')}</span>
                    <strong className="text-emerald-700 font-mono text-xs">{t('services.countItems', { count: filtered.filter(s => s.is_active !== false).length })}</strong>
                  </div>
                  <span className="text-slate-300">|</span>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-slate-400 inline-block" />
                    <span className="text-slate-400 uppercase text-[10px] font-extrabold tracking-wider">{t('services.footer.inactive')}</span>
                    <strong className="text-slate-600 font-mono text-xs">{t('services.countItems', { count: filtered.filter(s => s.is_active === false).length })}</strong>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 uppercase text-[10px] font-extrabold tracking-wider">{t('services.footer.avgPrice')}</span>
                  <strong className="text-slate-900 font-mono text-sm font-black bg-white px-2.5 py-1 rounded-lg border border-slate-200 shadow-2xs">
                    {formatCurrency(Number(Math.round((filtered.reduce((sum, s) => sum + (Number(s.price) || 0), 0) / (filtered.length || 1)) / 1000) * 1000))}
                  </strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Detail Modal */}
      <Dialog open={!!viewService} onOpenChange={() => setViewService(null)}>
        <DialogContent className="sm:max-w-md p-10 rounded-[48px] border-none shadow-2xl bg-white">
          {viewService && (
            <div className="space-y-8">
              <div className="flex items-center gap-6">
                <div>
                  <Badge className="mb-2 font-black uppercase tracking-widest px-3 bg-[#1499AD]/10 text-[#1499AD] border-none">{displayCategoryLabel(viewService.category, t)}</Badge>
                  <h2 className="text-3xl font-black text-slate-900 leading-tight">{viewService.name}</h2>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-5"><div className="bg-slate-50 p-8 rounded-[36px] text-center border border-slate-100"><p className="text-3xl font-black text-slate-900">{formatCurrency(viewService.price)}</p><p className="text-[11px] font-black text-slate-400 uppercase tracking-widest mt-2">{t('services.price')}</p></div><div className="bg-slate-50 p-8 rounded-[36px] text-center border border-slate-100"><p className="text-3xl font-black text-slate-900">{viewService.duration}</p><p className="text-[11px] font-black text-slate-400 uppercase tracking-widest mt-2">{t('services.modals.duration')}</p></div></div>
              <div className="flex gap-4">
                <Button variant="ghost" className="flex-1 h-16 rounded-2xl font-black text-slate-400" onClick={() => setViewService(null)}>
                  {t('common.close')}
                </Button>
                <Button className="flex-1 h-16 rounded-[24px] bg-slate-900 font-black shadow-2xl active:scale-95 transition-all text-lg" onClick={() => { setEditService(viewService); setViewService(null); setModalOpen(true); }}>
                  {t('common.edit')}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Add/Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={() => { setModalOpen(false); setEditService(null); }}>
        <DialogContent className="sm:max-w-xl max-h-[88vh] overflow-y-auto p-5 sm:p-6 rounded-[28px] border-none shadow-2xl bg-white flex flex-col no-scrollbar">
          <DialogHeader className="mb-3 text-center">
            <DialogTitle className="truncate whitespace-nowrap text-base sm:text-2xl font-black text-slate-900 tracking-tight">
              {editService ? t('services.modals.editTitle') : t('services.modals.addTitle')}
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-3.5">
            {/* Row 1: Nomi & Kategoriya */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">{t('services.modals.name')} *</Label>
                <Input 
                  value={form.name} 
                  onChange={e => setForm({ ...form, name: e.target.value })} 
                  placeholder={t('services.namePlaceholder')}
                  className="h-10 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 px-3 text-sm focus:bg-white focus:ring-1 focus:ring-[#1499AD]" 
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">{t('services.modals.category')}</Label>
                <Select value={form.category} onValueChange={v => setForm({ ...form, category: v })}>
                  <SelectTrigger className="h-10 rounded-xl border border-slate-200 bg-slate-50 font-bold px-3 text-sm focus:bg-white focus:ring-1 focus:ring-[#1499AD]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-slate-200 shadow-xl max-h-56">
                    {categoryOrder.map(cat => (
                      <SelectItem key={cat} value={cat} className="font-bold cursor-pointer py-2 text-xs">{displayCategoryLabel(cat, t)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Quick Template Suggestions for New Service */}
            {!editService && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#1499AD]" />
                  {t('services.quickTemplates')}
                </span>
                {[
                  { name: "Tish tozalash (Air Flow)", labelKey: "services.presets.airflow", cat: "GIGIENA VA PROFILAKTIKA", price: "150000", duration: "30" }, // i18n-allow: stored catalog service name
                  { name: "Fotopolimer plomba", labelKey: "services.presets.photopolymer", cat: "TERAPIYA (ENDO + PLOMBA)", price: "250000", duration: "40" }, // i18n-allow: stored catalog service name
                  { name: "Tish sug'urish (Oddiy)", labelKey: "services.presets.extraction", cat: "XIRURGIYA", price: "180000", duration: "30" }, // i18n-allow: stored catalog service name
                  { name: "Metallokeramika toji", labelKey: "services.presets.metalCeramic", cat: "ORTOPEDIYA", price: "600000", duration: "45" }, // i18n-allow: stored catalog service name
                  { name: "Rentgen (RVG)", labelKey: "services.presets.xray", cat: "TERAPIYA (ENDO + PLOMBA)", price: "30000", duration: "10" } // i18n-allow: stored catalog service name
                ].map(preset => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => {
                      setForm(prev => ({
                        ...prev,
                        name: preset.name,
                        category: categoryOrder.includes(preset.cat) ? preset.cat : prev.category,
                        price: preset.price,
                        duration: preset.duration
                      }));
                    }}
                    className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 hover:bg-[#1499AD]/10 text-slate-600 hover:text-[#1499AD] border border-slate-200/70 hover:border-[#1499AD]/30 transition-all cursor-pointer"
                  >
                    + {t(preset.labelKey)}
                  </button>
                ))}
              </div>
            )}

            {/* Row 2: Asosiy narx & Davomiyligi */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">{t('services.modals.basePrice')} ({t('common.currency')}) *</Label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={form.price === '' || form.price === 0 ? '' : formatMoneyInput(form.price)}
                    onChange={e => {
                      const raw = e.target.value.replace(/\s/g, '').replace(/,/g, '').replace(/\./g, '').replace(/'/g, '');
                      if (raw === '') setForm({ ...form, price: '' });
                      else if (/^\d+$/.test(raw)) setForm({ ...form, price: clampMoney(raw) });
                    }}
                    onKeyDown={e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault(); }}
                    onWheel={e => e.target.blur()}
                    placeholder="150 000"
                    className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 font-black text-base tracking-tight px-3 outline-none focus:bg-white focus:ring-2 focus:ring-[#1499AD]/30"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-400">{t('common.currency')}</span>
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">{t('services.modals.durationMinutes')}</Label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={form.duration || ''}
                    onChange={e => {
                      const raw = e.target.value.replace(/\D/g, '');
                      setForm({ ...form, duration: raw });
                    }}
                    onKeyDown={e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault(); }}
                    onWheel={e => e.target.blur()}
                    placeholder="30"
                    className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 font-black text-base tracking-tight px-3 outline-none focus:bg-white focus:ring-2 focus:ring-[#1499AD]/30"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-400">{t('services.minutesShort')}</span>
                </div>
              </div>
            </div>

            {/* Row 3: Tavsif */}
            <div className="space-y-1">
              <Label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">{t('services.modals.projectDescription')}</Label>
              <Input 
                value={form.description} 
                onChange={e => setForm({ ...form, description: e.target.value })} 
                placeholder={t('services.modals.descriptionPlaceholder')}
                className="h-10 rounded-xl border border-slate-200 bg-slate-50 font-bold px-3 text-sm focus:bg-white focus:ring-1 focus:ring-[#1499AD]" 
              />
            </div>

            {/* Switches Card */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-2.5 bg-slate-50 rounded-xl border border-slate-100">
              <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-100">
                <div>
                  <Label className="font-bold text-[11px] uppercase tracking-wider text-slate-800 block cursor-pointer">
                    {t('services.modals.activeState')}
                  </Label>
                  <p className="text-[9px] text-slate-400 font-medium leading-none mt-0.5">{t('services.activeHint')}</p>
                </div>
                <Switch checked={form.is_active} onCheckedChange={v => setForm({ ...form, is_active: v })} />
              </div>

              <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-100">
                <div>
                  <Label className="font-bold text-[11px] uppercase tracking-wider text-slate-800 block cursor-pointer">
                    {t('services.modals.toothSelection')}
                  </Label>
                  <p className="text-[9px] text-slate-400 font-medium leading-none mt-0.5">{t('services.toothHint')}</p>
                </div>
                <Switch 
                  checked={form.requires_tooth} 
                  onCheckedChange={v => setForm({ ...form, requires_tooth: v, tooth_numbers: v ? (form.tooth_numbers || []) : [] })} 
                />
              </div>
            </div>

            {/* ✅ Tish diagrammasi — faqat "TISH TANLASH" yoqilganda */}
            {form.requires_tooth && (
              <div className="bg-slate-50/80 rounded-xl p-3 border border-[#1499AD]/20 space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <Label className="text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <span>🦷 {t('services.modals.selectTeeth')}</span>
                  </Label>
                  {(form.tooth_numbers || []).length > 0 ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-black text-[#1499AD] bg-[#1499AD]/10 px-2 py-0.5 rounded-full border border-[#1499AD]/20">
                        {t('services.selectedTeethSummary', { label: t('common.selected'), list: (form.tooth_numbers || []).map(Number).sort((a,b)=>a-b).join(', '), count: (form.tooth_numbers || []).length })}
                      </span>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, tooth_numbers: [] })}
                        className="text-[10px] font-black text-rose-500 hover:text-rose-700 px-1.5 py-0.5 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        {t('common.clear')}
                      </button>
                    </div>
                  ) : (
                    <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">
                      {t('services.noTeethSelected')}
                    </span>
                  )}
                </div>

                {/* FDI tish sxemasi */}
                <div className="p-2.5 bg-white rounded-xl border border-slate-200/80 space-y-1.5 shadow-xs overflow-x-auto">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider">{t('toothChart.upperRightRange')}</span>
                    <span className="text-[9px] font-black text-[#1499AD] uppercase tracking-wider">▲ {t('toothChart.upperJawTop')}</span>
                    <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider">{t('toothChart.upperLeftRange')}</span>
                  </div>
                  {/* Yuqori o'ng (18-11) va Yuqori chap (21-28) */}
                  <div className="flex justify-center items-center gap-0.5 min-w-max">
                    {[18,17,16,15,14,13,12,11].map(n => (
                      <ToothButton 
                        key={n} 
                        num={n} 
                        selected={(form.tooth_numbers||[]).map(Number).includes(Number(n))}
                        onClick={() => {
                          const cur = (form.tooth_numbers || []).map(Number);
                          const num = Number(n);
                          setForm({ ...form, tooth_numbers: cur.includes(num) ? cur.filter(x=>x!==num) : [...cur, num] });
                        }} 
                      />
                    ))}
                    <div className="w-0.5 h-6 bg-slate-300 mx-1 rounded-full" />
                    {[21,22,23,24,25,26,27,28].map(n => (
                      <ToothButton 
                        key={n} 
                        num={n} 
                        selected={(form.tooth_numbers||[]).map(Number).includes(Number(n))}
                        onClick={() => {
                          const cur = (form.tooth_numbers || []).map(Number);
                          const num = Number(n);
                          setForm({ ...form, tooth_numbers: cur.includes(num) ? cur.filter(x=>x!==num) : [...cur, num] });
                        }} 
                      />
                    ))}
                  </div>

                  {/* Ajratuvchi chiziq */}
                  <div className="flex items-center justify-center my-1">
                    <div className="w-full h-px bg-slate-100" />
                  </div>

                  <div className="flex items-center justify-between px-1">
                    <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider">{t('toothChart.lowerLeftRange')}</span>
                    <span className="text-[9px] font-black text-[#1499AD] uppercase tracking-wider">▼ {t('toothChart.lowerJawBottom')}</span>
                    <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider">{t('toothChart.lowerRightRange')}</span>
                  </div>
                  {/* Pastki chap (38-31) va Pastki o'ng (41-48) */}
                  <div className="flex justify-center items-center gap-0.5 min-w-max">
                    {[38,37,36,35,34,33,32,31].map(n => (
                      <ToothButton 
                        key={n} 
                        num={n} 
                        selected={(form.tooth_numbers||[]).map(Number).includes(Number(n))}
                        onClick={() => {
                          const cur = (form.tooth_numbers || []).map(Number);
                          const num = Number(n);
                          setForm({ ...form, tooth_numbers: cur.includes(num) ? cur.filter(x=>x!==num) : [...cur, num] });
                        }} 
                      />
                    ))}
                    <div className="w-0.5 h-6 bg-slate-300 mx-1 rounded-full" />
                    {[41,42,43,44,45,46,47,48].map(n => (
                      <ToothButton 
                        key={n} 
                        num={n} 
                        selected={(form.tooth_numbers||[]).map(Number).includes(Number(n))}
                        onClick={() => {
                          const cur = (form.tooth_numbers || []).map(Number);
                          const num = Number(n);
                          setForm({ ...form, tooth_numbers: cur.includes(num) ? cur.filter(x=>x!==num) : [...cur, num] });
                        }} 
                      />
                    ))}
                  </div>
                </div>

                {/* Tez tanlash tugmalari */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-200/60">
                  <span className="text-[9px] font-black text-slate-400 uppercase self-center mr-0.5">{t('services.quickSelect')}</span>
                  {[
                    { label: t('services.quick.all32'), nums: [11,12,13,14,15,16,17,18,21,22,23,24,25,26,27,28,31,32,33,34,35,36,37,38,41,42,43,44,45,46,47,48] },
                    { label: t('services.quick.upper16'), nums: [11,12,13,14,15,16,17,18,21,22,23,24,25,26,27,28] },
                    { label: t('services.quick.lower16'), nums: [31,32,33,34,35,36,37,38,41,42,43,44,45,46,47,48] },
                    { label: t('services.quick.upperRight'), nums: [11,12,13,14,15,16,17,18] },
                    { label: t('services.quick.upperLeft'), nums: [21,22,23,24,25,26,27,28] },
                    { label: t('services.quick.lowerLeft'), nums: [31,32,33,34,35,36,37,38] },
                    { label: t('services.quick.lowerRight'), nums: [41,42,43,44,45,46,47,48] },
                    { label: t('services.quick.rightSide'), nums: [11,12,13,14,15,16,17,18,41,42,43,44,45,46,47,48] },
                    { label: t('services.quick.leftSide'), nums: [21,22,23,24,25,26,27,28,31,32,33,34,35,36,37,38] },
                  ].map(({ label, nums }) => {
                    const curTeeth = (form.tooth_numbers || []).map(Number);
                    const isActive = nums.length > 0 && nums.every(n => curTeeth.includes(n));
                    return (
                      <button 
                        type="button"
                        key={label} 
                        onClick={() => {
                          if (isActive) {
                            setForm({ ...form, tooth_numbers: curTeeth.filter(n => !nums.includes(n)) });
                          } else {
                            const combined = Array.from(new Set([...curTeeth, ...nums]));
                            setForm({ ...form, tooth_numbers: combined });
                          }
                        }}
                        className={cn(
                          "text-[10px] font-bold px-2.5 py-1 rounded-lg transition-all shadow-xs cursor-pointer active:scale-95 border",
                          isActive 
                            ? "bg-[#1499AD] text-white border-[#1499AD] shadow-sm font-black" 
                            : "bg-white text-slate-700 border-slate-200 hover:border-[#1499AD] hover:text-[#1499AD] hover:bg-[#1499AD]/5"
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Footer Action Buttons */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2.5">
              {(!form.name || !form.price) ? (
                <div className="text-[11px] font-bold text-amber-600 flex items-center gap-1.5 bg-amber-50 px-2.5 py-1 rounded-lg">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                  <span>{!form.name ? t('services.enterName') : t('services.enterPrice')}</span>
                </div>
              ) : (
                <div className="text-[11px] font-bold text-emerald-600 flex items-center gap-1.5 bg-emerald-50 px-2.5 py-1 rounded-lg">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t('services.readyToSave')}</span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <Button 
                  type="button"
                  variant="outline" 
                  onClick={() => { setModalOpen(false); setEditService(null); }} 
                  className="h-10 rounded-xl px-4 font-bold text-xs text-slate-600 border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  {t('common.cancel')}
                </Button>
                <Button 
                  type="button"
                  onClick={handleSaveService} 
                  disabled={saving || !form.name || !form.price}
                  className={cn(
                    "h-10 rounded-xl font-bold text-xs px-6 shadow-sm transition-all active:scale-95 cursor-pointer flex items-center gap-1.5",
                    (!form.name || !form.price)
                      ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                      : "bg-[#1499AD] hover:bg-[#0E7A8A] text-white shadow-[#1499AD]/20"
                  )}
                >
                  {saving ? (
                    t('common.saving')
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{t('common.save')}</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Category Edit Modal */}
      <Dialog open={catEditOpen} onOpenChange={setCatEditOpen}>
        <DialogContent className="sm:max-w-md p-10 rounded-[40px] bg-white border-none shadow-3xl">
          <DialogHeader className="mb-6">
            <DialogTitle className="text-2xl font-black text-slate-900 uppercase">
              {t('services.categoryModals.editTitle')}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-6">
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-400 uppercase ml-1">
                {t('services.categoryModals.enterNewName')}
              </Label>
              <Input value={renamingCat.new} onChange={e => setRenamingCat({ ...renamingCat, new: e.target.value })} className="h-14 rounded-2xl bg-slate-50 border-none font-bold text-lg px-6" />
            </div>
            <Button onClick={async () => { 
              if (!renamingCat.new || !renamingCat.new.trim()) return; 
              const newName = renamingCat.new.trim();
              const oldName = renamingCat.old;
              const newOrder = categoryOrder.map(c => c === oldName ? newName : c); 
              handleReorder(newOrder); 
              const svcsToUpdate = services.filter(s => s.category === oldName);
              svcsToUpdate.forEach(s => {
                base44.entities.Service.update(s.id, { category: newName }).catch(console.error);
              });
              setCatEditOpen(false); 
              loadData();
            }} className="w-full h-15 rounded-2xl bg-slate-900 text-white font-black">
              {t('services.categoryModals.saveChanges')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Category Delete Confirm */}
      <Dialog open={!!catToDelete} onOpenChange={() => setCatToDelete(null)}>
        <DialogContent className="sm:max-w-md p-10 rounded-[40px] bg-white border-none shadow-3xl text-center">
          <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-[32px] flex items-center justify-center mx-auto mb-6"><Trash2 className="w-10 h-10" /></div>
          <h3 className="text-2xl font-black text-slate-900 uppercase">
            {t('services.categoryModals.confirmDelete')}
          </h3>
          <p className="text-slate-500 font-bold mt-2">
            {t('services.categoryModals.deleteWarning', { name: displayCategoryLabel(catToDelete, t) })}
          </p>
          <div className="flex gap-4 mt-8">
            <Button variant="ghost" onClick={() => setCatToDelete(null)} className="flex-1 h-14 rounded-2xl font-black text-slate-400">
              {t('common.cancel')}
            </Button>
            <Button onClick={async () => { 
              const newOrder = categoryOrder.filter(c => c !== catToDelete); 
              handleReorder(newOrder); 
              const catObj = dbCategories.find(c => c.name === catToDelete);
              if (catObj?.id) {
                base44.entities.ServiceCategory.delete(catObj.id).catch(console.error);
              }
              setCatToDelete(null); 
              loadData();
            }} className="flex-1 h-14 rounded-2xl bg-rose-500 text-white font-black">
              {t('services.categoryModals.yesDelete')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* New Category Modal */}
      <Dialog open={newCatModalOpen} onOpenChange={setNewCatModalOpen}>
        <DialogContent className="sm:max-w-md p-10 rounded-[40px] bg-white border-none shadow-3xl">
          <DialogHeader className="mb-6">
            <DialogTitle className="text-2xl font-black text-slate-900 uppercase">
              {t('services.categoryModals.addTitle')}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-6">
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-400 uppercase ml-1">
                {t('services.categoryModals.categoryName')}
              </Label>
              <Input value={newCatName} onChange={e => setNewCatName(normalizeCategoryInput(e.target.value))} className="h-14 rounded-2xl bg-slate-50 border-none font-bold text-lg px-6" placeholder={t('services.categoryModals.placeholder')} />
            </div>
            <Button onClick={async () => { 
              if (!normalizeCategoryName(newCatName)) return;
              const trimmed = normalizeCategory(normalizeCategoryName(newCatName));
              const newOrder = [trimmed, ...categoryOrder.filter(c => c !== trimmed)]; 
              handleReorder(newOrder); 
              try {
                await base44.entities.ServiceCategory.create({ name: trimmed });
              } catch (e) {
                console.error('Failed to create ServiceCategory in DB:', e);
              }
              setForm({ ...form, category: trimmed }); 
              setNewCatName(''); 
              setNewCatModalOpen(false); 
              loadData();
            }} className="w-full h-15 rounded-2xl bg-slate-900 text-white font-black uppercase tracking-widest shadow-2xl">
              {t('services.categoryModals.addCategory')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!deleteId} onOpenChange={(open) => { if (!open) setDeleteId(null); }}>
        <AlertDialogContent className="sm:max-w-md rounded-[40px] border-none shadow-3xl bg-white p-10 text-center">
          <AlertDialogHeader className="items-center">
            <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-[32px] flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-10 h-10" />
            </div>
            <AlertDialogTitle className="text-2xl font-black text-slate-900 uppercase tracking-tight">
              {t('services.alerts.deleteTitle')}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-500 font-bold mt-2 text-base">
              {t('services.alerts.deleteConfirm')}<br />
              <span className="text-rose-400 font-black">{t('services.alerts.deleteWarning')}</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex gap-4 mt-8 sm:flex-row">
            <AlertDialogCancel
              onClick={() => setDeleteId(null)}
              className="flex-1 h-14 rounded-2xl border-slate-200 font-black text-slate-500 bg-slate-50 hover:bg-slate-100"
            >
              {t('common.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                try {
                  await handleDeleteService();
                } catch (err) {
                  console.error(err);
                } finally {
                  setDeleteId(null);
                }
              }}
              className="flex-1 h-14 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-black shadow-lg shadow-rose-200"
            >
              {t('services.categoryModals.yesDelete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
