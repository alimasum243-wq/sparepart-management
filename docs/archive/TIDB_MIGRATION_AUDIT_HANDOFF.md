# Pre-Migration TiDB Audit Handoff

## Purpose
This document is the handoff gate between application hardening and the user's manual TiDB migration audit. No SQL in this repository has been executed against the user's TiDB instance by the coding agent.

## User's current database facts (reported / snapshot supplied by user)
- Database: `sparepart_db`
- Engine: TiDB Cloud Starter, MySQL-compatible
- User later supplied a table/index snapshot reporting 42 tables and 117 indexes, and separately confirmed all four migration-025 tables exist.
- User reports migration files 001–025 have been applied; this is user-confirmed, not independently queried by the coding agent.
- User reported only exploratory setup, no production usage or real business transactions.
- These are reported facts, not a fresh live inspection. Re-audit current schema before applying migration 026.

## Gate before asking user to run SQL
- [ ] All application-code blockers found in audit have either been fixed or explicitly listed as not implemented. (Current partial distributor return/history implementation and remaining gaps are documented.)
- [ ] Build, type-check, and CI pass on the hardening branch's latest commit.
- [ ] Migrations are consolidated, numbered, and checked for TiDB compatibility and safe re-run/partial-run behavior.
- [ ] Migration SQL does not drop or truncate user data.
- [ ] Every required table/column/index/constraint is compared against the actual database, not assumed.
- [ ] Seed SQL is separated from schema changes and reviewed for duplicates/unique-key behavior.
- [ ] Migration order/dependencies and rollback/recovery strategy are documented (where rollback is feasible; destructive DDL generally requires backup/restore plan).
- [ ] SQL is presented as a single ordered package with preflight checks, migration scripts, postflight verification, and recovery notes.
- [ ] Explicitly mark which SQL is safe to execute and which is conditional based on schema inspection.
- [ ] Final application-vs-database schema mapping and required-table checklist are reviewed.

## Audit outputs to produce for the user
1. **Preflight SQL**: database name, TiDB version, tables, columns, indexes, constraints, row counts, and migration-relevant schema checks. Updated preflight includes duplicate distributor-login checks and migration-023 table/columns.
2. **Migration package**: ordered scripts with exact filenames, purpose, prerequisites, and dependencies. Preliminary statement-level repository review is in `TIDB_MIGRATION_STATEMENT_REVIEW.md`.
3. **Conditional SQL**: instructions for only the missing columns/tables/indexes, avoiding duplicate DDL.
4. **Seed package**: product/COA/location/account seeds and idempotency review, separated from structural migration.
5. **Postflight SQL**: verify table/column/index presence, seed counts, references, and no accidental duplicate records.
6. **App compatibility report**: endpoint/UI feature mapped to required schema.
7. **Operational safety**: backup confirmation, credentials safety, transaction limitations for DDL, and how to stop if a statement fails.

## Current migration status note (important)
The user reports migrations 001–025 are applied. Migration 025 was executed and the user confirmed these four tables are present: `distributor_shortage_claims`, `distributor_shortage_claim_items`, `bank_statement_imports`, and `bank_statement_rows`. Do not rerun 025 blindly. Migration 026 is in main but has not been confirmed applied. Before using the opening-balance form, preflight and apply the latest `server/migrations/026_opening_cash_balances.sql`; if an earlier 026 version was run, rerun the latest additive file to seed account 3900 and ensure missing columns/indexes exist.
No migration SQL was executed by the coding agent.

## Additional migrations created during hardening
- `018_distributor_consignment_returns.sql`: unsold consignment return request tables. Pending requests do not post stock; owner approval posts movement.
- `019_consignment_delivery_print_audit.sql`: audited print/reprint requests for distributor delivery notes.
- `020_cash_reconciliation_sessions.sql`: cash/bank physical opening/closing count sessions; stores system opening and opening variance, then expected closing calculated from posted GL movement during the session.
- `021_retail_receipt_print_audit.sql`: retail sale item SKU snapshot and persistent receipt print/reprint audit log.
- `022_cash_account_source_type.sql`: cash/bank source classification (`RETAIL`, `SALES`, `GENERAL`); existing accounts default `GENERAL`, and owner can reclassify only before any journal/cash transaction history.
- `023_sales_report_print_event_audit.sql`: append-only print/reprint event log for distributor sales notes; rapid-print audit uses the first logged print timestamp. Legacy reports without event logs fall back to the migration-017 last-print timestamp and are labelled as legacy. Migration 023 is included in the migration-order review.
- `024_users_single_distributor_login.sql`: unique index enforcing one distributor login per distributor, matching current reset-password and distributor-creation logic; preflight duplicate check required.
- `025_shortage_claims_bank_statement_reconciliation.sql`: claim review/settlement audit tables and external bank-statement import/matching tables; user reports applied and four tables confirmed. Claim API now requires a posted delivery reference and caps cumulative claims. Claim approval/settlement remains informational and does not automatically post stock, AR or cash journals.
- `026_opening_cash_balances.sql`: opening cash/bank batch and journal-reference schema; uses CREATE plus ALTER ADD COLUMN IF NOT EXISTS for POSTED batch status and seeds 3900 Ekuitas Saldo Awal so an existing cash balance is not misclassified as a new owner capital contribution. User application is pending. Opening-balance posting accepts 110x cash and 111x bank subaccounts. New cash/bank account creation is capped to 1100–1109 and 1110–1119.\n- All are additive; review schema dependencies against TiDB before running.

## Cash reconciliation sessions (migration 020)
- Owner-only opening/closing count sessions per cash/bank account.
- Opening physical count and system GL opening are recorded separately, with opening variance. Expected close = system opening + posted journal-line movements created during the session window; closing count and closing variance are recorded.
- No automatic journal or loss/charge is posted.
- Pending code review/CI/acceptance: validate time zone conversion, accounts mapped to active ASSET ledger accounts, transfers, cash receipts/refunds, expenses, purchases, supplier payments, distributor remittances, and bank reconciliation.
- Cashier-level attribution and physical drawer identity are not yet separate from cash-account/session attribution.

## Remaining acceptance and integration checks before the gate

- Cash/bank subledger tie-out against GL and bank statements; all inflows/outflows/transfers and distributor payment allocations/unapplied amounts.
- Distributor portal: verify note-level totals, sales/payment/return histories, pending/approved/rejected states, and durable print/reprint logs end-to-end.
- Distributor consignment-return workflow: verify request, approval/rejection, stock reservation/validation, mixed-condition handling, movement posting, accounting-period checks, and no automatic refund.
- Distributor stock-custody reconciliation: handover minus approved sell-through minus approved returns, physical count, and variance proposal; no automatic distributor charge.
- Audit/security: authorization/IDOR isolation, duplicate/idempotency and concurrency safety, actor/timestamp/reason auditability; session expiry/revocation/logout and bootstrap controls.
- Investor reporting: source drill-down, pending vs posted, channel contribution, inventory valuation, liabilities/receivables, cash-source and physical reconciliation, trial balance/balance sheet consistency.
- Retail below-master-price exception approval workflow (reason and audit trail) and all pricing/HPP snapshot rules.
- Complete unit, integration, and E2E coverage; CI on exact latest head SHA.

## Critical accounting rules
- Consignment delivery is custody transfer only, not a sale, revenue, or receivable.
- Distributor sell-through is pending until owner approval; approved posting is exactly once.
- Payments are not silently reallocated. Allocation is explicit and traceable.
- Return of unsold consignment does not automatically create a refund or reduce an approved sale. It is a stock-custody return workflow.
- Good and damaged returned stock go to distinct controlled locations/statuses.
- Any stock/financial variance is a review item; no automatic distributor debt is created.
- Ecer and distributor channel revenue, costs, remittances, and cash sources must stay separately traceable.

## Current state
Code hardening PRs #14–#18, #20 and #22 have been merged to main and passed CI on their PR heads. This document still does not certify application readiness, live schema readiness, or migration safety. Enzonic deployment and runtime TiDB reconciliation remain unverified. Read-only transaction checks are in TIDB_TRANSACTION_INTEGRITY_AUDIT.sql; run them after migration 026.

## Migration 025 — new audit gap tables (not applied)
- `distributor_shortage_claims` / `_items`: distributor claim with optional delivery linkage, evidence reference, review status, approved quantities, HPP snapshots, approved charge and settlement fields. Claim approval is review metadata only; it does not post stock, AR, or GL.
- `bank_statement_imports` / `bank_statement_rows`: normalized bank statement batches/rows, fingerprint duplicate controls, unmatched/matched state, linked journal and reviewer audit. Matching does not create or edit journal entries. A unique matched-journal index prevents one posted journal from being matched to multiple statement rows.
- API/UI code has been added on the audit branch. Owner must preflight schema in `sparepart_db`, apply migration 025 only when reviewed, and then test on isolated synthetic data before production.
- No SQL has been executed by the coding agent.


## Authentication recovery addition — migration 032 (not applied)
- Adds a table to store only hashed one-time password-reset OTP codes with a ten-minute expiry and consumed status.
- Public account-access request and email OTP recovery require `AUTH_EMAIL_API_KEY`, `AUTH_EMAIL_FROM`, and `AUTH_ACCESS_REQUEST_TO` server environment values.
- Account access requests email owner/admin for manual identity and role verification; this flow does not create an enabled account or grant a role.
- No TiDB SQL or live email delivery has been executed by the coding agent.
