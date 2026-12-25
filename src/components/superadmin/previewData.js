import { translate } from '@/i18n/translate';

/** Local fixture for the super-admin screen. Not production data. */
function previewT(key, fallback) {
  const value = translate(key);
  return value === key ? fallback : value;
}

const active = {
  status: 'Active',
  subscription_status: 'active',
  expires_at: '2027-12-31',
  last_payment_date: '2026-12-01',
  billing_cycle: 'month',
};

export function getPreviewClinics() {
  return [
    { id: 'ava-dent', name: 'Ava Dent', plan: 'pro', tariff: 'pro', monthly_fee: 500000, ...active },
    {
      id: 'default_clinic',
      name: 'Ibrohim Dent',
      plan: 'premium',
      tariff: 'premium',
      monthly_fee: 0,
      ...active,
      last_payment_date: '2026-11-01',
    },
    // i18n-allow: uz fallback until remaining keys merge
    { id: 'demo_clinic', name: previewT('remaining.superAdmin.demoClinic', 'Demo klinika'), plan: 'pro', tariff: 'pro', monthly_fee: 189000, ...active },
    { id: 'qa_review_0212', name: 'QA review', plan: 'basic', tariff: 'basic', monthly_fee: 99000, ...active },
    { id: 'qa_test_1811', name: 'QA test', plan: 'premium', tariff: 'premium', monthly_fee: 349000, ...active },
    {
      id: 'evrodent-demo',
      name: 'EvroDent Demo',
      plan: 'pro',
      tariff: 'pro',
      monthly_fee: 189000,
      status: 'Active',
      subscription_status: 'trialing',
      trial_ends_at: '2027-01-20',
      expires_at: '2027-01-20',
      billing_cycle: 'month',
    },
  ];
}

export function getPreviewPayments() {
  return [
    {
      id: 1,
      clinic_id: 'ava-dent',
      amount: 500000,
      months: 1,
      provider: 'manual',
      status: 'paid',
      paid_at: '2026-12-01T06:00:00.000Z',
      created_at: '2026-12-01T06:00:00.000Z',
      // i18n-allow: uz fallback until remaining keys merge
      note: previewT('remaining.superAdmin.monthlyPaymentNote', 'Oylik to\'lov'),
    },
  ];
}

export const PREVIEW_USERS = [
  { id: 'preview-ava', clinic_id: 'ava-dent', username: 'ava', name: 'Ava Admin', role: 'admin', commission_rate: 0 },
  { id: 'preview-ibrohim', clinic_id: 'default_clinic', username: 'ibrohim', name: 'Ibrohim', role: 'doctor', commission_rate: 0 },
];

export function getPreviewAds() {
  return [
    {
      id: 'preview-ad',
      // i18n-allow: uz fallback until remaining keys merge
      title: previewT('remaining.superAdmin.autumnCheckup', 'Kuzgi tekshiruv'),
      // i18n-allow: uz fallback until remaining keys merge
      description: previewT('remaining.superAdmin.freeExam', 'Bepul ko\'rik'),
      link_url: 'https://evrodent.uz',
      start_time: '08:00',
      end_time: '22:00',
      enabled: true,
      impressions: 12,
      clicks: 2,
      cta_text: previewT('remaining.superAdmin.detailsCta', 'Batafsil'),
    },
  ];
}

export const PREVIEW_CLINICS = getPreviewClinics();
export const PREVIEW_PAYMENTS = getPreviewPayments();
export const PREVIEW_ADS = getPreviewAds();
