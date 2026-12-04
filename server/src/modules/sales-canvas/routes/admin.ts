import { Router } from 'express';
import * as shared from '../shared.js';
import type { AuthedRequest, Identity } from '../shared.js';
import { authMiddleware, ownerMiddleware, distributor } from '../../../middleware/auth.js';
import { pool } from '../../../db.js';
import { validBankBalanceSequence } from '../../../audit-gap-simulation.js';
import { money2, isDateOnly, hasAtMost2Decimals, hasAtMost3Decimals, netChannelAuditMetrics, auditPercentageChange, possibleCannibalizationSignal, detectLappingRiskFlags, channelNetContribution, channelCostAllocationWithinSource, salesQuantityMeetsMoq, expectedPhysicalStockAfterPendingReports, stockOpnameVariance, salesPriceFromStockSnapshots, validUnitCost, validShortageClaimQty, rapidPrintWithinThreshold, validConsignmentReturnLine, consignmentReturnQtyWithinAvailable, safeOperationalMessage, locationAverageUnitCost, cashAccountSourceAllows, validCashLedgerAccount } from '../../../validation.js';
import { createHash, randomBytes } from 'node:crypto';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { assertCanCreateUser } from '../../../shared/plan-guard.js';
import { PlanGuardError } from '../../../shared/plan-rules.js';
const { todayJakarta, authRate, rateLimit, rateKey, secret, AUTH_COOKIE, authCookieOptions, setAuthCookie, clearAuthCookie, readCookie, refreshProductAverageCost, dateOnly, hashPassword, verifyPassword, sign, code, assertAccountingPeriodOpen, accountId, journal , tenantIdFromRequest} = shared;

const router = Router();

router.post('/admin/distributors',authMiddleware,ownerMiddleware,async(req:AuthedRequest,res)=>{const tenantId=tenantIdFromRequest(req as AuthedRequest);
  const {distributor_name,phone,email,address,username,password} = req.body || {};
  if (!String(distributor_name||'').trim() || String(distributor_name||'').length>150 || String(phone||'').length>50 || String(address||'').length>255 || (email && (String(email).length>190 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email)))) || !/^[a-zA-Z0-9._-]{4,50}$/.test(username||'') || String(password||'').length<10 || String(password||'').length>128) return res.status(400).json({ok:false,message:'Nama, kontak, username, email, atau password distributor tidak valid.'});
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await assertCanCreateUser(conn, req.identity!.tenantId);
    const distributorCode = code('DST');
    const [d] = await conn.execute<ResultSetHeader>(`INSERT INTO distributors (distributor_code,distributor_name,phone,address,is_active, tenant_id) VALUES (?,?,?,?,1, ${tenantId})`,[distributorCode,String(distributor_name).trim(),phone||null,address||null]);
    const distributorId = Number(d.insertId);
    const [l] = await conn.execute<ResultSetHeader>(`INSERT INTO stock_locations (location_code,location_name,location_type,distributor_id,is_active, tenant_id) VALUES (?,?, 'DISTRIBUTOR', ?,1, ${tenantId})`,[`LOC-${distributorCode}`,`Titipan - ${String(distributor_name).trim()}`,distributorId]);
    await conn.execute(`INSERT INTO users (tenant_id,username,email,phone,full_name,role,distributor_id,password_hash,is_active) VALUES (?,?,?,?,?, 'DISTRIBUTOR', ?, ?,1)`,[req.identity!.tenantId,username,email?String(email).trim().toLowerCase():null,phone?String(phone).trim():null,String(distributor_name).trim(),distributorId,hashPassword(password)]);
    await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?, 'CREATE','DISTRIBUTOR',?,?)`,[req.identity!.tenantId,req.identity!.id,distributorId,`Distributor dibuat: ${distributorCode} - ${String(distributor_name).trim()}; username ${username}`]);
    await conn.commit();
    return res.status(201).json({ok:true,distributor:{id:distributorId,distributor_code:distributorCode,distributor_name,stock_location_id:l.insertId,username}});
  } catch(e){await conn.rollback();if(e instanceof PlanGuardError)return res.status(403).json({ok:false,message:e.message});const duplicate=(e as {code?:string})?.code==='ER_DUP_ENTRY';return res.status(duplicate?409:500).json({ok:false,message:duplicate?'Kode distributor, username, email, atau nomor telepon sudah digunakan.':safeOperationalMessage(e,'Gagal membuat distributor.')});} finally{conn.release();}
});

router.post('/admin/distributors/:id/reset-password',authMiddleware,ownerMiddleware,async(req:AuthedRequest,res)=>{const tenantId=tenantIdFromRequest(req as AuthedRequest);
  const id=Number(req.params.id),password=String(req.body?.password||'');
  if(!Number.isInteger(id)||id<=0||password.length<10||password.length>128)return res.status(400).json({ok:false,message:'ID distributor atau password baru tidak valid (password 10–128 karakter).'});
  const conn=await pool.getConnection();
  try{await conn.beginTransaction();const [users]=await conn.execute<RowDataPacket[]>(`SELECT id,username FROM users WHERE (WHERE tenant_id=? AND distributor_id=? AND role='DISTRIBUTOR' ) AND users.tenant_id=${tenantId} FOR UPDATE`,[req.identity!.tenantId,id]);if(!users.length)throw new Error('Akun distributor tidak ditemukan.');const userId=Number(users[0].id);await conn.execute(`UPDATE users SET password_hash=? WHERE ( id=? AND tenant_id=?) AND users.tenant_id=${tenantId} `,[hashPassword(password),userId,req.identity!.tenantId]);await conn.execute(`UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE ( user_id=? AND tenant_id=? AND revoked_at IS NULL) AND auth_sessions.tenant_id=${tenantId} `,[userId,req.identity!.tenantId]);await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?, 'RESET_PASSWORD','USER',?,?)`,[req.identity!.tenantId,req.identity!.id,userId,`Password distributor direset oleh owner: ${users[0].username}`]);await conn.commit();return res.json({ok:true,message:'Password berhasil direset; seluruh sesi distributor sebelumnya dicabut.'});}catch(e){await conn.rollback();return res.status(400).json({ok:false,message:safeOperationalMessage(e,'Reset password gagal.')});}finally{conn.release();}
});
router.get('/admin/distributors',authMiddleware,ownerMiddleware,async(req,res)=>{const tenantId=tenantIdFromRequest(req as AuthedRequest);const [rows]=await pool.query<RowDataPacket[]>(`SELECT d.id,d.distributor_code,d.distributor_name,d.phone,d.address,d.is_active,u.username,u.is_active user_active FROM distributors d LEFT JOIN users u ON (ON u.distributor_id=d.id AND u.role='DISTRIBUTOR' ) AND u.tenant_id=${tenantId}  WHERE d.tenant_id=${tenantId} ORDER BY d.distributor_name`);return res.json({ok:true,distributors:rows});});
router.get('/admin/distributor-stock',authMiddleware,ownerMiddleware,async(req,res)=>{const tenantId=tenantIdFromRequest(req as AuthedRequest);
 try{
  const [rows]=await pool.query<RowDataPacket[]>(`SELECT d.id distributor_id,d.distributor_name,sl.id location_id,p.id product_id,p.sku,p.product_name,p.unit,
   SUM(CASE WHEN sm.to_location_id=sl.id THEN sm.quantity ELSE -sm.quantity END) stock_qty,
   SUM(CASE WHEN sm.to_location_id=sl.id THEN sm.quantity*COALESCE(sm.unit_cost,0) ELSE -sm.quantity*COALESCE(sm.unit_cost,0) END) stock_value_hpp
   FROM distributors d JOIN stock_locations sl ON (ON sl.distributor_id=d.id AND sl.location_type='DISTRIBUTOR' AND sl.is_active=1
   ) AND sl.tenant_id=${tenantId} JOIN stock_movements sm ON (ON sm.to_location_id=sl.id OR sm.from_location_id=sl.id
   ) AND sm.tenant_id=${tenantId} JOIN products p ON (ON p.id=sm.product_id
   ) AND p.tenant_id=${tenantId} WHERE (WHERE d.is_active=1
   ) AND d.tenant_id=${tenantId} GROUP BY d.id,d.distributor_name,sl.id,p.id,p.sku,p.product_name,p.unit
   HAVING stock_qty>0
   ORDER BY d.distributor_name,p.product_name`);
  return res.json({ok:true,items:rows});
 }catch(e){return res.status(500).json({ok:false,message:'Gagal memuat rincian stok sales.'});}
});
router.get('/admin/products',authMiddleware,ownerMiddleware,async(req,res)=>{const tenantId=tenantIdFromRequest(req as AuthedRequest);const [rows]=await pool.query<RowDataPacket[]>(`SELECT id,sku,product_name,unit,distributor_price,average_cost,purchase_cost FROM products WHERE (WHERE is_active=1 ) AND products.tenant_id=${tenantId} ORDER BY product_name`);return res.json({ok:true,products:rows});});
router.get('/admin/cash-accounts',authMiddleware,ownerMiddleware,async(req,res)=>{const tenantId=tenantIdFromRequest(req as AuthedRequest);const [rows]=await pool.query<RowDataPacket[]>(`SELECT id,account_code,account_name,account_type,source_type FROM cash_accounts WHERE (WHERE is_active=1 AND source_type IN ('SALES','GENERAL') ) AND cash_accounts.tenant_id=${tenantId} ORDER BY account_name`);return res.json({ok:true,accounts:rows});});
router.get('/admin/sales-reports/:id',authMiddleware,ownerMiddleware,async(req,res)=>{const tenantId=tenantIdFromRequest(req as AuthedRequest);const [heads]=await pool.execute<RowDataPacket[]>(`SELECT r.*,d.distributor_name FROM distributor_sales_reports r JOIN distributors d ON (ON d.id=r.distributor_id ) AND d.tenant_id=${tenantId} WHERE (WHERE r.id=?) AND r.tenant_id=${tenantId} `,[Number(req.params.id)]);if(!heads.length)return res.status(404).json({ok:false,message:'Laporan tidak ditemukan.'});const [items]=await pool.execute<RowDataPacket[]>(`SELECT * FROM distributor_sales_report_items WHERE (WHERE report_id=?) AND distributor_sales_report_items.tenant_id=${tenantId} `,[Number(req.params.id)]);return res.json({ok:true,report:heads[0],items});});
// Owner sends stock on consignment. No revenue or receivable is booked at dispatch.
router.post('/admin/consignments',authMiddleware,ownerMiddleware,async(req:AuthedRequest,res)=>{const tenantId=tenantIdFromRequest(req as AuthedRequest);
 const {distributor_id,delivery_date,notes,items}=req.body||{};
 if(!Number.isInteger(Number(distributor_id))||Number(distributor_id)<=0||!isDateOnly(delivery_date||'')||!Array.isArray(items)||!items.length||items.length>100||String(notes||'').length>1000) return res.status(400).json({ok:false,message:'Distributor, tanggal, catatan, dan rincian barang wajib valid (maksimal 100 barang).'});
 const conn=await pool.getConnection();
 try{await conn.beginTransaction();await assertAccountingPeriodOpen(conn, tenantId, delivery_date);
  const [activeDistributor]=await conn.execute<RowDataPacket[]>(`SELECT id FROM distributors WHERE (WHERE id=? AND is_active=1 ) AND distributors.tenant_id=${tenantId} FOR UPDATE`,[distributor_id]);if(!activeDistributor.length)throw new Error('Distributor tidak aktif atau tidak ditemukan.');
  const [locs]=await conn.execute<RowDataPacket[]>(`SELECT id FROM stock_locations WHERE (WHERE distributor_id=? AND location_type='DISTRIBUTOR' AND is_active=1 ) AND stock_locations.tenant_id=${tenantId} LIMIT 1 FOR UPDATE`,[distributor_id]);
  if(!locs.length) throw new Error('Lokasi stok distributor belum tersedia.');
  const [wh]=await conn.execute<RowDataPacket[]>(`SELECT id FROM stock_locations WHERE (WHERE location_type='WAREHOUSE' AND is_active=1 ) AND stock_locations.tenant_id=${tenantId} ORDER BY id LIMIT 1`);
  if(!wh.length) throw new Error('Gudang utama tidak ditemukan.');
  const deliveryCode=code('KNS');
  const [h]=await conn.execute<ResultSetHeader>(`INSERT INTO consignment_deliveries (delivery_code,distributor_id,delivery_date,status,notes,created_by_user_id, tenant_id) VALUES (?,?,?,'POSTED',?,?, ${tenantId})`,[deliveryCode,distributor_id,delivery_date,notes||null,req.identity!.id]);
  const deliveryId=Number(h.insertId); const seen=new Set<number>();
  for(const raw of items){const pid=Number(raw.product_id),qty=Number(raw.quantity); if(!Number.isInteger(pid)||!Number.isFinite(qty)||qty<=0||qty>1000000||!hasAtMost3Decimals(qty)||seen.has(pid))throw new Error('Daftar barang tidak valid atau produk ganda.');seen.add(pid);
   const [ps]=await conn.execute<RowDataPacket[]>(`SELECT id,product_name,distributor_price,purchase_cost,average_cost FROM products WHERE (WHERE id=? AND is_active=1 ) AND products.tenant_id=${tenantId} FOR UPDATE`,[pid]);if(!ps.length)throw new Error(`Produk ${pid} tidak ditemukan.`);const p=ps[0];
   const [ss]=await conn.execute<RowDataPacket[]>(`SELECT
    COALESCE(SUM(CASE WHEN to_location_id=? THEN quantity ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id=? THEN quantity ELSE 0 END),0) qty,
    COALESCE(SUM(CASE WHEN to_location_id=? THEN quantity*unit_cost ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id=? THEN quantity*unit_cost ELSE 0 END),0) stock_value
    FROM stock_movements WHERE (WHERE product_id=?) AND stock_movements.tenant_id=${tenantId} `,[Number(wh[0].id),Number(wh[0].id),Number(wh[0].id),Number(wh[0].id),pid]);
   if(Number(ss[0].qty)<qty)throw new Error(`Stok gudang ${p.product_name} tidak cukup. Tersedia ${ss[0].qty}.`);
   const cost=locationAverageUnitCost(Number(ss[0].qty),Number(ss[0].stock_value||0)),price=Number(p.distributor_price||0);
   if(!Number.isFinite(price)||price<=0)throw new Error(`Harga distributor ${p.product_name} belum diatur atau bernilai nol. Perbarui harga produk sebelum membuat titipan.`);
   if(!validUnitCost(cost))throw new Error(`HPP ${p.product_name} belum valid/positif atau lebih dari dua desimal. Periksa harga beli atau HPP rata-rata sebelum titipan.`);
   await conn.execute(`INSERT INTO consignment_delivery_items (delivery_id,product_id,product_name_snapshot,quantity,unit_cost_snapshot,distributor_price_snapshot, tenant_id) VALUES (?,?,?,?,?,?, ${tenantId})`,[deliveryId,pid,p.product_name,qty,cost,price]);
   await conn.execute(`INSERT INTO stock_movements (movement_code,product_id,from_location_id,to_location_id,movement_type,quantity,unit_cost,reference_type,reference_id,note,created_by_user_id, tenant_id) VALUES (?,?,?,?,'CONSIGNMENT_OUT',?,?,'CONSIGNMENT',?,?,?, ${tenantId})`,[`${deliveryCode}-${pid}`,pid,Number(wh[0].id),Number(locs[0].id),qty,cost,deliveryId,`Titipan ke distributor ${distributor_id}`,req.identity!.id]);
  }
  await conn.execute(`INSERT INTO audit_logs (user_id,action,entity_type,entity_id,description, tenant_id) VALUES (?,'POST','CONSIGNMENT_DELIVERY',?,?, ${tenantId})`,[req.identity!.id,deliveryId,`Titipan ${deliveryCode} ke distributor ${distributor_id}; belum merupakan penjualan`]);
  await conn.commit();return res.status(201).json({ok:true,delivery:{id:deliveryId,delivery_code:deliveryCode}});
 }catch(e){await conn.rollback();return res.status(400).json({ok:false,message:safeOperationalMessage(e,'Gagal mencatat titipan.')});}finally{conn.release();}
});

router.get('/distributor/stock',authMiddleware,distributor,async(req:AuthedRequest,res)=>{const tenantId=tenantIdFromRequest(req as AuthedRequest);
 try{const [rows]=await pool.execute<RowDataPacket[]>(`SELECT p.id product_id,p.sku,p.product_name,p.unit,p.distributor_price, SUM(CASE WHEN sm.to_location_id=sl.id THEN sm.quantity ELSE 0 END)-SUM(CASE WHEN sm.from_location_id=sl.id THEN sm.quantity ELSE 0 END) stock_qty, (SUM(CASE WHEN sm.to_location_id=sl.id THEN sm.quantity ELSE 0 END)-SUM(CASE WHEN sm.from_location_id=sl.id THEN sm.quantity ELSE 0 END))*COALESCE(p.distributor_price,0) stock_value FROM stock_locations sl JOIN stock_movements sm ON (ON sm.to_location_id=sl.id OR sm.from_location_id=sl.id ) AND sm.tenant_id=${tenantId} JOIN products p ON (ON p.id=sm.product_id ) AND p.tenant_id=${tenantId} WHERE (WHERE sl.distributor_id=? AND sl.location_type='DISTRIBUTOR' ) AND sl.tenant_id=${tenantId} GROUP BY p.id,p.sku,p.product_name,p.unit,p.distributor_price HAVING stock_qty>0 ORDER BY p.product_name`,[req.identity!.distributorId]);return res.json({ok:true,items:rows});}catch(e){return res.status(500).json({ok:false,message:'Gagal memuat stok titipan.'});}
});

router.post('/distributor/sales-reports',authMiddleware,distributor,async(req:AuthedRequest,res)=>{const tenantId=tenantIdFromRequest(req as AuthedRequest);
 const {report_date,notes,items}=req.body||{};const salesAreaLabel=String(req.body?.sales_area_label||'').trim();if(!isDateOnly(report_date||'')||!Array.isArray(items)||!items.length||items.length>100||String(notes||'').length>1000||salesAreaLabel.length>120)return res.status(400).json({ok:false,message:'Tanggal, area (maks. 120 karakter), catatan, dan rincian penjualan wajib valid (maksimal 100 barang).'});
 const conn=await pool.getConnection();try{await conn.beginTransaction();await assertAccountingPeriodOpen(conn, tenantId, dateOnly(report_date));const distId=req.identity!.distributorId!;
  const [loc]=await conn.execute<RowDataPacket[]>(`SELECT id FROM stock_locations WHERE (WHERE distributor_id=? AND location_type='DISTRIBUTOR' AND is_active=1 ) AND stock_locations.tenant_id=${tenantId} LIMIT 1 FOR UPDATE`,[distId]);if(!loc.length)throw new Error('Lokasi distributor tidak ditemukan.');
  const reportCode=code('LAP');const [h]=await conn.execute<ResultSetHeader>(`INSERT INTO distributor_sales_reports (report_code,distributor_id,report_date,status,notes,sales_area_label,submitted_by_user_id, tenant_id) VALUES (?,?,?,'SUBMITTED',?,?,?, ${tenantId})`,[reportCode,distId,report_date,notes||null,salesAreaLabel||null,req.identity!.id]);const reportId=Number(h.insertId);const seen=new Set<number>();const receiptItems:any[]=[];let reportTotal=0,reportCostTotal=0;
  for(const raw of items){const pid=Number(raw.product_id),qty=Number(raw.quantity_sold);if(!Number.isInteger(pid)||!Number.isFinite(qty)||qty<=0||qty>1000000||Math.round(qty*1000)!==qty*1000||seen.has(pid))throw new Error('Rincian barang tidak valid atau produk ganda.');seen.add(pid);
   const [pRows]=await conn.execute<RowDataPacket[]>(`SELECT id,product_name,average_cost,purchase_cost,sales_moq FROM products WHERE (WHERE id=? AND is_active=1 ) AND products.tenant_id=${tenantId} FOR UPDATE`,[pid]);if(!pRows.length)throw new Error('Produk tidak ditemukan.');const minimumQty=Number(pRows[0].sales_moq||1);if(!salesQuantityMeetsMoq(qty,minimumQty))throw new Error(`Jumlah laporan ${pRows[0].product_name} ${qty} kurang dari MOQ Sales ${minimumQty}. Laporan di bawah MOQ ditolak.`);
   const [available]=await conn.execute<RowDataPacket[]>(`SELECT
    (COALESCE(SUM(CASE WHEN to_location_id=? THEN quantity ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id=? THEN quantity ELSE 0 END),0))-
      COALESCE((SELECT SUM(i.quantity_sold) FROM distributor_sales_report_items i JOIN distributor_sales_reports r ON (ON r.id=i.report_id ) AND r.tenant_id=${tenantId} WHERE (WHERE r.distributor_id=? AND r.status='SUBMITTED' AND i.product_id=?) AND i.tenant_id=${tenantId} ),0)-
      COALESCE((SELECT SUM(ri.quantity) FROM distributor_consignment_return_request_items ri JOIN distributor_consignment_return_requests rr ON (ON rr.id=ri.request_id ) AND rr.tenant_id=${tenantId} WHERE (WHERE rr.distributor_id=? AND rr.status='PENDING' AND ri.product_id=?) AND ri.tenant_id=${tenantId} ),0) qty,
    (COALESCE(SUM(CASE WHEN to_location_id=? THEN quantity*unit_cost ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id=? THEN quantity*unit_cost ELSE 0 END),0))-
      COALESCE((SELECT SUM(i.cost_total) FROM distributor_sales_report_items i JOIN distributor_sales_reports r ON (ON r.id=i.report_id ) AND r.tenant_id=${tenantId} WHERE (WHERE r.distributor_id=? AND r.status='SUBMITTED' AND i.product_id=?) AND i.tenant_id=${tenantId} ),0)-
      COALESCE((SELECT SUM(ri.quantity*ri.unit_cost_snapshot) FROM distributor_consignment_return_request_items ri JOIN distributor_consignment_return_requests rr ON (ON rr.id=ri.request_id ) AND rr.tenant_id=${tenantId} WHERE (WHERE rr.distributor_id=? AND rr.status='PENDING' AND ri.product_id=?) AND ri.tenant_id=${tenantId} ),0) stock_value
    FROM stock_movements WHERE (WHERE product_id=? AND (to_location_id=? OR from_location_id=?)) AND stock_movements.tenant_id=${tenantId} `,
    [Number(loc[0].id),Number(loc[0].id),distId,pid,distId,pid,Number(loc[0].id),Number(loc[0].id),distId,pid,distId,pid,pid,Number(loc[0].id),Number(loc[0].id)]);
   if(Number(available[0].qty)<qty)throw new Error(`Jumlah terjual melebihi stok titipan ${pRows[0].product_name}.`);
   const [priceInventoryRows]=await conn.execute<RowDataPacket[]>(`SELECT
    COALESCE((SELECT SUM(cdi.quantity*cdi.distributor_price_snapshot) FROM consignment_delivery_items cdi JOIN consignment_deliveries cd ON (ON cd.id=cdi.delivery_id ) AND cd.tenant_id=${tenantId} WHERE (WHERE cd.distributor_id=? AND cd.status='POSTED' AND cdi.product_id=?) AND cdi.tenant_id=${tenantId} ),0) delivery_price_value,
    COALESCE((SELECT SUM(i.line_total) FROM distributor_sales_reports r JOIN distributor_sales_report_items i ON (ON i.report_id=r.id ) AND i.tenant_id=${tenantId} WHERE (WHERE r.distributor_id=? AND r.status='APPROVED' AND i.product_id=?) AND r.tenant_id=${tenantId} ),0) approved_sales_value,
    COALESCE((SELECT SUM(ri.refund_total) FROM distributor_sales_returns rr JOIN distributor_sales_return_items ri ON (ON ri.distributor_sales_return_id=rr.id ) AND ri.tenant_id=${tenantId} WHERE (WHERE rr.distributor_id=? AND rr.status='POSTED' AND ri.product_id=?) AND rr.tenant_id=${tenantId} ),0) returned_value,
    COALESCE((SELECT SUM(ri.quantity*ri.distributor_price_snapshot) FROM distributor_consignment_return_request_items ri JOIN distributor_consignment_return_requests rr ON (ON rr.id=ri.request_id ) AND rr.tenant_id=${tenantId} WHERE (WHERE rr.distributor_id=? AND rr.status='APPROVED' AND ri.product_id=?) AND ri.tenant_id=${tenantId} ),0) approved_consignment_return_value,
    COALESCE((SELECT SUM(ri.quantity*ri.distributor_price_snapshot) FROM distributor_consignment_return_request_items ri JOIN distributor_consignment_return_requests rr ON (ON rr.id=ri.request_id ) AND rr.tenant_id=${tenantId} WHERE (WHERE rr.distributor_id=? AND rr.status='PENDING' AND ri.product_id=?) AND ri.tenant_id=${tenantId} ),0) pending_consignment_return_value,
    COALESCE((SELECT SUM(i.line_total) FROM distributor_sales_reports r JOIN distributor_sales_report_items i ON (ON i.report_id=r.id ) AND i.tenant_id=${tenantId} WHERE (WHERE r.distributor_id=? AND r.status='SUBMITTED' AND i.product_id=?) AND r.tenant_id=${tenantId} ),0) pending_sales_value`,[distId,pid,distId,pid,distId,pid,distId,pid,distId,pid,distId,pid]);
   const availableQty=Number(available[0].qty),availableValue=Number(available[0].stock_value),cost=availableQty>0?money2(availableValue/availableQty):0,price=salesPriceFromStockSnapshots(Number(priceInventoryRows[0].delivery_price_value||0),Number(priceInventoryRows[0].approved_sales_value||0),Number(priceInventoryRows[0].returned_value||0)-Number(priceInventoryRows[0].approved_consignment_return_value||0)-Number(priceInventoryRows[0].pending_consignment_return_value||0),Number(priceInventoryRows[0].pending_sales_value||0),availableQty);
   if(!Number.isFinite(price)||price<=0)throw new Error(`Harga Sales berbasis snapshot titipan untuk ${pRows[0].product_name} tidak valid. Periksa harga pada titipan dan saldo stok.`);
   if(!Number.isFinite(price)||price<=0)throw new Error(`Harga distributor ${pRows[0].product_name} pada data titipan masih nol/tidak valid. Hubungi pemilik untuk memperbaiki harga sebelum mengirim laporan.`);
   if(!validUnitCost(cost))throw new Error(`HPP ${pRows[0].product_name} belum valid/positif atau lebih dari dua desimal. Laporan penjualan tidak dapat diajukan.`);
   const line=money2(qty*price),costTotal=money2(qty*cost);reportTotal=money2(reportTotal+line);reportCostTotal=money2(reportCostTotal+costTotal);receiptItems.push({product_name:pRows[0].product_name,quantity:qty,unit_price:price,line_total:line});if(reportTotal>9000000000000000||reportCostTotal>9000000000000000)throw new Error('Total laporan penjualan melebihi batas nominal sistem.');
   await conn.execute(`INSERT INTO distributor_sales_report_items (report_id,product_id,product_name_snapshot,quantity_sold,unit_price_snapshot,unit_cost_snapshot,line_total,cost_total,sales_moq_snapshot, tenant_id) VALUES (?,?,?,?,?,?,?,?,?, ${tenantId})`,[reportId,pid,pRows[0].product_name,qty,price,cost,line,costTotal,minimumQty]);
  }
  await conn.execute(`INSERT INTO audit_logs (user_id,action,entity_type,entity_id,description, tenant_id) VALUES (?,'SUBMIT','DISTRIBUTOR_SALES_REPORT',?,?, ${tenantId})`,[req.identity!.id,reportId,`Laporan penjualan ${reportCode} diajukan; total ${reportTotal}; HPP ${reportCostTotal}`]);
  await conn.commit();return res.status(201).json({ok:true,message:'Laporan dikirim dan menunggu pemeriksaan pemilik.',report:{id:reportId,report_code:reportCode,status:'SUBMITTED',report_date,sales_area_label:salesAreaLabel||null,total:reportTotal,items:receiptItems}});
 }catch(e){await conn.rollback();return res.status(400).json({ok:false,message:safeOperationalMessage(e,'Gagal mengirim laporan.')});}finally{conn.release();}
});

router.post('/distributor/sales-reports/:id/print-request',authMiddleware,distributor,async(req:AuthedRequest,res)=>{const tenantId=tenantIdFromRequest(req as AuthedRequest);
 const id=Number(req.params.id);if(!Number.isInteger(id)||id<=0)return res.status(400).json({ok:false,message:'ID laporan tidak valid.'});
 const conn=await pool.getConnection();try{await conn.beginTransaction();
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT id,report_code,status FROM distributor_sales_reports WHERE (WHERE id=? AND distributor_id=? AND status IN ('SUBMITTED','APPROVED') ) AND distributor_sales_reports.tenant_id=${tenantId} FOR UPDATE`,[id,req.identity!.distributorId]);
  if(!rows.length){await conn.rollback();return res.status(404).json({ok:false,message:'Laporan tidak ditemukan, bukan milik akun ini, atau belum dapat dicetak.'});}
  await conn.execute(`UPDATE distributor_sales_reports SET print_requested_at=CURRENT_TIMESTAMP,print_requested_by_user_id=?,print_request_count=print_request_count+1 WHERE ( id=?) AND distributor_sales_reports.tenant_id=${tenantId} `,[req.identity!.id,id]);
  const [stamp]=await conn.execute<RowDataPacket[]>(`SELECT print_requested_at,print_request_count FROM distributor_sales_reports WHERE (WHERE id=?) AND distributor_sales_reports.tenant_id=${tenantId} `,[id]);
  await conn.execute(`INSERT INTO distributor_sales_report_print_logs (report_id,print_number,user_id, tenant_id) VALUES (?,?,?, ${tenantId})`,[id,Number(stamp[0].print_request_count),req.identity!.id]);
  await conn.execute(`INSERT INTO audit_logs (user_id,action,entity_type,entity_id,description, tenant_id) VALUES (?,'PRINT_REQUEST','DISTRIBUTOR_SALES_REPORT',?,?, ${tenantId})`,[req.identity!.id,id,`Permintaan cetak nota ${rows[0].report_code}; hitungan cetak ${stamp[0].print_request_count}`]);
  await conn.commit();return res.json({ok:true,print_requested_at:stamp[0].print_requested_at,print_request_count:Number(stamp[0].print_request_count),message:'Permintaan cetak dicatat. Timestamp ini bukan konfirmasi printer fisik.'});
 }catch(e){await conn.rollback();return res.status(400).json({ok:false,message:safeOperationalMessage(e,'Gagal mencatat permintaan cetak.')});}finally{conn.release();}
});


export default router;
