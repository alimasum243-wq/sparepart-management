-- RESET TEST DATA - SPAREPART MANAGEMENT
-- Destructive test-data reset only. Backup first. Never run against production data.
-- Historical migrations are intentionally not modified.
-- Preserved: tenants, OWNER/ADMIN users, accounts, cash_accounts, accounting_period_guard,
-- owner_setup_guard, and WAREHOUSE locations.
START TRANSACTION;

-- Details/events before their parent transactions.
DELETE FROM journal_lines;
DELETE FROM supplier_credit_settlements;
DELETE FROM purchase_return_items;
DELETE FROM supplier_payment_allocations;
DELETE FROM purchase_items;
DELETE FROM consignment_delivery_items;
DELETE FROM consignment_delivery_print_logs;
DELETE FROM distributor_sales_return_items;
DELETE FROM distributor_sales_report_items;
DELETE FROM distributor_sales_report_print_logs;
DELETE FROM distributor_payment_allocations;
DELETE FROM retail_sale_return_items;
DELETE FROM retail_sale_items;
DELETE FROM retail_sale_print_logs;
DELETE FROM inventory_adjustment_items;
DELETE FROM bank_statement_rows;
DELETE FROM channel_cost_allocations;
DELETE FROM distributor_consignment_return_request_items;
DELETE FROM distributor_shortage_claim_items;

-- Transaction/operational parents.
DELETE FROM journal_entries;
DELETE FROM supplier_credit_notes;
DELETE FROM purchase_returns;
DELETE FROM supplier_payments;
DELETE FROM purchases;
DELETE FROM consignment_deliveries;
DELETE FROM distributor_sales_returns;
DELETE FROM distributor_sales_reports;
DELETE FROM distributor_payment_submissions;
DELETE FROM retail_sale_returns;
DELETE FROM retail_sales;
DELETE FROM inventory_adjustments;
DELETE FROM distributor_consignment_return_requests;
DELETE FROM distributor_shortage_claims;
DELETE FROM bank_statement_imports;
DELETE FROM cash_reconciliation_sessions;
DELETE FROM cash_transactions;
DELETE FROM opening_balances;
DELETE FROM opening_balance_batches;
DELETE FROM accounting_periods;
DELETE FROM product_price_history;
DELETE FROM stock_movements;
DELETE FROM expenses;
DELETE FROM audit_logs;
DELETE FROM auth_sessions;

-- Remove distributor/business masters; preserve system masters.
DELETE FROM users WHERE role='DISTRIBUTOR';
DELETE FROM stock_locations WHERE location_type='DISTRIBUTOR';
DELETE FROM distributors;
DELETE FROM products;
DELETE FROM suppliers;
COMMIT;

-- Verification counts for resettable transaction/master tables.
SELECT 'opening_balance_batches' table_name,COUNT(*) row_count FROM opening_balance_batches
UNION ALL SELECT 'opening_balances',COUNT(*) FROM opening_balances
UNION ALL SELECT 'supplier_credit_notes',COUNT(*) FROM supplier_credit_notes
UNION ALL SELECT 'supplier_credit_settlements',COUNT(*) FROM supplier_credit_settlements
UNION ALL SELECT 'cash_transactions',COUNT(*) FROM cash_transactions
UNION ALL SELECT 'cash_reconciliation_sessions',COUNT(*) FROM cash_reconciliation_sessions
UNION ALL SELECT 'bank_statement_imports',COUNT(*) FROM bank_statement_imports
UNION ALL SELECT 'bank_statement_rows',COUNT(*) FROM bank_statement_rows
UNION ALL SELECT 'channel_cost_allocations',COUNT(*) FROM channel_cost_allocations
UNION ALL SELECT 'inventory_adjustments',COUNT(*) FROM inventory_adjustments
UNION ALL SELECT 'inventory_adjustment_items',COUNT(*) FROM inventory_adjustment_items
UNION ALL SELECT 'product_price_history',COUNT(*) FROM product_price_history
UNION ALL SELECT 'consignment_delivery_print_logs',COUNT(*) FROM consignment_delivery_print_logs
UNION ALL SELECT 'distributor_consignment_return_requests',COUNT(*) FROM distributor_consignment_return_requests
UNION ALL SELECT 'distributor_consignment_return_request_items',COUNT(*) FROM distributor_consignment_return_request_items
UNION ALL SELECT 'distributor_shortage_claims',COUNT(*) FROM distributor_shortage_claims
UNION ALL SELECT 'distributor_shortage_claim_items',COUNT(*) FROM distributor_shortage_claim_items
UNION ALL SELECT 'retail_sale_print_logs',COUNT(*) FROM retail_sale_print_logs
UNION ALL SELECT 'distributor_sales_report_print_logs',COUNT(*) FROM distributor_sales_report_print_logs
UNION ALL SELECT 'accounting_periods',COUNT(*) FROM accounting_periods
UNION ALL SELECT 'auth_sessions',COUNT(*) FROM auth_sessions
UNION ALL SELECT 'stock_movements',COUNT(*) FROM stock_movements
UNION ALL SELECT 'journal_entries',COUNT(*) FROM journal_entries
UNION ALL SELECT 'journal_lines',COUNT(*) FROM journal_lines
UNION ALL SELECT 'products',COUNT(*) FROM products
UNION ALL SELECT 'suppliers',COUNT(*) FROM suppliers
UNION ALL SELECT 'distributors',COUNT(*) FROM distributors
UNION ALL SELECT 'distributor_users',COUNT(*) FROM users WHERE role='DISTRIBUTOR';

-- Preserved system data checks.
SELECT id,username,role,is_active FROM users WHERE role IN ('OWNER','ADMIN') ORDER BY id;
SELECT id,account_code,account_name,account_type,is_active FROM accounts ORDER BY account_code;
SELECT id,account_code,account_name,account_type,is_active FROM cash_accounts ORDER BY id;
SELECT id,location_code,location_name,location_type,is_active FROM stock_locations WHERE location_type='WAREHOUSE' ORDER BY id;
SELECT id FROM accounting_period_guard WHERE id=1;
SELECT id FROM owner_setup_guard WHERE id=1;
