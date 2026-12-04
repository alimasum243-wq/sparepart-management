# Sparepart Management System

Aplikasi manajemen operasional usaha sparepart dengan frontend React + TypeScript, backend Express + TypeScript, dan database TiDB Cloud (MySQL-compatible). Backend menyajikan API sekaligus hasil build frontend dari origin yang sama.

> **Status repositori: `CODE_COMPLETE_PENDING_TIDB_GO_LIVE`.** Implementasi kode dan artefak persiapan go-live tersedia, tetapi kesiapan transaksi produksi belum terverifikasi. CI hijau tidak menggantikan pemeriksaan TiDB, UAT, rekonsiliasi, backup/restore, deployment, dan persetujuan pemilik.

## Daftar isi

- [Ruang lingkup aplikasi](#ruang-lingkup-aplikasi)
- [Teknologi dan struktur repositori](#teknologi-dan-struktur-repositori)
- [Persiapan dan pengembangan lokal](#persiapan-dan-pengembangan-lokal)
- [Perintah pemeriksaan dan build](#perintah-pemeriksaan-dan-build)
- [Konfigurasi lingkungan](#konfigurasi-lingkungan)
- [Database dan migrasi](#database-dan-migrasi)
- [Aturan operasional dan akuntansi](#aturan-operasional-dan-akuntansi)
- [Status go-live dan batasan produksi](#status-go-live-dan-batasan-produksi)
- [Dokumentasi](#dokumentasi)

## Ruang lingkup aplikasi

Ruang lingkup operasional V1 yang tercatat aktif:

- Master produk, pemasok, distributor, dan SKU.
- Pembelian, penerimaan barang, gudang, kartu stok, serta penyesuaian/stok opname.
- Penjualan retail dan pencetakan struk.
- Pengiriman stok konsinyasi kepada Sales/distributor.
- Laporan penjualan Sales, persetujuan pemilik, dan setoran/piutang.
- Kas dan bank.
- Chart of Accounts (COA), jurnal, neraca, serta laporan laba rugi.

Fitur pasca-V1 seperti klaim kekurangan stok, rekonsiliasi rekening koran, dan kontribusi investor dibekukan atau disembunyikan secara default. Pengaktifan fitur pasca-V1 memerlukan konfigurasi eksplisit dan validasi tersendiri.

## Teknologi dan struktur repositori

| Area | Teknologi / lokasi |
|---|---|
| Frontend | React 18, TypeScript, Vite |
| Backend | Node.js 22+, Express 4, TypeScript |
| Database | TiDB Cloud / MySQL-compatible |
| Build frontend | `client/dist` |
| Build backend | `server/dist` |
| Migrasi database | `server/migrations/` dan `server/scripts/migrate-tidb.ts` |
| Pengujian frontend | `client/test/*.test.ts` |
| Pengujian backend | `server/test/*.test.ts` |
| Dokumentasi status | `docs/CURRENT_STATE.md` |

Struktur penting:

```text
.
├── client/                 # React + Vite frontend
│   ├── src/
│   └── test/
├── server/                 # Express API
│   ├── migrations/         # SQL migrations (sampai 034)
│   ├── scripts/            # Migration runner
│   ├── src/
│   └── test/
├── database/               # Schema snapshot
├── docs/                   # Runbook, checklist, dan laporan aktif
│   └── archive/            # Dokumen historis/arsip
├── DEPLOY_ENZONIC.md
├── package.json            # Build dan orkestrasi root
└── README.md
```

## Persiapan dan pengembangan lokal

**Persyaratan:** Node.js 22 LTS atau versi yang memenuhi `engines.node` root (`>=22`), npm, serta akses database TiDB untuk menjalankan aplikasi yang membutuhkan koneksi database.

Instal dependensi kedua aplikasi dari root:

```bash
npm run setup:dev
```

Siapkan variabel lingkungan backend berdasarkan contoh yang tersedia:

```bash
cd server
cp .env.example .env
```

Isi konfigurasi lokal dengan kredensial database dan secret pengembangan yang valid. Jangan commit `.env`, password, token, atau kredensial.

Jalankan backend dan frontend pada dua terminal:

```bash
# Terminal 1
cd server
npm run dev
```

```bash
# Terminal 2
cd client
npm run dev
```

Frontend Vite berjalan pada host development yang dikonfigurasi Vite. Backend menyediakan API; ikuti konfigurasi proxy/origin proyek saat menjalankan keduanya secara lokal.

## Perintah pemeriksaan dan build

Jalankan dari root setelah dependensi terpasang:

| Perintah | Fungsi |
|---|---|
| `npm run typecheck` | Typecheck backend dan frontend |
| `npm run build:artifacts` | Build backend dan frontend |
| `npm run check` | Typecheck lalu build kedua aplikasi |
| `npm run lint` | Menjalankan lint script masing-masing aplikasi (saat ini diarahkan ke typecheck) |
| `npm run build` | Instal dependensi terkunci, build kedua aplikasi, lalu prune dependensi development backend |

Pengujian dijalankan per aplikasi:

```bash
npm test --prefix server
npm test --prefix client
```

Pengujian integrasi database backend menggunakan:

```bash
npm run test:integration --prefix server
```

Tes integrasi memerlukan konfigurasi dan database uji yang sesuai. Jangan menjalankannya terhadap database produksi tanpa prosedur dan persetujuan yang berlaku.

Root `package.json` tidak mendefinisikan script `npm test`; gunakan perintah pengujian per aplikasi di atas.

## Konfigurasi lingkungan

Untuk deployment produksi Enzonic, variabel backend yang didokumentasikan:

| Variabel | Keterangan |
|---|---|
| `NODE_ENV` | Gunakan `production` |
| `PORT` | Port dari platform; jangan hardcode |
| `DB_HOST` | Host TiDB |
| `DB_PORT` | Umumnya `4000` untuk konfigurasi TiDB yang digunakan |
| `DB_USER` | Username database |
| `DB_PASSWORD` | Password database; simpan sebagai secret |
| `DB_NAME` | Nama database aplikasi, saat ini didokumentasikan sebagai `sparepart_db` |
| `DB_SSL` | Aktifkan TLS, `true` |
| `AUTH_TOKEN_SECRET` | Secret acak minimal 64 karakter |
| `OWNER_SETUP_KEY` | Hanya jika setup owner pertama masih diperlukan |
| `CLIENT_ORIGIN` | Tidak diperlukan untuk hosting produksi same-origin |

Konfigurasi aktual platform harus diverifikasi di dashboard Enzonic. Jangan menaruh secret di README, source code, issue, atau commit.

## Database dan migrasi

SQL migration berada di `server/migrations/`. Repositori saat ini memuat migration bootstrap `000` dan rangkaian migration historis/fitur sampai migration `034`, termasuk:

- **000** — bootstrap tabel inti legacy yang diizinkan migration runner.
- **001–029** — fondasi aplikasi dan perubahan operasional historis, termasuk autentikasi, inventory, pembelian, retail, kas, konsinyasi, piutang, serta retur pemasok. Nomor file historis memiliki variasi/duplikasi; jangan menyimpulkan urutan eksekusi hanya dari nomor.
- **030** — fondasi multi-tenant.
- **031** — kolom dan indeks tenant untuk tabel operasional.
- **032** — token reset password.
- **033** — unique key komposit tenant untuk 27 pasangan tabel/kode bisnis.
- **034** — pengaturan ambang audit yang di-scope per tenant dengan struktur primary key komposit.

Migration runner tersedia melalui script backend:

```bash
cd server
npm run migrate:tidb -- --dry-run
```

Mode `--dry-run` hanya untuk preflight/perencanaan. Mode `--apply` melakukan perubahan skema dan hanya boleh dijalankan setelah backup terverifikasi, pemeriksaan duplikasi, peninjauan rencana, dan persetujuan operator database. Ikuti workflow dan checklist resmi; jangan mengeksekusi file SQL secara manual atau menjalankan ulang migration historis untuk sekadar “memastikan”.

**Peringatan database:**

- Jangan menjalankan ulang migration 027 pada database yang sudah menerimanya.
- Migration 033 membutuhkan preflight duplikasi seluruh pasangan tenant/kode dan inspeksi status indeks.
- Migration 034 mengubah struktur tabel pengaturan audit; gunakan runner yang disediakan dan prosedur recovery-nya.
- Database produksi tidak boleh dimodifikasi dari lingkungan pengembangan tanpa snapshot/backup dan persetujuan pemilik.
- `database/schema_current.sql` adalah schema snapshot repositori, bukan bukti bahwa schema produksi sudah sama.
- Catatan status penerapan historis yang dilaporkan pemilik bukan pengganti pemeriksaan read-only langsung pada database target.

## Aturan operasional dan akuntansi

Aturan bisnis yang harus dipertahankan dalam implementasi dan pengujian:

1. Pembelian dari pabrik dibayar melalui kas atau bank sesuai transaksi pembelian.
2. Pengiriman barang ke Sales merupakan perpindahan stok konsinyasi, bukan penjualan.
3. Penjualan Sales baru diposting setelah laporan disetujui pemilik.
4. Setoran Sales mengurangi piutang; setoran parsial diperbolehkan dan setoran melebihi piutang terbuka harus ditolak.
5. Harga Distributor dan harga Eceran dibedakan. Harga Eceran dapat ditentukan pada transaksi retail.
6. Akses Sales dibatasi pada data miliknya; Sales tidak boleh melihat harga beli/HPP pabrik.
7. Retur pembelian dicatat sebagai piutang retur pemasok pada akun 1210. Retur tidak mengurangi utang usaha; refund dicatat ketika dana benar-benar diterima.
8. Saldo awal kas/bank menggunakan fitur saldo awal dan akun 3900 Ekuitas Saldo Awal, bukan dicatat ulang sebagai setoran modal reguler.

## Status go-live dan batasan produksi

Status yang tercatat di `docs/CURRENT_STATE.md` adalah **CODE_COMPLETE_PENDING_TIDB_GO_LIVE**. Artinya kode dan persiapan teknis telah berkembang, tetapi go-live belum boleh diasumsikan selesai.

Gate yang masih memerlukan bukti aktual dan persetujuan pemilik/operator:

- Verifikasi schema TiDB dan status migration pada database target.
- Snapshot/backup sebelum perubahan dan uji restore pada target terisolasi.
- CI pada commit yang akan dirilis.
- UAT alur transaksi harian dan pengujian isolasi tenant.
- Rekonsiliasi stok, kas/bank, piutang, COA, jurnal, dan trial balance.
- Verifikasi deployment/build yang benar-benar aktif di Enzonic dan smoke test.
- Persetujuan eksplisit pemilik sebelum transaksi riil.

Jangan memasukkan transaksi riil sebelum seluruh gate go-live ditutup dengan bukti. Merge ke GitHub `main` atau CI yang lulus tidak otomatis membuktikan database sudah dimigrasikan, aplikasi sudah ter-deploy, atau proses bisnis sudah diterima.

## Dokumentasi

- [Panduan deployment Enzonic](DEPLOY_ENZONIC.md)
- [Status repositori terkini](docs/CURRENT_STATE.md)
- [GO-LIVE runbook TiDB dan transaksi](docs/GO_LIVE_RUNBOOK.md)
- [Checklist final migration TiDB](docs/TIDB_FINAL_RUN_CHECKLIST.md)
- [Checklist pre-deploy Multi-Tenant Wave 2](docs/MULTI_TENANT_WAVE2_CHECKLIST.md)
- [Dokumen historis/arsip](docs/archive/)
- [Laporan teknis](docs/reports/)

Untuk panduan langkah demi langkah, ikuti dokumen status dan runbook di atas. Dokumen di `docs/archive/` dipertahankan sebagai referensi historis; gunakan runbook/checklist aktif untuk prosedur saat ini.
