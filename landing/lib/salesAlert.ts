/**
 * Real-time sales Telegram alert after a landing clinic registers.
 * Token and chat id stay in SALES_TELEGRAM_* env vars and are never logged.
 * Fail-open: this module never throws.
 */

import { landingT } from "./i18n";

const TELEGRAM_TIMEOUT_MS = 3000;
const HEADER = landingT("uz", "salesHeader");

export type SalesAlertInput = {
  clinicName?: string;
  ownerName?: string;
  phone?: string;
  city?: string;
  source?: string;
  trialEnd?: string;
  clinicId?: string;
  registeredAt?: Date;
};

export type SalesAlertResult = { sent: boolean; reason?: string };

export type SalesAlertEnv = Record<string, string | undefined>;

export type SalesAlertDeps = {
  env?: SalesAlertEnv;
  fetch?: typeof fetch;
  now?: Date;
  timeoutMs?: number;
};

function envOf(deps?: SalesAlertDeps): SalesAlertEnv {
  return deps?.env || process.env;
}

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function present(value: unknown) {
  return String(value ?? "").trim();
}

export function formatTashkentTimestamp(now = new Date()) {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tashkent",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(now);
  return `${formatted} (UTC+5)`;
}

export function formatSalesAlertMessage(input: SalesAlertInput = {}, now = new Date()) {
  const clinicName = present(input.clinicName) || "—";
  const ownerName = present(input.ownerName);
  const phone = present(input.phone);
  const city = present(input.city);
  const source = present(input.source) || "landing";
  const trialEnd = present(input.trialEnd);
  const clinicId = present(input.clinicId) || "—";
  const registeredAt = input.registeredAt instanceof Date ? input.registeredAt : now;

  const lines = [
    `<b>${HEADER}</b>`,
    `${landingT("uz", "salesClinic")}: ${escapeHtml(clinicName)}`,
  ];
  if (ownerName) lines.push(`${landingT("uz", "salesOwner")}: ${escapeHtml(ownerName)}`);
  if (phone) lines.push(`${landingT("uz", "salesPhone")}: ${escapeHtml(phone)}`);
  if (city) lines.push(`${landingT("uz", "salesCity")}: ${escapeHtml(city)}`);
  lines.push(`${landingT("uz", "salesSource")}: ${escapeHtml(source)}`);
  lines.push(`${landingT("uz", "salesTrial")}: ${escapeHtml(trialEnd || "—")} · ${landingT("uz", "salesTrialValue")}`);
  lines.push(`${landingT("uz", "salesTime")}: ${escapeHtml(formatTashkentTimestamp(registeredAt))}`);
  lines.push(`${landingT("uz", "salesId")}: ${escapeHtml(clinicId)}`);
  return lines.join("\n");
}

function warn(reason: string) {
  console.warn("sales telegram alert skipped", reason);
}

export async function sendSalesAlert(input: SalesAlertInput = {}, deps: SalesAlertDeps = {}): Promise<SalesAlertResult> {
  try {
    const env = envOf(deps);
    if (env.VERCEL_ENV !== "production") return { sent: false, reason: "not_production" };

    const token = String(env.SALES_TELEGRAM_BOT_TOKEN || "").trim();
    const chatId = String(env.SALES_TELEGRAM_CHAT_ID || "").trim();
    if (!token || !chatId) return { sent: false, reason: "unconfigured" };

    const fetchImpl = deps.fetch || globalThis.fetch;
    if (typeof fetchImpl !== "function") {
      warn("fetch_unavailable");
      return { sent: false, reason: "failed" };
    }

    const timeoutMs = Number(deps.timeoutMs) > 0 ? Number(deps.timeoutMs) : TELEGRAM_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: formatSalesAlertMessage(input, deps.now || new Date()),
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
        signal: controller.signal,
      });
      if (!response || !response.ok) {
        warn(`telegram_status_${response?.status || "unknown"}`);
        return { sent: false, reason: "failed" };
      }
      return { sent: true };
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    const aborted = error instanceof Error && (error.name === "AbortError" || (error as { code?: string }).code === "ABORT_ERR");
    warn(aborted ? "timeout" : "network");
    return { sent: false, reason: aborted ? "timeout" : "failed" };
  }
}
