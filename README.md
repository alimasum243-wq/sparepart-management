# Sparepart Management System

Aplikasi untuk mengelola usaha sparepart kompor Hj. Umiyati.

**Teknologi:** React, TypeScript, Express, Node.js, dan TiDB Cloud.

## Status

Fitur utama sudah tersedia di kode. Namun aplikasi **belum dinyatakan siap untuk transaksi riil**.

Hal yang masih harus dibuktikan:
- Kesesuaian stok, kas/bank, piutang, dan jurnal dengan data TiDB.
- Pengujian transaksi dan hak akses di aplikasi.
- Backup serta uji pemulihan database.
- Deployment Enzonic dan UAT di HP/desktop.

Lihat [Checklist Kesiapan Produksi](docs/PRODUCTION_READINESS_EXECUTION_PLAN.md).

## Alur dan aturan usaha

1. Pembelian dari pabrik dibayar lunas melalui kas atau bank.
2. Barang yang dikirim ke Sales adalah stok titipan, bukan penjualan.
3. Penjualan Sales dicatat setelah laporan disetujui pemilik.
4. Setoran Sales mengurangi piutang. Setoran sebagian diperbolehkan; kelebihan setoran ditolak.
5. Harga jual dibedakan menjadi harga Distributor dan harga Eceran. Harga Eceran dapat diisi saat transaksi.
6. Akun Sales hanya dapat melihat data miliknya dan tidak dapat melihat harga beli/HPP pabrik.
7. Retur pembelian menjadi piutang retur pemasok pada akun 1210. Retur tidak mengurangi utang usaha; refund dicatat saat uang benar-benar diterima.
8. Saldo kas awal dicatat melalui fitur Saldo Awal Kas/Bank ke akun 3900, bukan sebagai modal baru.

## Menjalankan secara lokal

- Backend: masuk ke folder `server`, siapkan `.env` dari `.env.example`, lalu jalankan `npm install` dan `npm run dev`.
- Frontend: masuk ke folder `client`, jalankan `npm install` dan `npm run dev`.
- Gunakan Node.js 22 LTS untuk menyamakan lingkungan dengan target deployment.
- Jangan commit file `.env`, password, token, atau kredensial database.

## Panduan

- [Deployment Enzonic](DEPLOY_ENZONIC.md)
- [Checklist kesiapan produksi dan pengujian](docs/PRODUCTION_READINESS_EXECUTION_PLAN.md)
- [Audit integritas transaksi TiDB](docs/TIDB_TRANSACTION_INTEGRITY_AUDIT.sql)
- [Pemeriksaan awal skema TiDB](docs/TIDB_PREFLIGHT_AUDIT.sql)
- [Dokumen serah-terima audit migrasi](docs/TIDB_MIGRATION_AUDIT_HANDOFF.md)\n- [Tata kelola migrasi dan ledger schema_migrations](docs/MIGRATION_GOVERNANCE.md)

## Catatan penting

- Jangan menjalankan ulang migrasi database tanpa memeriksa kondisi skema dan melakukan backup.
- Pengguna melaporkan migrasi 027 telah diterapkan dan diverifikasi pada 29 November 2026. **Jangan jalankan ulang migrasi 027 pada database tersebut.**
- Merge ke GitHub `main` tidak otomatis membuktikan aplikasi sudah ter-deploy di Enzonic.
- Jangan memasukkan transaksi riil sebelum seluruh checklist kesiapan produksi selesai dan disetujui pemilik.
