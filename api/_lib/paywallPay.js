import { clickConfig, payWithToken } from './click.js';
import { decodeExt, encodeExt } from './clinicExt.js';
import { addMonths, tashkentToday } from './dates.js';
import { PAY_TABLE } from './payments.js';
import { storedMonthlyFee } from './trialAccess.js';
import { verifyProof } from './proof.js';
import {
  billingCycleOf,
  isAnnualCycle,
  isExpiredTrialClinic,
  monthsGranted,
  paywallAmount,
  paywallPlan,
} from './trialAccess.js';

function fail(status, error, extra = {}) {
  return [status, { ok: false, error, ...extra }];
}

/**
 * Paywall card payment. Idempotent for the same clinic + Tashkent day.
 * Activates the clinic only after Click confirms the charge.
 */
export async function runPaywallPayment({
  sb,
  clinicId,
  actor,
  proofToken,
  consent,
  consentVersion,
  plan,
  cycle,
  pay = payWithToken,
  cfg = clickConfig(),
  now = new Date(),
} = {}) {
  if (!actor?.userId || !actor.clinicId) return fail(401, 'unauthorized');
  if (consent !== true) return fail(400, 'consent_required');
  if (!/^[\w.-]{1,40}$/.test(String(consentVersion || ''))) return fail(400, 'invalid_consent_version');

  const id = String(clinicId || actor.clinicId || '').trim().toLowerCase();
  if (!id || id !== String(actor.clinicId).trim().toLowerCase()) return fail(403, 'forbidden');

  const chosenPlan = paywallPlan(plan);
  const chosenCycle = isAnnualCycle(cycle) ? 'year' : 'month';
  const today = tashkentToday(now);

  const { data: clinic, error: clinicError } = await sb.from('clinics')
    .select('id,name,logo,plan,status,expires_at,monthly_fee,last_payment_date,created_at')
    .eq('id', id)
    .maybeSingle();
  if (clinicError || !clinic) return fail(404, 'clinic_not_found');

  const { ext, rawLogo } = decodeExt(clinic.logo);
  const view = { ...clinic, ext };

  if (String(clinic.status) === 'Active' && String(clinic.expires_at || '').slice(0, 10) >= today
    && String(ext.subscription_status || '') === 'active') {
    return [200, {
      ok: true,
      already_active: true,
      expires_at: clinic.expires_at,
      plan: ext.tariff || clinic.plan,
      billing_cycle: billingCycleOf(view),
    }];
  }

  if (!isExpiredTrialClinic(view, today) && String(ext.subscription_status || '') !== 'trialing') {
    return fail(409, 'clinic_not_eligible');
  }

  const proof = verifyProof(proofToken);
  if (!proof?.ct || !proof?.mp) return fail(400, 'invalid_or_expired_proof');
  if (proof.uid && String(proof.uid) !== String(actor.userId)) return fail(400, 'invalid_or_expired_proof');
  if (cfg.configured && proof.mock) return fail(400, 'invalid_or_expired_proof');

  const { data: existingMethods } = await sb.from('clinic_payment_methods')
    .select('id,card_token,status')
    .eq('clinic_id', id)
    .eq('status', 'active')
    .limit(1);
  let method = existingMethods?.[0] || null;
  if (!method) {
    const inserted = await sb.from('clinic_payment_methods').insert({
      clinic_id: id,
      provider: 'click',
      card_token: proof.ct,
      masked_pan: proof.mp,
      expiry: proof.ex,
      consent_at: now.toISOString(),
      consent_version: consentVersion,
      status: 'active',
    }).select('id,card_token,status').single();
    if (inserted.error) {
      if (inserted.error.code === '23505') {
        const again = await sb.from('clinic_payment_methods').select('id,card_token,status').eq('clinic_id', id).eq('status', 'active').limit(1);
        method = again.data?.[0] || null;
      }
      if (!method) return fail(inserted.error.code === '23505' ? 409 : 500, inserted.error.code === '23505' ? 'already_attached' : 'db_error');
    } else {
      method = inserted.data;
    }
  }

  const amount = paywallAmount(chosenPlan, chosenCycle);
  const months = monthsGranted(chosenCycle);
  const txParam = `myclinic:paywall:${id}:${today}:${chosenPlan}:${chosenCycle}`;

  const { data: prior } = await sb.from('clinic_payment_charges')
    .select('id,status,transaction_parameter,attempt_date')
    .eq('clinic_id', id)
    .order('created_at', { ascending: false })
    .limit(10);
  const charges = prior || [];
  const sameDay = charges.find((row) => row.attempt_date === today);
  if (sameDay?.status === 'success' && String(clinic.expires_at || '').slice(0, 10) >= today
    && String(ext.subscription_status || '') === 'active') {
    return [200, { ok: true, already_active: true, expires_at: clinic.expires_at }];
  }
  if (sameDay?.status === 'pending' || sameDay?.status === 'unknown') {
    return fail(409, 'payment_in_progress');
  }
  if (sameDay?.status === 'success') {
    return [200, { ok: true, already_active: true, expires_at: clinic.expires_at }];
  }

  const insertedCharge = await sb.from('clinic_payment_charges').insert({
    clinic_id: id,
    payment_method_id: method.id,
    amount,
    status: 'pending',
    attempt_date: today,
    attempt_no: 1,
    transaction_parameter: txParam,
  }).select('id').single();
  if (insertedCharge.error || !insertedCharge.data) {
    const raced = await sb.from('clinic_payment_charges').select('status').eq('clinic_id', id).eq('attempt_date', today).maybeSingle();
    if (raced.data?.status === 'success') {
      return [200, { ok: true, already_active: true, expires_at: clinic.expires_at }];
    }
    return fail(409, 'payment_in_progress');
  }

  if (!cfg.configured && !proof.mock) return fail(503, 'click_unavailable');

  let result = null;
  if (!cfg.configured && proof.mock) {
    result = { error_code: 0, payment_id: `mock-${today}`, error_note: 'mock' };
  } else {
    try {
      result = await pay({ cardToken: method.card_token || proof.ct, amount, transactionParameter: txParam }, cfg);
    } catch {
      await sb.from('clinic_payment_charges').update({
        status: 'unknown', click_error_note: 'no_response', updated_at: now.toISOString(),
      }).eq('id', insertedCharge.data.id);
      await sb.from(PAY_TABLE).insert({
        clinic_id: id, amount, months, provider: 'click_card', status: 'unknown',
        provider_txn_id: txParam, note: 'Click javob bermadi',
      });
      return fail(502, 'payment_unknown');
    }
  }

  const ok = result?.error_code === 0;
  await sb.from('clinic_payment_charges').update({
    status: ok ? 'success' : 'failed',
    click_payment_id: result?.payment_id != null ? String(result.payment_id) : null,
    click_error_code: result?.error_code,
    click_error_note: String(result?.error_note || '').slice(0, 200),
    updated_at: now.toISOString(),
  }).eq('id', insertedCharge.data.id);

  await sb.from(PAY_TABLE).insert({
    clinic_id: id,
    amount,
    months,
    provider: 'click_card',
    status: ok ? 'paid' : 'failed',
    provider_txn_id: txParam,
    paid_at: ok ? now.toISOString() : null,
    note: ok
      ? `Paywall ${chosenCycle === 'year' ? 'yillik' : 'oylik'} to'lov (payment_id=${result?.payment_id ?? ''})`
      : `Xato ${result?.error_code}: ${String(result?.error_note || '').slice(0, 120)}`,
  });

  if (!ok) {
    return fail(402, 'payment_failed', {
      message: "To'lov amalga oshmadi. Kartani tekshirib, qayta urinib ko'ring.",
    });
  }

  const newExpiry = addMonths(today, months);
  const ledger = Array.isArray(ext.payment_ledger) ? [...ext.payment_ledger] : [];
  ledger.push({
    id: `pay_paywall_${today}`,
    clinic_id: id,
    clinic_name: clinic.name,
    date: today,
    paidAt: today,
    amount,
    amountUzs: amount,
    months,
    method: 'click',
    status: 'paid',
    subscriptionStatus: 'active',
    orderId: txParam,
    note: chosenCycle === 'year' ? 'Yillik karta to\'lovi (Click)' : 'Oylik karta to\'lovi (Click)',
    created_at: now.toISOString(),
  });
  const nextExt = {
    ...ext,
    tariff: chosenPlan,
    plan: chosenPlan,
    subscription_status: 'active',
    billing_status: 'paid',
    billing_cycle: chosenCycle,
    billing_period: chosenCycle === 'year' ? 'annual' : 'monthly',
    charge_failures: 0,
    payment_provider: proof.mock ? 'mock' : 'click',
    payment_method: 'click',
    period_ends_at: newExpiry,
    first_charge_date: today,
    last_payment_date: today,
    masked_pan: proof.mp,
    payment_ledger: ledger.slice(-50),
    access_unlocked: true,
  };
  const updated = await sb.from('clinics').update({
    logo: encodeExt(nextExt, rawLogo),
    plan: chosenPlan,
    status: 'Active',
    expires_at: newExpiry,
    last_payment_date: today,
    monthly_fee: storedMonthlyFee(chosenPlan, chosenCycle),
  }).eq('id', id);
  if (updated.error) return fail(500, 'clinic_update_failed');

  await sb.from('legal_consents').update({ auto_charge_consent_at: now.toISOString() }).eq('clinic_id', id);

  return [200, {
    ok: true,
    expires_at: newExpiry,
    plan: chosenPlan,
    billing_cycle: chosenCycle,
    amount,
    months,
    masked_pan: proof.mp,
  }];
}
