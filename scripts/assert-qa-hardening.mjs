import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => fs.readFileSync(new URL(path, root), 'utf8');

const sql90000 = read('supabase/migrations/20261202190000_qa_review_columns_and_rules.sql');
const sql91000 = read('supabase/migrations/20261202191000_qa_review_viewer_audit_cash.sql');
const sql03000 = read('supabase/migrations/20261203000000_qa_review_hardening.sql');
const rollback90000 = read('supabase/rollbacks/20261202190000_qa_review_columns_and_rules_rollback.sql');
const rollback03000 = read('supabase/rollbacks/20261203000000_qa_review_hardening_rollback.sql');
const auth = read('api/auth.js');

const fdiGrant = 'GRANT EXECUTE ON FUNCTION crm_private.fdi_ok(text) TO authenticated, service_role;';
assert(sql90000.includes(fdiGrant), 'clean database grants fdi_ok');
assert(sql03000.includes(fdiGrant), 'already-applied database grants fdi_ok');
assert(sql03000.includes('GRANT EXECUTE ON FUNCTION crm_private.can_see_patient(text, text, text) TO authenticated, service_role;'), 'policy helper grant is repeated');
assert(!sql03000.includes('GRANT EXECUTE ON FUNCTION crm_private.reject_bad_'), 'trigger functions stay revoked');
assert(!sql03000.includes('DROP TABLE') && !sql03000.includes('DROP COLUMN'), 'hardening migration does not drop data');

const guardAt = sql03000.indexOf('CREATE OR REPLACE FUNCTION crm_private.users_privilege_guard()');
const guardHeader = sql03000.slice(guardAt, sql03000.indexOf('AS $$', guardAt));
assert(guardHeader.includes('SECURITY INVOKER'), 'privilege guard runs as the caller');
assert(!guardHeader.includes('SECURITY DEFINER'), 'privilege guard is not definer');
assert(sql03000.includes('NEW.staff_role := OLD.staff_role;'), 'staff_role is frozen');
assert(sql03000.includes('NEW.role := OLD.role;'), 'role is frozen');
assert(sql03000.includes('NEW.clinic_id := OLD.clinic_id;'), 'clinic_id is frozen');
assert(sql03000.includes('NEW.login_disabled := OLD.login_disabled;'), 'login_disabled is frozen');
assert(sql03000.includes("actor = 'service_role'"), 'service_role may write privileges');
assert(sql03000.includes('qa_users_privilege_guard'), 'privilege trigger is installed');

const SERVER = new Set(['service_role', 'postgres', 'supabase_admin']);
function applyUsersPrivilegeGuard({ jwtRole, currentUser, oldRow, nextRow }) {
  if (jwtRole === 'service_role' || SERVER.has(currentUser)) return { ...nextRow };
  return {
    ...nextRow,
    staff_role: oldRow.staff_role,
    role: oldRow.role,
    clinic_id: oldRow.clinic_id,
    login_disabled: oldRow.login_disabled,
  };
}

const own = { staff_role: 'viewer', role: 'doctor', clinic_id: 'clinic-1', login_disabled: false, name: 'A' };
const escalated = applyUsersPrivilegeGuard({
  jwtRole: 'authenticated',
  currentUser: 'authenticated',
  oldRow: own,
  nextRow: { ...own, staff_role: 'admin', role: 'admin', clinic_id: 'other', login_disabled: true, name: 'B' },
});
assert(escalated.staff_role === 'viewer' && escalated.role === 'doctor', 'authenticated cannot change staff_role or role');
assert(escalated.clinic_id === 'clinic-1' && escalated.login_disabled === false, 'authenticated cannot change clinic or login flag');
assert(escalated.name === 'B', 'a profile field still updates');

const viaApi = applyUsersPrivilegeGuard({
  jwtRole: 'service_role',
  currentUser: 'service_role',
  oldRow: own,
  nextRow: { ...own, staff_role: 'admin', role: 'admin' },
});
assert(viaApi.staff_role === 'admin' && viaApi.role === 'admin', 'service_role save-staff can change staff_role');
assert(auth.includes("action === 'save-staff'") && auth.includes('supabaseAdmin()'), 'save-staff uses the service role client');
assert(auth.includes("record.staff_role = 'viewer'"), 'save-staff still writes staff_role');

assert(sql91000.includes("(NEW.date AT TIME ZONE 'Asia/Tashkent')::date"), 'clean cash day uses Tashkent');
assert(sql03000.includes("(NEW.date AT TIME ZONE 'Asia/Tashkent')::date"), 'applied cash day uses Tashkent');
assert(!sql91000.includes('date::text') && !sql03000.includes('date::text'), 'cash day does not follow the session zone');
assert(sql91000.includes("kind = 'date'") && sql03000.includes("kind = 'date'"), 'a date column is used as itself');

assert(!rollback90000.includes('DROP COLUMN IF EXISTS duration'), 'duration existed before this migration');
assert(!rollback90000.includes('treatment_plans DROP COLUMN IF EXISTS tooth_number'), 'plan tooth_number existed before this migration');
assert(rollback90000.includes('DROP COLUMN IF EXISTS card_number'), 'a column this migration added is still removed');
assert(rollback03000.includes('DROP TRIGGER IF EXISTS qa_users_privilege_guard'), 'hardening rollback removes the guard');
assert(!/REVOKE|GRANT/.test(rollback03000), 'hardening rollback does not revoke fdi_ok');

console.log('qa hardening ok');
