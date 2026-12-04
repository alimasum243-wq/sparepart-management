import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const accountingDirectory = path.join(root, "src/modules/accounting");
const migrationPath = path.join(root, "migrations/031_multi_tenant_wave2_columns.sql");
const files = [
  "dashboard.ts",
  "ledger.ts",
  "retail-sales.ts",
  "sales-returns.ts",
  "cash.ts",
];

function tenantTables(): Set<string> {
  const migration = fs.readFileSync(migrationPath, "utf8");
  return new Set(
    [...migration.matchAll(/ALTER TABLE\s+([A-Za-z0-9_]+)\s+ADD COLUMN IF NOT EXISTS tenant_id/gi)]
      .map((match) => match[1].toLowerCase()),
  );
}

function sqlLiterals(source: string): string[] {
  return [...source.matchAll(/\x60([\s\S]*?)\x60/g)]
    .map((match) => match[1].trim())
    .filter((sql) => /^(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i.test(sql))
    .filter((sql) => !/information_schema/i.test(sql));
}

function tableReferences(sql: string): Array<{ table: string; alias: string; explicitlyAliased: boolean }> {
  const keywords = new Set([
    "ON", "WHERE", "JOIN", "LEFT", "RIGHT", "INNER", "OUTER", "CROSS", "GROUP",
    "ORDER", "LIMIT", "UNION", "HAVING", "FOR", "SET", "VALUES", "AND", "OR",
  ]);
  const refs: Array<{ table: string; alias: string; explicitlyAliased: boolean }> = [];
  const pattern = /\b(?:FROM|JOIN)\s+([A-Za-z0-9_]+)(?:\s+(?:AS\s+)?([A-Za-z_][A-Za-z0-9_]*))?/gi;
  for (const match of sql.matchAll(pattern)) {
    const table = match[1].toLowerCase();
    const candidate = match[2];
    const explicitlyAliased = Boolean(candidate && !keywords.has(candidate.toUpperCase()));
    const alias = explicitlyAliased ? candidate : match[1];
    refs.push({ table, alias, explicitlyAliased });
  }
  return refs;
}

test("Wave 3A accounting SQL scopes every tenant-bearing table reference and mutation", () => {
  const tenantBearing = tenantTables();

  for (const file of files) {
    const source = fs.readFileSync(path.join(accountingDirectory, file), "utf8");
    for (const rawSql of sqlLiterals(source)) {
      const sql = rawSql.replace(/\s+/g, " ").trim();
      const allRefs = tableReferences(sql);
      const globalRefs = allRefs.filter(({ table }) => table === "accounting_period_guard");
      const unknownRefs = allRefs.filter(({ table }) => !tenantBearing.has(table) && table !== "accounting_period_guard");
      assert.deepEqual(unknownRefs, [], `${file}: unreviewed unscoped table source: ${sql.slice(0, 300)}`);
      if (allRefs.length === 0 && /^SELECT\b/i.test(sql)) {
        assert.match(sql, /^SELECT\s+CURRENT_TIMESTAMP\b/i, `${file}: unexpected tableless SQL exception: ${sql}`);
      }
      const refs = allRefs.filter(({ table }) => tenantBearing.has(table));
      const requiresQualifiedPredicates = /\bJOIN\b/i.test(sql) || refs.length > 1 || refs.some(({ explicitlyAliased }) => explicitlyAliased);
      if (refs.length > 0) {
        assert.match(sql, /\btenant_id\b/i, `${file}: tenant-bearing SQL has no tenant_id predicate: ${sql.slice(0, 300)}`);
      }
      for (const { table, alias } of refs) {
        if (requiresQualifiedPredicates) {
          assert.match(
            sql,
            new RegExp("\\b" + alias + "\\.tenant_id\\b", "i"),
            `${file}: ${table} (${alias}) lacks a qualified tenant_id predicate: ${sql.slice(0, 300)}`,
          );
        }
      }

      const insert = sql.match(/^INSERT\s+INTO\s+([A-Za-z0-9_]+)/i);
      if (insert && tenantBearing.has(insert[1].toLowerCase())) {
        assert.match(
          sql,
          /^INSERT\s+INTO\s+\w+\s*\([^)]*\btenant_id\b/i,
          `${file}: INSERT into ${insert[1]} is missing tenant_id: ${sql.slice(0, 300)}`,
        );
      }

      const mutation = sql.match(/^(UPDATE|DELETE)\s+(?:FROM\s+)?([A-Za-z0-9_]+)(?:\s+(?:AS\s+)?([A-Za-z_][A-Za-z0-9_]*))?/i);
      if (mutation && tenantBearing.has(mutation[2].toLowerCase())) {
        const aliasCandidate = mutation[3];
        const hasAlias = aliasCandidate && !new Set(["SET", "WHERE"]).has(aliasCandidate.toUpperCase());
        const predicate = hasAlias
          ? new RegExp("\\b" + aliasCandidate + "\\.tenant_id\\b", "i")
          : /\btenant_id\b/i;
        assert.match(sql, predicate, `${file}: ${mutation[1]} on ${mutation[2]} lacks tenant_id scope: ${sql.slice(0, 300)}`);
      }

      for (const { alias } of globalRefs) {
        assert.doesNotMatch(sql, new RegExp("\\b" + alias + "\\.tenant_id\\b", "i"), `${file}: accounting_period_guard must remain a global table`);
      }
    }

    const routeCount = [...source.matchAll(/\brouter\.(?:get|post|put|delete)\s*\(/gi)].length;
    const tenantCheckCount = [...source.matchAll(/tenantId\s*=\s*Number\(\(req as any\)\.tenantId\)/g)].length;
    assert.ok(tenantCheckCount >= routeCount, `${file}: each route must source its tenant from req.tenantId`);
    assert.doesNotMatch(source, /tenantId\s*=\s*[^,;\n]*(?:req\.(?:body|query|params))/i, `${file}: tenantId must not come from client input`);
  }
});
