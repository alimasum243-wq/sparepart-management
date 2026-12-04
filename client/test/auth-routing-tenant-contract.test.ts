import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../src/style.css');
const login = read('../src/features/auth/Login.tsx');
const app = read('../src/App.tsx');
const sidebar = read('../src/components/Sidebar.tsx');
const authRouter = read('../../server/src/modules/auth/router.ts');

test('semantic component classes used by the application have Vanilla CSS rules', () => {
  const required = ['.action-modal', '.action-modal-header', '.modal-close-button', '.action-modal-description', '.action-modal-body', '.action-modal-actions', '.danger-button', '.modal-error', '.toast-viewport', '.toast', '.toast-success', '.toast-error', '.module-tabs', '.password-field', '.icon-button', '.total-row', '.tag.danger', '.stat-card', '.dashboard-grid', '.table-wrap', '.topbar-tenant-badge', '.otp-inputs', '.auth-status-footer'];
  for (const selector of required) assert.ok(css.includes(selector), 'Missing CSS selector ' + selector);
});

test('sidebar retains its single-scroll navigation structure', () => {
  assert.ok(css.includes('.sidebar nav.nav-groups'));
  assert.ok(css.includes('overflow-y:auto'));
  assert.ok(sidebar.includes('activeGroup'));
  assert.ok(sidebar.includes('setExpandedGroups'));
  assert.ok(sidebar.includes('activeGroup = navGroups.find'));
  assert.ok(sidebar.includes('OPERASIONAL HARIAN'));
  assert.ok(sidebar.includes('KEUANGAN &amp; PEMBUKUAN'));
  assert.ok(css.includes('.nav-section-caption'));
  assert.ok(css.includes('.nav-section-caption-finance'));
});

test('login keeps tenant code conditional and uses the requested credential labels', () => {
  assert.ok(login.includes("const showTenantChoice = (ambiguous || oauthError === 'ambiguous') && mode === 'login'"));
  assert.ok(login.includes('{showTenantChoice && ('));
  assert.ok(login.includes("oauthError === 'ambiguous' && ("));
  assert.ok(login.includes('Email / Nomor telepon'));
  assert.ok(login.includes('Kata sandi'));
  assert.ok(authRouter.includes('ambiguous:rows.length>1'));
  assert.ok(authRouter.includes('u.username=? OR LOWER(u.email)=? OR u.phone=?'));
});

test('authentication URL guards preserve registration and valid module deep links', () => {
  assert.ok(app.includes("path==='/login'||publicRegistration||!routeLabels[path]"));
  assert.ok(app.includes("locationPath==='/daftar-usaha'||locationPath==='/register'"));
  assert.ok(app.includes("initialMode={registrationPath?'signup':'login'}"));
  assert.ok(app.includes('databaseStatus={databaseStatus}'));
  assert.ok(app.includes('setApiConnection'));
  assert.ok(app.includes('setDatabaseStatus'));
  assert.ok(app.includes("setLocationPath(path)"));
  assert.ok(app.includes("setLocationPath('/dashboard')"));
});

test('signup and recovery screens are ready for the deferred email OTP integration', () => {
  for (const path of ["'signup'", "'forgot'", "'otp'", "'profile'", "'reset'"]) assert.ok(login.includes(path));
  assert.ok(login.includes('Pengiriman OTP akan diaktifkan setelah konfigurasi email selesai'));
  assert.ok(login.includes('Verifikasi OTP'));
  assert.ok(login.includes('Simpan Kata Sandi Baru'));
  assert.ok(!login.includes('/api/system/tenants/provision'));
  assert.ok(!login.includes('x-provision-key'));
});
