import { useState } from 'react';
import { Building2, Check, Crown, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n/LanguageContext';
import { useClinicBranches } from '@/hooks/useClinicBranches';
import { branchDraftErrors, branchSaveErrorCode } from '@/lib/clinicBranches';
import { listSurface } from '@/lib/listSurface';
import EmptyState from '@/components/ui/EmptyState';

export default function BranchSettings() {
  const { t } = useTranslation();
  const { allowed, canSwitch, branches, active, missingTable, loading, switchTo, create, update } = useClinicBranches();
  const [form, setForm] = useState({ name: '', address: '', phone: '' });
  const [errors, setErrors] = useState({});
  const [editingId, setEditingId] = useState('');
  const [saving, setSaving] = useState(false);

  const fieldMessage = (code) => {
    if (code === 'address') return t('settings.branches.addressRequired', 'Manzilni kiriting');
    if (code === 'phone') return t('settings.branches.phoneInvalid', 'Telefon +998 va 9 ta raqam bo‘lishi kerak');
    if (code === 'duplicate') return t('settings.branches.duplicate', 'Bu nomli filial allaqachon bor');
    if (code === 'rejected') return t('settings.branches.rejected', 'Filial qo‘shish uchun Premium tarif va administrator huquqi kerak');
    return t('settings.branches.nameRequired', 'Filial nomini kiriting');
  };

  const add = async () => {
    const fields = branchDraftErrors(form, { branches });
    if (Object.keys(fields).length) {
      setErrors(fields);
      toast.error(fieldMessage(fields.name || fields.address || fields.phone));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const result = await create(form);
      setForm({ name: '', address: '', phone: '' });
      toast.success(result.missingTable
        ? t('settings.branches.savedLocal', 'Filial shu qurilmada saqlandi')
        : t('settings.branches.saved', 'Filial saqlandi'));
    } catch (error) {
      const code = branchSaveErrorCode(error);
      if (code === 'name' || code === 'address' || code === 'phone' || code === 'duplicate') {
        setErrors({ [code === 'duplicate' ? 'name' : code]: code });
      }
      toast.error(fieldMessage(code));
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async () => {
    const fields = branchDraftErrors(form, { branches, ignoreId: editingId });
    if (Object.keys(fields).length) {
      setErrors(fields);
      toast.error(fieldMessage(fields.name || fields.address || fields.phone));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const result = await update(editingId, form);
      setEditingId('');
      setForm({ name: '', address: '', phone: '' });
      toast.success(result.missingTable
        ? t('settings.branches.savedLocal', 'Filial shu qurilmada saqlandi')
        : t('settings.branches.updated', 'Filial yangilandi'));
    } catch (error) {
      const code = branchSaveErrorCode(error);
      if (code === 'name' || code === 'address' || code === 'phone' || code === 'duplicate') {
        setErrors({ [code === 'duplicate' ? 'name' : code]: code });
      }
      toast.error(fieldMessage(code));
    } finally {
      setSaving(false);
    }
  };

  if (!canSwitch) {
    return (
      <section className="min-w-0 max-w-3xl overflow-hidden rounded-2xl border border-amber-200 bg-white p-4 shadow-sm sm:p-6" data-testid="branch-upgrade">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <Crown className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-black text-slate-900">{t('settings.branches.upgradeTitle')}</h2>
            <p className="mt-1 text-sm font-medium leading-relaxed text-slate-600">{t('settings.branches.upgradeBody')}</p>
            <p className="mt-3 text-xs font-bold uppercase tracking-wide text-slate-400">PRO · BASIC</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-4xl space-y-4" data-testid="branch-settings">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0b3550] text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black text-slate-900">{t('settings.branches.title')}</h2>
              <span className="rounded-full bg-[#0b3550] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Premium</span>
            </div>
            <p className="mt-1 text-sm text-slate-500">{t('settings.branches.hint')}</p>
          </div>
        </div>
        {missingTable && (
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
            {t('settings.branches.savedLocal')}
          </p>
        )}
      </div>

      {allowed ? (
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <Input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder={t('settings.branches.name')}
              aria-label={t('settings.branches.name')}
              aria-invalid={!!errors.name}
              className="h-10"
            />
            {errors.name && <p className="mt-1 text-xs font-medium text-red-600">{fieldMessage(errors.name === 'duplicate' ? 'duplicate' : 'name')}</p>}
          </div>
          <div>
            <Input
              value={form.address}
              onChange={(event) => setForm({ ...form, address: event.target.value })}
              placeholder={t('settings.branches.address')}
              aria-label={t('settings.branches.address')}
              aria-invalid={!!errors.address}
              className="h-10"
            />
            {errors.address && <p className="mt-1 text-xs font-medium text-red-600">{fieldMessage('address')}</p>}
          </div>
          <div>
            <Input
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              placeholder="+998 XX XXX XX XX"
              aria-label={t('settings.branches.phone')}
              aria-invalid={!!errors.phone}
              className="h-10"
            />
            {errors.phone && <p className="mt-1 text-xs font-medium text-red-600">{fieldMessage('phone')}</p>}
          </div>
          {editingId ? (
            <Button type="button" onClick={saveEdit} disabled={saving} className="h-10 bg-slate-900 text-white">
              {t('settings.branches.saveEdit', 'Saqlash')}
            </Button>
          ) : (
            <Button type="button" onClick={add} disabled={saving} className="h-10 bg-slate-900 text-white">
              <Plus className="mr-1.5 h-4 w-4" />
              {t('settings.branches.add')}
            </Button>
          )}
        </div>
      </div>
      ) : (
        <p className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500">
          {t('settings.branches.adminOnly', 'Filial qo‘shish va tahrirlash faqat administrator uchun.')}
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {listSurface({ loading, count: branches.length }) === 'loading' ? (
          <EmptyState loading title="" description="" />
        ) : branches.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">{t('settings.branches.empty')}</p>
        ) : branches.map((branch) => {
          const current = branch.id === active?.id;
          return (
            <div key={branch.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-black text-slate-900">
                  {branch.name}
                  {branch.is_primary && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">{t('settings.branches.primary')}</span>}
                  {current && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{t('settings.branches.active')}</span>}
                </p>
                <p className="truncate text-xs text-slate-500">{[branch.address, branch.phone].filter(Boolean).join(' · ') || '—'}</p>
              </div>
              <div className="flex gap-2">
              {allowed && (
              <Button
                type="button"
                variant="outline"
                className="h-9"
                onClick={() => {
                  setEditingId(branch.id);
                  setErrors({});
                  setForm({ name: branch.name || '', address: branch.address || '', phone: branch.phone || '' });
                }}
              >
                <Pencil className="mr-1.5 h-4 w-4" />
                {t('settings.branches.edit', 'Tahrirlash')}
              </Button>
              )}
              <Button
                type="button"
                variant="outline"
                disabled={current}
                onClick={() => {
                  switchTo(branch.id);
                  toast.success(t('settings.branches.switched'));
                }}
                className="h-9"
              >
                {current ? <Check className="mr-1.5 h-4 w-4" /> : null}
                {current ? t('settings.branches.active') : t('settings.branches.switch')}
              </Button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
