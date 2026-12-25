import { toast } from 'sonner';
import { missingColumnFromError } from './missingColumn.js';
import { isNetworkFailure, NETWORK_FAILURE_MESSAGE } from '../lib/patientSave.js';
import { lookupTranslation } from '../i18n/lookup.js';
import uz from '../i18n/translations/uz.json' with { type: 'json' };
import ru from '../i18n/translations/ru.json' with { type: 'json' };
import en from '../i18n/translations/en.json' with { type: 'json' };

const translations = { uz, ru, en };

function currentLanguage() {
  if (typeof localStorage === 'undefined') return 'uz';
  return localStorage.getItem('app_language') || 'uz';
}

function scheduleText(key, fallback) {
  const dict = translations[currentLanguage()] || translations.uz;
  return lookupTranslation(dict, key, undefined, fallback);
}

/** Toast text for a shared create/update. An error is never a success. */
export function entityWriteMessage(kind, error) {
  if (!error) return kind === 'update' ? "O'zgarish saqlandi" : 'Saqlandi';
  if (isNetworkFailure(error)) return NETWORK_FAILURE_MESSAGE;
  const column = error.column || missingColumnFromError(error);
  if (column) return `Saqlanmadi: «${column}» ustuni bazada yo'q`;
  const code = String(error.code || '');
  const message = String(error.message || '');
  if (code === '42501' || /permission denied/i.test(message)) return "Saqlanmadi: bu jadvalga ruxsat yo'q";
  if (code === '23505') return "Saqlanmadi: bu ma'lumot allaqachon mavjud";
  if (code === '23514') return "Saqlanmadi: maydon tekshiruvdan o'tmadi";
  if (code === 'preread_failed' || /mavjud yozuv/.test(message)) {
    const body = scheduleText('settings.schedule.recordUnread', "mavjud yozuv o'qilmadi");
    return `${scheduleText('settings.schedule.saveFailedPrefix', 'Saqlanmadi')}: ${body}`;
  }
  const clean = message.replace(/^Supabase DB Error \([^)]+\):\s*/, '').replace(/^Saqlanmadi:\s*/i, '').trim();
  return clean ? `Saqlanmadi: ${clean}` : 'Saqlanmadi';
}

/**
 * A PostgREST error is thrown to the form. The column is not removed and the
 * write is not retried, so a missing column cannot be saved as an empty row.
 */
export function rejectPostgrestError(error) {
  const column = missingColumnFromError(error);
  const err = new Error(error?.message || 'Saqlanmadi');
  err.code = error?.code || 'save_failed';
  if (column) err.column = column;
  if (error?.details) err.details = error.details;
  if (error?.hint) err.hint = error.hint;
  return err;
}

export function notifyEntityWrite(kind, error) {
  const message = entityWriteMessage(kind, error);
  if (error && typeof error === 'object') error.notified = true;
  if (typeof window === 'undefined') return message;
  if (error) toast.error(message);
  else toast.success(message);
  return message;
}

/** Blank required inputs. The value is the Uzbek inline message. */
export function requiredFieldErrors(fields) {
  const errors = {};
  Object.entries(fields || {}).forEach(([key, value]) => {
    if (value == null || String(value).trim() === '') errors[key] = "To'ldirish shart";
  });
  return errors;
}
