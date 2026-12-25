import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('patient tooth service sheet stays below the iPhone status bar and above the home indicator', () => {
  const chart = read('../components/patients/ToothChartCard.jsx');
  const css = read('../index.css');
  const mobile = read('../pages/MobilePatientProfile.jsx');
  const desktop = read('../pages/PatientProfile.jsx');

  assert.match(desktop, /<ToothChartCard/);
  assert.match(mobile, /<ToothChartCard/);
  assert.match(mobile, /sheetOffset=\{0\}/);
  assert.match(chart, /data-testid="tooth-sheet"/);
  assert.match(chart, /data-testid="tooth-sheet-overlay"/);
  assert.match(chart, /createPortal/);
  assert.match(chart, /--tooth-sheet-bottom/);
  assert.match(chart, /var\(--app-safe-top\)/);
  assert.doesNotMatch(chart, /max-h-\[88dvh\]/);
  assert.match(css, /\[data-testid="tooth-sheet"\]/);
  assert.match(css, /max-height:\s*calc\(var\(--app-vvh, 100lvh\) - var\(--app-safe-top\) - var\(--tooth-sheet-bottom\) - 8px\)/);
  assert.match(css, /--tooth-sheet-bottom,\s*0px/);
  assert.match(chart, /aria-label=\{t\('common\.close'\)\}/);
  assert.match(chart, /\$\{active\}-tish rentgeni/);
});

test('Staff add modal, credentials, and Kirish tab show the CRM login URL and clinic ID', () => {
  const staff = read('../pages/Staff.jsx');
  assert.match(staff, /clinicStaffLoginUrl/);
  assert.match(staff, /data-testid="staff-login-info"/);
  assert.match(staff, /staff\.crmLoginUrl/);
  assert.match(staff, /settings\.integration\.status\.clinicId/);
  assert.match(staff, /staff-login-url/);
  assert.match(staff, /staff-clinic-id/);
  assert.match(staff, /readPhoneMaskChange\(newStaff\.phone/);
  assert.match(staff, /copyTextSafe/);
  assert.match(staff, /tab === 'login'/);
  assert.match(staff, /clinicStaffLoginUrl\(\)/);
  assert.match(staff, /currentClinicId\(\)/);
  assert.doesNotMatch(staff, /phone: e\.target\.value/);
  const credentials = staff.slice(staff.indexOf('function renderCredentials'), staff.indexOf('function renderEditForm'));
  assert.match(credentials, /clinicStaffLoginUrl\(\)/);
  assert.match(credentials, /settings\.integration\.status\.clinicId/);
  const loginTab = staff.slice(staff.indexOf("tab === 'login'"));
  assert.match(loginTab, /staff\.crmLoginUrl|StaffLoginInfo/);
  assert.match(loginTab, /settings\.integration\.status\.clinicId|StaffLoginInfo/);
  assert.match(loginTab, /Login/);
});

test('past appointment times keep the inline warning and skip the duplicate toast on selection', () => {
  const modal = read('../components/appointments/AppointmentModal.jsx');
  assert.match(modal, /data-testid="appointment-past-warning"/);
  assert.match(modal, /appointments\.timePassed/);
  const slotClick = modal.slice(modal.indexOf('if (isPastSlot && !keepHistorical)'), modal.indexOf('if (offSchedule && !isClinicManager(user))'));
  assert.match(slotClick, /setBusyInfo/);
  assert.doesNotMatch(slotClick, /toast\.warning/);
  assert.doesNotMatch(slotClick, /setError\(msg\)/);
  const manual = modal.slice(modal.indexOf('const applyManualTime'), modal.indexOf('const formatManualTimeTyping'));
  const manualPast = manual.slice(manual.indexOf('shouldBlockPastAppointmentSave'));
  assert.match(manualPast, /setBusyInfo\(\{ time: next, isPast: true/);
  assert.doesNotMatch(manualPast, /toast\.warning\(msg\)/);
  assert.doesNotMatch(manualPast, /setError\(msg\)/);
});

test('mobile treatment plan cards give the patient name a full-width row', () => {
  const source = read('../pages/MobileTreatmentPlansV2.jsx');
  const list = source.slice(source.indexOf('{/* Treatment Plans List */}'), source.indexOf('{/* Dialog for Adding New Treatment Plan */}'));
  assert.match(list, /wrap-words text-\[16px\] font-extrabold leading-snug text-slate-900 line-clamp-2/);
  assert.match(list, /flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1/);
  assert.doesNotMatch(list, /break-words text-\[16px\] font-extrabold/);
  assert.doesNotMatch(list, /break-all/);
});

test('appointment, invoice, plan detail, and staff dialogs include DialogDescription', () => {
  const appointment = read('../components/appointments/AppointmentModal.jsx');
  const invoice = read('../components/treatments/TreatmentPlanInvoice.jsx');
  const plans = read('../pages/MobileTreatmentPlansV2.jsx');
  const staff = read('../pages/Staff.jsx');

  assert.match(appointment, /DialogDescription/);
  assert.match(invoice, /DialogDescription/);
  assert.match(invoice, /receipt\.invoice/);
  assert.match(plans, /treatmentPlan\.planDetailsTitle/);
  assert.match(plans, /<DialogDescription/);
  const staffDialogs = staff.match(/<DialogTitle/g) || [];
  const staffDescriptions = staff.match(/<DialogDescription/g) || [];
  assert.ok(staffDialogs.length >= 4, 'staff dialogs keep titles');
  assert.equal(staffDescriptions.length, staffDialogs.length);
});
