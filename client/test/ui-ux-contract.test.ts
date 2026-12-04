import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
const login=readFileSync(new URL('../src/features/auth/Login.tsx',import.meta.url),'utf8');
test('styles for ActionModal, ToastProvider, Sidebar and core feature classes exist',()=>{const required=['.action-modal','.action-modal-header','.modal-close-button','.action-modal-description','.action-modal-body','.action-modal-actions','.danger-button','.modal-error','.toast-viewport','.toast-success','.toast-error','.module-tabs','.password-field','.icon-button','.total-row','.tag.danger','.stat-card','.dashboard-grid','.table-wrap'];for(const selector of required)assert.ok(css.includes(selector),'Missing CSS selector '+selector)});
test('auth heading wraps and touch responsive layout rules are enforced',()=>{assert.doesNotMatch(css,/\.login-card h1[^}]*white-space:\s*nowrap/);assert.match(css,/max-width:\s*639px[\s\S]*?\.item-fields\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);assert.match(css,/input,select,textarea\s*\{[^}]*font-size:\s*16px\s*!important/)});
test('public signup uses OTP verification and creates profile with strong password',()=>{assert.ok(login.includes('/api/auth/signup/request-otp'));assert.ok(login.includes('/api/auth/signup/verify-otp'));assert.ok(login.includes('/api/auth/signup/complete'));assert.ok(login.includes('Verifikasi & Daftar'));assert.ok(login.includes('minLength={12}'));});
