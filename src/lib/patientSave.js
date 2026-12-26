import { userFacingWriteError } from '../api/entityWrite.js';
import { translate } from './appTranslate.js';

/** Client id reused when a patient insert is retried after a lost response. */
export function createPatientSaveId() {
  const bytes = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
    : Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);
  return `patient-${bytes}`;
}

export const NETWORK_FAILURE_MESSAGE = translate('remaining.lib.networkFailure');

/**
 * Browser fetch never received a response. PostgREST sometimes returns that
 * TypeError as error.message ("TypeError: Failed to fetch") instead of throwing.
 */
export function isNetworkFailure(error) {
  if (!error) return false;
  if (error.code === 'network') return true;
  const name = String(error.name || '');
  const message = String(error.message || '');
  if (name === 'AbortError') return false;
  if (/^TypeError:\s*Failed to fetch$/i.test(message)) return true;
  if (name === 'TypeError' && /^(Failed to fetch|Load failed|NetworkError)/i.test(message)) return true;
  if (/^Failed to fetch$/i.test(message)) return true;
  if (/^NetworkError when attempting to fetch resource/i.test(message)) return true;
  if (/^Load failed$/i.test(message)) return true;
  if (error.status === 0 && !error.code) return true;
  return false;
}

export function networkFailureError(cause) {
  const err = new Error(NETWORK_FAILURE_MESSAGE);
  err.code = 'network';
  err.name = 'TypeError';
  if (cause) err.cause = cause;
  return err;
}

export function patientSaveErrorMessage(error) {
  if (isNetworkFailure(error)) return NETWORK_FAILURE_MESSAGE;
  return userFacingWriteError(error, translate('common.saveFailedRetry'));
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 23505 on this client id means the first POST landed. A phone unique key does not. */
export function samePatientIdConflict(error, id) {
  if (!id || String(error?.code || '') !== '23505') return false;
  const detail = `${error.details || ''} ${error.detail || ''} ${error.message || ''}`;
  if (new RegExp(`Key \\(id\\)=\\(${escapeRegExp(id)}\\)`).test(detail)) return true;
  return /patients_pkey/.test(detail);
}

/**
 * What Patient.create should do when the caller already chose an id.
 * `reuse` means the row is already stored — do not insert again.
 */
export function patientCreatePlan({ id, existing, error }) {
  if (isNetworkFailure(error)) return { action: 'network' };
  if (existing && String(existing.id) === String(id)) return { action: 'reuse' };
  if (samePatientIdConflict(error, id)) return { action: 'reuse' };
  if (error) return { action: 'fail' };
  return { action: 'insert' };
}
