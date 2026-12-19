import { readSession } from '../_lib/crmActor.js';
import { bodyOf, guard, send } from '../_lib/http.js';
import { runPaywallPayment } from '../_lib/paywallPay.js';
import { supabaseAdmin } from '../_lib/supabaseAdmin.js';

/**
 * POST /api/card/paywall
 * { clinic_id, proof, consent: true, consent_version, plan, cycle }
 * Expired-trial clinic binds a Click card, records auto-charge consent, charges
 * the selected monthly or annual amount, and activates only after Click succeeds.
 */
export default async function handler(req, res) {
  if (!guard(req, res, { limit: 8 })) return;
  const sb = supabaseAdmin();
  if (!sb) return send(res, 503, { ok: false, error: 'server_not_configured' });
  const session = await readSession(sb, req);
  const role = String(session?.role || '').toLowerCase();
  if (!session?.userId || !(role === 'admin' || role === 'owner' || session.admin)) {
    return send(res, 401, { ok: false, error: 'unauthorized' });
  }
  const body = bodyOf(req);
  const out = await runPaywallPayment({
    sb,
    clinicId: body.clinic_id || session.clinicId,
    actor: { userId: session.userId, clinicId: session.clinicId },
    proofToken: body.proof,
    consent: body.consent,
    consentVersion: body.consent_version,
    plan: body.plan,
    cycle: body.cycle,
  });
  return send(res, out[0], out[1]);
}
