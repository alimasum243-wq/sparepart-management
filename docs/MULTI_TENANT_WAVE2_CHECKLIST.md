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

### 2. Migration 031 — operational tenant columns

    SELECT COUNT(*) AS tables_with_tenant_id
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND COLUMN_NAME = 'tenant_id'
      AND TABLE_NAME IN (
        'accounting_periods','accounts','bank_statement_imports','bank_statement_rows',
        'cash_accounts','cash_reconciliation_sessions','cash_transactions',
        'channel_cost_allocations','consignment_deliveries','consignment_delivery_items',
        'consignment_delivery_print_logs','distributor_consignment_return_request_items',
        'distributor_consignment_return_requests','distributor_payment_allocations',
        'distributor_payment_submissions','distributor_sales_report_items',
        'distributor_sales_report_print_logs','distributor_sales_reports',
        'distributor_sales_return_items','distributor_sales_returns',
        'distributor_shortage_claim_items','distributor_shortage_claims','distributors',
        'expenses','inventory_adjustment_items','inventory_adjustments','journal_entries',
        'journal_lines','opening_balance_batches','opening_balances','product_price_history',
        'products','purchase_items','purchase_return_items','purchase_returns','purchases',
        'retail_sale_items','retail_sale_print_logs','retail_sale_return_items',
        'retail_sale_returns','retail_sales','stock_locations','stock_movements',
        'supplier_credit_notes','supplier_credit_settlements','supplier_payment_allocations',
        'supplier_payments','suppliers'
      );

Expected: 48.

### 3. Tampilkan tabel 031 yang masih kehilangan kolom

    SELECT TABLE_NAME
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND COLUMN_NAME = 'tenant_id'
      AND TABLE_NAME IN ( ... 48 tabel Wave 2 ... );

Untuk pemeriksaan lengkap, gunakan daftar 48 tabel pada query (2). Expected hasil validasi: tidak ada tabel yang kehilangan tenant_id.

## Security gate

- tenantId hanya berasal dari req.tenantId / req.identity.tenantId.
- Tidak ada tenant ID dari body, query, params, atau browser token.
- isTenantEnabled(1) tetap true; tenant 2+ tetap false.
- Migration 030 dan 031 sudah diverifikasi dengan query read-only di atas.
- Migration historis 001–031 tidak diedit pada wave ini.
- CI harus hijau sebelum merge.
- Accounting dan Sales Canvas belum dianggap tenant-ready; auditnya masuk gelombang berikutnya.
