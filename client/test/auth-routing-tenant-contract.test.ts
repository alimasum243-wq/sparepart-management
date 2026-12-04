import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../src/style.css');
const login = read('../src/features/auth/Login.tsx');
const app = read('../src/App.tsx');
const sidebar = read('../src/components/Sidebar.tsx');
const authRouter = read('../../server/src/modules/auth/router.ts');
const oauthRouter = read('../../server/src/modules/auth/oauth.ts');

test('semantic component classes used by the application have Vanilla CSS rules', () => {
  const required = ['.action-modal', '.action-modal-header', '.modal-close-button', '.action-modal-description', '.action-modal-body', '.action-modal-actions', '.danger-button', '.modal-error', '.toast-viewport', '.toast', '.toast-success', '.toast-error', '.module-tabs', '.password-field', '.icon-button', '.total-row', '.tag.danger', '.stat-card', '.dashboard-grid', '.table-wrap', '.otp-inputs', '.auth-card-header', '.auth-card-body', '.auth-status-warning', '.auth-legal-dialog'];
  for (const selector of required) assert.ok(css.includes(selector), 'Missing CSS selector ' + selector);
});

test('sidebar retains its single-scroll navigation structure', () => {
  assert.ok(css.includes('.sidebar nav.nav-groups'));
  assert.ok(css.includes('overflow-y:auto'));
  assert.ok(sidebar.includes('activeGroup'));
  assert.ok(sidebar.includes('setExpandedGroups'));
});

test('login keeps email/phone identity and tenant-code fallback without a username field', () => {
  assert.ok(login.includes('Email / Nomor telepon'));
  assert.ok(login.includes('Kata sandi'));
  assert.ok(!login.includes('name="username"'));
  assert.ok(authRouter.includes('u.username=? OR LOWER(u.email)=? OR u.phone=?'));
  assert.ok(authRouter.includes('ambiguous:rows.length>1'));
});

test('OAuth providers, onboarding, and tenant disambiguation are connected end-to-end', () => {
  for (const path of ['/api/auth/oauth/providers', '/api/auth/oauth/resolve', '/api/auth/oauth/complete-signup']) assert.ok(login.includes(path));
  for (const label of ['Masuk dengan Google', 'Masuk dengan Facebook', 'Daftar dengan Google', 'Daftar dengan Facebook']) assert.ok(login.includes(label));
  assert.ok(login.includes("if (oauth === 'profile')"));
  assert.ok(login.includes("params.get('oauth_error')"));
  assert.ok(oauthRouter.includes('/auth/oauth/google/callback'));
  assert.ok(oauthRouter.includes('/auth/oauth/facebook/callback'));
  assert.ok(oauthRouter.includes('user_oauth_identities'));
  assert.ok(oauthRouter.includes('oauth_pending'));
  assert.ok(oauthRouter.includes('oauth_onboarding'));
});

test('auth copy, legal links, social icons and technical status are actionable', () => {
  assert.ok(login.includes('Sudah punya akun? <button'));
  assert.ok(login.includes('>Masuk</button>'));
  assert.ok(login.includes('Kembali ke halaman masuk'));
  assert.ok(login.includes('Sparepart Enzonic.'));
  assert.ok(login.includes('Syarat &amp; Ketentuan'));
  assert.ok(login.includes('Kebijakan Privasi'));
  assert.ok(login.includes('viewBox="0 0 48 48"'));
  assert.ok(login.includes('viewBox="0 0 24 24"'));
  assert.doesNotMatch(login, /Pendaftaran dengan Google akan disediakan/);
  assert.ok(login.includes("apiStatus === 'error' || databaseStatus === 'error'"));
  assert.ok(css.includes('min-height: 0;') && css.includes('min-width: 0;') && css.includes('flex: 0 0 8px'));
});

test('authentication URL guards preserve registration and valid module deep links', () => {
  assert.ok(app.includes("path==='/login'||publicRegistration||publicForgot||!routeLabels[path]"));
  assert.ok(app.includes("locationPath==='/daftar-usaha'||locationPath==='/register'"));
  assert.ok(app.includes("initialMode={registrationPath?'signup':locationPath==='/lupa-kata-sandi'?'forgot':'login'}"));
  assert.ok(app.includes("authPublicPath=locationPath==='/login'||registrationPath||locationPath==='/lupa-kata-sandi'"));
  assert.ok(app.includes('databaseStatus={databaseStatus}'));
  assert.ok(app.includes('setApiConnection'));
  assert.ok(app.includes('setDatabaseStatus'));
  assert.ok(app.includes("setLocationPath('/dashboard')"));
});

test('legacy email OTP screens remain separate from OAuth onboarding', () => {
  for (const path of ["'signup'", "'forgot'", "'otp'", "'profile'", "'reset'"]) assert.ok(login.includes(path));
  assert.ok(login.includes('Pengiriman OTP akan diaktifkan setelah konfigurasi email selesai'));
  assert.ok(login.includes('Verifikasi OTP'));
});

test('beginner-friendly sidebar sections remain visible without changing active-group behavior', () => {
  assert.ok(sidebar.includes('activeGroup = navGroups.find'));
  assert.ok(sidebar.includes('OPERASIONAL HARIAN'));
  assert.ok(sidebar.includes('KEUANGAN &amp; PEMBUKUAN'));
  assert.ok(css.includes('.nav-section-caption'));
  assert.ok(css.includes('.nav-section-caption-finance'));
});


test('shared authenticated UI never renders tenant business names', () => {
  assert.doesNotMatch(app, /user\.businessName|businessName=\{//);
  assert.doesNotMatch(sidebar, /businessName|tenant business/i);
  assert.ok(sidebar.includes('Masuk sebagai'));
});


test('user-facing sales terminology is consistent across operational screens', () => {
  const returns = read('../src/features/purchasing/Returns.tsx');
  const inventory = read('../src/features/inventory/index.tsx');
  const receivables = read('../src/features/accounting/ReceivablesAging.tsx');
  const investor = read('../src/features/accounting/InvestorContribution.tsx');
  const salesAdmin = read('../src/features/sales-canvas/admin.tsx');
  const salesPortal = read('../src/features/sales-canvas/portal.tsx');
  const salesStock = read('../src/features/sales-canvas/portal/stock.tsx');
  const salesReports = read('../src/features/sales-canvas/reports.tsx');

  assert.match(returns, /Retur penjualan Sales/);
  assert.doesNotMatch(returns, /Retur penjualan distributor|data-label="Distributor"/i);
  assert.match(inventory, /Harga Sales/);
  assert.doesNotMatch(inventory, /harga distributor|<th>Distributor<|data-label="Distributor"/i);
  assert.match(receivables, /Umur Piutang Sales/);
  assert.doesNotMatch(receivables, /"Distributor"|<th>Distributor</i);
  assert.match(investor, /Penjualan Sales|Detail item Sales/);
  assert.doesNotMatch(investor, /Distributor \/ Sales|Penjualan Distributor|Detail item Distributor/i);
  assert.match(salesAdmin, /Akun Sales terdaftar|Harga Sales/);
  assert.doesNotMatch(salesAdmin, /harga distributor|data-label="Distributor"/i);
  assert.match(salesPortal, /Nota Laporan Penjualan Sales/);
  assert.doesNotMatch(salesPortal, /Distributor:/);
  assert.match(salesStock, /Harga Sales/);
  assert.doesNotMatch(salesStock, /harga distributor/i);
  assert.match(salesReports, /Pemeriksaan Laporan & Setoran Sales/);
  assert.doesNotMatch(salesReports, /Periksa klaim distributor/i);
});
