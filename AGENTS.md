# AGENTS.md — Sparepart Management

## Project
- Operational system for Sparepart Hj. Umiyati; preserve current workflows and data.
- Stack: React 18 + TypeScript + Vite (client); Node.js 22 LTS + Express + TypeScript (server); mysql2; Zod; TiDB Cloud.
- Hosting/deployment: Enzonic Deploy; Express serves the built client and API from one origin.
- Package managers: npm with committed lockfiles. Install/build client and server separately as documented.

## Repository map
- `client/src/App.tsx`: compact application shell; global authentication, navigation and active-feature selection.
- `client/src/features/auth/`: login and authentication UI.
- `client/src/features/inventory/`: product master, stock card, price history and stock adjustments.
- `client/src/features/sales-canvas/`: Sales portal, consignment workflows, report review and shortage claims.
- `client/src/features/purchasing/`: factory purchases, supplier management and purchase returns.
- `client/src/features/accounting/`: dashboard, ledger, retail sales, cash/bank, reconciliation and financial reports.
- `client/src/components/`: shared layout/navigation components.
- `client/src/services/`: API client, shared types and formatting/print/CSV helpers.
- `client/src/main.tsx`, `style.css`: client entry point and global styles.
- `client/public/brand/`: approved brand assets.
- `server/src/index.ts`: main Express API and operational endpoints.
- `server/src/distributor.ts`: compatibility router composing auth and Sales routes.
- `server/src/middleware/`: authentication/role exports and trusted tenant request context.
- `server/src/shared/plan-guard.ts`: SaaS plan quotas and tenant feature guards.
- `server/migrations/030_multi_tenant_foundation.sql`: additive tenant foundation for users, auth sessions and audit logs.
- `server/src/modules/auth/`: owner setup, login, logout and session routes.
- `server/src/modules/sales-canvas/`: Sales, consignment, receivables, payments, claims and audit routes split by responsibility.
- `server/src/modules/purchasing/`: purchasing domain routes.
- `server/src/db.ts`: TiDB connection pool.
- `server/src/validation.ts`: shared input and accounting validation helpers.
- `server/src/audit-gap-simulation.ts`: audit simulation helpers.
- `server/migrations/`: ordered SQL migrations; never treat them as safe to replay on production.
- `database/migrations/`: legacy/related SQL artifacts; inspect before use.
- `database/cleanup/`: destructive test-data scripts; never run against production.
- `docs/`: audit, readiness, migration and operational documentation.
- `.github/workflows/ci.yml`: GitHub Actions checks/build.

## Non-negotiable business rules
1. Stock delivered to Sales is consignment stock, not an immediate sale.
2. Sales transactions are recorded only after Owner approval of the Sales report.
3. Sales deposits reduce that Sales account's receivable; reject any deposit greater than the outstanding receivable.
4. Sales accounts must never receive factory purchase cost/COGS (HPP) data. Enforce this in backend authorization and response/query shaping; hiding UI fields is insufficient.
5. Purchase returns create supplier receivables in account `1210`; do not offset supplier payables.
6. Opening cash/bank balances post to equity opening-balance account `3900`, not ordinary paid-in capital.
7. Preserve Hj. Umiyati's existing workflows, accounting history, inventory history and access boundaries.

## Engineering rules
- **Selesaikan satu alur end-to-end pada setiap siklus pengerjaan.** Jangan menahan perubahan yang sudah selesai dan teruji untuk mengumpulkan lima perubahan. Catat ruang lingkup, kriteria lulus, hasil pengujian, dan hal yang belum selesai untuk setiap alur.
- **Target penyelesaian multi-tenant tahap pertama:** dua tenant uji dapat menyelesaikan satu alur operasional harian yang disepakati tanpa membaca atau mengubah data tenant lain, baik melalui UI maupun akses API langsung.
- Sebelum menyatakan alur multi-tenant selesai, telusuri semua query bisnis yang terlibat—termasuk inventory, purchasing, sales-canvas, receivables/payments, dan accounting. Pastikan operasi baca, tulis, join, update, dan delete memakai `tenant_id` dari konteks tepercaya di server.
- Jangan menerima `tenant_id` dari input browser atau klaim JWT sebagai sumber otoritatif. Identitas tenant berasal dari identitas terautentikasi dan record `users.tenant_id` di backend.
- Tambahkan tes isolasi tenant A/B untuk operasi baca dan tulis lintas tenant, termasuk permintaan API langsung dengan ID record milik tenant lain. Tes harus memverifikasi akses berhasil untuk data tenant sendiri dan ditolak untuk data tenant lain.
- Uji migrasi dan alur end-to-end pada lingkungan non-produksi atau database disposable dengan data uji. Jangan memakai data produksi untuk pengujian.
- Jalankan server tests, client tests, typechecks, dan production builds yang relevan sebelum menyatakan alur selesai. Catat hasil smoke test end-to-end.
- **Kriteria selesai untuk satu alur:** query dan transaksi terkait sudah tercakup tenant; tes isolasi tenant lulus; test, typecheck, dan build yang relevan lulus; hasil smoke test dicatat; serta pekerjaan tersisa dinyatakan jelas.
- Untuk database lokal/non-produksi yang memang disposable, backup tidak diwajibkan sebelum pengujian atau eksperimen. Jika data uji perlu dipertahankan, gunakan snapshot/backup sesuai kebutuhan.
- **Perubahan produksi:** Owner yang ditunjuk secara eksplisit harus menyetujui migrasi atau perubahan skema/data produksi. Sebelum diterapkan, wajib tersedia backup atau bukti pemulihan yang terverifikasi beserta rencana pemulihan.
- Jangan menjalankan migrasi hanya karena target rilis tercapai. Jangan pernah menjalankan ulang migrasi `027` atau menerapkan perubahan skema produksi tanpa persetujuan Owner dan backup terverifikasi.
- Jangan mengedit historical migrations untuk perubahan baru. Buat migration additive terpisah dan tinjau terlebih dahulu bila perubahan skema memang diperlukan.
- Rilis satu alur yang sudah memenuhi kriteria secara mandiri; jangan menunggu pekerjaan lain yang tidak berkaitan. Jangan mengklaim deployment berhasil tanpa bukti build Enzonic dan live smoke test.
- Keep every new or refactored source file focused and normally within 250–300 lines. Split by feature/domain rather than creating giant files.
- Target modular domains: `auth`, `inventory`, `sales-canvas`, `purchasing`, dan `accounting`.
- Setiap query/repository baru harus siap multi-tenant: membutuhkan konteks `tenant_id` tepercaya dan membatasi baca, tulis, join, update, serta delete berdasarkan tenant. Jangan percaya tenant ID dari klien.
- Tenant #1 adalah Hj. Umiyati (`UMI-001`); migration 030 menetapkan tenant 1 untuk pengguna, sesi, dan audit yang sudah ada.
- Migration 030 hanya artefak SQL additive yang ditinjau. Jangan jalankan otomatis, di CI, atau pada produksi tanpa persetujuan eksplisit Owner dan backup terverifikasi.
- Fase 1 hanya mencakup fondasi identitas/sesi/audit. Tabel domain bisnis masih perlu tenant scoping sebelum tenant live lain dapat onboard.
- Simpan rahasia di environment variables; jangan commit kredensial atau data produksi.
- Pertahankan parameterized SQL, validasi Zod, pemeriksaan role backend, dan batas transaksi.
- Documentation-only changes tidak seharusnya memicu GitHub CI builds; pemicu deployment Enzonic perlu diverifikasi terpisah di pengaturannya.
