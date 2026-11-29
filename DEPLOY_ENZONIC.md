# Deploy Sparepart di Enzonic Deploy (source-based Node.js)

## Build and runtime
- Framework: Node.js / Express (source, not Docker)
- Build command: `npm run build`
- Start command: `npm start`
- Root directory: repository root
- Node.js: 22 LTS (the deployment target agreed for this project)

The root `package.json` installs and builds both `server` and `client`.
The Express server serves `client/dist` and the API from the same origin.

## Environment variables
Set these in Enzonic Production environment:
- `NODE_ENV=production`
- `PORT` (use the platform-provided port; do not hardcode)
- `DB_HOST` (TiDB host)
- `DB_PORT=4000`
- `DB_USER` (TiDB username)
- `DB_PASSWORD` (TiDB password)
- `DB_NAME=sparepart_db`
- `DB_SSL=true`
- `AUTH_TOKEN_SECRET` (random secret, at least 64 characters)
- `OWNER_SETUP_KEY` only if a first-owner setup is still required; otherwise omit it.
- `CLIENT_ORIGIN` is not needed for same-origin production hosting; leave unset.

Do not commit `.env`. Never paste database credentials into GitHub or chat.

## Database safety
Do not run old migrations 002, 003, or 004 automatically. The existing TiDB database has already received parts of those schema changes. Back up first and inspect schema before applying any migration.

Current reported database state: the user confirms migrations 001–025 and migration 026 have been applied. On 2026-11-29, the user reported 100% success for migration 026 and confirmed `opening_balance_batches`, three new `opening_balances` reference columns, and account 3900 Ekuitas Saldo Awal. This status is user-reported and has not been independently queried by the assistant. Use the latest file at server/migrations/026_opening_cash_balances.sql. Do not record the same opening cash balance again as a regular Setoran Modal transaction.

Migration 027 is now merged in PR #37. Before deploying the new supplier-return workflow, run `server/migrations/027_supplier_return_credit_notes.sql` in TiDB and verify the 1210 account, purchase-return split columns, `supplier_credit_notes`, and `supplier_credit_settlements`. This migration backfills existing posted returns as payable offsets and does not delete or rewrite transaction amounts. The assistant has not run this migration or queried the live database.

## Deployment verification
A GitHub merge does not prove Enzonic has deployed the commit. After Enzonic builds, verify the deployed commit/build log, open the public site, log in with an owner account, and run a controlled smoke test. Do not enter real transactions until the database integrity audit and UAT gates in docs/PRODUCTION_READINESS_EXECUTION_PLAN.md are complete. Deployment status has not yet been independently verified.
