import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseMigration033, planIndexChange, historicalPolicy, checksum, splitSqlStatements } from "../scripts/migrate-tidb.js";

const read=(p:string)=>fs.readFileSync(path.resolve(process.cwd(),p),"utf8");
const sql033=read("migrations/033_multi_tenant_composite_unique_keys.sql");
const sql034=read("migrations/034_tenant_audit_rule_settings.sql");
const runner=read("scripts/migrate-tidb.ts");
const workflow=read("../.github/workflows/tidb-migrate.yml");
const schema=read("../database/schema_current.sql");

test("historical migration protection: existing databases baseline-verify and 027 is never rerun",()=>{
  assert.equal(historicalPolicy("001_application_foundation.sql",false),"baseline-verify");
  assert.equal(historicalPolicy("032_auth_password_reset_tokens.sql",false),"baseline-verify");
  assert.equal(historicalPolicy("027_supplier_return_credit_notes.sql",false),"protected-skip");
  assert.equal(historicalPolicy("027_supplier_return_credit_notes.sql",true),"execute");
  assert.equal(historicalPolicy("027_supplier_return_credit_notes.sql",true),"execute","027 may execute only as the first migration on a truly empty database");
  assert.match(runner,/if\(hasLedger&&await recorded\(pool,v\)\)\{await assertChecksum\(pool,v,sql\);console\.log\(v,"already recorded; skip\."/);
});

test("033 parser yields all 27 table/code index pairs",()=>{
  const pairs=parseMigration033(sql033);
  assert.equal(pairs.length,27);
  assert.ok(pairs.every(p=>p.table&&p.column&&p.oldIndex&&p.newIndex));
  assert.equal(new Set(pairs.map(p=>p.table+"."+p.column)).size,27);
  assert.match(runner,/GROUP BY tenant_id,[\s\S]*HAVING COUNT\(\*\)>1 LIMIT 1/);
});

test("index planner idempotency: new index skip, old present drop then add, old absent add-only",()=>{
  assert.deepEqual(planIndexChange({oldExists:true,newExists:true},"legacy_idx","uq_new"),[]);
  assert.deepEqual(planIndexChange({oldExists:true,newExists:false},"legacy_idx","uq_new"),["DROP INDEX legacy_idx","ADD UNIQUE INDEX uq_new"]);
  assert.deepEqual(planIndexChange({oldExists:false,newExists:false},"legacy_idx","uq_new"),["ADD UNIQUE INDEX uq_new"]);
});

test("034 swaps table without in-place clustered primary-key drop",()=>{
  assert.doesNotMatch(sql034,/DROP\s+PRIMARY\s+KEY/i);
  assert.match(sql034,/CREATE TABLE IF NOT EXISTS audit_rule_settings_v2/);
  assert.match(sql034,/PRIMARY KEY \(tenant_id, id\)/);
  assert.match(sql034,/COALESCE\(tenant_id, 1\)/);
  assert.match(sql034,/RENAME TABLE audit_rule_settings TO audit_rule_settings_legacy_034/);
  assert.match(runner,/information_schema\.STATISTICS[\s\S]*INDEX_NAME='PRIMARY'/);
  assert.match(sql034,/TRUNCATE TABLE audit_rule_settings_v2/);
});

test("runner is independent from app-only secrets and uses TiDB TLS settings",()=>{
  assert.match(runner,/minVersion:"TLSv1\.2"/);
  assert.match(runner,/servername:process\.env\.DB_HOST/);
  assert.match(runner,/rejectUnauthorized:true/);
  assert.match(runner,/DB_SSL_CA\?\{ca:process\.env\.DB_SSL_CA\.replace/);
  assert.doesNotMatch(runner,/OWNER_SETUP_KEY|AUTH_TOKEN_SECRET/);
});

test("SQL statement parser removes empty chunks and migration checksum is SHA-256",()=>{
  assert.deepEqual(splitSqlStatements("-- comment includes ; semicolon\nSELECT 1; -- trailing ; comment\nSELECT 2;"),["SELECT 1","SELECT 2"]);
  assert.match(checksum("SELECT 1"),/^[a-f0-9]{64}$/);
});


test("GitHub Actions migration workflow is guarded, serialized, and integration-test aware",()=>{
  assert.match(workflow,/workflow_dispatch:/);
  assert.match(workflow,/branches: \[main\]/);
  assert.match(workflow,/group: tidb-production-migrate/);
  assert.match(workflow,/cancel-in-progress: false/);
  for(const secret of ["DB_HOST","DB_USER","DB_PASSWORD","DB_NAME"])assert.ok(workflow.includes("secrets."+secret));
  assert.match(workflow,/Missing GitHub repository Secrets/);
  assert.match(workflow,/RUN_DB_TESTS: 'true'/);
  assert.match(workflow,/npm run test:integration --prefix server/);
});

test("baseline required columns match auth password reset table definition in schema snapshot",()=>{
  const requiredLine=runner.match(/auth_password_reset_tokens:\[([^\]]+)\]/);
  assert.ok(requiredLine);
  const requiredColumns=requiredLine[1].split(",").map(x=>x.replace(/["']/g,"").trim());
  assert.deepEqual(requiredColumns,["id","user_id","code_hash","expires_at"]);
  const table=schema.match(/CREATE TABLE \`auth_password_reset_tokens\`\s*\(([\s\S]*?)\) ENGINE=/);
  assert.ok(table,"auth_password_reset_tokens DDL must be present in schema_current.sql");
  const definedColumns=[...table[1].matchAll(/^\s*\`([a-zA-Z0-9_]+)\`\s+/gm)].map(m=>m[1]);
  for(const column of requiredColumns)assert.ok(definedColumns.includes(column),`baseline-required column ${column} is absent from schema_current.sql`);
  assert.ok(!requiredColumns.includes("tenant_id"));
  assert.ok(!requiredColumns.includes("token_hash"));
});


test("033 preflight validates all 27 table targets and tenant_id through information_schema",()=>{const pairs=parseMigration033(sql033);assert.equal(pairs.length,27);assert.match(runner,/export async function preflight033/);assert.match(runner,/information_schema\.TABLES/);assert.match(runner,/information_schema\.COLUMNS/);assert.match(runner,/column\(pool,table,"tenant_id"\)/);assert.match(runner,/await preflight033\(pool,pairs\)/);assert.match(runner,/missing\.join/);});

test("five legacy bootstrap CREATE TABLE IF NOT EXISTS DDLs match schema_current.sql exactly",()=>{const baseline=read("migrations/000_legacy_core_tables.sql");for(const table of ["products","stock_locations","stock_movements","suppliers","supplier_payments"]){const start=schema.indexOf("CREATE TABLE `"+table+"`");const end=schema.indexOf(";",start)+1;const official=schema.slice(start,end);const bs=baseline.indexOf("CREATE TABLE IF NOT EXISTS `"+table+"`");const be=baseline.indexOf(";",bs)+1;assert.ok(start>=0&&bs>=0,"DDL missing "+table);assert.equal(baseline.slice(bs,be).replace("CREATE TABLE IF NOT EXISTS","CREATE TABLE"),official,table+" must match official schema");}assert.match(runner,/already exists; unchanged/);});

const sql035=read("migrations/035_user_oauth_identities.sql");

test("035 creates idempotent OAuth identity table with required indexes",()=>{
  assert.ok(sql035.includes("CREATE TABLE IF NOT EXISTS user_oauth_identities"));
  assert.ok(sql035.includes("provider VARCHAR(16) NOT NULL"));
  assert.ok(sql035.includes("provider_user_id VARCHAR(191) NOT NULL"));
  assert.ok(sql035.includes("UNIQUE KEY uq_user_oauth_provider_identity (provider, provider_user_id)"));
  assert.ok(sql035.includes("KEY idx_user_oauth_tenant_user (tenant_id, user_id)"));
  assert.ok(runner.includes('if(v==="035"&&!dry)await verifyOAuthIdentities(pool)'));
  assert.ok(runner.includes("export async function verifyOAuthIdentities"));
});
