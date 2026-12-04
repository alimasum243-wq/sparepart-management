import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const login = readFileSync(new URL('../src/features/auth/Login.tsx', import.meta.url), 'utf8');

test('styles for ActionModal, ToastProvider, Sidebar and core feature classes exist', () => {
  const required = ['.action-modal', '.action-modal-header', '.modal-close-button', '.action-modal-description', '.action-modal-body', '.action-modal-actions', '.danger-button', '.modal-error', '.toast-viewport', '.toast-success', '.toast-error', '.module-tabs', '.password-field', '.icon-button', '.total-row', '.tag.danger', '.stat-card', '.dashboard-grid', '.table-wrap'];
  for (const selector of required) assert.ok(css.includes(selector), 'Missing CSS selector ' + selector);
});

test('authentication layout is responsive and status footer stays outside the card', () => {
  assert.doesNotMatch(css, /\\.login-card h1[^}]*white-space:\\s*nowrap/);
  assert.match(css, /max-width:\\s*639px[\\s\\S]*?\\.item-fields\\s*\\{[^}]*grid-template-columns:\\s*minmax\\(0,\\s*1fr\\)/);
  assert.match(css, /\\.auth-status-footer\\s*\\{/);
  assert.match(login, /<footer className="auth-status-footer">/);
  assert.match(login, /API \\{apiLabel\\}/);
  assert.match(login, /Database \\{apiLabel\\}/);
});

test('authentication screens include the agreed Indonesian copy and separate OTP inputs', () => {
  for (const copy of ['Kata sandi', 'Email / Nomor telepon', 'Contoh: budi@email.com', 'Ingat saya', 'Lupa kata sandi?', 'Belum punya akun?', 'Buat Akun', 'Nama Lengkap', 'No. Telepon', 'Daftar dengan Gmail', 'Sudah punya akun?', 'Lupa Kata Sandi', 'Email / Nomor telepon terdaftar', 'Verifikasi OTP', 'Atur Kata Sandi Baru', 'Simpan Kata Sandi Baru']) {
    assert.ok(login.includes(copy), 'Missing auth copy: ' + copy);
  }
  assert.match(login, /Array\\(otpLength\\)\\.fill/);
  assert.match(login, /otp-map-placeholder/);
  assert.match(login, /Kirim ulang/);
  assert.match(login, /auth-password-wrap/);
  assert.match(login, /auth-bottom-link/);
  assert.doesNotMatch(login, /Daftarkan Usaha Baru|Kembali ke login<\\//);
});

