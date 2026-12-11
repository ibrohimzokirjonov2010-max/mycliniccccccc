import assert from 'node:assert/strict';
import test from 'node:test';
import { buildImplantChartStatuses } from './implantChartStatuses.js';
import { stripPackedPhoto } from './techNotesPhoto.js';

test('a planned tooth from the plan is not left healthy', () => {
  const { statuses } = buildImplantChartStatuses({
    plans: [{
      id: 'plan-1',
      name: 'Reja 1',
      status: 'Planned',
      services: [{ service_name: 'Muolaja', tooth_number: '11', status: 'planned' }],
    }],
  });
  assert.equal(statuses['11'].status, 'planned');
  assert.equal(statuses.ur1.status, 'planned');
});

test('a treated tooth is marked completed', () => {
  const { statuses } = buildImplantChartStatuses({
    plans: [{
      services: [{ service_name: "Ko'rik", tooth_number: '11', status: 'completed' }],
    }],
  });
  assert.equal(statuses['11'].status, 'completed');
});

test('a patient with no planned teeth stays unmarked', () => {
  const { statuses } = buildImplantChartStatuses({ plans: [] });
  assert.equal(statuses['11'], undefined);
});

test('a packed portrait is removed from notes and the other fields stay', () => {
  const notes = `[TECH_DATA]${JSON.stringify({ full_name: 'Ali', photo_url: 'data:image/jpeg;base64,AAAA' })}[END_TECH]\nEslatma`;
  const next = stripPackedPhoto(notes);
  assert.equal(next.includes('photo_url'), false);
  assert.equal(next.includes('Ali'), true);
  assert.equal(next.includes('Eslatma'), true);
});
