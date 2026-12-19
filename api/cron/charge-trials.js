import { clickConfig, payWithToken } from '../_lib/click.js';
import { decodeExt, encodeExt } from '../_lib/clinicExt.js';
import { addMonths, isTrialChargeDue, tashkentToday } from '../_lib/dates.js';
import { send } from '../_lib/http.js';
import { billingCycleOf, monthsGranted, paywallAmount } from '../_lib/trialAccess.js';
import { supabaseAdmin } from '../_lib/supabaseAdmin.js';
import { PAY_TABLE } from '../_lib/payments.js';
import { isCanceledSubscription } from '../../src/lib/subscriptionCancel.js';

const MAX_ATTEMPTS = 3;

/**
 * Kunlik cron (vercel.json -> crons). GET /api/cron/charge-trials
 * Vercel CRON_SECRET env berilganda "Authorization: Bearer <CRON_SECRET>" yuboradi; bo'lmasa so'rov rad etiladi.
 *
 * Mantiq:
 *  - Faol karta tokeni (clinic_payment_methods.status='active', provider='click') bor klinikalar;
 *  - subscription_status='trialing' va trial_ends_at <= bugun (Asia/Tashkent, isTrialChargeDue) -> birinchi yechish;
 *  - faol (to'langan) klinika va expires_at <= bugun -> har oylik yechish;
 *  - bekor qilingan obuna HECH QACHON yechilmaydi (isCanceledSubscription: canceled/cancelled, har qanday registr, yoki canceled_at);
 *  - muvaffaqiyatsiz bo'lsa ertasi kuni qayta urinish; ketma-ket MAX_ATTEMPTS (3) xatodan keyin 'past_due' va to'xtatiladi;
 *  - muvaffaqiyat: subscription_status='active', expires_at = bugun + 1 oy, last_payment_date, monthly_fee;
 *  - har bir urinish subscription_payments jadvaliga ham yoziladi (SuperAdmin hisobotlari uchun);
 *  - natija noaniq (tarmoq xatosi): 'unknown' — qayta YECHILMAYDI (ikki marta yechish xavfi), qo'lda tekshiriladi.
 * Bir kunda bir klinika uchun bitta urinish (clinic_payment_charges: unique(clinic_id, attempt_date)).
 */
export default async function handler(req, res) {
  const expected = process.env.CRON_SECRET;
  if (!expected || req.headers.authorization !== `Bearer ${expected}`) {
    return send(res, 401, { ok: false, error: 'unauthorized' });
  }
  const cfg = clickConfig();
  if (!cfg.configured) return send(res, 200, { ok: true, skipped: 'click_not_configured' });
  const sb = supabaseAdmin();
  if (!sb) return send(res, 503, { ok: false, error: 'server_not_configured' });
  const out = await runCharges({ sb, cfg, pay: payWithToken, today: tashkentToday() });
  return send(res, out.status, out.body);
}

/** Sinash uchun ajratilgan asosiy mantiq (sb, pay, today inyeksiya qilinadi). */
export async function runCharges({ sb, cfg, pay, today }) {
  const summary = { today, charged: 0, failed: 0, unknown: 0, skipped: 0 };

  const { data: methods, error } = await sb
    .from('clinic_payment_methods').select('id,clinic_id,card_token').eq('status', 'active').eq('provider', 'click');
  if (error) return { status: 500, body: { ok: false, error: 'db_error' } };

  for (const pm of methods || []) {
    try {
      const { data: clinic } = await sb.from('clinics').select('id,name,logo,plan,status,expires_at').eq('id', pm.clinic_id).maybeSingle();
      if (!clinic || clinic.status === 'Inactive') { summary.skipped += 1; continue; }
      const { ext, rawLogo } = decodeExt(clinic.logo);
      // Root cause: renewDue used to treat every status except trialing/past_due/expired as billable,
      // and an empty status defaulted to active. "canceled"/"cancelled" (any case) and a canceled_at
      // stamp therefore still charged the saved card. One helper gates this charge path.
      if (isCanceledSubscription({
        status: clinic.status,
        subscription_status: ext.subscription_status,
        canceled_at: ext.canceled_at,
        cancelled_at: ext.cancelled_at,
        cancel_at_period_end: ext.cancel_at_period_end,
        ext,
      })) { summary.skipped += 1; continue; }

      const { data: prior } = await sb.from('clinic_payment_charges')
        .select('status,attempt_no,attempt_date').eq('clinic_id', clinic.id).order('created_at', { ascending: false }).limit(10);
      const charges = prior || [];
      const hasUnknown = charges.some((c) => c.status === 'unknown' || c.status === 'pending');
      // Ketma-ket xatolar: oxirgi muvaffaqiyatdan keyingilari (charges yangidan eskiga tartiblangan).
      let failedCount = 0;
      for (const c of charges) { if (c.status === 'success') break; if (c.status === 'failed') failedCount += 1; }
      const alreadyToday = charges.some((c) => c.attempt_date === today);

      const status = ext.subscription_status || 'active';
      const expiry = String(clinic.expires_at || '').slice(0, 10);
      const trialDue = status === 'trialing' && isTrialChargeDue(ext.trial_ends_at, today);
      const renewDue = status !== 'trialing' && status !== 'past_due' && status !== 'expired' && isTrialChargeDue(expiry, today);
      if (!(trialDue || renewDue) || failedCount >= MAX_ATTEMPTS || hasUnknown || alreadyToday) { summary.skipped += 1; continue; }

      const cycle = billingCycleOf({ ...clinic, ext });
      const amount = paywallAmount(ext.tariff || clinic.plan, cycle);
      const grantMonths = monthsGranted(cycle);
      const attemptNo = failedCount + 1;
      const txParam = `myclinic:${clinic.id}:${today}:${attemptNo}`;

      const { data: row, error: insErr } = await sb.from('clinic_payment_charges').insert({
        clinic_id: clinic.id, payment_method_id: pm.id, amount, status: 'pending',
        attempt_date: today, attempt_no: attemptNo, transaction_parameter: txParam,
      }).select('id').single();
      if (insErr || !row) { summary.skipped += 1; continue; } // unique buzildi — boshqa instansiya allaqachon urindi

      let result = null;
      try {
        result = await pay({ cardToken: pm.card_token, amount, transactionParameter: txParam }, cfg);
      } catch {
        await sb.from('clinic_payment_charges').update({ status: 'unknown', click_error_note: 'no_response', updated_at: new Date().toISOString() }).eq('id', row.id);
        await sb.from(PAY_TABLE).insert({ clinic_id: clinic.id, amount, months: 1, provider: 'click_card', status: 'unknown', provider_txn_id: txParam, note: 'Click javob bermadi' });
        summary.unknown += 1;
        continue;
      }

      const ok = result.error_code === 0;
      await sb.from('clinic_payment_charges').update({
        status: ok ? 'success' : 'failed',
        click_payment_id: result.payment_id != null ? String(result.payment_id) : null,
        click_error_code: result.error_code,
        click_error_note: String(result.error_note || '').slice(0, 200),
        updated_at: new Date().toISOString(),
      }).eq('id', row.id);

      await sb.from(PAY_TABLE).insert({
        clinic_id: clinic.id, amount, months: grantMonths, provider: 'click_card', status: ok ? 'paid' : 'failed', provider_txn_id: txParam,
        paid_at: ok ? new Date().toISOString() : null,
        note: ok ? `Avto-yechish (payment_id=${result.payment_id ?? ''})` : `Xato ${result.error_code}: ${String(result.error_note || '').slice(0, 120)}`,
      });

      const ledger = Array.isArray(ext.payment_ledger) ? [...ext.payment_ledger] : [];
      ledger.push({
        id: `pay_${Date.now().toString(36)}_${attemptNo}`,
        clinic_id: clinic.id, clinic_name: clinic.name, date: today, paidAt: today,
        amount, amountUzs: amount, method: 'click', status: ok ? 'paid' : 'failed',
        subscriptionStatus: ok ? 'active' : 'past_due', orderId: txParam,
        note: ok ? (trialDue ? 'Sinov tugadi: avtomatik yechish (Click)' : 'Oylik avtomatik yechish (Click)') : `Avtomatik yechish muvaffaqiyatsiz (${result.error_code})`,
        created_at: new Date().toISOString(),
      });

      if (ok) {
        const newExpiry = addMonths(today, grantMonths);
        const nextExt = { ...ext, subscription_status: 'active', billing_status: 'paid', billing_cycle: cycle, billing_period: cycle === 'year' ? 'annual' : 'monthly', charge_failures: 0, payment_provider: 'click', period_ends_at: newExpiry, payment_ledger: ledger.slice(-50) };
        await sb.from('clinics').update({ logo: encodeExt(nextExt, rawLogo), expires_at: newExpiry, last_payment_date: today, monthly_fee: amount }).eq('id', clinic.id);
        // monthly_fee is the period charge: monthly catalog price, or 10x for annual. MRR divides annual fees by 12.
        summary.charged += 1;
      } else {
        const failures = failedCount + 1;
        const nextExt = {
          ...ext, billing_status: 'failed', charge_failures: failures, payment_ledger: ledger.slice(-50),
          ...(failures >= MAX_ATTEMPTS ? { subscription_status: 'past_due' } : {}),
        };
        await sb.from('clinics').update({ logo: encodeExt(nextExt, rawLogo) }).eq('id', clinic.id);
        summary.failed += 1;
      }
    } catch {
      summary.skipped += 1;
    }
  }
  return { status: 200, body: { ok: true, ...summary } };
}
