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
- GitHub Actions: pending.
- Local typecheck/tests/build: not run in the repository environment.
- Production deployment and email configuration: not performed.
