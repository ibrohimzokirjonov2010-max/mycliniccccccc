import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareImplantWrite, stripImplantGhostColumns } from './implantRecord.js';
import { prepareToothRecordWrite } from './toothRecord.js';

test('implant writes keep price and do not send columns the live table lacks', () => {
  const prepared = prepareImplantWrite({
    narxi: 1200000,
    hizmat_turi: 'Implant',
    factura: { grandTotal: 1600000 },
    extra_service_prices: { veneer: 400000 },
  });
  assert.equal(prepared.price, 1200000);
  assert.equal(prepared.service_name, 'Implant');
  assert.equal('narxi' in prepared, false);
  const body = stripImplantGhostColumns({
    ...prepared,
    factura: prepared.factura,
    extra_service_prices: { veneer: 400000 },
    hizmat_turi: 'Implant',
    notes: '[TECH_DATA]{"price":1200000}[END_TECH]',
  });
  assert.equal(body.price, 1200000);
  assert.equal('factura' in body, false);
  assert.equal('extra_service_prices' in body, false);
  assert.equal('hizmat_turi' in body, false);
  assert.match(body.notes, /1200000/);
});

test('tooth chart doctor is stored in notes, not a missing column', () => {
  const row = prepareToothRecordWrite({
    tooth_number: '16',
    condition: 'Missing tooth',
    doctor: 'Dr Kamron',
    notes: 'Implant uchun tish olindi',
  });
  assert.equal('doctor' in row, false);
  assert.match(row.notes, /Dr Kamron/);
  assert.match(row.notes, /tish olindi/);
});
