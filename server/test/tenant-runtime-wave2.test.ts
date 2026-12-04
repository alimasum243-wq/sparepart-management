import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import test from "node:test";

process.env.DB_HOST ??= "tenant-runtime-test";
process.env.DB_USER ??= "tenant-runtime-test";
process.env.DB_PASSWORD ??= "tenant-runtime-test";
process.env.DB_NAME ??= "sparepart_db";

const { pool } = await import("../src/db.js");
const { default: productsRouter } = await import("../src/modules/inventory/products.js");
const { default: stockCardRouter } = await import("../src/modules/inventory/stock-card.js");
const { default: adjustmentsRouter } = await import("../src/modules/inventory/adjustments.js");
const { default: purchasesRouter } = await import("../src/modules/purchasing/purchases.js");
const { default: suppliersRouter } = await import("../src/modules/purchasing/suppliers.js");
const { default: purchaseReturnsRouter } = await import("../src/modules/purchasing/purchase-returns.js");
const { default: supplierCreditsRouter } = await import("../src/modules/purchasing/supplier-credits.js");

type Call = { sql: string; params: unknown[] };

function tenantParamIndexes(sql: string): number[] {
  const indexes: number[] = [];
  const matches = [...sql.matchAll(/\btenant_id\s*=\s*\?/gi)];
  for (const match of matches) {
    indexes.push((sql.slice(0, match.index ?? 0).match(/\?/g) ?? []).length);
  }
  return indexes;
}

function makeRuntimeStub() {
  const calls: Call[] = [];
  const tenant2Product = {
    id: 2,
    sku: "T2-PROD",
    product_name: "Tenant 2 Product",
    unit: "pcs",
    purchase_cost: 1000,
    distributor_price: 1500,
    retail_price: 2000,
    min_stock: 0,
    sales_moq: 1,
    is_active: 1,
    stock_qty: 4,
  };

  const rowsFor = (sql: string, params: unknown[]) => {
    const normalized = sql.replace(/\s+/g, " ").trim();

    if (/FROM products p\b/i.test(normalized)) return [tenant2Product];

    if (/FROM products WHERE id=\? AND tenant_id=\?/i.test(normalized)) {
      return Number(params[0]) === 2 && Number(params[1]) === 2
        ? [tenant2Product]
        : [];
    }

    if (/FROM product_price_history WHERE product_id=\? AND tenant_id=\?/i.test(normalized)) {
      return Number(params[0]) === 2 && Number(params[1]) === 2
        ? [{ id: 20, product_id: 2, source: "TEST" }]
        : [];
    }

    if (/FROM accounting_period_guard/i.test(normalized)) return [{ id: 1 }];
    if (/FROM accounting_periods WHERE tenant_id=\?/i.test(normalized)) {
      return [{ id: 1, status: "OPEN" }];
    }

    if (/FROM suppliers WHERE id\s*=\s*\? AND tenant_id\s*=\?/i.test(normalized)) return [];
    if (/FROM supplier_credit_notes WHERE id=\? AND tenant_id=\?/i.test(normalized)) return [];

    return [];
  };

  const execute = async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    return [rowsFor(sql, params), { affectedRows: 0, insertId: 0 }];
  };

  const query = async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    return [rowsFor(sql, params), { affectedRows: 0, insertId: 0 }];
  };

  const connection = {
    beginTransaction: async () => undefined,
    commit: async () => undefined,
    rollback: async () => undefined,
    release: () => undefined,
    execute,
    query,
  };

  const poolAny = pool as any;
  const original = {
    execute: poolAny.execute,
    query: poolAny.query,
    getConnection: poolAny.getConnection,
  };

  poolAny.execute = execute;
  poolAny.query = query;
  poolAny.getConnection = async () => connection;

  return {
    calls,
    restore: () => {
      poolAny.execute = original.execute;
      poolAny.query = original.query;
      poolAny.getConnection = original.getConnection;
    },
  };
}

async function startApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as any).tenantId = 2;
    (req as any).identity = { id: 2002, tenantId: 2 };
    next();
  });
  app.use(productsRouter);
  app.use(stockCardRouter);
  app.use(adjustmentsRouter);
  app.use(purchasesRouter);
  app.use(suppliersRouter);
  app.use(purchaseReturnsRouter);
  app.use(supplierCreditsRouter);

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return {
    server,
    baseUrl: "http://127.0.0.1:" + address.port,
  };
}

test("runtime Wave 2 routes isolate tenant 2 from tenant 1 records and ignore injected tenant_id", async () => {
  const stub = makeRuntimeStub();
  const { server, baseUrl } = await startApp();

  try {
    const cases = [
      {
        name: "products list",
        request: () => fetch(baseUrl + "/api/products?tenant_id=1"),
        expectedStatus: 200,
      },
      {
        name: "product price history",
        request: () => fetch(baseUrl + "/api/products/1/price-history?tenant_id=1"),
        expectedStatus: 404,
      },
      {
        name: "product update",
        request: () => fetch(baseUrl + "/api/products/1", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            tenant_id: 1,
            sku: "ATTACK",
            product_name: "Cross Tenant Update",
            unit: "pcs",
            purchase_cost: 1000,
            distributor_price: 1500,
            retail_price: 2000,
            min_stock: 0,
            sales_moq: 1,
          }),
        }),
        expectedStatus: 404,
      },
      {
        name: "stock card",
        request: () => fetch(baseUrl + "/api/stock-card?product_id=1&location_id=1&tenant_id=1&from=2026-01-01&to=2026-01-31"),
        expectedStatus: 404,
      },
      {
        name: "inventory adjustment post",
        request: () => fetch(baseUrl + "/api/inventory-adjustments/1/post?tenant_id=1", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tenant_id: 1 }),
        }),
        expectedStatus: 400,
      },
      {
        name: "purchase",
        request: () => fetch(baseUrl + "/api/purchases?tenant_id=1", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            tenant_id: 1,
            supplier_id: 1,
            purchase_date: "2026-01-15",
            payment_method: "CASH",
            cash_account_id: 1,
            items: [{ product_id: 1, quantity: 1, unit_cost: 1000 }],
          }),
        }),
        expectedStatus: 400,
      },
      {
        name: "supplier payment",
        request: () => fetch(baseUrl + "/api/supplier-payments?tenant_id=1", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tenant_id: 1, supplier_id: 1, amount: 1 }),
        }),
        expectedStatus: 409,
      },
      {
        name: "supplier create ignores injected tenant",
        request: () => fetch(baseUrl + "/api/suppliers?tenant_id=1", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tenant_id: 1, supplier_name: "Tenant 2 Supplier" }),
        }),
        expectedStatus: 201,
      },
      {
        name: "purchase return cannot access tenant 1 purchase",
        request: () => fetch(baseUrl + "/api/returns/purchase?tenant_id=1", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            tenant_id: 1,
            purchase_id: 1,
            return_date: "2026-01-15",
            items: [{ purchase_item_id: 1, quantity: 1 }],
          }),
        }),
        expectedStatus: 400,
      },
      {
        name: "supplier credit settlement",
        request: () => fetch(baseUrl + "/api/supplier-credits/1/settle?tenant_id=1", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            tenant_id: 1,
            settlement_date: "2026-01-15",
            settlement_type: "REFUND",
            amount: 1000,
            cash_account_id: 1,
          }),
        }),
        expectedStatus: 400,
      },
    ];

    for (const item of cases) {
      const response = await item.request();
      assert.equal(response.status, item.expectedStatus, item.name);
    }

    const productList = await (await fetch(baseUrl + "/api/products?tenant_id=1")).json() as any;
    assert.deepEqual(productList.products.map((row: any) => row.id), [2], "tenant 1 product must never appear in tenant 2 product list");

    for (const call of stub.calls) {
      for (const index of tenantParamIndexes(call.sql)) {
        assert.equal(Number(call.params[index]), 2, "every tenant_id=? parameter must come from trusted req.tenantId=2");
      }
    }

    const mutations = stub.calls.filter((call) => /^(INSERT|UPDATE|DELETE)\b/i.test(call.sql.trim()));
    assert.equal(mutations.length, 2, "only the tenant 2 supplier and its audit record may be inserted");
    for (const call of mutations) {
      assert.match(call.sql, /\btenant_id\b/i, "every purchasing mutation must carry tenant_id");
      assert.equal(Number(call.params[0]), 2, "purchasing mutation must use trusted tenant 2");
    }
  } finally {
    stub.restore();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
