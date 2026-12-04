-- 033_multi_tenant_composite_unique_keys.sql
-- Requires Owner approval, verified snapshot backup, duplicate preflight and recovery plan for production.
-- Never auto-run; inspect index state before recovering a partial application.

ALTER TABLE `accounts` DROP INDEX `uq_accounts_code`;
ALTER TABLE `accounts` ADD UNIQUE INDEX `uq_accounts_account_code` (`tenant_id`, `account_code`);

ALTER TABLE `products` DROP INDEX `sku`;
ALTER TABLE `products` ADD UNIQUE INDEX `uq_products_sku` (`tenant_id`, `sku`);

ALTER TABLE `cash_accounts` DROP INDEX `uq_cash_account_code`;
ALTER TABLE `cash_accounts` ADD UNIQUE INDEX `uq_cash_accounts_account_code` (`tenant_id`, `account_code`);

ALTER TABLE `stock_locations` DROP INDEX `location_code`;
ALTER TABLE `stock_locations` ADD UNIQUE INDEX `uq_stock_locations_location_code` (`tenant_id`, `location_code`);

ALTER TABLE `accounting_periods` DROP INDEX `uq_accounting_period_start`;
ALTER TABLE `accounting_periods` ADD UNIQUE INDEX `uq_accounting_periods_period_start` (`tenant_id`, `period_start`);

ALTER TABLE `distributors` DROP INDEX `distributor_code`;
ALTER TABLE `distributors` ADD UNIQUE INDEX `uq_distributors_distributor_code` (`tenant_id`, `distributor_code`);

ALTER TABLE `suppliers` DROP INDEX `supplier_code`;
ALTER TABLE `suppliers` ADD UNIQUE INDEX `uq_suppliers_supplier_code` (`tenant_id`, `supplier_code`);

ALTER TABLE `purchases` DROP INDEX `purchase_code`;
ALTER TABLE `purchases` ADD UNIQUE INDEX `uq_purchases_purchase_code` (`tenant_id`, `purchase_code`);

ALTER TABLE `retail_sales` DROP INDEX `uq_retail_sale_code`;
ALTER TABLE `retail_sales` ADD UNIQUE INDEX `uq_retail_sales_sale_code` (`tenant_id`, `sale_code`);

ALTER TABLE `journal_entries` DROP INDEX `uq_journal_code`;
ALTER TABLE `journal_entries` ADD UNIQUE INDEX `uq_journal_entries_journal_code` (`tenant_id`, `journal_code`);

ALTER TABLE `stock_movements` DROP INDEX `movement_code`;
ALTER TABLE `stock_movements` ADD UNIQUE INDEX `uq_stock_movements_movement_code` (`tenant_id`, `movement_code`);

ALTER TABLE `expenses` DROP INDEX `expense_code`;
ALTER TABLE `expenses` ADD UNIQUE INDEX `uq_expenses_expense_code` (`tenant_id`, `expense_code`);

ALTER TABLE `purchase_returns` DROP INDEX `uq_purchase_return_code`;
ALTER TABLE `purchase_returns` ADD UNIQUE INDEX `uq_purchase_returns_return_code` (`tenant_id`, `return_code`);

ALTER TABLE `retail_sale_returns` DROP INDEX `uq_retail_sale_return_code`;
ALTER TABLE `retail_sale_returns` ADD UNIQUE INDEX `uq_retail_sale_returns_return_code` (`tenant_id`, `return_code`);

ALTER TABLE `consignment_deliveries` DROP INDEX `uq_consignment_delivery_code`;
ALTER TABLE `consignment_deliveries` ADD UNIQUE INDEX `uq_consignment_deliveries_delivery_code` (`tenant_id`, `delivery_code`);

ALTER TABLE `distributor_sales_reports` DROP INDEX `uq_distributor_report_code`;
ALTER TABLE `distributor_sales_reports` ADD UNIQUE INDEX `uq_distributor_sales_reports_report_code` (`tenant_id`, `report_code`);

ALTER TABLE `distributor_payment_submissions` DROP INDEX `uq_distributor_payment_code`;
ALTER TABLE `distributor_payment_submissions` ADD UNIQUE INDEX `uq_distributor_payment_submissions_submission_code` (`tenant_id`, `submission_code`);

ALTER TABLE `distributor_consignment_return_requests` DROP INDEX `uq_consignment_return_request_code`;
ALTER TABLE `distributor_consignment_return_requests` ADD UNIQUE INDEX `uq_distributor_consignment_return_requests_request_code` (`tenant_id`, `request_code`);

ALTER TABLE `distributor_sales_returns` DROP INDEX `uq_distributor_sales_return_code`;
ALTER TABLE `distributor_sales_returns` ADD UNIQUE INDEX `uq_distributor_sales_returns_return_code` (`tenant_id`, `return_code`);

ALTER TABLE `supplier_payments` DROP INDEX `payment_code`;
ALTER TABLE `supplier_payments` ADD UNIQUE INDEX `uq_supplier_payments_payment_code` (`tenant_id`, `payment_code`);

ALTER TABLE `supplier_credit_notes` DROP INDEX `uq_supplier_credit_code`;
ALTER TABLE `supplier_credit_notes` ADD UNIQUE INDEX `uq_supplier_credit_notes_credit_code` (`tenant_id`, `credit_code`);

ALTER TABLE `supplier_credit_settlements` DROP INDEX `uq_supplier_credit_settlement_code`;
ALTER TABLE `supplier_credit_settlements` ADD UNIQUE INDEX `uq_supplier_credit_settlements_settlement_code` (`tenant_id`, `settlement_code`);

ALTER TABLE `inventory_adjustments` DROP INDEX `uq_inventory_adjustment_code`;
ALTER TABLE `inventory_adjustments` ADD UNIQUE INDEX `uq_inventory_adjustments_adjustment_code` (`tenant_id`, `adjustment_code`);

ALTER TABLE `opening_balance_batches` DROP INDEX `uq_opening_balance_batch_code`;
ALTER TABLE `opening_balance_batches` ADD UNIQUE INDEX `uq_opening_balance_batches_batch_code` (`tenant_id`, `batch_code`);

ALTER TABLE `bank_statement_imports` DROP INDEX `uq_bank_statement_import_code`;
ALTER TABLE `bank_statement_imports` ADD UNIQUE INDEX `uq_bank_statement_imports_import_code` (`tenant_id`, `import_code`);

ALTER TABLE `cash_transactions` DROP INDEX `uq_cash_transaction_code`;
ALTER TABLE `cash_transactions` ADD UNIQUE INDEX `uq_cash_transactions_transaction_code` (`tenant_id`, `transaction_code`);

ALTER TABLE `cash_reconciliation_sessions` DROP INDEX `uq_cash_reconciliation_code`;
ALTER TABLE `cash_reconciliation_sessions` ADD UNIQUE INDEX `uq_cash_reconciliation_sessions_session_code` (`tenant_id`, `session_code`);
