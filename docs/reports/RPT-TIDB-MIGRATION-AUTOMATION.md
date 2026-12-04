# RPT-TIDB-MIGRATION-AUTOMATION

## Status
**CODE_COMPLETE_PENDING_TIDB_GO_LIVE**. Runner and workflow implementation are in PR #91 on branch `feat/tidb-migration-runner-serverless-v2`; GitHub Actions CI run 47357523388 PASS on head 705cd59baa3983ccef2c332fe4df4607d3989535. No SQL was executed from this sandbox and no production migration result is claimed.

## Delivered scope
- `server/scripts/migrate-tidb.ts`: standalone TLS-enabled runner with `--dry-run` / `--apply`, schema_migrations SHA-256 ledger, historic baseline verification, duplicate preflight and idempotent index planner for 033, information_schema verification and safe table swap/recovery for 034.
- `server/package.json`: `migrate:tidb` script.
- `server/migrations/034_tenant_audit_rule_settings.sql`: v2 table swap preserves tenant identity where the source has tenant_id, avoiding clustered-index DROP PRIMARY KEY.
- `.github/workflows/tidb-migrate.yml`: main-push auto execution and workflow_dispatch modes, required-secret checks, serialized concurrency, and optional post-apply DB integration tests.
- `server/test/migrate-tidb.test.ts`: offline contracts for historic migration protections, 033 parser/index planner, 034 no in-place PK drop, TLS and standalone env contract.
- `database/schema_current.sql`: audit_rule_settings now references tenant-composite PK.
- `docs/CURRENT_STATE.md`, `docs/TIDB_FINAL_RUN_CHECKLIST.md`: status and operator prerequisites updated.

## Safety behavior
- Existing application schema is verified via required core tables/columns; migrations 001–032 are not re-executed and are baseline-recorded. Recorded migration 027 is skipped.
- A truly empty database executes historical migrations in sequence; 027 can execute only as initial bootstrap and is skipped once ledger-recorded.
- 033 refuses to proceed when duplicate tenant/code pairs are found and only marks applied after all new indexes are verified.
- 034 uses create/copy/atomic rename/drop table swap, no in-place primary-key removal. Runner verifies composite key via information_schema and handles rename recovery.
- Dry-run does not create/write schema_migrations.
- Runner requires DB env only; does not reference OWNER_SETUP_KEY or AUTH_TOKEN_SECRET.
- Workflow requires DB_HOST, DB_USER, DB_PASSWORD, DB_NAME Secrets. Push to main paths triggers apply; dispatch offers dry-run/apply and optional DB tests.

## Follow-up hardening in PR #91
- `server/scripts/migrate-tidb.ts`: corrected `auth_password_reset_tokens` baseline columns to `id,user_id,code_hash,expires_at`; 027 explicitly returns `protected-skip` for non-empty databases; SQL line comments are stripped before statement splitting.
- `server/test/migrate-tidb.test.ts`: added exact required-column/schema snapshot contract and semicolon-in-line-comment parser case.
- `server/test/db-integration.test.ts`: corrected `assertAccountingPeriodOpen(conn, periodStart, 1)` and ID allocator to `SELECT COALESCE(MAX(id),0)+1 next_id FROM ${table} FOR UPDATE` (global primary key); expanded server TypeScript test compilation to `src`, `test`, and `scripts` using `tsconfig.test.json`.
- Added/adjusted types in existing tests required for the newly enabled full test-source typecheck; switched rate-limit test import to NodeNext `.js` specifier.

## Validation
- Initial CI run 47357523388 passed before these follow-up changes. Updated hardening commit `3012ab4cfcb2e113549a805aa8f1b054d630262a` passed GitHub Actions CI run [47361338664](https://github.com/alimasum243-wq/sparepart-management/actions/runs/47361338664): server typecheck (including test/*.ts), server tests, client typecheck, client tests, and server/client build all PASS. This commit includes the comment-stripping parser fix after an earlier parser contract test surfaced inline comments. No production SQL executed.
- Local typecheck/tests/build were not run here (node_modules absent); GitHub Actions typecheck/tests/build passed.
- No SQL was executed against TiDB from this sandbox.
- Go-live remains pending production migration evidence, integration/UAT, and backup/restore verification.


## Legacy schema bootstrap and exhaustive 033 preflight follow-up
- Added idempotent DDL for the five legacy core tables from the official schema snapshot. The runner applies each DDL only if the named table is absent; present tables are not modified.
- Migration 033 preflight enumerates all 27 parsed targets and validates table and tenant_id column presence before duplicate scans or index alterations, aggregating all missing objects in the diagnostic.
- Dry-run performs no table creation; apply provisions only the five allowlisted missing legacy tables. Other missing schema remains a hard stop.
- Tests assert target coverage, information_schema checks, DDL equality against database/schema_current.sql and non-modification contract. GitHub Actions CI status pending. No TiDB SQL executed from sandbox.
