# Audit Lanjutan — Status Main dan Sisa Pekerjaan

Tanggal pembaruan: 2026-11-29  
Branch: `main`  
Status: **BLOCKED untuk transaksi riil; kode operasional sudah luas, penerimaan runtime belum selesai.**

## Perubahan yang sudah ada di main

- PR #1, #3, #4, #5, #6, #7, dan #8 telah digabung.
- Alur utama yang tersedia pada kode: pembelian dan utang supplier, persediaan per lokasi, pengiriman konsinyasi ke Sales, laporan penjualan Sales dan approval, penjualan retail, pembayaran, alokasi pembayaran, retur, pengeluaran, kas/modal/prive/transfer, jurnal, histori dan laporan.
- Hardening autentikasi/sesi, kontrol akses, audit log, rekonsiliasi kas fisik, dan pembatasan periode akuntansi tersedia di source.
- Klaim kekurangan Sales, impor statement bank CSV dan pencocokan jurnal, serta analisis kontribusi investor tersedia pada source dan UI.
- Navigasi telah dikelompokkan; logo resmi PNG digunakan; ikon tampil/sembunyikan password login sudah digabung.
- Pemeriksaan CI PR #8 berhasil. Build dan type-check untuk commit dokumentasi terakhir juga berhasil; pemeriksaan CI unit-test/lint/type-check telah lulus dan langkah build sedang/baru saja dijalankan. Selalu cek status run untuk SHA yang tepat sebelum rilis.

## Batasan yang ditemukan pada fitur baru

### 1. Klaim kekurangan Sales

- Sales dapat mengajukan klaim; owner dapat menyetujui atau menolak.
- Persetujuan menghitung batas biaya maksimal berdasarkan HPP snapshot × jumlah yang disetujui.
- **Persetujuan saat ini hanya menyimpan nilai klaim dan status.** Endpoint secara eksplisit menyatakan belum membuat jurnal/tagihan otomatis.
- Settlement hanya memperbarui akumulasi nominal/status klaim dan audit log; belum mengurangi piutang Sales atau mencatat penerimaan kas/bank.
- Sebelum melengkapi posting, pemilik harus menyetujui kebijakan akuntansi: apakah nilai klaim menjadi piutang Sales, bagaimana akun lawannya, dan apakah pembayaran dipotong dari setoran atau diterima terpisah.

### 2. Rekonsiliasi mutasi bank

- UI CSV, preview, import, pencegahan fingerprint duplikat, saran matching, dan konfirmasi manual tersedia.
- Matching mencocokkan akun bank, nilai, status jurnal POSTED, dan tanggal dalam rentang ±3 hari.
- **Matching hanya menandai baris statement sebagai MATCHED dan mencatat audit.** Tidak membuat atau mengubah jurnal. Ini tepat untuk proses verifikasi, tetapi belum merupakan rekonsiliasi saldo penuh dengan daftar unmatched/selisih dan saldo akhir bank.
- Migration 025 diperlukan. Parser CSV perlu diuji dengan variasi format bank Indonesia/luar negeri, delimiter, tanda negatif, tanggal, desimal, saldo berjalan, file besar, dan baris rusak.

### 3. Laporan kontribusi investor

- UI/API menyajikan Retail vs Sales, omzet, retur, HPP snapshot, biaya yang dialokasikan, kontribusi, serta drill-down transaksi/item.
- Laporan sendiri menyatakan belum mencakup biaya yang belum dialokasikan, pembelian/utang supplier, modal, pajak, dan penarikan investor.
- Karena itu laporan ini **bukan laporan laba bersih final, neraca pemodal, atau laporan pajak**. Harus direkonsiliasi dengan GL dan dilengkapi sebelum dijadikan laporan final pemodal.

## Database dan migrasi

- Pemilik sebelumnya melaporkan migration 019–024 sudah dijalankan. Tidak ada akses langsung untuk verifikasi schema/data.
- Migration 025 ada di `server/migrations/025_shortage_claims_bank_statement_reconciliation.sql`. Belum ada bukti bahwa migration 025 sudah diterapkan pada TiDB.
- Jangan menjalankan migration 025 atau migration lain pada database live sebelum backup, pemeriksaan schema aktual, review kompatibilitas TiDB, dan uji pada database terisolasi.
- Tidak ada SQL atau transaksi live yang dijalankan dalam audit ini.

## Pengujian dan bukti

| Area | Status |
|---|---|
| Build/typecheck pada PR #8 | PASS |
| Unit test helper simulasi klaim/bank/kontribusi | Ada di repo; bukan tes database |
| Static review autentikasi dan sesi | REVIEWED; runtime belum dibuktikan |
| Isolasi data antar Sales / IDOR | Runtime NOT RUN |
| Posting transaksi, rollback, retry, idempotensi | NOT RUN pada TiDB |
| Concurrency dan overselling | NOT RUN pada TiDB |
| Rekonsiliasi stok, subledger, jurnal, GL, neraca dan laporan | NOT RUN end-to-end |
| Parser/import bank dan matching | UI/API ada; acceptance test NOT RUN |
| Klaim kekurangan dan settlement | UI/API ada; integrasi akuntansi belum lengkap |
| Backup dan restore | NOT RUN |
| UAT HP/desktop dan cetak/PDF | NOT RUN menyeluruh |
| Deployment Enzonic live | Belum diverifikasi |

## Urutan penyelesaian

1. Selesaikan keputusan akuntansi klaim kekurangan Sales sebelum menambahkan posting piutang/jurnal.
2. Uji migration 025 dan seluruh migrasi yang belum terverifikasi pada TiDB terisolasi.
3. Tambahkan tes integrasi untuk pembelian, transfer stok ke Sales, laporan/approval, retur, pembayaran, kas/bank, pengeluaran, dan jurnal; sertakan rollback, duplicate/retry, dan concurrency.
4. Uji isolasi role/IDOR dengan minimal dua akun Sales.
5. Rekonsiliasi stok per lokasi, piutang/utang, kas/bank, subledger, jurnal, neraca saldo, laporan, dan ekspor.
6. Lengkapi laporan pemodal dan slip transaksi yang masih kurang; pastikan angka berasal dari transaksi posted dan jelaskan biaya belum dialokasikan.
7. Buktikan backup/restore pada database terisolasi.
8. UAT pemilik dan Sales dari HP serta desktop, termasuk print/PDF dan reprint.
9. Verifikasi environment, build dan deployment Enzonic; smoke test tanpa memasukkan transaksi riil.
10. Pemilik menyetujui bukti akhir sebelum aplikasi dipakai untuk operasional.

**Aturan status:** kode yang tersedia tidak otomatis berarti fitur diterima. Jangan menandai fitur sebagai selesai sebelum ada hasil uji yang dapat diulang dan bukti rekonsiliasi.
