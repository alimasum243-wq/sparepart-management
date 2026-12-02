import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { pool } from "../../db.js";
import { assertCanCreateTenantTransaction } from "../../shared/plan-guard.js";
import { authMiddleware, ownerMiddleware } from "../../distributor.js";
import { money2, isDateOnly, hasAtMost2Decimals, hasAtMost3Decimals, needsRetailPriceOverride, validRetailOverrideReason, salesQuantityMeetsMoq, validUnitCost, cashSessionExpectedClosing, cashSessionVariance, validCashSessionCount, validCashSessionCancelReason, validTransactionHistoryPagination, validCashAccountSource, safeOperationalMessage, locationAverageUnitCost, manualJournalAccountAllowed, validOpeningBalanceAmount, validCashLedgerAccount } from "../../validation.js";
import { todayJakarta, getWarehouseLocationId, stockBalanceAtLocation, refreshProductAverageCost, assertAccountingPeriodOpen, purchaseReturnMigrationStatus, assertCashBalance } from "../shared.js";

const router = Router();
const purchaseSchema = z.object({
  supplier_id: z.number().int().positive(),
  purchase_date: z.string().refine(isDateOnly),
  supplier_invoice_no: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(1000).optional(),
  payment_method: z.enum(["CASH", "BANK"]),
  cash_account_id: z.number().int().positive(),
  items: z.array(
    z.object({
      product_id: z.number().int().positive(),
      quantity: z.number().positive().max(1000000).refine(v=>hasAtMost3Decimals(v)),
      unit_cost: z.number().positive().max(1000000000).refine(v=>hasAtMost2Decimals(v))
    })
  ).min(1).max(100)
});

// Mencatat pembelian dan menerima barang ke gudang.
router.post("/api/purchases", async (req, res) => {
  const tenantId=Number((req as any).tenantId);
  const parsed = purchaseSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      message: "Data pembelian tidak valid.",
      errors: parsed.error.issues
    });
  }

  const data = parsed.data;
  const invoiceNo=data.supplier_invoice_no?.trim()||null;

  // Satu produk hanya boleh muncul sekali dalam satu faktur.
  const productIds = data.items.map(item => item.product_id);
  if (new Set(productIds).size !== productIds.length) {
    return res.status(400).json({
      ok: false,
      message: "Produk yang sama tidak boleh dimasukkan dua kali. Gabungkan jumlahnya."
    });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    await assertCanCreateTenantTransaction(connection,tenantId,data.purchase_date);
    await assertAccountingPeriodOpen(connection,data.purchase_date,tenantId);

    // Pastikan supplier tersedia.
    const [supplierRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id
       FROM suppliers
       WHERE id = ? AND tenant_id=? AND is_active = 1
       FOR UPDATE`,
      [data.supplier_id,tenantId]
    );

    if (supplierRows.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        ok: false,
        message: "Supplier tidak ditemukan atau tidak aktif."
      });
    }

    const warehouseId=await getWarehouseLocationId(connection,tenantId);
    let cashAccountId:number,cashLedgerId:number;
    const [cashRows]=await connection.execute<RowDataPacket[]>(
      `SELECT ca.id,ca.account_type,
        COALESCE(mapped.id,fallback.id) ledger_id,
        COALESCE(mapped.account_code,fallback.account_code) ledger_code
       FROM cash_accounts ca
       LEFT JOIN accounts mapped ON mapped.id=ca.ledger_account_id AND mapped.tenant_id=? AND mapped.is_active=1
       LEFT JOIN accounts fallback ON fallback.account_code=IF(UPPER(ca.account_type)='BANK','1110','1100') AND fallback.tenant_id=? AND fallback.is_active=1
       WHERE ca.id=? AND ca.tenant_id=? AND ca.is_active=1
       FOR UPDATE`,
      [tenantId,tenantId,data.cash_account_id,tenantId]
    );
    if(!cashRows.length||!cashRows[0].ledger_id||
       String(cashRows[0].account_type).toUpperCase()!==data.payment_method||
       !validCashLedgerAccount(String(cashRows[0].account_type),String(cashRows[0].ledger_code))) {
      throw new Error('Akun kas/bank tidak aktif, ledger belum terhubung, atau kelompok akun tidak sesuai.');
    }
    cashAccountId=Number(cashRows[0].id);
    cashLedgerId=Number(cashRows[0].ledger_id);

    const purchaseCode =
      "PB-" +
      new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14) +
      "-" +
      randomUUID().slice(0, 6).toUpperCase();

    let subtotal = 0;

    for (const item of data.items) {
      subtotal += item.quantity * item.unit_cost;
    }

    subtotal = Math.round(subtotal * 100) / 100;
    if(!Number.isFinite(subtotal)||subtotal>9000000000000000)throw new Error('Total pembelian melebihi batas nominal sistem.');
    if(cashLedgerId&&subtotal>0)await assertCashBalance(connection,cashLedgerId,subtotal,'kas/bank untuk pembelian',tenantId);

    const [purchaseResult] = await connection.execute<ResultSetHeader>(
      `INSERT INTO purchases
       (tenant_id,purchase_code, supplier_invoice_no, supplier_id,cash_account_id,
        purchase_date, subtotal, discount,
        shipping_cost, grand_total, notes, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 'POSTED')`,
      [
        tenantId,
        purchaseCode,
        invoiceNo,
        data.supplier_id,
        cashAccountId,
        data.purchase_date,
        subtotal,
        subtotal,
        data.notes || null
      ]
    );

    const purchaseId = purchaseResult.insertId;

    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i];

      // Kunci data produk agar perhitungan stok tidak bertabrakan.
      const [productRows] = await connection.execute<RowDataPacket[]>(
        `SELECT id, product_name
         FROM products
         WHERE id = ? AND tenant_id=? AND is_active = 1
         FOR UPDATE`,
        [item.product_id,tenantId]
      );

      if (productRows.length === 0) {
        throw new Error(
          `Produk dengan ID ${item.product_id} tidak ditemukan atau tidak aktif.`
        );
      }

      const productName = productRows[0].product_name;

      // Hitung jumlah dan nilai persediaan milik usaha di semua lokasi internal, termasuk stok konsinyasi.
      const [stockRows] = await connection.execute<RowDataPacket[]>(
        `SELECT
           COALESCE(SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity ELSE 0 END), 0) -
           COALESCE(SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity ELSE 0 END), 0) AS current_qty,
           COALESCE(SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity * unit_cost ELSE 0 END), 0) -
           COALESCE(SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity * unit_cost ELSE 0 END), 0) AS current_value
         FROM stock_movements
         WHERE tenant_id=? AND product_id = ?`,
        [tenantId,item.product_id]
      );

      const oldQty = Number(stockRows[0].current_qty || 0);
      const oldValue = Number(stockRows[0].current_value || 0);

      const newQty = oldQty + item.quantity;

      const newAverageCost =
        newQty > 0
          ? (oldValue + item.quantity * item.unit_cost) / newQty
          : item.unit_cost;

      const lineTotal =
        Math.round(item.quantity * item.unit_cost * 100) / 100;

      // Simpan rincian faktur.
      await connection.execute(
        `INSERT INTO purchase_items
         (tenant_id,purchase_id, product_id, product_name_snapshot,
          quantity, unit_cost, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          tenantId,
          purchaseId,
          item.product_id,
          productName,
          item.quantity,
          item.unit_cost,
          lineTotal
        ]
      );

      // Barang masuk ke gudang.
      // unit_cost menyimpan harga beli aktual, bukan rata-rata baru.
      await connection.execute(
        `INSERT INTO stock_movements
         (tenant_id,movement_code, product_id, from_location_id,
          to_location_id, movement_type, quantity,
          unit_cost, reference_type, reference_id, note, created_by_user_id)
         VALUES (?, ?, ?, NULL, ?, 'PURCHASE_IN', ?, ?, 'PURCHASE', ?, ?, ?)`,
        [
          tenantId,
          `${purchaseCode}-${i + 1}`,
          item.product_id,
          warehouseId,
          item.quantity,
          item.unit_cost,
          purchaseId,
          `Penerimaan dari pembelian ${purchaseCode}`,
          (req as any).identity?.id || null
        ]
      );

      // Simpan harga beli terakhir dan HPP rata-rata secara terpisah.
      await connection.execute(
        `UPDATE products
         SET last_purchase_cost = ?,
             average_cost = ?
         WHERE id = ? AND tenant_id=?`,
        [
          item.unit_cost,
          Math.round(newAverageCost * 100) / 100,
          item.product_id,
          tenantId
        ]
      );
      await connection.execute(`INSERT INTO product_price_history (tenant_id,product_id,effective_date,purchase_cost,last_purchase_cost,average_cost,distributor_price,retail_price,source,changed_by_user_id) SELECT ?,id,?,purchase_cost,?, ?,distributor_price,retail_price,'PURCHASE',? FROM products WHERE id=? AND tenant_id=?`,[tenantId,data.purchase_date,item.unit_cost,Math.round(newAverageCost*100)/100,(req as any).identity?.id||null,item.product_id,tenantId]);
    }

    // Setiap pembelian wajib lunas: debit persediaan, kredit kas/bank.
    const [inventoryAccounts] = await connection.execute<RowDataPacket[]>(`SELECT id FROM accounts WHERE tenant_id=? AND account_code='1300' AND is_active=1 LIMIT 1`,[tenantId]);
    if (!inventoryAccounts.length || !cashLedgerId) throw new Error("Akun persediaan atau akun kas/bank belum tersedia.");
    const journalCode = `JU-${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0,14)}-${randomUUID().slice(0,6).toUpperCase()}`;
    const description = `Pembelian ${purchaseCode} - dibayar ${data.payment_method.toLowerCase()}`;
    const [journalResult] = await connection.execute<ResultSetHeader>(
      `INSERT INTO journal_entries (tenant_id,journal_code,journal_date,source_type,source_id,description,status,created_by_user_id) VALUES (?,?,?, 'PURCHASE', ?, ?, 'POSTED', ?)`,
      [tenantId,journalCode,data.purchase_date,purchaseId,description,(req as any).identity?.id || null]
    );
    await connection.execute(
      `INSERT INTO journal_lines (tenant_id,journal_entry_id,account_id,debit,credit,description) VALUES (?,?,?,?,0,?), (?,?,?,0,?,?)`,
      [tenantId,journalResult.insertId,inventoryAccounts[0].id,subtotal,'Penambahan persediaan',journalResult.insertId,cashLedgerId,subtotal,`Pembayaran dari ${data.payment_method.toLowerCase()}`]
    );

    {
      const paymentCode = `BAY-${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0,14)}-${randomUUID().slice(0,6).toUpperCase()}`;
      const [paymentResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO supplier_payments (tenant_id,payment_code,supplier_id,payment_date,payment_method,cash_account_id,amount,notes,posted_at) VALUES (?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)`,
        [tenantId,paymentCode,data.supplier_id,data.purchase_date,data.payment_method,cashAccountId,subtotal,`Pelunasan pembelian ${purchaseCode}`]
      );
      await connection.execute(
        `INSERT INTO supplier_payment_allocations (tenant_id,supplier_payment_id,purchase_id,allocated_amount) VALUES (?,?,?,?)`,
        [tenantId,paymentResult.insertId,purchaseId,subtotal]
      );
    }

    await connection.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'POST','PURCHASE',?,?)`,[tenantId,(req as any).identity?.id||null,purchaseId,`Pembelian ${purchaseCode}; total ${subtotal}; metode ${data.payment_method}`]);
  await connection.commit();

    return res.status(201).json({
      ok: true,
      message: `Pembelian lunas ${data.payment_method.toLowerCase()} berhasil dicatat; stok bertambah dan kas/bank berkurang.`,
      purchase: {
        id: purchaseId,
        purchase_code: purchaseCode,
        supplier_id: data.supplier_id,
        purchase_date: data.purchase_date,
        subtotal,
        grand_total: subtotal,
        item_count: data.items.length
      }
    });
  } catch (error) {
    await connection.rollback();

    console.error("Gagal menyimpan pembelian:", error);

    return res.status(500).json({
      ok: false,
      message:
        safeOperationalMessage(error,"Terjadi kesalahan saat menyimpan pembelian.")
    });
  } finally {
    connection.release();
  }
});

// Pengeluaran usaha: jurnal beban terhadap kas/bank dalam transaksi atomik.

export default router;
