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
router.post("/api/supplier-payments", async (_req,res) => {
  return res.status(409).json({ok:false,message:"Pembelian wajib dibayar lunas melalui kas/bank saat transaksi. Pembayaran utang pemasok terpisah tidak digunakan."});
});
router.get("/api/supplier-credits",async(req,res)=>{
 const tenantId=Number((req as any).tenantId);
 try{
  const [rows]=await pool.execute<RowDataPacket[]>(`SELECT n.id,n.credit_code,n.supplier_id,s.supplier_name,n.purchase_return_id,n.original_amount,n.remaining_amount,n.status,n.created_at,p.purchase_code,pr.return_code FROM supplier_credit_notes n JOIN suppliers s ON s.id=n.supplier_id AND s.tenant_id=n.tenant_id JOIN purchase_returns pr ON pr.id=n.purchase_return_id AND pr.tenant_id=n.tenant_id JOIN purchases p ON p.id=pr.purchase_id AND p.tenant_id=n.tenant_id WHERE n.tenant_id=? ORDER BY n.created_at DESC,n.id DESC LIMIT 500`,[tenantId]);
  return res.json({ok:true,credits:rows});
 }catch(e){return res.status(503).json({ok:false,message:safeOperationalMessage(e,'Kredit pemasok belum tersedia; jalankan migration 027.')});}
});
router.post("/api/supplier-credits/:id/settle",async(req,res)=>{
 const tenantId=Number((req as any).tenantId);
 const id=Number(req.params.id),date=String(req.body?.settlement_date||''),type=String(req.body?.settlement_type||'').toUpperCase(),amount=Number(req.body?.amount),cashId=Number(req.body?.cash_account_id||0);
 if(!Number.isInteger(id)||id<=0||!isDateOnly(date)||type!=='REFUND'||!Number.isFinite(amount)||amount<=0||amount>1000000000000||!hasAtMost2Decimals(amount)||!Number.isInteger(cashId)||cashId<=0)return res.status(400).json({ok:false,message:'Tanggal, nominal, dan akun kas/bank penerima refund wajib valid.'});
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();await assertCanCreateTenantTransaction(conn,tenantId,date);await assertAccountingPeriodOpen(conn,date,tenantId);
  const [notes]=await conn.execute<RowDataPacket[]>(`SELECT * FROM supplier_credit_notes WHERE id=? AND tenant_id=? AND status='OPEN' FOR UPDATE`,[id,tenantId]);
  if(!notes.length)throw new Error('Kredit pemasok tidak ditemukan atau sudah lunas.');
  const note=notes[0],remaining=Math.round(Number(note.remaining_amount)*100)/100;
  const [supplierLock]=await conn.execute<RowDataPacket[]>(`SELECT id FROM suppliers WHERE id=? AND tenant_id=? AND is_active=1 FOR UPDATE`,[note.supplier_id,tenantId]);
  if(!supplierLock.length)throw new Error('Pemasok kredit tidak aktif atau tidak ditemukan.');
  if(amount>remaining+0.009)throw new Error('Nominal penyelesaian melebihi sisa kredit pemasok.');
  const [creditAccount]=await conn.execute<RowDataPacket[]>(`SELECT id FROM accounts WHERE tenant_id=? AND account_code='1210' AND account_type='ASSET' AND is_active=1 FOR UPDATE`,[tenantId]);
  if(!creditAccount.length)throw new Error('Akun Piutang Retur Pemasok 1210 belum tersedia.');
  const [cash]=await conn.execute<RowDataPacket[]>(`SELECT ca.id,ca.account_type,COALESCE(mapped.id,fallback.id) ledger_id,COALESCE(mapped.account_code,fallback.account_code) ledger_code FROM cash_accounts ca LEFT JOIN accounts mapped ON mapped.id=ca.ledger_account_id AND mapped.tenant_id=ca.tenant_id AND mapped.is_active=1 LEFT JOIN accounts fallback ON fallback.account_code=IF(UPPER(ca.account_type)='BANK','1110','1100') AND fallback.tenant_id=ca.tenant_id AND fallback.is_active=1 WHERE ca.id=? AND ca.tenant_id=? AND ca.is_active=1 FOR UPDATE`,[cashId,tenantId]);
  if(!cash.length||!cash[0].ledger_id||!validCashLedgerAccount(String(cash[0].account_type),String(cash[0].ledger_code)))throw new Error('Akun kas/bank tidak aktif atau ledger-nya tidak sesuai kelompok kode kas/bank.');
  const debitAccount=Number(cash[0].ledger_id),description='Pengembalian dana kredit retur pemasok';
  const settlementCode=`KST-${Date.now()}-${randomUUID().slice(0,6).toUpperCase()}`;
  const [ins]=await conn.execute<ResultSetHeader>(`INSERT INTO supplier_credit_settlements (tenant_id,settlement_code,credit_note_id,supplier_id,settlement_type,purchase_id,cash_account_id,settlement_date,amount,status,created_by_user_id) VALUES (?,?,?,?,?,?,?,?,?,'POSTED',?)`,[tenantId,settlementCode,id,note.supplier_id,'REFUND',null,cashId,date,amount,(req as any).identity?.id||null]);
  const journalCode=`JRN-${settlementCode}`;
  const [j]=await conn.execute<ResultSetHeader>(`INSERT INTO journal_entries (tenant_id,journal_code,journal_date,source_type,source_id,description,status,created_by_user_id) VALUES (?,?,?, 'SUPPLIER_CREDIT_SETTLEMENT', ?, ?, 'POSTED', ?)`,[tenantId,journalCode,date,ins.insertId,description,(req as any).identity?.id||null]);
  await conn.execute(`INSERT INTO journal_lines (tenant_id,journal_entry_id,account_id,debit,credit,description) VALUES (?,?,?,?,0,?),(?,?,?,0,?,?)`,[tenantId,j.insertId,debitAccount,amount,description,j.insertId,Number(creditAccount[0].id),amount,'Pengurangan piutang retur pemasok']);
  const next=Math.round((remaining-amount)*100)/100;
  await conn.execute(`UPDATE supplier_credit_notes SET remaining_amount=?,status=? WHERE id=? AND tenant_id=?`,[next,next<=0.009?'SETTLED':'OPEN',id,tenantId]);
  await conn.execute(`UPDATE supplier_credit_settlements SET journal_entry_id=? WHERE id=? AND tenant_id=?`,[j.insertId,ins.insertId,tenantId]);
  await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?,'POST','SUPPLIER_CREDIT_SETTLEMENT',?,?)`,[tenantId,(req as any).identity?.id||null,ins.insertId,`Kredit pemasok ${note.credit_code} diselesaikan ${type}; nominal ${amount}; ${settlementCode}`]);
  await conn.commit();return res.status(201).json({ok:true,message:'Pengembalian dana pemasok berhasil dicatat.',settlement_code:settlementCode,remaining_amount:next,journal_entry_id:j.insertId});
 }catch(e){await conn.rollback();return res.status(400).json({ok:false,message:safeOperationalMessage(e,'Penyelesaian kredit pemasok gagal.')});}finally{conn.release();}
});

// Ringkasan dashboard berbasis transaksi yang sudah diposting.
// COA, trial balance as-of date, and posted journal register.

export default router;
