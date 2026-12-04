import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const migrationPath = path.join(root, "migrations/031_multi_tenant_wave2_columns.sql");
const files = [
  "src/modules/sales-canvas/routes/operations.ts",
  "src/modules/sales-canvas/routes/reports.ts",
  "src/modules/sales-canvas/routes/admin.ts",
  "src/modules/sales-canvas/shared.ts",
];
const globalTables = new Set(["tenants", "accounting_period_guard", "audit_rule_settings"]);
const sqlKeywords = new Set([
  "ON", "WHERE", "JOIN", "LEFT", "RIGHT", "INNER", "OUTER", "CROSS", "GROUP",
  "ORDER", "LIMIT", "UNION", "HAVING", "FOR", "SET", "VALUES", "AND", "OR",
]);

function tenantTables(): Set<string> {
  const migration = fs.readFileSync(migrationPath, "utf8");
  const tables = new Set(
    [...migration.matchAll(/ALTER TABLE\s+([A-Za-z0-9_]+)\s+ADD COLUMN IF NOT EXISTS tenant_id/gi)]
      .map((match) => match[1].toLowerCase()),
  );
  for (const table of ["users", "auth_sessions", "audit_logs"]) tables.add(table);
  return tables;
}

function sqlLiterals(source: string): string[] {
  return [...source.matchAll(/\x60((?:\\\x60|[^\x60])*)\x60/g)]
    .map((match) => match[1].replace(/\\\x60/g, "\x60").trim())
    .filter((sql) => /^(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i.test(sql))
    .filter((sql) => !/information_schema/i.test(sql));
}

function tableReferences(sql: string): Array<{ table: string; alias: string }> {
  const references: Array<{ table: string; alias: string }> = [];
  const pattern = /\b(?:FROM|JOIN)\s+([A-Za-z0-9_]+)(?:\s+(?:AS\s+)?([A-Za-z_][A-Za-z0-9_]*))?/gi;
  for (const match of sql.matchAll(pattern)) {
    const table = match[1].toLowerCase();
    const candidate = match[2];
    const alias = candidate && !sqlKeywords.has(candidate.toUpperCase()) ? candidate : match[1];
    references.push({ table, alias });
  }
  return references;
}

function normalizeSql(sql: string): string {
  return sql.replace(/\s+/g, " ").trim();
}

test("Wave 3B scopes every Sales Canvas tenant-bearing SQL table", () => {
  const tenantBearing = tenantTables();

  for (const relative of files) {
    const source = fs.readFileSync(path.join(root, relative), "utf8");
    for (const rawSql of sqlLiterals(source)) {
      const sql = normalizeSql(rawSql);

      // User ID is globally unique and this bootstrap lookup is how auth resolves
      // the authoritative tenant_id from the database. Every subsequent query is scoped.
      const authBootstrapLookup =
        relative.endsWith("shared.ts") &&
        /^SELECT id,tenant_id,username,role,distributor_id,is_active FROM users WHERE id=/i.test(sql);
      if (authBootstrapLookup) continue;

      const references = tableReferences(sql);
      const unknownReferences = references.filter(
        ({ table }) => !tenantBearing.has(table) && !globalTables.has(table),
      );
      assert.deepEqual(
        unknownReferences,
        [],
        relative + ": unreviewed table reference: " + sql.slice(0, 280),
      );

      for (const { table, alias } of references) {
        if (!tenantBearing.has(table)) continue;
        assert.match(
          sql,
          new RegExp("\\b" + alias + "\\.tenant_id\\s*=\\s*\\$\\{tenantId\\}|\\b" + alias + "\\.tenant_id\\s*=\\?", "i"),
          relative + ": " + table + " (" + alias + ") lacks a tenant predicate: " + sql.slice(0, 320),
        );
      }

      const insert = sql.match(/^INSERT\s+INTO\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)/i);
      if (insert && tenantBearing.has(insert[1].toLowerCase())) {
        assert.match(
          insert[2],
          /\btenant_id\b/i,
          relative + ": INSERT into " + insert[1] + " must set tenant_id: " + sql.slice(0, 280),
        );
      }

      const mutation = sql.match(/^(UPDATE|DELETE)\s+(?:FROM\s+)?([A-Za-z0-9_]+)(?:\s+(?:AS\s+)?([A-Za-z_][A-Za-z0-9_]*))?/i);
      if (mutation && tenantBearing.has(mutation[2].toLowerCase())) {
        const candidate = mutation[3];
        const alias = candidate && !sqlKeywords.has(candidate.toUpperCase()) ? candidate : mutation[2];
        assert.match(
          sql,
          new RegExp("\\b" + alias + "\\.tenant_id\\s*=\\s*\\$\\{tenantId\\}|\\b" + alias + "\\.tenant_id\\s*=\\s*\\?", "i"),
          relative + ": " + mutation[1] + " on " + mutation[2] + " is not tenant-scoped: " + sql.slice(0, 280),
        );
      }
    }
  }
});

test("every Sales Canvas route uses trusted request tenant context", () => {
  for (const relative of files.slice(0, 3)) {
    const source = fs.readFileSync(path.join(root, relative), "utf8");
    const routeCount = [...source.matchAll(/\brouter\.(?:get|post|put|delete)\s*\(/gi)].length;
    const contextCount = [...source.matchAll(/const tenantId=tenantIdFromRequest\(req as AuthedRequest\)/g)].length;

    assert.equal(contextCount, routeCount, relative + ": each route must resolve tenant context from authenticated request");
    assert.doesNotMatch(
      source,
      /tenantId\s*=\s*[^,;\n]*(?:req\.(?:body|query|params))/i,
      relative + ": tenantId must never come from client-controlled input",
    );
    assert.match(source, /tenantIdFromRequest\s*\}\s*=\s*shared/, relative + ": missing trusted tenant helper");
  }

  const shared = fs.readFileSync(path.join(root, "src/modules/sales-canvas/shared.ts"), "utf8");
  assert.match(
    shared,
    /tenantIdFromRequest\s*=\s*\(req:\s*AuthedRequest\)[\s\S]*req\.tenantId\s*\?\?\s*req\.identity\?\.tenantId/,
    "tenant helper must use authenticated server request context",
  );
});

test("shared Sales Canvas helpers require and apply tenantId", () => {
  const source = fs.readFileSync(path.join(root, "src/modules/sales-canvas/shared.ts"), "utf8");
  for (const name of ["refreshProductAverageCost", "assertAccountingPeriodOpen", "accountId", "journal"]) {
    const match = source.match(new RegExp("(?:export )?(?:const|async function) " + name + "[\\s\\S]*?(?=\\nexport |$)"));
    assert.ok(match, "shared helper missing: " + name);
    assert.match(match[0], /tenantId/, name + " must accept tenantId");
    assert.match(match[0], /tenant_id/, name + " must scope its SQL");
  }
});
