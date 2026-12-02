-- 031_tenant_domain_isolation.sql
-- Additive Phase 2 schema. REVIEW ONLY: do not execute automatically or in CI.
-- TiDB Cloud supports ADD COLUMN and ADD non-unique INDEX IF NOT EXISTS; use CREATE UNIQUE INDEX IF NOT EXISTS for unique keys.
-- Existing rows remain Tenant #1 through DEFAULT 1. No data is moved or deleted.

-- Master & inventory
CREATE TABLE IF NOT EXISTS inventory_adjustments (
  id BIGINT NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT NOT NULL DEFAULT 1,
  adjustment_code VARCHAR(60) NOT NULL,
  adjustment_type VARCHAR(20) NOT NULL,
  adjustment_date DATE NOT NULL,
  location_id BIGINT NOT NULL,
  damaged_location_id BIGINT NULL,
  reason VARCHAR(1000) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
  created_by_user_id BIGINT NULL,
  approved_by_user_id BIGINT NULL,
  posted_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_inventory_adjustment_tenant_code (tenant_id, adjustment_code),
  KEY idx_inventory_adjustment_tenant_date (tenant_id, adjustment_date, status),
  KEY idx_inventory_adjustment_tenant_location (tenant_id, location_id)
) ENGINE=InnoDB;

-- The legacy migration 008 may be absent or only partially reflected in the
-- production schema. Ensure the child table exists before altering/indexing it.
CREATE TABLE IF NOT EXISTS inventory_adjustment_items (
  id BIGINT NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT NOT NULL DEFAULT 1,
  adjustment_id BIGINT NOT NULL,
  product_id BIGINT NOT NULL,
  system_qty DECIMAL(15,3) NOT NULL DEFAULT 0,
  counted_qty DECIMAL(15,3) NULL,
  quantity DECIMAL(15,3) NOT NULL,
  unit_cost DECIMAL(15,2) NOT NULL DEFAULT 0,
  line_total DECIMAL(18,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_inventory_adjustment_items_tenant_product (tenant_id, adjustment_id, product_id),
  KEY idx_inventory_adjustment_item_product (tenant_id, product_id),
  KEY idx_inventory_adjustment_items_tenant_id (tenant_id)
) ENGINE=InnoDB;

ALTER TABLE inventory_adjustments ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE inventory_adjustments ADD INDEX IF NOT EXISTS idx_inventory_adjustments_tenant_id (tenant_id);
ALTER TABLE inventory_adjustments DROP INDEX IF EXISTS uq_inventory_adjustment_code;
ALTER TABLE inventory_adjustment_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_adjustment_items_tenant_product ON inventory_adjustment_items (tenant_id, adjustment_id, product_id);
ALTER TABLE inventory_adjustment_items DROP INDEX IF EXISTS uq_inventory_adjustment_product;
ALTER TABLE products ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributors ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE stock_locations ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE product_price_history ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;

-- Purchasing & returns
ALTER TABLE purchase_return_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE supplier_payment_allocations ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE supplier_credit_settlements ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE purchase_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE purchase_returns ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE supplier_payments ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE supplier_credit_notes ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;

-- Retail, consignment & Sales Canvas
ALTER TABLE retail_sale_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE retail_sale_return_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE consignment_delivery_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_sales_report_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_sales_return_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_payment_allocations ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_shortage_claim_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_consignment_return_request_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE retail_sale_print_logs ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE consignment_delivery_print_logs ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_sales_report_print_logs ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE retail_sales ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE retail_sale_returns ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE consignment_deliveries ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_sales_reports ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_sales_returns ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_payment_submissions ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_consignment_return_requests ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_shortage_claims ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;

-- Accounting & cash
ALTER TABLE cash_transactions ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE cash_reconciliation_sessions ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE bank_statement_imports ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE bank_statement_rows ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE channel_cost_allocations ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE cash_accounts ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE journal_lines ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE opening_balances ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE opening_balance_batches ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE accounting_periods ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;

-- Tenant-leading indexes keep tenant-scoped lookups selective.
ALTER TABLE inventory_adjustment_items ADD INDEX IF NOT EXISTS idx_inventory_adjustment_items_tenant_id (tenant_id);
ALTER TABLE products ADD INDEX IF NOT EXISTS idx_products_tenant_id (tenant_id);
ALTER TABLE suppliers ADD INDEX IF NOT EXISTS idx_suppliers_tenant_id (tenant_id);
ALTER TABLE distributors ADD INDEX IF NOT EXISTS idx_distributors_tenant_id (tenant_id);
ALTER TABLE stock_locations ADD INDEX IF NOT EXISTS idx_stock_locations_tenant_id (tenant_id);
ALTER TABLE stock_movements ADD INDEX IF NOT EXISTS idx_stock_movements_tenant_id (tenant_id);
ALTER TABLE product_price_history ADD INDEX IF NOT EXISTS idx_product_price_history_tenant_id (tenant_id);
ALTER TABLE purchases ADD INDEX IF NOT EXISTS idx_purchases_tenant_id (tenant_id);
ALTER TABLE purchase_items ADD INDEX IF NOT EXISTS idx_purchase_items_tenant_id (tenant_id);
ALTER TABLE purchase_returns ADD INDEX IF NOT EXISTS idx_purchase_returns_tenant_id (tenant_id);
ALTER TABLE supplier_payments ADD INDEX IF NOT EXISTS idx_supplier_payments_tenant_id (tenant_id);
ALTER TABLE purchase_return_items ADD INDEX IF NOT EXISTS idx_purchase_return_items_tenant_id (tenant_id);
ALTER TABLE supplier_payment_allocations ADD INDEX IF NOT EXISTS idx_supplier_payment_allocations_tenant_id (tenant_id);
ALTER TABLE supplier_credit_settlements ADD INDEX IF NOT EXISTS idx_supplier_credit_settlements_tenant_id (tenant_id);
ALTER TABLE supplier_credit_notes ADD INDEX IF NOT EXISTS idx_supplier_credit_notes_tenant_id (tenant_id);
ALTER TABLE retail_sales ADD INDEX IF NOT EXISTS idx_retail_sales_tenant_id (tenant_id);
ALTER TABLE retail_sale_returns ADD INDEX IF NOT EXISTS idx_retail_sale_returns_tenant_id (tenant_id);
ALTER TABLE consignment_deliveries ADD INDEX IF NOT EXISTS idx_consignment_deliveries_tenant_id (tenant_id);
ALTER TABLE distributor_sales_reports ADD INDEX IF NOT EXISTS idx_distributor_sales_reports_tenant_id (tenant_id);
ALTER TABLE distributor_sales_returns ADD INDEX IF NOT EXISTS idx_distributor_sales_returns_tenant_id (tenant_id);
ALTER TABLE distributor_payment_submissions ADD INDEX IF NOT EXISTS idx_distributor_payment_submissions_tenant_id (tenant_id);
ALTER TABLE distributor_consignment_return_requests ADD INDEX IF NOT EXISTS idx_distributor_consignment_return_requests_tenant_id (tenant_id);
ALTER TABLE distributor_shortage_claims ADD INDEX IF NOT EXISTS idx_distributor_shortage_claims_tenant_id (tenant_id);
ALTER TABLE retail_sale_items ADD INDEX IF NOT EXISTS idx_retail_sale_items_tenant_id (tenant_id);
ALTER TABLE retail_sale_return_items ADD INDEX IF NOT EXISTS idx_retail_sale_return_items_tenant_id (tenant_id);
ALTER TABLE consignment_delivery_items ADD INDEX IF NOT EXISTS idx_consignment_delivery_items_tenant_id (tenant_id);
ALTER TABLE distributor_sales_report_items ADD INDEX IF NOT EXISTS idx_distributor_sales_report_items_tenant_id (tenant_id);
ALTER TABLE distributor_sales_return_items ADD INDEX IF NOT EXISTS idx_distributor_sales_return_items_tenant_id (tenant_id);
ALTER TABLE distributor_payment_allocations ADD INDEX IF NOT EXISTS idx_distributor_payment_allocations_tenant_id (tenant_id);
ALTER TABLE distributor_shortage_claim_items ADD INDEX IF NOT EXISTS idx_distributor_shortage_claim_items_tenant_id (tenant_id);
ALTER TABLE distributor_consignment_return_request_items ADD INDEX IF NOT EXISTS idx_consignment_return_request_items_tenant_id (tenant_id);
ALTER TABLE retail_sale_print_logs ADD INDEX IF NOT EXISTS idx_retail_sale_print_logs_tenant_id (tenant_id);
ALTER TABLE consignment_delivery_print_logs ADD INDEX IF NOT EXISTS idx_consignment_delivery_print_logs_tenant_id (tenant_id);
ALTER TABLE distributor_sales_report_print_logs ADD INDEX IF NOT EXISTS idx_distributor_sales_report_print_logs_tenant_id (tenant_id);
ALTER TABLE accounts ADD INDEX IF NOT EXISTS idx_accounts_tenant_id (tenant_id);
ALTER TABLE cash_accounts ADD INDEX IF NOT EXISTS idx_cash_accounts_tenant_id (tenant_id);
ALTER TABLE journal_entries ADD INDEX IF NOT EXISTS idx_journal_entries_tenant_id (tenant_id);
ALTER TABLE journal_lines ADD INDEX IF NOT EXISTS idx_journal_lines_tenant_id (tenant_id);
ALTER TABLE expenses ADD INDEX IF NOT EXISTS idx_expenses_tenant_id (tenant_id);
ALTER TABLE opening_balances ADD INDEX IF NOT EXISTS idx_opening_balances_tenant_id (tenant_id);
ALTER TABLE opening_balance_batches ADD INDEX IF NOT EXISTS idx_opening_balance_batches_tenant_id (tenant_id);
ALTER TABLE accounting_periods ADD INDEX IF NOT EXISTS idx_accounting_periods_tenant_id (tenant_id);
ALTER TABLE cash_transactions ADD INDEX IF NOT EXISTS idx_cash_transactions_tenant_id (tenant_id);
ALTER TABLE cash_reconciliation_sessions ADD INDEX IF NOT EXISTS idx_cash_reconciliation_sessions_tenant_id (tenant_id);
ALTER TABLE bank_statement_imports ADD INDEX IF NOT EXISTS idx_bank_statement_imports_tenant_id (tenant_id);
ALTER TABLE bank_statement_rows ADD INDEX IF NOT EXISTS idx_bank_statement_rows_tenant_id (tenant_id);
ALTER TABLE channel_cost_allocations ADD INDEX IF NOT EXISTS idx_channel_cost_allocations_tenant_id (tenant_id);

-- Replace the known single-column business-code unique keys with per-tenant keys.
-- DROP IF EXISTS makes this section re-runnable; confirm actual legacy index names
-- against SHOW INDEX before execution in any environment.
CREATE UNIQUE INDEX IF NOT EXISTS uq_products_tenant_sku ON products (tenant_id, sku);
ALTER TABLE products DROP INDEX IF EXISTS sku;
CREATE UNIQUE INDEX IF NOT EXISTS uq_suppliers_tenant_code ON suppliers (tenant_id, supplier_code);
ALTER TABLE suppliers DROP INDEX IF EXISTS supplier_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_distributors_tenant_code ON distributors (tenant_id, distributor_code);
ALTER TABLE distributors DROP INDEX IF EXISTS distributor_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_accounts_tenant_code ON accounts (tenant_id, account_code);
ALTER TABLE accounts DROP INDEX IF EXISTS uq_accounts_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_cash_accounts_tenant_code ON cash_accounts (tenant_id, account_code);
ALTER TABLE cash_accounts DROP INDEX IF EXISTS uq_cash_account_code;

-- inventory_adjustments is created above because it is absent from the production snapshot.
-- Child tables must be populated and written with the authenticated tenant_id
-- in the same transaction as their parent. This migration intentionally does
-- not create cross-tenant foreign keys or rewrite historical identifiers.
