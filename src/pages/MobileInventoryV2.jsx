import { useState, useEffect, useCallback } from 'react';
import { useRestorableState } from '@/hooks/useRestorableState';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Package, AlertTriangle, Plus, Search, Archive, TrendingDown, Boxes,
  ShoppingCart, X, Check, Trash2, ShoppingBasket, Tag, MoreVertical, SlidersHorizontal, Coins
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import PullToRefresh from '@/components/ui/PullToRefresh';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatMoneyAmount } from '@/lib/utils';

const DEFAULT_INVENTORY_CATEGORIES = [
  'Restavratsiya',
  'Plomba materiallari',
  'Anesteziya',
  'Endodontiya',
  'Ortopediya',
  'Xirurgiya',
  'Ortodontiya',
  'Asboblar',
  'Bir martalik (Sarf)',
  'Dezinfeksiya',
  'Boshqa'
];

const formatItemUnit = (unit) => {
  if (!unit) return 'dona';
  const u = String(unit).trim();
  if (/^\d+$/.test(u) || u.toLowerCase() === 'gdfgdf') return 'dona';
  if (u === 'pcs') return 'dona';
  if (u === 'box') return 'quti';
  if (u === 'pack') return 'pachka';
  return u;
};

export default function MobileInventoryV2() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useRestorableState('searchQuery', '');
  const [filterStatus, setFilterStatus] = useRestorableState('filterStatus', 'all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [saving, setSaving] = useState(false);
  
  // Categories state
  const [categories, setCategories] = useState(() => {
    try {
      const saved = localStorage.getItem('inventory_categories');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_INVENTORY_CATEGORIES;
  });
  const [inlineNewCat, setInlineNewCat] = useState('');
  const [isAddingInlineCat, setIsAddingInlineCat] = useState(false);
  
  // Form state
  const [formData, setFormData] = useState({
    name: '',
    category: 'Restavratsiya',
    quantity: '',
    min_quantity: '10',
    unit: 'dona',
    price: '',
    supplier: '',
    location: '',
    notes: ''
  });

  const loadItems = useCallback(async () => {
    try {
      setLoading(true);
      const data = await base44.entities.Inventory.list('name', 100);
      setItems(data);
    } catch (error) {
      console.error('Failed to load inventory:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  // Filter items
  const filteredItems = items.filter(item => {
    const matchesSearch = item.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         item.category?.toLowerCase().includes(searchQuery.toLowerCase());
    const isLowStock = item.quantity <= (item.min_quantity || 10);
    
    if (filterStatus === 'all') return matchesSearch;
    if (filterStatus === 'low') return matchesSearch && isLowStock;
    if (filterStatus === 'ok') return matchesSearch && !isLowStock;
    return matchesSearch;
  });

  // Get low stock items
  const lowStockItems = items.filter(item => item.quantity <= (item.min_quantity || 10));

  // Category configurations
  const categoryConfig = {
    'Materials': { icon: Package, color: 'from-blue-500 to-indigo-600', bg: 'bg-blue-50', text: 'text-blue-700' },
    'Instruments': { icon: ShoppingCart, color: 'from-violet-500 to-purple-600', bg: 'bg-violet-50', text: 'text-violet-700' },
    'Medications': { icon: Archive, color: 'from-emerald-500 to-teal-650', bg: 'bg-emerald-50', text: 'text-emerald-700' },
    'Equipment': { icon: Boxes, color: 'from-amber-500 to-orange-600', bg: 'bg-amber-50', text: 'text-amber-700' },
    'Consumables': { icon: TrendingDown, color: 'from-rose-500 to-pink-600', bg: 'bg-rose-50', text: 'text-rose-700' }
  };

  const getCategoryStyle = (cat) => categoryConfig[cat] || categoryConfig['Materials'];

  // Handle save
  const handleSave = async () => {
    if (!formData.name) {
      alert('Material nomini kiriting');
      return;
    }

    setSaving(true);
    try {
      const itemData = {
        name: formData.name,
        category: formData.category,
        quantity: Number(formData.quantity) || 0,
        min_quantity: Number(formData.min_quantity) || 10,
        unit: formData.unit,
        price: Number(formData.price) || 0,
        supplier: formData.supplier,
        location: formData.location,
        notes: formData.notes
      };

      if (editingItem) {
        await base44.entities.Inventory.update(editingItem.id, itemData);
      } else {
        await base44.entities.Inventory.create(itemData);
      }

      setShowAddModal(false);
      setEditingItem(null);
      resetForm();
      loadItems();
    } catch (error) {
      console.error('Failed to save item:', error);
      alert('Xatolik yuz berdi');
    } finally {
      setSaving(false);
    }
  };

  // Handle delete
  const handleDelete = async (id) => {
    if (!confirm('Materialni o\'chirishni xohlaysizmi?')) return;
    
    try {
      await base44.entities.Inventory.delete(id);
      loadItems();
    } catch (error) {
      console.error('Failed to delete item:', error);
      alert('O\'chirishda xatolik');
    }
  };

  // Reset form
  const resetForm = () => {
    setFormData({
      name: '',
      category: 'Materials',
      quantity: '',
      min_quantity: '10',
      unit: 'pcs',
      price: '',
      supplier: '',
      location: '',
      notes: ''
    });
  };

  // Edit item
  const startEdit = (item) => {
    setEditingItem(item);
    setFormData({
      name: item.name,
      category: item.category || 'Materials',
      quantity: item.quantity?.toString() || '0',
      min_quantity: item.min_quantity?.toString() || '10',
      unit: item.unit || 'pcs',
      price: item.price?.toString() || '',
      supplier: item.supplier || '',
      location: item.location || '',
      notes: item.notes || ''
    });
    setShowAddModal(true);
  };

  // Inventory Card - iOS Style
  const InventoryCard = ({ item, index }) => {
    const isLowStock = item.quantity <= (item.min_quantity || 10);
    const style = getCategoryStyle(item.category);
    const CategoryIcon = style.icon;
    
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: Math.min(index, 6) * 0.02 }}
        onClick={() => startEdit(item)}
        className="bg-white rounded-2xl border border-slate-100 shadow-sm p-3.5 active:bg-slate-50 transition-colors relative content-visibility-auto cursor-pointer"
      >
       <div className="flex items-center gap-3.5">
        {/* Left: Icon Avatar */}
        <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${style.color} flex items-center justify-center text-white shrink-0 shadow-sm`}>
          <CategoryIcon className="w-6 h-6" />
        </div>

        {/* Middle: Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-black text-[15px] text-slate-900 leading-tight line-clamp-2">
              {item.name}
            </h3>
            {isLowStock && (
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
            )}
          </div>
          <p className="text-[13px] font-bold text-slate-700 mt-1 uppercase tracking-wide truncate">{item.category}</p>
        </div>

        {/* Right: Stock */}
        <div className="flex items-center gap-2">
          <div className="text-right">
             <p className={`text-[15px] font-black ${isLowStock ? 'text-rose-500' : 'text-slate-850'}`}>
               {item.quantity} <span className="text-[13px] font-bold text-slate-500 uppercase">{formatItemUnit(item.unit)}</span>
             </p>
             <p className="text-[13px] font-bold text-slate-400 mt-0.5 break-all">{item.price ? `${formatMoneyAmount(item.price)} so'm` : 'Narxsiz'}</p>
          </div>
          <button
            type="button"
            aria-label="Tahrirlash"
            onClick={(e) => { e.stopPropagation(); startEdit(item); }}
            className="w-9 h-11 -mr-1.5 border-l border-slate-100 flex items-center justify-center text-slate-500"
          >
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>
       </div>
       <div className="grid grid-cols-3 gap-2 mt-3">
         <div className="rounded-xl bg-blue-50/70 px-2 py-2 flex items-center gap-1.5 min-w-0">
           <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-blue-600 shrink-0"><Package className="w-4 h-4" /></span>
           <span className="min-w-0"><span className="block text-[11px] text-slate-500 leading-tight truncate">Min. miqdor</span><span className="block text-[14px] font-black text-slate-800 leading-tight">{item.min_quantity || 10}</span></span>
         </div>
         <div className="rounded-xl bg-emerald-50/70 px-2 py-2 flex items-center gap-1.5 min-w-0">
           <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-emerald-600 shrink-0"><Tag className="w-4 h-4" /></span>
           <span className="min-w-0"><span className="block text-[13px] font-black text-slate-800 leading-tight break-all tabular-nums">{formatMoneyAmount(item.price || 0)}</span><span className="block text-[11px] text-slate-500 leading-tight">narxi</span></span>
         </div>
         <div className="rounded-xl bg-violet-50/70 px-2 py-2 flex items-center gap-1.5 min-w-0">
           <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-violet-600 shrink-0"><Coins className="w-4 h-4" /></span>
           <span className="min-w-0"><span className="block text-[12px] font-black text-violet-700 leading-tight break-all tabular-nums">{formatMoneyAmount((item.price || 0) * (item.quantity || 0))} so'm</span><span className="block text-[11px] text-slate-500 leading-tight">qiymati</span></span>
         </div>
       </div>
      </motion.div>
    );
  };

  // Skeleton
  const SkeletonCard = () => (
    <div className="px-5 py-4 flex items-center gap-4 border-b border-slate-50 last:border-0">
      <div className="w-10 h-10 rounded-xl bg-slate-100 animate-pulse shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="w-1/2 h-5 bg-slate-100 rounded animate-pulse" />
        <div className="w-1/3 h-4 bg-slate-100 rounded animate-pulse" />
      </div>
      <div className="w-7 h-7 rounded-full bg-slate-100 animate-pulse shrink-0" />
    </div>
  );

  // Stats
  const totalItems = items.length;
  const totalValue = items.reduce((sum, item) => sum + ((item.price || 0) * (item.quantity || 0)), 0);

  return (
    <PullToRefresh onRefresh={loadItems}>
      <div className="min-h-screen bg-[#F8FAFC] pb-32">
        {/* Premium Header */}
        <div className="bg-transparent">
          <div className="px-4 pt-4 pb-4">
            {/* Title Row */}
            <div className="flex items-center justify-between mb-4">
              <div>
                <h1 className="text-[26px] font-black text-slate-900 tracking-tight leading-none mb-1.5">Ombor</h1>
                <p className="text-[13px] font-black text-emerald-600 uppercase tracking-wider">Materiallar boshqaruvi</p>
              </div>
              
              {/* Primary CTA */}
              <button 
                onClick={() => {
                  setEditingItem(null);
                  resetForm();
                  setShowAddModal(true);
                }}
                className="bg-gradient-to-br from-emerald-500 to-teal-650 hover:from-emerald-600 hover:to-teal-750 text-white rounded-2xl px-5 h-12 shadow-md shadow-emerald-500/20 active:scale-95 transition-all text-[14px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 border-none cursor-pointer"
              >
                <Plus className="w-5 h-5 stroke-[2.5]" />
                Yangi
              </button>
            </div>

            {/* Enhanced Stats */}
            <div className="grid grid-cols-3 gap-2.5 mb-4">
              <div className="bg-white rounded-2xl p-2.5 border border-slate-100 shadow-sm flex items-center gap-2 min-w-0">
                <span className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><Package className="w-5 h-5" /></span>
                <span className="min-w-0"><span className="block text-[20px] font-black text-slate-900 leading-none">{totalItems}</span><span className="block text-[11px] font-bold text-slate-500 uppercase mt-1">Jami</span></span>
              </div>
              <div className={`rounded-2xl p-2.5 border flex items-center gap-2 min-w-0 ${lowStockItems.length > 0 ? 'bg-rose-50 border-rose-100' : 'bg-amber-50/70 border-amber-100'}`}>
                <span className={`w-9 h-9 rounded-full bg-white flex items-center justify-center shrink-0 ${lowStockItems.length > 0 ? 'text-rose-500' : 'text-amber-500'}`}><ShoppingBasket className="w-5 h-5" /></span>
                <span className="min-w-0"><span className={`block text-[20px] font-black leading-none ${lowStockItems.length > 0 ? 'text-rose-600' : 'text-slate-900'}`}>{lowStockItems.length}</span><span className="block text-[11px] font-bold text-slate-500 uppercase mt-1 leading-tight">Kam qolgan</span></span>
              </div>
              <div className="bg-emerald-50/50 rounded-2xl p-2.5 border border-emerald-100 flex items-center gap-2 min-w-0">
                <span className="w-9 h-9 rounded-full bg-white text-emerald-600 flex items-center justify-center shrink-0"><Tag className="w-5 h-5" /></span>
                <span className="min-w-0"><span className="block text-[11px] font-bold text-slate-500 uppercase leading-tight">Qiymati</span><span className="block text-[13px] font-black text-slate-900 leading-tight break-all tabular-nums mt-0.5">{formatMoneyAmount(totalValue)} so'm</span></span>
              </div>
            </div>

            {/* Enhanced Low Stock Alert */}
            {lowStockItems.length > 0 && (
              <div className="bg-gradient-to-r from-rose-50 to-red-50 border border-rose-100 rounded-2xl p-3.5 mb-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-rose-100 flex items-center justify-center flex-shrink-0 border border-rose-200">
                    <AlertTriangle className="w-4.5 h-4.5 text-rose-600" />
                  </div>
                  <div>
                    <p className="font-extrabold text-[12px] text-rose-800">Kam qolgan materiallar ({lowStockItems.length})</p>
                    <p className="text-[10px] font-semibold text-rose-600 mt-0.5 leading-snug">
                      {lowStockItems.slice(0, 3).map(i => i.name).join(', ')}
                      {lowStockItems.length > 3 && ` va ${lowStockItems.length - 3} ta boshqa`}
                    </p>
                  </div>
                </div>
              </div>
            )}
            
            {/* Search */}
            <div className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                placeholder="Material nomi bo'yicha qidirish..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-12 pl-11 pr-3 rounded-xl border border-slate-200 bg-white shadow-sm text-slate-800 font-medium placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/10 transition-all text-[14px]"
              />
            </div>
            <button
              type="button"
              aria-label="Filtr"
              onClick={() => setFilterStatus(filterStatus === 'all' ? 'low' : filterStatus === 'low' ? 'ok' : 'all')}
              className="w-12 h-12 shrink-0 rounded-xl border border-slate-200 bg-white shadow-sm flex items-center justify-center text-slate-600"
            >
              <SlidersHorizontal className="w-5 h-5" />
            </button>
            </div>
            
            {/* Filter Pills */}
            <div className="flex gap-2 mt-3 overflow-x-auto scrollbar-hide pb-0.5">
              {[
                { key: 'all', label: 'Barchasi', count: items.length },
                { key: 'low', label: 'Kam qolgan', count: lowStockItems.length },
                { key: 'ok', label: 'Yetarli', count: items.length - lowStockItems.length }
              ].map((filter) => (
                <button
                  key={filter.key}
                  onClick={() => setFilterStatus(filter.key)}
                  className={`shrink-0 px-4 min-h-[44px] inline-flex items-center gap-2 rounded-full text-[13px] font-black uppercase tracking-wider whitespace-nowrap transition-all border ${
                    filterStatus === filter.key
                      ? 'bg-[#0F6B5F] text-white border-transparent shadow-md shadow-emerald-500/10'
                      : 'bg-white text-slate-500 border-slate-100 hover:border-slate-200 shadow-sm'
                  }`}
                >
                  {filter.label}
                  <span className={`px-1.5 rounded-full text-[12px] ${filterStatus === filter.key ? 'bg-white/20' : 'bg-slate-100'}`}>{filter.count}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Items List */}
        <div className="mx-4 mt-1 space-y-2.5">
          {loading ? (
             <>
               <SkeletonCard />
               <SkeletonCard />
               <SkeletonCard />
             </>
          ) : filteredItems.length > 0 ? (
            <AnimatePresence mode="popLayout">
              {filteredItems.map((item, index) => (
                <InventoryCard key={item.id} item={item} index={index} />
              ))}
            </AnimatePresence>
          ) : (
            <div className="text-center py-12 bg-slate-50/50">
              <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-sm border border-slate-100">
                <Package className="w-6 h-6 text-slate-300" />
              </div>
              <p className="text-slate-650 font-bold text-sm">Materiallar topilmadi</p>
              <p className="text-[10px] font-bold text-slate-400 mt-1 uppercase tracking-widest leading-none">Boshqa so'z bilan qidirib ko'ring</p>
            </div>
          )}
        </div>

        {/* Bottom spacing */}
        <div className="h-8" />

        {/* Add/Edit Modal - Green & Compact Redesign */}
        <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
          <DialogContent className="w-[92vw] max-w-sm max-h-[85vh] p-0 border-none rounded-[2rem] bg-white outline-none overflow-hidden flex flex-col shadow-2xl !left-[50%] !top-[50%] !translate-x-[-50%] !translate-y-[-50%]" aria-describedby={undefined}>
            
            {/* Green Gradient Header */}
            <DialogHeader className="shrink-0">
              <div className="bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 px-5 py-4 flex items-center justify-between text-white rounded-t-[2rem]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center shadow-sm text-lg">
                    📦
                  </div>
                  <div>
                    <DialogTitle className="text-[14px] font-black text-white uppercase leading-none tracking-tight">
                      {editingItem ? 'Tahrirlash' : 'Yangi material'}
                    </DialogTitle>
                    <p className="text-[8px] font-bold text-white/70 uppercase tracking-widest mt-0.5">Ombor katalogi</p>
                  </div>
                </div>
                <button 
                  onClick={() => {
                    setShowAddModal(false);
                    setEditingItem(null);
                    resetForm();
                  }} 
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center active:scale-90 transition-all border-none cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </DialogHeader>
            
            {/* Form Body - Compact Layout */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 no-scrollbar">
              {/* Name */}
              <div>
                <Label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1.5 block">Nomi</Label>
                <Input
                  placeholder="Material nomi"
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  className="h-10 rounded-xl bg-slate-50 border-none focus-visible:ring-emerald-500/10 font-bold text-slate-800 text-xs px-4"
                />
              </div>

              {/* Category */}
              <div>
                <div className="flex items-center justify-between ml-1 mb-1.5">
                  <Label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">Kategoriya / Bo'lim</Label>
                  <button
                    type="button"
                    onClick={() => setIsAddingInlineCat(!isAddingInlineCat)}
                    className="text-[9px] font-bold text-emerald-600 hover:underline cursor-pointer flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" />
                    {isAddingInlineCat ? 'Tanlash' : '+ Yangi bo\'lim'}
                  </button>
                </div>

                {isAddingInlineCat ? (
                  <div className="flex items-center gap-1.5">
                    <Input 
                      value={inlineNewCat} 
                      onChange={e => setInlineNewCat(e.target.value)} 
                      placeholder="Bo'lim nomi (masalan: Restavratsiya)..." 
                      className="h-10 rounded-xl bg-slate-50 border-none font-bold text-slate-800 text-xs px-3"
                      autoFocus
                    />
                    <Button
                      type="button"
                      onClick={() => {
                        const trimmed = inlineNewCat.trim();
                        if (trimmed) {
                          if (!categories.includes(trimmed)) {
                            const upd = [...categories, trimmed];
                            setCategories(upd);
                            try { localStorage.setItem('inventory_categories', JSON.stringify(upd)); } catch {}
                          }
                          setFormData({ ...formData, category: trimmed });
                          setInlineNewCat('');
                          setIsAddingInlineCat(false);
                        }
                      }}
                      className="h-10 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shrink-0"
                    >
                      Qo'shish
                    </Button>
                  </div>
                ) : (
                  <Select 
                    value={formData.category} 
                    onValueChange={(v) => {
                      if (v === '__ADD_NEW__') {
                        setIsAddingInlineCat(true);
                      } else {
                        setFormData({...formData, category: v});
                      }
                    }}
                  >
                    <SelectTrigger className="h-10 rounded-xl bg-slate-50 border-none font-bold text-slate-800 text-xs focus:ring-emerald-500/10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border-none shadow-2xl max-h-56">
                      {Array.from(new Set([...categories, ...items.map(i => i.category).filter(Boolean)])).map(cat => (
                        <SelectItem key={cat} value={cat} className="font-bold py-2 focus:bg-slate-50 text-xs">
                          {cat}
                        </SelectItem>
                      ))}
                      <div className="p-1 border-t border-slate-100 mt-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsAddingInlineCat(true);
                          }}
                          className="w-full py-1 px-2 text-left text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          + Yangi bo'lim
                        </button>
                      </div>
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Quantity & Unit */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1.5 block">Miqdori</Label>
                  <Input
                    type="number"
                    placeholder="0"
                    value={formData.quantity}
                    onChange={(e) => setFormData({...formData, quantity: e.target.value})}
                    className="h-10 rounded-xl bg-slate-50 border-none focus-visible:ring-emerald-500/10 font-bold text-slate-800 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1.5 block">Birligi</Label>
                  <Select 
                    value={formData.unit} 
                    onValueChange={(v) => setFormData({...formData, unit: v})}
                  >
                    <SelectTrigger className="h-10 rounded-xl bg-slate-50 border-none font-bold text-slate-800 text-xs focus:ring-emerald-500/10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border-none shadow-2xl">
                      <SelectItem value="dona" className="font-bold text-xs">dona</SelectItem>
                      <SelectItem value="quti" className="font-bold text-xs">quti</SelectItem>
                      <SelectItem value="flakon" className="font-bold text-xs">flakon</SelectItem>
                      <SelectItem value="ampula" className="font-bold text-xs">ampula</SelectItem>
                      <SelectItem value="to'plam" className="font-bold text-xs">to'plam</SelectItem>
                      <SelectItem value="pachka" className="font-bold text-xs">pachka</SelectItem>
                      <SelectItem value="gramm" className="font-bold text-xs">gramm</SelectItem>
                      <SelectItem value="ml" className="font-bold text-xs">ml</SelectItem>
                      <SelectItem value="rulon" className="font-bold text-xs">rulon</SelectItem>
                      <SelectItem value="dastak" className="font-bold text-xs">dastak</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Min Quantity & Price */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1.5 block">Min. miqdor</Label>
                  <Input
                    type="number"
                    placeholder="10"
                    value={formData.min_quantity}
                    onChange={(e) => setFormData({...formData, min_quantity: e.target.value})}
                    className="h-10 rounded-xl bg-slate-50 border-none focus-visible:ring-emerald-500/10 font-bold text-slate-800 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1.5 block">Narxi</Label>
                  <div className="relative">
                    <Input
                      type="number"
                      placeholder="0"
                      value={formData.price}
                      onChange={(e) => setFormData({...formData, price: e.target.value})}
                      className="h-10 rounded-xl bg-slate-50 border-none focus-visible:ring-emerald-500/10 font-black text-slate-800 text-xs pr-12"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[9px] font-black text-slate-400 uppercase">so'm</span>
                  </div>
                </div>
              </div>

              {/* Supplier & Location */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1.5 block">Yetkazib beruvchi</Label>
                  <Input
                    placeholder="Kompaniya nomi"
                    value={formData.supplier}
                    onChange={(e) => setFormData({...formData, supplier: e.target.value})}
                    className="h-10 rounded-xl bg-slate-50 border-none focus-visible:ring-emerald-500/10 font-bold text-slate-800 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1.5 block">Joylashuv</Label>
                  <Input
                    placeholder="Ombordagi joyi"
                    value={formData.location}
                    onChange={(e) => setFormData({...formData, location: e.target.value})}
                    className="h-10 rounded-xl bg-slate-50 border-none focus-visible:ring-emerald-500/10 font-bold text-slate-800 text-xs"
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <Label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1.5 block">Izoh</Label>
                <textarea
                  placeholder="Qo'shimcha ma'lumot..."
                  value={formData.notes}
                  onChange={(e) => setFormData({...formData, notes: e.target.value})}
                  className="w-full bg-slate-50 border-none rounded-xl p-3 text-xs font-bold text-slate-800 placeholder:text-slate-350 min-h-[60px] resize-none outline-none focus:ring-2 focus:ring-emerald-500/10"
                />
              </div>
            </div>

            {/* Actions Footer */}
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center gap-2 shrink-0 rounded-b-[2rem]">
              {editingItem && (
                <button 
                  onClick={() => handleDelete(editingItem.id)}
                  className="w-10 h-10 bg-rose-50 border border-rose-100 text-rose-500 rounded-xl flex items-center justify-center shrink-0 active:scale-95 active:bg-rose-100 transition-all cursor-pointer"
                  title="O'chirish"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <Button
                variant="ghost"
                onClick={() => {
                  setShowAddModal(false);
                  setEditingItem(null);
                  resetForm();
                }}
                className="h-10 flex-1 rounded-xl font-bold uppercase text-[10px] tracking-wider text-slate-400 hover:bg-slate-100 px-4 border-none"
              >
                Bekor
              </Button>
              <Button
                onClick={handleSave}
                disabled={saving}
                className="h-10 flex-[2] rounded-xl font-black uppercase text-xs tracking-wider border-none shadow-md bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white active:scale-95 transition-all flex items-center justify-center gap-1.5"
              >
                {saving ? '...' : <><Check className="w-4 h-4 stroke-[3]" /> Saqlash</>}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </PullToRefresh>
  );
}
