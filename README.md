# Sparepart Management System

Aplikasi manajemen usaha sparepart Hj. Umiyati. Stack: React + TypeScript + Vite, Express + TypeScript, dan TiDB Cloud (MySQL-compatible).

## Status proyek

**Kode utama sudah dikonsolidasikan, tetapi aplikasi BELUM dinyatakan siap untuk transaksi riil.** Repository `main` memuat fitur operasional dan hardening yang sudah digabung. Build/CI hijau hanya membuktikan pemeriksaan kode, bukan kebenaran transaksi pada TiDB atau keberhasilan deployment live.

Perubahan utama yang sudah digabung ke `main`:
- Alur pembelian, stok gudang, Gudang Sales/konsinyasi, penjualan retail dan distributor, pembayaran, retur, pengeluaran, jurnal dan laporan.
- Hardening autentikasi/sesi, histori, rekonsiliasi kas fisik, dan audit.
- Klaim kekurangan stok Sales, impor/matching mutasi bank CSV, serta drill-down kontribusi kanal/investor (fitur kode; penerimaan runtime masih wajib).
- Navigasi admin yang dikelompokkan, logo resmi PNG, dan kontrol tampil/sembunyikan password login.

Pull request utama: [#1](https://github.com/alimasum243-wq/sparepart-management/pull/1), [#3](https://github.com/alimasum243-wq/sparepart-management/pull/3), [#4](https://github.com/alimasum243-wq/sparepart-management/pull/4), [#5](https://github.com/alimasum243-wq/sparepart-management/pull/5), [#6](https://github.com/alimasum243-wq/sparepart-management/pull/6), [#7](https://github.com/alimasum243-wq/sparepart-management/pull/7), [#8](https://github.com/alimasum243-wq/sparepart-management/pull/8).

## Status kesiapan

- **Kode dan UI:** fitur utama tersedia pada `main`; masih memerlukan audit fungsional dan perapian akhir.
- **CI PR #8:** pemeriksaan CI dan build/type-check berhasil sebelum merge. Status build deployment Enzonic setelah merge belum diverifikasi.
- **Database:** pengguna sebelumnya melaporkan migrasi 019–024 telah dijalankan. Tidak ada akses langsung untuk memverifikasi schema/data. Migration 025 menambahkan dasar klaim kekurangan dan rekonsiliasi mutasi bank; wajib diaudit terhadap schema TiDB aktual sebelum dijalankan.
- **Integrasi transaksi dan akuntansi:** rollback, idempotensi, concurrency, saldo stok, subledger, jurnal, neraca saldo, laporan, dan ekspor belum dibuktikan end-to-end pada TiDB.
- **Keamanan:** pemeriksaan kode sudah dilakukan sebagian; uji IDOR lintas distributor, role matrix, CSRF/cookie, rate limit deployment, dan audit trail runtime masih diperlukan.
- **Backup dan pemulihan:** backup terjadwal dan uji restore ke database terisolasi belum dibuktikan.
- **UAT:** pengujian pemilik/distributor di desktop dan HP, termasuk cetak nota/PDF, belum ditandatangani.

**Jangan gunakan untuk transaksi riil sebelum gate di `docs/PRODUCTION_READINESS_EXECUTION_PLAN.md` ditutup dan pemilik menyetujui hasilnya.**

## Aturan bisnis yang menjadi acuan

- Pembelian pabrik menambah stok dan utang supplier bila kredit; pembayaran dicatat terpisah.
- Pengiriman ke Sales adalah perpindahan stok titipan, bukan penjualan.
- Penjualan Sales baru diakui setelah laporan disetujui pemilik.
- Pembayaran Sales dialokasikan ke piutang; kelebihan pembayaran tetap terlihat sebagai saldo belum teralokasi.
- Harga distributor dan harga eceran dipisahkan. Harga eceran dapat diinput manual saat transaksi.
- Akun Sales hanya boleh melihat data miliknya dan tidak boleh melihat harga beli/HPP pabrik.
- Admin memasukkan transaksi Sales; tidak perlu modul pelanggan umum per Sales.
- Retur, pembayaran, stok, piutang/utang, dan jurnal harus saling terhubung serta dapat ditelusuri.

## Teknologi dan menjalankan lokal

- Frontend: React + TypeScript + Vite
- Backend: Node.js + Express + TypeScript
- Database: TiDB Cloud, driver mysql2
- Validasi API: Zod
- Node.js 20+ dan npm

Development:
1. Backend: `cd server`, salin `.env.example` menjadi `.env`, isi konfigurasi lokal, lalu `npm install` dan `npm run dev`.
2. Frontend: `cd client`, jalankan `npm install` dan `npm run dev`.
3. Jangan commit `.env`, password, connection string, atau token.

## Migrasi database

Jangan menjalankan ulang migrasi lama secara otomatis. Migrasi 019–024 dilaporkan sudah dijalankan oleh pengguna; statusnya belum diverifikasi langsung. Migration 025 ada di `server/migrations/025_shortage_claims_bank_statement_reconciliation.sql` dan belum boleh dijalankan sebelum:
1. backup database dan memastikan target test/isolated;
2. memeriksa `SHOW CREATE TABLE` dan urutan migrasi aktual;
3. meninjau kompatibilitas setiap statement terhadap TiDB;
4. menjalankan preflight, migrasi, dan postflight pada lingkungan uji;
5. mencatat bukti dan rencana rollback/pemulihan.

Dokumen audit: `docs/TIDB_MIGRATION_AUDIT_HANDOFF.md`, `docs/TIDB_PREFLIGHT_AUDIT.sql`, `docs/TIDB_MIGRATION_ORDER_REVIEW.md`, dan `docs/TIDB_MIGRATION_STATEMENT_REVIEW.md`.

## Deployment Enzonic

Panduan build dan environment ada di [DEPLOY_ENZONIC.md](DEPLOY_ENZONIC.md). Merge ke GitHub `main` tidak dengan sendirinya membuktikan bahwa Enzonic sudah selesai build atau live sudah menampilkan versi terbaru. Verifikasi deployment dan smoke test tetap wajib.

## Gate sebelum operasional

1. CI/build hijau pada commit final yang tepat.
2. Migrasi/schema diverifikasi pada database uji terisolasi.
3. Tes transaksi, rollback, duplicate/retry, concurrency, dan akses lintas akun lulus.
4. Stok, kas/bank, piutang/utang, subledger, jurnal, neraca, laporan, dan ekspor direkonsiliasi.
5. Backup dan restore diuji pada target terisolasi.
6. Environment Enzonic, TLS, cookie, CORS, secrets, monitoring, dan rollback diverifikasi.
7. UAT pemilik dan Sales di HP/desktop, termasuk nota cetak/PDF, selesai.
8. Pemilik menyetujui bukti dan risiko yang tersisa.

