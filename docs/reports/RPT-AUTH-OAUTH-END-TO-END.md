# Laporan: Autentikasi OAuth End-to-End

## Ruang lingkup
- Login tetap menggunakan Email / Nomor telepon; tidak menambahkan field username pada UI.
- Integrasi Google dan Facebook Authorization Code Flow.
- Pencocokan akun aktif lintas tenant, tautan identitas OAuth, pemilihan kode usaha saat email ambigu, dan onboarding tenant baru.
- Migrasi TiDB 035, migrasi runner, kontrak test, dan penyelarasan UI autentikasi Bahasa Indonesia.

## Perubahan utama
- `server/migrations/035_user_oauth_identities.sql`: tabel identitas OAuth idempotent dengan unique provider identity dan indeks tenant/user.
- `server/src/modules/auth/oauth.ts`: status provider, authorization redirect, signed HttpOnly state/onboarding cookies, callback Google/Facebook, account linking, session creation, ambiguity resolution, dan onboarding.
- `server/src/modules/system/tenants.ts`: username OWNER dibuat otomatis jika tidak diberikan; identity OAuth dapat ditautkan dalam transaksi provisioning yang sama dengan tenant, COA 16 akun, kas, gudang, dan user OWNER.
- `server/scripts/migrate-tidb.ts`: verifikasi eksplisit migration 035.
- `client/src/features/auth/Login.tsx` dan `client/src/style.css`: tombol OAuth, status provider, onboarding OAuth, legal modal, copy Bahasa Indonesia, navy auth header, checkbox, dan status teknis error-only.
- Kontrak test client/server dan schema snapshot diperbarui.

## Konfigurasi wajib
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`
- `OAUTH_REDIRECT_BASE_URL` opsional; fallback mengikuti origin yang diizinkan oleh `CLIENT_ORIGIN`.
- OAuth provider console harus mendaftarkan callback URL yang sesuai dengan origin publik aplikasi.

## Verifikasi
- GitHub Actions CI #1839 PASS: `npm run typecheck --prefix server`, `npm test --prefix server`, `npm run typecheck --prefix client`, `npm test --prefix client`, dan `npm run build:artifacts` (menjalankan `npm run build` pada server serta client).
- Migrasi tidak dijalankan ke database produksi.
- OAuth end-to-end memerlukan kredensial Google/Facebook yang valid di environment deployment; kredensial tidak disimpan di repository.
