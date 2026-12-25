import { useEffect, useState } from 'react';
import { CreditCard } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { crmAuthApi } from '@/api/supabaseClient';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { PLAN_FEATURES, resolveClinicPlan } from '@/lib/clinicPlan';
import { subscriptionRemainingDays } from '@/lib/clinicFinance';
import {
  cancelConfirmText,
  canceledActiveText,
  isCanceledSubscription,
} from '@/lib/subscriptionCancel';
import { displayMonthlyFee, isCustomMonthly } from '@/utils/superAdminBilling';
import { useTranslation } from '@/i18n/LanguageContext';

function formatSoom(value) {
  const amount = Math.round(Number(value) || 0);
  return amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function formatExpiry(value, t) {
  if (!value) return t('settings.subscription.unlimited');
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (match) return `${match[3]}.${match[2]}.${match[1]}`;
  return String(value).slice(0, 10);
}

function errorText(status, code, t) {
  if (status === 401) return t('settings.subscription.sessionExpired');
  if (status === 403) return t('settings.subscription.ownerOnly');
  if (status === 429) return t('settings.subscription.tooMany');
  if (code === 'period_ended') return t('settings.subscription.periodEnded');
  return t('settings.subscription.updateFailed');
}

export default function TariffCard() {
  const { t } = useTranslation();
  const [clinic, setClinic] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = localStorage.getItem('current_clinic_id') || localStorage.getItem('clinic_id');
      if (!id) return;
      const row = await base44.clinic.getById(id);
      if (!cancelled) setClinic(row);
    })();
    return () => { cancelled = true; };
  }, []);

  if (!clinic) return null;

  const plan = resolveClinicPlan(clinic);
  const custom = isCustomMonthly({ ...clinic, plan });
  const fee = custom ? Number(clinic.monthly_fee) : displayMonthlyFee({ ...clinic, plan });
  const planTitle = custom ? t('settings.subscription.custom') : (plan === 'basic' ? 'BASIC' : plan === 'premium' ? 'PREMIUM' : 'PRO');
  const remaining = subscriptionRemainingDays(clinic);
  const sections = (PLAN_FEATURES[plan] || []).map((key) => t(`settings.planFeatures.${key}`));
  const canceled = isCanceledSubscription(clinic);
  const canResume = canceled && (remaining == null || remaining >= 0);
  const confirm = dialog === 'resume'
    ? t('settings.subscription.resumeConfirm')
    : cancelConfirmText(clinic);

  const applyResult = (data) => {
    setClinic((prev) => ({
      ...(prev || {}),
      subscription_status: data.subscription_status || prev?.subscription_status,
      canceled_at: data.canceled_at || '',
      cancel_at_period_end: data.cancel_at_period_end === true,
      canceled_by: data.canceled_by || '',
      ...(data.subscription_status && data.subscription_status !== 'canceled'
        ? { canceled_at: '', cancel_at_period_end: false, canceled_by: '', canceled_by_role: '', canceled_from_status: '' }
        : {}),
    }));
  };

  const submit = async () => {
    if (!dialog || busy) return;
    setBusy(true);
    try {
      const action = dialog === 'resume' ? 'resume-subscription' : 'cancel-subscription';
      const res = await crmAuthApi(action, { auth: true, body: {} });
      if (res.status !== 200 || !res.data?.ok) {
        toast.error(errorText(res.status, res.data?.error, t));
        return;
      }
      applyResult(res.data);
      toast.success(dialog === 'resume' ? t('settings.subscription.resumed') : t('settings.subscription.canceled'));
      setDialog(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" data-testid="subscription-section">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
          <CreditCard className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{t('settings.subscription.label')}</p>
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-black tracking-tight text-slate-900">
            <span>{planTitle} · {formatSoom(fee)} {t('common.currency')}</span>
            {plan === 'premium' && !custom ? (
              <span className="rounded-full bg-[#0b3550] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Premium</span>
            ) : null}
          </h2>
          <p className="mt-1 text-xs font-medium text-slate-500">
            {t('settings.subscription.monthly', { date: formatExpiry(clinic.expires_at, t) })}
            {remaining == null ? '' : remaining < 0 ? ` · ${t('settings.subscription.expired')}` : ` · ${t('settings.subscription.daysLeft', { count: remaining })}`}
          </p>
          {canceled ? (
            <p className="mt-2 text-sm font-semibold text-amber-800" data-testid="subscription-canceled-state">
              {remaining != null && remaining < 0 ? t('settings.subscription.canceledExpired') : canceledActiveText(clinic)}
            </p>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {sections.map((label) => (
          <span key={label} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
            {label}
          </span>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {canceled ? (
          canResume ? (
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl border-teal-200 text-teal-800 hover:bg-teal-50"
              data-testid="subscription-resume-button"
              onClick={() => setDialog('resume')}
            >
              {t('settings.subscription.resume')}
            </Button>
          ) : null
        ) : (
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50"
            data-testid="subscription-cancel-button"
            onClick={() => setDialog('cancel')}
          >
            {t('settings.subscription.cancel')}
          </Button>
        )}
      </div>

      <Dialog open={dialog != null} onOpenChange={(open) => { if (!open && !busy) setDialog(null); }}>
        <DialogContent className="max-w-md rounded-2xl" data-testid="subscription-cancel-dialog">
          <DialogHeader>
            <DialogTitle>{dialog === 'resume' ? t('settings.subscription.resumeTitle') : t('settings.subscription.cancel')}</DialogTitle>
            <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">EvroDent</p>
            <DialogDescription data-testid="subscription-cancel-copy">{confirm}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" className="rounded-xl" disabled={busy} onClick={() => setDialog(null)}>
              {t('common.close')}
            </Button>
            <Button
              type="button"
              className={dialog === 'resume' ? 'rounded-xl bg-teal-700 hover:bg-teal-800' : 'rounded-xl bg-rose-600 hover:bg-rose-700'}
              disabled={busy}
              onClick={submit}
            >
              {busy ? t('settings.subscription.saving') : dialog === 'resume' ? t('settings.subscription.resume') : t('settings.subscription.cancel')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
