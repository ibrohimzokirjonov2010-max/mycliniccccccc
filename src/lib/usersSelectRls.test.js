import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('users select migration limits non-admins to their own row', () => {
  const sql = read('supabase/migrations/20261226120000_users_select_self_or_admin.sql');
  assert.match(sql, /crm_private\.is_platform_admin\(\)/);
  assert.match(sql, /clinic_id = crm_private\.jwt_clinic_id\(\)/);
  assert.match(sql, /crm_private\.is_clinic_admin\(\)/);
  assert.match(sql, /id = crm_private\.jwt_user_id\(\)/);
  assert.doesNotMatch(sql, /staff_page_granted/);
  assert.doesNotMatch(sql, /USING \(clinic_id = crm_private\.jwt_clinic_id\(\) OR crm_private\.is_platform_admin\(\)\)/);
});

test('users select rollback restores the phase-1 clinic-wide policy', () => {
  const sql = read('supabase/rollbacks/20261226120000_users_select_self_or_admin_rollback.sql');
  const original = read('supabase/migrations/20261118120400_phase1_plan_rls.sql');
  assert.match(original, /USING \(clinic_id = crm_private\.jwt_clinic_id\(\) OR crm_private\.is_platform_admin\(\)\)/);
  assert.match(sql, /USING \(clinic_id = crm_private\.jwt_clinic_id\(\) OR crm_private\.is_platform_admin\(\)\)/);
});

test('non-admin user reads used by calendar and session go through clinic-staff or own row', () => {
  const client = read('src/api/base44Client.jsx');
  assert.match(client, /if \(this\.entityName === 'User'\) \{\s*const rows = await this\.filter/);
  assert.match(client, /fetchServerClinicStaff/);
  assert.match(client, /staffActorIsManager\(\) \|\| ownRow/);
});

test('staff-granted colleague writes go through save-staff and pay stays behind a server flag', () => {
  const auth = read('api/auth.js');
  const client = read('src/api/base44Client.jsx');
  const db = read('src/api/supabaseClient.js');
  const script = read('scripts/test-users-rls.sql');
  assert.match(auth, /const STAFF_GRANTED_SEES_PAY = false/);
  assert.match(auth, /op === 'delete'/);
  assert.match(auth, /canManageStaff\(actor\)/);
  assert.match(client, /staffGrantedWritesViaServer/);
  assert.match(client, /saveStaffOnServer/);
  assert.match(db, /op: 'delete'/);
  assert.match(script, /staff_granted_select/);
  assert.match(script, /doctor_update_own_returning/);
  assert.doesNotMatch(read('supabase/migrations/20261226120000_users_select_self_or_admin.sql'), /staff_page_granted/);
});
