# Inventory module

Inventory API routes are currently implemented in this directory and mounted by `server/src/index.ts`.

## Route files

- `products.ts` — product listing and maintenance:
  - `GET /api/products`
  - `GET /api/products/:id/price-history`
  - `POST /api/products`
  - `PUT /api/products/:id`
  - `PATCH /api/products/:id/status`
- `stock-card.ts` — stock card:
  - `GET /api/stock-card/options`
  - `GET /api/stock-card`
- `adjustments.ts` — inventory adjustments:
  - `GET /api/inventory-adjustments/options`
  - `GET /api/inventory-adjustments`
  - `POST /api/inventory-adjustments`
  - `POST /api/inventory-adjustments/:id/cancel`
  - `POST /api/inventory-adjustments/:id/post`

## Shared rules

Inventory operations must remain tenant-scoped. Stock changes must use the stock-movement and adjustment posting flows so that quantities and inventory values remain consistent. Preserve existing API contracts when changing route organization.
