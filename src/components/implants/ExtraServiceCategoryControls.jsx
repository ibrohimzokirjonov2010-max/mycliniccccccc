import { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n/LanguageContext';
import {
  ADD_EXTRA_CATEGORY_VALUE,
  ALL_EXTRA_CATEGORY,
  MAX_EXTRA_CATEGORY_LENGTH,
  addCustomExtraCategory,
  countServicesInExtraCategory,
  defaultAssignableExtraCategory,
  deleteCustomExtraCategory,
  extraCategoryLabel,
  extraCategoryKey,
  fallbackExtraCategoryAfterDelete,
  isAllExtraCategory,
  isEditableExtraCategory,
  listExtraCategoryFilters,
  listExtraCategorySelectOptions,
  readClinicExtraCategoryState,
  renameCustomExtraCategory,
} from '@/lib/extraServiceCategories';

function categoryErrorMessage(t, error) {
  if (error === 'tooLong') return t('remaining.implants.extra.categoryTooLong', { max: MAX_EXTRA_CATEGORY_LENGTH });
  if (error === 'duplicate') return t('remaining.implants.extra.categoryDuplicate');
  if (error === 'last') return t('remaining.implants.extra.categoryLastLocked');
  if (error === 'builtin') return t('remaining.implants.extra.categoryBuiltinLocked');
  return t('remaining.implants.extra.categoryNeedName');
}

export function ExtraServiceCategorySelect({
  value,
  customCategories,
  onChange,
  onCategoriesChanged,
  services,
}) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [createdCategories, setCreatedCategories] = useState([]);
  const [pickedCategory, setPickedCategory] = useState('');
  const mergedCustom = useMemo(
    () => [...(customCategories || []), ...createdCategories],
    [customCategories, createdCategories],
  );
  const currentValue = pickedCategory || value;

  useEffect(() => {
    if (pickedCategory && value === pickedCategory) setPickedCategory('');
  }, [value, pickedCategory]);
  const options = useMemo(() => {
    const listed = listExtraCategorySelectOptions(mergedCustom);
    if (currentValue && !listed.some((cat) => extraCategoryKey(cat) === extraCategoryKey(currentValue)) && currentValue !== ADD_EXTRA_CATEGORY_VALUE) {
      return [...listed, currentValue];
    }
    return listed;
  }, [mergedCustom, currentValue]);
  const selectValue = options.find((cat) => extraCategoryKey(cat) === extraCategoryKey(currentValue))
    || currentValue
    || defaultAssignableExtraCategory(options);

  const saveNewCategory = () => {
    const result = addCustomExtraCategory(draft, { services });
    if (!result.ok) {
      toast.warning(categoryErrorMessage(t, result.error));
      return;
    }
    setDraft('');
    setCreatedCategories((prev) => (prev.includes(result.name) ? prev : [...prev, result.name]));
    setPickedCategory(result.name);
    setAdding(false);
    onCategoriesChanged?.(result.categories);
    onChange?.(result.name);
    toast.success(t('remaining.implants.extra.categoryAdded', { name: result.name }));
  };

  return (
    <div className="min-w-0 max-w-full space-y-1.5">
      <Label className="text-[10px] font-black text-slate-700 uppercase tracking-wider block">
        {t('remaining.implants.extra.category')}
      </Label>
      <Select
        value={adding ? ADD_EXTRA_CATEGORY_VALUE : selectValue}
        onValueChange={(next) => {
          if (!next) return;
          if (next === ADD_EXTRA_CATEGORY_VALUE) {
            setAdding(true);
            return;
          }
          setAdding(false);
          setPickedCategory(next);
          onChange?.(next);
        }}
      >
        <SelectTrigger className="h-10 max-w-full min-w-0 overflow-hidden bg-white border-slate-200 rounded-xl font-bold text-xs [&>span]:block [&>span]:max-w-full [&>span]:truncate">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-w-[min(calc(100vw-1.5rem),20rem)] rounded-xl font-bold text-xs">
          {options.map((cat) => {
            const label = extraCategoryLabel(cat, t);
            return (
              <SelectItem key={cat} value={cat} title={label} aria-label={label} className="max-w-full min-w-0 overflow-hidden">
                <span className="block max-w-[16rem] truncate">{label}</span>
              </SelectItem>
            );
          })}
          <SelectItem value={ADD_EXTRA_CATEGORY_VALUE} title={t('remaining.implants.extra.addCategoryOption')}>
            {t('remaining.implants.extra.addCategoryOption')}
          </SelectItem>
        </SelectContent>
      </Select>

      {adding && (
        <div className="flex items-center gap-1.5 pt-0.5">
          <Input
            value={draft}
            maxLength={MAX_EXTRA_CATEGORY_LENGTH}
            placeholder={t('remaining.implants.extra.categoryNamePlaceholder')}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                saveNewCategory();
              }
              if (e.key === 'Escape') {
                setAdding(false);
                setDraft('');
              }
            }}
            className="bg-white border-indigo-200 h-9 rounded-xl font-bold text-xs"
            autoFocus
          />
          <button
            type="button"
            onClick={saveNewCategory}
            className="h-9 w-9 shrink-0 rounded-xl bg-indigo-600 text-white flex items-center justify-center cursor-pointer"
            title={t('remaining.implants.extra.saveCategory')}
          >
            <Check className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => { setAdding(false); setDraft(''); }}
            className="h-9 w-9 shrink-0 rounded-xl border border-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
            title={t('common.cancel')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export function ExtraServiceCategoryFilters({
  selectedCategory,
  customCategories,
  services,
  onSelect,
  onCatalogChanged,
}) {
  const { t } = useTranslation();
  const [renaming, setRenaming] = useState('');
  const [renameDraft, setRenameDraft] = useState('');
  const chips = useMemo(() => listExtraCategoryFilters(customCategories), [customCategories]);
  const selectedIsEditable = isEditableExtraCategory(selectedCategory, customCategories);
  const clinicState = readClinicExtraCategoryState();

  const startRename = () => {
    setRenaming(selectedCategory);
    setRenameDraft(selectedCategory);
  };

  const saveRename = () => {
    const result = renameCustomExtraCategory(renaming, renameDraft, { services });
    if (!result.ok) {
      toast.warning(categoryErrorMessage(t, result.error));
      return;
    }
    setRenaming('');
    setRenameDraft('');
    onSelect?.(result.name);
    onCatalogChanged?.(result);
    toast.success(t('remaining.implants.extra.categoryRenamed', { name: result.name }));
  };

  const removeSelected = () => {
    const used = countServicesInExtraCategory(services, selectedCategory, clinicState);
    const fallback = fallbackExtraCategoryAfterDelete(selectedCategory, customCategories);
    const fallbackLabel = extraCategoryLabel(fallback, t);
    const selectedLabel = extraCategoryLabel(selectedCategory, t);
    const message = used > 0
      ? t('remaining.implants.extra.categoryDeleteMove', { name: selectedLabel, count: used, fallback: fallbackLabel })
      : t('remaining.implants.extra.categoryDeleteConfirm', { name: selectedLabel });
    if (!window.confirm(message)) return;
    const result = deleteCustomExtraCategory(selectedCategory, { services });
    if (!result.ok) {
      toast.warning(categoryErrorMessage(t, result.error));
      return;
    }
    onSelect?.(ALL_EXTRA_CATEGORY);
    onCatalogChanged?.(result);
    toast.success(t('remaining.implants.extra.categoryDeleted', { name: result.name }));
  };

  return (
    <div className="min-w-0 max-w-full space-y-2">
      <div className="flex w-full min-w-0 max-w-full items-center gap-1.5 flex-wrap pb-1 sm:pb-0">
        {chips.map((cat) => {
          const label = extraCategoryLabel(cat, t);
          const selected = isAllExtraCategory(cat)
            ? isAllExtraCategory(selectedCategory)
            : extraCategoryKey(selectedCategory) === extraCategoryKey(cat);
          return (
            <button
              key={cat}
              type="button"
              data-category-chip={cat}
              title={label}
              aria-label={label}
              onClick={() => onSelect?.(cat)}
              className={cn(
                'max-w-full min-w-0 truncate px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer',
                selected
                  ? 'bg-slate-900 text-white shadow-xs font-black ring-1 ring-slate-800'
                  : 'bg-slate-100/80 text-slate-700 hover:bg-slate-200/80 border border-slate-200/60',
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      {selectedIsEditable && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {renaming === selectedCategory ? (
            <>
              <Input
                value={renameDraft}
                maxLength={MAX_EXTRA_CATEGORY_LENGTH}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    saveRename();
                  }
                  if (e.key === 'Escape') setRenaming('');
                }}
                className="h-8 w-40 bg-white border-slate-200 rounded-xl font-bold text-xs"
                autoFocus
              />
              <button
                type="button"
                onClick={saveRename}
                className="h-8 px-2.5 rounded-xl bg-indigo-600 text-white text-[11px] font-black cursor-pointer"
              >
                {t('common.save')}
              </button>
              <button
                type="button"
                onClick={() => setRenaming('')}
                className="h-8 px-2.5 rounded-xl border border-slate-200 text-slate-600 text-[11px] font-bold cursor-pointer"
              >
                {t('common.cancel')}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={startRename}
                className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                {t('remaining.implants.extra.renameCategory')}
              </button>
              <button
                type="button"
                onClick={removeSelected}
                disabled={(customCategories || []).length <= 1}
                className="h-8 px-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-3 h-3" />
                {t('remaining.implants.extra.deleteCategory')}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
