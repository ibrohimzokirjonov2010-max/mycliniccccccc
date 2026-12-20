/**
 * Real-time sales Telegram alert after a clinic registers.
 * Token and chat id stay in SALES_TELEGRAM_* env vars and are never logged.
 * Fail-open: this module never throws.
 */

const TELEGRAM_TIMEOUT_MS = 3000;
const HEADER = "Yangi klinika ro'yxatdan o'tdi";

function envOf(deps) {
  return deps?.env || process.env;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function present(value) {
  const text = String(value ?? '').trim();
  return text || '';
}

export function formatTashkentTimestamp(now = new Date()) {
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tashkent',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now);
  return `${formatted} (UTC+5)`;
}

export function formatSalesAlertMessage(input = {}, now = new Date()) {
  const clinicName = present(input.clinicName) || '—';
  const ownerName = present(input.ownerName);
  const phone = present(input.phone);
  const city = present(input.city);
  const source = present(input.source) || 'web';
  const trialEnd = present(input.trialEnd);
  const clinicId = present(input.clinicId) || '—';
  const registeredAt = input.registeredAt instanceof Date ? input.registeredAt : now;

  const lines = [
    `<b>${HEADER}</b>`,
    `Klinika: ${escapeHtml(clinicName)}`,
  ];
  if (ownerName) lines.push(`Egasi: ${escapeHtml(ownerName)}`);
  if (phone) lines.push(`Telefon: ${escapeHtml(phone)}`);
  if (city) lines.push(`Shahar: ${escapeHtml(city)}`);
  lines.push(`Manba: ${escapeHtml(source)}`);
  lines.push(`Sinov: ${escapeHtml(trialEnd || '—')} · 14 kunlik Pro sinov`);
  lines.push(`Vaqt: ${escapeHtml(formatTashkentTimestamp(registeredAt))}`);
  lines.push(`ID: ${escapeHtml(clinicId)}`);
  return lines.join('\n');
}

function warn(reason) {
  console.warn('sales telegram alert skipped', reason);
}

/**
 * @param {object} input
 * @param {{ env?: NodeJS.ProcessEnv, fetch?: typeof fetch, now?: Date, timeoutMs?: number }} [deps]
 * @returns {Promise<{ sent: boolean, reason?: string }>}
 */
export async function sendSalesAlert(input = {}, deps = {}) {
  try {
    const env = envOf(deps);
    if (env.VERCEL_ENV !== 'production') return { sent: false, reason: 'not_production' };

    const token = String(env.SALES_TELEGRAM_BOT_TOKEN || '').trim();
    const chatId = String(env.SALES_TELEGRAM_CHAT_ID || '').trim();
    if (!token || !chatId) return { sent: false, reason: 'unconfigured' };

    const fetchImpl = deps.fetch || globalThis.fetch;
    if (typeof fetchImpl !== 'function') {
      warn('fetch_unavailable');
      return { sent: false, reason: 'failed' };
    }

    const timeoutMs = Number(deps.timeoutMs) > 0 ? Number(deps.timeoutMs) : TELEGRAM_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: formatSalesAlertMessage(input, deps.now || new Date()),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        signal: controller.signal,
      });
      if (!response || !response.ok) {
        warn(`telegram_status_${response?.status || 'unknown'}`);
        return { sent: false, reason: 'failed' };
      }
      return { sent: true };
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    const aborted = error?.name === 'AbortError' || error?.code === 'ABORT_ERR';
    warn(aborted ? 'timeout' : 'network');
    return { sent: false, reason: aborted ? 'timeout' : 'failed' };
  }
}
