# AGENTS.md — Sparepart Management

## Aturan awal sesi
1. Gunakan `docs/CURRENT_STATE.md` sebagai referensi bila tersedia; jika hilang, buat/perbarui langsung tanpa menghentikan pekerjaan.
2. DILARANG membaca `docs/archive/` atau mengulang analisis penuh repo kecuali Owner meminta secara eksplisit.
3. Jangan mengulang analisis bisnis/akunting yang sudah diputuskan. Ikuti status dan urutan pada `docs/CURRENT_STATE.md`.
4. Ruang lingkup PR ditentukan instruksi Owner; beberapa item yang diminta eksplisit boleh diselesaikan dalam satu PR.
5. State file hilang bukan blocker: AI wajib membuat/memperbarui `docs/CURRENT_STATE.md` dan laporan. Klaim test/release harus berdasarkan bukti aktual.

## Batas perubahan
- Kerjakan hanya scope item [NEXT]. Jangan mengubah fitur di luar scope.
- Pertahankan struktur modular dan gaya kode yang ada. Gunakan perubahan terkecil yang aman.
- Jangan mengklaim menjalankan command, test, migrasi, deployment, atau verifikasi yang tidak benar-benar dilakukan.
- Jangan menyentuh TiDB Cloud atau menjalankan SQL terhadap database tanpa instruksi dan persetujuan eksplisit Owner.
- Simpan satu laporan ringkas per PR di `docs/reports/`, mencakup item, file, test, hasil, dan blocker.

## 7 aturan bisnis non-negotiable
1. Stok yang dikirim ke Sales adalah **konsinyasi**, bukan penjualan langsung.
2. Transaksi Sales baru dicatat setelah laporan Sales disetujui **Owner**.
3. Setoran Sales mengurangi piutang akun Sales terkait; tolak setoran yang melebihi piutang terbuka.
4. Akun Sales tidak boleh melihat HPP/COGS atau harga beli pabrik. Pembatasan wajib di backend, bukan sekadar UI.
5. Retur pembelian membuat piutang pemasok pada akun **1210**; jangan meng-offset utang pemasok.
6. Saldo awal kas/bank diposting ke ekuitas akun **3900**, bukan modal disetor biasa.
7. Jaga data, histori, alur kerja, dan batas akses **Hj. Umiyati**; jangan merusak atau menghapus data yang sudah ada.

## Keamanan database dan multi-tenant
- `tenant_id` hanya boleh berasal dari konteks tepercaya server/database setelah autentikasi; jangan percaya body, query, params, browser, atau input klien.
- Jangan pernah rerun migration **027**.
- Jangan mengubah migrasi historis **001–032**. Perubahan skema baru harus memakai migrasi baru yang terpisah dan ditinjau.
- Perubahan kode, test, migrasi `.sql`, dan `docs/` di GitHub tidak memerlukan konfirmasi Owner; langsung push branch/PR.
- Konfirmasi Owner hanya diperlukan saat eksekusi SQL ke database produksi TiDB; backup dan rencana pemulihan tetap diwajibkan.
- Semua query baru/refactor wajib membatasi SELECT, JOIN, INSERT, UPDATE, dan DELETE dengan `tenant_id`.
- Jangan menganggap tenant selain tenant 1 siap digunakan sebelum seluruh isolasi dan provisioning selesai serta tervalidasi.

## Pemeriksaan
- Jalankan typecheck dan test sesuai package yang disentuh; ikuti perintah CI repo.
- Laporkan hasil aktual secara eksplisit, termasuk kegagalan dan test yang tidak dapat dijalankan.
