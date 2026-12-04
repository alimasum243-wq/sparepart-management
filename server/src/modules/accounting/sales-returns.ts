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
router.post("/api/returns/retail-sale",async(req,res)=>{
 const tenantId=Number((req as any).tenantId);
 if(!Number.isSafeInteger(tenantId)||tenantId<=0)return res.status(401).json({ok:false,message:"Tenant tidak valid."});
 const saleId=Number(req.body?.sale_id),date=String(req.body?.return_date||""),items=req.body?.items;
 if(!Number.isInteger(saleId)||saleId<1||!isDateOnly(date)||!Array.isArray(items)||!items.length||items.length>100)
  return res.status(400).json({ok:false,message:"Transaksi penjualan, tanggal retur, dan rincian barang wajib diisi."});
 const normalized=items.map((x:any)=>({saleItemId:Number(x.retail_sale_item_id),quantity:Number(x.quantity)}));
 if(normalized.some((x:any)=>!Number.isInteger(x.saleItemId)||x.saleItemId<1||!Number.isFinite(x.quantity)||x.quantity<=0||x.quantity>1000000||!hasAtMost3Decimals(x.quantity))||new Set(normalized.map((x:any)=>x.saleItemId)).size!==normalized.length)
  return res.status(400).json({ok:false,message:"Rincian retur penjualan tidak valid atau barang tercantum ganda."});
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  await assertAccountingPeriodOpen(conn,date,tenantId);
  const [sales]=await conn.execute<RowDataPacket[]>(`SELECT rs.id,rs.sale_code,rs.cash_account_id FROM retail_sales rs WHERE rs.id=? AND rs.tenant_id=? AND rs.status='POSTED' FOR UPDATE`,[saleId,tenantId]);
  if(!sales.length)throw new Error("Transaksi penjualan retail tidak ditemukan.");
  const [cash]=await conn.execute<RowDataPacket[]>(`SELECT ca.id,ca.account_type,COALESCE(mapped.id,fallback.id) ledger_id,COALESCE(mapped.account_code,fallback.account_code) ledger_code FROM cash_accounts ca LEFT JOIN accounts mapped ON mapped.id=ca.ledger_account_id AND mapped.tenant_id=ca.tenant_id AND mapped.is_active=1 LEFT JOIN accounts fallback ON fallback.account_code=IF(UPPER(ca.account_type)='BANK','1110','1100') AND fallback.tenant_id=ca.tenant_id AND fallback.is_active=1 WHERE ca.id=? AND ca.tenant_id=? AND ca.is_active=1 FOR UPDATE`,[sales[0].cash_account_id,tenantId]);
  const [accounts]=await conn.query<RowDataPacket[]>(`SELECT a.id,a.account_code FROM accounts a WHERE a.tenant_id=? AND a.account_code IN ('4200','1300','5100') AND a.is_active=1`,[tenantId]);
  const accountId=(code:string)=>Number(accounts.find((a:any)=>a.account_code===code)?.id||0);
  const returnsAccount=accountId("4200"),inventory=accountId("1300"),cogs=accountId("5100");
  if(!cash.length||!cash[0].ledger_id||!validCashLedgerAccount(String(cash[0].account_type),String(cash[0].ledger_code))||!returnsAccount||!inventory||!cogs)throw new Error("Akun kas/bank/ledger, retur penjualan (4200), persediaan, atau HPP belum tersedia atau tidak sesuai.");
  const warehouseId=await getWarehouseLocationId(conn,tenantId);
  let refund=0,cost=0;const prepared:any[]=[];
  for(const item of normalized){
   const [rows]=await conn.execute<RowDataPacket[]>(`
    SELECT si.id,si.product_id,si.product_name_snapshot,si.quantity,si.unit_price,si.unit_cost,
      COALESCE((SELECT SUM(ri.quantity) FROM retail_sale_return_items ri WHERE ri.retail_sale_item_id=si.id AND ri.tenant_id=si.tenant_id),0) returned_qty
    FROM retail_sale_items si WHERE si.id=? AND si.sale_id=? AND si.tenant_id=? FOR UPDATE`,[item.saleItemId,saleId,tenantId]);
   if(!rows.length)throw new Error("Barang bukan bagian dari transaksi penjualan yang dipilih.");
   const line=rows[0],remaining=Number(line.quantity)-Number(line.returned_qty);
   const [productLock]=await conn.execute<RowDataPacket[]>(`SELECT p.id FROM products p WHERE p.id=? AND p.tenant_id=? FOR UPDATE`,[line.product_id,tenantId]);
   if(!productLock.length)throw new Error('Produk retur tidak ditemukan.');
   if(item.quantity>remaining+0.000001)throw new Error(`Jumlah retur ${line.product_name_snapshot} melebihi sisa yang dapat diretur (${remaining}).`);
   const refundLine=Math.round(item.quantity*Number(line.unit_price)*100)/100;
   const costLine=Math.round(item.quantity*Number(line.unit_cost)*100)/100;
   refund=Math.round((refund+refundLine)*100)/100;cost=Math.round((cost+costLine)*100)/100;prepared.push({...item,line,refundLine,costLine});
  }
  if(!Number.isFinite(refund)||refund>9000000000000000||!Number.isFinite(cost)||cost>9000000000000000)throw new Error('Total retur penjualan melebihi batas nominal sistem.');
  await assertCashBalance(conn,Number(cash[0].ledger_id),refund,'kas/bank untuk refund retur retail',tenantId);
  const code=`RJ-${Date.now()}-${randomUUID().slice(0,6).toUpperCase()}`;
  const [ret]=await conn.execute<ResultSetHeader>(`INSERT INTO retail_sale_returns (tenant_id,return_code,retail_sale_id,return_date,refund_total,cost_total,status,notes) VALUES (?,?,?,?,?,?,'POSTED',?)`,[tenantId,code,saleId,date,refund,cost,String(req.body?.notes||"").slice(0,500)||null]);
  for(let i=0;i<prepared.length;i++){
   const x=prepared[i];
   await conn.execute(`INSERT INTO retail_sale_return_items (tenant_id,retail_sale_return_id,retail_sale_item_id,product_id,product_name_snapshot,quantity,unit_price,unit_cost,refund_total,cost_total) VALUES (?,?,?,?,?,?,?,?,?,?)`,[tenantId,ret.insertId,x.saleItemId,x.line.product_id,x.line.product_name_snapshot,x.quantity,x.line.unit_price,x.line.unit_cost,x.refundLine,x.costLine]);
   await conn.execute(`INSERT INTO stock_movements (tenant_id,movement_code,product_id,from_location_id,to_location_id,movement_type,quantity,unit_cost,reference_type,reference_id,note,created_by_user_id) VALUES (?,?,?,NULL,?,'RETAIL_SALE_RETURN_IN',?,?,'RETAIL_SALE_RETURN',?,?,?)`,[tenantId,`${code}-${i+1}`,x.line.product_id,warehouseId,x.quantity,x.line.unit_cost,ret.insertId,`Retur penjualan retail ${code}`,(req as any).identity?.id || null]);
  }
  for(const productId of new Set(prepared.map((x:any)=>Number(x.line.product_id)))){
   const [balance]=await conn.execute<RowDataPacket[]>(`SELECT COALESCE(SUM(CASE WHEN sm.to_location_id IS NOT NULL THEN sm.quantity ELSE 0 END),0)-COALESCE(SUM(CASE WHEN sm.from_location_id IS NOT NULL THEN sm.quantity ELSE 0 END),0) qty,COALESCE(SUM(CASE WHEN sm.to_location_id IS NOT NULL THEN sm.quantity*sm.unit_cost ELSE 0 END),0)-COALESCE(SUM(CASE WHEN sm.from_location_id IS NOT NULL THEN sm.quantity*sm.unit_cost ELSE 0 END),0) value FROM stock_movements sm WHERE sm.product_id=? AND sm.tenant_id=?`,[productId,tenantId]);
   const qty=Number(balance[0].qty||0),value=Number(balance[0].value||0);
   await conn.execute(`UPDATE products SET average_cost=? WHERE id=? AND tenant_id=?`,[qty>0?Math.round(value/qty*100)/100:0,productId,tenantId]);
  }
  const journalCode=`JU-${Date.now()}-${randomUUID().slice(0,6).toUpperCase()}`;
  const [j]=await conn.execute<ResultSetHeader>(`INSERT INTO journal_entries (tenant_id,journal_code,journal_date,source_type,source_id,description,status,created_by_user_id) VALUES (?,?,?, 'RETAIL_SALE_RETURN', ?, ?, 'POSTED', ?)`,[tenantId,journalCode,date,ret.insertId,`Retur penjualan ${sales[0].sale_code}`,(req as any).identity?.id || null]);
  await conn.execute(`INSERT INTO journal_lines (tenant_id,journal_entry_id,account_id,debit,credit,description) VALUES (?,?,?,?,0,'Pengembalian uang penjualan'),(?,?,?,0,?,'Pengurangan kas/bank untuk refund'),(?,?,?,?,0,'Persediaan dari barang retur'),(?,?,?,0,?,'Pembalikan HPP barang retur')`,[tenantId,j.insertId,returnsAccount,refund,tenantId,j.insertId,cash[0].ledger_id,refund,tenantId,j.insertId,inventory,cost,tenantId,j.insertId,cogs,cost]);
  await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'POST','RETAIL_SALE_RETURN',?,?)`,[tenantId,(req as any).identity?.id||null,ret.insertId,`Retur penjualan retail ${code}; refund ${refund}; HPP ${cost}`]);
  await conn.commit();res.status(201).json({ok:true,message:"Retur penjualan berhasil dicatat. Refund, stok, dan jurnal sudah diperbarui.",return:{id:ret.insertId,return_code:code,refund_total:refund,cost_total:cost}});
 }catch(error){await conn.rollback();res.status(400).json({ok:false,message:safeOperationalMessage(error,"Retur penjualan gagal.")});}finally{conn.release();}
});

router.post("/api/returns/distributor-sale",async(req,res)=>{
 const tenantId=Number((req as any).tenantId);
 if(!Number.isSafeInteger(tenantId)||tenantId<=0)return res.status(401).json({ok:false,message:"Tenant tidak valid."});
 const reportId=Number(req.body?.sales_report_id),date=String(req.body?.return_date||""),items=req.body?.items;
 if(!Number.isInteger(reportId)||reportId<1||!isDateOnly(date)||!Array.isArray(items)||!items.length||items.length>100)
  return res.status(400).json({ok:false,message:"Laporan distributor, tanggal retur, dan rincian barang wajib diisi."});
 const normalized=items.map((x:any)=>({reportItemId:Number(x.sales_report_item_id),quantity:Number(x.quantity)}));
 if(normalized.some((x:any)=>!Number.isInteger(x.reportItemId)||x.reportItemId<1||!Number.isFinite(x.quantity)||x.quantity<=0||x.quantity>1000000||Math.round(x.quantity*1000)!==x.quantity*1000)||new Set(normalized.map((x:any)=>x.reportItemId)).size!==normalized.length)
  return res.status(400).json({ok:false,message:"Rincian retur distributor tidak valid atau barang tercantum ganda."});
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  await assertAccountingPeriodOpen(conn,date,tenantId);
  const [reports]=await conn.execute<RowDataPacket[]>(`SELECT r.id,r.report_code,r.distributor_id FROM distributor_sales_reports r WHERE r.id=? AND r.tenant_id=? AND r.status='APPROVED' FOR UPDATE`,[reportId,tenantId]);
  if(!reports.length)throw new Error("Laporan distributor tidak ditemukan atau belum disetujui.");
  const [location]=await conn.execute<RowDataPacket[]>(`SELECT sl.id FROM stock_locations sl WHERE sl.distributor_id=? AND sl.tenant_id=? AND sl.location_type='DISTRIBUTOR' AND sl.is_active=1 LIMIT 1 FOR UPDATE`,[reports[0].distributor_id,tenantId]);
  if(!location.length)throw new Error("Lokasi stok distributor tidak ditemukan atau tidak aktif.");
  const [accounts]=await conn.query<RowDataPacket[]>(`SELECT a.id,a.account_code FROM accounts a WHERE a.tenant_id=? AND a.account_code IN ('4200','1200','1300','5100') AND a.is_active=1`,[tenantId]);
  const accountId=(code:string)=>Number(accounts.find((a:any)=>String(a.account_code)===code)?.id||0);
  const returnsAccount=accountId("4200"),receivable=accountId("1200"),inventory=accountId("1300"),cogs=accountId("5100");
  if(!returnsAccount||!receivable||!inventory||!cogs)throw new Error("Akun retur penjualan, piutang, persediaan, atau HPP belum tersedia.");
  let refund=0,cost=0;const prepared:any[]=[];
  for(const item of normalized){
   const [rows]=await conn.execute<RowDataPacket[]>(`
    SELECT i.id,i.product_id,i.product_name_snapshot,i.quantity_sold,i.unit_price_snapshot,i.unit_cost_snapshot,
      COALESCE((SELECT SUM(x.quantity) FROM distributor_sales_return_items x WHERE x.sales_report_item_id=i.id AND x.tenant_id=i.tenant_id),0) returned_qty
    FROM distributor_sales_report_items i WHERE i.id=? AND i.report_id=? AND i.tenant_id=? FOR UPDATE`,[item.reportItemId,reportId,tenantId]);
   if(!rows.length)throw new Error("Barang bukan bagian dari laporan distributor yang dipilih.");
   const line=rows[0],remaining=Number(line.quantity_sold)-Number(line.returned_qty);
   const [productLock]=await conn.execute<RowDataPacket[]>(`SELECT p.id FROM products p WHERE p.id=? AND p.tenant_id=? FOR UPDATE`,[line.product_id,tenantId]);
   if(!productLock.length)throw new Error('Produk retur tidak ditemukan.');
   if(item.quantity>remaining+0.000001)throw new Error(`Jumlah retur ${line.product_name_snapshot} melebihi sisa yang dapat diretur (${remaining}).`);
   const refundLine=Math.round(item.quantity*Number(line.unit_price_snapshot)*100)/100,costLine=Math.round(item.quantity*Number(line.unit_cost_snapshot)*100)/100;
   refund=Math.round((refund+refundLine)*100)/100;cost=Math.round((cost+costLine)*100)/100;prepared.push({...item,line,refundLine,costLine});
  }
  if(!Number.isFinite(refund)||refund>9000000000000000||!Number.isFinite(cost)||cost>9000000000000000)throw new Error('Total retur distributor melebihi batas nominal sistem.');
  // Returns reduce receivables. Until a cash-refund workflow exists, block returns beyond open AR.
  const [receivableBalance]=await conn.execute<RowDataPacket[]>(`
   SELECT COALESCE(s.sales_total,0)-COALESCE(a.paid_total,0)-COALESCE(r.returned_total,0) outstanding
   FROM distributor_sales_reports sr
   LEFT JOIN (SELECT i.report_id,SUM(i.line_total) sales_total FROM distributor_sales_report_items i WHERE i.tenant_id=? GROUP BY i.report_id) s ON s.report_id=sr.id
   LEFT JOIN (SELECT a.sales_report_id,SUM(a.allocated_amount) paid_total FROM distributor_payment_allocations a WHERE a.tenant_id=? GROUP BY a.sales_report_id) a ON a.sales_report_id=sr.id
   LEFT JOIN (SELECT r.sales_report_id,SUM(r.total) returned_total FROM distributor_sales_returns r WHERE r.tenant_id=? AND r.status='POSTED' GROUP BY r.sales_report_id) r ON r.sales_report_id=sr.id
   WHERE sr.id=? AND sr.tenant_id=? FOR UPDATE`,[tenantId,tenantId,tenantId,reportId,tenantId]);
  const openReceivable=Math.round(Number(receivableBalance[0]?.outstanding||0)*100)/100;
  if(refund>openReceivable+0.009) throw new Error(`Retur melebihi sisa piutang distributor (Rp${Math.max(0,openReceivable).toLocaleString('id-ID')}). Retur setelah tagihan lunas belum dapat diposting karena alur pengembalian dana distributor belum tersedia.`);
  const code=`RJD-${Date.now()}-${randomUUID().slice(0,6).toUpperCase()}`;
  const [ret]=await conn.execute<ResultSetHeader>(`INSERT INTO distributor_sales_returns (tenant_id,return_code,sales_report_id,distributor_id,return_date,total,cost_total,status,notes) VALUES (?,?,?,?,?,?,?,'POSTED',?)`,[tenantId,code,reportId,reports[0].distributor_id,date,refund,cost,String(req.body?.notes||"").slice(0,500)||null]);
  for(let i=0;i<prepared.length;i++){
   const x=prepared[i];
   await conn.execute(`INSERT INTO distributor_sales_return_items (tenant_id,distributor_sales_return_id,sales_report_id,sales_report_item_id,product_id,product_name_snapshot,quantity,unit_price,unit_cost,refund_total,cost_total) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,[tenantId,ret.insertId,reportId,x.reportItemId,x.line.product_id,x.line.product_name_snapshot,x.quantity,x.line.unit_price_snapshot,x.line.unit_cost_snapshot,x.refundLine,x.costLine]);
   await conn.execute(`INSERT INTO stock_movements (tenant_id,movement_code,product_id,from_location_id,to_location_id,movement_type,quantity,unit_cost,reference_type,reference_id,note,created_by_user_id) VALUES (?,?,?, ?,NULL,'DISTRIBUTOR_SALE_RETURN_IN', ?, ?, 'DISTRIBUTOR_SALE_RETURN', ?, ?, ?)`,[tenantId,`${code}-${i+1}`,x.line.product_id,Number(location[0].id),x.quantity,x.line.unit_cost_snapshot,ret.insertId,`Retur penjualan distributor ${code}`,(req as any).identity?.id||null]);
  }
  for(const productId of new Set(prepared.map((x:any)=>Number(x.line.product_id)))){
   const [balance]=await conn.execute<RowDataPacket[]>(`SELECT COALESCE(SUM(CASE WHEN sm.to_location_id IS NOT NULL THEN sm.quantity ELSE 0 END),0)-COALESCE(SUM(CASE WHEN sm.from_location_id IS NOT NULL THEN sm.quantity ELSE 0 END),0) qty,COALESCE(SUM(CASE WHEN sm.to_location_id IS NOT NULL THEN sm.quantity*sm.unit_cost ELSE 0 END),0)-COALESCE(SUM(CASE WHEN sm.from_location_id IS NOT NULL THEN sm.quantity*sm.unit_cost ELSE 0 END),0) value FROM stock_movements sm WHERE sm.product_id=? AND sm.tenant_id=?`,[productId,tenantId]);
   const qty=Number(balance[0].qty||0),value=Number(balance[0].value||0);
   await conn.execute(`UPDATE products SET average_cost=? WHERE id=? AND tenant_id=?`,[qty>0?Math.round(value/qty*100)/100:0,productId,tenantId]);
  }
  const journalCode=`JU-${Date.now()}-${randomUUID().slice(0,6).toUpperCase()}`;
  const [j]=await conn.execute<ResultSetHeader>(`INSERT INTO journal_entries (tenant_id,journal_code,journal_date,source_type,source_id,description,status,created_by_user_id) VALUES (?,?,?, 'DISTRIBUTOR_SALE_RETURN', ?, ?, 'POSTED', ?)`,[tenantId,journalCode,date,ret.insertId,`Retur penjualan distributor ${reports[0].report_code}`,(req as any).identity?.id || null]);
  await conn.execute(`INSERT INTO journal_lines (tenant_id,journal_entry_id,account_id,debit,credit,description) VALUES (?,?,?,?,0,'Retur penjualan distributor'),(?,?,?,0,?,'Pengurangan piutang distributor'),(?,?,?,?,0,'Persediaan barang retur distributor'),(?,?,?,0,?,'Pembalikan HPP barang retur distributor')`,[tenantId,j.insertId,returnsAccount,refund,tenantId,j.insertId,receivable,refund,tenantId,j.insertId,inventory,cost,tenantId,j.insertId,cogs,cost]);
  await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'POST','DISTRIBUTOR_SALE_RETURN',?,?)`,[tenantId,(req as any).identity?.id||null,ret.insertId,`Retur penjualan distributor ${code}; refund ${refund}; HPP ${cost}`]);
  await conn.commit();res.status(201).json({ok:true,message:"Retur penjualan distributor berhasil dicatat. Stok titipan, piutang, dan jurnal telah disesuaikan.",return:{id:ret.insertId,return_code:code,refund_total:refund,cost_total:cost}});
 }catch(error){await conn.rollback();res.status(400).json({ok:false,message:safeOperationalMessage(error,"Retur distributor gagal dicatat.")});}finally{conn.release();}
});

// Histori gabungan transaksi operasional.
router.post('/api/retail/sales/:id/print-request',authMiddleware,ownerMiddleware,async(req,res)=>{
 const tenantId=Number((req as any).tenantId);
 if(!Number.isSafeInteger(tenantId)||tenantId<=0)return res.status(401).json({ok:false,message:"Tenant tidak valid."});
 const id=Number(req.params.id);
 if(!Number.isInteger(id)||id<=0)return res.status(400).json({ok:false,message:'ID transaksi retail tidak valid.'});
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  const [sales]=await conn.execute<RowDataPacket[]>(`SELECT rs.id,rs.sale_code,rs.sale_date,rs.subtotal,rs.total,rs.status,rs.created_at,ca.account_name cash_account FROM retail_sales rs JOIN cash_accounts ca ON ca.id=rs.cash_account_id AND ca.tenant_id=rs.tenant_id WHERE rs.id=? AND rs.tenant_id=? AND rs.status='POSTED' FOR UPDATE`,[id,tenantId]);
  if(!sales.length)throw new Error('Transaksi retail tidak ditemukan atau belum posted.');
  const [items]=await conn.execute<RowDataPacket[]>(`SELECT si.product_name_snapshot,si.sku_snapshot,si.quantity,si.unit_price,si.line_total,si.price_override_reason FROM retail_sale_items si WHERE si.sale_id=? AND si.tenant_id=? ORDER BY si.id`,[id,tenantId]);
  if(!items.length)throw new Error('Rincian transaksi tidak ditemukan.');
  await conn.execute(`INSERT INTO retail_sale_print_logs (tenant_id,sale_id,user_id) VALUES (?,?,?)`,[tenantId,id,(req as any).identity!.id]);
  const [counts]=await conn.execute<RowDataPacket[]>(`SELECT COUNT(*) print_count,MAX(printed_at) printed_at FROM retail_sale_print_logs WHERE sale_id=? AND tenant_id=?`,[id,tenantId]);
  await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'PRINT','RETAIL_SALE',?,?)`,[tenantId,(req as any).identity!.id,id,`Cetak/cetak ulang nota retail ${sales[0].sale_code}; cetak ke-${counts[0].print_count}`]);
  await conn.commit();
  return res.json({ok:true,sale:sales[0],items,print_count:Number(counts[0].print_count),printed_at:counts[0].printed_at,message:'Permintaan cetak dicatat; ini bukan bukti printer fisik.'});
 }catch(e){await conn.rollback();return res.status(400).json({ok:false,message:safeOperationalMessage(e,'Gagal mencetak nota retail.')});}finally{conn.release();}
});
router.get("/api/transactions/history",async(req,res)=>{
 const tenantId=Number((req as any).tenantId);
 if(!Number.isSafeInteger(tenantId)||tenantId<=0)return res.status(401).json({ok:false,message:"Tenant tidak valid."});
 const from=String(req.query.from||"2000-01-01"),to=String(req.query.to||"2099-12-31"),limit=Number(req.query.limit||500),offset=Number(req.query.offset||0);
 if(!isDateOnly(from)||!isDateOnly(to)||from>to||!validTransactionHistoryPagination(limit,offset))return res.status(400).json({ok:false,message:"Rentang tanggal atau pagination tidak valid."});
 try{
  const [rows]=await pool.query<RowDataPacket[]>(`
   SELECT history.transaction_date,history.transaction_code,history.transaction_type,history.party_name,history.amount,history.status,history.description,history.source_id,history.source_type FROM (
    SELECT p.purchase_date transaction_date,p.purchase_code transaction_code,'PEMBELIAN' transaction_type,s.supplier_name party_name,p.grand_total amount,p.status,p.notes description,p.id source_id,'PURCHASE' source_type FROM purchases p JOIN suppliers s ON s.id=p.supplier_id AND s.tenant_id=p.tenant_id WHERE p.tenant_id=?
    UNION ALL SELECT rs.sale_date,rs.sale_code,'PENJUALAN RETAIL','Pelanggan',rs.total,rs.status,NULL,rs.id,'RETAIL_SALE' FROM retail_sales rs WHERE rs.tenant_id=?
    UNION ALL SELECT pr.return_date,pr.return_code,'RETUR PEMBELIAN',s.supplier_name,pr.total,pr.status,pr.notes,pr.id,'PURCHASE_RETURN' FROM purchase_returns pr JOIN purchases p ON p.id=pr.purchase_id AND p.tenant_id=pr.tenant_id JOIN suppliers s ON s.id=p.supplier_id AND s.tenant_id=p.tenant_id WHERE pr.tenant_id=?
    UNION ALL SELECT rr.return_date,rr.return_code,'RETUR PENJUALAN','Pelanggan',rr.refund_total,rr.status,rr.notes,rr.id,'RETAIL_RETURN' FROM retail_sale_returns rr WHERE rr.tenant_id=?
    UNION ALL SELECT sp.payment_date,sp.payment_code,'PEMBAYARAN PEMASOK',s.supplier_name,sp.amount,'POSTED',sp.notes,sp.id,'SUPPLIER_PAYMENT' FROM supplier_payments sp JOIN suppliers s ON s.id=sp.supplier_id AND s.tenant_id=sp.tenant_id WHERE sp.tenant_id=?
    UNION ALL SELECT e.expense_date,e.expense_code,'PENGELUARAN',e.category,e.amount,'POSTED',e.description,e.id,'EXPENSE' FROM expenses e WHERE e.tenant_id=?
    UNION ALL SELECT r.report_date,r.report_code,'PENJUALAN DISTRIBUTOR',d.distributor_name,SUM(i.line_total),r.status,r.notes,r.id,'DISTRIBUTOR_REPORT' FROM distributor_sales_reports r JOIN distributors d ON d.id=r.distributor_id AND d.tenant_id=r.tenant_id JOIN distributor_sales_report_items i ON i.report_id=r.id AND i.tenant_id=r.tenant_id WHERE r.tenant_id=? GROUP BY r.id,r.report_date,r.report_code,d.distributor_name,r.status,r.notes
    UNION ALL SELECT ps.payment_date,ps.submission_code,'PEMBAYARAN DISTRIBUTOR',d.distributor_name,ps.amount,ps.status,ps.proof_reference,ps.id,'DISTRIBUTOR_PAYMENT' FROM distributor_payment_submissions ps JOIN distributors d ON d.id=ps.distributor_id AND d.tenant_id=ps.tenant_id WHERE ps.tenant_id=?
    UNION ALL SELECT dr.return_date,dr.return_code,'RETUR PENJUALAN DISTRIBUTOR',d.distributor_name,dr.total,dr.status,dr.notes,dr.id,'DISTRIBUTOR_RETURN' FROM distributor_sales_returns dr JOIN distributors d ON d.id=dr.distributor_id AND d.tenant_id=dr.tenant_id WHERE dr.tenant_id=?
   ) history WHERE history.transaction_date BETWEEN ? AND ? ORDER BY history.transaction_date DESC,history.transaction_code DESC,history.source_type DESC,history.source_id DESC LIMIT ? OFFSET ?
  `,[tenantId,tenantId,tenantId,tenantId,tenantId,tenantId,tenantId,tenantId,tenantId,from,to,limit+1,offset]);
  res.json({ok:true,transactions:rows.slice(0,limit),has_more:rows.length>limit,limit,offset});
 }catch(error){console.error("Gagal memuat histori transaksi:",error);res.status(500).json({ok:false,message:"Gagal memuat histori transaksi."});}
});

router.get("/api/reports/operational",async(req,res)=>{
 const tenantId=Number((req as any).tenantId);
 if(!Number.isSafeInteger(tenantId)||tenantId<=0)return res.status(401).json({ok:false,message:"Tenant tidak valid."});
 const from=String(req.query.from||"2000-01-01"),to=String(req.query.to||"2099-12-31");
 if(!isDateOnly(from)||!isDateOnly(to)||from>to)return res.status(400).json({ok:false,message:"Rentang tanggal laporan tidak valid."});
 try{
  const [rows]=await pool.query<RowDataPacket[]>(`
   SELECT tx.transaction_type,COUNT(*) transaction_count,COALESCE(SUM(tx.amount),0) total_amount FROM (
    SELECT 'PEMBELIAN' transaction_type,p.grand_total amount,p.purchase_date transaction_date FROM purchases p WHERE p.tenant_id=? AND p.status='POSTED'
    UNION ALL SELECT 'PENJUALAN RETAIL',rs.total,rs.sale_date FROM retail_sales rs WHERE rs.tenant_id=? AND rs.status='POSTED'
    UNION ALL SELECT 'RETUR PEMBELIAN',-pr.total,pr.return_date FROM purchase_returns pr WHERE pr.tenant_id=? AND pr.status='POSTED'
    UNION ALL SELECT 'RETUR PENJUALAN',-rr.refund_total,rr.return_date FROM retail_sale_returns rr WHERE rr.tenant_id=? AND rr.status='POSTED'
    UNION ALL SELECT 'PEMBAYARAN PEMASOK',sp.amount,sp.payment_date FROM supplier_payments sp WHERE sp.tenant_id=?
    UNION ALL SELECT 'PENGELUARAN',e.amount,e.expense_date FROM expenses e WHERE e.tenant_id=?
    UNION ALL SELECT 'PENJUALAN DISTRIBUTOR',SUM(i.line_total),r.report_date FROM distributor_sales_reports r JOIN distributor_sales_report_items i ON i.report_id=r.id AND i.tenant_id=r.tenant_id WHERE r.tenant_id=? AND r.status='APPROVED' GROUP BY r.id,r.report_date
    UNION ALL SELECT 'PEMBAYARAN DISTRIBUTOR',ps.amount,ps.payment_date FROM distributor_payment_submissions ps WHERE ps.tenant_id=? AND ps.status='VERIFIED'
    UNION ALL SELECT 'RETUR PENJUALAN DISTRIBUTOR',-dr.total,dr.return_date FROM distributor_sales_returns dr WHERE dr.tenant_id=? AND dr.status='POSTED'
   ) tx WHERE tx.transaction_date BETWEEN ? AND ? GROUP BY tx.transaction_type ORDER BY tx.transaction_type
  `,[tenantId,tenantId,tenantId,tenantId,tenantId,tenantId,tenantId,tenantId,tenantId,from,to]);
  const [journal]=await pool.query<RowDataPacket[]>(`
   SELECT a.account_code,a.account_name,
    SUM(jl.debit) debit_total,SUM(jl.credit) credit_total,
    SUM(jl.debit-jl.credit) net_debit
   FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id AND je.tenant_id=jl.tenant_id JOIN accounts a ON a.id=jl.account_id AND a.tenant_id=jl.tenant_id
   WHERE jl.tenant_id=? AND je.tenant_id=? AND a.tenant_id=? AND je.status='POSTED' AND je.journal_date BETWEEN ? AND ?
   GROUP BY a.account_code,a.account_name ORDER BY a.account_code
  `,[tenantId,tenantId,tenantId,from,to]);
  res.json({ok:true,from,to,transactions:rows,ledger:journal});
 }catch(error){console.error("Gagal membuat laporan operasional:",error);res.status(500).json({ok:false,message:"Gagal membuat laporan operasional."});}
});


export default router;
