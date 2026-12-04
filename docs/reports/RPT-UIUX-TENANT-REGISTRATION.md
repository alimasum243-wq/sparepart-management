# UI/UX Frontend dan Pendaftaran Tenant

## Ruang lingkup
- Penyempurnaan styling modal/toast/tab/table, topbar, responsivitas layar laptop dan HP.
- Form pendaftaran usaha dengan header kunci provisioning, kontrak tenant, validasi password, dan layar sukses pengisian otomatis login.
- Contract/unit checks CSS dan form onboarding.

## File
- client/src/features/auth/Login.tsx
- client/src/style.css
- client/test/ui-ux-contract.test.ts
- docs/CURRENT_STATE.md

## Validasi — GitHub Actions CI PASS
- Workflow run: [47366609020](https://github.com/alimasum243-wq/sparepart-management/actions/runs/47366609020) (run #1789).
- Server TypeScript typecheck: PASS.
- Server tests: PASS.
- Client TypeScript typecheck: PASS.
- Client tests (termasuk kontrak CSS/form tenant): PASS.
- Build server dan client artifacts: PASS.
- CI source/test commit: `f5480da8435c2989bab3f62b2a9c75f35338728d`. Tidak mengklaim test lokal; runtime dependencies sandbox tidak tersedia.
- Tidak ada perubahan backend accounting/journal atau database.
- Post-V1 tetap hidden default (`VITE_ENABLE_POST_V1` tidak diaktifkan).

## Status
CI GitHub Actions PASS. PR #92 terbuka menunggu review Owner.


## Signup OTP and login UX revision
- Branch: `feat/auth-signup-email-wa-otp` (from `main`).
- Client: login/signup/OTP/profile stages and requested microcopy; conditional tenant fallback; clean footer; auto-login dashboard transition.
- Server: public request OTP, verify OTP, and complete signup endpoints; hash OTP and verification token, 5-minute OTP expiry, five failed-attempt lock, IP/email/phone throttling, Indonesian E.164 normalization, email via Resend, optional WA gateway; active tenant/OWNER provision plus session cookie.
- Migration: `server/migrations/035_auth_signup_otp.sql` adds OTP and one-time verification token ledger.
- Tests: `client/test/auth-routing-tenant-contract.test.ts` and `server/test/auth-signup-contract.test.ts` contract coverage.
- CI: [GitHub Actions run 47385564511](https://github.com/alimasum243-wq/sparepart-management/actions/runs/47385564511) PASS. Server typecheck PASS, server tests PASS, client typecheck PASS, client tests PASS, server/client builds PASS on code/test SHA `813ddaa2aef89b328466331d6e973171ea961688`. No local execution claim; no SQL executed against TiDB from sandbox.
