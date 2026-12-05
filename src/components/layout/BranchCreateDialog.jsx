import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslation } from '@/i18n/LanguageContext';
import { branchDraftErrors, branchSaveErrorCode } from '@/lib/clinicBranches';

const EMPTY = { name: '', address: '', phone: '' };

export default function BranchCreateDialog({ open, onOpenChange, onCreate, branches = [] }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const close = () => {
    if (saving) return;
    setForm(EMPTY);
    setErrors({});
    onOpenChange(false);
  };

  const messageFor = (code) => {
    if (code === 'name') return t('settings.branches.nameRequired', 'Filial nomini kiriting');
    if (code === 'address') return t('settings.branches.addressRequired', 'Manzilni kiriting');
    if (code === 'phone') return t('settings.branches.phoneInvalid', 'Telefon +998 va 9 ta raqam bo‘lishi kerak');
    if (code === 'duplicate') return t('settings.branches.duplicate', 'Bu nomli filial allaqachon bor');
    if (code === 'rejected') return t('settings.branches.rejected', 'Filial qo‘shish uchun Premium tarif va administrator huquqi kerak');
    return t('common.errorSave', 'Saqlashda xatolik');
  };

  const submit = async (event) => {
    event.preventDefault();
    const fields = branchDraftErrors(form, { branches });
    if (Object.keys(fields).length) {
      setErrors(fields);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      const result = await onCreate(form);
      setForm(EMPTY);
      onOpenChange(false);
      toast.success(result?.missingTable
        ? t('settings.branches.savedLocal', 'Filial shu qurilmada saqlandi')
        : t('settings.branches.saved', 'Filial saqlandi'));
    } catch (error) {
      const code = branchSaveErrorCode(error);
      if (code === 'name' || code === 'address' || code === 'phone' || code === 'duplicate') {
        setErrors({ [code === 'duplicate' ? 'name' : code]: code });
      }
      toast.error(messageFor(code));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close(); else onOpenChange(true); }}>
      <DialogContent className="max-w-md" data-testid="branch-create-dialog">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t('settings.branches.addTitle', 'Filial qo‘shish')}</DialogTitle>
            <DialogDescription>
              {t('settings.branches.addHint', 'Nom va manzil majburiy. Telefon ixtiyoriy.')}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="branch-name">{t('settings.branches.name', 'Filial nomi')}</Label>
            <Input
              id="branch-name"
              value={form.name}
              aria-invalid={!!errors.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder={t('settings.branches.name', 'Filial nomi')}
              autoComplete="off"
            />
            {errors.name && <p className="text-xs font-medium text-red-600">{messageFor(errors.name === 'duplicate' ? 'duplicate' : 'name')}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="branch-address">{t('settings.branches.address', 'Manzil')}</Label>
            <Input
              id="branch-address"
              value={form.address}
              aria-invalid={!!errors.address}
              onChange={(event) => setForm({ ...form, address: event.target.value })}
              placeholder={t('settings.branches.address', 'Manzil')}
              autoComplete="off"
            />
            {errors.address && <p className="text-xs font-medium text-red-600">{messageFor('address')}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="branch-phone">{t('settings.branches.phone', 'Telefon')}</Label>
            <Input
              id="branch-phone"
              value={form.phone}
              aria-invalid={!!errors.phone}
              inputMode="tel"
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              placeholder="+998 XX XXX XX XX"
              autoComplete="off"
            />
            {errors.phone
              ? <p className="text-xs font-medium text-red-600">{messageFor('phone')}</p>
              : <p className="text-xs text-slate-400">{t('settings.branches.phoneOptional', 'Ixtiyoriy. +998 XX XXX XX XX')}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close} disabled={saving}>
              {t('common.cancel', 'Bekor qilish')}
            </Button>
            <Button type="submit" disabled={saving} className="bg-slate-900 text-white">
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {saving ? t('settings.branches.saving', 'Saqlanmoqda...') : t('settings.branches.add', 'Filial qo‘shish')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
