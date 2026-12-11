import assert from 'node:assert/strict';
import test from 'node:test';
import { implantUnitPrice, summarizeImplantServices } from '../components/implants/linkedImplantServices.js';

test('the list price stays the typed unit and formik is counted on its own', () => {
  const implant = {
    price: 1200000,
    tooth_number: '38',
    tooth_numbers: ['38'],
    firma: 'Osstem',
    service_name: 'Implant',
    extra_services: ['healing_abutment'],
    extra_service_prices: { healing_abutment: 400000 },
    tooth_data_map: { 38: { price: 1200000, firma: 'Osstem', service_name: 'Implant' } },
    services_list: [{
      id: 'extra-healing_abutment-38',
      service_id: 'healing_abutment',
      service_name: 'Formirovatel',
      price: 400000,
      tooth_number: '38',
    }],
    factura: { grandTotal: 1600000, stage1: [], stage2: [] },
  };
  assert.equal(implantUnitPrice(implant), 1200000);
  const stats = summarizeImplantServices([implant]);
  assert.equal(stats.implantSum, 1200000);
  assert.equal(stats.formikCount, 1);
  assert.equal(stats.formikSum, 400000);
});

test('several teeth with no per-tooth price use the stored price on each tooth', () => {
  const implant = {
    price: 1500000,
    tooth_numbers: ['11', '21'],
    service_name: 'Implant',
    firma: 'Osstem',
  };
  assert.equal(implantUnitPrice(implant), 3000000);
});
