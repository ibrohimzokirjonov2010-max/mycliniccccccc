import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clinicIdFromAccessToken,
  clinicSessionAction,
  pickStoredSession,
} from './authSession.js';
import {
  normalizePlan,
  planAfterServerFetch,
  planAllows,
  planFromStorage,
  planRequiredFor,
  resolveClinicPlan,
  storedPlanState,
  tariffDecision,
} from './planAccess.js';

function token(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `header.${body}.sig`;
}

function stored(payload, expiresAt) {
  return JSON.stringify({
    access_token: token(payload),
    refresh_token: 'refresh',
    expires_at: expiresAt,
  });
}

test('premium is a superset of pro, including implants and branches', () => {
  assert.equal(normalizePlan('PREMIUM'), 'premium');
  assert.equal(normalizePlan('Premium'), 'premium');
  assert.equal(planAllows('premium', 'implants'), true);
  assert.equal(planAllows('premium', 'leads'), true);
  assert.equal(planAllows('premium', 'expenses'), true);
  assert.equal(planAllows('premium', 'staff'), true);
  assert.equal(planAllows('premium', 'branches'), true);
  assert.equal(planAllows('pro', 'implants'), true);
  assert.equal(planAllows('pro', 'branches'), false);
  assert.equal(planAllows('basic', 'implants'), false);
  assert.equal(planAllows('', 'implants'), false);
  assert.equal(planRequiredFor('implants'), 'pro');
  assert.equal(planRequiredFor('branches'), 'premium');
});

test('resolveClinicPlan reads plan column and logo tariff, defaulting only when both are empty', () => {
  assert.equal(resolveClinicPlan({ plan: 'premium' }), 'premium');
  assert.equal(resolveClinicPlan({ plan: 'PREMIUM' }), 'premium');
  assert.equal(resolveClinicPlan({
    plan: 'pro',
    logo: '[EXT]{"tariff":"premium"}[/EXT]https://cdn.example/logo.png',
  }), 'premium');
  assert.equal(resolveClinicPlan({ plan: 'pro' }), 'pro');
  assert.equal(resolveClinicPlan({ id: 'default_clinic' }), 'basic');
});

test('a failed or empty clinics fetch must not downgrade a known premium plan', () => {
  assert.equal(planAfterServerFetch(null, { message: 'permission denied' }, 'premium'), 'premium');
  assert.equal(planAfterServerFetch(null, null, 'premium'), 'premium');
  assert.equal(planAfterServerFetch(undefined, null, 'pro'), 'pro');
  assert.equal(planAfterServerFetch({ id: 'default_clinic', plan: 'premium' }, null, 'basic'), 'premium');
  assert.equal(planAfterServerFetch({ id: 'x', plan: 'basic' }, null, 'premium'), 'basic');
});

test('storage falls back to clinic_settings when clinic_plan was overwritten to basic', () => {
  const rows = {
    clinic_plan: 'basic',
    clinic_settings: JSON.stringify({ id: 'default_clinic', plan: 'premium' }),
  };
  assert.equal(planFromStorage((key) => rows[key] ?? null), 'premium');
  assert.equal(planFromStorage((key) => key === 'clinic_plan' ? 'premium' : null), 'premium');
  assert.equal(planFromStorage(() => null), 'basic');
});

test('a phone session without a clinic claim is re-minted, and a missing session goes to login', () => {
  const claimed = token({
    app_metadata: { clinic_id: 'default_clinic', crm_user_id: 'user-1', crm_role: 'admin' },
  });
  const bare = token({ app_metadata: { crm_user_id: 'user-1', crm_role: 'admin' } });
  assert.equal(clinicIdFromAccessToken(claimed), 'default_clinic');
  assert.equal(clinicIdFromAccessToken(bare), '');
  assert.deepEqual(clinicSessionAction(null), { action: 'login' });
  assert.deepEqual(clinicSessionAction({ access_token: '' }), { action: 'login' });
  assert.deepEqual(clinicSessionAction({ access_token: bare }), { action: 'reissue' });
  assert.deepEqual(clinicSessionAction({ access_token: claimed }), { action: 'read', clinicId: 'default_clinic' });
  assert.equal(clinicSessionAction({
    access_token: token({ app_metadata: { crm_role: 'superadmin', crm_user_id: 'superadmin' } }),
  }).action, 'read');
});

test('session storage prefers the copy that still has the clinic claim', () => {
  const withClaim = stored({
    app_metadata: { clinic_id: 'default_clinic', crm_user_id: 'user-1', crm_role: 'admin' },
  }, 100);
  const withoutClaim = stored({
    app_metadata: { crm_user_id: 'user-1', crm_role: 'admin' },
  }, 500);
  assert.equal(pickStoredSession(withoutClaim, withClaim), withClaim);
  assert.equal(pickStoredSession(withClaim, withoutClaim), withClaim);
  const older = stored({
    app_metadata: { clinic_id: 'default_clinic', crm_user_id: 'user-1', crm_role: 'admin' },
  }, 100);
  const newer = stored({
    app_metadata: { clinic_id: 'default_clinic', crm_user_id: 'user-1', crm_role: 'admin' },
  }, 200);
  assert.equal(pickStoredSession(older, newer), newer);
  assert.equal(pickStoredSession(null, null), null);
});

test('an unknown tariff does not show the upgrade screen', () => {
  const empty = storedPlanState(() => null);
  assert.equal(empty.known, false);
  assert.equal(tariffDecision(empty, 'doctor_accounts'), 'onboarding');
  const waiting = storedPlanState((key) => (key === 'current_clinic_id' ? 'clinic-1' : null));
  assert.equal(tariffDecision(waiting, 'doctor_accounts'), 'loading');
  const basic = storedPlanState((key) => {
    if (key === 'clinic_plan') return 'basic';
    if (key === 'current_clinic_id') return 'clinic-1';
    if (key === 'has_completed_onboarding') return 'true';
    return null;
  });
  assert.equal(tariffDecision(basic, 'doctor_accounts'), 'upgrade');
  const pro = storedPlanState((key) => {
    if (key === 'clinic_plan') return 'pro';
    if (key === 'current_clinic_id') return 'clinic-1';
    if (key === 'has_completed_onboarding') return 'true';
    return null;
  });
  assert.equal(tariffDecision(pro, 'doctor_accounts'), 'allow');
});
