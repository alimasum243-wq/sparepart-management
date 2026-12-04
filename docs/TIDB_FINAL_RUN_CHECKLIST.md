# TiDB Final Run Checklist (Owner preflight and automated execution)

**Before merge or manual dispatch.** Migration SQL runs through the approved GitHub Actions workflow (`.github/workflows/tidb-migrate.yml`), not from the sandbox. Verify backup and recovery prerequisites first. Protect credentials.

## 1. Snapshot backup
- [ ] Create TiDB Cloud snapshot just before schema changes.
- [ ] Record snapshot ID/time/database/operator and verify recovery procedure/target.
- [ ] Stop if snapshot cannot be confirmed restorable.

## 2. Migration runner preflight (historical 001–032; active 033/034)
- [ ] Configure GitHub repository Actions Secrets: `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`; set optional `DB_PORT`, `DB_SSL`, `DB_SSL_CA` as appropriate.
- [ ] Run workflow_dispatch in `dry-run` mode and inspect preflight output.
- [ ] For an existing application database, runner verifies required tables/columns and records historical 001–032 as `baseline-verified`; it does not execute historical SQL. Migration 027 is never rerun against an existing database. Only a truly empty DB executes 001–032 in order.
- [ ] Verify 030 tenant foundation, tenant_settings, tenant 1 UMI-001 and existing users tenant_id=1.
- [ ] Verify 031 tenant_id columns/indexes across tenant-scoped tables.
- [ ] Verify 032 auth password-reset token table/indexes.
- [ ] Before 033, check grouped duplicate pairs. Examples:
  ```sql
  SELECT tenant_id, account_code, COUNT(*) n FROM accounts GROUP BY tenant_id, account_code HAVING n > 1;
  SELECT tenant_id, sku, COUNT(*) n FROM products GROUP BY tenant_id, sku HAVING n > 1;
  SELECT tenant_id, account_code, COUNT(*) n FROM cash_accounts GROUP BY tenant_id, account_code HAVING n > 1;
  SELECT tenant_id, location_code, COUNT(*) n FROM stock_locations GROUP BY tenant_id, location_code HAVING n > 1;
  ```
  Repeat grouped duplicate preflight for all code columns listed in migration 033.
- [ ] Runner checks duplicates across all 27 tenant/code pairs and aborts with table/column/example if any are found. Verify zero duplicate reports in dry-run.
- [ ] Merge to `main` triggers `tidb-migrate.yml` automatically, or Owner dispatches `apply`. The runner inspects existing indexes and idempotently skips, drops+adds, or adds missing unique indexes; migration 033 ledger is recorded only after all 27 are verified.
- [ ] Migration 034 uses a new-table swap to avoid TiDB clustered primary key drop restrictions. Runner validates tenant_id + composite primary key and safely resumes an atomic rename interruption.

## 3. Integration tests
- [ ] After workflow `apply` completes, `run_db_tests=true` runs `RUN_DB_TESTS=true npm run test:integration --prefix server` automatically. Confirm it passes (use approved isolated DB when validating destructive scenarios).
- [ ] Set `RUN_DB_TESTS=true`, run `npm run test:integration` from `server/`.
- [ ] Confirm cross-tenant same-SKU/COA read-update isolation and existing transaction/stock scenarios pass.

## 4. UAT — 8 daily transaction flows
- [ ] Product create/edit and SKU lookup.
- [ ] Purchase receiving and supplier return / receivable 1210.
- [ ] Warehouse stock in/out and stock card.
- [ ] Retail cashier sale and receipt printing.
- [ ] Consignment delivery to distributor/sales.
- [ ] Owner approval of sales report and posting.
- [ ] Sales deposit against outstanding receivable; reject overpayment.
- [ ] Cash/bank posting, COA/journal and balance sheet/profit-loss review.

## 5. Backup/restore and go-live
- [ ] Restore snapshot to separate isolated TiDB target; never overwrite production for restore test.
- [ ] Validate row counts, tenant 1 data, login/session and critical transaction reads.
- [ ] Record evidence, approve readiness, schedule deploy and smoke test.
- [ ] Keep Post-V1 disabled: unset or `VITE_ENABLE_POST_V1=false`.

## 6. GitHub Actions migration workflow controls
- [ ] Workflow uses concurrency group `tidb-production-migrate` with `cancel-in-progress: false`.
- [ ] Missing required Secrets must fail with a clear repository Settings → Secrets and variables → Actions message.
- [ ] Dry-run is preflight-only and does not create or write the migration ledger.
- [ ] Confirm the workflow log contains no credential values; never print secrets.
