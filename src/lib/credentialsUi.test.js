import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('settings profile shows own credentials and the owner staff list', () => {
  const desktop = read('../pages/Settings.jsx');
  const mobile = read('../pages/MobileSettings.jsx');
  const own = read('../components/settings/OwnCredentialsCard.jsx');
  const staff = read('../components/settings/StaffCredentialsPanel.jsx');
  assert.match(desktop, /OwnCredentialsCard/);
  assert.match(desktop, /StaffCredentialsPanel/);
  assert.match(mobile, /OwnCredentialsCard/);
  assert.match(mobile, /StaffCredentialsPanel/);
  assert.match(own, /own-credentials/);
  assert.match(own, /reveal-credential/);
  assert.match(own, /data-testid="own-credentials-card"/);
  assert.match(own, /copyValue\(value, label, copiedText, failedText\)/);
  assert.match(staff, /staff-credentials/);
  assert.match(staff, /reveal-credential/);
  assert.match(staff, /credentials-step-up/);
  assert.match(staff, /data-testid="staff-credentials-panel"/);
  assert.match(own, /settings.credentials.passwordHidden/);
  assert.match(own, /hasRecoverablePassword/);
  assert.match(staff, /settings.credentials.passwordAvailabilityHint/);
});

test('settings doctors table reveals staff passwords only for owner or admin', () => {
  const desktop = read('../pages/Settings.jsx');
  const mobile = read('../pages/MobileSettings.jsx');
  const table = read('../components/settings/StaffTableCredentialAccess.jsx');
  assert.match(desktop, /StaffTableCredentialAccess/);
  assert.match(desktop, /StaffTablePasswordCell/);
  assert.match(desktop, /StaffTableCredentialHeader/);
  assert.match(mobile, /StaffTableCredentialAccess/);
  assert.match(mobile, /StaffTablePasswordCell/);
  assert.match(table, /staff-credentials/);
  assert.match(table, /reveal-credential/);
  assert.match(table, /credentials-step-up/);
  assert.match(table, /staff-table-password-eye/);
  assert.match(table, /staff-table-password-copy/);
  assert.match(table, /staff-doctors-clinic-id/);
  assert.match(table, /staff-doctors-login-url-copy/);
  assert.match(table, /resetPassword/);
  assert.match(table, /canShowStaffTablePasswords/);
  assert.match(table, /if \(!access\?\.allowed\) return null/);
  assert.match(table, /canReveal/);
  assert.match(table, /staff-table-password-masked/);
  assert.match(desktop, /canSeeStaffCredentialSections/);
  assert.match(mobile, /canSeeStaffCredentialSections/);
  const auth = read('./AuthContext.jsx');
  assert.match(auth, /setIsAdmin\(safeUser\.role === 'admin'\)/);
  assert.doesNotMatch(auth, /setIsAdmin\(safeUser\.role === 'admin' \|\| safeUser\.role === 'owner'\)/);
  assert.doesNotMatch(desktop, /doctor\.password/);
  assert.doesNotMatch(mobile, /u\.password/);
  assert.doesNotMatch(table, /doctor\.password/);
});

test('staff login tab can show a recoverable password for the clinic owner', () => {
  const staff = read('../pages/Staff.jsx');
  assert.match(staff, /staff-credentials/);
  assert.match(staff, /reveal-credential/);
  assert.match(staff, /credentials-step-up/);
  assert.match(staff, /staff-login-password/);
});

test('auth handler exposes credential actions without a new api file', () => {
  const auth = read('../../api/auth.js');
  assert.match(auth, /own-credentials/);
  assert.match(auth, /staff-credentials/);
  assert.match(auth, /reveal-credential/);
  assert.match(auth, /credentials-step-up/);
  assert.match(auth, /canChangeOtherUserPassword/);
  assert.match(auth, /current_password/);
  assert.match(auth, /consumeDbLimit/);
  assert.match(auth, /rememberPassword/);
});

test('vault migration keeps ciphertext in crm_private and grants RPCs to service_role only', () => {
  const sql = read('../../supabase/migrations/20261225100000_user_password_vault.sql');
  assert.match(sql, /crm_private.user_password_vault/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public.set_user_password_vault/);
  assert.match(sql, /TO service_role/);
  assert.match(sql, /REVOKE ALL ON TABLE crm_private.user_password_vault FROM PUBLIC, anon, authenticated, service_role/);
  assert.doesNotMatch(sql, /ALTER TABLE public\.users/);
  assert.doesNotMatch(sql, /UPDATE public\.users/);
});
