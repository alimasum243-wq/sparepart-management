# Sparepart Management System

Aplikasi manajemen usaha sparepart Hj. Umiyati. Stack: React + TypeScript + Vite, Express + TypeScript, dan TiDB Cloud (MySQL-compatible).

## Status proyek

**Kode utama sudah mengalami hardening dan fitur utama tersedia, tetapi aplikasi BELUM dinyatakan siap untuk transaksi riil.** CI hijau membuktikan pemeriksaan kode/build, bukan kebenaran data pada TiDB atau keberhasilan deployment Enzonic.

Perubahan yang sudah digabung ke main:
- Pembelian wajib lunas melalui kas/bank, stok gudang, Gudang Sales/konsinyasi, penjualan eceran dan distributor, pembayaran/alokasi, retur, pengeluaran, jurnal dan laporan.
- Hardening autentikasi/sesi, histori, rekonsiliasi kas fisik, audit dan pembatasan akses.
- Klaim kekurangan barang yang wajib terkait nota titipan; jumlah klaim aktif dibatasi terhadap jumlah yang diserahkan.
- Impor/matching mutasi bank CSV. Matching bersifat informasional dan tidak otomatis membuat jurnal.
- HPP dihitung dari rata-rata biaya stok pada lokasi asal untuk penjualan eceran, pengiriman titipan, retur titipan dan penyesuaian stok.
- Nilai persediaan dashboard berasal dari nilai pergerakan stok per lokasi, termasuk stok rusak.
- Jurnal manual tidak dapat mengubah akun kontrol kas/bank (seluruh 110x/111x), persediaan, piutang (1200/1210), dan utang (2100) secara langsung. Akun kas/bank tambahan memakai subledger unik 1100–1109 dan 1110–1119.
- Retur pembelian selalu menjadi piutang retur pemasok pada akun 1210 sebesar nilai retur penuh. `payable_offset_amount=0`; retur tidak mengurangi utang usaha 2100. Penerimaan refund dicatat hanya ketika dana benar-benar masuk ke kas/bank.
- Akun kas bertipe GENERAL dapat dipakai sebagai akun bersama untuk transaksi umum, penjualan eceran dan setoran Sales.
- Form Saldo Awal Kas/Bank yang terhubung ke jurnal dan histori; offset menggunakan akun 3900 Ekuitas Saldo Awal, bukan 3100 Modal Pemilik.
- Navigasi admin yang dikelompokkan, logo resmi PNG, dan kontrol tampil/sembunyikan password login.

Pull request utama: [#37](https://github.com/alimasum243-wq/sparepart-management/pull/37), [#30](https://github.com/alimasum243-wq/sparepart-management/pull/30), [#31](https://github.com/alimasum243-wq/sparepart-management/pull/31), [#32](https://github.com/alimasum243-wq/sparepart-management/pull/32), [#34](https://github.com/alimasum243-wq/sparepart-management/pull/34), [#35](https://github.com/alimasum243-wq/sparepart-management/pull/35), [#36](https://github.com/alimasum243-wq/sparepart-management/pull/36), [#6](https://github.com/alimasum243-wq/sparepart-management/pull/6), [#7](https://github.com/alimasum243-wq/sparepart-management/pull/7), [#8](https://github.com/alimasum243-wq/sparepart-management/pull/8), [#9](https://github.com/alimasum243-wq/sparepart-management/pull/9), [#10](https://github.com/alimasum243-wq/sparepart-management/pull/10), [#11](https://github.com/alimasum243-wq/sparepart-management/pull/11), [#12](https://github.com/alimasum243-wq/sparepart-management/pull/12), [#13](https://github.com/alimasum243-wq/sparepart-management/pull/13), [#14](https://github.com/alimasum243-wq/sparepart-management/pull/14), [#15](https://github.com/alimasum243-wq/sparepart-management/pull/15), [#16](https://github.com/alimasum243-wq/sparepart-management/pull/16), [#17](https://github.com/alimasum243-wq/sparepart-management/pull/17), [#18](https://github.com/alimasum243-wq/sparepart-management/pull/18), [#20](https://github.com/alimasum243-wq/sparepart-management/pull/20), [#21](https://github.com/alimasum243-wq/sparepart-management/pull/21), [#22](https://github.com/alimasum243-wq/sparepart-management/pull/22), [#23](https://github.com/alimasum243-wq/sparepart-management/pull/23), [#24](https://github.com/alimasum243-wq/sparepart-management/pull/24), [#25](https://github.com/alimasum243-wq/sparepart-management/pull/25), [#26](https://github.com/alimasum243-wq/sparepart-management/pull/26).

## Status kesiapan

- **Kode dan UI:** fitur utama tersedia; hardening integritas transaksi, HPP, klaim, akun kontrol, dan saldo awal sudah masuk main.
- **CI:** PR terkait lulus pemeriksaan unit test, pemeriksaan statis, TypeScript, dan build sebelum merge. Periksa ulang workflow pada commit main terbaru sebelum deployment.
- **Database:** pengguna melaporkan migrasi 001–025 sudah dijalankan dan empat tabel migrasi 025 sudah dikonfirmasi ada. Tidak ada akses langsung untuk memverifikasi seluruh schema/data saat ini.
- **Migration 026:** pengguna melaporkan berhasil dijalankan pada 2026-11-29; tabel batch, tiga kolom referensi saldo awal, dan akun 3900 Ekuitas Saldo Awal telah dikonfirmasi oleh pengguna.
- **Migration 027:** pengguna melaporkan struktur telah diterapkan dan diverifikasi di TiDB pada 2026-11-29: akun 1210, kolom `payable_offset_amount`/`supplier_credit_amount`, serta tabel `supplier_credit_notes` dan `supplier_credit_settlements`. Nilai kebijakan: `payable_offset_amount=0` dan `supplier_credit_amount=total`. Jangan jalankan ulang migration pada database yang sudah menerapkannya.
- **Integritas runtime:** rekonsiliasi jurnal, stok, persediaan GL, piutang/utang, dan saldo kas terhadap data aktual TiDB belum dibuktikan. Gunakan `docs/TIDB_TRANSACTION_INTEGRITY_AUDIT.sql`, terutama pemeriksaan 8 dan 18.
- **Keamanan:** pemeriksaan kode dan role checks sudah diperkuat; uji IDOR lintas distributor, rate limit pada deployment, dan cookie/TLS/CORS runtime tetap perlu.
- **Fitur yang masih kurang:** OTP lupa password/self-service ganti password, laporan arus kas, saldo awal khusus piutang/utang, serta integrasi test transaksi penuh terhadap TiDB.
- **Backup dan pemulihan:** backup terjadwal dan uji restore ke database terisolasi belum dibuktikan.
- **Deployment:** merge ke GitHub main tidak membuktikan Enzonic sudah build atau live menampilkan versi terbaru. Status deployment live belum terverifikasi.
- **UAT:** pengujian pemilik/Sales di desktop dan HP, termasuk nota cetak/PDF, belum ditandatangani.

**Jangan gunakan untuk transaksi riil sebelum gate di docs/PRODUCTION_READINESS_EXECUTION_PLAN.md ditutup dan pemilik menyetujui hasilnya.**

## Aturan bisnis yang menjadi acuan

- Pembelian pabrik wajib dibayar lunas saat dicatat melalui kas atau bank; transaksi menambah stok, mengurangi kas/bank, dan tidak membentuk utang supplier.
- Pengiriman ke Sales adalah perpindahan stok titipan, bukan penjualan.
- Penjualan Sales baru diakui setelah laporan disetujui pemilik.
- Pembayaran Sales dialokasikan ke piutang; setoran sebagian diperbolehkan dan sisa tetap menjadi piutang. Setoran melebihi piutang terbuka ditolak; uang muka distributor tidak digunakan.
- Harga distributor dan harga eceran dipisahkan. Harga eceran dapat diinput manual saat transaksi.
- Akun Sales hanya boleh melihat data miliknya dan tidak boleh melihat harga beli/HPP pabrik.
- Admin memasukkan transaksi Sales; tidak perlu modul pelanggan umum per Sales.
- Retur, pembayaran, stok, piutang/utang, kredit retur pemasok, dan jurnal harus saling terhubung serta dapat ditelusuri.
- Saldo kas yang sudah ada pada awal pembukuan dicatat melalui Saldo Awal Kas/Bank ke akun 3900 Ekuitas Saldo Awal; jangan dicatat ulang sebagai Setoran Modal 3100.

## Teknologi dan menjalankan lokal

- Frontend: React + TypeScript + Vite
- Backend: Node.js + Express + TypeScript
- Database: TiDB Cloud, driver mysql2
- Validasi API: Zod
- Node.js 20+; target Enzonic yang disepakati Node.js 22 LTS.

Development:
1. Backend: cd server, salin .env.example menjadi .env, isi konfigurasi lokal, lalu npm install dan npm run dev.
2. Frontend: cd client, jalankan npm install dan npm run dev.
3. Jangan commit .env, password, connection string, atau token.

## Migrasi database

Jangan menjalankan ulang migrasi lama secara otomatis.
- Migrasi 001–024 dilaporkan sudah dijalankan oleh pengguna.
- Migrasi 025 dilaporkan sudah dijalankan dan tabel distributor_shortage_claims, distributor_shortage_claim_items, bank_statement_imports, dan bank_statement_rows sudah dikonfirmasi ada. Jangan jalankan ulang tanpa alasan.
- Migrasi 026 ada di server/migrations/026_opening_cash_balances.sql; jalankan setelah preflight schema. File terbaru juga menambahkan akun 3900 Ekuitas Saldo Awal. Jika versi awal 026 sudah dijalankan, rerun file terbaru aman untuk menambahkan akun 3900 dan memastikan struktur yang belum ada.

Dokumen audit:
- docs/TIDB_MIGRATION_AUDIT_HANDOFF.md
- docs/TIDB_PREFLIGHT_AUDIT.sql
- docs/TIDB_TRANSACTION_INTEGRITY_AUDIT.sql
- docs/TIDB_MIGRATION_ORDER_REVIEW.md
- docs/TIDB_MIGRATION_STATEMENT_REVIEW.md

## Deployment Enzonic

Panduan build dan environment ada di DEPLOY_ENZONIC.md. Merge ke GitHub main tidak dengan sendirinya membuktikan Enzonic sudah selesai build atau live sudah menampilkan versi terbaru. Verifikasi deployment dan smoke test tetap wajib.

## Gate sebelum operasional

1. CI/build hijau pada commit final yang tepat.
2. Migrasi/schema diverifikasi pada database yang benar.
3. Tes transaksi, rollback, duplicate/retry, concurrency, dan akses lintas akun lulus.
4. Stok, kas/bank, piutang/utang, subledger, jurnal, neraca, laporan, dan ekspor direkonsiliasi.
5. Backup dan restore diuji pada target terisolasi.
6. Environment Enzonic, TLS, cookie, CORS, secrets, monitoring, dan rollback diverifikasi.
7. UAT pemilik dan Sales di HP/desktop, termasuk nota cetak/PDF, selesai.
8. Pemilik menyetujui bukti dan risiko yang tersisa.
