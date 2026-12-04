import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../src/style.css');
const login = read('../src/features/auth/Login.tsx');
const app = read('../src/App.tsx');
const sidebar = read('../src/components/Sidebar.tsx');
const authRouter = read('../../server/src/modules/auth/router.ts');
const escapeSelector = (value: string) => value.replaceAll('.', '\\\\.');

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
  assert.match(css, /\\.sidebar\\s*\\{[^}]*height:\\s*100vh;[^}]*height:\\s*100dvh;[^}]*overflow:\\s*hidden/);
  assert.match(css, /\\.sidebar nav\\.nav-groups\\s*\\{[^}]*flex:\\s*1 1 auto;[^}]*min-height:\\s*0;[^}]*overflow-y:\\s*auto/);
  assert.match(css, /\\.nav-dashboard,\\.nav-group,\\.nav-group-items,\\.nav-item\\s*\\{[^}]*flex-shrink:\\s*0/);
  for (const selector of ['.nav-group', '.nav-group-items']) {
    const blocks = [...css.matchAll(new RegExp(escapeSelector(selector) + '\\\\s*\\\\{([^}]*)\\\\}', 'g'))];
    assert.ok(blocks.length > 0);
    for (const block of blocks) assert.doesNotMatch(block[1], /overflow(?:-y)?:\\s*(?:hidden|auto|scroll)/);
  }
  assert.match(sidebar, /activeGroup\\s*=\\s*navGroups\\.find/);
  assert.match(sidebar, /setExpandedGroups\\(\\[\\.\\.\\.expandedGroups, activeGroup\\.label\\]\\)/);
});

test('login preserves the normal credentials and only reveals tenant code after ambiguous response', () => {
  assert.match(login, /ambiguous = false/);
  assert.match(login, /Email \\/ Nomor telepon/);
  assert.match(login, /Kata sandi/);
  assert.match(login, /ambiguous &&/);
  assert.match(authRouter, /ambiguous:rows\\.length>1/);
  assert.match(authRouter, /WHERE \\(u\\.username=\\? OR LOWER\\(u\\.email\\)=\\? OR u\\.phone=\\?\\)/);
});

test('authentication URL guards preserve registration and valid module deep links', () => {
  assert.match(app, /path==='\\/login'\\|\\|publicRegistration\\|\\|!routeLabels\\[path\\]/);
  assert.match(app, /window\\.history\\.replaceState\\(\\{\\},''\\s*,?'\\s*\\/login'\\)/);
  assert.match(app, /window\\.history\\.replaceState\\(\\{\\},''\\s*,?'\\s*\\/dashboard'\\)/);
  assert.match(app, /locationPath==='\\/daftar-usaha'\\|\\|locationPath==='\\/register'/);
  assert.match(app, /initialMode=\\{registrationPath\\?'signup':'login'\\}/);
  assert.match(app, /setLocationPath\\(path\\)/);
  assert.match(app, /setLocationPath\\('\\/dashboard'\\)/);
});

test('signup and recovery visual flow is UI-only pending email OTP configuration', () => {
  for (const path of ['signup', 'forgot', 'otp', 'profile', 'reset']) assert.ok(login.includes(`'${path}'`));
  assert.match(login, /Pengiriman OTP akan diaktifkan setelah konfigurasi email selesai/);
  assert.match(login, /\/daftar-usaha/);
  assert.doesNotMatch(login, /\/api\\/system\\/tenants\\/provision|x-provision-key/);
  assert.match(css, /\\.otp-inputs\\s*\\{/);
  assert.match(css, /\\.auth-status-dot\\.is-online/);
});
