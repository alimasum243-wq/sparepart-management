# RPT-FINAL-CODE — Tenant Wave 4/5 operational readiness

## Status
Code and release preparation submitted for review. CI pending. Production TiDB SQL, UAT, restore validation and deployment were not executed.

## File inventory
- `AGENTS.md`: clarify direct GitHub code/test/migration/docs execution; state file missing no longer blocks.
- `server/migrations/033_multi_tenant_composite_unique_keys.sql`: tenant composite unique constraints for 27 requested business keys.
- `database/schema_current.sql`: synchronized snapshot.
- `server/src/modules/system/tenants.ts`: Zod onboarding and atomic transaction: ACTIVE tenant, settings, mandatory COA seed (1100/1110/1210/3900/4200 plus base accounting accounts), warehouse, CASH-001, first OWNER with scrypt password hash, audit row.
- `server/src/modules/system/router.ts`: POST provisioning protected by TENANT_PROVISION_KEY minimum 32 chars and timing-safe comparison.
- `server/src/middleware/tenant-access.ts`, `server/src/modules/sales-canvas/shared.ts`: tenant ID validation and DB ACTIVE/expiry checks.
- `server/src/modules/system/db-health.ts`: tenant foundation tables and tenant identity readiness.
- `client/src/App.tsx`, `client/src/components/Sidebar.tsx`: bank reconciliation/investor menu hidden default, flag opt-in.
- `server/test/tenant-schema-wave4.test.ts`, `server/test/tenant-provision.test.ts`, updated tenant-access and db-integration tests: schema contract, onboarding input and cross-tenant same-code read/update tests.
- `docs/CURRENT_STATE.md`: CODE_COMPLETE_PENDING_TIDB_GO_LIVE gates.
- `docs/TIDB_FINAL_RUN_CHECKLIST.md`: snapshot, preflight/migrations, integration, 8-flow UAT and restore sequence.

## Validation evidence
- GitHub Actions: pending PR run.
- Local tests/typecheck/build: not claimed.
- Production SQL and deployment: not performed; requires Owner-approved TiDB operation.
