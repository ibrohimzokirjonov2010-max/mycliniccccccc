import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  assertWriteSucceeded,
  callerWriteErrorText,
  entityWriteMessage,
  userFacingWriteError,
  notifyEntityWrite,
  rejectPostgrestError,
  requiredFieldErrors,
  setEntityWriteToastSink,
  writeReturnedError,
} from './entityWrite.js';
import { NETWORK_FAILURE_MESSAGE } from '../lib/patientSave.js';
import { translate } from '../i18n/translate.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('a PGRST204 error is thrown and is not turned into a successful save', () => {
  const error = rejectPostgrestError({
    code: 'PGRST204',
    message: "Could not find the 'notes' column of 'technicians' in the schema cache",
  });
  assert.equal(error.code, 'PGRST204');
  assert.equal(error.column, 'notes');
  assert.match(entityWriteMessage('create', error), /Saqlanmadi/);
  assert.match(entityWriteMessage('create', error), /notes/);
  assert.doesNotMatch(entityWriteMessage('create', null), /Saqlanmadi/);

  let thrown = null;
  try {
    throw error;
  } catch (err) {
    thrown = err;
  }
  assert.equal(thrown, error);
  assert.equal(thrown.column, 'notes');
});

test('permission denied and a blank required field stay visible', () => {
  const denied = rejectPostgrestError({
    code: '42501',
    message: 'permission denied for table appointments',
  });
  assert.match(entityWriteMessage('update', denied), /ruxsat yo'q/);
  const fields = requiredFieldErrors({ name: '   ', patient_id: '', recall_date: '2026-12-07' });
  assert.equal(fields.name, "To'ldirish shart");
  assert.equal(fields.patient_id, "To'ldirish shart");
  assert.equal(fields.recall_date, undefined);
  assert.equal(entityWriteMessage('create', new TypeError('Failed to fetch')), NETWORK_FAILURE_MESSAGE);
  assert.equal(entityWriteMessage('create', { message: 'TypeError: Failed to fetch' }), NETWORK_FAILURE_MESSAGE);
});

test('a failed notes pre-read prefixes the save toast once', () => {
  const unread = Object.assign(new Error("mavjud yozuv o'qilmadi"), { code: 'preread_failed' });
  const toast = entityWriteMessage('update', unread);
  assert.equal(toast, "Saqlanmadi: mavjud yozuv o'qilmadi");
  assert.equal(toast.match(/Saqlanmadi/g)?.length, 1);

  const alreadyPrefixed = Object.assign(new Error("Saqlanmadi: mavjud yozuv o'qilmadi"), { code: 'preread_failed' });
  assert.equal(entityWriteMessage('update', alreadyPrefixed), "Saqlanmadi: mavjud yozuv o'qilmadi");
});

function collectToasts() {
  const seen = [];
  setEntityWriteToastSink((kind, message) => seen.push({ kind, message }));
  return seen;
}

test('a default entity write still toasts once, and silent leaves the toast to the caller', () => {
  const seen = collectToasts();
  notifyEntityWrite('update', null);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].kind, 'success');

  seen.length = 0;
  notifyEntityWrite('update', null, { silent: true });
  assert.equal(seen.length, 0);

  const failed = Object.assign(new Error('permission denied'), { code: '42501' });
  notifyEntityWrite('update', failed, { silent: true });
  assert.equal(seen.length, 0);
  assert.equal(failed.notified, undefined);

  setEntityWriteToastSink(null);
});

test('schedule save shows one toast on success, error, and pre-read abort', () => {
  const seen = [];
  const callerToast = (kind, message) => seen.push({ kind, message });
  setEntityWriteToastSink((kind, message) => seen.push({ kind, message }));

  const save = (error) => {
    seen.length = 0;
    notifyEntityWrite('update', error, { silent: true });
    if (!error) callerToast('success', translate('settings.schedule.saved'));
    else callerToast('error', callerWriteErrorText(error, translate('settings.schedule.saveError')));
    return seen;
  };

  const success = save(null);
  assert.equal(success.length, 1);
  assert.equal(success[0].kind, 'success');
  assert.equal(success[0].message, translate('settings.schedule.saved'));

  const failed = save(Object.assign(new Error('permission denied'), { code: '42501' }));
  assert.equal(failed.length, 1);
  assert.equal(failed[0].kind, 'error');
  assert.equal(failed[0].message, translate('settings.schedule.saveError'));

  const unread = Object.assign(new Error("mavjud yozuv o'qilmadi"), { code: 'preread_failed' });
  const aborted = save(unread);
  assert.equal(aborted.length, 1);
  assert.equal(aborted[0].kind, 'error');
  assert.equal(aborted[0].message, "Saqlanmadi: mavjud yozuv o'qilmadi");
  assert.equal(aborted[0].message.match(/Saqlanmadi/g)?.length, 1);

  setEntityWriteToastSink(null);
});

test('a rejected or error write never counts as success', async () => {
  const seen = [];
  const toastSuccess = (message) => seen.push({ kind: 'success', message });
  const toastError = (message) => seen.push({ kind: 'error', message });

  const savePermissions = async (write) => {
    seen.length = 0;
    try {
      const saved = await write();
      assertWriteSucceeded(saved);
      if (!saved?.id) throw new Error('missing id');
      toastSuccess(translate('settings.roles.saved'));
    } catch (error) {
      toastError(error?.message || translate('common.errorSave'));
    }
    return seen;
  };

  const rejected = await savePermissions(async () => {
    throw new TypeError('Failed to fetch');
  });
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].kind, 'error');
  assert.equal(rejected.some((row) => row.kind === 'success'), false);

  const returned = await savePermissions(async () => ({ error: 'network', ok: false }));
  assert.equal(returned.length, 1);
  assert.equal(returned[0].kind, 'error');
  assert.equal(writeReturnedError({ error: 'network' }), true);

  const ok = await savePermissions(async () => ({ id: 'user-1' }));
  assert.equal(ok.length, 1);
  assert.equal(ok[0].kind, 'success');
});

test('silent callers await the write and toast success only after it resolves', () => {
  const roles = read('../components/settings/StaffRolesPanel.jsx');
  const client = read('./base44Client.jsx');
  const recall = read('../pages/RecallSystem.jsx');
  assert.match(roles, /await base44\.auth\.updateUser\(user\.id, rest, \{ silent: true \}\)/);
  assert.match(roles, /assertWriteSucceeded\(saved\)/);
  assert.match(roles, /toast\.success\(t\('settings\.roles\.saved'\)\)/);
  assert.ok(roles.indexOf('await base44.auth.updateUser') < roles.indexOf("toast.success(t('settings.roles.saved'))"));
  assert.match(roles, /catch \(error\) \{[\s\S]*toast\.error/);
  assert.match(client, /throw error;/);
  assert.doesNotMatch(client, /if \(options\?\.silent\) throw error;\s*return sanitizeUser\(writeData\)/);
  assert.doesNotMatch(recall, /Recall\.update\([^)]+silent: true \}\)\)\.catch\(\(\) => \{\}\)/);
});

test('caller write errors hide raw server text and keep mapped messages', () => {
  const raw = Object.assign(new Error('mock write failure'), { code: 'save_failed' });
  assert.equal(userFacingWriteError(raw, translate('common.saveFailedRetry')), translate('common.saveFailedRetry'));
  assert.doesNotMatch(userFacingWriteError(raw, translate('common.saveFailedRetry')), /mock write failure/);
  assert.equal(userFacingWriteError(new TypeError('Failed to fetch'), translate('common.saveFailedRetry')), NETWORK_FAILURE_MESSAGE);
  const unread = Object.assign(new Error("mavjud yozuv o'qilmadi"), { code: 'preread_failed' });
  assert.equal(userFacingWriteError(unread, translate('common.saveFailedRetry')), "Saqlanmadi: mavjud yozuv o'qilmadi");
  const linked = Object.assign(new Error('insert or update violates foreign key'), { code: '23503' });
  assert.equal(userFacingWriteError(linked, translate('common.saveFailedRetry')), translate('remaining.api.saveLinkedBlocked'));
});

test('partial payment and implant follow-up failures show a warning toast', () => {
  const payments = read('../pages/Payments.jsx');
  const mobilePayments = read('../pages/MobilePaymentsV2.jsx');
  const wizard = read('../components/patients/NewPatientFlow.jsx');
  const quick = read('../components/patients/QuickPatientModal.jsx');
  assert.match(payments, /payments\.balanceUpdateFailed/);
  assert.match(payments, /toast\.warning\(t\('payments\.balanceUpdateFailed'\)\)/);
  assert.match(payments, /payments\.planUpdateFailed/);
  assert.match(payments, /toast\.warning\(t\('payments\.planUpdateFailed'\)\)/);
  assert.doesNotMatch(payments, /silent: true \}\)\.catch\(\(\) => \{\}\)/);
  assert.match(mobilePayments, /toast\.warning\(t\('payments\.planUpdateFailed'\)\)/);
  assert.match(mobilePayments, /toast\.warning\(t\('payments\.balanceUpdateFailed'\)\)/);
  assert.match(mobilePayments, /userFacingWriteError\(error, t\('common\.saveFailedRetry'\)\)/);
  assert.equal(
    userFacingWriteError(new TypeError('Failed to fetch'), translate('common.saveFailedRetry')),
    NETWORK_FAILURE_MESSAGE,
  );
  assert.match(wizard, /patients\.wizard\.implantRecordFailed/);
  assert.match(wizard, /toast\.warning\(t\('patients\.wizard\.implantRecordFailed'\)\)/);
  assert.match(quick, /NewPatientFlow/);
  assert.match(wizard, /Implant\.create\([\s\S]*\{ silent: true \}/);
  assert.match(wizard, /toast\.warning\(t\('patients\.quick\.implantRecordFailed'\)\)/);
  assert.equal(translate('payments.balanceUpdateFailed'), "To'lov saqlandi, lekin bemor balansi yangilanmadi");
  assert.equal(translate('payments.planUpdateFailed'), "To'lov saqlandi, lekin davolash rejasi yangilanmadi");
  assert.equal(translate('patients.wizard.implantRecordFailed'), "Bemor saqlandi, lekin implant yozuvi yaratilmadi");
});

test('staff, profile, and category saves show one translated toast', () => {
  const roles = read('../components/settings/StaffRolesPanel.jsx');
  const staff = read('../pages/Staff.jsx');
  const settings = read('../pages/Settings.jsx');
  const mobile = read('../pages/MobileSettings.jsx');
  const cases = read('../pages/Cases.jsx');
  const mobileCases = read('../pages/MobileCases.jsx');
  const planModal = read('../components/treatments/TreatmentPlanModal.jsx');
  const payroll = read('../pages/Payroll.jsx');
  assert.match(roles, /userFacingWriteError\(error, t\('common\.saveFailedRetry'\)\)/);
  assert.doesNotMatch(roles, /error\?\.message/);
  assert.match(staff, /userFacingWriteError\(error, t\('common\.saveFailedRetry'\)\)/);
  assert.match(settings, /userFacingWriteError\(err, t\('common\.saveFailedRetry'\)\)/);
  assert.match(mobile, /userFacingWriteError\(err, t\('common\.saveFailedRetry'\)\)/);
  assert.match(cases, /CaseCategory\.create\(\{[\s\S]*\}, \{ silent: true \}\)/);
  assert.match(mobileCases, /CaseCategory\.create\(\{[\s\S]*\}, \{ silent: true \}\)/);
  assert.match(planModal, /\{ silent: true \}/);
  assert.doesNotMatch(planModal, /applyDiscountOnly/);
  assert.match(payroll, /Expense\.create\(\{[\s\S]*\}, \{ silent: true \}\)/);
  assert.match(payroll, /toast\.error\(t\('payroll\.expenseFailed'\)\);\s*return;/);
});

test('schedule screens silence the entity toast and keep translated caller text', () => {
  const settings = read('../pages/Settings.jsx');
  const mobile = read('../pages/MobileSettings.jsx');
  const staff = read('../pages/Staff.jsx');
  const client = read('./base44Client.jsx');
  assert.match(settings, /workingHours: schedule\n\s+\}, \{ silent: true \}/);
  assert.match(settings, /workingHours: mySchedule\n\s+\}, \{ silent: true \}/);
  assert.match(mobile, /workingHours: mySchedule\n\s+\}, \{ silent: true \}/);
  assert.match(settings, /settings\.schedule\.saved/);
  assert.match(mobile, /settings\.schedule\.saved/);
  assert.match(settings, /callerWriteErrorText/);
  assert.match(mobile, /callerWriteErrorText/);
  assert.match(staff, /updateUser\(card\.id, patch, \{ silent: true \}\)/);
  assert.match(client, /async update\(id, payload, options\)/);
  assert.match(client, /notifyEntityWrite\('update', null, options\)/);
  const updateFn = client.slice(client.indexOf('async update(id, payload, options)'));
  const preRead = updateFn.indexOf('preread_failed');
  const write = updateFn.indexOf(".update(recordToUpdate)");
  assert.ok(preRead > 0 && write > preRead);
});
