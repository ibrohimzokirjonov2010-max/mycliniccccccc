import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mergeSavedAppointment,
  resolveMobileSaveView,
  shouldApplyMobileLoad,
} from './mobileAppointmentReload.js';

test('an older in-flight calendar load cannot replace a newer result', () => {
  assert.equal(shouldApplyMobileLoad(3, 4), false);
  assert.equal(shouldApplyMobileLoad(4, 4), true);
});

test('saving onto another date keeps Barcha and switches a different doctor chip', () => {
  const saved = { id: 'a1', date: '2026-12-28', doctor_id: 'doc-aliyev', patient_name: 'Mavjud Bemor', time: '11:00' };

  const allDoctors = resolveMobileSaveView({ saved, selectedDoctorId: null });
  assert.equal(allDoctors.dateKey, '2026-12-28');
  assert.equal(allDoctors.doctorId, null);

  const otherChip = resolveMobileSaveView({ saved, selectedDoctorId: 'doc-owner' });
  assert.equal(otherChip.dateKey, '2026-12-28');
  assert.equal(otherChip.doctorId, 'doc-aliyev');

  const sameChip = resolveMobileSaveView({ saved, selectedDoctorId: 'doc-aliyev' });
  assert.equal(sameChip.doctorId, 'doc-aliyev');
});

test('the saved appointment is merged immediately so the new card does not wait for a stale list', () => {
  const staleClosureList = [{ id: 'old', date: '2026-12-26', doctor_id: 'doc-aliyev' }];
  const saved = { id: 'new', date: '2026-12-28', doctor_id: 'doc-aliyev', time: '11:00', patient_name: 'Mavjud Bemor' };
  const merged = mergeSavedAppointment(staleClosureList, saved);
  assert.equal(merged.some((row) => row.id === 'new' && row.time === '11:00'), true);

  // A late response from the request that started before the save must be ignored.
  const lateStaleResponse = staleClosureList;
  assert.equal(shouldApplyMobileLoad(7, 8), false);
  assert.equal(lateStaleResponse.some((row) => row.id === 'new'), false);
});
