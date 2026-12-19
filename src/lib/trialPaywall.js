export const PAYWALL_HEADING = 'Sizning 14 kunlik vaqtingiz tugadi. Davom ettirish uchun quyidagi tariflardan birini tanlang';

export const PAYWALL_PLANS = [
  { id: 'basic', name: 'Basic', monthly: 99000 },
  { id: 'pro', name: 'Pro', monthly: 189000 },
  { id: 'premium', name: 'Premium', monthly: 349000 },
];

export function isAnnualCycle(value) {
  return ['year', 'yearly', 'annual'].includes(String(value || '').trim().toLowerCase());
}

export function paywallAmount(plan, cycle) {
  const monthly = PAYWALL_PLANS.find((row) => row.id === plan)?.monthly || 189000;
  return isAnnualCycle(cycle) ? monthly * 10 : monthly;
}

export function formatSom(value) {
  return Math.round(Number(value) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function isExpiredTrialClinic(clinic, today) {
  if (!clinic || String(clinic.status || '') !== 'Active') return false;
  const exp = String(clinic.expires_at || '').slice(0, 10);
  const day = String(today || '').slice(0, 10);
  if (!exp || !day || exp >= day) return false;
  const status = String(clinic.subscription_status || '').trim().toLowerCase();
  return status === 'trialing';
}
