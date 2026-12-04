import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../src/style.css');
const login = read('../src/features/auth/Login.tsx');
const app = read('../src/App.tsx');
const sidebar = read('../src/components/Sidebar.tsx');
const authRouter = read('../../server/src/modules/auth/router.ts');
const escapeSelector = (value: string) => value.replaceAll('.', '\\.');

test('semantic component classes used by the application have Vanilla CSS rules', () => {
  const required = [
    '.action-modal', '.action-modal-header', '.modal-close-button',
    '.action-modal-description', '.action-modal-body', '.action-modal-actions',
    '.danger-button', '.modal-error', '.toast-viewport', '.toast',
    '.toast-success', '.toast-error', '.module-tabs', '.password-field',
    '.icon-button', '.total-row', '.tag.danger', '.stat-card',
    '.dashboard-grid', '.table-wrap', '.topbar-tenant-badge',
  ];
  for (const selector of required) assert.ok(css.includes(selector), 'Missing CSS selector ' + selector);
});

test('sidebar keeps only the central navigation list scrollable', () => {
  assert.match(css, /\.sidebar\s*\{[^}]*height:\s*100vh;[^}]*height:\s*100dvh;[^}]*overflow:\s*hidden/);
  assert.match(css, /\.sidebar nav\.nav-groups\s*\{[^}]*flex:\s*1 1 auto;[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto/);
  assert.match(css, /\.nav-dashboard,\.nav-group,\.nav-group-items,\.nav-item\s*\{[^}]*flex-shrink:\s*0/);
  for (const selector of ['.nav-group', '.nav-group-items']) {
    const blocks = [...css.matchAll(new RegExp(escapeSelector(selector) + '\\s*\\{([^}]*)\\}', 'g'))];
    assert.ok(blocks.length > 0);
    for (const block of blocks) assert.doesNotMatch(block[1], /overflow(?:-y)?:\s*(?:hidden|auto|scroll)/);
  }
  assert.match(sidebar, /activeGroup\s*=\s*navGroups\.find/);
  assert.match(sidebar, /setExpandedGroups\(\[\.\.\.expandedGroups, activeGroup\.label\]\)/);
});

test('login shows two normal credentials and only reveals tenant code after ambiguous response', () => {
  const loginMode = login.slice(login.indexOf("{mode==='login'&&"), login.indexOf("{mode==='provision'&&"));
  assert.match(loginMode, /ambiguous&&<label className="field">Kode usaha \/ tenant/);
  assert.match(loginMode, /Username \/ Email \/ Nomor telepon/);
  assert.match(loginMode, /Password/);
  assert.doesNotMatch(loginMode, /Kode usaha \/ tenant \(opsional/);
  assert.match(authRouter, /ambiguous:rows\.length>1/);
  assert.match(authRouter, /WHERE \(u\.username=\? OR LOWER\(u\.email\)=\? OR u\.phone=\?\)/);
});

test('authentication URL guards preserve registration and valid module deep links', () => {
  assert.match(app, /path==='\/login'\|\|publicRegistration\|\|!routeLabels\[path\]/);
  assert.match(app, /window\.history\.replaceState\(\{\},''\s*,?'\s*\/login'\)/);
  assert.match(app, /window\.history\.replaceState\(\{\},''\s*,?'\s*\/dashboard'\)/);
  assert.match(app, /locationPath==='\/daftar-usaha'\|\|locationPath==='\/register'/);
  assert.match(app, /setLocationPath\(path\)/);
  assert.match(app, /setLocationPath\('\/dashboard'\)/);
});

test('tenant registration uses the provisioning header and complete payload contract', () => {
  assert.match(login, /\/api\/system\/tenants\/provision/);
  assert.match(login, /'x-provision-key':provisionKey/);
  for (const key of ['tenantCode', 'businessName', 'planTier', 'businessPhone', 'businessAddress', 'ownerFullName', 'ownerUsername', 'ownerEmail', 'ownerPhone', 'ownerPassword']) {
    assert.match(login, new RegExp(key));
  }
  assert.match(login, /minLength=\{12\}/);
  assert.match(login, /\/daftar-usaha/);
  assert.match(login, /Masuk ke Usaha Baru/);
});

test('login and signup OTP forms use specified clean copy and stages',()=>{
 assert.match(login, /Masuk ke Akun/);
 assert.match(login, /Masukkan email atau nomor HP yang sudah terdaftar\\./);
 assert.match(login, /Email \\/ Nomor HP/);
 assert.match(login, /Belum punya akun\\? Sign up/);
 assert.doesNotMatch(login, /Daftarkan Usaha Baru|Status API\\/database/);
 assert.match(login, /Buat Akun Baru/);
 assert.match(login, /Kami akan mengirimkan kode OTP ke email dan WhatsApp Anda untuk verifikasi\\./);
 assert.match(login, /Contoh: 08123456789/);
 assert.match(login, /Verifikasi Kode OTP/);
 assert.match(login, /Verifikasi & Daftar/);
 assert.match(login, /Salah data\\? Ubah email \\/ nomor WA/);
 assert.match(login, /Atur Profil Usaha & Password/);
 assert.match(login, /minLength=\\{12\\}/);
 assert.match(app, /onSignupComplete=\\{\\(newUser\\)=>/);
 assert.match(app, /setLocationPath\\('\\/dashboard'\\)/);
});
