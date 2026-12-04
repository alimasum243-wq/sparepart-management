# Current Repository State

**Status: CODE_COMPLETE_PENDING_TIDB_GO_LIVE**

Wave 4/5 code plus guarded TiDB migration automation are submitted for review. PR CI and production TiDB/UAT/restore gates remain pending.

## Completed code waves
- Wave 1 auth/session foundations (030, 032) and Wave 2 tenant columns (031) are existing artifacts.
- Wave 3A accounting tenant-scoped modules and Wave 3B sales-canvas isolation are previous completed waves.
- Wave 4 migration 033 replaces 27 global business-code UNIQUE constraints with tenant-composite keys and synchronizes schema snapshot.
- Wave 5 adds tenant provisioning, DB ACTIVE/expiry auth checks, and tenant-aware readiness checks.

## V1 daily scope ACTIVE
Products, purchasing, warehouse/stock, retail, sales consignment/approval/deposits, cash/bank, COA/journal, balance sheet and profit/loss.

## Post-V1 frozen and hidden by default
Shortage claims have no operational navigation entry; bank reconciliation and investor contributions are hidden unless `VITE_ENABLE_POST_V1=true`.

## TiDB migration automation (branch `feat/tidb-migration-runner-serverless`)
- Added `server/scripts/migrate-tidb.ts` and `npm run migrate:tidb` with TLS matching `server/src/db.ts`, dry-run/apply modes, SHA-256 ledger, baseline verification for historical 001–032, and protection against re-executing recorded migration 027.
- Migration 033 runner performs duplicate preflight for each of 27 tenant/code pairs, then checks index state to skip, drop+add, or add-only; ledger entry is recorded only after verification.
- Migration 034 uses TiDB clustered-index-safe table swap (`audit_rule_settings_v2`), preserves existing tenant ids when present, and verifies composite PK through information_schema. It can recover from an interrupted atomic rename stage.
- Added offline contract tests and `.github/workflows/tidb-migrate.yml`; push to main for migration changes applies automatically under non-canceling concurrency lock, workflow_dispatch supports apply/dry-run and optional DB integration tests. Required DB GitHub Secrets must be configured.
- Production SQL was not executed from this sandbox.

## Files included in this PR
- `AGENTS.md`, `server/migrations/033_multi_tenant_composite_unique_keys.sql`, `database/schema_current.sql`.
- `server/src/modules/system/tenants.ts`, `server/src/modules/system/router.ts`, `server/src/middleware/tenant-access.ts`, `server/src/modules/sales-canvas/shared.ts`, `server/src/modules/system/db-health.ts`.
- `client/src/App.tsx`, `client/src/components/Sidebar.tsx`.
- `server/test/tenant-schema-wave4.test.ts`, `server/test/tenant-provision.test.ts`, updated `server/test/tenant-access.test.ts`, `server/test/db-integration.test.ts`.
- `docs/TIDB_FINAL_RUN_CHECKLIST.md`, `docs/reports/RPT-FINAL-CODE.md`.

## [NEXT] Go-live gates
1. GitHub Actions CI on this PR green: server/client typecheck, tests, builds and migration runner contract tests.
2. Owner confirms TiDB secrets and a verified snapshot/recovery plan before merging; merge/push to main triggers the migration workflow automatically, or Owner may dispatch dry-run/apply.
3. Confirm migration workflow records baseline 001–032, validates/applies 033 and 034, and database integration tests pass.
4. UAT eight daily transaction flows and isolated backup/restore check.
5. Only with evidence, update status to GO_LIVE_VERIFIED and enable tenant production access.

## Evidence
- GitHub Actions: pending validation for this PR; migration workflow is configured for main push/dispatch.
- Local tests/typecheck/build: not claimed.
- Production TiDB SQL, deployment, smoke tests: not performed.
