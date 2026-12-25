import { AlertTriangle, CheckCircle2, CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { resolveClinicPlan } from '@/lib/planAccess';
import { useTranslation } from '@/i18n/LanguageContext';
import '@/components/superadmin/sa-cards.css';
import {
  PLAN_CATALOG,
  getPlanMappingNote,
  METHOD_LABELS,
  WEBHOOK_LABELS,
  catalogAmount,
  formatMoney,
  isCustomMonthly,
  resolveLifecycle,
} from '@/utils/superAdminBilling';

const chip = (active, tone) =>
  `whitespace-nowrap px-2.5 py-1 rounded-lg text-xs font-medium ${active ? tone : 'text-slate-400 hover:text-slate-200'}`;

function PlanCard({ planKey, count, customCount, billed }) {
  const { t } = useTranslation();
  const plan = PLAN_CATALOG[planKey];
  const featured = planKey === 'pro';
  return (
    <div className={`rounded-2xl border p-5 ${featured ? 'bg-[#10211f] border-teal-400/25' : 'bg-[#0e141c] border-white/[0.07]'}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          {plan.landing.join(' / ').toUpperCase() === plan.label.toUpperCase() ? null : (
            <p className="text-[11px] uppercase tracking-wide text-teal-200/80">{plan.landing.join(' / ')} → {plan.label}</p>
          )}
          <h3 className="text-lg font-semibold text-white mt-1">{t('remaining.superAdmin.planDefinition', { plan: plan.label })}</h3>
        </div>
        {featured && (
          <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-1 rounded-md bg-teal-400 text-[#04221e]">{t('remaining.superAdmin.featured')}</span>
        )}
      </div>
      <div className="mt-3 space-y-1">
        {plan.landingPrices.map((tariff) => (
          <p key={tariff.id} className="text-lg font-semibold text-white tabular-nums">
            {tariff.name} · {formatMoney(tariff.priceUzs)} <span className="text-xs font-normal text-slate-400">{t('remaining.superAdmin.uzsPerMonth')}</span>
          </p>
        ))}
        <p className="text-xs text-slate-400 tabular-nums">{t('remaining.superAdmin.manualPrice', { amount: formatMoney(plan.catalogPrice) })}</p>
      </div>
      <p className="mt-2 text-xs text-slate-400 leading-relaxed">{plan.summary}</p>
      <div className="mt-4 grid grid-cols-3 gap-2 text-[11px]">
        <div className="rounded-xl bg-black/20 px-2.5 py-2">
          <p className="text-slate-500">{t('superAdmin.clinics')}</p>
          <p className="text-white font-semibold tabular-nums">{count}</p>
        </div>
        <div className="rounded-xl bg-black/20 px-2.5 py-2">
          <p className="text-slate-500">{t('remaining.superAdmin.customPrice')}</p>
          <p className="text-teal-200 font-semibold tabular-nums">{customCount}</p>
        </div>
        <div className="rounded-xl bg-black/20 px-2.5 py-2">
          <p className="text-slate-500">{t('remaining.superAdmin.billed')}</p>
          <p className="text-white font-semibold tabular-nums">{formatMoney(billed)}</p>
        </div>
      </div>
    </div>
  );
}

export default function BillingPanel({
  clinics,
  catalogClinics,
  stats,
  ledger,
  billingSearch,
  setBillingSearch,
  billingPlan,
  setBillingPlan,
  billingLife,
  setBillingLife,
  ledgerMethod,
  setLedgerMethod,
  ledgerStatus,
  setLedgerStatus,
  onAcceptPayment,
  legacyLedger = [],
}) {
  const { t } = useTranslation();
  const attention = clinics.filter((c) => {
    const key = resolveLifecycle(c).key;
    return key === 'past_due' || key === 'expiring' || key === 'expired' || key === 'canceled';
  });

  const source = catalogClinics || clinics;
  const billed = stats.mrrByPlan || { basic: 0, pro: 0, premium: 0 };
  const planOf = (clinic) => resolveClinicPlan(clinic);
  const basicCustom = source.filter((c) => planOf(c) === 'basic' && isCustomMonthly(c)).length;
  const proCustom = source.filter((c) => planOf(c) === 'pro' && isCustomMonthly(c)).length;
  const premiumCustom = source.filter((c) => planOf(c) === 'premium' && isCustomMonthly(c)).length;

  const ledgerStatusLabel = (status) => {
    if (status === 'paid') return t('common.paid');
    if (status === 'failed') return t('remaining.superAdmin.rejected');
    if (status === 'trial') return t('remaining.superAdmin.trial');
    return t('common.pending');
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-teal-400/20 bg-teal-400/[0.06] px-4 py-3 text-xs text-teal-50/90 leading-relaxed">
        {getPlanMappingNote()}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <PlanCard planKey="basic" count={stats.basicCount} customCount={basicCustom} billed={billed.basic} />
        <PlanCard planKey="pro" count={stats.proCount} customCount={proCustom} billed={billed.pro} />
        <PlanCard planKey="premium" count={stats.premiumCount || 0} customCount={premiumCustom} billed={billed.premium} />
      </div>

      <div className="bg-[#0e141c] border border-white/[0.07] rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-300" />
            {t('remaining.superAdmin.watchClinics')}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={billingSearch}
              onChange={(e) => setBillingSearch(e.target.value)}
              placeholder={t('remaining.superAdmin.searchClinicMerchant')}
              className="h-9 w-full sm:w-56 bg-white/[0.04] border-white/10 rounded-xl text-white text-xs"
            />
            <div className="flex flex-wrap bg-black/20 p-1 rounded-xl border border-white/5">
              {[
                ['all', t('remaining.superAdmin.planFilter')],
                ['basic', 'BASIC'],
                ['pro', 'PRO'],
                ['premium', 'PREMIUM'],
              ].map(([id, label]) => (
                <button key={id} type="button" onClick={() => setBillingPlan(id)} className={chip(billingPlan === id, 'bg-white/10 text-white')}>
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap bg-black/20 p-1 rounded-xl border border-white/5">
              {[
                ['all', t('superAdmin.status')],
                ['trialing', t('remaining.superAdmin.trial')],
                ['active', t('common.active')],
                ['expiring', t('remaining.superAdmin.expiring')],
                ['past_due', t('remaining.superAdmin.pastDue')],
                ['expired', t('remaining.superAdmin.expiredShort')],
                ['canceled', t('remaining.superAdmin.lifeCanceled')],
              ].map(([id, label]) => (
                <button key={id} type="button" onClick={() => setBillingLife(id)} className={chip(billingLife === id, 'bg-teal-500/20 text-teal-100')}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {attention.length === 0 ? (
          <div className="py-8 text-center">
            <CheckCircle2 className="w-7 h-7 mx-auto text-teal-400 mb-2" />
            <p className="text-sm text-slate-200">{t('remaining.superAdmin.noWatchClinics')}</p>
            <p className="text-xs text-slate-500 mt-1">{t('remaining.superAdmin.watchClinicsHint')}</p>
          </div>
        ) : (
          <div className="sa-wrap max-md:max-h-none rounded-xl border border-white/[0.05]">
            <table className="sa-cards w-full text-left text-xs">
              <thead>
                <tr className="sticky top-0 bg-[#121920] text-[10px] uppercase tracking-wide text-slate-400">
                  <th className="py-2.5 px-3 font-medium">{t('remaining.superAdmin.clinic')}</th>
                  <th className="py-2.5 px-3 font-medium">{t('superAdmin.status')}</th>
                  <th className="py-2.5 px-3 font-medium">{t('remaining.superAdmin.provider')}</th>
                  <th className="py-2.5 px-3 font-medium">Webhook</th>
                  <th className="py-2.5 px-3 font-medium text-right">{t('remaining.superAdmin.action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {attention.map((c) => {
                  const life = resolveLifecycle(c);
                  const webhook = c.webhook_status || (
                    c.payment_method === 'payme' || c.payment_method === 'click'
                      ? 'received'
                      : (c.payme_merchant_id || c.click_service_id ? 'waiting' : 'not_configured')
                  );
                  const provider = c.payment_provider || c.payment_method || 'manual';
                  return (
                    <tr key={c.id} className="hover:bg-white/[0.02]">
                      <td className="sa-card-title py-3 px-3" data-label="">
                        <p className="font-medium text-white">{c.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono">{c.id} · {formatMoney(c.monthly_fee)} UZS{isCustomMonthly(c) ? ` · ${t('remaining.superAdmin.catalogPrice', { amount: formatMoney(catalogAmount(c.plan)) })}` : ''}</p>
                      </td>
                      <td className="py-3 px-3 text-slate-300" data-label={t('superAdmin.status')}>{life.label}</td>
                      <td className="py-3 px-3 text-slate-300" data-label={t('remaining.superAdmin.provider')}>
                        <p>{METHOD_LABELS[provider] || provider}</p>
                        <p className="text-[10px] text-slate-500">
                          Payme: {c.payme_merchant_id || '—'} · Click: {c.click_service_id || c.click_merchant_id || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-slate-300" data-label="Webhook">{WEBHOOK_LABELS[webhook] || webhook}</td>
                      <td className="py-3 px-3 text-right" data-label="">
                        <Button
                          size="sm"
                          onClick={() => onAcceptPayment(c.id)}
                          className="h-8 bg-teal-500 hover:bg-teal-400 text-[#04221e] text-xs font-semibold"
                        >
                          {t('remaining.superAdmin.acceptPayment')}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-[#0e141c] border border-white/[0.07] rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-teal-300" />
            {t('remaining.superAdmin.payments')}
          </h3>
          <div className="flex flex-wrap gap-2">
            <div className="flex flex-wrap bg-black/20 p-1 rounded-xl border border-white/5">
              {[['all', t('remaining.superAdmin.method')], ['manual', t('remaining.superAdmin.methodManual')], ['payme', 'Payme'], ['click', 'Click'], ['mock', 'Mock'], ['trial', t('remaining.superAdmin.trial')]].map(([id, label]) => (
                <button key={id} type="button" onClick={() => setLedgerMethod(id)} className={chip(ledgerMethod === id, 'bg-white/10 text-white')}>
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap bg-black/20 p-1 rounded-xl border border-white/5">
              {[['all', t('remaining.superAdmin.statusFilter')], ['paid', t('common.paid')], ['pending', t('common.pending')], ['failed', t('remaining.superAdmin.rejected')]].map(([id, label]) => (
                <button key={id} type="button" onClick={() => setLedgerStatus(id)} className={chip(ledgerStatus === id, 'bg-white/10 text-white')}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {ledger.length === 0 ? (
          <div className="py-10 text-center">
            <CreditCard className="w-7 h-7 mx-auto text-teal-800 mb-2" />
            <p className="text-sm text-slate-200">{t('remaining.superAdmin.ledgerEmpty')}</p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {t('remaining.superAdmin.ledgerEmptyHint')}
            </p>
          </div>
        ) : (
          <div className="sa-wrap rounded-xl border border-white/[0.05]">
            <table className="sa-cards w-full text-left text-xs">
              <thead>
                <tr className="sticky top-0 bg-[#121920] text-[10px] uppercase tracking-wide text-slate-400">
                  <th className="py-2.5 px-3 font-medium">{t('common.date')}</th>
                  <th className="py-2.5 px-3 font-medium">{t('remaining.superAdmin.clinic')}</th>
                  <th className="py-2.5 px-3 font-medium">{t('remaining.superAdmin.amount')}</th>
                  <th className="py-2.5 px-3 font-medium">{t('remaining.superAdmin.method')}</th>
                  <th className="py-2.5 px-3 font-medium">{t('superAdmin.status')}</th>
                  <th className="py-2.5 px-3 font-medium">{t('remaining.superAdmin.period')}</th>
                  <th className="py-2.5 px-3 font-medium">Webhook</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {ledger.map((row) => (
                  <tr key={row.id} className="hover:bg-white/[0.02]">
                    <td className="sa-card-title py-3 px-3 text-slate-300 tabular-nums" data-label="">{row.date}</td>
                    <td className="py-3 px-3" data-label={t('remaining.superAdmin.clinic')}>
                      <p className="text-white font-medium">{row.clinic_name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{row.clinic_id}</p>
                    </td>
                    <td className="py-3 px-3 text-white tabular-nums" data-label={t('remaining.superAdmin.amount')}>{formatMoney(row.amount)} UZS</td>
                    <td className="py-3 px-3 text-slate-300" data-label={t('remaining.superAdmin.method')}>{METHOD_LABELS[row.method] || row.method}</td>
                    <td className="py-3 px-3 text-slate-300" data-label={t('superAdmin.status')}>{ledgerStatusLabel(row.status)}</td>
                    <td className="py-3 px-3 text-teal-200" data-label={t('remaining.superAdmin.period')}>{row.period_label || (row.period_days ? t('remaining.superAdmin.periodDays', { days: row.period_days }) : '—')}</td>
                    <td className="py-3 px-3 text-slate-400" data-label="Webhook">{WEBHOOK_LABELS[row.webhook_status] || row.webhook_status || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {legacyLedger.length > 0 && (
        <div className="rounded-2xl border border-white/[0.07] bg-[#0e141c] p-4">
          <h3 className="text-sm font-semibold text-white">{t('remaining.superAdmin.legacyLedger')}</h3>
          <p className="mt-1 text-xs text-slate-500">{t('remaining.superAdmin.legacyLedgerHint')}</p>
          <div className="mt-3 space-y-2">
            {legacyLedger.slice(0, 8).map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.05] px-3 py-2 text-xs">
                <span className="text-slate-300">{row.clinic_name || row.clinic_id}</span>
                <span className="text-slate-400 tabular-nums">{row.date} · {formatMoney(row.amount)} UZS</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
