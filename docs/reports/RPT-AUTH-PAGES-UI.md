# Authentication Pages UI Refresh

## Scope
- Replaced the legacy public provisioning form with a public signup screen.
- Added separate visual states for login, signup, forgot password, six-digit OTP, signup profile completion, and new password.
- Updated Indonesian labels, placeholders, password visibility controls, resend countdown, bottom navigation, and API/database status footer.
- Kept the change UI-only. OTP delivery, OTP verification, account provisioning, password recovery submission, and Google OAuth remain deferred until the email provider is configured.

## Files
- `client/src/features/auth/Login.tsx`
- `client/src/App.tsx`
- `client/src/style.css`
- `client/test/ui-ux-contract.test.ts`
- `client/test/auth-routing-tenant-contract.test.ts`
- `docs/CURRENT_STATE.md`

## Validation
- GitHub Actions CI run `47400746390` (run #1814): PASS on `930d3660f6e14d42e5909966c9c9aefcab0d1af6`; server/client typecheck, server/client tests, and server/client artifact builds all PASS.
- Local typecheck/tests/build: not run in the repository environment.
- Production deployment and email configuration: not performed.
