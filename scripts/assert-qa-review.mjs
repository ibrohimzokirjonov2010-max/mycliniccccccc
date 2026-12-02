import fs from 'node:fs';
import { isFdiTooth, invalidFdiTokens } from '../src/lib/fdiTooth.js';
import { formatUzPhoneInput, findDuplicatePatient } from '../src/lib/uzPhone.js';
import { findOpenPlanForTeeth, mergePlanLines } from '../src/lib/planIdempotency.js';
import { patientBalance } from '../src/lib/patientBalance.js';
import { birthDateError, servicePriceError, emptyPlanError, durationMinutes, expenseTotal } from '../src/lib/clinicRules.js';
import { effectiveRole, isPayrollDoctor, doctorBlockedPath, homePathForRole } from '../src/lib/staffRole.js';
import { buildClinicTimeSlots } from '../src/lib/clinicHours.js';
import { canonicalServiceName, collapseCatalog } from '../src/lib/catalogNormalize.js';
import { clinicPublicUrl, clinicIdentity, PUBLIC_HOST } from '../src/lib/publicBrand.js';
import { storageKeysToDrop } from '../src/lib/sessionReset.js';
import { cashDayTotals, dayIsClosed } from '../src/lib/cashDay.js';

let failed = 0;
function assert(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error('FAIL', msg);
  }
}

assert(isFdiTooth(11) && isFdiTooth(18) && isFdiTooth(48) && isFdiTooth(55) && isFdiTooth(85), 'fdi ranges');
assert(!isFdiTooth(99) && !isFdiTooth(19) && invalidFdiTokens('99').includes('99'), '99 rejected');
assert(invalidFdiTokens('11, 21').length === 0, 'list of fdi is ok');

assert(formatUzPhoneInput('998000000') === '+998 99 800 00 00', `local 998000000 stays ${formatUzPhoneInput('998000000')}`);
assert(formatUzPhoneInput('+998 99 800 00 00') === '+998 99 800 00 00', 'formatted number is stable');
assert(findDuplicatePatient([{ id: 'a', phone: '+998 99 800 00 00', clinic_id: 'c' }], '998000000', { clinicId: 'c' })?.id === 'a', 'duplicate phone');
assert(!findDuplicatePatient([{ id: 'a', phone: '+998 90 000 00 01', clinic_id: 'c' }], '998000000', { clinicId: 'c' }), 'different phone');

const open = { id: 'p1', patient_id: 'pt', status: 'planned', tooth_number: '16', services: [{ service_name: 'Plomba', tooth_number: '16', price: 150000 }] };
assert(findOpenPlanForTeeth([open], 'pt', ['16'])?.id === 'p1', 'same tooth reuses the open plan');
const merged = mergePlanLines(open.services, [{ service_name: 'Plomba', tooth_number: '16', price: 150000 }]);
assert(merged.added === 0, 'same service is not added twice');
const added = mergePlanLines(open.services, [{ service_name: 'Karies', tooth_number: '16', price: 200000 }]);
assert(added.added === 1 && added.services.length === 2, 'new service joins the same plan');

const debt = patientBalance('p', [
  { patient_id: 'p', type: 'Debt', amount: 150000, notes: 'Linked to Plan: plan1' },
  { patient_id: 'p', type: 'Income', amount: 0 },
], [{ id: 'plan1', patient_id: 'p', status: 'In Progress', total_price: 150000 }]);
assert(debt.debt === 150000 && debt.charges === 150000, `one debt source ${debt.debt}`);

assert(birthDateError('2099-01-01', new Date('2026-12-02')), 'future birth rejected');
assert(!birthDateError('1990-01-01', new Date('2026-12-02')), 'past birth ok');
assert(servicePriceError(0) && servicePriceError('0'), 'zero price rejected');
assert(!servicePriceError(150000), 'positive price ok');
assert(emptyPlanError([]), 'empty plan rejected');
assert(!emptyPlanError([{ service_name: 'Plomba' }]), 'named service ok');
assert(durationMinutes('') === 30 && durationMinutes('40M') === 30 && durationMinutes(45) === 45, 'duration default');
assert(expenseTotal([{ amount: -120000 }, { amount: -0 }]) === 120000, 'expense total is positive');

assert(effectiveRole({ role: 'receptionist' }) === 'receptionist', 'receptionist role');
assert(effectiveRole({ role: 'receptionist', staff_role: 'viewer' }) === 'viewer', 'staff_role wins');
assert(isPayrollDoctor({ role: 'doctor' }) && !isPayrollDoctor({ role: 'admin' }) && !isPayrollDoctor({ role: 'receptionist' }), 'payroll doctors only');
assert(doctorBlockedPath('/payments') && doctorBlockedPath('/services') && !doctorBlockedPath('/patients'), 'doctor pages');
assert(homePathForRole({ role: 'receptionist' }) === '/appointments', 'receptionist home');
assert(homePathForRole({ role: 'admin' }) === '/admin/dashboard', 'owner home');

const slots = buildClinicTimeSlots(8, 24);
assert(!slots.includes('23:00') && !slots.includes('23:30') && !slots.includes('00:00'), `no late slots ${slots.slice(-3).join(',')}`);
assert(slots.includes('08:00') && slots.includes('19:00'), 'work hours still offered');

assert(canonicalServiceName('Babochka protez') === 'Kapalak protez', 'one butterfly name');
assert(canonicalServiceName("Tish olish (oddiy)") === "Tish sug'urish (oddiy)", 'one extraction name');
const collapsed = collapseCatalog([
  { name: 'olinadigan protez', price: 1200000 },
  { name: "Protez — tepa jag'", price: 1200000 },
]);
assert(collapsed.length === 1 && collapsed[0].name === 'Olinadigan protez', 'denture rows collapse');

assert(clinicPublicUrl('nur') === `https://${PUBLIC_HOST}/p/nur`, clinicPublicUrl('nur'));
assert(clinicIdentity({ name: '', owner_phone: '+998 90 000 00 01', phone: '' }).phone.includes('998'), 'phone from clinic record');
assert(!storageKeysToDrop(['language', 'user_data']).includes('language') && storageKeysToDrop(['user_data']).includes('user_data'), 'session keys');

const till = cashDayTotals([
  { date: '2026-12-02', type: 'Income', method: 'Cash', amount: 100000 },
  { date: '2026-12-02', type: 'Income', method: 'Card', amount: 50000 },
], '2026-12-02');
assert(till.cash === 100000 && till.card === 50000, 'cash day split');
assert(dayIsClosed([{ day: '2026-12-02', closed_at: '2026-12-02T18:00:00Z' }], '2026-12-02'), 'closed day');

const login = fs.readFileSync(new URL('../src/pages/Login.jsx', import.meta.url), 'utf8');
assert(!login.includes('loginRole'), 'login has no role tab');
assert(!login.includes('Siz administrator ekansiz'), 'login does not accuse the receptionist');
const client = fs.readFileSync(new URL('../src/api/base44Client.jsx', import.meta.url), 'utf8');
assert(!client.includes('removing and retry'), 'writes do not drop columns and retry');
const sql = fs.readFileSync(new URL('../supabase/migrations/20261202190000_qa_review_columns_and_rules.sql', import.meta.url), 'utf8');
assert(sql.includes('qa_appointments_clinic') && sql.includes('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.appointments'), 'appointments grant and policy');
assert(sql.includes('ADD COLUMN IF NOT EXISTS card_number') && sql.includes('custom_category'), 'named columns');
assert(!sql.includes('installment_plan'), 'existing jsonb installment_plan is left alone');
assert(sql.includes("RAISE NOTICE 'duplicate_phone'") && !sql.includes("RAISE EXCEPTION 'duplicate_phone'"), 'shared phones are not rejected');
assert(sql.includes('IS DISTINCT FROM OLD.birth_date') && sql.includes('IS NOT DISTINCT FROM OLD.price'), 'old rows stay updatable');
const sql2 = fs.readFileSync(new URL('../supabase/migrations/20261202191000_qa_review_viewer_audit_cash.sql', import.meta.url), 'utf8');
assert(sql2.includes('audit_log') && sql2.includes('cash_days') && sql2.includes('staff_role'), 'viewer audit cash');
assert(sql2.includes('NULLIF(btrim(p_doctor)') && sql2.includes('public.appointments') && sql2.includes('public.treatment_plans'), 'unassigned patients stay visible');
assert(!sql2.includes('closed_at IS NULL'), 'a closed day can be reopened');
assert(!sql.includes('DROP TABLE') && !sql.includes('DROP COLUMN') && !sql2.includes('DROP TABLE') && !sql2.includes('DROP COLUMN'), 'forward migrations do not drop data');

if (failed) {
  console.error(`assert-qa-review: ${failed} failed`);
  process.exit(1);
}
console.log('assert-qa-review: ok');
