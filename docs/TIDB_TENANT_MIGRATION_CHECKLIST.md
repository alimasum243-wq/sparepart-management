# Checklist persiapan migrasi tenant di TiDB

Dokumen ini untuk review dan eksekusi manual terkontrol. Tidak ada migrasi yang dijalankan otomatis.

## Urutan yang benar

1. Backup database TiDB Cloud dan pastikan backup dapat dipulihkan.
2. Pastikan Migration 030 dan histori sebelumnya sudah direkonsiliasi.
3. Audit lalu terapkan `031_tenant_domain_isolation.sql`. Jangan lanjut bila ada DDL yang gagal di tengah.
4. Verifikasi seluruh kolom `tenant_id` dan indeks yang dibuat Migration 031.
5. Terapkan `032_tenant_scope_audit_rule_settings.sql`.
6. Jalankan pemeriksaan duplikasi di bawah.
7. Jika semua hasil duplikasi kosong dan nama indeks lama cocok, terapkan `033_tenant_scoped_business_code_indexes.sql`.
8. Jalankan verifikasi akhir di bagian bawah.

**Jangan jalankan 032 atau 033 sebelum 031 berhasil lengkap.** TiDB DDL dapat auto-commit; setelah kegagalan, periksa struktur aktual sebelum melanjutkan. Jangan mengulang seluruh file secara membabi buta.

## Pemeriksaan sebelum Migration 031

### Bersihkan catatan ledger lama sebelum baseline resmi

Database ini masih pada tahap persiapan fondasi tenant. Data operasional yang harus dipertahankan adalah pembelian, stok, kas, modal, dan jurnal; penghapusan baris ledger migrasi **tidak menghapus tabel maupun data tersebut**.

Periksa dulu baris yang akan dibersihkan:
```sql
SELECT version, checksum, applied_at, applied_by, notes
FROM schema_migrations
WHERE checksum = 'BASELINE_MANUAL'
   OR version = '002_distributor_accounting_foundation.sql'
ORDER BY version;
```

Setelah backup database dipastikan tersedia, hapus placeholder checksum dan entri migrasi arsip 002 yang bukan bagian dari direktori migrasi resmi. Operasi ini hanya menghapus catatan di `schema_migrations`; tidak menjalankan DROP/TRUNCATE pada tabel bisnis:
```sql
DELETE FROM schema_migrations
WHERE checksum = 'BASELINE_MANUAL'
   OR version = '002_distributor_accounting_foundation.sql';
```

Verifikasi keduanya sudah tidak tersisa:
```sql
SELECT version, checksum, applied_at, applied_by, notes
FROM schema_migrations
WHERE checksum = 'BASELINE_MANUAL'
   OR version = '002_distributor_accounting_foundation.sql';
```
Hasil wajib 0 baris. Jangan hapus baris migrasi resmi lain secara massal.

Setelah itu, baseline ulang **hanya file resmi 001–030 yang efeknya sudah dipastikan ada di database**, menggunakan checksum asli yang dihitung runner:
```bash
npm run db:migrate --prefix server -- baseline --files=<daftar-nama-file-resmi-001-sampai-030> --confirm-existing-schema --confirm-008-reconciled
```
Ganti placeholder daftar file dengan nama file persis dari `server/migrations`; sertakan kedua file bernomor sama bila memang keduanya ada dan sudah diverifikasi. Jangan menebak nama atau memasukkan file arsip `database/migrations`.

Pastikan hasilnya tidak menyisakan `CHECKSUM_MISMATCH` atau `ORPHANED` untuk file resmi. Baseline hanya mencatat checksum; perintah ini **tidak menjalankan SQL**. Flag `--confirm-008-reconciled` hanya boleh dipakai setelah efek Migration 008 benar-benar direkonsiliasi.

### Pastikan semua tabel target tersedia

Query pemeriksaan harus mencakup seluruh tabel yang disentuh 031, tabel sumber 032, dan tabel induk tenant. Migration 031 membuat `inventory_adjustments` dan `inventory_adjustment_items` bila belum ada. Karena itu, hasil `MISSING` untuk dua tabel tersebut dapat diterima sebelum migrasi; tabel lain yang disentuh dengan `ALTER TABLE` harus berstatus `PRESENT`. Tambahkan pula `tenants` ke daftar preflight karena 032 menggunakannya.

Gunakan query preflight berikut. Daftar ini sudah dicocokkan dengan seluruh target `ALTER TABLE` pada 031; `tenants` ditambahkan karena menjadi sumber data untuk 032. Hasil hanya boleh menunjukkan `MISSING` untuk `inventory_adjustments` dan/atau `inventory_adjustment_items`:
```sql
SELECT expected.table_name,
       CASE WHEN actual.TABLE_NAME IS NULL THEN 'MISSING' ELSE 'PRESENT' END AS status
FROM (
  SELECT 'inventory_adjustments' table_name UNION ALL SELECT 'inventory_adjustment_items'
  UNION ALL SELECT 'products' UNION ALL SELECT 'suppliers' UNION ALL SELECT 'distributors'
  UNION ALL SELECT 'stock_locations' UNION ALL SELECT 'stock_movements' UNION ALL SELECT 'product_price_history'
  UNION ALL SELECT 'purchases' UNION ALL SELECT 'purchase_items' UNION ALL SELECT 'purchase_returns' UNION ALL SELECT 'purchase_return_items'
  UNION ALL SELECT 'supplier_payments' UNION ALL SELECT 'supplier_payment_allocations'
  UNION ALL SELECT 'supplier_credit_notes' UNION ALL SELECT 'supplier_credit_settlements'
  UNION ALL SELECT 'retail_sales' UNION ALL SELECT 'retail_sale_items' UNION ALL SELECT 'retail_sale_print_logs'
  UNION ALL SELECT 'retail_sale_returns' UNION ALL SELECT 'retail_sale_return_items'
  UNION ALL SELECT 'consignment_deliveries' UNION ALL SELECT 'consignment_delivery_items' UNION ALL SELECT 'consignment_delivery_print_logs'
  UNION ALL SELECT 'distributor_sales_reports' UNION ALL SELECT 'distributor_sales_report_items' UNION ALL SELECT 'distributor_sales_report_print_logs'
  UNION ALL SELECT 'distributor_sales_returns' UNION ALL SELECT 'distributor_sales_return_items'
  UNION ALL SELECT 'distributor_payment_submissions' UNION ALL SELECT 'distributor_payment_allocations'
  UNION ALL SELECT 'distributor_shortage_claims' UNION ALL SELECT 'distributor_shortage_claim_items'
  UNION ALL SELECT 'distributor_consignment_return_requests' UNION ALL SELECT 'distributor_consignment_return_request_items'
  UNION ALL SELECT 'accounts' UNION ALL SELECT 'cash_accounts' UNION ALL SELECT 'journal_entries' UNION ALL SELECT 'journal_lines'
  UNION ALL SELECT 'expenses' UNION ALL SELECT 'opening_balances' UNION ALL SELECT 'opening_balance_batches'
  UNION ALL SELECT 'accounting_periods' UNION ALL SELECT 'cash_transactions' UNION ALL SELECT 'cash_reconciliation_sessions'
  UNION ALL SELECT 'bank_statement_imports' UNION ALL SELECT 'bank_statement_rows' UNION ALL SELECT 'channel_cost_allocations'
  UNION ALL SELECT 'audit_rule_settings' UNION ALL SELECT 'tenants'
) expected
LEFT JOIN information_schema.TABLES actual
  ON actual.TABLE_SCHEMA = DATABASE() AND actual.TABLE_NAME = expected.table_name
WHERE actual.TABLE_NAME IS NULL;
```

```sql
SHOW CREATE TABLE schema_migrations;
SELECT version, checksum, applied_at, applied_by, notes
FROM schema_migrations
ORDER BY version;
SHOW CREATE TABLE tenants;
SHOW CREATE TABLE tenant_settings;
```

Periksa semua nama indeks unik lama yang akan diganti:
```sql
SHOW INDEX FROM products;
SHOW INDEX FROM stock_locations;
SHOW INDEX FROM suppliers;
SHOW INDEX FROM distributors;
SHOW INDEX FROM accounts;
SHOW INDEX FROM cash_accounts;
SHOW INDEX FROM purchases;
SHOW INDEX FROM retail_sales;
SHOW INDEX FROM journal_entries;
SHOW INDEX FROM expenses;
SHOW INDEX FROM stock_movements;
SHOW INDEX FROM consignment_deliveries;
SHOW INDEX FROM distributor_sales_reports;
SHOW INDEX FROM inventory_adjustments;
SHOW CREATE TABLE inventory_adjustment_items;
SHOW INDEX FROM inventory_adjustment_items;
```

## Pemeriksaan setelah Migration 031

Pastikan kolom tenant ada di tabel berikut:
```sql
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND COLUMN_NAME = 'tenant_id'
ORDER BY TABLE_NAME;
```

Pastikan tenant lama tetap memiliki ID 1:
```sql
SELECT id, tenant_code, business_name, plan_tier, status FROM tenants ORDER BY id;
SELECT tenant_id, COUNT(*) AS user_count FROM users GROUP BY tenant_id;
SELECT tenant_id, COUNT(*) AS product_count FROM products GROUP BY tenant_id;
```

## Pemeriksaan duplikasi sebelum Migration 033

Setiap query di bawah harus menghasilkan **nol baris**. Jika ada hasil, jangan jalankan Migration 033; periksa data dan tentukan kode unik yang benar per tenant.

```sql
SELECT tenant_id, sku, COUNT(*) AS duplicate_count
FROM products GROUP BY tenant_id, sku HAVING COUNT(*) > 1;

SELECT tenant_id, location_code, COUNT(*) AS duplicate_count
FROM stock_locations GROUP BY tenant_id, location_code HAVING COUNT(*) > 1;

SELECT tenant_id, supplier_code, COUNT(*) AS duplicate_count
FROM suppliers GROUP BY tenant_id, supplier_code HAVING COUNT(*) > 1;

SELECT tenant_id, distributor_code, COUNT(*) AS duplicate_count
FROM distributors GROUP BY tenant_id, distributor_code HAVING COUNT(*) > 1;

SELECT tenant_id, account_code, COUNT(*) AS duplicate_count
FROM accounts GROUP BY tenant_id, account_code HAVING COUNT(*) > 1;

SELECT tenant_id, account_code, COUNT(*) AS duplicate_count
FROM cash_accounts GROUP BY tenant_id, account_code HAVING COUNT(*) > 1;

SELECT tenant_id, purchase_code, COUNT(*) AS duplicate_count
FROM purchases GROUP BY tenant_id, purchase_code HAVING COUNT(*) > 1;

SELECT tenant_id, sale_code, COUNT(*) AS duplicate_count
FROM retail_sales GROUP BY tenant_id, sale_code HAVING COUNT(*) > 1;

SELECT tenant_id, journal_code, COUNT(*) AS duplicate_count
FROM journal_entries GROUP BY tenant_id, journal_code HAVING COUNT(*) > 1;

SELECT tenant_id, expense_code, COUNT(*) AS duplicate_count
FROM expenses GROUP BY tenant_id, expense_code HAVING COUNT(*) > 1;

SELECT tenant_id, movement_code, COUNT(*) AS duplicate_count
FROM stock_movements GROUP BY tenant_id, movement_code HAVING COUNT(*) > 1;

SELECT tenant_id, delivery_code, COUNT(*) AS duplicate_count
FROM consignment_deliveries GROUP BY tenant_id, delivery_code HAVING COUNT(*) > 1;

SELECT tenant_id, report_code, COUNT(*) AS duplicate_count
FROM distributor_sales_reports GROUP BY tenant_id, report_code HAVING COUNT(*) > 1;

SELECT tenant_id, adjustment_code, COUNT(*) AS duplicate_count
FROM inventory_adjustments GROUP BY tenant_id, adjustment_code HAVING COUNT(*) > 1;

SELECT tenant_id, adjustment_id, product_id, COUNT(*) AS duplicate_count
FROM inventory_adjustment_items
GROUP BY tenant_id, adjustment_id, product_id
HAVING COUNT(*) > 1;
```


### Pemeriksaan tambahan seluruh indeks tenant-scoped

Migration 033 juga mengganti indeks unik global untuk periode akuntansi, rekonsiliasi bank/kas, setoran Sales, retur, klaim, saldo awal, dan penyelesaian retur pemasok. Jalankan pemeriksaan gabungan ini bersama query sebelumnya. **Setiap nilai `duplicate_groups` wajib 0**:

```sql
SELECT 'accounting_periods.period_start' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, period_start FROM accounting_periods GROUP BY tenant_id, period_start HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'bank_statement_imports.file_fingerprint' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, file_fingerprint FROM bank_statement_imports WHERE file_fingerprint IS NOT NULL GROUP BY tenant_id, file_fingerprint HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'bank_statement_imports.import_code' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, import_code FROM bank_statement_imports GROUP BY tenant_id, import_code HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'bank_statement_rows.matched_journal_entry_id' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, matched_journal_entry_id FROM bank_statement_rows WHERE matched_journal_entry_id IS NOT NULL GROUP BY tenant_id, matched_journal_entry_id HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'bank_statement_rows.import_id_row_fingerprint' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, import_id, row_fingerprint FROM bank_statement_rows GROUP BY tenant_id, import_id, row_fingerprint HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'bank_statement_rows.import_id_row_number' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, import_id, `row_number` FROM bank_statement_rows GROUP BY tenant_id, import_id, `row_number` HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'cash_reconciliation_sessions.session_code' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, session_code FROM cash_reconciliation_sessions GROUP BY tenant_id, session_code HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'cash_transactions.transaction_code' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, transaction_code FROM cash_transactions GROUP BY tenant_id, transaction_code HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'channel_cost_allocations.expense_id_channel' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, expense_id, channel FROM channel_cost_allocations GROUP BY tenant_id, expense_id, channel HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'distributor_consignment_return_request_items.request_id_product_id_item_condition' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, request_id, product_id, item_condition FROM distributor_consignment_return_request_items GROUP BY tenant_id, request_id, product_id, item_condition HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'distributor_consignment_return_requests.request_code' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, request_code FROM distributor_consignment_return_requests GROUP BY tenant_id, request_code HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'distributor_payment_submissions.submission_code' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, submission_code FROM distributor_payment_submissions GROUP BY tenant_id, submission_code HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'distributor_sales_report_print_logs.report_id_print_number' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, report_id, print_number FROM distributor_sales_report_print_logs GROUP BY tenant_id, report_id, print_number HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'distributor_sales_returns.return_code' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, return_code FROM distributor_sales_returns GROUP BY tenant_id, return_code HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'distributor_shortage_claims.claim_code' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, claim_code FROM distributor_shortage_claims GROUP BY tenant_id, claim_code HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'opening_balance_batches.batch_code' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, batch_code FROM opening_balance_batches GROUP BY tenant_id, batch_code HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'opening_balance_batches.cash_account_id' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, cash_account_id FROM opening_balance_batches GROUP BY tenant_id, cash_account_id HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'opening_balance_batches.journal_entry_id' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, journal_entry_id FROM opening_balance_batches WHERE journal_entry_id IS NOT NULL GROUP BY tenant_id, journal_entry_id HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'opening_balance_batches.ledger_account_id' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, ledger_account_id FROM opening_balance_batches GROUP BY tenant_id, ledger_account_id HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'opening_balances.batch_id_account_id' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, batch_id, account_id FROM opening_balances GROUP BY tenant_id, batch_id, account_id HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'purchase_returns.return_code' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, return_code FROM purchase_returns GROUP BY tenant_id, return_code HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'retail_sale_returns.return_code' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, return_code FROM retail_sale_returns GROUP BY tenant_id, return_code HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'supplier_credit_notes.credit_code' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, credit_code FROM supplier_credit_notes GROUP BY tenant_id, credit_code HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'supplier_credit_notes.purchase_return_id' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, purchase_return_id FROM supplier_credit_notes GROUP BY tenant_id, purchase_return_id HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'supplier_credit_settlements.settlement_code' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, settlement_code FROM supplier_credit_settlements GROUP BY tenant_id, settlement_code HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'supplier_credit_settlements.journal_entry_id' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, journal_entry_id FROM supplier_credit_settlements WHERE journal_entry_id IS NOT NULL GROUP BY tenant_id, journal_entry_id HAVING COUNT(*) > 1) duplicates
UNION ALL
SELECT 'supplier_payments.payment_code' AS index_name, COUNT(*) AS duplicate_groups FROM (SELECT tenant_id, payment_code FROM supplier_payments GROUP BY tenant_id, payment_code HAVING COUNT(*) > 1) duplicates;
```

## Verifikasi setelah Migration 033

Periksa indeks unik pengganti:
```sql
SHOW INDEX FROM products;
SHOW INDEX FROM stock_locations;
SHOW INDEX FROM suppliers;
SHOW INDEX FROM distributors;
SHOW INDEX FROM accounts;
SHOW INDEX FROM cash_accounts;
SHOW INDEX FROM purchases;
SHOW INDEX FROM retail_sales;
SHOW INDEX FROM journal_entries;
SHOW INDEX FROM expenses;
SHOW INDEX FROM stock_movements;
SHOW INDEX FROM consignment_deliveries;
SHOW INDEX FROM distributor_sales_reports;
SHOW INDEX FROM inventory_adjustments;
```

Indeks bisnis harus memakai pasangan `(tenant_id, kode)`, bukan hanya kode global. Jangan menghapus tenant_id atau mengganti data tenant lama.

## Catatan penting tentang ledger migrasi saat ini

Struktur TiDB yang telah dilaporkan adalah `schema_migrations(version, checksum, applied_at, applied_by, notes)`. Runner sudah disesuaikan untuk membaca bentuk ledger legacy pada perintah `status` dan mencatat baseline eksplisit memakai kolom `version/checksum/applied_at/applied_by/notes`. Namun, **perintah `apply` otomatis tetap diblokir** pada ledger legacy karena belum ada pencatatan RUNNING/FAILED. Jangan jalankan `apply` di produksi. File bertanda REVIEW ONLY diterapkan manual setelah review, diverifikasi, lalu dicatat dengan baseline eksplisit. Baseline hanya mencatat dan tidak menjalankan SQL.

## Batas perubahan

Migration 031–033 hanya menyiapkan isolasi tenant dan keunikan kode per tenant. Tidak membuat kuota paket FREE, tidak mengubah aturan pembelian tunai, tidak mengubah transaksi operasional, dan tidak memindahkan data Tenant 1.
