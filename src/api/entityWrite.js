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

/** Caller already shows its own toast. Entity layer must stay quiet. */
export function writeFeedbackSilent(options) {
  return Boolean(options && typeof options === 'object' && options.silent);
}

let toastSink = null;

/** Test hook. Production uses sonner. */
export function setEntityWriteToastSink(sink) {
  toastSink = typeof sink === 'function' ? sink : null;
}

function emitWriteToast(kind, message) {
  if (toastSink) {
    toastSink(kind, message);
    return;
  }
  if (typeof window === 'undefined') return;
  if (kind === 'error') toast.error(message);
  else toast.success(message);
}

export function notifyEntityWrite(kind, error, options) {
  const message = entityWriteMessage(kind, error);
  const silent = writeFeedbackSilent(options);
  if (error && typeof error === 'object' && !silent) error.notified = true;
  if (silent) return message;
  emitWriteToast(error ? 'error' : 'success', message);
  return message;
}

/** A write that returns an error object is not a successful save. */
export function writeReturnedError(result) {
  if (!result || typeof result !== 'object') return false;
  if (result.error) return true;
  if (result.ok === false) return true;
  return false;
}

export function assertWriteSucceeded(result, message) {
  if (writeReturnedError(result)) {
    const err = new Error(String(result.error || result.message || message || translate('remaining.api.saveFailed')));
    err.code = result.code || 'save_failed';
    throw err;
  }
  return result;
}

/** Pre-read abort keeps the single prefixed message. Other errors use the caller fallback. */
export function callerWriteErrorText(error, fallback) {
  const code = String(error?.code || '');
  const message = String(error?.message || '');
  if (code === 'preread_failed' || /mavjud yozuv/.test(message)) {
    return entityWriteMessage('update', error);
  }
  return fallback;
}

/**
 * Toast text for a caller-handled write. Network, pre-read abort, and linked-record
 * failures keep their mapped copy. Raw server text stays in the console.
 */
export function userFacingWriteError(error, fallback) {
  if (isNetworkFailure(error)) return NETWORK_FAILURE_MESSAGE;
  const code = String(error?.code || '');
  const message = String(error?.message || '');
  if (code === 'preread_failed' || /mavjud yozuv/.test(message)) {
    return entityWriteMessage('update', error);
  }
  if (
    code === '23503'
    || /Bog['‘]langan/.test(message)
    || message.includes(translate('remaining.api.deleteLinkedBlocked'))
    || message.includes(translate('remaining.api.saveLinkedBlocked'))
  ) {
    return translate('remaining.api.saveLinkedBlocked');
  }
  if (code === '42501' || /permission denied/i.test(message)) return translate('remaining.api.saveNoPermission');
  if (code === '23505') return translate('remaining.api.saveDuplicate');
  const column = error?.column || missingColumnFromError(error);
  if (column) return translate('remaining.api.missingColumn', { column });
  return fallback || translate('common.saveFailedRetry');
}

/** Blank required inputs. The value is the Uzbek inline message. */
export function requiredFieldErrors(fields) {
  const errors = {};
  Object.entries(fields || {}).forEach(([key, value]) => {
    if (value == null || String(value).trim() === '') errors[key] = translate('remaining.api.requiredField');
  });
  return errors;
}
