-- 031_multi_tenant_wave2_columns.sql
-- Wave 2 tenant columns and lookup indexes for the 48 operational tables.
-- Production TiDB has already received this wave manually; this file synchronizes
-- the repository migration history with the reported production schema.
-- Re-runnable on TiDB versions supporting ADD COLUMN/INDEX IF NOT EXISTS.
-- Existing rows remain assigned to tenant_id=1.
--
-- IMPORTANT:
-- This migration only adds tenant_id columns and indexes. It does NOT provide
-- tenant isolation by itself. Do not create/activate tenant_id > 1 until every
-- application query is explicitly tenant-scoped and composite unique keys are
-- migrated in a later wave.

ALTER TABLE accounting_periods ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE accounting_periods ADD INDEX IF NOT EXISTS idx_accounting_periods_tenant_id (tenant_id);

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE accounts ADD INDEX IF NOT EXISTS idx_accounts_tenant_id (tenant_id);

ALTER TABLE bank_statement_imports ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE bank_statement_imports ADD INDEX IF NOT EXISTS idx_bank_statement_imports_tenant_id (tenant_id);

ALTER TABLE bank_statement_rows ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE bank_statement_rows ADD INDEX IF NOT EXISTS idx_bank_statement_rows_tenant_id (tenant_id);

ALTER TABLE cash_accounts ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE cash_accounts ADD INDEX IF NOT EXISTS idx_cash_accounts_tenant_id (tenant_id);

ALTER TABLE cash_reconciliation_sessions ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE cash_reconciliation_sessions ADD INDEX IF NOT EXISTS idx_cash_reconciliation_sessions_tenant_id (tenant_id);

ALTER TABLE cash_transactions ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE cash_transactions ADD INDEX IF NOT EXISTS idx_cash_transactions_tenant_id (tenant_id);

ALTER TABLE channel_cost_allocations ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE channel_cost_allocations ADD INDEX IF NOT EXISTS idx_channel_cost_allocations_tenant_id (tenant_id);

ALTER TABLE consignment_deliveries ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE consignment_deliveries ADD INDEX IF NOT EXISTS idx_consignment_deliveries_tenant_id (tenant_id);

ALTER TABLE consignment_delivery_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE consignment_delivery_items ADD INDEX IF NOT EXISTS idx_consignment_delivery_items_tenant_id (tenant_id);

ALTER TABLE consignment_delivery_print_logs ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE consignment_delivery_print_logs ADD INDEX IF NOT EXISTS idx_consignment_delivery_print_logs_tenant_id (tenant_id);

ALTER TABLE distributor_consignment_return_request_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_consignment_return_request_items ADD INDEX IF NOT EXISTS idx_distributor_consignment_return_request_items_tenant_id (tenant_id);

ALTER TABLE distributor_consignment_return_requests ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_consignment_return_requests ADD INDEX IF NOT EXISTS idx_distributor_consignment_return_requests_tenant_id (tenant_id);

ALTER TABLE distributor_payment_allocations ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_payment_allocations ADD INDEX IF NOT EXISTS idx_distributor_payment_allocations_tenant_id (tenant_id);

ALTER TABLE distributor_payment_submissions ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_payment_submissions ADD INDEX IF NOT EXISTS idx_distributor_payment_submissions_tenant_id (tenant_id);

ALTER TABLE distributor_sales_report_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_sales_report_items ADD INDEX IF NOT EXISTS idx_distributor_sales_report_items_tenant_id (tenant_id);

ALTER TABLE distributor_sales_report_print_logs ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_sales_report_print_logs ADD INDEX IF NOT EXISTS idx_distributor_sales_report_print_logs_tenant_id (tenant_id);

ALTER TABLE distributor_sales_reports ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_sales_reports ADD INDEX IF NOT EXISTS idx_distributor_sales_reports_tenant_id (tenant_id);

ALTER TABLE distributor_sales_return_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_sales_return_items ADD INDEX IF NOT EXISTS idx_distributor_sales_return_items_tenant_id (tenant_id);

ALTER TABLE distributor_sales_returns ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_sales_returns ADD INDEX IF NOT EXISTS idx_distributor_sales_returns_tenant_id (tenant_id);

ALTER TABLE distributor_shortage_claim_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_shortage_claim_items ADD INDEX IF NOT EXISTS idx_distributor_shortage_claim_items_tenant_id (tenant_id);

ALTER TABLE distributor_shortage_claims ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributor_shortage_claims ADD INDEX IF NOT EXISTS idx_distributor_shortage_claims_tenant_id (tenant_id);

ALTER TABLE distributors ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE distributors ADD INDEX IF NOT EXISTS idx_distributors_tenant_id (tenant_id);

ALTER TABLE expenses ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE expenses ADD INDEX IF NOT EXISTS idx_expenses_tenant_id (tenant_id);

ALTER TABLE inventory_adjustment_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE inventory_adjustment_items ADD INDEX IF NOT EXISTS idx_inventory_adjustment_items_tenant_id (tenant_id);

ALTER TABLE inventory_adjustments ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE inventory_adjustments ADD INDEX IF NOT EXISTS idx_inventory_adjustments_tenant_id (tenant_id);

ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE journal_entries ADD INDEX IF NOT EXISTS idx_journal_entries_tenant_id (tenant_id);

ALTER TABLE journal_lines ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE journal_lines ADD INDEX IF NOT EXISTS idx_journal_lines_tenant_id (tenant_id);

ALTER TABLE opening_balance_batches ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE opening_balance_batches ADD INDEX IF NOT EXISTS idx_opening_balance_batches_tenant_id (tenant_id);

ALTER TABLE opening_balances ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE opening_balances ADD INDEX IF NOT EXISTS idx_opening_balances_tenant_id (tenant_id);

ALTER TABLE product_price_history ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE product_price_history ADD INDEX IF NOT EXISTS idx_product_price_history_tenant_id (tenant_id);

ALTER TABLE products ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE products ADD INDEX IF NOT EXISTS idx_products_tenant_id (tenant_id);

ALTER TABLE purchase_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE purchase_items ADD INDEX IF NOT EXISTS idx_purchase_items_tenant_id (tenant_id);

ALTER TABLE purchase_return_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE purchase_return_items ADD INDEX IF NOT EXISTS idx_purchase_return_items_tenant_id (tenant_id);

ALTER TABLE purchase_returns ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE purchase_returns ADD INDEX IF NOT EXISTS idx_purchase_returns_tenant_id (tenant_id);

ALTER TABLE purchases ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE purchases ADD INDEX IF NOT EXISTS idx_purchases_tenant_id (tenant_id);

ALTER TABLE retail_sale_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE retail_sale_items ADD INDEX IF NOT EXISTS idx_retail_sale_items_tenant_id (tenant_id);

ALTER TABLE retail_sale_print_logs ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE retail_sale_print_logs ADD INDEX IF NOT EXISTS idx_retail_sale_print_logs_tenant_id (tenant_id);

ALTER TABLE retail_sale_return_items ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE retail_sale_return_items ADD INDEX IF NOT EXISTS idx_retail_sale_return_items_tenant_id (tenant_id);

ALTER TABLE retail_sale_returns ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE retail_sale_returns ADD INDEX IF NOT EXISTS idx_retail_sale_returns_tenant_id (tenant_id);

ALTER TABLE retail_sales ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE retail_sales ADD INDEX IF NOT EXISTS idx_retail_sales_tenant_id (tenant_id);

ALTER TABLE stock_locations ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE stock_locations ADD INDEX IF NOT EXISTS idx_stock_locations_tenant_id (tenant_id);

ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE stock_movements ADD INDEX IF NOT EXISTS idx_stock_movements_tenant_id (tenant_id);

ALTER TABLE supplier_credit_notes ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE supplier_credit_notes ADD INDEX IF NOT EXISTS idx_supplier_credit_notes_tenant_id (tenant_id);

ALTER TABLE supplier_credit_settlements ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE supplier_credit_settlements ADD INDEX IF NOT EXISTS idx_supplier_credit_settlements_tenant_id (tenant_id);

ALTER TABLE supplier_payment_allocations ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE supplier_payment_allocations ADD INDEX IF NOT EXISTS idx_supplier_payment_allocations_tenant_id (tenant_id);

ALTER TABLE supplier_payments ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE supplier_payments ADD INDEX IF NOT EXISTS idx_supplier_payments_tenant_id (tenant_id);

ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1;
ALTER TABLE suppliers ADD INDEX IF NOT EXISTS idx_suppliers_tenant_id (tenant_id);
