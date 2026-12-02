-- 033_tenant_scoped_business_code_indexes.sql
-- REVIEW ONLY. Apply only after 031_tenant_domain_isolation.sql has been
-- reviewed, applied, and verified on the target database.
-- Existing tenant_id values are preserved; this migration does not move data.
--
-- Before applying, run the duplicate preflight queries documented in
-- docs/MIGRATION_GOVERNANCE.md. Do not drop the legacy unique keys until all
-- replacement indexes can be created successfully.

-- Master data
CREATE UNIQUE INDEX IF NOT EXISTS uq_products_tenant_sku ON products (tenant_id, sku);
ALTER TABLE products DROP INDEX IF EXISTS sku;

CREATE UNIQUE INDEX IF NOT EXISTS uq_stock_locations_tenant_code ON stock_locations (tenant_id, location_code);
ALTER TABLE stock_locations DROP INDEX IF EXISTS location_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_suppliers_tenant_code ON suppliers (tenant_id, supplier_code);
ALTER TABLE suppliers DROP INDEX IF EXISTS supplier_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_distributors_tenant_code ON distributors (tenant_id, distributor_code);
ALTER TABLE distributors DROP INDEX IF EXISTS distributor_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_accounts_tenant_code ON accounts (tenant_id, account_code);
ALTER TABLE accounts DROP INDEX IF EXISTS uq_accounts_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_cash_accounts_tenant_code ON cash_accounts (tenant_id, account_code);
ALTER TABLE cash_accounts DROP INDEX IF EXISTS uq_cash_account_code;

-- Transaction codes
CREATE UNIQUE INDEX IF NOT EXISTS uq_purchases_tenant_code ON purchases (tenant_id, purchase_code);
ALTER TABLE purchases DROP INDEX IF EXISTS purchase_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_retail_sales_tenant_code ON retail_sales (tenant_id, sale_code);
ALTER TABLE retail_sales DROP INDEX IF EXISTS uq_retail_sale_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_journal_entries_tenant_code ON journal_entries (tenant_id, journal_code);
ALTER TABLE journal_entries DROP INDEX IF EXISTS uq_journal_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_expenses_tenant_code ON expenses (tenant_id, expense_code);
ALTER TABLE expenses DROP INDEX IF EXISTS expense_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_stock_movements_tenant_code ON stock_movements (tenant_id, movement_code);
ALTER TABLE stock_movements DROP INDEX IF EXISTS movement_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_consignment_deliveries_tenant_code ON consignment_deliveries (tenant_id, delivery_code);
ALTER TABLE consignment_deliveries DROP INDEX IF EXISTS uq_consignment_delivery_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_distributor_sales_reports_tenant_code ON distributor_sales_reports (tenant_id, report_code);
ALTER TABLE distributor_sales_reports DROP INDEX IF EXISTS uq_distributor_report_code;

-- Migration 031 creates this table if absent. If it already existed, 031
-- removes the old global key but does not guarantee the replacement exists.
CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_adjustment_tenant_code ON inventory_adjustments (tenant_id, adjustment_code);
ALTER TABLE inventory_adjustments DROP INDEX IF EXISTS uq_inventory_adjustment_code;
