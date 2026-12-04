# GO-LIVE Runbook — TiDB & Transaksi

Dokumen ini adalah urutan kerja pemilik untuk menguji sistem sebelum transaksi nyata. **Status gate tetap BLOCKED sampai hasil, bukti, dan persetujuan pemilik dicatat pada `docs/PRELAUNCH_FINAL_GATE.md`.** CI tidak menggantikan uji database, restore, rekonsiliasi, atau penerimaan bisnis.

## 0. Aturan berhenti

- Gunakan database uji/clone TiDB dan akun uji. Jangan melakukan simulasi transaksi pada database produksi berisi transaksi nyata.
- Ambil backup terverifikasi sebelum perubahan data uji dan sebelum perubahan skema apa pun. Simpan waktu, ID backup, target restore, dan penanggung jawab.
- Jangan jalankan ulang migrasi historis untuk “memastikan”. **Jangan jalankan ulang migrasi 027.** Migrasi 026/027 diverifikasi lewat metadata skema read-only di bawah. Jika objek wajib hilang, berhenti dan minta rencana perbaikan aditif yang ditinjau; jangan replay file migrasi.
- Jangan menghapus transaksi/jurnal/stock movement langsung dengan SQL. Bersihkan hanya data uji yang teridentifikasi melalui alur void/cancel resmi dan verifikasi dampaknya. Jika tidak tersedia, biarkan data uji pada clone lalu buang clone setelah bukti disimpan.
- Catat setiap langkah: tanggal/waktu, tester, commit aplikasi, target TiDB/versi, ID transaksi, hasil yang diharapkan/aktual, selisih, dan tautan/screenshot bukti.

## 1. Preflight TiDB — read-only

1. Buka TiDB Cloud SQL Editor, pilih cluster dan database yang benar (database aplikasi yang dilaporkan bernama `sparepart_db`). Jalankan `SELECT DATABASE(), VERSION(), NOW();` dan simpan hasilnya. Pastikan bukan cluster/DB produksi saat simulasi.
2. Buka `docs/TIDB_PREFLIGHT_AUDIT.sql`. Jalankan query read-only secara berurutan. Query pertama/daftar `information_schema.TABLES` menjadi gerbang; bila tabel dasar belum ada, jangan jalankan query lanjutan yang mereferensikan tabel itu. Simpan seluruh result set dan periksa status `MISSING`, kolom, indeks, duplikasi, dan jumlah baris.
3. Verifikasi migrasi 026 — **tanpa menjalankan DDL 026**. Jalankan query berikut. Hasil harus menunjukkan semua objek/kolom/indeks yang diminta tersedia dan akun 3900 aktif bertipe EQUITY.

```sql
SELECT TABLE_NAME
FROM information_schema.TABLES
WHERE TABLE_SCHEMA=DATABASE()
  AND TABLE_NAME='opening_balance_batches';

SELECT TABLE_NAME,COLUMN_NAME
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA=DATABASE()
  AND (
    (TABLE_NAME='opening_balance_batches' AND COLUMN_NAME IN ('status','cash_account_id','ledger_account_id','balance_date','amount','journal_entry_id'))
    OR (TABLE_NAME='opening_balances' AND COLUMN_NAME IN ('batch_id','journal_entry_id','created_by_user_id'))
  )
ORDER BY TABLE_NAME,COLUMN_NAME;

SELECT TABLE_NAME,INDEX_NAME
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA=DATABASE()
  AND (
    (TABLE_NAME='opening_balance_batches' AND INDEX_NAME IN ('uq_opening_balance_batch_code','uq_opening_balance_cash_account','uq_opening_balance_ledger_account','uq_opening_balance_journal'))
    OR (TABLE_NAME='opening_balances' AND INDEX_NAME IN ('uq_opening_balance_batch_account','idx_opening_balances_journal'))
  )
GROUP BY TABLE_NAME,INDEX_NAME
ORDER BY TABLE_NAME,INDEX_NAME;

SELECT account_code,account_name,account_type,is_active
FROM accounts WHERE account_code='3900';
```

   Pemeriksaan lengkap: tabel `opening_balance_batches`, kolom tambahan `opening_balances`, indeks unik batch/cash-account/ledger-account/journal dan batch-account, serta akun `3900 Ekuitas Saldo Awal` aktif. Migrasi 026 dilaporkan pemilik pernah berhasil; laporan itu bukan verifikasi langsung pada sesi ini. Cocokkan hasil query saat ini sebelum input saldo.

4. Verifikasi migrasi 027 — **jangan jalankan ulang `server/migrations/027_supplier_return_credit_notes.sql` dalam kondisi apa pun pada database yang sudah menerimanya**. Query berikut hanya membaca metadata dan akun:

```sql
SELECT TABLE_NAME
FROM information_schema.TABLES
WHERE TABLE_SCHEMA=DATABASE()
  AND TABLE_NAME IN ('supplier_credit_notes','supplier_credit_settlements');

SELECT TABLE_NAME,COLUMN_NAME
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA=DATABASE()
  AND (
    (TABLE_NAME='purchase_returns' AND COLUMN_NAME IN ('payable_offset_amount','supplier_credit_amount'))
    OR (TABLE_NAME='supplier_credit_notes' AND COLUMN_NAME IN ('credit_code','supplier_id','purchase_return_id','original_amount','remaining_amount','status'))
    OR (TABLE_NAME='supplier_credit_settlements' AND COLUMN_NAME IN ('settlement_code','credit_note_id','supplier_id','settlement_type','cash_account_id','settlement_date','amount','status','journal_entry_id'))
  )
ORDER BY TABLE_NAME,COLUMN_NAME;

SELECT account_code,account_name,account_type,is_active
FROM accounts WHERE account_code='1210';

SELECT TABLE_NAME,INDEX_NAME
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA=DATABASE()
  AND TABLE_NAME IN ('supplier_credit_notes','supplier_credit_settlements')
GROUP BY TABLE_NAME,INDEX_NAME
ORDER BY TABLE_NAME,INDEX_NAME;
```

   Harus ada dua tabel kredit pemasok, dua kolom pada `purchase_returns`, indeks unik/kunci utama yang didefinisikan migrasi, dan akun `1210 Piutang Retur Pemasok` aktif bertipe ASSET. Cocokkan juga `payable_offset_amount=0` dan `supplier_credit_amount=total` untuk retur yang telah diposting. Status 027 sebelumnya dilaporkan pemilik telah diterapkan dan diverifikasi; tetap gunakan hasil read-only saat ini sebagai bukti aktual. Jika ada yang hilang/berbeda, STOP dan eskalasi; jangan mengeksekusi ulang 027.

5. Pastikan akun kas/bank aktif dan terhubung ke akun GL yang benar, periode uji berstatus OPEN, satu lokasi gudang aktif tersedia, dan master produk/pemasok/distributor uji telah diperiksa. Pastikan variabel Enzonic `ENABLE_SHORTAGE_CLAIMS=false`; fitur klaim harus tetap nonaktif sampai perlakuan stok, piutang, kas, dan jurnal disepakati serta diuji.

## 2. Persiapan skenario uji

- Jalankan hanya pada clone/DB uji dengan data sintetis yang diberi penanda `UAT` dan tanggal uji yang disepakati.
- Siapkan akun kas operasional, produk dengan HPP dan harga valid, pemasok, distributor, serta user pemilik dan Sales uji.
- Simpan saldo awal fisik, daftar SKU/qty/HPP awal, dan saldo piutang awal sebagai baseline. Pastikan tidak ada transaksi/jurnal uji lama yang akan menggandakan hasil.
- Ambil backup/restore point sebelum mulai. Catat backup ID dan lakukan restore rehearsal ke target terisolasi; verifikasi login aplikasi, schema, jumlah baris, stok, kas, piutang, dan total jurnal setelah restore.

## 3. Urutan uji transaksi wajib

Gunakan tanggal dalam periode akuntansi OPEN. Simpan nomor dokumen setiap langkah. Nominal berikut adalah skenario standar, bukan data yang boleh langsung dimasukkan ke database produksi.

1. **Saldo awal kas:** catat saldo awal kas sebesar **Rp40.000.000** melalui fitur saldo awal kas/bank. Debit akun kas 110x dan kredit **3900 Ekuitas Saldo Awal**. Jangan gunakan akun 3100 dan jangan catat ulang sebagai Setoran Modal reguler. Pastikan batch dan jurnal terhubung satu kali.
2. **Dua pembelian tunai:** posting pembelian pertama **Rp22.310.000**, lalu pembelian kedua **Rp15.025.000**, keduanya dibayar dari akun kas yang sama. Dengan asumsi tidak ada arus kas lain, saldo kas yang diharapkan adalah **Rp2.665.000** (Rp40.000.000 − Rp22.310.000 − Rp15.025.000). Verifikasi mutasi kas dan GL sama, pembelian tidak menggandakan hutang pemasok, serta HPP/stock movement bertambah sesuai barang diterima.
3. **Stok awal/penyesuaian:** masukkan kuantitas dan nilai stok awal melalui **Stock Opname & Adjustment** dengan alasan dan bukti fisik. Jangan membuat jurnal manual langsung ke akun 1300 dan jangan menginput kuantitas yang sama dua kali. Cocokkan kartu stok, lokasi gudang, nilai persediaan, dan jurnal penyesuaian.
4. **Penjualan retail:** lakukan penjualan dari kasir retail; verifikasi harga retail, qty, stok gudang, penerimaan kas, HPP, dan jurnal terposting atomik.
5. **Retur penjualan retail:** retur sebagian/seluruh item dari transaksi uji; verifikasi batas qty retur, stok kembali, refund/kas, HPP balik, dan jurnalnya. Pastikan retur duplikat/berlebih ditolak.
6. **Retur pembelian:** retur barang ke pemasok dari pembelian uji. Pastikan nilai retur masuk sebagai piutang retur pemasok akun **1210**, `payable_offset_amount=0`, dan tidak mengurangi hutang pemasok 2100. Uji penerimaan refund aktual ke kas/bank dan settlement kredit; jangan menguji offset pembelian baru karena kebijakan itu tidak didukung.
7. **Pengiriman konsinyasi:** kirim stok ke gudang Sales. Pastikan perpindahan lokasi stok tidak diakui sebagai penjualan, pendapatan, piutang, atau jurnal penjualan pada saat pengiriman.
8. **Laporan penjualan Sales:** Sales mengirim laporan sell-through untuk sebagian stok yang dikirim. Pastikan laporan masih SUBMITTED dan belum membukukan stok/piutang/jurnal sampai pemilik menyetujuinya.
9. **Approval pemilik:** setujui laporan satu kali. Verifikasi stok distributor berkurang, piutang Sales bertambah, HPP snapshot digunakan, dan jurnal hanya terbentuk satu kali. Ulangi request approval pada dokumen yang sama; request kedua harus ditolak/tidak menambah posting.
10. **Setoran parsial:** ajukan setoran lebih kecil dari piutang terbuka, verifikasi setelah diverifikasi pemilik bahwa alokasi mengurangi piutang sesuai nominal dan saldo sisanya benar.
11. **Setoran berlebih:** ajukan nominal lebih besar dari piutang tersisa. Sistem harus menolak; tidak boleh ada kelebihan kas, unapplied advance, atau jurnal ganda. Simpan response/error sebagai bukti.
12. **Periode CLOSED:** pada periode uji terpisah, tutup periode lalu coba posting transaksi bertanggal dalam periode tersebut (pembelian/retur/penjualan/approval yang relevan). Semua mutasi posting harus ditolak dan tidak boleh meninggalkan row parsial, stock movement, atau journal.
13. **Konkurensi:** gunakan dua sesi/browser dan dua user/request bersamaan pada SKU/lokasi yang sama untuk transaksi stok atau approval dokumen yang sama. Harus hanya satu operasi yang berhasil memposting; operasi kedua harus melihat stok/status terbaru dan gagal aman. Verifikasi tidak ada oversell, movement ganda, receivable ganda, atau journal ganda.

**Lulus skenario:** semua dokumen memiliki status/nomor yang tepat, stok dan kas sesuai, posting satu kali, periode tertutup memblokir transaksi, dan tidak ada selisih tanpa penjelasan. Jika satu saja gagal, hentikan pengujian berikutnya dan simpan bukti.

## 4. Postflight audit dan rekonsiliasi

1. Buka `docs/TIDB_TRANSACTION_INTEGRITY_AUDIT.sql`. Pastikan semua tabel/kolom yang dirujuk tersedia; jalankan pada DB uji setelah transaksi di atas. Script ini SELECT-only.
2. Periksa hasil inti:
   - Trial Balance: total debit = total kredit, selisih **Rp0,00**; tidak ada jurnal posted tanpa baris/tidak seimbang atau sumber posting duplikat.
   - Kas/bank: saldo akun kas fisik/subledger = saldo GL per akun; saldo akhir skenario pembelian harus Rp2.665.000 sebelum transaksi lain. Cocokkan saldo awal + penerimaan − pembayaran ± transfer.
   - Piutang Sales: approved sales − retur posted − alokasi setoran verified = subledger piutang; cocokkan dengan akun GL **1200**, selisih Rp0,00.
   - Piutang retur pemasok: nota kredit awal − refund settlement = saldo terbuka; cocokkan dengan akun GL **1210**, tidak ada offset ke akun 2100.
   - Persediaan: kuantitas per SKU/lokasi tidak negatif; nilai stock movement sama dengan saldo akun persediaan **1300**, selisih Rp0,00. Cocokkan juga average cost dan lokasi titipan.
   - Saldo awal: batch/jurnal/detail sama; kredit ekuitas masuk **3900**, bukan 3100.
3. Perhatikan query audit untuk jurnal tidak seimbang/duplikat, stok negatif, piutang, supplier credit, opening batch, dan pending transaction yang sudah memiliki jurnal. Setiap baris hasil harus dijelaskan dan ditutup sebelum gate diterima.
4. Catat seluruh angka expected vs actual, selisih, query/nomor dokumen, waktu eksekusi, tester, commit, dan screenshot/export hasil SQL. Jangan menandai checklist gate selesai hanya berdasarkan hasil CI.

## 5. Backup, restore, dan pembersihan data uji

- Sebelum input transaksi riil: buat backup TiDB penuh/snapshot melalui fasilitas provider, pastikan status sukses, catat ID/timestamp, retensi, region, dan siapa yang berhak memulihkan. Ulangi backup tepat sebelum perubahan skema/aktivasi produksi.
- Restore backup ke cluster/database terisolasi (bukan overwrite database aktif). Verifikasi schema, row counts, akun, saldo kas/bank, piutang, stok per lokasi, jurnal/Trial Balance, dan koneksi aplikasi. Simpan bukti restore.
- Sebelum menghapus data uji, ekspor daftar ID dokumen uji dan bukti postflight. Batalkan hanya lewat fitur void/cancel resmi dengan otorisasi pemilik dan pastikan reversal jurnal/movement dibuat sesuai desain.
- Jangan DELETE langsung dari tabel transaksi, journal_entries/journal_lines, stock_movements, atau audit_logs. Jangan menghapus baris master yang dipakai transaksi.
- Jika tidak ada alur pembatalan aman untuk dokumen yang sudah posted, jangan bersihkan manual; gunakan clone khusus uji dan buang clone setelah bukti disimpan.
- Setelah pembersihan, jalankan kembali audit read-only dan pastikan transaksi uji tidak tercampur dengan transaksi riil, saldo opening tidak terduplikasi, serta tidak ada jurnal/movement yatim.

## 6. Keputusan Go-Live

Go-live hanya boleh dipertimbangkan setelah seluruh checklist `docs/PRELAUNCH_FINAL_GATE.md` memiliki bukti aktual, backup/restore terbukti, seluruh rekonsiliasi selisih nol atau telah disetujui dengan alasan tertulis, uji keamanan/concurrency lulus, dan pemilik memberikan persetujuan eksplisit. CI hijau dan deployment sehat saja tidak cukup.
