import assert from 'node:assert/strict';
import test from 'node:test';
import { appointmentNoteDisplay } from './appointmentNotes.js';

test('a plan marker is shown as the plan name, never as the raw token', () => {
  const plans = [{ id: 'treatmentplan-ei4xg1zc3', name: 'Kanal davolash (1 kanal)' }];
  const notes = '[[plan_id:treatmentplan-ei4xg1zc3]]';
  assert.equal(appointmentNoteDisplay(notes, plans), 'Kanal davolash (1 kanal)');
  assert.equal(appointmentNoteDisplay(`Eslatma\n${notes}`, plans), 'Eslatma\nKanal davolash (1 kanal)');
  assert.equal(appointmentNoteDisplay(notes, []), '');
  assert.doesNotMatch(appointmentNoteDisplay(notes, plans), /plan_id/);
});