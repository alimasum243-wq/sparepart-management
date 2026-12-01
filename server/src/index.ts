import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { z } from "zod";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./db.js";
import distributorRouter, { authMiddleware, ownerMiddleware } from "./distributor.js";
import { tenantContextMiddleware } from "./middleware/tenant-context.js";
import { isDateOnly } from "./validation.js";
import inventoryProductsRouter from "./modules/inventory/products.js";
import inventoryStockCardRouter from "./modules/inventory/stock-card.js";
import inventoryAdjustmentsRouter from "./modules/inventory/adjustments.js";
import suppliersRouter from "./modules/purchasing/suppliers.js";
import purchasesRouter from "./modules/purchasing/purchases.js";
import supplierCreditsRouter from "./modules/purchasing/supplier-credits.js";
import purchaseReturnsRouter from "./modules/purchasing/purchase-returns.js";
import retailSalesRouter from "./modules/accounting/retail-sales.js";
import ledgerRouter from "./modules/accounting/ledger.js";
import dashboardRouter from "./modules/accounting/dashboard.js";
import salesReturnsRouter from "./modules/accounting/sales-returns.js";
import cashRouter from "./modules/accounting/cash.js";

const app = express();
const port = Number(process.env.PORT || 4000);
const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173").split(",").map(value => value.trim()).filter(Boolean);

app.use(helmet());
if (process.env.NODE_ENV !== "production" || process.env.CLIENT_ORIGIN) {
  app.use(cors({
    credentials: true,
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("Origin tidak diizinkan oleh CLIENT_ORIGIN."));
    }
  }));
}
app.use(express.json({ limit: "1mb" }));
app.use(tenantContextMiddleware);

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "sparepart-management-api",
    version: "0.2.0"
  });
});

app.get("/api/health/db", async (_req, res) => {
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
app.get("/api/setup/tables", authMiddleware, ownerMiddleware, async (_req, res) => {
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

// Modul autentikasi dan distributor. Route login diproses sebelum middleware admin.
app.use("/api", distributorRouter);
// Semua endpoint lama yang mengubah/membaca data operasional hanya untuk pemilik.
app.use("/api", authMiddleware, ownerMiddleware);


app.use(inventoryProductsRouter);
app.use(inventoryStockCardRouter);
app.use(inventoryAdjustmentsRouter);
app.use(suppliersRouter);
app.use(purchasesRouter);
app.use(supplierCreditsRouter);
app.use(purchaseReturnsRouter);
app.use(retailSalesRouter);
app.use(ledgerRouter);
app.use(dashboardRouter);
app.use(salesReturnsRouter);
app.use(cashRouter);

const dateSchema = z.string().refine(isDateOnly, "Tanggal harus tanggal kalender yang valid (YYYY-MM-DD)");

app.get("/api/setup/validate-date", (req, res) => {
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

// Production: serve the Vite build from the same origin as the API.

const currentDir = dirname(fileURLToPath(import.meta.url));
const clientDist = resolve(currentDir, "../../client/dist");
app.use(express.static(clientDist));
app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(resolve(clientDist, "index.html"), (error) => {
    if (error) next(error);
  });
});

app.use((_req, res) => {
  res.status(404).json({
    ok: false,
    message: "Endpoint tidak ditemukan."
  });
});

app.listen(port, () => {
  console.log(`Sparepart API berjalan pada port ${port}`);
});

