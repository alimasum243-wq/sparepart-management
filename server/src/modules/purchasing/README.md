# Purchasing module

Purchasing and supplier-related routes are implemented in this directory and mounted by `server/src/index.ts`.

## Route files

- `suppliers.ts` — supplier options and supplier records:
  - `GET /api/purchases/options`
  - `/api/suppliers`
- `purchases.ts` — factory purchases:
  - `/api/purchases`
- `purchase-returns.ts` — purchase-return options and returns:
  - `GET /api/returns/options`
  - `/api/returns/purchase`
- `supplier-credits.ts` — supplier credit notes and settlement workflows.

## Purchasing invariants

Factory purchases are paid in full through cash/bank; do not create supplier trade payables for these purchases. Purchase returns are recorded through the supplier-return receivable policy using account 1210, not as a reduction of supplier debt. All purchasing records and joins must remain tenant-scoped.
