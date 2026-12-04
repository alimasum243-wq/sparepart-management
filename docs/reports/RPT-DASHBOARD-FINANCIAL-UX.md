# Dashboard Financial UX Refresh

## Scope
- Extend `GET /api/dashboard/summary` with tenant-scoped retail comparisons, previous-month net profit, and seven Jakarta-calendar-day retail totals without removing legacy response fields.
- Rework the dashboard financial hierarchy and privacy controls.
- Localize requested application navigation, role labels, footer, and action copy.
- Add mobile bottom navigation and compact two-column KPIs at phone widths.

## Files
- `server/src/modules/accounting/dashboard.ts`
- `server/test/accounting-dashboard-summary-contract.test.ts`
- `client/src/App.tsx`
- `client/src/components/Sidebar.tsx`
- `client/src/features/accounting/Dashboard.tsx`
- `client/src/services/formatters.ts`
- `client/src/style.css`
- `client/test/dashboard-financial-ux-contract.test.ts`
- `docs/CURRENT_STATE.md`

## Validation
- Contract tests added for response compatibility, tenant scoping, seven-day series, privacy UI, labels, and narrow-screen layout rules.
- GitHub Actions CI run `47408293207` (run #1823): PASS on `c1ff0ede1da4db3cb47514e0c84f1c30e6f5a0ea`; server/client typecheck, server/client tests, and server/client builds all PASS.
- Browser screenshot verification at 360px, 390px, 768px, and 1280px was not run; responsive CSS contract tests passed.
- Local `npm run typecheck`, `npm test`, and `npm run build`: not run in this repository environment.
- Production deployment/database access: not performed.
