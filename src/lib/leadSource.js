/**
 * One lead field, `source`, drives both the icon and the chip.
 *
 * The mobile inbox used to read `lead.source` twice with two different rules:
 * the chip printed the raw string, and the icon treated every value that was
 * not Instagram as Facebook. A stored source of "TELEGRAM" therefore showed a
 * Facebook glyph next to a TELEGRAM chip. Desktop used a third matcher in
 * LeadSourceIcon (substring tokens such as "fb", "ig", "meta", "wa") and, when
 * `source` was empty, labeled the row "Facebook Ads".
 *
 * Short aliases match whole tokens only, so "digital" is not Instagram and
 * "forward" is not WhatsApp.
 */

const SHORT_TOKEN = {
  ig: 'instagram',
  fb: 'facebook',
  tg: 'telegram',
  wa: 'whatsapp',
  tt: 'tiktok',
};

const PHRASES = [
  ['instagram', ['instagram', 'insta']],
  ['facebook', ['facebook']],
  ['telegram', ['telegram']],
  ['whatsapp', ['whatsapp']],
  ['tiktok', ['tiktok', 'tik tok']],
  ['website', ['website', 'landing', 'sayt', 'google', 'seo']],
  ['phone', ['phone', 'telefon', "qo'ng'iroq", 'qongiroq']],
  ['manual', ['manual', 'import', 'csv', 'excel', 'tavsiya']],
];

export const SOURCE_KEYS = [
  'facebook',
  'instagram',
  'telegram',
  'website',
  'phone',
  'manual',
  'whatsapp',
  'tiktok',
  'unknown',
];

const LABELS = {
  uz: {
    all: 'Barchasi',
    facebook: 'Facebook',
    instagram: 'Instagram',
    telegram: 'Telegram',
    website: 'Sayt',
    phone: 'Telefon',
    manual: "Qo'lda",
    whatsapp: 'WhatsApp',
    tiktok: 'TikTok',
    unknown: "Noma'lum",
    search: 'Ism yoki telefon',
  },
  ru: {
    all: 'Все',
    facebook: 'Facebook',
    instagram: 'Instagram',
    telegram: 'Telegram',
    website: 'Сайт',
    phone: 'Телефон',
    manual: 'Вручную',
    whatsapp: 'WhatsApp',
    tiktok: 'TikTok',
    unknown: 'Неизвестно',
    search: 'Имя или телефон',
  },
  en: {
    all: 'All',
    facebook: 'Facebook',
    instagram: 'Instagram',
    telegram: 'Telegram',
    website: 'Website',
    phone: 'Phone',
    manual: 'Manual',
    whatsapp: 'WhatsApp',
    tiktok: 'TikTok',
    unknown: 'Unknown',
    search: 'Name or phone',
  },
};

function dictionary(language) {
  if (language === 'ru') return LABELS.ru;
  if (language === 'en') return LABELS.en;
  return LABELS.uz;
}

export function sourceLabel(key, language = 'uz') {
  const dict = dictionary(language);
  return dict[key] || dict.unknown;
}

export function searchPlaceholder(language = 'uz') {
  return dictionary(language).search;
}

function tokensOf(value) {
  return String(value || '').toLowerCase().split(/[^a-z0-9+']+/).filter(Boolean);
}

/**
 * @param {unknown} source the lead's `source` column only
 * @returns {{ key: string, raw: string }}
 */
export function resolveLeadSource(source) {
  const raw = String(source ?? '').trim();
  const folded = raw.toLowerCase();
  if (!folded) return { key: 'unknown', raw };

  const tokens = tokensOf(folded);
  for (const token of tokens) {
    if (SHORT_TOKEN[token]) return { key: SHORT_TOKEN[token], raw };
  }

  for (const [key, phrases] of PHRASES) {
    if (phrases.some((phrase) => folded.includes(phrase))) return { key, raw };
  }

  if (tokens.includes('call')) return { key: 'phone', raw };
  if (tokens.includes('web') || tokens.includes('site')) return { key: 'website', raw };
  if (tokens.includes('meta')) return { key: 'facebook', raw };

  return { key: 'unknown', raw };
}

/**
 * Show a shouted all-caps name in normal case. Mixed-case names stay as typed.
 * Tokens that contain a digit (E2E, 0812) keep their stored letters.
 */
export function displayLeadName(name) {
  const raw = String(name || '').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  const letters = raw.replace(/[^\p{L}]/gu, '');
  if (!letters) return raw;
  const upper = letters.toLocaleUpperCase('uz-UZ');
  const lower = letters.toLocaleLowerCase('uz-UZ');
  if (letters !== upper || letters === lower) return raw;
  return raw.split(' ').map((word) => {
    if (/\d/.test(word)) return word;
    const wordLower = word.toLocaleLowerCase('uz-UZ');
    return wordLower.charAt(0).toLocaleUpperCase('uz-UZ') + wordLower.slice(1);
  }).join(' ');
}

/** Same inbox membership the mobile list used before search was added. */
export function isMarketingInboxLead(lead) {
  const src = String(lead?.source || '').toLowerCase();
  const formData = lead?.form_data;
  let hasForm = false;
  if (formData && typeof formData === 'object') hasForm = Object.keys(formData).length > 0;
  else if (typeof formData === 'string' && formData.trim()) hasForm = true;
  return src.includes('ads')
    || src.includes('facebook')
    || src.includes('instagram')
    || src.includes('telegram')
    || src.includes('website')
    || src.includes('sayt')
    || src.includes('import')
    || src.includes('csv')
    || Boolean(lead?.ad_name)
    || hasForm;
}

export function presentSourceKeys(leads) {
  const found = new Set();
  for (const lead of leads || []) found.add(resolveLeadSource(lead?.source).key);
  return SOURCE_KEYS.filter((key) => found.has(key));
}

function matchesNameOrPhone(lead, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  const name = String(lead?.name || lead?.full_name || '').toLowerCase();
  const phone = String(lead?.phone || '').toLowerCase();
  if (name.includes(q) || phone.includes(q)) return true;
  const digits = q.replace(/\D/g, '');
  if (!digits) return false;
  return phone.replace(/\D/g, '').includes(digits);
}

/**
 * Client-side filter over an already loaded list. No query is issued.
 * `inboxOnly` keeps the mobile marketing inbox predicate.
 */
export function filterMarketingLeads(leads, { query = '', sourceKey = 'all', inboxOnly = false } = {}) {
  const key = sourceKey || 'all';
  return (leads || []).filter((lead) => {
    if (inboxOnly && !isMarketingInboxLead(lead)) return false;
    if (key !== 'all' && resolveLeadSource(lead?.source).key !== key) return false;
    return matchesNameOrPhone(lead, query);
  });
}
