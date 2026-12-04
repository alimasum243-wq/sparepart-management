# Copilot / Codespaces Instructions

1. Baca `docs/CURRENT_STATE.md` dan `AGENTS.md` sebelum melakukan pekerjaan.
2. Ambil item `[NEXT]` dari `docs/CURRENT_STATE.md` dan langsung eksekusi hanya item tersebut; jangan mengulang analisis repo atau membaca `docs/archive/` kecuali diminta Owner.
3. Patuhi batas perubahan, aturan bisnis, dan keamanan database di `AGENTS.md`. Jangan menyentuh TiDB Cloud atau migrasi historis.
4. Satu sesi menghasilkan satu PR untuk satu item `[NEXT]`; jalankan test, perbarui `docs/CURRENT_STATE.md`, dan tambahkan satu laporan ke `docs/reports/`.
5. Sebelum selesai, jalankan:
   `npm run typecheck --prefix server && npm test --prefix server`
