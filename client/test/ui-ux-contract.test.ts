import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const login = readFileSync(new URL('../src/features/auth/Login.tsx', import.meta.url), 'utf8');
const cashManagement = readFileSync(new URL('../src/features/accounting/CashManagement.tsx', import.meta.url), 'utf8');
const inventory = readFileSync(new URL('../src/features/inventory/index.tsx', import.meta.url), 'utf8');
const transactionHistory = readFileSync(new URL('../src/features/accounting/TransactionHistory.tsx', import.meta.url), 'utf8');

test('styles for ActionModal, ToastProvider, Sidebar and core feature classes exist', () => {
  const required = ['.action-modal', '.action-modal-header', '.modal-close-button', '.action-modal-description', '.action-modal-body', '.action-modal-actions', '.danger-button', '.modal-error', '.toast-viewport', '.toast-success', '.toast-error', '.module-tabs', '.password-field', '.icon-button', '.total-row', '.tag.danger', '.stat-card', '.dashboard-grid', '.table-wrap'];
  for (const selector of required) assert.ok(css.includes(selector), 'Missing CSS selector ' + selector);
});

test('authentication layout shows technical warnings only when API or database has an error', () => {
  assert.ok(css.includes('.auth-status-warning'));
  assert.ok(css.includes('.auth-status-dot.is-error'));
  assert.ok(css.includes('flex: 0 0 8px'));
  assert.ok(css.includes('@media (max-width: 480px)'));
  assert.ok(login.includes('{showTechnicalWarning && ('));
  assert.ok(login.includes("apiStatus === 'error' || databaseStatus === 'error'"));
  assert.ok(!login.includes('API {apiLabel}'));
  assert.ok(!login.includes('Database {databaseLabel}'));
});

test('authentication screens include the agreed Indonesian copy and six separate OTP inputs', () => {
  for (const copy of ['Kata sandi', 'Email / Nomor telepon', 'Contoh: budi@email.com', 'Ingat saya', 'Lupa kata sandi?', 'Belum punya akun?', 'Buat Akun', 'Nama Lengkap', 'No. Telepon', 'Daftar dengan Google', 'Sudah punya akun?', 'Lupa Kata Sandi', 'Email / Nomor telepon terdaftar', 'Verifikasi OTP', 'Atur Kata Sandi Baru', 'Simpan Kata Sandi Baru']) {
    assert.ok(login.includes(copy), 'Missing auth copy: ' + copy);
  }
  assert.ok(login.includes('otp.map((digit, index)'));
  assert.ok(login.includes('Array(otpLength).fill'));
  assert.ok(login.includes('Kirim ulang'));
  assert.ok(login.includes('auth-password-wrap'));
  assert.ok(login.includes('auth-bottom-link'));
  assert.ok(login.includes('Masuk dengan Google'));
  assert.ok(login.includes('Masuk dengan Facebook'));
  assert.ok(login.includes('Kembali ke halaman masuk'));
  assert.ok(login.includes('Syarat &amp; Ketentuan'));
  assert.ok(login.includes('Kebijakan Privasi'));
  assert.ok(login.includes('auth-legal-dialog'));
  assert.ok(login.includes('auth-card-header'));
  assert.ok(!login.includes('Daftarkan Usaha Baru'));
});

test('operational tables have mobile card rules while report table wrappers remain available', () => {
  assert.ok(css.includes('table.product-table.mobile-cards'));
  assert.ok(css.includes('td::before { content: attr(data-label);'));
  assert.ok(css.includes('@media (max-width: 640px)'));
  assert.ok(css.includes('.table-wrap'));
});

test('primary operational lists expose card labels on mobile', () => {
  for (const source of [cashManagement, inventory, transactionHistory]) {
    assert.ok(source.includes('product-table mobile-cards'));
    assert.ok(source.includes('data-label='));
  }
});
