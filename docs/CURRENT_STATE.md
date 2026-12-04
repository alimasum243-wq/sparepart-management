# Current Repository State

**Single source of truth for repository status and next execution.** Update this file in every PR that completes an execution item. Do not infer status from archived documents.

## Baseline

- Last known baseline HEAD: `a40997c`.
- Latest verified execution: PR #83, head `0c9081f` (T2-01).
- Completed in code:
  - Auth / Session / OTP — Wave 1 (migrations 030, 032).
  - Inventory & Purchasing — Wave 2 (#78, #79).
  - Accounting — Wave 3A (#80).
  - Sales Canvas tenant isolation — Wave 3B (T2-01 / PR #83; CI verified).

## Scope Freeze

### V1 Harian — ACTIVE

- Master Produk
- Pembelian
- Stok
- Eceran
- Konsinyasi Sales + Approval + Setoran
- Kas/Bank
- Saldo Awal akun 3900
- Neraca & Laba Rugi

### Post-V1 — FROZEN

- Klaim Kekurangan (025)
- Rekonsiliasi Bank CSV
- Kontribusi Investor

## Antrian Eksekusi Berurutan

Satu PR hanya menyelesaikan satu item. Jangan mengerjakan item berikutnya dalam PR yang sama.

1. **[DONE] T2-01 (Wave 3B / PR #83)** — Isolasi `tenant_id` pada `operations.ts`, `reports.ts`, `admin.ts`, `shared.ts` dan static gate `server/test/tenant-scope-wave3b.test.ts`; server/client typecheck, test, dan build lulus CI.
2. **[NEXT] T2-02 (Wave 4)** — Buat `server/migrations/033_multi_tenant_composite_unique_keys.sql` untuk mengubah global `UNIQUE KEY` pada `accounts.account_code`, `products.sku`, `cash_accounts`, `stock_locations`, `distributors`, `suppliers`, `accounting_periods`, dan kode transaksi menjadi composite `(tenant_id, ...)`.
3. **T2-03 (Wave 5)** — Buat endpoint/service `provisionTenant()` untuk membuat tenant baru dan auto-seed COA wajib (`1100, 1110, 1210, 3900, 4200`), `stock_locations` (`WAREHOUSE`), kas awal, dan user `OWNER`.
4. **T2-04 (Wave 5)** — Ganti hardcode `tenantId === 1` di `server/src/middleware/tenant-access.ts` agar memeriksa tabel `tenants` (`status = 'ACTIVE'` dan `expires_at`).
5. **T1-01..05 & T3-01..02** — Preflight TiDB (026/030/031/032), saldo awal 3900, UAT 8 transaksi harian + cetak nota, uji backup/restore TiDB terisolasi, dan aktifkan `RUN_DB_TESTS=true`.

## Execution Contract

Untuk setiap sesi/PR: kerjakan hanya item `[NEXT]`, jalankan test yang relevan, perbarui status file ini, dan simpan satu laporan baru di `docs/reports/`. Setelah item selesai dan tervalidasi, pindahkan penanda `[NEXT]` ke item berikutnya. Jangan menandai selesai berdasarkan analisis atau CI yang belum dijalankan.
