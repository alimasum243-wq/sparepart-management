import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sourceFiles = [
  "src/index.ts",
  "src/modules/system/router.ts",
  "src/modules/inventory/products.ts",
  "src/modules/inventory/stock-card.ts",
  "src/modules/inventory/adjustments.ts",
  "src/modules/purchasing/suppliers.ts",
  "src/modules/purchasing/purchases.ts",
  "src/modules/purchasing/supplier-credits.ts",
  "src/modules/purchasing/purchase-returns.ts",
  "src/modules/accounting/retail-sales.ts",
  "src/modules/accounting/ledger.ts",
  "src/modules/accounting/dashboard.ts",
  "src/modules/accounting/sales-returns.ts",
  "src/modules/accounting/cash.ts"
];

const expected = [
  "GET /api/health",
  "GET /api/health/db",
  "GET /api/setup/tables",
  "GET /api/products",
  "GET /api/products/:id/price-history",
  "POST /api/products",
  "PUT /api/products/:id",
  "PATCH /api/products/:id/status",
  "GET /api/purchases/options",
  "POST /api/suppliers",
  "POST /api/purchases",
  "GET /api/retail/options",
  "POST /api/retail/sales",
  "POST /api/expenses",
  "POST /api/supplier-payments",
  "GET /api/supplier-credits",
  "POST /api/supplier-credits/:id/settle",
  "GET /api/balance-sheet",
  "GET /api/accounting/overview",
  "POST /api/manual-journals",
  "POST /api/accounting-periods/close",
  "GET /api/stock-card/options",
  "GET /api/stock-card",
  "GET /api/dashboard/summary",
  "GET /api/returns/options",
  "POST /api/returns/purchase",
  "POST /api/returns/retail-sale",
  "POST /api/returns/distributor-sale",
  "POST /api/retail/sales/:id/print-request",
  "GET /api/transactions/history",
  "GET /api/reports/operational",
  "GET /api/setup/validate-date",
  "GET /api/inventory-adjustments/options",
  "GET /api/inventory-adjustments",
  "POST /api/inventory-adjustments",
  "PATCH /api/inventory-adjustments/:id/cancel",
  "POST /api/inventory-adjustments/:id/post",
  "GET /api/cash-reconciliation/accounts",
  "POST /api/cash-reconciliation/sessions/:id/cancel",
  "GET /api/cash-reconciliation/sessions",
  "POST /api/cash-reconciliation/sessions/open",
  "POST /api/cash-reconciliation/sessions/:id/close",
  "GET /api/opening-balances",
  "POST /api/opening-balances",
  "GET /api/cash-management",
  "POST /api/cash-accounts",
  "PATCH /api/cash-accounts/:id/source",
  "POST /api/cash-management"
];

test("API route method/path contract remains unchanged", () => {
  const actual = sourceFiles.flatMap((file) => {
    const source = readFileSync(file, "utf8");
    return [...source.matchAll(/\b(?:app|router)\.(get|post|put|patch|delete)\(\s*(['"])([^'"]+)\2/g)]
      .map((match) => `${match[1].toUpperCase()} ${match[3]}`);
  }).sort();
  assert.deepEqual(actual, [...expected].sort());
});

// Keep the cash-purchase return accounting policy protected by a route-level regression test.
// CI also verifies that all tenant-owned business-code indexes are tenant-scoped.
test("factory purchase returns always create supplier receivable 1210, never offset supplier payable", () => {
  const source = readFileSync("src/modules/purchasing/purchase-returns.ts", "utf8");
  assert.match(source, /account_code='1210'/);
  assert.match(source, /const payableOffset=0,creditAmount=total/);
  assert.match(source, /Piutang Retur Pemasok 1210/);
  assert.doesNotMatch(source, /supplierReturnAllocation|payableOffset=money2\(/);
});

test("opening balance offset to equity 3900 is stored on the credit side", () => {
  const source = readFileSync("src/modules/accounting/cash.ts", "utf8");
  const equityInsert = source.slice(source.lastIndexOf("INSERT INTO opening_balances"));
  assert.match(
    equityInsert,
    /account_id,balance_date,debit,credit,notes,batch_id,journal_entry_id,created_by_user_id\) VALUES \(\?,\?,\?,0,\?,\?,\?,\?,\?\)/,
  );
});

test("only OWNER may approve a Sales report", () => {
  const source = readFileSync("src/modules/sales-canvas/routes/reports.ts", "utf8");
  assert.match(source, /req\.identity\?\.role !== 'OWNER'/);
  assert.match(
    source,
    /router\.post\('\/admin\/sales-reports\/:id\/approve',authMiddleware,ownerApprovalOnly,/,
  );
});
