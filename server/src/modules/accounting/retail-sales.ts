import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { pool } from "../../db.js";
import { authMiddleware, ownerMiddleware } from "../../distributor.js";
import {
  money2,
  isDateOnly,
  hasAtMost2Decimals,
  hasAtMost3Decimals,
  needsRetailPriceOverride,
  validRetailOverrideReason,
  salesQuantityMeetsMoq,
  validUnitCost,
  cashSessionExpectedClosing,
  cashSessionVariance,
  validCashSessionCount,
  validCashSessionCancelReason,
  validTransactionHistoryPagination,
  validCashAccountSource,
  safeOperationalMessage,
  locationAverageUnitCost,
  manualJournalAccountAllowed,
  validOpeningBalanceAmount,
  validCashLedgerAccount,
} from "../../validation.js";
import {
  todayJakarta,
  getWarehouseLocationId,
  stockBalanceAtLocation,
  refreshProductAverageCost,
  assertAccountingPeriodOpen,
  purchaseReturnMigrationStatus,
  assertCashBalance,
} from "../shared.js";

const router = Router();
const expenseSchema = z.object({
  expense_date: z.string().refine(isDateOnly),
  category: z.string().trim().min(1).max(100),
  description: z.string().trim().max(1000).optional(),
  amount: z
    .number()
    .positive()
    .max(100000000000)
    .refine((v) => Math.round(v * 100) === v * 100),
  payment_method: z.enum(["CASH", "BANK"]).default("CASH"),
  cash_account_id: z.number().int().positive().optional(),
});
// Kasir retail: harga jual dimasukkan manual pada setiap transaksi.
router.get("/api/retail/options", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  try {
    const [warehouseRows] = await pool.query<RowDataPacket[]>(
      `SELECT id FROM stock_locations WHERE tenant_id=? AND location_type='WAREHOUSE' AND is_active=1 ORDER BY id`,
      [tenantId],
    );
    if (warehouseRows.length !== 1)
      throw new Error("Harus ada tepat satu gudang aktif; dukungan multi-gudang belum tersedia.");
    const warehouseId = Number(warehouseRows[0].id);
    const [products] = await pool.query<RowDataPacket[]>(
      `SELECT p.id,p.sku,p.product_name,p.unit,p.average_cost,p.purchase_cost,p.retail_price,
        COALESCE(st.stock_qty,0) AS stock_qty
       FROM products p
       LEFT JOIN (
         SELECT product_id,
           SUM(CASE WHEN to_location_id=? THEN quantity ELSE 0 END) -
           SUM(CASE WHEN from_location_id=? THEN quantity ELSE 0 END) AS stock_qty
         FROM stock_movements
         WHERE (to_location_id=? OR from_location_id=?) AND tenant_id=?
         GROUP BY product_id
       ) st ON st.product_id=p.id
       WHERE p.tenant_id=? AND p.is_active=1 ORDER BY p.product_name`,
      [warehouseId, warehouseId, warehouseId, warehouseId, tenantId, tenantId],
    );
    const [accounts] = await pool.query<RowDataPacket[]>(
      `SELECT id,account_name,account_type,source_type FROM cash_accounts WHERE tenant_id=? AND is_active=1 AND source_type IN ('RETAIL','GENERAL') ORDER BY account_name`,
      [tenantId],
    );
    res.json({ ok: true, products, accounts });
  } catch (error) {
    console.error("Gagal memuat opsi kasir retail:", error);
    res.status(500).json({ ok: false, message: "Gagal memuat produk dan akun kas/bank." });
  }
});

router.post("/api/retail/sales", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  const saleDate = String(req.body?.sale_date || "");
  const cashAccountId = Number(req.body?.cash_account_id);
  const rawItems = req.body?.items;
  if (
    !isDateOnly(saleDate) ||
    !Number.isInteger(cashAccountId) ||
    cashAccountId < 1 ||
    !Array.isArray(rawItems) ||
    rawItems.length < 1 ||
    rawItems.length > 100
  ) {
    return res
      .status(400)
      .json({
        ok: false,
        message: "Tanggal, akun kas/bank, dan rincian barang wajib diisi dengan benar.",
      });
  }
  const items = rawItems.map((x: any) => ({
    productId: Number(x.product_id),
    quantity: Number(x.quantity),
    unitPrice: Number(x.unit_price),
  }));
  if (items.length > 100)
    return res.status(400).json({ ok: false, message: "Maksimal 100 baris barang per transaksi." });
  if (
    items.some(
      (x: any) =>
        !Number.isInteger(x.productId) ||
        x.productId < 1 ||
        !Number.isFinite(x.quantity) ||
        x.quantity <= 0 ||
        x.quantity > 1000000 ||
        !hasAtMost3Decimals(x.quantity) ||
        !Number.isFinite(x.unitPrice) ||
        x.unitPrice <= 0 ||
        x.unitPrice > 1000000000 ||
        !hasAtMost2Decimals(x.unitPrice),
    )
  ) {
    return res
      .status(400)
      .json({
        ok: false,
        message:
          "Setiap barang wajib memiliki produk, jumlah positif, dan harga jual manual lebih dari nol.",
      });
  }
  if (new Set(items.map((x: any) => x.productId)).size !== items.length)
    return res
      .status(400)
      .json({
        ok: false,
        message: "Produk yang sama tidak boleh dicantumkan dua kali; gabungkan jumlah dan harga.",
      });
  const totalQty = new Map<number, number>();
  for (const item of items)
    totalQty.set(item.productId, (totalQty.get(item.productId) || 0) + item.quantity);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await assertAccountingPeriodOpen(conn, saleDate, tenantId);
    const [cash] = await conn.execute<RowDataPacket[]>(
      `SELECT ca.id,ca.account_type,ca.source_type,COALESCE(mapped.id,fallback.id) ledger_id,COALESCE(mapped.account_code,fallback.account_code) ledger_code FROM cash_accounts ca LEFT JOIN accounts mapped ON mapped.id=ca.ledger_account_id AND mapped.tenant_id=ca.tenant_id AND mapped.is_active=1 LEFT JOIN accounts fallback ON fallback.account_code=IF(UPPER(ca.account_type)='BANK','1110','1100') AND fallback.tenant_id=ca.tenant_id AND fallback.is_active=1 WHERE ca.id=? AND ca.tenant_id=? AND ca.is_active=1 AND ca.source_type IN ('RETAIL','GENERAL') FOR UPDATE`,
      [cashAccountId, tenantId],
    );
    if (
      !cash.length ||
      !cash[0].ledger_id ||
      !validCashLedgerAccount(String(cash[0].account_type), String(cash[0].ledger_code))
    )
      throw new Error("Akun kas/bank tidak aktif atau ledger-nya tidak sesuai kelompok akun.");
    await assertCashBalance(
      conn,
      Number(cash[0].ledger_id),
      0,
      "akun penerimaan penjualan retail",
      tenantId,
    );
    const warehouseId = await getWarehouseLocationId(conn, tenantId);
    const cashCode = String(cash[0].account_type).toUpperCase() === "BANK" ? "1110" : "1100";
    const accountCodes = ["4100", "5100", "1300"];
    const [accounts] = await conn.query<RowDataPacket[]>(
      `SELECT id,account_code FROM accounts WHERE tenant_id=? AND account_code IN (?,?,?) AND is_active=1`,
      [tenantId, ...accountCodes],
    );
    const accountId = (code: string) =>
      Number(accounts.find((a: any) => String(a.account_code) === code)?.id || 0);
    const cashAccount = Number(cash[0].ledger_id || accountId(cashCode)),
      revenueAccount = accountId("4100"),
      cogsAccount = accountId("5100"),
      inventoryAccount = accountId("1300");
    if (!cashAccount || !revenueAccount || !cogsAccount || !inventoryAccount)
      throw new Error("Akun akuntansi kas, penjualan, HPP, atau persediaan belum lengkap.");
    const prepared: any[] = [];
    let subtotal = 0,
      costTotal = 0;
    for (const item of items) {
      const [products] = await conn.execute<RowDataPacket[]>(
        `SELECT id,sku,product_name,unit,average_cost,purchase_cost,retail_price,is_active FROM products WHERE id=? AND tenant_id=? FOR UPDATE`,
        [item.productId, tenantId],
      );
      if (!products.length || Number(products[0].is_active) !== 1)
        throw new Error("Produk tidak ditemukan atau sudah nonaktif.");
      const [stocks] = await conn.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(CASE WHEN to_location_id=? THEN quantity ELSE 0 END),0)-
          COALESCE(SUM(CASE WHEN from_location_id=? THEN quantity ELSE 0 END),0) AS stock_qty,
          COALESCE(SUM(CASE WHEN to_location_id=? THEN quantity*unit_cost ELSE 0 END),0)-
          COALESCE(SUM(CASE WHEN from_location_id=? THEN quantity*unit_cost ELSE 0 END),0) AS stock_value
         FROM stock_movements WHERE tenant_id=? AND product_id=? AND (to_location_id=? OR from_location_id=?)`,
        [
          warehouseId,
          warehouseId,
          warehouseId,
          warehouseId,
          tenantId,
          item.productId,
          warehouseId,
          warehouseId,
        ],
      );
      const available = Number(stocks[0]?.stock_qty || 0);
      if ((totalQty.get(item.productId) || 0) > available)
        throw new Error(
          `Stok gudang ${products[0].product_name} tidak cukup. Tersedia ${available} ${products[0].unit || "pcs"}.`,
        );
      const unitCost = locationAverageUnitCost(available, Number(stocks[0]?.stock_value || 0));
      const retailPriceSnapshot = Number(products[0].retail_price || 0);
      const overrideReason = String(
        rawItems.find((raw: any) => Number(raw.product_id) === item.productId)
          ?.price_override_reason || "",
      ).trim();
      if (
        needsRetailPriceOverride(retailPriceSnapshot, item.unitPrice) &&
        !validRetailOverrideReason(overrideReason)
      )
        throw new Error(
          `Harga retail ${products[0].product_name} di bawah harga master ${retailPriceSnapshot}; alasan override minimal 10 karakter wajib dicatat.`,
        );
      if (overrideReason.length > 500) throw new Error("Alasan override maksimal 500 karakter.");
      if (!validUnitCost(unitCost))
        throw new Error(
          `HPP ${products[0].product_name} belum valid/positif. Periksa harga beli atau HPP rata-rata sebelum transaksi.`,
        );
      const lineTotal = Math.round(item.quantity * item.unitPrice * 100) / 100;
      const lineCost = Math.round(item.quantity * unitCost * 100) / 100;
      prepared.push({
        ...item,
        skuSnapshot: String(products[0].sku || ""),
        productName: products[0].product_name,
        unitCost,
        lineTotal,
        lineCost,
        retailPriceSnapshot,
        overrideReason,
      });
      subtotal = Math.round((subtotal + lineTotal) * 100) / 100;
      costTotal = Math.round((costTotal + lineCost) * 100) / 100;
    }
    if (
      !Number.isFinite(subtotal) ||
      subtotal > 9000000000000000 ||
      !Number.isFinite(costTotal) ||
      costTotal > 9000000000000000
    )
      throw new Error("Total penjualan atau HPP melebihi batas nominal sistem.");
    const saleCode = `RTL-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const [sale] = await conn.execute<ResultSetHeader>(
      `INSERT INTO retail_sales (tenant_id,sale_code,sale_date,cash_account_id,subtotal,total,status,created_by_user_id)
       VALUES (?,?,?,?,?,?,'POSTED',?)`,
      [
        tenantId,
        saleCode,
        saleDate,
        cashAccountId,
        subtotal,
        subtotal,
        (req as any).identity?.id || null,
      ],
    );
    for (let n = 0; n < prepared.length; n++) {
      const item = prepared[n];
      await conn.execute(
        `INSERT INTO retail_sale_items (tenant_id,sale_id,product_id,product_name_snapshot,sku_snapshot,quantity,unit_price,unit_cost,line_total,cost_total,retail_price_snapshot,price_override_reason)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          tenantId,
          sale.insertId,
          item.productId,
          item.productName,
          item.skuSnapshot,
          item.quantity,
          item.unitPrice,
          item.unitCost,
          item.lineTotal,
          item.lineCost,
          item.retailPriceSnapshot,
          item.overrideReason || null,
        ],
      );
      if (
        item.overrideReason &&
        item.retailPriceSnapshot > 0 &&
        item.unitPrice < item.retailPriceSnapshot
      ) {
        await conn.execute(
          `INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'PRICE_OVERRIDE','RETAIL_SALE',?,?)`,
          [
            tenantId,
            (req as any).identity?.id || null,
            sale.insertId,
            `Override harga retail ${item.productName}; harga master ${item.retailPriceSnapshot}; harga transaksi ${item.unitPrice}; alasan: ${item.overrideReason}`,
          ],
        );
      }
      await conn.execute(
        `INSERT INTO stock_movements (tenant_id,movement_code,product_id,from_location_id,to_location_id,movement_type,quantity,unit_cost,reference_type,reference_id,note,created_by_user_id)
         VALUES (?,?,?,?,NULL,'RETAIL_SALE_OUT',?,?,'RETAIL_SALE',?,?,?)`,
        [
          tenantId,
          `${saleCode}-${n + 1}`,
          item.productId,
          warehouseId,
          item.quantity,
          item.unitCost,
          sale.insertId,
          `Penjualan retail ${saleCode}`,
          (req as any).identity?.id || null,
        ],
      );
    }
    for (const productId of prepared.map((item: any) => Number(item.productId)))
      await refreshProductAverageCost(conn, productId, tenantId);
    const journalCode = `JRN-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const [journal] = await conn.execute<ResultSetHeader>(
      `INSERT INTO journal_entries (tenant_id,journal_code,journal_date,source_type,source_id,description,status,created_by_user_id)
       VALUES (?,?,?, 'RETAIL_SALE', ?, ?, 'POSTED', ?)`,
      [
        tenantId,
        journalCode,
        saleDate,
        sale.insertId,
        `Penjualan retail ${saleCode}`,
        (req as any).identity?.id || null,
      ],
    );
    await conn.execute(
      `INSERT INTO journal_lines (tenant_id,journal_entry_id,account_id,debit,credit,description)
       VALUES (?,?,?, ?,0,'Penerimaan kas/bank retail'),(?,?,?,0,?,'Penjualan retail'),(?,?,?, ?,0,'HPP penjualan retail'),(?,?,?,0,?,'Pengurangan persediaan retail')`,
      [
        tenantId,
        journal.insertId,
        cashAccount,
        subtotal,
        tenantId,
        journal.insertId,
        revenueAccount,
        subtotal,
        tenantId,
        journal.insertId,
        cogsAccount,
        costTotal,
        tenantId,
        journal.insertId,
        inventoryAccount,
        costTotal,
      ],
    );
    await conn.execute(`UPDATE retail_sales SET journal_entry_id=? WHERE id=? AND tenant_id=?`, [
      journal.insertId,
      sale.insertId,
      tenantId,
    ]);
    await conn.execute(
      `INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'POST','RETAIL_SALE',?,?)`,
      [
        tenantId,
        (req as any).identity?.id || null,
        sale.insertId,
        `Penjualan retail ${saleCode}; total ${subtotal}; HPP ${costTotal}`,
      ],
    );
    await conn.commit();
    return res
      .status(201)
      .json({
        ok: true,
        message: "Penjualan retail tersimpan; stok gudang dan jurnal sudah diperbarui.",
        sale: {
          id: sale.insertId,
          sale_code: saleCode,
          total: subtotal,
          cost_total: costTotal,
          gross_profit: Math.round((subtotal - costTotal) * 100) / 100,
        },
      });
  } catch (error) {
    await conn.rollback();
    return res
      .status(400)
      .json({
        ok: false,
        message: safeOperationalMessage(error, "Penjualan retail gagal disimpan."),
      });
  } finally {
    conn.release();
  }
});

router.post("/api/expenses", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ ok: false, message: "Data pengeluaran tidak valid." });
  const data = parsed.data;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await assertAccountingPeriodOpen(conn, data.expense_date, tenantId);
    const [expenseAccount] = await conn.execute<RowDataPacket[]>(
      `SELECT id FROM accounts WHERE tenant_id=? AND account_code='6100' AND is_active=1 LIMIT 1`,
      [tenantId],
    );
    const [cashAccount] = await conn.execute<RowDataPacket[]>(
      `SELECT ca.id,ca.account_type,COALESCE(mapped.id,fallback.id) ledger_id,COALESCE(mapped.account_code,fallback.account_code) ledger_code FROM cash_accounts ca LEFT JOIN accounts mapped ON mapped.id=ca.ledger_account_id AND mapped.tenant_id=ca.tenant_id AND mapped.is_active=1 LEFT JOIN accounts fallback ON fallback.account_code=IF(UPPER(ca.account_type)='BANK','1110','1100') AND fallback.tenant_id=ca.tenant_id AND fallback.is_active=1 WHERE ca.id=COALESCE(?,(SELECT id FROM cash_accounts WHERE tenant_id=? AND account_type=? AND is_active=1 ORDER BY id LIMIT 1)) AND ca.tenant_id=? AND ca.is_active=1 FOR UPDATE`,
      [data.cash_account_id || null, tenantId, data.payment_method, tenantId],
    );
    if (
      !expenseAccount.length ||
      !cashAccount.length ||
      !cashAccount[0].ledger_id ||
      String(cashAccount[0].account_type).toUpperCase() !== data.payment_method ||
      !validCashLedgerAccount(
        String(cashAccount[0].account_type),
        String(cashAccount[0].ledger_code),
      )
    )
      throw new Error(
        "Akun beban atau ledger kas/bank tidak tersedia atau tidak sesuai kelompok akun.",
      );
    await assertCashBalance(
      conn,
      Number(cashAccount[0].ledger_id),
      data.amount,
      "kas/bank untuk pengeluaran",
      tenantId,
    );
    const expenseCode = `BEB-${new Date()
      .toISOString()
      .replace(/[-:.TZ]/g, "")
      .slice(0, 14)}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO expenses (tenant_id,expense_code,expense_date,category,description,amount,payment_method,cash_account_id,posted_at) VALUES (?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)`,
      [
        tenantId,
        expenseCode,
        data.expense_date,
        data.category,
        data.description || null,
        data.amount,
        data.payment_method,
        cashAccount[0].id,
      ],
    );
    const journalCode = `JU-${new Date()
      .toISOString()
      .replace(/[-:.TZ]/g, "")
      .slice(0, 14)}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const [j] = await conn.execute<ResultSetHeader>(
      `INSERT INTO journal_entries (tenant_id,journal_code,journal_date,source_type,source_id,description,status,created_by_user_id) VALUES (?,?,?, 'EXPENSE', ?, ?, 'POSTED', ?)`,
      [
        tenantId,
        journalCode,
        data.expense_date,
        result.insertId,
        `Pengeluaran ${data.category}`,
        (req as any).identity?.id || null,
      ],
    );
    await conn.execute(
      `INSERT INTO journal_lines (tenant_id,journal_entry_id,account_id,debit,credit,description) VALUES (?,?,?,?,0,?), (?,?,?,0,?,?)`,
      [
        tenantId,
        j.insertId,
        expenseAccount[0].id,
        data.amount,
        data.category,
        tenantId,
        j.insertId,
        cashAccount[0].ledger_id,
        data.amount,
        "Pengeluaran kas/bank",
      ],
    );
    await conn.execute(
      `INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'POST','EXPENSE',?,?)`,
      [
        tenantId,
        (req as any).identity?.id || null,
        result.insertId,
        `Pengeluaran ${expenseCode}; kategori ${data.category}; jumlah ${data.amount}`,
      ],
    );
    await conn.commit();
    return res
      .status(201)
      .json({
        ok: true,
        message: "Pengeluaran dan jurnal berhasil dicatat.",
        expense_code: expenseCode,
      });
  } catch (error) {
    await conn.rollback();
    return res
      .status(400)
      .json({ ok: false, message: safeOperationalMessage(error, "Gagal mencatat pengeluaran.") });
  } finally {
    conn.release();
  }
});

// Pembayaran utang pemasok: dapat dicicil dan dialokasikan ke beberapa faktur.

export default router;
