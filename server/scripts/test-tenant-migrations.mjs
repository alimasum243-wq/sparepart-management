import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const host = process.env.TEST_TIDB_HOST || process.env.TIDB_HOST;
const port = Number(process.env.TEST_TIDB_PORT || process.env.TIDB_PORT || 4000);
const user = process.env.TEST_TIDB_USER || process.env.TIDB_USER;
const password = process.env.TEST_TIDB_PASSWORD ?? process.env.TIDB_PASSWORD;
const database = "sparepart_tenant_migration_test";
const sslEnabled = String(process.env.DB_SSL ?? "false").toLowerCase() === "true" || String(host ?? "").toLowerCase().endsWith(".tidbcloud.com");
const sslConfig = process.env.DB_SSL_CA
  ? { ca: process.env.DB_SSL_CA }
  : { rejectUnauthorized: true };

assert.ok(host, "TEST_TIDB_HOST is required.");
assert.ok(user, "TEST_TIDB_USER is required.");
assert.ok(password, "TEST_TIDB_PASSWORD is required.");
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, "TEST_TIDB_PORT must be a valid TCP port.");

async function connectWhenReady() {
  let lastError;
  for (let attempt = 0; attempt < 90; attempt += 1) {
    try {
      const connection = await mysql.createConnection({
        host,
        port,
        user,
        password,
        database,
        connectTimeout: 5000,
        multipleStatements: true,
        // TiDB Cloud Serverless public endpoints require TLS; Node.js uses its trusted root CAs.
        ...(sslEnabled ? { ssl: { minVersion: "TLSv1.2", ...sslConfig } } : {}),
      });
      const [rows] = await connection.query("SELECT DATABASE() AS database_name");
      assert.equal(rows[0]?.database_name, database, "Refusing to run outside the isolated tenant test database.");
      return connection;
    } catch (error) {
      lastError = error;
      if (error?.code === "ERR_ASSERTION") throw error;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
  throw new Error(`Test TiDB did not become ready: ${String(lastError)}`);
}

function orderedSchemaStatements(schema) {
  const tables = [...schema.matchAll(/CREATE TABLE `([^\`]+)` \\(([\\s\\S]*?)\\) ENGINE=InnoDB[^;]*;/g)]
    .map((match) => ({
      name: match[1],
      sql: match[0],
      dependencies: [...match[2].matchAll(/REFERENCES `([^\`]+)`/g)].map((item) => item[1]),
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

const connection = await connectWhenReady();
try {  const schema = await readFile(path.join(root, "database/schema_current.sql"), "utf8");
  const operationsSource = await readFile(
    path.join(root, "server/src/modules/sales-canvas/routes/operations.ts"),
    "utf8",
  );
  const authSource = await readFile(
    path.join(root, "server/src/modules/auth/router.ts"),
    "utf8",
  );
  const adminRoutesSource = await readFile(
    path.join(root, "server/src/modules/sales-canvas/routes/admin.ts"),
    "utf8",
  );
  const stockRouteStart = adminRoutesSource.indexOf("router.get('/distributor/stock'");
  const stockRouteEnd = adminRoutesSource.indexOf("router.post('/distributor/sales-reports'", stockRouteStart);
  assert.ok(stockRouteStart >= 0 && stockRouteEnd > stockRouteStart, "Distributor stock endpoint must be present.");
  const distributorStockRoute = adminRoutesSource.slice(stockRouteStart, stockRouteEnd);
  assert.match(distributorStockRoute, /sm\.tenant_id=sl\.tenant_id[\s\S]*p\.tenant_id=sm\.tenant_id[\s\S]*WHERE sl\.tenant_id=\? AND sl\.distributor_id=\?/);
  assert.doesNotMatch(
    distributorStockRoute,
    /purchase_cost|average_cost|unit_cost|cost_total/i,
    "Distributor stock API must not expose factory cost or HPP fields.",
  );
  const salesHistoryStart = operationsSource.indexOf("router.get('/distributor/sales-history'");
  const salesHistoryEnd = operationsSource.indexOf("router.get('/distributor/payment-history'", salesHistoryStart);
  assert.ok(salesHistoryStart >= 0 && salesHistoryEnd > salesHistoryStart, "Distributor sales history endpoint must be present.");
  assert.doesNotMatch(
    operationsSource.slice(salesHistoryStart, salesHistoryEnd),
    /unit_cost_snapshot|average_cost|purchase_cost|cost_total/i,
    "Distributor sales history API must not expose HPP fields.",
  );
  assert.match(
    authSource,
    /AND \(\?='' OR t\.tenant_code=\?\)/,
    "Login must use tenant code to disambiguate shared identifiers.",
  );
  const returnApprovalQuery = operationsSource.match(
    /const \[ledger\]=await conn\.execute<RowDataPacket\[\]>\(\`([\s\S]*?)\`,\[([\s\S]*?)\]\);if\(!consignmentReturnQtyWithinAvailable/s,
  );
  assert.ok(returnApprovalQuery, "Consignment return approval stock query must remain testable.");
  assert.match(
    returnApprovalQuery[1],
    /JOIN distributor_sales_reports r ON r\.id=i\.report_id AND r\.tenant_id=i\.tenant_id WHERE r\.tenant_id=\?/,
    "Pending sales used for return approval must be tenant-scoped.",
  );
  assert.equal(
    (returnApprovalQuery[1].match(/\?/g) || []).length,
    returnApprovalQuery[2].split(",").length,
    "Consignment return approval SQL placeholders must match its parameter list.",
  );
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
  const [tenantOneLogin] = await connection.execute(
    `SELECT u.id FROM users u JOIN tenants t ON t.id=u.tenant_id
     WHERE (u.username=? OR LOWER(u.email)=? OR u.phone=?)
       AND (?='' OR t.tenant_code=?)`,
    ["ci-shared-user", "ci-shared-user", "ci-shared-user", "UMI-001", "UMI-001"],
  );
  const [tenantTwoLogin] = await connection.execute(
    `SELECT u.id FROM users u JOIN tenants t ON t.id=u.tenant_id
     WHERE (u.username=? OR LOWER(u.email)=? OR u.phone=?)
       AND (?='' OR t.tenant_code=?)`,
    ["ci-shared-user", "ci-shared-user", "ci-shared-user", "CI-002", "CI-002"],
  );
  assert.equal(tenantOneLogin.length, 1, "Tenant code must resolve a shared login identifier to Tenant 1.");
  assert.equal(tenantTwoLogin.length, 1, "Tenant code must resolve a shared login identifier to Tenant 2.");

  const [uniqueIndexes] = await connection.execute(
    "SELECT TABLE_NAME, INDEX_NAME, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS indexed_columns FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0 GROUP BY TABLE_NAME, INDEX_NAME",
  );
  const expectedTenantIndexes = [
    ["products", "uq_products_tenant_sku", "tenant_id,sku"],
    ["stock_locations", "uq_stock_locations_tenant_code", "tenant_id,location_code"],
    ["suppliers", "uq_suppliers_tenant_code", "tenant_id,supplier_code"],
    ["distributors", "uq_distributors_tenant_code", "tenant_id,distributor_code"],
    ["accounts", "uq_accounts_tenant_code", "tenant_id,account_code"],
    ["cash_accounts", "uq_cash_accounts_tenant_code", "tenant_id,account_code"],
    ["purchases", "uq_purchases_tenant_code", "tenant_id,purchase_code"],
    ["retail_sales", "uq_retail_sales_tenant_code", "tenant_id,sale_code"],
    ["journal_entries", "uq_journal_entries_tenant_code", "tenant_id,journal_code"],
    ["expenses", "uq_expenses_tenant_code", "tenant_id,expense_code"],
    ["stock_movements", "uq_stock_movements_tenant_code", "tenant_id,movement_code"],
    ["consignment_deliveries", "uq_consignment_deliveries_tenant_code", "tenant_id,delivery_code"],
    ["distributor_sales_reports", "uq_distributor_sales_reports_tenant_code", "tenant_id,report_code"],
    ["inventory_adjustments", "uq_inventory_adjustment_tenant_code", "tenant_id,adjustment_code"],
    ["inventory_adjustment_items", "uq_inventory_adjustment_items_tenant_product", "tenant_id,adjustment_id,product_id"],
    ["accounting_periods", "uq_accounting_period_tenant_start", "tenant_id,period_start"],
    ["bank_statement_imports", "uq_bank_statement_tenant_file_fingerprint", "tenant_id,file_fingerprint"],
    ["bank_statement_imports", "uq_bank_statement_import_tenant_code", "tenant_id,import_code"],
    ["bank_statement_rows", "uq_bank_statement_tenant_journal_match", "tenant_id,matched_journal_entry_id"],
    ["bank_statement_rows", "uq_bank_statement_tenant_row_fingerprint", "tenant_id,import_id,row_fingerprint"],
    ["bank_statement_rows", "uq_bank_statement_tenant_row_number", "tenant_id,import_id,row_number"],
    ["cash_reconciliation_sessions", "uq_cash_reconciliation_tenant_code", "tenant_id,session_code"],
    ["cash_transactions", "uq_cash_transaction_tenant_code", "tenant_id,transaction_code"],
    ["channel_cost_allocations", "uq_channel_cost_tenant_expense_channel", "tenant_id,expense_id,channel"],
    ["distributor_consignment_return_request_items", "uq_consignment_return_item_tenant", "tenant_id,request_id,product_id,item_condition"],
    ["distributor_consignment_return_requests", "uq_consignment_return_tenant_code", "tenant_id,request_code"],
    ["distributor_payment_submissions", "uq_distributor_payment_tenant_code", "tenant_id,submission_code"],
    ["distributor_sales_report_print_logs", "uq_sales_report_print_tenant_number", "tenant_id,report_id,print_number"],
    ["distributor_sales_returns", "uq_distributor_sales_return_tenant_code", "tenant_id,return_code"],
    ["distributor_shortage_claims", "uq_shortage_claim_tenant_code", "tenant_id,claim_code"],
    ["opening_balance_batches", "uq_opening_balance_batch_tenant_code", "tenant_id,batch_code"],
    ["opening_balance_batches", "uq_opening_balance_tenant_cash_account", "tenant_id,cash_account_id"],
    ["opening_balance_batches", "uq_opening_balance_tenant_journal", "tenant_id,journal_entry_id"],
    ["opening_balance_batches", "uq_opening_balance_tenant_ledger_account", "tenant_id,ledger_account_id"],
    ["opening_balances", "uq_opening_balance_tenant_batch_account", "tenant_id,batch_id,account_id"],
    ["purchase_returns", "uq_purchase_return_tenant_code", "tenant_id,return_code"],
    ["retail_sale_returns", "uq_retail_sale_return_tenant_code", "tenant_id,return_code"],
    ["supplier_credit_notes", "uq_supplier_credit_tenant_code", "tenant_id,credit_code"],
    ["supplier_credit_notes", "uq_supplier_credit_tenant_return", "tenant_id,purchase_return_id"],
    ["supplier_credit_settlements", "uq_supplier_credit_settlement_tenant_code", "tenant_id,settlement_code"],
    ["supplier_credit_settlements", "uq_supplier_credit_settlement_tenant_journal", "tenant_id,journal_entry_id"],
    ["supplier_payments", "uq_supplier_payments_tenant_code", "tenant_id,payment_code"],
    ["users", "uq_users_tenant_username", "tenant_id,username"],
  ];
  for (const [table, index, columns] of expectedTenantIndexes) {
    assert.ok(
      uniqueIndexes.some((row) =>
        row.TABLE_NAME === table &&
        row.INDEX_NAME === index &&
        row.indexed_columns === columns,
      ),
      `Tenant-scoped unique index ${table}.${index} (${columns}) is missing.`,
    );
  }

  const legacyGlobalIndexes = [
    ["products", "sku"],
    ["stock_locations", "location_code"],
    ["suppliers", "supplier_code"],
    ["distributors", "distributor_code"],
    ["accounts", "uq_accounts_code"],
    ["cash_accounts", "uq_cash_account_code"],
    ["purchases", "purchase_code"],
    ["retail_sales", "uq_retail_sale_code"],
    ["journal_entries", "uq_journal_code"],
    ["expenses", "expense_code"],
    ["stock_movements", "movement_code"],
    ["consignment_deliveries", "uq_consignment_delivery_code"],
    ["distributor_sales_reports", "uq_distributor_report_code"],
    ["inventory_adjustments", "uq_inventory_adjustment_code"],
    ["inventory_adjustment_items", "uq_inventory_adjustment_product"],
    ["accounting_periods", "uq_accounting_period_start"],
    ["bank_statement_imports", "uq_bank_statement_file_fingerprint"],
    ["bank_statement_imports", "uq_bank_statement_import_code"],
    ["bank_statement_rows", "uq_bank_statement_journal_match"],
    ["bank_statement_rows", "uq_bank_statement_row_fingerprint"],
    ["bank_statement_rows", "uq_bank_statement_row_number"],
    ["cash_reconciliation_sessions", "uq_cash_reconciliation_code"],
    ["cash_transactions", "uq_cash_transaction_code"],
    ["channel_cost_allocations", "uq_channel_cost_expense_channel"],
    ["distributor_consignment_return_request_items", "uq_consignment_return_request_item"],
    ["distributor_consignment_return_requests", "uq_consignment_return_request_code"],
    ["distributor_payment_submissions", "uq_distributor_payment_code"],
    ["distributor_sales_report_print_logs", "uq_sales_report_print_number"],
    ["distributor_sales_returns", "uq_distributor_sales_return_code"],
    ["distributor_shortage_claims", "uq_shortage_claim_code"],
    ["opening_balance_batches", "uq_opening_balance_batch_code"],
    ["opening_balance_batches", "uq_opening_balance_cash_account"],
    ["opening_balance_batches", "uq_opening_balance_journal"],
    ["opening_balance_batches", "uq_opening_balance_ledger_account"],
    ["opening_balances", "uq_opening_balance_batch_account"],
    ["purchase_returns", "uq_purchase_return_code"],
    ["retail_sale_returns", "uq_retail_sale_return_code"],
    ["supplier_credit_notes", "uq_supplier_credit_code"],
    ["supplier_credit_notes", "uq_supplier_credit_return"],
    ["supplier_credit_settlements", "uq_supplier_credit_settlement_code"],
    ["supplier_credit_settlements", "uq_supplier_credit_settlement_journal"],
    ["supplier_payments", "payment_code"],
    ["users", "uq_users_username"],
  ];
  for (const [table, index] of legacyGlobalIndexes) {
    assert.ok(
      !uniqueIndexes.some((row) => row.TABLE_NAME === table && row.INDEX_NAME === index),
      `Legacy global unique index ${table}.${index} remains.`,
    );
  }

  const [settings] = await connection.execute(
    "SELECT COUNT(*) AS found FROM tenant_audit_rule_settings WHERE tenant_id=1",
  );
  assert.equal(Number(settings[0].found), 1, "Migration 032 must provision Tenant 1 audit settings.");

  console.log("PASS: 48 Phase 2 tables have tenant_id.");
  console.log("PASS: identical product SKU and username can exist across tenants, while tenant code resolves the correct login.");
  console.log("PASS: all 43 tenant-scoped unique indexes exist; obsolete global unique indexes are absent.");
  console.log("PASS: tenant audit settings were provisioned for the existing tenant.");
} finally {
  await connection.end();
}
