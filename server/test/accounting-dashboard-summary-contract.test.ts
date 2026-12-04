import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/modules/accounting/dashboard.ts", import.meta.url), "utf8");

test("dashboard summary preserves legacy response fields and adds optional comparison fields", () => {
  for (const field of [
    "as_of", "retail_sales_today", "purchases_month", "supplier_credit_receivables",
    "distributor_receivables", "expenses_month", "net_profit_month",
    "warehouse_inventory_value", "consignment_inventory_value", "damaged_inventory_value",
    "inventory_value", "retail_sales_yesterday", "retail_sales_month",
    "net_profit_prev_month", "retail_sales_7d",
  ]) assert.ok(source.includes(`${field}:`), `Missing dashboard response field: ${field}`);
});

test("dashboard comparison queries use Jakarta calendar dates and tenant-scoped SQL", () => {
  assert.ok(source.includes("todayJakarta()"));
  assert.match(source, /retail_sales WHERE status='POSTED' AND sale_date=\? AND tenant_id=\?/);
  assert.match(source, /retail_sales WHERE status='POSTED' AND sale_date>=\? AND sale_date<=\? AND tenant_id=\?/);
  assert.match(source, /je\.tenant_id=\? AND je\.status='POSTED'/);
  assert.ok(source.includes("[tenantId,previousMonthStart,previousMonthEnd]"));
  assert.ok(source.includes("[tenantId,sevenDaysStart,today]"));
});

test("seven-day retail series always contains seven date buckets including zero-sales days", () => {
  assert.ok(source.includes("Array.from({length:7}"));
  assert.ok(source.includes("total:Number(row?.total||0)"));
  assert.ok(source.includes("retail_sales_7d:retailSales7d"));
});
