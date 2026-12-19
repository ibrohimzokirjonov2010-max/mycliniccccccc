const SUPPORT_URL = 'https://t.me/dentist_shaxin';

function envPhone() {
  try {
    return String(import.meta.env?.VITE_SUPPORT_PHONE || '').trim();
  } catch {
    return '';
  }
}

/** Verified Telegram contact. Phone stays empty until VITE_SUPPORT_PHONE is set. */
export function supportContacts() {
  const phone = envPhone();
  return { url: SUPPORT_URL, phone };
}

export function supportPhoneVisible(phone = supportContacts().phone) {
  return Boolean(String(phone || '').trim());
}
