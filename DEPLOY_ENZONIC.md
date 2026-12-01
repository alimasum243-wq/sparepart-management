# Deploy Sparepart di Enzonic Deploy (source-based Node.js)

## Build and runtime
- Framework: Node.js / Express (source, not Docker)
- Build command: `npm run build`
- Start command: `npm start`
- Root directory: repository root
- Node.js: 22 LTS

The root build installs the locked server and client dependencies sequentially, builds both applications, then removes build-only dependencies:
- Server: `npm prune --omit=dev` keeps only runtime dependencies.
- Client: `client/node_modules` is removed because production serves the compiled static files in `client/dist`; it is not needed at runtime.
- The compiled outputs `server/dist` and `client/dist` must remain available to the running service.
- Vite production source maps are disabled to reduce generated artifact size.

The `build:artifacts` script is used by GitHub Actions after dependencies have been installed. Enzonic should continue using the root `npm run build` command so its build environment installs dependencies itself. Do not change Enzonic's start command.

GitHub Actions runs server tests and compiles both apps on pull requests and pushes to main. Documentation-only changes (`docs/**`, Markdown files and `AGENTS.md`) are excluded by workflow path filters; mixed changes that include application/code files still run CI.

**Important deployment distinction:** this repository controls GitHub Actions CI only. Enzonic's own Git-connected auto-deploy trigger is configured in the Enzonic dashboard, not in this repository's workflow. The repository cannot guarantee that documentation-only commits will avoid an Enzonic deployment. If the Enzonic project supports path-based deploy exclusions, configure the same documentation patterns there; otherwise use a deployment branch/manual promotion policy. Verify the setting in Enzonic before assuming deploy quota is protected.

The Express server serves `client/dist` and the API from the same origin.

## Environment variables
Set these in Enzonic Production environment:
- `NODE_ENV=production`
- `PORT` (use the platform-provided port; do not hardcode)
- `DB_HOST` (TiDB host)
- `DB_PORT=4000`
- `DB_USER` (TiDB username)
- `DB_PASSWORD` (secret)
- `DB_NAME=sparepart_db`
- `DB_SSL=true`
- `AUTH_TOKEN_SECRET` (random secret, at least 64 characters)
- `OWNER_SETUP_KEY` only if a first-owner setup is still required; otherwise omit it.
- `CLIENT_ORIGIN` is not needed for same-origin production hosting; leave unset.

Do not commit `.env`. Never paste database credentials into GitHub or chat.

## Database safety
Do not run old migrations 002, 003, or 004 automatically. The existing TiDB database has already received parts of those schema changes. Back up first and inspect schema before applying any migration.

Current reported database state: the user confirms migrations 001–025 and migration 026 have been applied. On 2026-11-29, the user reported 100% success for migration 026 and confirmed `opening_balance_batches`, three new `opening_balances` reference columns, and account 3900 Ekuitas Saldo Awal. This status is user-reported and has not been independently queried by the assistant. Use the latest file at server/migrations/026_opening_cash_balances.sql. Do not record the same opening cash balance again as a regular Setoran Modal transaction.

Migration 027 is present at `server/migrations/027_supplier_return_credit_notes.sql`. The owner reported on 2026-11-29 that the migration's schema objects were applied and verified in TiDB: account 1210, the two purchase-return split columns, and `supplier_credit_notes` / `supplier_credit_settlements`. The reported policy is `payable_offset_amount=0` and `supplier_credit_amount=total`. **Do not rerun migration 027 on this already-migrated database.** The repository migration has been aligned to that policy for fresh or separately prepared databases. Every purchase return is recorded as a supplier receivable on 1210; it never offsets trade payables 2100. Only actual refunds received are settled into cash/bank; applying credit to a future purchase is not supported.

Migration 028 is a corrective, additive migration at `server/migrations/028_purchases_cash_account_id.sql`. Production inspection on 2026-11-30 confirmed `purchases.cash_account_id` was missing while `supplier_payments.cash_account_id` already existed. Migration 028 adds only the missing nullable BIGINT column; it does not rewrite or delete existing purchase records. Apply migration 028 once to the production TiDB database after taking a backup. Do not rerun migrations 027 or earlier as part of this repair.

Migration 029 is a corrective, additive migration at `server/migrations/029_distributor_sales_due_date.sql`. Production inspection on 2026-11-30 found that `distributor_sales_reports.due_date` is absent even though distributor invoice, approval, and receivables-aging workflows read or write it. Apply migration 029 once after a backup. It adds only a nullable DATE column and preserves all existing sales reports. Do not rerun unrelated historical migrations.

## Deployment verification
A GitHub merge does not prove Enzonic has deployed the commit. After Enzonic builds, verify the deployed commit/build log, open the public site, log in with an owner account, and run a controlled smoke test. Do not enter real transactions until the database integrity audit and UAT gates in docs/PRODUCTION_READINESS_EXECUTION_PLAN.md are complete.
