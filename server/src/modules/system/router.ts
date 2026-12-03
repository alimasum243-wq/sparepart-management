import { Router } from "express";
import { z } from "zod";
import { pool } from "../../db.js";
import { authMiddleware, ownerMiddleware } from "../../distributor.js";
import { isDateOnly } from "../../validation.js";

const router = Router();

router.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "sparepart-management-api",
    version: "0.2.0"
  });
});

const authSchemaRequirements: Record<string, string[]> = {
  tenants: ["id", "status", "expires_at"],
  users: [
    "id", "tenant_id", "username", "email", "phone", "full_name",
    "role", "distributor_id", "password_hash", "is_active"
  ],
  auth_sessions: ["session_id", "user_id", "tenant_id", "expires_at", "revoked_at"],
  audit_logs: ["tenant_id", "user_id", "action", "entity_type", "entity_id", "description"]
};

router.get("/api/health/db", async (_req, res) => {
  try {
    await pool.query("SELECT 1 AS connected");
    const [rows] = await pool.query(
      `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?, ?, ?)`,
      [process.env.DB_NAME || "sparepart_db", ...Object.keys(authSchemaRequirements)]
    );

    const availableColumns = new Set(
      (rows as Array<{ tableName: string; columnName: string }>).map(
        (row) => `${row.tableName}.${row.columnName}`
      )
    );
    const schemaCompatible = Object.entries(authSchemaRequirements).every(
      ([table, columns]) => columns.every((column) => availableColumns.has(`${table}.${column}`))
    );

    if (!schemaCompatible) {
      return res.status(503).json({
        ok: false,
        database: "connected",
        schema: "incompatible",
        message: "Database terhubung, tetapi struktur tabel autentikasi belum lengkap."
      });
    }

    return res.json({ ok: true, database: "connected", schema: "compatible" });
  } catch (error) {
    // Keep detailed diagnostics in server runtime logs; never expose DB details to clients.
    const diagnostic = error instanceof Error ? error.message : String(error);
    console.error("[health/db] Database probe failed:", diagnostic);
    return res.status(503).json({
      ok: false,
      database: "unavailable",
      message: "Koneksi database gagal. Periksa konfigurasi server."
    });
  }
});

// Memeriksa tabel database tanpa mengubah data.
router.get("/api/setup/tables", authMiddleware, ownerMiddleware, async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT TABLE_NAME AS tableName
       FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = ?
       ORDER BY TABLE_NAME`,
      [process.env.DB_NAME || "sparepart_db"]
    );

    res.json({ ok: true, tables: rows });
  } catch {
    res.status(503).json({
      ok: false,
      message: "Tidak dapat membaca metadata database."
    });
  }
});

const dateSchema = z.string().refine(isDateOnly, "Tanggal harus tanggal kalender yang valid (YYYY-MM-DD)");

router.get("/api/setup/validate-date", authMiddleware, ownerMiddleware, (req, res) => {
  const parsed = dateSchema.safeParse(req.query.date);

  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      message: parsed.error.issues[0]?.message
    });
  }

  return res.json({
    ok: true,
    date: parsed.data
  });
});

export default router;
