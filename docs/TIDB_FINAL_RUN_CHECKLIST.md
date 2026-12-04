# TiDB Final Run Checklist (Owner preflight and automated execution)

**Before merge or manual dispatch.** The approved GitHub Actions workflow (`.github/workflows/tidb-migrate.yml`) runs migrations; sandbox does not execute SQL. Verify snapshot and recovery prerequisites first.

## 1. Snapshot backup
- [ ] Create TiDB Cloud snapshot just before schema changes.
- [ ] Record snapshot ID/time/database/operator and verify recovery procedure/target.
- [ ] Stop if snapshot cannot be confirmed restorable.

## 2. Runner preflight for historical 001–032 and active 033/034
- [ ] Configure repository Actions Secrets `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`; optional `DB_PORT`, `DB_SSL`, `DB_SSL_CA` as needed.
- [ ] Dispatch the workflow in `dry-run` mode and review preflight logs.
- [ ] Existing application DBs verify required core tables/columns and baseline-record 001–032 without executing them. Migration 027 is protected from rerun. Only a truly empty DB bootstraps historical migrations.
- [ ] Verify 030 tenant foundation, tenant_settings, tenant 1 UMI-001 and existing users tenant_id=1.
- [ ] Verify 031 tenant_id columns/indexes across tenant-scoped tables.
- [ ] Verify 032 auth password-reset token table/indexes.
- [ ] Migration 034 verifies tenant_id and composite PK `(tenant_id,id)` using information_schema; if needed it uses a v2 table swap (never in-place `DROP PRIMARY KEY`).
- [ ] Before 033, check grouped duplicate pairs. Examples:
  ```sql
  SELECT tenant_id, account_code, COUNT(*) n FROM accounts GROUP BY tenant_id, account_code HAVING n > 1;
  SELECT tenant_id, sku, COUNT(*) n FROM products GROUP BY tenant_id, sku HAVING n > 1;
  SELECT tenant_id, account_code, COUNT(*) n FROM cash_accounts GROUP BY tenant_id, account_code HAVING n > 1;
  SELECT tenant_id, location_code, COUNT(*) n FROM stock_locations GROUP BY tenant_id, location_code HAVING n > 1;
  ```
  Repeat grouped duplicate preflight for all code columns listed in migration 033.
- [ ] Runner preflights duplicates for all 27 tenant/code pairs and stops with table/column/example if duplicates exist.
- [ ] Merge to main (automatic push trigger) or dispatch `apply`; runner inspects index state and safely skips, drops+adds, or adds missing indexes. Migration 033 is recorded only after all indexes verify.

## 3. Integration tests
- [ ] After workflow apply, `run_db_tests=true` triggers `RUN_DB_TESTS=true npm run test:integration --prefix server` automatically. Confirm passing result in approved DB context.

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

## 6. GitHub Actions migration workflow
- [ ] Verify concurrency group `tidb-production-migrate` and `cancel-in-progress: false` serialize runs.
- [ ] Missing DB Secrets should fail with clear repository Settings → Secrets and variables → Actions instructions.
- [ ] Dry-run is preflight-only and does not create/write schema_migrations.
- [ ] Confirm workflow logs do not disclose secret values.
