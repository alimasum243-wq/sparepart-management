# Current Repository State

**Status: CODE_COMPLETE_PENDING_TIDB_GO_LIVE**

Wave 4/5 code and go-live preparation artifacts submitted for review. Final gap-closure changes are prepared in one dedicated PR; CI and production TiDB/UAT/restore gates remain pending.

## Completed code waves
- Wave 1 auth/session foundations (030, 032) and Wave 2 tenant columns (031) are existing artifacts.
- Wave 3A accounting tenant-scoped modules and Wave 3B sales-canvas isolation are previous completed waves.
- Wave 4 migration 033 replaces 27 global business-code UNIQUE constraints with tenant-composite keys and synchronizes schema snapshot. Migration 034 scopes owner audit thresholds to tenant and updates the schema snapshot.
- Wave 5 adds tenant provisioning, DB ACTIVE/expiry auth checks, and tenant-aware readiness checks.

## V1 daily scope ACTIVE
Products, purchasing, warehouse/stock, retail, sales consignment/approval/deposits, cash/bank, COA/journal, balance sheet and profit/loss.

## Post-V1 frozen and hidden by default
Shortage claims have no operational navigation entry; bank reconciliation and investor contributions are hidden unless `VITE_ENABLE_POST_V1=true`.

## Files included in this PR
- `AGENTS.md`, `server/migrations/033_multi_tenant_composite_unique_keys.sql`, `database/schema_current.sql`.
- `server/src/modules/system/tenants.ts`, `server/src/modules/system/router.ts`, `server/src/middleware/tenant-access.ts`, `server/src/modules/sales-canvas/shared.ts`, `server/src/modules/system/db-health.ts`.
- `client/src/App.tsx`, `client/src/components/Sidebar.tsx`.
- `server/test/tenant-schema-wave4.test.ts`, `server/test/tenant-provision.test.ts`, updated `server/test/tenant-access.test.ts`, `server/test/db-integration.test.ts`.
- `docs/TIDB_FINAL_RUN_CHECKLIST.md`, `docs/reports/RPT-FINAL-CODE.md`.

## Final code gap closure (branch `feat/v1-multitenant-go-live-final-gaps`)
- Login accepts optional uppercase `tenant_code`, searches active/unexpired tenants, and returns a clear ambiguity response instead of pinning login to tenant 1.
- Login and `/api/auth/me` expose tenant code and business name; UI login form and authenticated header identify the active business.
- Global singleton audit threshold settings are now tenant scoped through migration 034, provisioned per tenant, and isolated in report routes.
- Tenant provisioning seeds all 16 V1-required COA accounts with expected account types; TiDB Serverless advisory-lock unavailability is handled while transaction/unique tenant-code constraints remain the integrity gate.
- `/admin/audit/cash-sources` nine SQL statements now scope tenant ID across cash accounts, ledger accounts, operational sources, journal entries, and journal lines.
- Integration fixtures now include tenant ID and accounting-period guard invocation follows `(conn, tenantId, date)` signature. Added COA/auth/cash-source contract tests.
- This is code-only work. No production TiDB SQL, deployment, UAT, or backup/restore was run.

## TiDB migration runner automation (PR branch `feat/tidb-migration-runner-serverless-v2`)
- Added `server/scripts/migrate-tidb.ts` and `npm run migrate:tidb` with TLS matching `server/src/db.ts`, `--dry-run` / `--apply`, and SHA-256 `schema_migrations` ledger.
- Existing app databases verify required core tables/columns and baseline-record historical 001–032 without executing SQL; recorded 027 is never rerun. Truly empty databases bootstrap historical migrations in order.
- Migration 033 performs duplicate preflight for all 27 tenant/code pairs, plans skip/drop+add/add-only from information_schema index state, and verifies indexes before recording.
- Migration 034 uses TiDB-safe v2 table swap (no in-place clustered primary key drop), preserves tenant IDs if source includes tenant_id, and verifies composite PK. Runner supports recovery after interrupted atomic rename.
- Added offline contract tests and `.github/workflows/tidb-migrate.yml` (main push auto-apply, dispatch apply/dry-run, serialized concurrency, DB Secrets check, optional post-apply integration tests).
- No production SQL was executed from sandbox. Owner backup/recovery, UAT, and restore gates remain outstanding.

## [NEXT] Go-live gates
1. GitHub Actions CI for migration automation PR green, including runner contract tests. Follow-up hardening commit `3012ab4cfcb2e113549a805aa8f1b054d630262a` passed CI run `47361338664` (server/client typecheck, server/client tests, server/client builds). Docs evidence update is being committed separately.
2. Owner confirms required GitHub Actions DB Secrets and verified TiDB snapshot/recovery plan before merge. Merge to main triggers migration workflow; Owner may also dispatch dry-run/apply.
3. Confirm migration workflow evidence and post-apply DB integration tests.
4. UAT eight daily transaction flows and isolated backup/restore check.
5. Only with evidence, update status to GO_LIVE_VERIFIED and enable tenant production access.

## Evidence
- GitHub Actions CI run 47353746978 passed for source changes (server/client typecheck, server/client tests, and builds); documentation update commit requires its own CI pass.
- Local tests/typecheck/build: not claimed.
- Production TiDB SQL, deployment, smoke tests: not performed.


## Frontend UX / tenant registration follow-up (PR branch `feat/uiux-registration-responsive`)
- Added a public login-screen tenant provisioning flow wired to POST /api/system/tenants/provision with x-provision-key; validates confirmation locally and displays tenant code, owner username, COA seed count, and a direct login-fill action.
- App authentication flow and V1 accounting/journal backend are unchanged. Post-V1 remains hidden by default.
- Added responsive CSS refinements for modal, toast, tab/table wrappers, topbar, inputs/touch targets, action wrapping and mobile item fields.
- Added client CSS/form contract tests and a concise report at docs/reports/RPT-UIUX-TENANT-REGISTRATION.md.
- GitHub Actions CI run 47366609020 (run #1789) passed on code/test commit `f5480da8435c2989bab3f62b2a9c75f35338728d`: server typecheck/tests, client typecheck/tests, and server/client artifact builds all PASS. Documentation-only updates are excluded by workflow path filters.


## Auth routing and login UX hardening (branch `feat/auth-routing-login-tenant-ux`)
- Login page now starts with only identity and password; tenant code appears only after the API explicitly reports `ambiguous: true`.
- Login API resolves credentials across active, non-expired tenants and returns an explicit ambiguity flag when multiple tenants match; tenant-code filtering remains available as the secure fallback.
- Added URL-aware unauthenticated/authenticated guards for `/login`, `/daftar-usaha`, `/register`, `/`, `/dashboard`, and existing module deep links. Successful login and logout normalize the address bar.
- Tenant registration is available at a dedicated `/daftar-usaha` URL and returns to login with owner username and tenant code prefilled after successful provisioning.
- Sidebar uses a fixed-height flex layout with only the central navigation region scrollable; dropdown groups no longer clip their expanded content and the active group auto-expands.
- Dashboard header now separates the page title from the tenant/role identity badge; technical tenant codes are not displayed in the header.
- Vanilla CSS refinements cover modal/toast components, mobile touch sizing, one-column item fields, login-card sizing and overflow containment. Post-V1 remains disabled unless explicitly enabled; no V1 accounting/journal logic was changed.
- Client contract coverage added for styling, sidebar scroll behavior, auth routing, ambiguous-login fallback and tenant provisioning payload.
- GitHub Actions CI run 47374453466 (run #1793) passed on code/test commit `c452212a5c9bf6455718d9ef3f791d929c5ab910`: server typecheck/tests, client typecheck/tests, and server/client artifact builds all PASS. No local test/build claim.


## TiDB migration legacy-schema preflight correction (branch `fix/tidb-migration-legacy-schema-preflight`)
- Added `server/migrations/000_legacy_core_tables.sql` with idempotent `CREATE TABLE IF NOT EXISTS` DDL for products, stock_locations, stock_movements, suppliers, and supplier_payments, sourced from `database/schema_current.sql`.
- Migration runner creates only missing allowlisted legacy tables in `--apply`; existing tables are skipped and left untouched. Dry-run reports the bootstrap plan without executing DDL.
- Before migration 033, preflight validates every one of its 27 target tables and `tenant_id` column using information_schema and aggregates missing objects. Missing non-legacy tables remain blockers with diagnostics.
- Added tests for the 27-target preflight contract, information_schema table/column checks, official schema DDL equality, and existing-table skip behavior. CI evidence pending PR checks; no SQL executed from sandbox.

## Authentication page visual refresh (branch `feat/auth-pages-ui-refresh`)
- Reworked the public authentication UI into distinct Login, Buat Akun, Lupa Kata Sandi, Verifikasi OTP, Lengkapi Profil Usaha, and Atur Kata Sandi Baru screens.
- Applied Indonesian copy, input placeholders, password visibility toggles, six separate OTP digit fields, resend countdown, bottom-of-card navigation, and API/database status footer.
- Public `/daftar-usaha` and `/register` routes now open the new signup screen instead of the legacy administrator provisioning form.
- This PR is intentionally UI-only. Signup/recovery OTP sending, OTP verification, account activation, and password reset submission remain unconnected until the email provider is configured. No email sender, secret, database, or production environment configuration was changed.
- Added client contract tests for the new authentication copy, routes, responsive styles, and deferred OTP integration.
- GitHub Actions CI run `47400746390` (run #1814) PASS on head `930d3660f6e14d42e5909966c9c9aefcab0d1af6`: server/client typecheck, server/client tests, and server/client artifact builds all PASS.
- Local typecheck/tests/build and production deployment are not claimed.

## Dashboard financial UX refresh (branch `feat/dashboard-financial-ux-refresh`)
- Added tenant-scoped dashboard summary fields for yesterday retail sales, month-to-date retail sales, prior-month net profit, and a complete seven-day Jakarta-date retail sales series while retaining all legacy response fields.
- Reworked the financial dashboard with a navy net-profit hero, animated Rupiah count-up, persistent privacy toggle, prior-month delta, seven-day sparkline, two hero submetrics, and four compact KPI cards.
- Added Indonesian date and split-Rupiah formatters, friendly role labels, localized route/sidebar labels, sidebar logout, error-only server warning, revised footer, and mobile thumb navigation.
- Preserved the sidebar's single scroll region and active-group expansion contract. Narrow-phone KPI grid remains two columns at widths <=420px.
- Added client and server dashboard contract tests. Responsive CSS covers the requested 360px, 390px, 768px, and 1280px layout ranges; browser-based screenshot verification is pending CI/runtime availability.
- GitHub Actions CI run `47408293207` (run #1823) PASS on head `c1ff0ede1da4db3cb47514e0c84f1c30e6f5a0ea`: server/client typecheck, all server/client tests, and server/client builds PASS.
- Local typecheck/tests/build and production deployment are not claimed. Browser screenshot verification was not run.

## Google & Facebook OAuth end-to-end (branch `feat/auth-oauth-end-to-end`)
- Added additive TiDB-safe migration 035 for `user_oauth_identities`, including global provider identity uniqueness and tenant/user lookup index; migration runner explicitly verifies the new table, columns, and indexes after apply.
- Added Google and Facebook Authorization Code Flow endpoints, signed HttpOnly SameSite=Lax state cookies, provider profile verification, active-user/tenant matching, OAuth identity linking, session creation, and friendly disabled-provider redirects.
- Existing account matching is exact on normalized email. When an email matches multiple active businesses, a short-lived signed HttpOnly pending cookie allows the user to select the correct tenant code before linking.
- New OAuth users receive a 15-minute signed HttpOnly onboarding cookie. Completing the business name provisions a new active tenant, the 16 V1 COA accounts, cash account, warehouse, OWNER account, generated unique username, and OAuth identity in one provisioning transaction, then creates an authenticated session.
- Tenant provisioning now generates an owner username server-side when omitted; the regular login identity remains Email / Nomor telepon.
- Auth UI adds Google/Facebook buttons and provider status handling, OAuth onboarding and ambiguity resolution, Indonesian copy, clickable legal modals, navy dashboard-style card header, corrected remember-me checkbox sizing, and error-only technical status warning.
- No OAuth credentials are committed. Configure the four provider credentials and optionally `OAUTH_REDIRECT_BASE_URL` in the server environment. OAuth provider console callback URLs must match `/api/auth/oauth/google/callback` and `/api/auth/oauth/facebook/callback` on that origin.
- Migration SQL is committed only; no production TiDB SQL was executed. GitHub Actions CI #1841 PASS: server/client typecheck, server/client tests, and both builds via `npm run build:artifacts`.

## Beginner-friendly store UX refresh (branch `feat/beginner-friendly-store-ux`)
- Frontend-only Indonesian terminology helpers now map document statuses and stock-adjustment types without changing backend enum values or API contracts.
- Sidebar navigation adds separate daily-operations and finance/bookkeeping captions while preserving the original `navGroups`, single `.nav-groups` scroll container, and `activeGroup` expansion lookup.
- Dashboard adds a dismissible, localStorage-persisted three-step quick-start checklist only when all requested opening-business metrics are zero.
- Inventory, retail-sales, transaction-history, and sales-canvas operational product tables gain mobile card presentation and per-cell labels at <=640px; dense report wrappers retain `.table-wrap`.
- Added regression tests for Indonesian status/type labels, quick-start visibility contract, sidebar captions, and mobile table styling.
- No backend logic, backend enums, API endpoints, or server files are changed. Browser viewport screenshot checks and client/server CI are pending; no local npm test/build is claimed.


## Repository instructions — two AI work modes
- Updated root `AGENTS.md` on branch `chore/agents-two-work-modes` to distinguish Discussion/Audit/Debugging from PR Execution while keeping business rules, tenant/database security, migration immutability, and verification honesty locked in both modes.
- This documentation-only change does not alter application code, tests, migrations, or database state.
