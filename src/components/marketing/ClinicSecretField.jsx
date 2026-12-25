import { useState } from 'react';
import { Copy, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/AuthContext';
import { crmAuthApi } from '@/api/supabaseClient';
import { canRevealClinicKey, MASKED_SECRET } from '@/lib/mobileAudit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTranslation } from '@/i18n/LanguageContext';

/** Webhook key. Fully masked until the clinic owner re-enters their password. */
export default function ClinicSecretField({ label, allowRotate = false }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const allowed = canRevealClinicKey(user?.role);
  const [revealed, setRevealed] = useState('');
  const [open, setOpen] = useState(false);
  const [rotate, setRotate] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fieldLabel = label || t('remaining.ui.apiKey');

  const ask = (nextRotate) => {
    setRotate(nextRotate);
    setPassword('');
    setError('');
    setOpen(true);
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await crmAuthApi('reveal-clinic-key', { auth: true, body: { password, rotate } });
      if (result.status === 200 && result.data?.ok) {
        setRevealed(String(result.data.api_key || ''));
        setOpen(false);
        setPassword('');
        return;
      }
      if (result.status === 401) setError(t('remaining.ui.wrongPassword'));
      else if (result.status === 403) setError(t('remaining.ui.keyOwnerOnly'));
      else setError(t('remaining.ui.keyRevealFailed'));
    } finally {
      setBusy(false);
    }
  };

  const copy = () => {
    if (!revealed) return;
    navigator.clipboard.writeText(revealed);
    toast.success(t('remaining.ui.keyCopied'));
  };

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[10px] font-black uppercase text-slate-500">{fieldLabel}</span>
        {allowed && revealed ? (
          <button type="button" onClick={copy} className="flex items-center gap-1 text-xs font-bold text-indigo-600">
            <Copy className="h-3 w-3" /> {t('remaining.ui.copy')}
          </button>
        ) : null}
      </div>
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs text-slate-700" data-testid="clinic-secret">
        <span className="min-w-0 flex-1 truncate">{revealed || MASKED_SECRET}</span>
        {allowed ? (
          <button type="button" onClick={() => (revealed ? setRevealed('') : ask(false))} className="shrink-0 text-[11px] font-bold text-slate-600">
            {revealed ? t('remaining.ui.hide') : t('remaining.ui.show')}
          </button>
        ) : (
          <span className="shrink-0 text-[10px] font-semibold text-slate-400">{t('remaining.ui.ownerOnly')}</span>
        )}
      </div>
      {allowed && allowRotate ? (
        <button type="button" onClick={() => ask(true)} className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-700">
          <KeyRound className="h-3 w-3" /> {t('remaining.ui.newKey')}
        </button>
      ) : null}
      {!allowed ? (
        <p className="mt-1 text-[10px] font-semibold text-slate-500">{t('remaining.ui.keyNotSent')}</p>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>{rotate ? t('remaining.ui.newKey') : t('remaining.ui.showKey')}</DialogTitle>
            <DialogDescription>{t('remaining.ui.reenterPassword')}</DialogDescription>
          </DialogHeader>
          <Input
            type="password"
            autoComplete="current-password"
            autoCapitalize="none"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={t('common.password')}
          />
          {error ? <p className="text-xs font-semibold text-rose-600">{error}</p> : null}
          <Button type="button" disabled={busy || !password} onClick={submit} className="w-full">{busy ? t('remaining.ui.checking') : t('common.confirm')}</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
