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

function dbConfig() {
  for (const key of ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"]) {
    if (!process.env[key]) throw new Error(`Environment variable ${key} belum diisi.`);
  }
  const isProduction = process.env.NODE_ENV === "production";
  if (isProduction && process.env.DB_SSL !== "true") {
    throw new Error("DB_SSL=true wajib untuk koneksi TiDB production.");
  }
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

async function tableExists(connection) {
  const [rows] = await connection.query(
    "SELECT COUNT(*) AS found FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'schema_migrations'",
  );
  return Number(rows[0]?.found) > 0;
}

async function ledgerColumns(connection) {
  const [rows] = await connection.query(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'schema_migrations'",
  );
  return new Set(rows.map((row) => String(row.COLUMN_NAME)));
}

async function ensureLedger(connection) {
  if (await tableExists(connection)) return;
  await connection.query(`
    CREATE TABLE schema_migrations (
      migration_name VARCHAR(255) NOT NULL,
      checksum CHAR(64) NOT NULL,
      status VARCHAR(20) NOT NULL,
      execution_type VARCHAR(20) NOT NULL DEFAULT 'AUTOMATED',
      started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      applied_at DATETIME NULL,
      error_text TEXT NULL,
      PRIMARY KEY (migration_name),
      KEY idx_schema_migrations_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

async function getLedger(connection) {
  const columns = await ledgerColumns(connection);
  if (columns.has("migration_name") && columns.has("status") && columns.has("execution_type")) {
    const [rows] = await connection.query(
      "SELECT migration_name, checksum, status, execution_type, started_at, applied_at, error_text FROM schema_migrations ORDER BY migration_name",
    );
    return { mode: "modern", rows };
  }
  if (columns.has("version") && columns.has("checksum") && columns.has("applied_at")) {
    const [rows] = await connection.query(
      "SELECT version AS migration_name, checksum, 'APPLIED' AS status, 'MANUAL' AS execution_type, applied_at AS started_at, applied_at, notes AS error_text FROM schema_migrations ORDER BY version",
    );
    return { mode: "legacy", rows };
  }
  throw new Error("Struktur schema_migrations tidak dikenali. Jangan ubah ledger otomatis; audit SHOW CREATE TABLE terlebih dahulu.");
}

async function acquireLock(connection) {
  const [rows] = await connection.query("SELECT GET_LOCK(?, 10) AS acquired", [LOCK_NAME]);
  if (Number(rows[0]?.acquired) !== 1) {
    throw new Error("Tidak berhasil memperoleh lock migrasi. Coba lagi setelah proses migrasi lain selesai.");
  }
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
    if (!(await tableExists(connection))) {
      console.log("Ledger belum dibuat. Tidak ada perubahan database yang dilakukan.");
      console.log("Rekonsiliasi skema dan histori sebelum baseline.");
      return;
    }
    const migrations = await readMigrations();
    validateNewMigrationNumbers(migrations);
    const { rows } = await getLedger(connection);
    const byName = new Map(rows.map((row) => [row.migration_name, row]));
    for (const migration of migrations) {
      const row = byName.get(migration.name);
      const state = !row ? "UNTRACKED" :
        row.checksum !== migration.checksum ? "CHECKSUM_MISMATCH" : row.status;
      console.log(`${String(state).padEnd(18)} ${migration.name}`);
    }
    for (const row of rows) {
      if (!migrations.some((item) => item.name === row.migration_name)) {
        console.log(`ORPHANED           ${row.migration_name}`);
      }
    }
    const columns = await ledgerColumns(connection);
    if (columns.has("version") && !columns.has("migration_name")) {
      console.log("MODE: LEGACY TiDB ledger (version/checksum/applied_at/applied_by/notes).");
      console.log("Status and explicit baseline are supported. Automated apply is intentionally disabled for this ledger layout.");
    }
  } finally {
    await connection.end();
  }
}

async function baseline() {
  const requestedFiles = (option("files") || "").split(",").map((name) => name.trim()).filter(Boolean);
  if (requestedFiles.length === 0) {
    throw new Error("Baseline wajib menyebut file yang telah diverifikasi melalui --files=nama_file.sql.");
  }
  if (!args.includes("--confirm-existing-schema")) {
    throw new Error("Tambahkan --confirm-existing-schema setelah seluruh efek SQL diverifikasi dan Owner menyetujui baseline.");
  }
  if (requestedFiles.includes("008_inventory_adjustments.sql") && !args.includes("--confirm-008-reconciled")) {
    throw new Error("Migration 008 belum boleh di-baseline sebelum seluruh efeknya direkonsiliasi; tambahkan --confirm-008-reconciled setelah verifikasi.");
  }

  const allMigrations = await readMigrations();
  validateNewMigrationNumbers(allMigrations);
  const byName = new Map(allMigrations.map((item) => [item.name, item]));
  const selected = requestedFiles.map((name) => {
    const migration = byName.get(name);
    if (!migration) throw new Error(`File migrasi tidak ditemukan: ${name}`);
    return migration;
  });
  if (new Set(requestedFiles).size !== requestedFiles.length) {
    throw new Error("Daftar --files berisi nama duplikat.");
  }

  const connection = await mysql.createConnection(dbConfig());
  try {
    await acquireLock(connection);
    await ensureLedger(connection);
    const ledger = await getLedger(connection);
    const byLedger = new Map(ledger.rows.map((row) => [row.migration_name, row]));
    const selectedNames = new Set(selected.map((item) => item.name));
    for (const migration of selected) {
      if (migration.number > LEGACY_THROUGH + 1) {
        const missingDependencies = allMigrations
          .filter((item) => item.number >= LEGACY_THROUGH + 1 && item.number < migration.number)
          .filter((item) => !selectedNames.has(item.name) && !byLedger.has(item.name));
        if (missingDependencies.length) {
          throw new Error(`Tidak dapat baseline ${migration.name}; migrasi sebelumnya belum tercatat: ${missingDependencies.map((item) => item.name).join(", ")}.`);
        }
      }
    }
    for (const migration of selected) {
      const existing = byLedger.get(migration.name);
      if (existing) {
        if (existing.checksum !== migration.checksum) {
          throw new Error(`Checksum ledger berbeda untuk ${migration.name}; hentikan dan audit sebelum melanjutkan.`);
        }
        console.log(`ALREADY_RECORDED ${migration.name}`);
        continue;
      }

      if (ledger.mode === "legacy") {
        await connection.execute(
          "INSERT INTO schema_migrations (version, checksum, applied_at, applied_by, notes) VALUES (?, ?, NOW(), 'manual', ?)",
          [migration.name, migration.checksum, "BASELINED: schema verified manually; SQL was not executed by this command."],
        );
      } else {
        await connection.execute(
          "INSERT INTO schema_migrations (migration_name, checksum, status, execution_type, applied_at) VALUES (?, ?, 'APPLIED', 'BASELINED', NOW())",
          [migration.name, migration.checksum],
        );
      }
      console.log(`BASELINED ${migration.name}`);
    }
    console.log("Baseline selesai. Perintah ini hanya mencatat file yang disebutkan; SQL tidak dijalankan.");
  } finally {
    await releaseLock(connection);
    await connection.end();
  }
}

async function apply() {
  const connection = await mysql.createConnection(dbConfig());
  try {
    await acquireLock(connection);
    await ensureLedger(connection);
    const ledger = await getLedger(connection);
    if (ledger.mode === "legacy") {
      throw new Error("Automated apply dinonaktifkan untuk schema_migrations legacy TiDB. Jalankan SQL review secara manual setelah backup, lalu catat file dengan baseline eksplisit. Jangan mengubah ledger otomatis.");
    }

    const migrations = await readMigrations();
    validateNewMigrationNumbers(migrations);
    const byName = new Map(ledger.rows.map((row) => [row.migration_name, row]));

    const missingHistorical = migrations.filter((item) => item.number <= LEGACY_THROUGH)
      .filter((item) => {
        const row = byName.get(item.name);
        return !row || row.checksum !== item.checksum || row.status !== "APPLIED";
      });
    if (missingHistorical.length) {
      throw new Error(`Migrasi historis belum direkonsiliasi/baseline: ${missingHistorical.map((item) => item.name).join(", ")}. Apply dihentikan.`);
    }

    for (const migration of migrations.filter((item) => item.number > LEGACY_THROUGH)) {
      const existing = byName.get(migration.name);
      if (existing) {
        if (existing.checksum !== migration.checksum) {
          throw new Error(`Checksum ledger berbeda untuk ${migration.name}; hentikan dan audit.`);
        }
        if (existing.status === "APPLIED") continue;
        throw new Error(`${migration.name} berstatus ${existing.status}; audit kondisi database sebelum mencoba lagi.`);
      }
      if (/REVIEW ONLY/i.test(migration.sql)) {
        throw new Error(`${migration.name} ditandai REVIEW ONLY. Terapkan manual setelah review, verifikasi hasilnya, lalu baseline file tersebut secara eksplisit.`);
      }

      await connection.execute(
        "INSERT INTO schema_migrations (migration_name, checksum, status, execution_type, started_at) VALUES (?, ?, 'RUNNING', 'AUTOMATED', NOW())",
        [migration.name, migration.checksum],
      );
      try {
        await connection.query(migration.sql);
        await connection.execute(
          "UPDATE schema_migrations SET status='APPLIED', applied_at=NOW(), error_text=NULL WHERE migration_name=?",
          [migration.name],
        );
        console.log(`APPLIED ${migration.name}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await connection.execute(
          "UPDATE schema_migrations SET status='FAILED', error_text=? WHERE migration_name=?",
          [message.slice(0, 60000), migration.name],
        ).catch(() => undefined);
        throw new Error(`Eksekusi ${migration.name} gagal. TiDB dapat menyimpan DDL parsial; periksa skema sebelum tindakan berikutnya. Detail: ${message}`);
      }
    }
    console.log("Tidak ada migrasi baru yang perlu diterapkan.");
  } finally {
    await releaseLock(connection);
    await connection.end();
  }
}

try {
  if (command === "status") await status();
  else if (command === "baseline") await baseline();
  else if (command === "apply") await apply();
  else throw new Error("Perintah tidak dikenal. Gunakan: status, baseline, atau apply.");
} catch (error) {
  console.error(`ERROR: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
