# RPT-FINAL-CODE — V1 daily + multi-tenant final gap closure

## Status
**CODE_COMPLETE_PENDING_TIDB_GO_LIVE** remains the authoritative status. Final code changes are submitted in one PR for GitHub Actions CI validation. Production TiDB SQL, deployment, UAT, and restore validation were not executed.

## Scope and file inventory
- `server/src/modules/auth/router.ts`: login lookup no longer hardcodes tenant 1; accepts optional uppercase `tenant_code`, searches ACTIVE and unexpired tenants, rejects ambiguous identities with a request for tenant code, and returns tenant code/business name.
- `server/src/modules/sales-canvas/shared.ts`: authenticated session identity loads tenant code and business name for `/api/auth/me`.
- `client/src/features/auth/Login.tsx`, `client/src/App.tsx`, `client/src/services/types.ts`, `client/src/style.css`: optional tenant-code login input and active business/tenant identity shown in authenticated header.
- `server/src/modules/system/tenants.ts`: tenant provisioning COA seed now includes the 16 required V1 codes with correct account types, and seeds tenant-specific audit thresholds. Advisory GET_LOCK failures/no-op support do not block provisioning; transaction and tenant-code uniqueness remain the data integrity safeguards.
- `server/migrations/034_tenant_audit_rule_settings.sql`, `database/schema_current.sql`, and `server/src/modules/sales-canvas/routes/reports.ts`: make owner audit rule settings tenant-specific and scope reads/updates by tenant.
- `server/src/modules/sales-canvas/routes/reports.ts`: all nine SQL queries in `GET /admin/audit/cash-sources` explicitly scope tenant IDs across every operational source and joins, including cash_accounts, accounts, retail_sales, retail_sale_returns, distributor_payment_submissions, supplier_credit_settlements, journal_entries, and journal_lines.
- `server/test/db-integration.test.ts`: accounting-period guard arguments corrected to `(conn, 1, periodStart)`; integration fixture queries and writes include tenant_id.
- `server/test/tenant-final-gaps.test.ts`: contract checks for required COA types/uniqueness, tenant-aware login/ambiguity behavior and lack of login tenant-1 hardcode, and nine scoped cash-source SQL statements.
- `docs/CURRENT_STATE.md`: updated final-gap closure scope while preserving go-live gate status.

## Validation evidence
- GitHub Actions run 47353746978 passed on source-code commit 704a9b56dbafd2bd9f8c665b69b6b3c7ed141d4e (server/client typecheck, server/client tests, builds). The subsequent documentation-only commit is awaiting CI.
- Local typecheck/tests/build: not executed in this environment; no local node_modules assumed.
- Production TiDB SQL: explicitly not performed.
- Deployment, smoke tests, UAT and backup/restore: not performed; Owner gates remain outstanding.
