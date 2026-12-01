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
router.get("/api/stock-card/options",async(_req,res)=>{
  try{
    const [products]=await pool.execute<RowDataPacket[]>(`SELECT id,sku,product_name,unit FROM products WHERE is_active=1 ORDER BY product_name`);
    const [locations]=await pool.execute<RowDataPacket[]>(`SELECT id,location_code,location_name,location_type,distributor_id FROM stock_locations WHERE is_active=1 ORDER BY location_type,location_name`);
    return res.json({ok:true,products,locations});
  }catch{return res.status(500).json({ok:false,message:'Opsi kartu stok gagal dimuat.'});}
});
router.get("/api/stock-card",async(req,res)=>{
  const productId=Number(req.query.product_id),locationId=Number(req.query.location_id),from=String(req.query.from||'2000-01-01'),to=String(req.query.to||todayJakarta());
  if(!Number.isInteger(productId)||productId<1||!Number.isInteger(locationId)||locationId<1||!isDateOnly(from)||!isDateOnly(to)||from>to)return res.status(400).json({ok:false,message:'Produk, lokasi, atau rentang tanggal kartu stok tidak valid.'});
  try{
    const [product]=await pool.execute<RowDataPacket[]>(`SELECT id,sku,product_name,unit FROM products WHERE id=?`,[productId]);
    const [location]=await pool.execute<RowDataPacket[]>(`SELECT id,location_code,location_name,location_type,distributor_id FROM stock_locations WHERE id=? AND is_active=1`,[locationId]);
    if(!product.length||!location.length)return res.status(404).json({ok:false,message:'Produk atau lokasi tidak ditemukan.'});
    const [opening]=await pool.execute<RowDataPacket[]>(`SELECT COALESCE(SUM(CASE WHEN m.to_location_id=? THEN m.quantity ELSE 0 END)-SUM(CASE WHEN m.from_location_id=? THEN m.quantity ELSE 0 END),0) qty FROM (SELECT sm.*,COALESCE(CASE sm.reference_type WHEN 'PURCHASE' THEN (SELECT p.purchase_date FROM purchases p WHERE p.id=sm.reference_id) WHEN 'RETAIL_SALE' THEN (SELECT s.sale_date FROM retail_sales s WHERE s.id=sm.reference_id) WHEN 'CONSIGNMENT' THEN (SELECT d.delivery_date FROM consignment_deliveries d WHERE d.id=sm.reference_id) WHEN 'SALES_REPORT' THEN (SELECT r.report_date FROM distributor_sales_reports r WHERE r.id=sm.reference_id) WHEN 'PURCHASE_RETURN' THEN (SELECT pr.return_date FROM purchase_returns pr WHERE pr.id=sm.reference_id) WHEN 'RETAIL_SALE_RETURN' THEN (SELECT rr.return_date FROM retail_sale_returns rr WHERE rr.id=sm.reference_id) WHEN 'DISTRIBUTOR_SALE_RETURN' THEN (SELECT dr.return_date FROM distributor_sales_returns dr WHERE dr.id=sm.reference_id) WHEN 'INVENTORY_ADJUSTMENT' THEN (SELECT ia.adjustment_date FROM inventory_adjustments ia WHERE ia.id=sm.reference_id) ELSE DATE(sm.created_at) END,DATE(sm.created_at)) movement_date FROM stock_movements sm) m WHERE m.product_id=? AND (m.to_location_id=? OR m.from_location_id=?) AND m.movement_date<?`,[locationId,locationId,productId,locationId,locationId,from]);
    const [moves]=await pool.execute<RowDataPacket[]>(`SELECT m.id,m.movement_code,m.movement_type,m.movement_date,DATE_FORMAT(m.created_at,'%Y-%m-%d %H:%i:%s') created_at,m.quantity,m.unit_cost,m.from_location_id,m.to_location_id,m.reference_type,m.reference_id,m.note FROM (SELECT sm.*,COALESCE(CASE sm.reference_type WHEN 'PURCHASE' THEN (SELECT p.purchase_date FROM purchases p WHERE p.id=sm.reference_id) WHEN 'RETAIL_SALE' THEN (SELECT s.sale_date FROM retail_sales s WHERE s.id=sm.reference_id) WHEN 'CONSIGNMENT' THEN (SELECT d.delivery_date FROM consignment_deliveries d WHERE d.id=sm.reference_id) WHEN 'SALES_REPORT' THEN (SELECT r.report_date FROM distributor_sales_reports r WHERE r.id=sm.reference_id) WHEN 'PURCHASE_RETURN' THEN (SELECT pr.return_date FROM purchase_returns pr WHERE pr.id=sm.reference_id) WHEN 'RETAIL_SALE_RETURN' THEN (SELECT rr.return_date FROM retail_sale_returns rr WHERE rr.id=sm.reference_id) WHEN 'DISTRIBUTOR_SALE_RETURN' THEN (SELECT dr.return_date FROM distributor_sales_returns dr WHERE dr.id=sm.reference_id) WHEN 'INVENTORY_ADJUSTMENT' THEN (SELECT ia.adjustment_date FROM inventory_adjustments ia WHERE ia.id=sm.reference_id) ELSE DATE(sm.created_at) END,DATE(sm.created_at)) movement_date FROM stock_movements sm) m WHERE m.product_id=? AND (m.from_location_id=? OR m.to_location_id=?) AND m.movement_date>=? AND m.movement_date<DATE_ADD(?,INTERVAL 1 DAY) ORDER BY m.movement_date,m.created_at,m.id`,[productId,locationId,locationId,from,to]);
    let balance=Number(opening[0]?.qty||0);
    const rows=moves.map((m:any)=>{const incoming=Number(m.to_location_id)===locationId?Number(m.quantity):0,outgoing=Number(m.from_location_id)===locationId?Number(m.quantity):0;balance=Math.round((balance+incoming-outgoing)*1000)/1000;return {...m,incoming,outgoing,balance};});
    return res.json({ok:true,product:product[0],location:location[0],period:{from,to},opening_qty:Number(opening[0]?.qty||0),closing_qty:balance,rows});
  }catch{return res.status(500).json({ok:false,message:'Kartu stok gagal dimuat. Periksa struktur stock_movements.'});}
});

export default router;
