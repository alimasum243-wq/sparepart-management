import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const migrationPath = path.join(root, "migrations/031_multi_tenant_wave2_columns.sql");
const modules = [
  ["src/modules/inventory/products.ts", "products"],
  ["src/modules/inventory/adjustments.ts", "inventory"],
  ["src/modules/inventory/stock-card.ts", "stock"],
  ["src/modules/purchasing/purchases.ts", "purchases"],
  ["src/modules/purchasing/purchase-returns.ts", "purchase returns"],
  ["src/modules/purchasing/suppliers.ts", "suppliers"],
  ["src/modules/purchasing/supplier-credits.ts", "supplier credits"],
];

function tenantTables(): Set<string> {
  const migration = fs.readFileSync(migrationPath, "utf8");
  return new Set(
    [...migration.matchAll(/ALTER TABLE\\s+([A-Za-z0-9_]+)\\s+ADD COLUMN IF NOT EXISTS tenant_id/gi)]
      .map((match) => match[1].toLowerCase()),
  );
}
function sqlLiterals(source: string): string[] {
  return [...source.matchAll(/\x60([\\s\\S]*?)\x60/g)]
    .map((match) => match[1].trim())
    .filter((sql) => /^(SELECT|INSERT|UPDATE|DELETE|WITH)\\b/i.test(sql))
    .filter((sql) => !/information_schema/i.test(sql));
}
function references(sql: string): Array<{ table: string; alias: string; aliased: boolean }> {
  const keywords = new Set(["ON","WHERE","JOIN","LEFT","RIGHT","INNER","OUTER","CROSS","GROUP","ORDER","LIMIT","UNION","HAVING","FOR","SET","VALUES","AND","OR"]);
  return [...sql.matchAll(/\\b(?:FROM|JOIN)\\s+([A-Za-z0-9_]+)(?:\\s+(?:AS\\s+)?([A-Za-z_][A-Za-z0-9_]*))?/gi)].map((m) => {
    const candidate=m[2], aliased=Boolean(candidate&&!keywords.has(candidate.toUpperCase()));
    return {table:m[1].toLowerCase(),alias:aliased?candidate:m[1],aliased};
  });
}

test("Wave 3B inventory and purchasing SQL scopes every tenant-bearing table", () => {
  const tenantBearing=tenantTables();
  for(const [relative,label] of modules){
    const source=fs.readFileSync(path.join(root,relative),"utf8");
    for(const raw of sqlLiterals(source)){
      const sql=raw.replace(/\\s+/g," ").trim();
      const refs=references(sql).filter(r=>tenantBearing.has(r.table));
      const requiresQualified=/\\bJOIN\\b/i.test(sql)||refs.length>1||refs.some(r=>r.aliased);
      if(refs.length)assert.match(sql,/\\btenant_id\\b/i,`${label}: tenant-bearing SQL missing tenant predicate: ${sql.slice(0,260)}`);
      for(const ref of refs)if(requiresQualified)assert.match(sql,new RegExp("\\\\b"+ref.alias+"\\\\.tenant_id\\\\b","i"),`${label}: ${ref.table} (${ref.alias}) lacks qualified tenant scope: ${sql.slice(0,260)}`);
      const insert=sql.match(/^INSERT\\s+INTO\\s+([A-Za-z0-9_]+)/i);
      if(insert&&tenantBearing.has(insert[1].toLowerCase()))assert.match(sql,/^INSERT\\s+INTO\\s+\\w+\\s*\\([^)]*\\btenant_id\\b/i,`${label}: INSERT ${insert[1]} missing tenant_id`);
      const mutation=sql.match(/^(UPDATE|DELETE)\\s+(?:FROM\\s+)?([A-Za-z0-9_]+)(?:\\s+(?:AS\\s+)?([A-Za-z_][A-Za-z0-9_]*))?/i);
      if(mutation&&tenantBearing.has(mutation[2].toLowerCase())){
        const alias=mutation[3],hasAlias=alias&&!new Set(["SET","WHERE"]).has(alias.toUpperCase());
        assert.match(sql,hasAlias?new RegExp("\\\\b"+alias+"\\\\.tenant_id\\\\b","i"):/\\btenant_id\\b/i,`${label}: ${mutation[1]} ${mutation[2]} missing tenant scope`);
      }
    }
    const routes=[...source.matchAll(/\\brouter\\.(?:get|post|put|patch|delete)\\s*\\(/gi)].length;
    const tenantContexts=[...source.matchAll(/tenantId\\s*=\\s*Number\\(\\(req as any\\)\\.tenantId\\)/g)].length;
    assert.ok(tenantContexts>=routes,`${label}: every route must derive tenantId from authenticated req.tenantId`);
    assert.doesNotMatch(source,/tenantId\\s*=\\s*[^,;\\n]*(?:req\\.(?:body|query|params))/i,`${label}: tenantId must never come from client input`);
  }
});
