import { Router } from "express";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { pool } from "../../db.js";
import { authMiddleware, ownerMiddleware } from "../../distributor.js";
import { isDateOnly } from "../../validation.js";
import { createDbHealthHandler } from "./db-health.js";
import { provisionTenant, tenantProvisionSchema } from "./tenants.js";

const router = Router();
router.post("/api/system/tenants/provision",async(req,res)=>{const expected=process.env.TENANT_PROVISION_KEY||"",supplied=String(req.header("x-provision-key")||"");const a=Buffer.from(expected),b=Buffer.from(supplied);if(expected.length<32)return res.status(503).json({ok:false,message:"TENANT_PROVISION_KEY belum dikonfigurasi dengan aman."});if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).json({ok:false,message:"Kunci provisioning tidak valid."});const parsed=tenantProvisionSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({ok:false,message:parsed.error.issues[0]?.message||"Input tidak valid."});try{const result=await provisionTenant(pool,parsed.data);return res.status(201).json({ok:true,tenant:result});}catch(error){const message=error instanceof Error?error.message:"Provisioning gagal.";return res.status(message.includes("sudah digunakan")?409:400).json({ok:false,message});}});

router.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "sparepart-management-api",
    version: "0.2.0"
  });
});

router.get("/api/health/db", createDbHealthHandler(pool, process.env.DB_NAME || "sparepart_db"));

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
