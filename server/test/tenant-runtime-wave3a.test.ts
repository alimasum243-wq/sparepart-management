import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import test from "node:test";

process.env.DB_HOST ??= "tenant-runtime-test";
process.env.DB_USER ??= "tenant-runtime-test";
process.env.DB_PASSWORD ??= "tenant-runtime-test";
process.env.DB_NAME ??= "sparepart_db";

const { pool } = await import("../src/db.js");
const { default: dashboardRouter } = await import("../src/modules/accounting/dashboard.js");
const { default: ledgerRouter } = await import("../src/modules/accounting/ledger.js");
const { default: retailSalesRouter } = await import("../src/modules/accounting/retail-sales.js");
const { default: salesReturnsRouter } = await import("../src/modules/accounting/sales-returns.js");
const { default: cashRouter } = await import("../src/modules/accounting/cash.js");

type Call = { sql: string; params: unknown[] };

function tenantParamIndexes(sql: string): number[] {
  const indexes: number[] = [];
  for (const match of sql.matchAll(/\btenant_id\s*=\s*\?/gi)) {
    indexes.push((sql.slice(0, match.index ?? 0).match(/\?/g) ?? []).length);
  }
  return indexes;
}

function makeRuntimeStub() {
  const calls: Call[] = [];
  const tenant2Account = {
    id: 2,
    account_code: "1100",
    account_name: "Tenant 2 Cash",
    account_type: "CASH",
    source_type: "GENERAL",
  };
  const tenant2Product = {
    id: 2,
    sku: "T2-PROD",
    product_name: "Tenant 2 Product",
    unit: "pcs",
    purchase_cost: 1000,
    distributor_price: 1500,
    retail_price: 2000,
    is_active: 1,
  };

  const rowsFor = (sql: string, params: unknown[]) => {
    const normalized = sql.replace(/\s+/g, " ").trim();
    if (/FROM accounting_period_guard\b/i.test(normalized)) return [{ id: 1 }];
    if (/FROM accounting_periods\b/i.test(normalized)) return [];

    if (/FROM retail_sales rs\b/i.test(normalized) && /\brs\.id\s*=\s*\?/i.test(normalized)) return [];
    if (/FROM products\b/i.test(normalized) && /\bid\s*=\s*\?/i.test(normalized)) return [];

    if (/FROM retail_sales\b/i.test(normalized) && /SUM\(total\)/i.test(normalized)) return [{ total: 25 }];
    if (/FROM purchases\b/i.test(normalized) && /SUM\(grand_total\)/i.test(normalized)) return [{ total: 35 }];
    if (/FROM supplier_credit_notes\b/i.test(normalized)) return [{ total: 0 }];
    if (/SELECT\s+GREATEST/i.test(normalized)) return [{ total: 0 }];
    if (/FROM expenses\b/i.test(normalized) && /SUM\(amount\)/i.test(normalized)) return [{ total: 0 }];
    if (/FROM stock_locations loc\b/i.test(normalized)) return [];
    if (/FROM journal_entries je\b/i.test(normalized) && /net_profit/i.test(normalized)) return [{ net_profit: 0 }];

    if (/FROM stock_locations\b/i.test(normalized)) return [{ id: 22 }];
    if (/FROM products p\b/i.test(normalized)) return [tenant2Product];
    if (/FROM accounts\b/i.test(normalized) && /id IN\s*\(/i.test(normalized)) return [];
    if (/FROM accounts\b/i.test(normalized)) return [{ ...tenant2Account, id: 2 }];

    if (/FROM cash_accounts\b/i.test(normalized) && /ca\.id IN\s*\(/i.test(normalized)) return [];
    if (/FROM cash_accounts ca\b/i.test(normalized) && /ca\.source_type IN/i.test(normalized)) return [];
    if (/FROM cash_accounts\b/i.test(normalized)) return [tenant2Account];
    if (/FROM cash_transactions t\b/i.test(normalized)) return [{ id: 2, amount: 25 }];
    if (/FROM opening_balance_batches\b/i.test(normalized)) return [{ id: 2, amount: 25 }];

    if (/FROM distributor_sales_reports\b/i.test(normalized) && /SUM\(i\.line_total\)/i.test(normalized)) return [];
    if (/SELECT[\s\S]*\bSUM\(/i.test(normalized)) return [{ total: 0, inventory_value: 0, qty: 0, value: 0, net_profit: 0, balance: 0 }];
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
    (req as any).identity = { id: 2002, tenantId: 2, role: "OWNER" };
    next();
  });
  app.use(dashboardRouter);
  app.use(ledgerRouter);
  app.use(retailSalesRouter);
  app.use(salesReturnsRouter);
  app.use(cashRouter);

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return { server, baseUrl: "http://127.0.0.1:" + address.port };
}

test("runtime Wave 3A routes only read or target trusted tenant 2 despite tenant 1 input", async () => {
  const stub = makeRuntimeStub();
  const { server, baseUrl } = await startApp();

  try {
    const requests: Array<{ name: string; path: string; init?: RequestInit; status: number }> = [
      { name: "dashboard summary", path: "/api/dashboard/summary?tenant_id=1", status: 200 },
      { name: "ledger overview", path: "/api/accounting/overview?tenant_id=1", status: 200 },
      { name: "retail options", path: "/api/retail/options?tenant_id=1", status: 200 },
      { name: "transaction history", path: "/api/transactions/history?tenant_id=1", status: 200 },
      { name: "operational report", path: "/api/reports/operational?tenant_id=1", status: 200 },
      { name: "cash management", path: "/api/cash-management?tenant_id=1", status: 200 },
      {
        name: "manual journal cannot target tenant 1 account",
        path: "/api/manual-journals?tenant_id=1",
        init: {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            tenant_id: 1,
            journal_date: "2026-01-15",
            description: "Cross-tenant attempt",
            lines: [
              { account_id: 1, debit: 1, credit: 0 },
              { account_id: 1, debit: 0, credit: 1 },
            ],
          }),
        },
        status: 400,
      },
      {
        name: "retail sale cannot target tenant 1 accounts or products",
        path: "/api/retail/sales?tenant_id=1",
        init: {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            tenant_id: 1,
            sale_date: "2026-01-15",
            cash_account_id: 1,
            items: [{ product_id: 1, quantity: 1, unit_price: 2000 }],
          }),
        },
        status: 400,
      },
      {
        name: "retail return cannot target tenant 1 sale",
        path: "/api/returns/retail-sale?tenant_id=1",
        init: {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            tenant_id: 1,
            sale_id: 1,
            return_date: "2026-01-15",
            items: [{ retail_sale_item_id: 1, quantity: 1 }],
          }),
        },
        status: 400,
      },
      {
        name: "distributor return cannot target tenant 1 report",
        path: "/api/returns/distributor-sale?tenant_id=1",
        init: {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            tenant_id: 1,
            sales_report_id: 1,
            return_date: "2026-01-15",
            items: [{ sales_report_item_id: 1, quantity: 1 }],
          }),
        },
        status: 400,
      },
      {
        name: "cash transfer cannot target tenant 1 account",
        path: "/api/cash-management?tenant_id=1",
        init: {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            tenant_id: 1,
            transaction_type: "CAPITAL",
            transaction_date: "2026-01-15",
            amount: 100,
            to_cash_account_id: 1,
            reason: "Cross-tenant attempt",
          }),
        },
        status: 400,
      },
    ];

    const responses = new Map<string, any>();
    for (const item of requests) {
      const response = await fetch(baseUrl + item.path, item.init);
      assert.equal(response.status, item.status, item.name);
      if (!item.init) responses.set(item.name, await response.json());
    }

    assert.deepEqual(responses.get("retail options").products.map((row: any) => row.id), [2]);
    assert.deepEqual(responses.get("ledger overview").accounts.map((row: any) => row.id), [2]);
    assert.deepEqual(responses.get("cash management").accounts.map((row: any) => row.id), [2]);
    assert.deepEqual(responses.get("cash management").history.map((row: any) => row.id), [2]);

    for (const call of stub.calls) {
      for (const index of tenantParamIndexes(call.sql)) {
        assert.equal(Number(call.params[index]), 2, "tenant predicates must use trusted req.tenantId=2");
      }
    }
    assert.equal(
      stub.calls.filter((call) => /^(INSERT|UPDATE|DELETE)\b/i.test(call.sql.trim())).length,
      0,
      "cross-tenant requests must be rejected before issuing mutation SQL",
    );
  } finally {
    stub.restore();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
