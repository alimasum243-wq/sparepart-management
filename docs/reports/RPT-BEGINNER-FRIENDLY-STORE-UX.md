# Beginner-Friendly Store UX Refresh

## Scope
Frontend-only usability improvements for beginner cashiers and business owners. No server files, API endpoints, business rules, or backend enum values were changed.

## Changes
- Added `formatDocStatus` and `formatAdjustmentType` Indonesian label helpers.
- Localized stock adjustment, product, retail sales, purchasing, accounting history, and sales-canvas copy; added concise guidance near permanent actions.
- Added separate `OPERASIONAL HARIAN` and `KEUANGAN & PEMBUKUAN` sidebar captions while retaining `navGroups`, `.nav-groups`, and active-group expansion behavior.
- Added a dismissible first-run checklist on the dashboard, persisted in localStorage and gated by zero inventory and sales/purchase metrics.
- Added responsive mobile-card rendering with `data-label` to operational product tables in inventory, retail sales, transaction history, and sales-canvas admin views. Existing `.table-wrap` report styling remains intact.
- Added client contract tests for status/type labels, dashboard onboarding, sidebar captions, and mobile card CSS.

## Files
- `client/src/services/formatters.ts`
- `client/src/components/Sidebar.tsx`
- `client/src/features/accounting/Dashboard.tsx`
- `client/src/features/accounting/Expenses.tsx`
- `client/src/features/accounting/RetailSales.tsx`
- `client/src/features/accounting/TransactionHistory.tsx`
- `client/src/features/inventory/index.tsx`
- `client/src/features/purchasing/Purchases.tsx`
- `client/src/features/sales-canvas/admin.tsx`
- `client/src/features/sales-canvas/reports.tsx`
- `client/src/style.css`
- `client/test/services.test.ts`
- `client/test/dashboard-financial-ux-contract.test.ts`
- `client/test/auth-routing-tenant-contract.test.ts`
- `client/test/ui-ux-contract.test.ts`

## Verification
- GitHub Actions client/server typecheck, tests, and builds: pending PR workflow.
- Browser-based visual verification at 360px and 390px: pending; no screenshot/browser run is claimed.
- No backend behavior, migration, or production database changes.
