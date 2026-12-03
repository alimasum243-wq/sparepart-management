import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const migrationPath = path.join(root, "migrations/031_multi_tenant_wave2_columns.sql");
const docsPath = path.resolve(root, "../docs/MULTI_TENANT_WAVE2_CHECKLIST.md");

function readWave2TablesFromMigration(): string[] {
  const source = fs.readFileSync(migrationPath, "utf8");
  return [...source.matchAll(/ALTER TABLE\s+([A-Za-z0-9_]+)\s+ADD COLUMN IF NOT EXISTS tenant_id/gi)]
    .map((match) => match[1])
    .filter((table, index, tables) => tables.indexOf(table) === index);
}

function sqlLiterals(source: string): string[] {
  return [...source.matchAll(/\x60([\s\S]*?)\x60/g)]
    .map((match) => match[1].trim())
    .filter((sql) => /^(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i.test(sql))
    .filter((sql) => !/information_schema/i.test(sql));
}

function normalizeSql(sql: string): string {
  return sql.replace(/\s+/g, " ").trim();
}

function tableReferences(sql: string): Array<{ table: string; alias: string }> {
  const keywordSet = new Set([
    "ON", "WHERE", "JOIN", "LEFT", "RIGHT", "INNER", "OUTER", "CROSS", "GROUP",
    "ORDER", "LIMIT", "UNION", "HAVING", "FOR", "SET", "VALUES", "AND", "OR",
  ]);
  const references: Array<{ table: string; alias: string }> = [];
  const pattern = /\b(?:FROM|JOIN)\s+([A-Za-z0-9_]+)(?:\s+(?:AS\s+)?([A-Za-z_][A-Za-z0-9_]*))?/gi;
  for (const match of sql.matchAll(pattern)) {
    const table = match[1];
    const aliasCandidate = match[2];
    const alias = aliasCandidate && !keywordSet.has(aliasCandidate.toUpperCase()) ? aliasCandidate : table;
    references.push({ table, alias });
  }
  return references;
}

test("Wave 2 migration table list matches checklist query #2 and #3 exactly", () => {
  const migrationTables = readWave2TablesFromMigration();
  assert.equal(migrationTables.length, 48, "migration 031 must define exactly 48 tenant-bearing tables");

  const docs = fs.readFileSync(docsPath, "utf8");
  const query2Section = docs.match(/### 2\.[\s\S]*?(?=### 3\.)/)?.[0] ?? "";
  const query3Section = docs.match(/### 3\.[\s\S]*?(?=## Security gate)/)?.[0] ?? "";

  const extractUnionTables = (section: string): string[] =>
    [...section.matchAll(/SELECT\s+'([A-Za-z0-9_]+)'(?:\s+AS\s+table_name)?/gi)].map((match) => match[1]);

  const query2Tables = extractUnionTables(query2Section);
  const query3Tables = extractUnionTables(query3Section);

  assert.deepEqual(query2Tables, migrationTables, "checklist query #2 must match migration 031 exactly");
  assert.deepEqual(query3Tables, migrationTables, "checklist query #3 must match migration 031 exactly");
});

test("Wave 2 inventory/purchasing SQL scopes every tenant-bearing FROM/JOIN table", () => {
  const migrationTables = readWave2TablesFromMigration();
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

  for (const relative of scopedFiles) {
    const source = fs.readFileSync(path.join(root, relative), "utf8");
    for (const rawSql of sqlLiterals(source)) {
      const normalized = normalizeSql(rawSql);
      const tenantBearingReferences = tableReferences(normalized)
        .filter(({ table }) => migrationTables.includes(table));

      if (tenantBearingReferences.length === 0) continue;

      assert.match(normalized, /\btenant_id\b/i, relative + ": SQL without tenant_id: " + normalized.slice(0, 240));

      const requiresQualifiedTenantPredicate = /\\bJOIN\\b/i.test(normalized) || tenantBearingReferences.length > 1;
      for (const { table, alias } of tenantBearingReferences) {
        const predicate = requiresQualifiedTenantPredicate
          ? new RegExp("\\b" + alias + "\\.tenant_id\\b|\\b" + table + "\\.tenant_id\\b", "i")
          : /\\btenant_id\\b/i;
        assert.match(
          normalized,
          predicate,
          relative + ": table " + table + " (alias " + alias + ") has no explicit tenant_id predicate: " + normalized.slice(0, 300),
        );
      }

      if (/^INSERT\s+INTO/i.test(normalized)) {
        assert.match(
          normalized,
          /INSERT\s+INTO\s+\w+\s*\([^)]*\btenant_id\b/i,
          relative + ": INSERT missing tenant_id column: " + normalized.slice(0, 240),
        );
      }

      if (/^(UPDATE|DELETE)\b/i.test(normalized)) {
        assert.match(normalized, /\btenant_id\b/i, relative + ": UPDATE/DELETE missing tenant_id predicate: " + normalized.slice(0, 240));
      }
    }
  }
});

test("tenant identity is never sourced from browser-controlled input", () => {
  const scopedFiles = [
    "src/modules/inventory/products.ts",
    "src/modules/inventory/stock-card.ts",
    "src/modules/inventory/adjustments.ts",
    "src/modules/purchasing/suppliers.ts",
    "src/modules/purchasing/purchases.ts",
    "src/modules/purchasing/purchase-returns.ts",
    "src/modules/purchasing/supplier-credits.ts",
  ];

  for (const relative of scopedFiles) {
    const source = fs.readFileSync(path.join(root, relative), "utf8");
    assert.doesNotMatch(
      source,
      /tenantId\s*=\s*[^,;\n]*(?:req\.(?:body|query|params))/i,
      relative + ": tenantId sourced from request input",
    );
    assert.match(source, /tenantId\s*=\s*Number\(\(req as any\)\.tenantId\)/, relative + ": missing req.tenantId authority");
  }
});

test("shared tenant helpers require tenantId and keep tenant predicates", () => {
  const source = fs.readFileSync(path.join(root, "src/modules/shared.ts"), "utf8");
  for (const name of ["getWarehouseLocationId", "stockBalanceAtLocation", "refreshProductAverageCost", "assertAccountingPeriodOpen", "assertCashBalance"]) {
    const match = source.match(new RegExp("export (?:const|async function) " + name + "[\\s\\S]*?(?=\\nexport |$)"));
    assert.ok(match, "shared helper missing: " + name);
    assert.match(match[0], /tenantId/, name + " must accept/use tenantId");
    assert.match(match[0], /tenant_id/, name + " must scope SQL by tenant_id");
  }
});
