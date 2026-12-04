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
router.get("/api/products", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT p.id, p.sku, p.product_name, p.unit, p.purchase_cost,
              p.distributor_price, p.retail_price, p.min_stock, p.sales_moq, p.is_active,
              COALESCE(st.stock_qty, 0) AS stock_qty
       FROM products p
       LEFT JOIN (
         SELECT sm.product_id,
           SUM(CASE WHEN sm.to_location_id = sl.id THEN sm.quantity ELSE 0 END) -
           SUM(CASE WHEN sm.from_location_id = sl.id THEN sm.quantity ELSE 0 END) AS stock_qty
         FROM stock_movements sm
         JOIN stock_locations sl ON sl.id = sm.to_location_id OR sl.id = sm.from_location_id
         WHERE sm.tenant_id = ? AND sl.tenant_id = ? AND sl.location_type = 'WAREHOUSE' AND sl.is_active = 1
         GROUP BY sm.product_id
       ) st ON st.product_id = p.id
       WHERE p.tenant_id = ?
       ORDER BY p.product_name`, [tenantId, tenantId, tenantId]
    );
    res.json({ ok: true, products: rows });
  } catch (error) {
    console.error("Gagal mengambil produk:", error);
    res.status(500).json({ ok: false, message: "Gagal mengambil daftar produk." });
  }
});

const productSchema = z.object({
  sku: z.string().trim().max(50).optional(),
  product_name: z.string().trim().min(1).max(150),
  unit: z.string().trim().min(1).max(30).default("pcs"),
  purchase_cost: z.number().nonnegative().max(1000000000).refine(v=>hasAtMost2Decimals(v)).default(0),
  distributor_price: z.number().nonnegative().max(1000000000).refine(v=>hasAtMost2Decimals(v)).default(0),
  retail_price: z.number().nonnegative().max(1000000000).refine(v=>hasAtMost2Decimals(v)).default(0),
  min_stock: z.number().nonnegative().max(1000000).refine(v=>hasAtMost3Decimals(v)).default(0),
  sales_moq: z.number().positive().max(1000000).refine(v=>hasAtMost3Decimals(v)).default(1)
}).superRefine((data,ctx)=>{if(data.retail_price>0&&data.distributor_price>data.retail_price)ctx.addIssue({code:z.ZodIssueCode.custom,path:['distributor_price'],message:'Harga Sales tidak boleh lebih tinggi dari harga Ecer jika harga Ecer sudah diisi.'});});

router.get("/api/products/:id/price-history",async(req,res)=>{
  const tenantId = Number((req as any).tenantId);
  const id=Number(req.params.id);
  if(!Number.isInteger(id)||id<1)return res.status(400).json({ok:false,message:'ID produk tidak valid.'});
  try{
    const [product]=await pool.execute<RowDataPacket[]>(`SELECT id,sku,product_name FROM products WHERE id=? AND tenant_id=?`,[id,tenantId]);
    if(!product.length)return res.status(404).json({ok:false,message:'Produk tidak ditemukan.'});
    const [rows]=await pool.execute<RowDataPacket[]>(`SELECT id,effective_date,purchase_cost,last_purchase_cost,average_cost,distributor_price,retail_price,source,changed_by_user_id,created_at FROM product_price_history WHERE product_id=? AND tenant_id=? ORDER BY effective_date DESC,id DESC LIMIT 200`,[id,tenantId]);
    return res.json({ok:true,product:product[0],history:rows});
  }catch{return res.status(500).json({ok:false,message:'Histori harga tidak dapat dimuat. Pastikan migration 010 sudah dijalankan.'});}
});

router.post("/api/products", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, message: "Nama produk wajib diisi dan data harga harus benar." });
  const data = parsed.data;
  const sku = data.sku || `SKU-${Date.now()}-${randomUUID().slice(0, 4).toUpperCase()}`;
  const conn=await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO products (tenant_id, sku, product_name, unit, purchase_cost, last_purchase_cost, average_cost, distributor_price, retail_price, min_stock, sales_moq, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [tenantId, sku, data.product_name, data.unit, data.purchase_cost, data.purchase_cost, data.purchase_cost, data.distributor_price, data.retail_price, data.min_stock, data.sales_moq]
    );
    await conn.execute(`INSERT INTO product_price_history (tenant_id,product_id,effective_date,purchase_cost,last_purchase_cost,average_cost,distributor_price,retail_price,source,changed_by_user_id) VALUES (?,?,?,?,?,?,?,?, 'MANUAL',?)`,[tenantId,result.insertId,todayJakarta(),data.purchase_cost,data.purchase_cost,data.purchase_cost,data.distributor_price,data.retail_price,(req as any).identity?.id||null]);
    await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?, ?,"CREATE","PRODUCT",?,?)`,[tenantId,(req as any).identity?.id||null,result.insertId,`Produk dibuat: ${sku} - ${data.product_name}; harga Sales ${data.distributor_price}; harga Ecer ${data.retail_price}; MOQ ${data.sales_moq}`]);
    await conn.commit();
    res.status(201).json({ ok: true, message: "Produk berhasil ditambahkan.", product_id: result.insertId });
  } catch (error) {
    await conn.rollback();
    const duplicate = (error as { code?: string })?.code === "ER_DUP_ENTRY";
    res.status(duplicate ? 409 : 500).json({ ok: false, message: duplicate ? "SKU sudah digunakan. Coba simpan lagi agar SKU dibuat otomatis." : "Gagal menyimpan produk." });
  } finally { conn.release(); }
});

router.put("/api/products/:id", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  const id = Number(req.params.id);
  const parsed = productSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id < 1 || !parsed.success) return res.status(400).json({ ok: false, message: "Data produk tidak valid." });
  const d = parsed.data;
  const conn=await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [before]=await conn.execute<RowDataPacket[]>(`SELECT sales_moq,distributor_price,retail_price FROM products WHERE id=? AND tenant_id=? AND is_active=1 FOR UPDATE`,[id,tenantId]);
    if(!before.length){await conn.rollback();return res.status(404).json({ok:false,message:'Produk tidak ditemukan atau nonaktif.'});}
    const sku = d.sku || `SKU-${Date.now()}-${randomUUID().slice(0, 4).toUpperCase()}`;
    const [result]=await conn.execute<ResultSetHeader>(
      `UPDATE products SET sku=?, product_name=?, unit=?, purchase_cost=?, distributor_price=?, retail_price=?, min_stock=?, sales_moq=? WHERE id=? AND tenant_id=? AND is_active=1`,
      [sku, d.product_name, d.unit, d.purchase_cost, d.distributor_price, d.retail_price, d.min_stock, d.sales_moq, id, tenantId]
    );
    if(!result.affectedRows){await conn.rollback();return res.status(404).json({ok:false,message:"Produk tidak ditemukan atau nonaktif."});}
    const [current]=await conn.execute<RowDataPacket[]>(`SELECT purchase_cost,last_purchase_cost,average_cost,distributor_price,retail_price FROM products WHERE id=? AND tenant_id=?`,[id,tenantId]);
    await conn.execute(`INSERT INTO product_price_history (tenant_id,product_id,effective_date,purchase_cost,last_purchase_cost,average_cost,distributor_price,retail_price,source,changed_by_user_id) VALUES (?,?,?,?,?,?,?,?,'MANUAL',?)`,[tenantId,id,todayJakarta(),current[0].purchase_cost,current[0].last_purchase_cost,current[0].average_cost,current[0].distributor_price,current[0].retail_price,(req as any).identity?.id||null]);

    await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?, ?,"UPDATE","PRODUCT",?,?)`,[tenantId,(req as any).identity?.id||null,id,`Produk diperbarui: ${sku} - ${d.product_name}; harga Sales ${before[0].distributor_price} -> ${d.distributor_price}; harga Ecer ${before[0].retail_price} -> ${d.retail_price}; MOQ ${before[0].sales_moq} -> ${d.sales_moq}`]);
    await conn.commit();
    res.json({ ok: true, message: "Produk berhasil diperbarui." });
  } catch (error) {
    await conn.rollback();
    const duplicate = (error as { code?: string })?.code === "ER_DUP_ENTRY";
    res.status(duplicate ? 409 : 500).json({ ok: false, message: duplicate ? "SKU sudah digunakan." : "Gagal memperbarui produk." });
  } finally { conn.release(); }
});

router.patch("/api/products/:id/status", async (req, res) => {
  const tenantId = Number((req as any).tenantId);
  const id = Number(req.params.id);
  const active = req.body?.is_active;
  if (!Number.isInteger(id) || id < 1 || typeof active !== "boolean") return res.status(400).json({ ok: false, message: "Status produk tidak valid." });
  const conn=await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result]=await conn.execute<ResultSetHeader>("UPDATE products SET is_active=? WHERE id=? AND tenant_id=?", [active ? 1 : 0, id, tenantId]);
    if(!result.affectedRows){await conn.rollback();return res.status(404).json({ok:false,message:"Produk tidak ditemukan."});}
    await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?, ?,"STATUS","PRODUCT",?,?)`,[tenantId,(req as any).identity?.id||null,id,active?"Produk diaktifkan":"Produk dinonaktifkan"]);
    await conn.commit();
    res.json({ ok: true, message: active ? "Produk diaktifkan." : "Produk dinonaktifkan." });
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ ok: false, message: "Gagal mengubah status produk." });
  } finally { conn.release(); }
});

export default router;
