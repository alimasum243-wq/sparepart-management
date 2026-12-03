import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const scopedFiles = [
  "src/modules/inventory/products.ts",
  "src/modules/inventory/stock-card.ts",
  "src/modules/inventory/adjustments.ts",
  "src/modules/purchasing/suppliers.ts",
  "src/modules/purchasing/purchases.ts",
  "src/modules/purchasing/purchase-returns.ts",
  "src/modules/purchasing/supplier-credits.ts",
  "src/modules/shared.ts",
];

const tenantTables = [
  "products", "product_price_history", "stock_locations", "stock_movements",
  "inventory_adjustments", "inventory_adjustment_items",
  "suppliers", "purchases", "purchase_items", "purchase_returns", "purchase_return_items",
  "supplier_credit_notes", "supplier_credit_settlements",
  "cash_accounts", "accounts", "journal_entries", "journal_lines", "audit_logs",
  "accounting_periods",
];

function sqlLiterals(source: string): string[] {
  return [...source.matchAll(/\`([\\s\\S]*?)\`/g)]
    .map((m) => m[1].trim())
    .filter((sql) => /^(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i.test(sql))
    .filter((sql) => !/information_schema/i.test(sql));
}

test("Wave 2 inventory/purchasing SQL is tenant-scoped", () => {
  for (const relative of scopedFiles) {
    const source = fs.readFileSync(path.join(root, relative), "utf8");
    for (const sql of sqlLiterals(source)) {
      const normalized = sql.replace(/\s+/g, " ").trim();
      if (!tenantTables.some((table) => new RegExp(`\\b${table}\\b`, "i").test(normalized))) continue;

      assert.match(normalized, /\btenant_id\b/i, `${relative}: SQL without tenant_id: ${normalized.slice(0, 180)}`);
      if (/\bJOIN\b/i.test(normalized)) {
        assert.match(normalized, /(?:\b\w+\.)?tenant_id\b/i, `${relative}: JOIN without tenant equality: ${normalized.slice(0, 180)}`);
      }
      if (/^INSERT\s+INTO/i.test(normalized)) {
        assert.match(normalized, /INSERT\s+INTO\s+\w+\s*\([^)]*\btenant_id\b/i, `${relative}: INSERT missing tenant_id column: ${normalized.slice(0, 180)}`);
      }
    }
  }
});

test("tenant identity is never sourced from browser-controlled input", () => {
  for (const relative of scopedFiles.slice(0, 7)) {
    const source = fs.readFileSync(path.join(root, relative), "utf8");
    assert.doesNotMatch(source, /tenantId\s*=\s*[^;\n]*(?:req\.(?:body|query|params))/i, `${relative}: tenantId sourced from request input`);
    assert.match(source, /tenantId\s*=\s*Number\(\(req as any\)\.tenantId\)/, `${relative}: missing req.tenantId authority`);
  }
});

test("shared tenant helpers require tenantId and keep tenant predicates", () => {
  const source = fs.readFileSync(path.join(root, "src/modules/shared.ts"), "utf8");
  for (const name of ["getWarehouseLocationId", "stockBalanceAtLocation", "refreshProductAverageCost", "assertAccountingPeriodOpen", "assertCashBalance"]) {
    const match = source.match(new RegExp(`export (?:const|async function) ${name}[\\s\\S]*?\\n\\}`));
    assert.ok(match, `shared helper missing: ${name}`);
    assert.match(match[0], /tenantId/, `${name} must accept/use tenantId`);
    if (name !== "assertAccountingPeriodOpen" || !/accounting_period_guard/.test(match[0])) {
      assert.match(match[0], /tenant_id/, `${name} must scope SQL by tenant_id`);
    }
  }
});
