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
router.get("/api/returns/options",async (req,res)=>{
 const tenantId=Number((req as any).tenantId);
 try{
  const [migrationState]=await pool.query<RowDataPacket[]>(`
   SELECT
    (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='purchase_returns' AND COLUMN_NAME IN ('payable_offset_amount','supplier_credit_amount')) purchase_return_columns,
    (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('purchase_returns','supplier_credit_notes','supplier_credit_settlements')) required_tables,
    (SELECT COUNT(*) FROM accounts WHERE tenant_id=? AND account_code='1210' AND account_type='ASSET' AND is_active=1) supplier_credit_account
  `,[tenantId,tenantId]);
  const migration=purchaseReturnMigrationStatus(migrationState[0]);
  const [purchases]=await pool.query<RowDataPacket[]>(`
   SELECT p.id,p.purchase_code,p.purchase_date,p.supplier_id,s.supplier_name,
     pi.id purchase_item_id,pi.product_id,pi.product_name_snapshot,pi.quantity,pi.unit_cost,
     GREATEST(pi.quantity-COALESCE(r.returned_qty,0),0) remaining_qty
   FROM purchases p JOIN suppliers s ON s.id=p.supplier_id AND s.tenant_id=p.tenant_id JOIN purchase_items pi ON pi.purchase_id=p.id AND pi.tenant_id=p.tenant_id
   LEFT JOIN (SELECT purchase_item_id,SUM(quantity) returned_qty FROM purchase_return_items WHERE tenant_id=? GROUP BY purchase_item_id) r ON r.purchase_item_id=pi.id AND pi.tenant_id=?
   WHERE p.tenant_id=? AND p.status='POSTED' AND pi.quantity>COALESCE(r.returned_qty,0)
   ORDER BY p.purchase_date DESC,p.id DESC
  `,[tenantId,tenantId,tenantId]);
  const [sales]=await pool.query<RowDataPacket[]>(`
   SELECT s.id sale_id,s.sale_code,s.sale_date,si.id sale_item_id,si.product_id,si.product_name_snapshot,
     si.quantity,si.unit_price,si.unit_cost,
     GREATEST(si.quantity-COALESCE(r.returned_qty,0),0) remaining_qty
   FROM retail_sales s JOIN retail_sale_items si ON si.sale_id=s.id AND si.tenant_id=s.tenant_id
   LEFT JOIN (SELECT retail_sale_item_id,SUM(quantity) returned_qty FROM retail_sale_return_items WHERE tenant_id=? GROUP BY retail_sale_item_id) r ON r.retail_sale_item_id=si.id AND si.tenant_id=?
   WHERE s.tenant_id=? AND s.status='POSTED' AND si.quantity>COALESCE(r.returned_qty,0)
   ORDER BY s.sale_date DESC,s.id DESC
  `,[tenantId,tenantId,tenantId]);
  const [distributorSales]=await pool.query<RowDataPacket[]>(`
   SELECT r.id report_id,r.report_code,r.report_date,r.distributor_id,d.distributor_name,
     i.id report_item_id,i.product_id,i.product_name_snapshot,i.quantity_sold quantity,
     i.unit_price_snapshot unit_price,i.unit_cost_snapshot unit_cost,
     GREATEST(i.quantity_sold-COALESCE(x.returned_qty,0),0) remaining_qty
   FROM distributor_sales_reports r JOIN distributors d ON d.id=r.distributor_id AND d.tenant_id=r.tenant_id
   JOIN distributor_sales_report_items i ON i.report_id=r.id AND i.tenant_id=r.tenant_id
   LEFT JOIN (SELECT sales_report_item_id,SUM(quantity) returned_qty FROM distributor_sales_return_items WHERE tenant_id=? GROUP BY sales_report_item_id) x ON x.sales_report_item_id=i.id AND i.tenant_id=?
   WHERE r.tenant_id=? AND r.status='APPROVED' AND i.quantity_sold>COALESCE(x.returned_qty,0)
   ORDER BY r.report_date DESC,r.id DESC
  `,[tenantId,tenantId,tenantId]);
  res.json({ok:true,purchase_items:purchases,sale_items:sales,distributor_sale_items:distributorSales,purchase_returns_ready:migration.ready,purchase_returns_missing:migration.missing});
 }catch(error){console.error("Gagal memuat opsi retur:",error);res.status(500).json({ok:false,message:"Gagal memuat data faktur dan penjualan untuk retur. Pastikan migrasi 006 sudah dijalankan."});}
});

router.post("/api/returns/purchase",async(req,res)=>{
 const tenantId=Number((req as any).tenantId);
 const purchaseId=Number(req.body?.purchase_id),date=String(req.body?.return_date||""),items=req.body?.items;
 if(!Number.isInteger(purchaseId)||purchaseId<1||!isDateOnly(date)||!Array.isArray(items)||!items.length||items.length>100)
  return res.status(400).json({ok:false,message:"Faktur, tanggal retur, dan rincian barang wajib diisi."});
 const normalized=items.map((x:any)=>({purchaseItemId:Number(x.purchase_item_id),quantity:Number(x.quantity)}));
 if(normalized.some((x:any)=>!Number.isInteger(x.purchaseItemId)||x.purchaseItemId<1||!Number.isFinite(x.quantity)||x.quantity<=0||x.quantity>1000000||!hasAtMost3Decimals(x.quantity))||new Set(normalized.map((x:any)=>x.purchaseItemId)).size!==normalized.length)
  return res.status(400).json({ok:false,message:"Rincian retur tidak valid atau barang tercantum ganda."});
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  await assertCanCreateTenantTransaction(conn,tenantId,date);
  await assertAccountingPeriodOpen(conn,date,tenantId);
  const warehouseId=await getWarehouseLocationId(conn,tenantId);
  const [purchases]=await conn.execute<RowDataPacket[]>(`SELECT id,purchase_code,supplier_id FROM purchases WHERE id=? AND tenant_id=? AND status='POSTED' FOR UPDATE`,[purchaseId,tenantId]);
  if(!purchases.length)throw new Error("Faktur pembelian tidak ditemukan atau belum diposting.");
  const [inventory]=await conn.execute<RowDataPacket[]>(`SELECT id FROM accounts WHERE tenant_id=? AND account_code='1300' AND is_active=1 LIMIT 1`,[tenantId]);
  const [supplierCreditAccount]=await conn.execute<RowDataPacket[]>(`SELECT id FROM accounts WHERE tenant_id=? AND account_code='1210' AND account_type='ASSET' AND is_active=1 LIMIT 1 FOR UPDATE`,[tenantId]);
  if(!inventory.length||!supplierCreditAccount.length)throw new Error("Akun persediaan 1300 atau Piutang Retur Pemasok 1210 belum tersedia.");
  let total=0;const prepared:any[]=[];
  for(const item of normalized){
   const [rows]=await conn.execute<RowDataPacket[]>(`
    SELECT pi.id,pi.product_id,pi.product_name_snapshot,pi.quantity,pi.unit_cost,
      COALESCE((SELECT SUM(ri.quantity) FROM purchase_return_items ri WHERE ri.tenant_id=pi.tenant_id AND ri.purchase_item_id=pi.id),0) returned_qty
    FROM purchase_items pi WHERE pi.id=? AND pi.purchase_id=? AND pi.tenant_id=? FOR UPDATE`,[item.purchaseItemId,purchaseId,tenantId]);
   if(!rows.length)throw new Error("Barang bukan bagian dari faktur pembelian yang dipilih.");
   const line=rows[0],remaining=Number(line.quantity)-Number(line.returned_qty);
   const [productLock]=await conn.execute<RowDataPacket[]>(`SELECT id FROM products WHERE id=? AND tenant_id=? FOR UPDATE`,[line.product_id,tenantId]);
   if(!productLock.length)throw new Error('Produk retur tidak ditemukan.');
   if(item.quantity>remaining+0.000001)throw new Error(`Jumlah retur ${line.product_name_snapshot} melebihi sisa yang dapat diretur (${remaining}).`);
   const [stock]=await conn.execute<RowDataPacket[]>(`
    SELECT COALESCE(SUM(CASE WHEN to_location_id=? THEN quantity ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id=? THEN quantity ELSE 0 END),0) stock_qty
    FROM stock_movements WHERE tenant_id=? AND product_id=? AND (to_location_id=? OR from_location_id=?)`,[warehouseId,warehouseId,tenantId,line.product_id,warehouseId,warehouseId]);
   if(item.quantity>Number(stock[0]?.stock_qty||0)+0.000001)throw new Error(`Stok gudang ${line.product_name_snapshot} tidak cukup untuk retur ke pemasok.`);
   const amount=Math.round(item.quantity*Number(line.unit_cost)*100)/100;
   total=Math.round((total+amount)*100)/100;prepared.push({...item,line,amount});
  }
  if(!Number.isFinite(total)||total>9000000000000000)throw new Error('Total retur pembelian melebihi batas nominal sistem.');
  // All purchases are settled in full at entry. A return always becomes supplier receivable 1210.
  const payableOffset=0,creditAmount=total;
  const code=`RB-${Date.now()}-${randomUUID().slice(0,6).toUpperCase()}`;
  const [ret]=await conn.execute<ResultSetHeader>(`INSERT INTO purchase_returns (tenant_id,return_code,purchase_id,return_date,total,status,notes,payable_offset_amount,supplier_credit_amount) VALUES (?,?,?,?,?,'POSTED',?,?,?)`,[tenantId,code,purchaseId,date,total,String(req.body?.notes||"").slice(0,500)||null,payableOffset,creditAmount]);
  for(let i=0;i<prepared.length;i++){
   const x=prepared[i];
   await conn.execute(`INSERT INTO purchase_return_items (tenant_id,purchase_return_id,purchase_item_id,product_id,product_name_snapshot,quantity,unit_cost,line_total) VALUES (?,?,?,?,?,?,?,?)`,[tenantId,ret.insertId,x.purchaseItemId,x.line.product_id,x.line.product_name_snapshot,x.quantity,x.line.unit_cost,x.amount]);
   await conn.execute(`INSERT INTO stock_movements (tenant_id,movement_code,product_id,from_location_id,to_location_id,movement_type,quantity,unit_cost,reference_type,reference_id,note,created_by_user_id) VALUES (?,?,?, ?,NULL,'PURCHASE_RETURN_OUT',?,?,'PURCHASE_RETURN',?,?,?)`,[tenantId,`${code}-${i+1}`,x.line.product_id,warehouseId,x.quantity,x.line.unit_cost,ret.insertId,`Retur pembelian ${code}`,(req as any).identity?.id || null]);
  }
  for(const productId of new Set(prepared.map((x:any)=>Number(x.line.product_id)))){
   const [balance]=await conn.execute<RowDataPacket[]>(`SELECT COALESCE(SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity ELSE 0 END),0) qty,COALESCE(SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity*unit_cost ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity*unit_cost ELSE 0 END),0) value FROM stock_movements WHERE tenant_id=? AND product_id=?`,[tenantId,productId]);
   const qty=Number(balance[0].qty||0),value=Number(balance[0].value||0);
   await conn.execute(`UPDATE products SET average_cost=? WHERE id=? AND tenant_id=?`,[qty>0?Math.round(value/qty*100)/100:0,productId,tenantId]);
  }
  const journalCode=`JU-${Date.now()}-${randomUUID().slice(0,6).toUpperCase()}`;
  const [j]=await conn.execute<ResultSetHeader>(`INSERT INTO journal_entries (tenant_id,journal_code,journal_date,source_type,source_id,description,status,created_by_user_id) VALUES (?,?,?, 'PURCHASE_RETURN', ?, ?, 'POSTED', ?)`,[tenantId,journalCode,date,ret.insertId,`Retur pembelian ${purchases[0].purchase_code}`,(req as any).identity?.id || null]);
  await conn.execute(`INSERT INTO journal_lines (tenant_id,journal_entry_id,account_id,debit,credit,description) VALUES (?,?,?,?,0,'Piutang retur pemasok / kredit nota')`,[tenantId,j.insertId,supplierCreditAccount[0].id,creditAmount]);
  await conn.execute(`INSERT INTO journal_lines (tenant_id,journal_entry_id,account_id,debit,credit,description) VALUES (?,?,?,0,?,'Pengurangan persediaan karena retur')`,[tenantId,j.insertId,inventory[0].id,total]);
  let supplierCreditCode:string|null=null;
  supplierCreditCode=`KRD-${Date.now()}-${randomUUID().slice(0,6).toUpperCase()}`;
  await conn.execute(`INSERT INTO supplier_credit_notes (tenant_id,credit_code,supplier_id,purchase_return_id,original_amount,remaining_amount,status) VALUES (?,?,?,?,?,?,'OPEN')`,[tenantId,supplierCreditCode,purchases[0].supplier_id,ret.insertId,creditAmount,creditAmount]);
  await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'POST','PURCHASE_RETURN',?,?)`,[tenantId,(req as any).identity?.id||null,ret.insertId,`Retur pembelian ${code}; total ${total}`]);
  await conn.commit();res.status(201).json({ok:true,message:"Retur diposting sebagai piutang retur pemasok. Dana pengembalian dicatat saat pemasok benar-benar membayar.",return:{id:ret.insertId,return_code:code,total,payable_offset:0,supplier_credit:creditAmount,supplier_credit_code:supplierCreditCode}});
 }catch(error){await conn.rollback();res.status(400).json({ok:false,message:safeOperationalMessage(error,"Retur pembelian gagal.")});}finally{conn.release();}
});


export default router;
