import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

function routeBlock(source: string, startMarker: string, endMarker: string) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, `Expected route block: ${startMarker}`);
  return source.slice(start, end);
}

test("authenticated tenant is resolved from user row and session is tenant-bound", () => {
  const source = read("src/modules/sales-canvas/shared.ts");
  const auth = routeBlock(source, "export const authMiddleware", "export const ownerMiddleware");
  assert.match(auth, /SELECT id,tenant_id,username,role,distributor_id,is_active FROM users WHERE id=\? LIMIT 1/);
  assert.match(auth, /SELECT session_id FROM auth_sessions WHERE session_id=\? AND user_id=\? AND tenant_id=\? AND revoked_at IS NULL AND expires_at>CURRENT_TIMESTAMP LIMIT 1/);
  assert.match(auth, /req\.identity = \{id:Number\(user\.id\),tenantId,role:String\(user\.role\)/);
  assert.doesNotMatch(auth, /tenantId\s*=\s*Number\(data\.tenantId\)/);
});

test("Sales report approval locks and mutates only the authenticated tenant's report", () => {
  const source = read("src/modules/sales-canvas/routes/reports.ts");
  const approval = routeBlock(
    source,
    "router.post('/admin/sales-reports/:id/approve'",
    "router.post('/admin/sales-reports/:id/reject'",
  );
  assert.match(approval, /req\.identity\?\.role !== 'OWNER'/);
  assert.match(approval, /FROM distributor_sales_reports WHERE id=\? AND tenant_id=\? AND status='SUBMITTED' FOR UPDATE/);
  assert.match(approval, /FROM distributor_sales_report_items WHERE report_id=\? AND tenant_id=\?/);
  assert.match(approval, /FROM products WHERE id=\? AND tenant_id=\? AND is_active=1 FOR UPDATE/);
  assert.match(approval, /UPDATE distributor_sales_reports SET[\s\S]*?WHERE id=\? AND tenant_id=\?/);
  assert.match(approval, /journal\([\s\S]*?req\.identity!\.tenantId\)/);
});

test("Sales report rejection cannot update a report from another tenant", () => {
  const source = read("src/modules/sales-canvas/routes/reports.ts");
  const rejection = routeBlock(
    source,
    "router.post('/admin/sales-reports/:id/reject'",
    "router.post('/distributor/payments'",
  );
  assert.match(rejection, /FROM distributor_sales_reports WHERE id=\? AND tenant_id=\? AND status='SUBMITTED' FOR UPDATE/);
  assert.match(rejection, /UPDATE distributor_sales_reports SET[\s\S]*?WHERE id=\? AND tenant_id=\?/);
  assert.match(rejection, /INSERT INTO audit_logs \(tenant_id,user_id,action,entity_type,entity_id,description\) VALUES \(\?,\?,'REJECT'/);
});

test("distributor stock and sales-history routes do not return cost/HPP fields", () => {
  const admin = read("src/modules/sales-canvas/routes/admin.ts");
  const stock = routeBlock(
    admin,
    "router.get('/distributor/stock'",
    "router.post('/distributor/sales-reports'",
  );
  assert.match(stock, /WHERE sl\.tenant_id=\? AND sl\.distributor_id=\?/);
  assert.doesNotMatch(stock, /purchase_cost|average_cost|unit_cost|cost_total/i);

  const operations = read("src/modules/sales-canvas/routes/operations.ts");
  const history = routeBlock(
    operations,
    "router.get('/distributor/sales-history'",
    "router.get('/distributor/payment-history'",
  );
  assert.match(history, /WHERE r\.tenant_id=\? AND r\.distributor_id=\?/);
  assert.doesNotMatch(history, /unit_cost_snapshot|average_cost|purchase_cost|cost_total/i);
});
