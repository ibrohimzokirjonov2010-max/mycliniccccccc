import { useMemo, useState } from 'react';
import { CreditCard, LogOut, Phone, Send } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { CONSENT_VERSION } from '@/config/cardBinding';
import { requestCard, verifyCard } from '@/api/cardBindingClient';
import { applyServerSession } from '@/api/supabaseClient';
import { clearBillingSession, readBillingToken } from '@/lib/acceptServerLogin';
import { supportContacts, supportPhoneVisible } from '@/lib/supportContacts';
import {
  PAYWALL_PLANS,
  formatSom,
  isAnnualCycle,
  paywallAmount,
} from '@/lib/trialPaywall';
import { useTranslation } from '@/i18n/LanguageContext';

export default function TrialExpiryPaywall({ clinic }) {
  const { logout } = useAuth();
  const { t } = useTranslation();
  const contacts = supportContacts();
  const [plan, setPlan] = useState('pro');
  const [cycle, setCycle] = useState('month');
  const [mode, setMode] = useState('choose');
  const [card, setCard] = useState('');
  const [expiry, setExpiry] = useState('');
  const [sms, setSms] = useState('');
  const [cardToken, setCardToken] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const amount = useMemo(() => paywallAmount(plan, cycle), [plan, cycle]);
  const annual = isAnnualCycle(cycle);
  const currency = t('common.currency');

  const pay = async () => {
    if (!consent) {
      setError(t('remaining.layout.needConsent'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const token = readBillingToken();
      const verified = await verifyCard('live', { cardToken, smsCode: sms, expiry, token });
      const res = await fetch('/api/card/attach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          paywall: true,
          clinic_id: clinic?.id,
          proof: verified.proof,
          consent: true,
          consent_version: CONSENT_VERSION,
          plan,
          cycle,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(data?.message || t('remaining.layout.payFailedCard'));
        return;
      }
      if (data.session) await applyServerSession(data.session);
      clearBillingSession();
      window.location.assign('/');
    } catch (err) {
      setError(err?.message || t('remaining.layout.payFailed'));
    } finally {
      setBusy(false);
    }
  };

  const startCard = async () => {
    setBusy(true);
    setError('');
    try {
      const token = readBillingToken();
      const requested = await requestCard('live', {
        cardNumber: card.replace(/\D/g, ''),
        expiry,
        token,
      });
      setCardToken(requested.card_token);
      setMode('sms');
    } catch (err) {
      setError(err?.message || t('remaining.layout.cardRejected'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] overflow-y-auto bg-slate-950 px-4 py-8">
      <div className="mx-auto w-full max-w-3xl rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
        <h1 className="text-2xl font-black tracking-tight text-slate-900">{t('remaining.layout.trialHeading')}</h1>
        <p className="mt-3 text-sm font-medium leading-relaxed text-slate-600">
          {t('remaining.layout.trialBody')}
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {PAYWALL_PLANS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPlan(item.id)}
              className={`rounded-2xl border p-4 text-left ${plan === item.id ? 'border-teal-600 bg-teal-50' : 'border-slate-200'}`}
            >
              <p className="text-sm font-black text-slate-900">{item.name}</p>
              <p className="mt-1 text-lg font-black text-teal-700">{formatSom(item.monthly)} {t('remaining.layout.somPerMonth', { currency })}</p>
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={() => setCycle('month')} className={`rounded-2xl border px-4 py-3 text-sm font-bold ${cycle === 'month' ? 'border-teal-600 bg-teal-50' : 'border-slate-200'}`}>
            {t('remaining.layout.monthlyCycle', { amount: formatSom(paywallAmount(plan, 'month')), currency })}
          </button>
          <button type="button" onClick={() => setCycle('year')} className={`rounded-2xl border px-4 py-3 text-sm font-bold ${cycle === 'year' ? 'border-teal-600 bg-teal-50' : 'border-slate-200'}`}>
            {t('remaining.layout.yearlyCycle', { amount: formatSom(paywallAmount(plan, 'year')), currency })}
          </button>
        </div>

        <p className="mt-4 text-sm font-semibold text-slate-700">
          {t('remaining.layout.chargeNow', {
            amount: formatSom(amount),
            currency,
            renewal: annual ? t('remaining.layout.renewYearly') : t('remaining.layout.renewMonthly'),
          })}
        </p>

        {mode === 'choose' ? (
          <div className="mt-6 grid gap-3">
            <button type="button" onClick={() => setMode('card')} className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-slate-900 text-sm font-bold text-white">
              <CreditCard className="h-4 w-4" />
              {t('remaining.layout.payWithCard')}
            </button>
            <a href={contacts.url} target="_blank" rel="noreferrer" className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 text-sm font-bold text-slate-800">
              <Send className="h-4 w-4" />
              {t('remaining.layout.payViaAdmin')}
            </a>
            {supportPhoneVisible(contacts.phone) ? (
              <a href={`tel:${contacts.phone}`} className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 text-sm font-bold text-slate-700">
                <Phone className="h-4 w-4" />
                {contacts.phone}
              </a>
            ) : null}
          </div>
        ) : null}

        {mode === 'card' ? (
          <div className="mt-6 space-y-3">
            <input value={card} onChange={(e) => setCard(e.target.value)} placeholder={t('remaining.layout.cardNumber')} className="h-12 w-full rounded-xl border px-3" />
            <input value={expiry} onChange={(e) => setExpiry(e.target.value)} placeholder={t('remaining.layout.cardExpiry')} className="h-12 w-full rounded-xl border px-3" />
            <label className="flex items-start gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
              <span>
                {annual
                  ? t('remaining.layout.consentYearly')
                  : t('remaining.layout.consentMonthly')}
              </span>
            </label>
            <button type="button" disabled={busy} onClick={startCard} className="h-12 w-full rounded-2xl bg-slate-900 text-sm font-bold text-white">
              {busy ? t('remaining.layout.sending') : t('remaining.layout.getSms')}
            </button>
            <button type="button" onClick={() => setMode('choose')} className="h-10 w-full text-sm font-semibold text-slate-500">{t('common.back')}</button>
          </div>
        ) : null}

        {mode === 'sms' ? (
          <div className="mt-6 space-y-3">
            <input value={sms} onChange={(e) => setSms(e.target.value)} placeholder={t('remaining.layout.smsCode')} className="h-12 w-full rounded-xl border px-3" />
            <button type="button" disabled={busy} onClick={pay} className="h-12 w-full rounded-2xl bg-slate-900 text-sm font-bold text-white">
              {busy ? t('remaining.layout.payChecking') : t('remaining.layout.payAmount', { amount: formatSom(amount), currency })}
            </button>
            <button type="button" onClick={() => setMode('card')} className="h-10 w-full text-sm font-semibold text-slate-500">{t('common.back')}</button>
          </div>
        ) : null}

        {error ? <p className="mt-4 text-sm font-semibold text-rose-600" role="alert">{error}</p> : null}

        <button type="button" onClick={logout} className="mt-6 inline-flex h-10 items-center justify-center gap-2 text-sm font-semibold text-slate-500">
          <LogOut className="h-4 w-4" />
          {t('common.logout')}
        </button>
      </div>
    </div>
  );
}
