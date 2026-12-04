import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { pool } from "../../db.js";
import { authMiddleware, ownerMiddleware } from "../../distributor.js";
import { money2, isDateOnly, hasAtMost2Decimals, hasAtMost3Decimals, needsRetailPriceOverride, validRetailOverrideReason, salesQuantityMeetsMoq, validUnitCost, cashSessionExpectedClosing, cashSessionVariance, validCashSessionCount, validCashSessionCancelReason, validTransactionHistoryPagination, validCashAccountSource, safeOperationalMessage, locationAverageUnitCost, manualJournalAccountAllowed, validOpeningBalanceAmount, validCashLedgerAccount } from "../../validation.js";
import { todayJakarta, getWarehouseLocationId, stockBalanceAtLocation, refreshProductAverageCost, assertAccountingPeriodOpen, purchaseReturnMigrationStatus, assertCashBalance } from "../shared.js";

const router = Router();
router.get("/api/purchases/options", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  try {
    const [suppliers] = await pool.query<RowDataPacket[]>(
      `SELECT id, supplier_code, supplier_name
       FROM suppliers
       WHERE tenant_id = ? AND is_active = 1
       ORDER BY supplier_name`, [tenantId]
    );

    const [products] = await pool.query<RowDataPacket[]>(
      `SELECT id, sku, product_name, unit,
              purchase_cost, distributor_price, retail_price
       FROM products
       WHERE tenant_id = ? AND is_active = 1
       ORDER BY product_name`, [tenantId]
    );

    const [cashAccounts] = await pool.query<RowDataPacket[]>(`SELECT id,account_name,account_type FROM cash_accounts WHERE tenant_id=? AND is_active=1 ORDER BY account_type,account_name`,[tenantId]);
    const [purchaseSchemaColumns] = await pool.query<RowDataPacket[]>(`
      SELECT TABLE_NAME,COLUMN_NAME
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA=DATABASE()
        AND ((TABLE_NAME='purchases' AND COLUMN_NAME='cash_account_id')
          OR (TABLE_NAME='supplier_payments' AND COLUMN_NAME='cash_account_id'))
    `);
    const presentPurchaseColumns = new Set(purchaseSchemaColumns.map((x:any)=>`${String(x.TABLE_NAME).toLowerCase()}.${String(x.COLUMN_NAME).toLowerCase()}`));
    const purchaseSchemaMissing = ['purchases.cash_account_id','supplier_payments.cash_account_id'].filter(x=>!presentPurchaseColumns.has(x));
    const [locations] = await pool.query<RowDataPacket[]>(
      `SELECT id, location_code, location_name, location_type
       FROM stock_locations
       WHERE tenant_id = ? AND is_active = 1
       ORDER BY location_name`, [tenantId]
    );

    res.json({
      ok: true,
      suppliers,
      products,
      locations,
      cash_accounts: cashAccounts,
      purchase_schema_missing: purchaseSchemaMissing
    });
  } catch (error) {
    console.error("Gagal mengambil opsi pembelian:", error);
    res.status(500).json({
      ok: false,
      message: "Gagal mengambil data supplier, produk, atau lokasi."
    });
  }
});

const supplierSchema = z.object({
  supplier_name: z.string().trim().min(1).max(150),
  supplier_code: z.string().trim().max(50).optional()
});

router.post("/api/suppliers", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  const parsed = supplierSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      message: "Nama pemasok wajib diisi dan format data tidak valid.",
      errors: parsed.error.issues
    });
  }

  const data = parsed.data;
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [existing] = await connection.execute<RowDataPacket[]>(
      `SELECT id, supplier_code, supplier_name
       FROM suppliers
       WHERE LOWER(TRIM(supplier_name)) = LOWER(TRIM(?))
         AND tenant_id = ? AND is_active = 1
       LIMIT 1
       FOR UPDATE`,
      [data.supplier_name, tenantId]
    );

    if (existing.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        ok: false,
        message: "Pemasok dengan nama tersebut sudah terdaftar.",
        supplier: existing[0]
      });
    }

    const supplierCode =
      data.supplier_code ||
      "SUP-" +
      new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14) +
      "-" +
      randomUUID().slice(0, 6).toUpperCase();

    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO suppliers (tenant_id, supplier_code, supplier_name, is_active)
       VALUES (?, ?, ?, 1)`,
      [tenantId, supplierCode, data.supplier_name]
    );

    await connection.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'CREATE','SUPPLIER',?,?)`,[tenantId,(req as any).identity?.id||null,result.insertId,`Pemasok dibuat: ${supplierCode} - ${data.supplier_name}`]);
    await connection.commit();

    return res.status(201).json({
      ok: true,
      message: "Pemasok berhasil ditambahkan.",
      supplier: {
        id: result.insertId,
        supplier_code: supplierCode,
        supplier_name: data.supplier_name
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error("Gagal menambahkan pemasok:", error);
    const duplicate=(error as {code?:string})?.code==='ER_DUP_ENTRY';
    return res.status(duplicate?409:500).json({
      ok: false,
      message:duplicate?"Kode pemasok sudah digunakan.":safeOperationalMessage(error,"Terjadi kesalahan saat menambahkan pemasok.")
    });
  } finally {
    connection.release();
  }
});


export default router;
