# Multi-Tenant Wave 2 Pre-Deploy Checklist

## Scope

Wave 2 ini hanya menyelesaikan isolasi SQL untuk modul inventory dan purchasing, plus helper bersama yang dipakai modul tersebut.

Tenant yang dapat login tetap dibatasi oleh isTenantEnabled() pada tenant 1 saja. Tenant 2+ tidak boleh diaktifkan pada PR ini.

Jangan mengubah atau menjalankan migration 030/031 dari aplikasi/CI. Sebelum deployment ke Enzonic, Owner/operator database harus memastikan schema TiDB sudah memiliki kolom tenant_id yang dibutuhkan.

## Read-only schema check sebelum deploy

Jalankan query berikut pada database sparepart_db. Semua query hanya membaca metadata.

### 1. Migration 030 — identity/session/audit foundation

    SELECT TABLE_NAME, COLUMN_NAME, IS_NULLABLE, COLUMN_DEFAULT
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND COLUMN_NAME = 'tenant_id'
      AND TABLE_NAME IN ('users', 'auth_sessions', 'audit_logs')
    ORDER BY TABLE_NAME;

Expected: 3 rows, satu untuk users, auth_sessions, dan audit_logs.

### 2. Migration 031 — verifikasi 48 tabel operasional

Query ini menggunakan daftar virtual yang sama dengan query #3. Expected: `tables_with_tenant_id = 48`.

    WITH expected_tables AS (
      SELECT 'accounting_periods' AS table_name
      UNION ALL SELECT 'accounts'
      UNION ALL SELECT 'bank_statement_imports'
      UNION ALL SELECT 'bank_statement_rows'
      UNION ALL SELECT 'cash_accounts'
      UNION ALL SELECT 'cash_reconciliation_sessions'
      UNION ALL SELECT 'cash_transactions'
      UNION ALL SELECT 'channel_cost_allocations'
      UNION ALL SELECT 'consignment_deliveries'
      UNION ALL SELECT 'consignment_delivery_items'
      UNION ALL SELECT 'consignment_delivery_print_logs'
      UNION ALL SELECT 'distributor_consignment_return_request_items'
      UNION ALL SELECT 'distributor_consignment_return_requests'
      UNION ALL SELECT 'distributor_payment_allocations'
      UNION ALL SELECT 'distributor_payment_submissions'
      UNION ALL SELECT 'distributor_sales_report_items'
      UNION ALL SELECT 'distributor_sales_report_print_logs'
      UNION ALL SELECT 'distributor_sales_reports'
      UNION ALL SELECT 'distributor_sales_return_items'
      UNION ALL SELECT 'distributor_sales_returns'
      UNION ALL SELECT 'distributor_shortage_claim_items'
      UNION ALL SELECT 'distributor_shortage_claims'
      UNION ALL SELECT 'distributors'
      UNION ALL SELECT 'expenses'
      UNION ALL SELECT 'inventory_adjustment_items'
      UNION ALL SELECT 'inventory_adjustments'
      UNION ALL SELECT 'journal_entries'
      UNION ALL SELECT 'journal_lines'
      UNION ALL SELECT 'opening_balance_batches'
      UNION ALL SELECT 'opening_balances'
      UNION ALL SELECT 'product_price_history'
      UNION ALL SELECT 'products'
      UNION ALL SELECT 'purchase_items'
      UNION ALL SELECT 'purchase_return_items'
      UNION ALL SELECT 'purchase_returns'
      UNION ALL SELECT 'purchases'
      UNION ALL SELECT 'retail_sale_items'
      UNION ALL SELECT 'retail_sale_print_logs'
      UNION ALL SELECT 'retail_sale_return_items'
      UNION ALL SELECT 'retail_sale_returns'
      UNION ALL SELECT 'retail_sales'
      UNION ALL SELECT 'stock_locations'
      UNION ALL SELECT 'stock_movements'
      UNION ALL SELECT 'supplier_credit_notes'
      UNION ALL SELECT 'supplier_credit_settlements'
      UNION ALL SELECT 'supplier_payment_allocations'
      UNION ALL SELECT 'supplier_payments'
      UNION ALL SELECT 'suppliers'
    )
    SELECT COUNT(*) AS tables_with_tenant_id
    FROM expected_tables e
    INNER JOIN information_schema.COLUMNS c
      ON c.TABLE_SCHEMA = DATABASE()
     AND c.TABLE_NAME = e.table_name
     AND c.COLUMN_NAME = 'tenant_id';

Expected: 48.

### 3. Tampilkan status setiap tabel 031 yang masih kehilangan kolom

Query ini adalah pemeriksaan read-only lengkap. Semua 48 tabel ditampilkan; status harus `OK` untuk setiap tabel. Jika ada tabel yang belum memiliki `tenant_id`, statusnya akan langsung menjadi `MISSING`.

    WITH expected_tables AS (
      SELECT 'accounting_periods' AS table_name
      UNION ALL SELECT 'accounts'
      UNION ALL SELECT 'bank_statement_imports'
      UNION ALL SELECT 'bank_statement_rows'
      UNION ALL SELECT 'cash_accounts'
      UNION ALL SELECT 'cash_reconciliation_sessions'
      UNION ALL SELECT 'cash_transactions'
      UNION ALL SELECT 'channel_cost_allocations'
      UNION ALL SELECT 'consignment_deliveries'
      UNION ALL SELECT 'consignment_delivery_items'
      UNION ALL SELECT 'consignment_delivery_print_logs'
      UNION ALL SELECT 'distributor_consignment_return_request_items'
      UNION ALL SELECT 'distributor_consignment_return_requests'
      UNION ALL SELECT 'distributor_payment_allocations'
      UNION ALL SELECT 'distributor_payment_submissions'
      UNION ALL SELECT 'distributor_sales_report_items'
      UNION ALL SELECT 'distributor_sales_report_print_logs'
      UNION ALL SELECT 'distributor_sales_reports'
      UNION ALL SELECT 'distributor_sales_return_items'
      UNION ALL SELECT 'distributor_sales_returns'
      UNION ALL SELECT 'distributor_shortage_claim_items'
      UNION ALL SELECT 'distributor_shortage_claims'
      UNION ALL SELECT 'distributors'
      UNION ALL SELECT 'expenses'
      UNION ALL SELECT 'inventory_adjustment_items'
      UNION ALL SELECT 'inventory_adjustments'
      UNION ALL SELECT 'journal_entries'
      UNION ALL SELECT 'journal_lines'
      UNION ALL SELECT 'opening_balance_batches'
      UNION ALL SELECT 'opening_balances'
      UNION ALL SELECT 'product_price_history'
      UNION ALL SELECT 'products'
      UNION ALL SELECT 'purchase_items'
      UNION ALL SELECT 'purchase_return_items'
      UNION ALL SELECT 'purchase_returns'
      UNION ALL SELECT 'purchases'
      UNION ALL SELECT 'retail_sale_items'
      UNION ALL SELECT 'retail_sale_print_logs'
      UNION ALL SELECT 'retail_sale_return_items'
      UNION ALL SELECT 'retail_sale_returns'
      UNION ALL SELECT 'retail_sales'
      UNION ALL SELECT 'stock_locations'
      UNION ALL SELECT 'stock_movements'
      UNION ALL SELECT 'supplier_credit_notes'
      UNION ALL SELECT 'supplier_credit_settlements'
      UNION ALL SELECT 'supplier_payment_allocations'
      UNION ALL SELECT 'supplier_payments'
      UNION ALL SELECT 'suppliers'
    )
    SELECT
      e.table_name,
      CASE WHEN c.TABLE_NAME IS NULL THEN 'MISSING' ELSE 'OK' END AS status
    FROM expected_tables e
    LEFT JOIN information_schema.COLUMNS c
      ON c.TABLE_SCHEMA = DATABASE()
     AND c.TABLE_NAME = e.table_name
     AND c.COLUMN_NAME = 'tenant_id'
    ORDER BY e.table_name;

Expected: 48 rows dan tidak ada status `MISSING`.

## Security gate

- tenantId hanya berasal dari req.tenantId / req.identity.tenantId.
- Tidak ada tenant ID dari body, query, params, atau browser token.
- isTenantEnabled(1) tetap true; tenant 2+ tetap false.
- Migration 030 dan 031 sudah diverifikasi dengan query read-only di atas.
- Migration historis 001–031 tidak diedit pada wave ini.
- Runtime cross-tenant tests harus membuktikan tenant 2 tidak dapat membaca atau memutasi data tenant 1.
- CI harus hijau sebelum merge.
- Accounting dan Sales Canvas belum dianggap tenant-ready; auditnya masuk gelombang berikutnya.
