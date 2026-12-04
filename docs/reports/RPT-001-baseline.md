# RPT-001 — Baseline Repository Snapshot

- Baseline commit: `a40997c`
- Purpose: record the repository execution baseline and the next ordered task.
- Completed code milestones recorded at baseline: Auth/Session/OTP (Wave 1 / 030, 032), Inventory & Purchasing (Wave 2 / #78, #79), Accounting (Wave 3A / #80).

## Open blockers

- **Wave 3B:** tenant isolation in Sales Canvas operations, reports, admin, and shared SQL plus regression tests.
- **Wave 4:** tenant-scoped composite unique keys migration.
- **Wave 5:** tenant provisioning and tenant lifecycle activation checks.
- **TiDB verification:** preflight checks, opening balance 3900, daily UAT, isolated backup/restore test, and DB test activation remain to be verified.

## Next execution

**[NEXT] T2-01 (Wave 3B)** — Scope `tenant_id` in `server/src/modules/sales-canvas/**` (`operations.ts`, `reports.ts`, `admin.ts`, `shared.ts`) and add `server/test/tenant-scope-wave3b.test.ts`.

This is a baseline snapshot, not evidence that the open blockers have been tested or resolved.
