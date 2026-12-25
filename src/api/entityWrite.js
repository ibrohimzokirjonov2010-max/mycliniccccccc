import { toast } from 'sonner';
import { missingColumnFromError } from './missingColumn.js';
import { isNetworkFailure, NETWORK_FAILURE_MESSAGE } from '../lib/patientSave.js';
import { translate } from '../lib/appTranslate.js';

/** Toast text for a shared create/update. An error is never a success. */
export function entityWriteMessage(kind, error) {
  if (!error) return kind === 'update' ? translate('remaining.api.changeSaved') : translate('remaining.api.saved');
  if (isNetworkFailure(error)) return NETWORK_FAILURE_MESSAGE;
  const column = error.column || missingColumnFromError(error);
  if (column) return translate('remaining.api.missingColumn', { column });
  const code = String(error.code || '');
  const message = String(error.message || '');
  if (code === '42501' || /permission denied/i.test(message)) return translate('remaining.api.saveNoPermission');
  if (code === '23505') return translate('remaining.api.saveDuplicate');
  if (code === '23514') return translate('remaining.api.saveCheckFailed');
  if (code === 'preread_failed' || /mavjud yozuv/.test(message)) {
    const body = translate('settings.schedule.recordUnread');
    return `${translate('settings.schedule.saveFailedPrefix')}: ${body}`;
  }
  const clean = message.replace(/^Supabase DB Error \([^)]+\):\s*/, '').replace(/^Saqlanmadi:\s*/i, '').trim();
  return clean ? translate('remaining.api.saveFailedDetail', { detail: clean }) : translate('remaining.api.saveFailed');
}

/**
 * A PostgREST error is thrown to the form. The column is not removed and the
 * write is not retried, so a missing column cannot be saved as an empty row.
 */
export function rejectPostgrestError(error) {
  const column = missingColumnFromError(error);
  const err = new Error(error?.message || translate('remaining.api.saveFailed'));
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
    if (value == null || String(value).trim() === '') errors[key] = translate('remaining.api.requiredField');
  });
  return errors;
}
