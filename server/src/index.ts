import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import distributorRouter, { authMiddleware, ownerMiddleware } from "./distributor.js";
import authRecoveryRouter from "./modules/auth/recovery.js";
import authOAuthRouter from "./modules/auth/oauth.js";
import { tenantContextMiddleware } from "./middleware/tenant-context.js";
import systemRouter from "./modules/system/router.js";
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

app.use(systemRouter);
app.use("/api", authOAuthRouter);
app.use("/api", authRecoveryRouter);
app.use("/api", distributorRouter);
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

