import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const host = process.env.TIDB_HOST || "127.0.0.1";
const port = Number(process.env.TIDB_PORT || 4000);
const user = process.env.TIDB_USER || "root";
const password = process.env.TIDB_PASSWORD || "";
const database = "sparepart_tenant_migration_test";

async function connectWhenReady() {
  let lastError;
  for (let attempt = 0; attempt < 90; attempt += 1) {
    try {
      return await mysql.createConnection({
        host, port, user, password, connectTimeout: 3000, multipleStatements: true,
      });
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
  throw new Error(`TiDB did not become ready: ${String(lastError)}`);
}

function orderedSchemaStatements(schema) {
  const tables = [...schema.matchAll(/CREATE TABLE `([^`]+)` \(([\s\S]*?)\) ENGINE=InnoDB[^;]*;/g)]
    .map((match) => ({
      name: match[1],
      sql: match[0],
      dependencies: [...match[2].matchAll(/REFERENCES `([^`]+)`/g)].map((item) => item[1]),
    }));
  const pending = new Map(tables.map((table) => [
    table.name,
    new Set(table.dependencies.filter((name) => tables.some((item) => item.name === name))),
  ]));
  const ordered = [];
  while (pending.size > 0) {
    const ready = [...pending]
      .filter(([, dependencies]) => dependencies.size === 0)
      .map(([name]) => name);
    if (ready.length === 0) {
      throw new Error(`Circular schema dependencies: ${[...pending.keys()].join(", ")}`);
    }
    for (const name of ready) {
      ordered.push(tables.find((table) => table.name === name));
      pending.delete(name);
      for (const dependencies of pending.values()) dependencies.delete(name);
    }
  }
  assert.equal(ordered.length, 54, "Schema snapshot table count changed; review the integration fixture.");
  return ordered;
}

const admin = await connectWhenReady();
let connection;
try {
  await admin.query(`CREATE DATABASE IF NOT EXISTS \`${database}\``);
  connection = await mysql.createConnection({
    host, port, user, password, database, connectTimeout: 5000, multipleStatements: true,
  });

  const schema = await readFile(path.join(root, "database/schema_current.sql"), "utf8");
  await connection.query("SET FOREIGN_KEY_CHECKS=0");
  for (const table of orderedSchemaStatements(schema)) {
    await connection.query(table.sql);
  }
  await connection.query("SET FOREIGN_KEY_CHECKS=1");

  for (const migration of [
    "030_multi_tenant_foundation.sql",
    "031_tenant_domain_isolation.sql",
    "032_tenant_scope_audit_rule_settings.sql",
    "033_tenant_scoped_business_code_indexes.sql",
  ]) {
    const sql = await readFile(path.join(root, "server/migrations", migration), "utf8");
    await connection.query(sql);
    console.log(`APPLIED IN ISOLATED TEST TiDB: ${migration}`);
  }

  const migration31 = await readFile(
    path.join(root, "server/migrations/031_tenant_domain_isolation.sql"),
    "utf8",
  );
  const scopedTables = [...new Set(
    [...migration31.matchAll(/ALTER TABLE\s+([a-zA-Z0-9_]+)/g)].map((match) => match[1]),
  )];
  const placeholders = scopedTables.map(() => "?").join(",");
  const [tenantColumns] = await connection.execute(
    `SELECT COUNT(DISTINCT TABLE_NAME) AS found
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND COLUMN_NAME='tenant_id'
       AND TABLE_NAME IN (${placeholders})`,
    scopedTables,
  );
  assert.equal(Number(tenantColumns[0].found), scopedTables.length, "Not every Phase 2 table has tenant_id.");

  await connection.execute(
    "INSERT INTO tenants (id, tenant_code, business_name, plan_tier, status) VALUES (2, 'CI-002', 'Tenant CI 2', 'FREE', 'ACTIVE')",
  );

  await connection.execute(
    "INSERT INTO tenant_audit_rule_settings (tenant_id) VALUES (2)",
  );
  await assert.rejects(
    () => connection.execute(
      "INSERT INTO tenant_audit_rule_settings (tenant_id) VALUES (2)",
    ),
    (error) => error?.code === "ER_DUP_ENTRY" || error?.errno === 1062,
    "Audit rules must be unique per tenant.",
  );

  const sku = "CI-TENANT-SHARED-SKU";
  await connection.execute(
    "INSERT INTO products (id, tenant_id, sku, product_name) VALUES (990001, 1, ?, 'Tenant One Product')",
    [sku],
  );
  await connection.execute(
    "INSERT INTO products (id, tenant_id, sku, product_name) VALUES (990002, 2, ?, 'Tenant Two Product')",
    [sku],
  );
  const [products] = await connection.execute(
    "SELECT COUNT(*) AS found FROM products WHERE sku=?",
    [sku],
  );
  assert.equal(Number(products[0].found), 2, "The same SKU must be allowed across different tenants.");
  await assert.rejects(
    () => connection.execute(
      "INSERT INTO products (id, tenant_id, sku, product_name) VALUES (990003, 1, ?, 'Duplicate Tenant One Product')",
      [sku],
    ),
    (error) => error?.code === "ER_DUP_ENTRY" || error?.errno === 1062,
    "A duplicate SKU inside one tenant must be rejected.",
  );

  await connection.execute(
    "INSERT INTO users (id, tenant_id, username, full_name) VALUES (990001, 1, 'ci-shared-user', 'Tenant One User')",
  );
  await connection.execute(
    "INSERT INTO users (id, tenant_id, username, full_name) VALUES (990002, 2, 'ci-shared-user', 'Tenant Two User')",
  );
  await assert.rejects(
    () => connection.execute(
      "INSERT INTO users (id, tenant_id, username, full_name) VALUES (990003, 1, 'ci-shared-user', 'Duplicate Tenant One User')",
    ),
    (error) => error?.code === "ER_DUP_ENTRY" || error?.errno === 1062,
    "A duplicate username inside one tenant must be rejected.",
  );

  const [productIndexes] = await connection.execute(
    "SELECT INDEX_NAME, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS indexed_columns FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='products' GROUP BY INDEX_NAME",
  );
  const compositeSku = productIndexes.find((row) =>
    row.INDEX_NAME === "uq_products_tenant_sku" &&
    row.indexed_columns === "tenant_id,sku",
  );
  assert.ok(compositeSku, "Tenant-scoped product SKU unique index is missing.");
  assert.ok(!productIndexes.some((row) => row.INDEX_NAME === "sku"), "Legacy global SKU unique index remains.");

  const [userIndexes] = await connection.execute(
    "SELECT INDEX_NAME, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS indexed_columns FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' GROUP BY INDEX_NAME",
  );
  assert.ok(userIndexes.some((row) =>
    row.INDEX_NAME === "uq_users_tenant_username" &&
    row.indexed_columns === "tenant_id,username",
  ), "Tenant-scoped username unique index is missing.");
  assert.ok(!userIndexes.some((row) => row.INDEX_NAME === "uq_users_username"), "Legacy global username unique index remains.");

  const [settings] = await connection.execute(
    "SELECT COUNT(*) AS found FROM tenant_audit_rule_settings WHERE tenant_id=1",
  );
  assert.equal(Number(settings[0].found), 1, "Migration 032 must provision Tenant 1 audit settings.");

  console.log("PASS: 48 Phase 2 tables have tenant_id.");
  console.log("PASS: identical product SKU and username can exist across tenants, but not within one tenant.");
  console.log("PASS: legacy global unique indexes were replaced by tenant-scoped unique indexes.");
  console.log("PASS: tenant audit settings were provisioned for the existing tenant.");
} finally {
  if (connection) await connection.end();
  await admin.end();
}
