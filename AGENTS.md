# AGENTS.md — Sparepart Management

## Project
- Operational system for Sparepart Hj. Umiyati; preserve current workflows and data.
- Stack: React 18 + TypeScript + Vite (client); Node.js 22 LTS + Express + TypeScript (server); mysql2; Zod; TiDB Cloud.
- Hosting/deployment: Enzonic Deploy; Express serves the built client and API from one origin.
- Package managers: npm with committed lockfiles. Install/build client and server separately as documented.

## Repository map
- `client/src/App.tsx`: compact application shell; global authentication, navigation and active-feature selection.
- `client/src/features/auth/`: login and authentication UI.
- `client/src/features/inventory/`: product master, stock card, price history and stock adjustments.
- `client/src/features/sales-canvas/`: Sales portal, consignment workflows, report review and shortage claims.
- `client/src/features/purchasing/`: factory purchases, supplier management and purchase returns.
- `client/src/features/accounting/`: dashboard, ledger, retail sales, cash/bank, reconciliation and financial reports.
- `client/src/components/`: shared layout/navigation components.
- `client/src/services/`: API client, shared types and formatting/print/CSV helpers.
- `client/src/main.tsx`, `style.css`: client entry point and global styles.
- `client/public/brand/`: approved brand assets.
- `server/src/index.ts`: main Express API and operational endpoints.
- `server/src/distributor.ts`: compatibility router composing auth and Sales routes.
- `server/src/middleware/`: authentication/role exports and trusted tenant request context.
- `server/src/shared/plan-guard.ts`: SaaS plan quotas and tenant feature guards.
- `server/migrations/030_multi_tenant_foundation.sql`: additive tenant foundation for users, auth sessions and audit logs.
- `server/src/modules/auth/`: owner setup, login, logout and session routes.
- `server/src/modules/sales-canvas/`: Sales, consignment, receivables, payments, claims and audit routes split by responsibility.
- `server/src/modules/purchasing/`: purchasing domain routes.
- `server/src/db.ts`: TiDB connection pool.
- `server/src/validation.ts`: shared input and accounting validation helpers.
- `server/src/audit-gap-simulation.ts`: audit simulation helpers.
- `server/migrations/`: ordered SQL migrations; never treat them as safe to replay on production.
- `database/migrations/`: legacy/related SQL artifacts; inspect before use.
- `database/cleanup/`: destructive test-data scripts; never run against production.
- `docs/`: audit, readiness, migration and operational documentation.
- `.github/workflows/ci.yml`: GitHub Actions checks/build.

## Non-negotiable business rules
1. Stock delivered to Sales is consignment stock, not an immediate sale.
2. Sales transactions are recorded only after Owner approval of the Sales report.
3. Sales deposits reduce that Sales account's receivable; reject any deposit greater than the outstanding receivable.
4. Sales accounts must never receive factory purchase cost/COGS (HPP) data. Enforce this in backend authorization and response/query shaping; hiding UI fields is insufficient.
5. Purchase returns create supplier receivables in account `1210`; do not offset supplier payables.
6. Opening cash/bank balances post to equity opening-balance account `3900`, not ordinary paid-in capital.
7. Preserve Hj. Umiyati's existing workflows, accounting history, inventory history and access boundaries.

## Engineering rules
- **Release cadence: accumulate 5 completed feature/bugfix changes, then run the release cycle immediately.** Count distinct completed and tested feature/bugfix items, not files, commits, or line changes. Track the items in the PR/release notes. Do not wait for a sixth item.
- At each 5-item release cycle, run CI (tests, type checks, and production builds), review all pending SQL migrations, and deploy the application to Enzonic. If the batch contains database schema changes, apply the matching reviewed migration before deploying the app, then perform live smoke tests and verify `/api/health` and `/api/health/db`. Record migration/deployment evidence and reset the batch counter after a successful release.
- **Do not run a database migration solely because the five-item threshold was reached.** Apply migrations only when the release actually requires schema changes, in correct order, after review, verified backup, rollback/forward-recovery plan, and explicit Owner confirmation. If those safeguards or CI checks fail, block the release and report the blocker; do not force deploy or migration.
- Never rerun database migration `027`, or change/apply production schema, without explicit Owner confirmation and a verified backup/plan.
- Do not edit historical migrations to represent a new production change. New schema work requires a separately reviewed additive migration and explicit approval.
- Keep every new or refactored source file focused and normally within 250–300 lines. Split by feature/domain rather than creating giant files.
- Target modular domains: `auth`, `inventory`, `sales-canvas`, `purchasing`, and `accounting`.
- Prepare every new database query/repository method for multi-tenancy: require a trusted `tenant_id` context and scope reads, writes, joins, updates and deletes by tenant. Never trust a client-supplied tenant identifier.
- Phase 1 tenant identity is read from `users.tenant_id` after authentication; never accept a tenant identifier from browser input or JWT claims as authority.
- Tenant #1 is Hj. Umiyati (`UMI-001`); migration 030 assigns existing users, sessions and audit rows to tenant 1 by default.
- Migration 030 is a reviewed additive SQL artifact only. Never execute it automatically, in CI, or against production without explicit Owner approval and a verified backup.
- Phase 1 scopes identity/session/audit foundation only; business-domain tables still require later tenant-scoping work before onboarding another live tenant.
- Keep secrets in environment variables; never commit credentials or production data.
- Preserve parameterized SQL, Zod validation, backend role checks and transaction boundaries.
- Run server tests, TypeScript checks and production builds before proposing merge. Do not claim deployment without Enzonic build evidence and a live smoke test.
- Documentation-only changes should not trigger GitHub CI builds; Enzonic deployment triggers must be verified in Enzonic settings separately.
