// i18n-allow: seed catalog value
export const SALES_STATUSES = ['Yangi', "Bog'lanildi", 'Tushuntirildi', "To'ladi", 'Rad etdi'];

export function ownerPhoneFallback({ userPhone, clinic } = {}) {
  const candidates = [userPhone, clinic?.phone, clinic?.owner_phone];
  for (const value of candidates) {
    const phone = String(value || '').trim();
    if (phone) return phone;
  }
  return '';
}

export function ownerNameFallback({ userName, clinic } = {}) {
  const candidates = [userName, clinic?.doctor_name, clinic?.name];
  for (const value of candidates) {
    const name = String(value || '').trim();
    if (name) return name;
  }
  return '';
}

export function remainingTrialDays(clinic, today) {
  const end = String(clinic?.trial_ends_at || clinic?.expires_at || '').slice(0, 10);
  const day = String(today || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86400000);
}

export function buildSalesLeads({ clinics = [], users = [], cardClinicIds = [], today } = {}) {
  const cards = new Set((cardClinicIds || []).map((id) => String(id)));
  const owners = new Map();
  for (const user of users) {
    const key = String(user.clinic_id || '');
    const role = String(user.role || '').toLowerCase();
    if (!owners.has(key) || role === 'admin' || role === 'owner') owners.set(key, user);
  }
  return [...clinics]
    .map((clinic) => {
      const owner = owners.get(String(clinic.id)) || {};
      return {
        clinic_id: clinic.id,
        clinic_name: clinic.name,
        created_at: clinic.created_at,
        owner_name: ownerNameFallback({ userName: owner.full_name || owner.name, clinic }),
        phone: ownerPhoneFallback({ userPhone: owner.phone, clinic }),
        signup_source: clinic.signup_source || '',
        remaining_trial_days: remainingTrialDays(clinic, today),
        card_bound: cards.has(String(clinic.id)) || Boolean(clinic.masked_pan || clinic.payment_method_id),
        // i18n-allow: seed catalog value
        sales_status: SALES_STATUSES.includes(clinic.sales_status) ? clinic.sales_status : 'Yangi',
        sales_note: String(clinic.sales_note || ''),
      };
    })
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
}
