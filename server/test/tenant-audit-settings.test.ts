import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const migrationPath = path.join(root, "migrations/033_tenant_scoped_audit_rule_settings.sql");
const routePath = path.join(root, "src/modules/sales-canvas/routes/reports.ts");

test("migration 033 assigns legacy settings to tenant 1 and enforces one settings row per tenant", () => {
  const sql = fs.readFileSync(migrationPath, "utf8");
  assert.match(sql, /ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1/i);
  assert.match(sql, /MODIFY COLUMN id BIGINT NOT NULL/i);
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS uq_audit_rule_settings_tenant\s+ON audit_rule_settings\s*\(tenant_id\)/i);
  assert.match(sql, /WHERE NOT EXISTS\s*\(\s*SELECT 1 FROM audit_rule_settings WHERE tenant_id = 1\s*\)/i);
  assert.doesNotMatch(sql, /DROP TABLE|TRUNCATE TABLE|DELETE FROM/i);
});

test("audit settings endpoints always scope reads, locks, updates, and audit logs to authenticated tenant", () => {
  const source = fs.readFileSync(routePath, "utf8");
  const start = source.indexOf("router.get('/admin/audit/settings'");
  const end = source.indexOf("// Owner assigns nominal operating-expense", start);
  assert.ok(start >= 0 && end > start, "audit settings routes must exist");
  const routes = source.slice(start, end);

  assert.match(routes, /WHERE tenant_id=\? ORDER BY id LIMIT 1/);
  assert.match(routes, /WHERE tenant_id=\? ORDER BY id LIMIT 1 FOR UPDATE/);
  assert.match(routes, /WHERE tenant_id=\? AND id=\?/);
  assert.match(routes, /INSERT INTO audit_logs \(tenant_id,user_id,action,entity_type,entity_id,description\)/);
  assert.match(routes, /req\.identity!\.tenantId/);
  assert.doesNotMatch(routes, /audit_rule_settings WHERE id=1/i);
  assert.doesNotMatch(routes, /audit_rule_settings SET[\s\S]*?WHERE id=1/i);
});
