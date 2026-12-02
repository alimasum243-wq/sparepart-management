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
- `server/migrations/`: canonical ordered migration directory. Historical filenames are immutable; new migrations start at `032` with unique three-digit numbers.\n- `server/scripts/migrate.mjs`: guarded migration status, explicit per-file baseline and apply runner; never run against production without backup and Owner approval.\n- `server/migrations/030_multi_tenant_foundation.sql`: additive tenant foundation for users, auth sessions and audit logs.
- `server/src/modules/auth/`: owner setup, login, logout and session routes.
- `server/src/modules/sales-canvas/`: Sales, consignment, receivables, payments, claims and audit routes split by responsibility.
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
- Never rerun database migration `027`, or change/apply production schema, without explicit Owner confirmation and a verified backup/plan.
- Do not edit historical migrations to represent a new production change. New schema work requires a separately reviewed additive migration and explicit approval.\n- Use `docs/MIGRATION_GOVERNANCE.md` for migration operations. Never bulk-baseline historical migrations: record only explicitly named files after verifying every schema effect. Migration 008 is known to need reconciliation because production previously lacked `inventory_adjustments`; migration 031 has not been applied to production.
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
