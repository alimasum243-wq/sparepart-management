# Accounting module

Accounting and cash-management routes are implemented in this directory and mounted by `server/src/index.ts`.

## Route files

- `cash.ts` — cash accounts, cash management, opening balances, and cash reconciliation:
  - `/api/cash-accounts`
  - `/api/cash-management`
  - `/api/opening-balances`
  - `/api/cash-reconciliation/*`
- `ledger.ts` — balance sheet, accounting overview, manual journals, and period closing:
  - `GET /api/balance-sheet`
  - `GET /api/accounting/overview`
  - `POST /api/manual-journals`
  - `POST /api/accounting-periods/close`
- `dashboard.ts` — `GET /api/dashboard/summary`
- `retail-sales.ts` — retail sales, retail options, and expenses:
  - `GET /api/retail/options`
  - `POST /api/retail/sales`
  - `/api/expenses`
- `sales-returns.ts` — retail and sales return workflows.

## Accounting invariants

Journal entries must balance, use tenant-scoped accounts, and respect closed accounting periods. Cash/bank and inventory subledgers must stay consistent with the general ledger. Factory purchases follow the cash/bank settlement policy; do not introduce supplier-tempo posting without an explicit business-rule change.
