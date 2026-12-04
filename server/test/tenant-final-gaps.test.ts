import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source=(path:string)=>readFileSync(new URL(path,import.meta.url),"utf8");
const coaSource=source("../src/modules/system/tenants.ts");
const authSource=source("../src/modules/auth/router.ts");
const reportsSource=source("../src/modules/sales-canvas/routes/reports.ts");
const auditSettingsMigration=source("../migrations/034_tenant_audit_rule_settings.sql");
const schemaSnapshot=source("../../database/schema_current.sql");

const expectedCoa:Record<string,string>={
  "1100":"ASSET","1110":"ASSET","1200":"ASSET","1210":"ASSET","1300":"ASSET",
  "2100":"LIABILITY","2200":"LIABILITY","3100":"EQUITY","3200":"EQUITY","3900":"EQUITY",
  "4100":"REVENUE","4200":"REVENUE","4900":"REVENUE","5100":"EXPENSE","6100":"EXPENSE","6500":"EXPENSE",
};

test("tenant provisioning COA seed includes every V1-required account with correct types and no duplicate codes",()=>{
  const declaration=coaSource.match(/export const requiredCoaSeed=(\[[\s\S]*?\]) as const;/);
  assert.ok(declaration,"requiredCoaSeed declaration must be statically inspectable.");
  const seed=JSON.parse(declaration[1]) as Array<[string,string,string]>;
  const codes=seed.map(([code])=>code);
  assert.equal(new Set(codes).size,codes.length,"COA codes must not duplicate.");
  for(const [code,type] of Object.entries(expectedCoa)){
    assert.ok(seed.some(([seedCode,,seedType])=>seedCode===code&&seedType===type),`Required COA ${code} must be seeded as ${type}.`);
  }
});

test("POST /api/auth/login supports tenant_code, rejects ambiguous cross-tenant identities, and has no tenant 1 hardcode",()=>{
  const login=authSource.slice(authSource.indexOf("router.post('/auth/login'"),authSource.indexOf("router.post('/auth/logout'"));
  assert.ok(login.includes("req.body?.tenant_code"));
  assert.ok(login.includes("trim().toUpperCase()"));
  assert.ok(login.includes("t.tenant_code=?"));
  assert.ok(login.includes("LIMIT 2"));
  assert.ok(login.includes("rows.length>1"));
  assert.ok(login.includes("Masukkan Kode Usaha/Tenant"));
  assert.ok(!/u\.tenant_id\s*=\s*1/.test(login),"Login lookup must not be pinned to tenant 1.");
  assert.ok(login.includes("tenantCode:String(user.tenant_code)"));
  assert.ok(login.includes("businessName:String(user.business_name)"));
});

test("cash-sources audit contains nine tenant-filtered operational queries",()=>{
  const start=reportsSource.indexOf("router.get('/admin/audit/cash-sources'");
  const end=reportsSource.indexOf("router.get('/admin/audit/remittances'",start);
  assert.ok(start>=0&&end>start,"cash-sources endpoint must exist.");
  const endpoint=reportsSource.slice(start,end);
  const queries=[...endpoint.matchAll(/pool\.execute<RowDataPacket\[]>\((`[\s\S]*?`)/g)].map(match=>match[1]);
  assert.equal(queries.length,9,"Expected nine SQL queries in cash-sources audit.");
  for(const sql of queries){
    assert.ok(sql.includes("${tenantId}"),"Each query must scope tenant_id in WHERE/JOIN conditions.");
    assert.ok(/tenant_id=\$\{tenantId\}/.test(sql),"Tenant scope must be explicit per query.");
  }
  for(const table of ["cash_accounts","accounts","retail_sales","retail_sale_returns","distributor_payment_submissions","supplier_credit_settlements","journal_entries","journal_lines"]){
    assert.ok(endpoint.includes(table),`cash-sources audit should include ${table}`);
  }
});


test("audit rule settings are tenant-scoped in migration, schema snapshot, runtime queries, and provisioning",()=>{
  assert.ok(auditSettingsMigration.includes("CREATE TABLE IF NOT EXISTS audit_rule_settings_v2"));
  assert.ok(auditSettingsMigration.includes("PRIMARY KEY (tenant_id, id)"));
  assert.ok(auditSettingsMigration.includes("COALESCE(tenant_id, 1)"));
  assert.ok(auditSettingsMigration.includes("RENAME TABLE audit_rule_settings TO audit_rule_settings_legacy_034"));
  assert.equal(auditSettingsMigration.includes("DROP PRIMARY KEY"),false);
  assert.ok(schemaSnapshot.includes("CREATE TABLE `audit_rule_settings` (\n  `tenant_id` bigint NOT NULL DEFAULT 1"));
  assert.ok(schemaSnapshot.includes("PRIMARY KEY (`tenant_id`,`id`)"));
  const settingsRoutes=reportsSource.slice(reportsSource.indexOf("router.get('/admin/audit/settings'"),reportsSource.indexOf("router.get('/admin/audit/channel-costs'"));
  assert.ok(settingsRoutes.includes("WHERE tenant_id=${tenantId} AND id=1"));
  assert.ok(settingsRoutes.includes("WHERE tenant_id=${tenantId} AND id=1 FOR UPDATE"));
  assert.ok(coaSource.includes("INSERT INTO audit_rule_settings (tenant_id,id,retail_drop_threshold_percent,sales_rise_threshold_percent,rapid_sales_note_minutes)"));
});
