# TiDB Final Run Checklist (Owner one-time execution)

**Run after merge and green CI.** Operator checklist only; app does not execute SQL automatically. Protect credentials.

## 1. Snapshot backup
- [ ] Create TiDB Cloud snapshot just before schema changes.
- [ ] Record snapshot ID/time/database/operator and verify recovery procedure/target.
- [ ] Stop if snapshot cannot be confirmed restorable.

## 2. Preflight migrations 026 / 030 / 031 / 032 / 033 / 034
- [ ] Inspect migration ledger and expected 026 artifacts; do not rerun if already applied.
- [ ] Verify 030 tenant foundation, tenant_settings, tenant 1 UMI-001 and existing users tenant_id=1.
- [ ] Verify 031 tenant_id columns/indexes across tenant-scoped tables.
- [ ] Verify 032 auth password-reset token table/indexes.
- [ ] Verify 034 was applied once after 033: audit_rule_settings has tenant_id and composite primary key (tenant_id,id); existing settings row remains tenant 1.
- [ ] Before 033, check grouped duplicate pairs. Examples:
  ```sql
  SELECT tenant_id, account_code, COUNT(*) n FROM accounts GROUP BY tenant_id, account_code HAVING n > 1;
  SELECT tenant_id, sku, COUNT(*) n FROM products GROUP BY tenant_id, sku HAVING n > 1;
  SELECT tenant_id, account_code, COUNT(*) n FROM cash_accounts GROUP BY tenant_id, account_code HAVING n > 1;
  SELECT tenant_id, location_code, COUNT(*) n FROM stock_locations GROUP BY tenant_id, location_code HAVING n > 1;
  ```
  Repeat grouped duplicate preflight for all code columns listed in migration 033.
- [ ] Owner approves and applies migration 033 once after verified backup/preflight. Inspect each ALTER result. For partial application, inspect actual indexes and recovery before proceeding—never blindly rerun.

## 3. Integration tests
- [ ] Use approved isolated DB with 026/030/031/032/033 complete.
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
