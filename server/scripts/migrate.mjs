#!/usr/bin/env node
import "dotenv/config";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(here, "../migrations");
const args = process.argv.slice(2);
const command = args[0] || "status";
const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const LEGACY_THROUGH = 31;
const LOCK_NAME = "sparepart_management_schema_migrations";

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exitCode = 1;
}

function dbConfig() {
  for (const key of ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"]) {
    if (!process.env[key]) throw new Error(`Environment variable ${key} belum diisi.`);
  }
  const isProduction = process.env.NODE_ENV === "production";
  if (isProduction && process.env.DB_SSL !== "true") throw new Error("DB_SSL=true wajib untuk koneksi TiDB production.");
  return {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 4000),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === "true"
      ? (process.env.DB_SSL_CA ? { ca: process.env.DB_SSL_CA } : {})
      : undefined,
    multipleStatements: true,
    charset: "utf8mb4",
  };
}

async function readMigrations() {
  const files = (await readdir(migrationsDir))
    .filter((name) => /^\d{3}_[a-z0-9_]+\.sql$/i.test(name))
    .sort((a, b) => {
      const numberDiff = Number(a.slice(0, 3)) - Number(b.slice(0, 3));
      return numberDiff || a.localeCompare(b);
    });
  return Promise.all(files.map(async (name) => {
    const sql = await readFile(path.join(migrationsDir, name), "utf8");
    return {
      name,
      number: Number(name.slice(0, 3)),
      sql,
      checksum: createHash("sha256").update(sql).digest("hex"),
    };
  }));
}

async function ensureLedger(connection) {
  await connection.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      migration_name VARCHAR(255) NOT NULL,
      checksum CHAR(64) NOT NULL,
      status VARCHAR(20) NOT NULL,
      execution_type VARCHAR(20) NOT NULL DEFAULT 'APPLIED',
      started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      applied_at DATETIME NULL,
      error_text TEXT NULL,
      PRIMARY KEY (migration_name),
      KEY idx_schema_migrations_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

async function getLedger(connection) {
  const [rows] = await connection.query(
    "SELECT migration_name, checksum, status, execution_type, started_at, applied_at, error_text FROM schema_migrations ORDER BY migration_name"
  );
  return rows;
}

async function acquireLock(connection) {
  const [rows] = await connection.query("SELECT GET_LOCK(?, 10) AS acquired", [LOCK_NAME]);
  if (Number(rows[0]?.acquired) !== 1) throw new Error("Tidak berhasil memperoleh lock migrasi. Coba lagi setelah proses migrasi lain selesai.");
}

async function releaseLock(connection) {
  await connection.query("SELECT RELEASE_LOCK(?)", [LOCK_NAME]).catch(() => undefined);
}

function validateNewMigrationNumbers(migrations) {
  const newer = migrations.filter((item) => item.number > LEGACY_THROUGH);
  for (let index = 0; index < newer.length; index += 1) {
    const expected = LEGACY_THROUGH + index + 1;
    if (newer[index].number !== expected) {
      throw new Error(`Urutan migrasi baru tidak berurutan: diharapkan ${String(expected).padStart(3, "0")}, ditemukan ${newer[index].name}.`);
    }
  }
}

async function status() {
  const connection = await mysql.createConnection(dbConfig());
  try {
    const [tables] = await connection.query(
      "SELECT COUNT(*) AS found FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'schema_migrations'"
    );
    if (Number(tables[0]?.found) === 0) {
      console.log("Ledger belum dibuat. Tidak ada perubahan database yang dilakukan.");
      console.log("Setelah memverifikasi histori database, jalankan baseline sesuai docs/MIGRATION_GOVERNANCE.md.");
      return;
    }
    const migrations = await readMigrations();
    const ledger = await getLedger(connection);
    const byName = new Map(ledger.map((row) => [row.migration_name, row]));
    for (const migration of migrations) {
      const row = byName.get(migration.name);
      const state = !row ? "UNTRACKED" :
        row.checksum !== migration.checksum ? "CHECKSUM_MISMATCH" : row.status;
      console.log(`${state.padEnd(18)} ${migration.name}`);
    }
    for (const row of ledger) {
      if (!migrations.some((item) => item.name === row.migration_name)) {
        console.log(`ORPHANED           ${row.migration_name}`);
      }
    }
  } finally {
    await connection.end();
  }
}

async function baseline() {
  const requestedFiles = (option("files") || "").split(",").map((name) => name.trim()).filter(Boolean);
  if (requestedFiles.length === 0) {
    throw new Error("Baseline wajib menyebut file yang telah diverifikasi: --files=001_application_foundation.sql,003_distributor_accounting.sql");
  }
  if (!args.includes("--confirm-existing-schema")) {
    throw new Error("Tambahkan --confirm-existing-schema setelah audit struktur database dan persetujuan Owner.");
  }
  if (requestedFiles.includes("008_inventory_adjustments.sql") && !args.includes("--confirm-008-reconciled")) {
    throw new Error("Migrasi 008 diketahui belum lengkap pada snapshot produksi. Setelah seluruh efeknya direkonsiliasi, tambahkan --confirm-008-reconciled secara eksplisit.");
  }
  const allMigrations = await readMigrations();
  const byName = new Map(allMigrations.map((item) => [item.name, item]));
  const selected = requestedFiles.map((name) => {
    const migration = byName.get(name);
    if (!migration) throw new Error(`File migrasi tidak ditemukan: ${name}`);
    if (migration.number > LEGACY_THROUGH) throw new Error(`File ${name} bukan migrasi historis; migrasi baru harus dijalankan melalui apply.`);
    return migration;
  });
  if (new Set(requestedFiles).size !== requestedFiles.length) throw new Error("Daftar --files berisi nama duplikat.");

  const connection = await mysql.createConnection(dbConfig());
  try {
    await acquireLock(connection);
    await ensureLedger(connection);
    const ledger = await getLedger(connection);
    const byLedger = new Map(ledger.map((row) => [row.migration_name, row]));
    for (const migration of selected) {
      const existing = byLedger.get(migration.name);
      if (existing) {
        if (existing.checksum !== migration.checksum) {
          throw new Error(`Checksum ledger berbeda untuk ${migration.name}; hentikan dan audit sebelum melanjutkan.`);
        }
        continue;
      }
      await connection.execute(
        "INSERT INTO schema_migrations (migration_name, checksum, status, execution_type, applied_at) VALUES (?, ?, 'APPLIED', 'BASELINED', NOW())",
        [migration.name, migration.checksum],
      );
      console.log(`BASELINED ${migration.name}`);
    }
    console.log("Baseline selesai. Hanya file yang disebutkan dan telah diverifikasi yang dicatat; SQL tidak dijalankan.");
  } finally {
    await releaseLock(connection);
    await connection.end();
  }
}

