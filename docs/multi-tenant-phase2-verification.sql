-- Multi-Tenant Phase 2 verification (READ ONLY)
-- Run only after Owner-approved executions of migrations 031 and 032.
-- These statements do not modify data or schema.

-- 1) Confirm all 27 business-domain tables contain tenant_id.
SELECT TABLE_NAME, COUNT(*) AS tenant_id_column_count
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND COLUMN_NAME = 'tenant_id'
  AND TABLE_NAME IN (
    'products','suppliers','distributors','stock_locations','stock_movements','product_price_history',
    'purchases','purchase_items','purchase_returns','supplier_payments','supplier_credit_notes',
    'retail_sales','retail_sale_returns','consignment_deliveries','distributor_sales_reports',
    'distributor_sales_returns','distributor_payment_submissions',
    'distributor_consignment_return_requests','distributor_shortage_claims',
    'accounts','cash_accounts','journal_entries','journal_lines','expenses',
    'opening_balances','opening_balance_batches','accounting_periods'
  )
GROUP BY TABLE_NAME
ORDER BY TABLE_NAME;

-- 2) Check legacy rows remain assigned to Tenant #1 (expected before onboarding tenant 2).
SELECT 'products' table_name, tenant_id, COUNT(*) row_count FROM products GROUP BY tenant_id
UNION ALL SELECT 'suppliers', tenant_id, COUNT(*) FROM suppliers GROUP BY tenant_id
UNION ALL SELECT 'distributors', tenant_id, COUNT(*) FROM distributors GROUP BY tenant_id
UNION ALL SELECT 'stock_movements', tenant_id, COUNT(*) FROM stock_movements GROUP BY tenant_id
UNION ALL SELECT 'purchases', tenant_id, COUNT(*) FROM purchases GROUP BY tenant_id
UNION ALL SELECT 'journal_entries', tenant_id, COUNT(*) FROM journal_entries GROUP BY tenant_id
ORDER BY table_name, tenant_id;

-- 3) Inspect all unique indexes on business-code columns. Each should include tenant_id.
SELECT TABLE_NAME, INDEX_NAME, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS indexed_columns
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE() AND NON_UNIQUE = 0
  AND ((TABLE_NAME='products' AND COLUMN_NAME='sku')
    OR (TABLE_NAME='suppliers' AND COLUMN_NAME='supplier_code')
    OR (TABLE_NAME='distributors' AND COLUMN_NAME='distributor_code')
    OR (TABLE_NAME='accounts' AND COLUMN_NAME='account_code')
    OR (TABLE_NAME='cash_accounts' AND COLUMN_NAME='account_code'))
GROUP BY TABLE_NAME, INDEX_NAME
ORDER BY TABLE_NAME, INDEX_NAME;

-- 4) Detect orphaned tenant references across the scoped tables.
SELECT t.id, t.tenant_code
FROM tenants t
LEFT JOIN users u ON u.tenant_id=t.id
GROUP BY t.id, t.tenant_code
ORDER BY t.id;

-- 5) Tenant #1 accounting invariants: account codes and account types.
SELECT tenant_id, account_code, account_name, account_type, is_active
FROM accounts
WHERE tenant_id=1 AND account_code IN ('1210','3900')
ORDER BY account_code;

-- 6) Ensure Tenant #1 has no rows accidentally assigned to an unknown tenant.
SELECT COUNT(*) AS unknown_tenant_products
FROM products p LEFT JOIN tenants t ON t.id=p.tenant_id WHERE t.id IS NULL;
SELECT COUNT(*) AS unknown_tenant_journals
FROM journal_entries j LEFT JOIN tenants t ON t.id=j.tenant_id WHERE t.id IS NULL;

-- 7) Confirm expected tenant identity mapping for existing users.
SELECT u.id, u.username, u.role, u.tenant_id, t.tenant_code, t.business_name
FROM users u JOIN tenants t ON t.id=u.tenant_id
ORDER BY u.tenant_id, u.id;


-- 8) Confirm tenant audit settings are isolated and provisioned once per tenant (migration 032).
SELECT TABLE_NAME, COLUMN_NAME
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'tenant_audit_rule_settings'
  AND COLUMN_NAME = 'tenant_id';

SELECT t.id AS tenant_id, COUNT(ars.tenant_id) AS audit_rule_rows
FROM tenants t
LEFT JOIN tenant_audit_rule_settings ars ON ars.tenant_id = t.id
GROUP BY t.id
HAVING COUNT(ars.tenant_id) <> 1
ORDER BY t.id;

SELECT INDEX_NAME, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS indexed_columns
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'tenant_audit_rule_settings'
  AND NON_UNIQUE = 0
GROUP BY INDEX_NAME
ORDER BY INDEX_NAME;

-- NOTE: Schema presence is not proof of application isolation. Before enabling
-- tenant onboarding, review every query in inventory, purchasing, accounting,
-- and sales-canvas for tenant predicates on reads, joins, inserts and writes.
