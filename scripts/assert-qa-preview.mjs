import fs from 'node:fs';
import { formatUzPhoneInput, uzLocalDigits } from '../src/lib/uzPhone.js';
import { explainWriteError } from '../src/lib/writeError.js';
import { paidByPatient, patientBalance } from '../src/lib/patientBalance.js';
import { priceForJawService } from '../src/lib/jawServices.js';
import { canonicalServiceName } from '../src/lib/catalogNormalize.js';
import { paymentPatientLabel } from '../src/lib/paymentLabel.js';
import { clinicDayKey, tashkentToday } from '../src/lib/clinicTime.js';
import { canWrite, menuVisible, pathAllowedForRole, roleLabel, NAV_ACCESS } from '../src/lib/staffRole.js';
import { auditActionLabel } from '../src/lib/auditLabel.js';

let failed = 0;
function assert(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error('FAIL', msg);
  }
}

const type = (digits) => formatUzPhoneInput(digits);
assert(type('900000001') === '+998 90 000 00 01', `9 digits ${type('900000001')}`);
assert(type('+998 90 000 00 01') === '+998 90 000 00 01', 'plus 998 stays');
assert(type('998900000001') === '+998 90 000 00 01', '998 prefix with extra digits');
assert(type('998 90 000 00 01') === '+998 90 000 00 01', 'spaces');
assert(type('+998 90') === '+998 90', `partial mask ${type('+998 90')}`);
assert(type('998000000') === '+998 99 800 00 00', 'local 998000000 is not a country code');
assert(uzLocalDigits('+998 90 000 00 01') === '900000001', 'stored digits');
let mask = '';
for (const digit of '900000001') mask = formatUzPhoneInput(mask + digit);
assert(mask === '+998 90 000 00 01', `typed 900000001 became ${mask}`);

assert(explainWriteError({ code: '42501', message: 'permission denied' }).message.includes('ruxsat'), 'viewer write is an error');
assert(explainWriteError({ code: 'P0001', message: 'day_closed' }).message === "Bu kun yopilgan, to'lov qabul qilinmaydi", 'closed day');
assert(/23505/.test(explainWriteError({ code: '23505', message: 'duplicate key' }).message), 'duplicate key stays detectable');

const paid = paidByPatient(
  [{ id: 'p1', total_paid: 0 }],
  [{ patient_id: 'p1', type: 'Income', amount: 101000 }, { patient_id: 'p1', type: 'Debt', amount: 150000 }],
);
assert(paid.p1 === 101000, `paid from payments ${paid.p1}`);
const advance = patientBalance('p1', [
  { patient_id: 'p1', type: 'Income', amount: 50000, notes: '[[advance]]' },
], []);
assert(advance.debt === -50000, `advance is negative debt ${advance.debt}`);

assert(priceForJawService([], 'babochka', 'upper') === 600000, 'kapalak upper price');
assert(priceForJawService([], 'babochka', 'lower') === 550000, 'kapalak lower price');
assert(canonicalServiceName('Shtif qo\u2019yish') === "Shtif qo'yish", 'straight apostrophe');

assert(paymentPatientLabel({ patient_id: 'p1', patient_name: '' }, [{ id: 'p1', full_name: 'Ali Vali' }]) === 'Ali Vali', 'join patient name');
assert(paymentPatientLabel({ patient_name: '' }, []) === '', 'no id is not a joined name');
assert(clinicDayKey('2026-12-01T20:30:00.000Z') === '2026-12-02', `tashkent day ${clinicDayKey('2026-12-01T20:30:00.000Z')}`);
assert(/^\d{4}-\d{2}-\d{2}$/.test(tashkentToday()), 'today key');

const viewer = { role: 'viewer' };
const desk = { role: 'receptionist' };
const doctor = { role: 'doctor' };
assert(!canWrite(viewer) && canWrite(desk) && canWrite(doctor), 'viewer cannot write');
assert(!menuVisible(desk, '/staff') && !menuVisible(desk, '/expenses') && !menuVisible(desk, '/payroll'), 'receptionist admin pages');
assert(menuVisible(desk, '/payments') && menuVisible(desk, '/debts') && menuVisible(desk, '/services'), 'receptionist till pages');
assert(!menuVisible(viewer, '/payments') && !menuVisible(viewer, '/services') && menuVisible(viewer, '/patients'), 'viewer read pages');
assert(!menuVisible(doctor, '/services') && !menuVisible(doctor, '/payments') && menuVisible(doctor, '/patients'), 'doctor clinical pages');
assert(!pathAllowedForRole(desk, '/staff') && pathAllowedForRole(desk, '/payments'), 'route matrix');
assert(roleLabel(desk) === 'Qabulxona' && roleLabel(viewer) === 'Nazoratchi' && roleLabel({ role: 'admin' }) === 'Egasi', 'role badge');
assert(NAV_ACCESS.find((row) => row.path === '/payments').roles.includes('receptionist'), 'matrix source');

assert(auditActionLabel({ entity: 'payments', action: 'insert' }) === "To'lov qo'shildi", 'audit insert');
assert(auditActionLabel({ entity: 'patients', action: 'update' }) === 'Bemor yangilandi', 'audit update');

const sql = fs.readFileSync(new URL('../supabase/migrations/20261203120000_qa_review_read_and_cash.sql', import.meta.url), 'utf8');
const auth = fs.readFileSync(new URL('../api/auth.js', import.meta.url), 'utf8');
const planWrite = fs.readFileSync(new URL('../src/lib/planWrite.js', import.meta.url), 'utf8');
assert(sql.includes('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.clinics TO authenticated'), 'clinics grant');
assert(sql.includes('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.appointments TO authenticated'), 'appointments grant');
assert(sql.includes("(NEW.date AT TIME ZONE 'Asia/Tashkent')::date"), 'payment date in Tashkent');
assert(sql.includes("kind = 'date'"), 'date column used directly');
assert(!sql.includes('DROP TABLE') && !sql.includes('DROP COLUMN'), 'no data drop');
assert(auth.includes(".ilike('username', username)") && auth.includes('.limit(5)'), 'login loads one user');
assert(!planWrite.includes("type: 'Debt'"), 'plan save does not insert a payment');

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log('qa preview ok');
