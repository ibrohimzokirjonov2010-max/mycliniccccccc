const NETWORK = "Server bilan aloqa yo'q. Qayta urinib ko'ring.";

/** Every code api/auth.js or signupSession.js can return for signup-session. */
export const SIGNUP_SESSION_ERRORS = {
  bad_username: {
    message: "Bu foydalanuvchi nomini ishlatib bo'lmaydi (admin, root kabi nomlar band). Boshqasini tanlang.",
    field: 'username',
  },
  weak_password: {
    message: "Parol kamida 8 ta belgi va 1 ta raqamdan iborat bo'lsin.",
    field: 'password',
  },
  phone_format: {
    message: "Telefon +998 va 9 ta raqam bo'lishi kerak.",
    field: 'phone',
  },
  phone_taken: {
    message: 'Bu telefon band',
    field: 'phone',
  },
  consent_required: {
    message: 'Davom etish uchun rozilik kerak',
    field: 'consent',
  },
  invalid_payload: {
    message: "Ma'lumotlarni tekshiring va qayta urinib ko'ring.",
    field: 'clinicName',
  },
  too_many_requests: {
    message: "Juda ko'p urinish. 10 daqiqadan keyin qayta urinib ko'ring.",
    field: '',
  },
  forbidden_origin: {
    message: 'Saytni rasmiy manzildan oching.',
    field: '',
  },
  method_not_allowed: { message: NETWORK, field: '' },
  bad_request: { message: "Ro'yxatdan o'tish hozir ochiq emas.", field: '' },
  db_error: { message: NETWORK, field: '' },
  server_error: { message: NETWORK, field: '' },
  server_not_configured: { message: NETWORK, field: '' },
  unavailable: { message: NETWORK, field: '' },
  session_unavailable: { message: NETWORK, field: '' },
  invalid_token: { message: "Google sessiyasi tugadi. Qayta urinib ko'ring.", field: '' },
  name_required: { message: 'Ism familiyani kiriting', field: 'name' },
  signup_expired: { message: "Sessiya tugadi. Ro'yxatdan o'tishni qaytadan boshlang", field: '' },
  clinic_taken: { message: "Bu klinika nomi band. Nomni biroz o'zgartiring", field: 'clinicName' },
  username_taken: { message: 'Bu login band', field: 'username' },
  google_taken: { message: 'Bu Google hisob allaqachon ulangan', field: '' },
};

export function signupSessionFailure({ status = 0, data = null } = {}) {
  if (status === 200 && (data?.signup_token || data?.session)) return null;
  if (!status || status >= 500) {
    return { message: NETWORK, field: '', screen: 'owner' };
  }
  const known = SIGNUP_SESSION_ERRORS[data?.error];
  if (known) return { ...known, screen: 'owner' };
  return { message: "Ro'yxatdan o'tishni boshlab bo'lmadi", field: '', screen: 'owner' };
}

/** Field errors stay on the field. The banner is only for errors with no field. */
export function sessionErrorPresentation(failure) {
  if (!failure) return { banner: '', errors: {} };
  if (failure.field) return { banner: '', errors: { [failure.field]: failure.message } };
  return { banner: failure.message, errors: {} };
}

export function sessionStillValid(token, expiresAt, now = Date.now()) {
  return Boolean(token) && Number(expiresAt) > now + 5000;
}
