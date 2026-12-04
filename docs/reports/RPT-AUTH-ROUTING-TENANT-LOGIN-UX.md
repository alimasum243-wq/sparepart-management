# Auth Routing, Login UX, Sidebar, and Tenant Registration

## Changes
- Login form reduced to username/email/phone and password; tenant code is revealed only after an ambiguous credential response.
- Login backend performs tenant-wide credential lookup within active, unexpired tenants and returns `ambiguous: true` when multiple tenant records match.
- Public routes `/login`, `/daftar-usaha`, and `/register` are guarded against authenticated and unauthenticated sessions; existing module deep links remain supported.
- Dedicated tenant registration URL reuses the provisioning contract and redirects to login with tenant code and Owner username prefilled.
- Sidebar fixed-height flex layout keeps the logo and account footer fixed while the middle navigation is the only scrolling region.
- Topbar no longer shows technical tenant codes in the page-heading area; tenant name and role appear as compact identity metadata.
- Vanilla CSS tuned for responsive layout, input sizing, touch targets, login card, tables and horizontal overflow.

## Files
- `client/src/App.tsx`
- `client/src/features/auth/Login.tsx`
- `client/src/components/Sidebar.tsx`
- `client/src/style.css`
- `server/src/modules/auth/router.ts`
- `client/test/auth-routing-tenant-contract.test.ts`
- `docs/CURRENT_STATE.md`

## Safety
- No accounting/journal V1 backend logic changed.
- Post-V1 stays hidden unless `VITE_ENABLE_POST_V1=true`; this PR does not enable it.
- No production database SQL or migration execution.

## Validation — GitHub Actions CI PASS
- Workflow run [47374453466](https://github.com/alimasum243-wq/sparepart-management/actions/runs/47374453466), run #1793.
- Server TypeScript typecheck: PASS.
- Server tests: PASS.
- Client TypeScript typecheck: PASS.
- Client tests (including auth routing, tenant fallback, provisioning payload and sidebar CSS contracts): PASS.
- Server/client artifact build: PASS.
- Tested source/test commit: `c452212a5c9bf6455718d9ef3f791d929c5ab910`.
- Local tests/typecheck/build were not run in the sandbox.
