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

-- Remaining tenant-owned business codes and scoped uniqueness constraints.
CREATE UNIQUE INDEX IF NOT EXISTS uq_accounting_period_tenant_start ON accounting_periods (tenant_id, period_start);
ALTER TABLE accounting_periods DROP INDEX IF EXISTS uq_accounting_period_start;

CREATE UNIQUE INDEX IF NOT EXISTS uq_bank_statement_tenant_file_fingerprint ON bank_statement_imports (tenant_id, file_fingerprint);
ALTER TABLE bank_statement_imports DROP INDEX IF EXISTS uq_bank_statement_file_fingerprint;
CREATE UNIQUE INDEX IF NOT EXISTS uq_bank_statement_import_tenant_code ON bank_statement_imports (tenant_id, import_code);
ALTER TABLE bank_statement_imports DROP INDEX IF EXISTS uq_bank_statement_import_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_bank_statement_tenant_journal_match ON bank_statement_rows (tenant_id, matched_journal_entry_id);
ALTER TABLE bank_statement_rows DROP INDEX IF EXISTS uq_bank_statement_journal_match;
CREATE UNIQUE INDEX IF NOT EXISTS uq_bank_statement_tenant_row_fingerprint ON bank_statement_rows (tenant_id, import_id, row_fingerprint);
ALTER TABLE bank_statement_rows DROP INDEX IF EXISTS uq_bank_statement_row_fingerprint;
CREATE UNIQUE INDEX IF NOT EXISTS uq_bank_statement_tenant_row_number ON bank_statement_rows (tenant_id, import_id, `row_number`);
-- `row_number` is quoted for TiDB parser compatibility.
ALTER TABLE bank_statement_rows DROP INDEX IF EXISTS uq_bank_statement_row_number;

CREATE UNIQUE INDEX IF NOT EXISTS uq_cash_reconciliation_tenant_code ON cash_reconciliation_sessions (tenant_id, session_code);
ALTER TABLE cash_reconciliation_sessions DROP INDEX IF EXISTS uq_cash_reconciliation_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_cash_transaction_tenant_code ON cash_transactions (tenant_id, transaction_code);
ALTER TABLE cash_transactions DROP INDEX IF EXISTS uq_cash_transaction_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_channel_cost_tenant_expense_channel ON channel_cost_allocations (tenant_id, expense_id, channel);
ALTER TABLE channel_cost_allocations DROP INDEX IF EXISTS uq_channel_cost_expense_channel;

CREATE UNIQUE INDEX IF NOT EXISTS uq_consignment_return_item_tenant ON distributor_consignment_return_request_items (tenant_id, request_id, product_id, item_condition);
ALTER TABLE distributor_consignment_return_request_items DROP INDEX IF EXISTS uq_consignment_return_request_item;
CREATE UNIQUE INDEX IF NOT EXISTS uq_consignment_return_tenant_code ON distributor_consignment_return_requests (tenant_id, request_code);
ALTER TABLE distributor_consignment_return_requests DROP INDEX IF EXISTS uq_consignment_return_request_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_distributor_payment_tenant_code ON distributor_payment_submissions (tenant_id, submission_code);
ALTER TABLE distributor_payment_submissions DROP INDEX IF EXISTS uq_distributor_payment_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_sales_report_print_tenant_number ON distributor_sales_report_print_logs (tenant_id, report_id, print_number);
ALTER TABLE distributor_sales_report_print_logs DROP INDEX IF EXISTS uq_sales_report_print_number;
CREATE UNIQUE INDEX IF NOT EXISTS uq_distributor_sales_return_tenant_code ON distributor_sales_returns (tenant_id, return_code);
ALTER TABLE distributor_sales_returns DROP INDEX IF EXISTS uq_distributor_sales_return_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_shortage_claim_tenant_code ON distributor_shortage_claims (tenant_id, claim_code);
ALTER TABLE distributor_shortage_claims DROP INDEX IF EXISTS uq_shortage_claim_code;

CREATE UNIQUE INDEX IF NOT EXISTS uq_opening_balance_batch_tenant_code ON opening_balance_batches (tenant_id, batch_code);
ALTER TABLE opening_balance_batches DROP INDEX IF EXISTS uq_opening_balance_batch_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_opening_balance_tenant_cash_account ON opening_balance_batches (tenant_id, cash_account_id);
ALTER TABLE opening_balance_batches DROP INDEX IF EXISTS uq_opening_balance_cash_account;
CREATE UNIQUE INDEX IF NOT EXISTS uq_opening_balance_tenant_journal ON opening_balance_batches (tenant_id, journal_entry_id);
ALTER TABLE opening_balance_batches DROP INDEX IF EXISTS uq_opening_balance_journal;
CREATE UNIQUE INDEX IF NOT EXISTS uq_opening_balance_tenant_ledger_account ON opening_balance_batches (tenant_id, ledger_account_id);
ALTER TABLE opening_balance_batches DROP INDEX IF EXISTS uq_opening_balance_ledger_account;
CREATE UNIQUE INDEX IF NOT EXISTS uq_opening_balance_tenant_batch_account ON opening_balances (tenant_id, batch_id, account_id);
ALTER TABLE opening_balances DROP INDEX IF EXISTS uq_opening_balance_batch_account;

CREATE UNIQUE INDEX IF NOT EXISTS uq_purchase_return_tenant_code ON purchase_returns (tenant_id, return_code);
ALTER TABLE purchase_returns DROP INDEX IF EXISTS uq_purchase_return_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_retail_sale_return_tenant_code ON retail_sale_returns (tenant_id, return_code);
ALTER TABLE retail_sale_returns DROP INDEX IF EXISTS uq_retail_sale_return_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_credit_tenant_code ON supplier_credit_notes (tenant_id, credit_code);
ALTER TABLE supplier_credit_notes DROP INDEX IF EXISTS uq_supplier_credit_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_credit_tenant_return ON supplier_credit_notes (tenant_id, purchase_return_id);
ALTER TABLE supplier_credit_notes DROP INDEX IF EXISTS uq_supplier_credit_return;
CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_credit_settlement_tenant_code ON supplier_credit_settlements (tenant_id, settlement_code);
ALTER TABLE supplier_credit_settlements DROP INDEX IF EXISTS uq_supplier_credit_settlement_code;
CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_credit_settlement_tenant_journal ON supplier_credit_settlements (tenant_id, journal_entry_id);
ALTER TABLE supplier_credit_settlements DROP INDEX IF EXISTS uq_supplier_credit_settlement_journal;
CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_payments_tenant_code ON supplier_payments (tenant_id, payment_code);
ALTER TABLE supplier_payments DROP INDEX IF EXISTS payment_code;

-- Migration 031 creates this table if absent. If it already existed, 031
-- removes the old global key but does not guarantee the replacement exists.
CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_adjustment_tenant_code ON inventory_adjustments (tenant_id, adjustment_code);
ALTER TABLE inventory_adjustments DROP INDEX IF EXISTS uq_inventory_adjustment_code;
