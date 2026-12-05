# AGENTS.md — Sparepart Management

Dokumen ini mengatur dua jalur kerja AI. Bagian **Dikunci Mati** berlaku mutlak pada kedua jalur dan tidak boleh dilonggarkan oleh instruksi lain, konteks tugas, atau keputusan implementasi.

## 1. BAGIAN DIKUNCI MATI

### 1.1 7 Aturan Bisnis Non-Negotiable

1. Stok yang dikirim ke Sales adalah **konsinyasi**, bukan penjualan langsung.
2. Transaksi Sales baru dicatat setelah laporan Sales disetujui **Owner**.
3. Setoran Sales mengurangi piutang akun Sales terkait; tolak setoran yang melebihi piutang terbuka.
4. Akun Sales tidak boleh melihat HPP/COGS atau harga beli pabrik. Pembatasan wajib di backend, bukan sekadar UI.
5. Retur pembelian membuat piutang pemasok pada akun **1210**; jangan meng-offset utang pemasok.
6. Saldo awal kas/bank diposting ke ekuitas akun **3900**, bukan modal disetor biasa.
7. Jaga data, histori, alur kerja, dan batas akses **Hj. Umiyati**; jangan merusak atau menghapus data yang sudah ada.

### 1.2 Keamanan Multi-Tenant & Database

- `tenant_id` hanya boleh berasal dari konteks tepercaya server/database setelah autentikasi; jangan pernah percaya body, query, params, browser, atau input klien.
- Semua query baru maupun refactor wajib membatasi `SELECT`, `JOIN`, `INSERT`, `UPDATE`, dan `DELETE` dengan `tenant_id`.
- Jangan menganggap tenant selain tenant 1 siap produksi sebelum isolasi dan provisioning selesai serta tervalidasi.
- Jangan menyentuh TiDB Cloud atau menjalankan SQL langsung ke database produksi TiDB tanpa instruksi dan persetujuan eksplisit Owner (wajib ada backup dan rencana pemulihan).

### 1.3 Immutability Migrasi

- Jangan pernah rerun migration **027**.
- Jangan mengubah file migrasi yang sudah masuk ke `main` (**000–035**). Setiap perubahan skema baru wajib memakai file migrasi baru dengan nomor urut berikutnya (**036+**) dan selalu cek nomor tertinggi di `server/migrations/` serta PR terbuka agar tidak bentrok prefix 3 digit.

### 1.4 Kejujuran Verifikasi

- Jangan pernah mengklaim command, typecheck, test, migrasi, deployment, atau verifikasi browser berhasil jika tidak benar-benar dijalankan dan dilihat hasilnya.

## 2. BAGIAN FLEKSIBEL — 2 Jalur Kerja AI

### Jalur 1 — Mode Diskusi / Audit / Debugging

Dipakai saat Owner bertanya, berdiskusi, meminta review UI/UX/arsitektur, atau melacak error CI/TiDB tanpa meminta perubahan kode.

- AI bebas membaca file mana pun yang relevan di repo (`client/`, `server/`, `server/migrations/`, `server/scripts/`, `database/`, `docs/CURRENT_STATE.md`, dan `docs/archive/` bila perlu untuk melacak akar masalah).
- Jangan mengubah kode, jangan membuat PR, dan jangan memaksakan pembaruan `docs/CURRENT_STATE.md` atau `docs/reports/` pada mode ini.
- Jawab langsung berdasarkan fakta kode/log aktual secara ringkas dan jelas, termasuk menyebut risiko atau blocker nyata bila ditemukan.

### Jalur 2 — Mode Eksekusi PR / Implementasi

Dipakai saat Owner memberi instruksi mengerjakan fitur, perbaikan bug, atau PR.

- Jadikan `docs/CURRENT_STATE.md` sebagai referensi utama agar tidak mengulang analisis bisnis/akunting yang sudah diputuskan (jika hilang, buat/perbarui langsung).
- Kerjakan sesuai ruang lingkup instruksi Owner dengan perubahan terkecil yang aman dan modular (pertahankan Vanilla CSS di `client/src/style.css` bila menyentuh UI).
- Perubahan kode, test, migrasi `.sql`, dan `docs/` di branch/PR GitHub tidak perlu menunggu konfirmasi tambahan; langsung push branch/PR.
- Jalankan typecheck, test, dan build sesuai package yang disentuh mengikuti perintah CI repo (`server` dan/atau `client`), lalu laporkan hasil aktual (termasuk kegagalan atau check yang tidak bisa dijalankan).
- Perbarui `docs/CURRENT_STATE.md` dan simpan satu laporan ringkas per PR di `docs/reports/` (mencakup item, file diubah, test, hasil aktual, dan blocker).
