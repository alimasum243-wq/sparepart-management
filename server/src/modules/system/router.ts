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

router.get("/api/health/db", async (_req, res) => {
  try {
    await pool.query("SELECT 1 AS connected");
    res.json({ ok: true, database: "connected" });
  } catch {
    res.status(503).json({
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
