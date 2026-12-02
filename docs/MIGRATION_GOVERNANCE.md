# Tata Kelola Migrasi Database

## Status dan keputusan dasar

- Direktori migrasi resmi untuk perubahan baru adalah `server/migrations/`.
- `database/migrations/` adalah arsip/artefak historis. Jangan menjalankan isinya sebagai jalur migrasi kedua.
- Migrasi historis `001`–`030` dipertahankan apa adanya. Jangan mengganti nama, mengurutkan ulang, mengedit, atau menjalankannya ulang untuk menghilangkan bentrokan nomor.
- `031_tenant_domain_isolation.sql` adalah migrasi baru khusus Phase 2, berstatus REVIEW ONLY dan wajib diterapkan manual setelah backup serta review; jangan menganggapnya sudah tercatat atau diterapkan hanya karena ada di repository.
- Bentrokan nomor `004` dan `005` merupakan warisan historis. Nama file lengkap menjadi identitas migrasi. Urutan deterministiknya berdasarkan nomor lalu nama file.
- Migrasi Phase 2 berikutnya bernomor `032` dan `033`; migrasi baru setelah batch ini harus memakai nomor tiga digit berikutnya yang unik dan berurutan, tanpa nomor lompat.
- Jangan menambahkan batas kuota transaksi FREE atau mengubah aturan operasional bisnis utama melalui pembenahan migrasi ini.

## Ledger `schema_migrations`

`server/scripts/migrate.mjs` mengelola ledger dengan checksum SHA-256 dan status:

- `APPLIED`: file berhasil diterapkan atau sudah diverifikasi dan dicatat sebagai baseline.
- `RUNNING`: proses terputus ketika migrasi sedang berjalan; perlu audit manual.
- `FAILED`: eksekusi gagal. Jangan langsung mengulang.
- `BASELINED` pada kolom `execution_type`: hanya mencatat bahwa migrasi lama sudah ada di database; bukan bukti otomatis bahwa skema cocok.

Perintah:

```bash
cd server
npm run db:migrate -- status
npm run db:migrate -- baseline --files=nama_file_yang_sudah_diverifikasi.sql --confirm-existing-schema
npm run db:migrate -- apply
```

### Peringatan penting sebelum baseline produksi

1. Ambil backup TiDB Cloud dan pastikan pemulihannya memungkinkan.
2. Cocokkan struktur produksi dengan hasil migrasi historis satu per satu (minimal `SHOW CREATE TABLE`, kolom, indeks, dan objek terkait). Periksa juga migrasi yang pernah dijalankan manual.
3. Pastikan tidak ada migrasi lama yang belum diterapkan atau perubahan manual yang belum tercermin di repository.
4. Jalankan `status` terlebih dahulu. Baseline tidak boleh dijalankan hanya karena nomor migrasi sudah ada di GitHub.
5. Baseline harus menyebutkan nama file secara eksplisit. Jalankan hanya untuk file yang seluruh efeknya sudah diverifikasi di database. Jangan memakai daftar otomatis berdasarkan nomor.
6. `008_inventory_adjustments.sql` diketahui belum sepenuhnya tercermin di produksi karena tabel induk `inventory_adjustments` pernah ditemukan tidak ada. Jangan baseline file 008 sebelum seluruh efeknya direkonsiliasi. Setelah verifikasi dan perbaikan manual, perintah baseline untuk file 008 juga wajib menyertakan `--confirm-008-reconciled`. Migration 031 yang membuat tabel tersebut tetap perlu review dan persetujuan tersendiri.
7. Migration 031 belum boleh dicatat sebagai baseline karena belum dijalankan di produksi.
8. Migration 032 membuat tabel tambahan `tenant_audit_rule_settings` dan menyiapkan satu baris pengaturan per tenant tanpa mengubah tabel legacy `audit_rule_settings`. Migration 032 bergantung pada migration 031 dan hanya boleh diterapkan setelah 031 selesai serta diverifikasi.
9. Periksa ulang `status` setelah setiap batch baseline.

Jangan menjalankan baseline pada produksi sebelum audit skema dan persetujuan Owner. Tool tidak dapat menyimpulkan bahwa migrasi historis benar-benar pernah diterapkan hanya dari keberadaan file.

### Kompatibilitas ledger TiDB produksi

Snapshot TiDB produksi memakai bentuk legacy `schema_migrations(version, checksum, applied_at, applied_by, notes)`. Runner membaca bentuk ini untuk `status` dan mendukung baseline eksplisit dengan menyimpan nama file pada kolom `version`. Runner **menolak `apply` otomatis** pada bentuk legacy karena ledger tersebut tidak memiliki status RUNNING/FAILED untuk mengamankan DDL TiDB yang dapat commit parsial.

Jangan menambah atau mengganti kolom ledger produksi secara otomatis. Sebelum mengaktifkan `apply`, siapkan migrasi ledger tersendiri, verifikasi dampaknya, dan uji pada salinan database. Sampai saat itu, file bertanda REVIEW ONLY diterapkan manual setelah review, diverifikasi, lalu dicatat dengan baseline eksplisit. Baseline hanya mencatat; tidak menjalankan SQL.

## Menambahkan dan menerapkan migrasi baru

1. Buat satu file baru di `server/migrations/` dengan nomor berikutnya yang belum digunakan, mulai `032`.
2. Jangan mengubah file migrasi yang sudah tercatat. Buat migrasi korektif baru.
3. Tinjau SQL untuk kompatibilitas TiDB, kondisi awal/akhir, dampak data, indeks, dan kemungkinan DDL parsial.
4. Jalankan `npm run db:migrate -- status`.
5. Setelah backup, review, dan persetujuan Owner, jalankan `npm run db:migrate -- apply`.
6. Jalankan verifikasi skema dan alur aplikasi sesudah migrasi.

Runner memakai advisory lock agar dua proses tidak menerapkan migrasi bersamaan. Runner juga memeriksa checksum, menolak migrasi historis yang belum di-baseline, dan tidak otomatis mengulang migrasi gagal.

## Batasan TiDB

DDL TiDB dapat melakukan commit secara otomatis dan sebagian perubahan dapat tetap ada ketika sebuah file gagal di tengah jalan. Karena itu runner mencatat `RUNNING`/`FAILED` dan menghentikan proses. Operator harus memeriksa kondisi database dan menyusun langkah pemulihan khusus; jangan menghapus baris ledger atau mengulang file secara membabi buta.

## Ruang lingkup saat ini

Folder `database/migrations/` berisi artefak SQL historis terpisah (termasuk `002_distributor_accounting_foundation.sql`) yang tidak otomatis dijalankan atau dimasukkan ke baseline. Status penerapannya harus direkonsiliasi terpisah sebelum dianggap tercakup ledger.


Perubahan ini menyiapkan tata kelola dan alat pencatatan. Ia tidak menjalankan migrasi `030` atau `031`, tidak mengubah database produksi, tidak melakukan deploy, dan tidak membuktikan bahwa skema produksi sudah sinkron. Migrasi `031` tetap memerlukan audit TiDB dan persetujuan Owner tersendiri.
