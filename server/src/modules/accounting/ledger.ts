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
router.get("/api/balance-sheet",async(req,res)=>{
  const tenantId = Number((req as any).tenantId);
  if (!Number.isSafeInteger(tenantId) || tenantId <= 0) return res.status(401).json({ok:false,message:"Tenant tidak valid."});
  const asOf=String(req.query.as_of||todayJakarta());
  if(!isDateOnly(asOf))return res.status(400).json({ok:false,message:'Tanggal neraca tidak valid.'});
  try{
    const [rows]=await pool.execute<RowDataPacket[]>(`SELECT a.id,a.account_code,a.account_name,a.account_type,COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.debit ELSE 0 END),0) debit,COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.credit ELSE 0 END),0) credit FROM accounts a LEFT JOIN journal_lines jl ON jl.account_id=a.id AND jl.tenant_id=a.tenant_id LEFT JOIN journal_entries je ON je.id=jl.journal_entry_id AND je.tenant_id=jl.tenant_id AND je.status='POSTED' AND je.journal_date<=? WHERE a.tenant_id=? GROUP BY a.id,a.account_code,a.account_name,a.account_type ORDER BY a.account_code`,[asOf,tenantId]);
    const assets=rows.filter((a:any)=>a.account_type==='ASSET').map((a:any)=>({...a,balance:Number(a.debit)-Number(a.credit)}));
    const liabilities=rows.filter((a:any)=>a.account_type==='LIABILITY').map((a:any)=>({...a,balance:Number(a.credit)-Number(a.debit)}));
    const equity=rows.filter((a:any)=>a.account_type==='EQUITY').map((a:any)=>({...a,balance:Number(a.credit)-Number(a.debit)}));
    const revenue=rows.filter((a:any)=>a.account_type==='REVENUE').reduce((s:number,a:any)=>s+Number(a.credit)-Number(a.debit),0);
    const expense=rows.filter((a:any)=>a.account_type==='EXPENSE').reduce((s:number,a:any)=>s+Number(a.debit)-Number(a.credit),0);
    const netIncome=money2(revenue-expense),equityTotal=money2(equity.reduce((s:number,a:any)=>s+a.balance,0)+netIncome),assetTotal=money2(assets.reduce((s:number,a:any)=>s+a.balance,0)),liabilityTotal=money2(liabilities.reduce((s:number,a:any)=>s+a.balance,0));
    return res.json({ok:true,as_of:asOf,assets,liabilities,equity,net_income:netIncome,totals:{assets:assetTotal,liabilities:liabilityTotal,equity:equityTotal,liabilities_equity:money2(liabilityTotal+equityTotal),difference:money2(assetTotal-liabilityTotal-equityTotal)}});
  }catch{return res.status(500).json({ok:false,message:'Neraca gagal dimuat.'});}
});
router.get("/api/accounting/overview",async(req,res)=>{
  const tenantId = Number((req as any).tenantId);
  if (!Number.isSafeInteger(tenantId) || tenantId <= 0) return res.status(401).json({ok:false,message:"Tenant tidak valid."});
  const from=String(req.query.from||'2000-01-01'),to=String(req.query.to||todayJakarta());
  if(!isDateOnly(from)||!isDateOnly(to)||from>to)return res.status(400).json({ok:false,message:'Periode tanggal tidak valid.'});
  try{
    const [accounts]=await pool.execute<RowDataPacket[]>(`SELECT id,account_code,account_name,account_type,is_active FROM accounts WHERE tenant_id=? ORDER BY account_code`,[tenantId]);
    const [balances]=await pool.execute<RowDataPacket[]>(`SELECT a.id,a.account_code,a.account_name,a.account_type,COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.debit ELSE 0 END),0) debit_total,COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.credit ELSE 0 END),0) credit_total,COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.debit-jl.credit ELSE 0 END),0) net_debit FROM accounts a LEFT JOIN journal_lines jl ON jl.account_id=a.id AND jl.tenant_id=a.tenant_id LEFT JOIN journal_entries je ON je.id=jl.journal_entry_id AND je.tenant_id=jl.tenant_id AND je.status='POSTED' AND je.journal_date<=? WHERE a.is_active=1 AND a.tenant_id=? GROUP BY a.id,a.account_code,a.account_name,a.account_type ORDER BY a.account_code`,[to,tenantId]);
    const [headers]=await pool.execute<RowDataPacket[]>(`SELECT id,journal_code,journal_date,source_type,source_id,description,status,created_by_user_id FROM journal_entries WHERE tenant_id=? AND status='POSTED' AND journal_date BETWEEN ? AND ? ORDER BY journal_date DESC,id DESC LIMIT 100`,[tenantId,from,to]);
    const journalIds=headers.map(x=>Number(x.id));let lines:RowDataPacket[]=[];
    if(journalIds.length){const placeholders=journalIds.map(()=>'?').join(',');const [rows]=await pool.execute<RowDataPacket[]>(`SELECT jl.journal_entry_id,jl.account_id,a.account_code,a.account_name,jl.debit,jl.credit,jl.description FROM journal_lines jl JOIN accounts a ON a.id=jl.account_id AND a.tenant_id=jl.tenant_id WHERE jl.tenant_id=? AND jl.journal_entry_id IN (${placeholders}) ORDER BY jl.journal_entry_id,jl.id`,[tenantId,...journalIds]);lines=rows;}
    const journals=headers.map(h=>({...h,lines:lines.filter(l=>Number(l.journal_entry_id)===Number(h.id))}));
    const [periods]=await pool.execute<RowDataPacket[]>(`SELECT period_start,period_end,status,closed_at,note FROM accounting_periods WHERE tenant_id=? ORDER BY period_start DESC`,[tenantId]);
    return res.json({ok:true,accounts,balances,journals,periods,period:{from,to},journal_limit:100});
  }catch(e){return res.status(500).json({ok:false,message:'Gagal memuat COA/jurnal. Pastikan migration 010 sudah dijalankan.'});}
});
router.post("/api/manual-journals",async(req,res)=>{
  const tenantId = Number((req as any).tenantId);
  if (!Number.isSafeInteger(tenantId) || tenantId <= 0) return res.status(401).json({ok:false,message:"Tenant tidak valid."});
  const date=String(req.body?.journal_date||''),description=String(req.body?.description||'').trim(),raw=req.body?.lines;
  if(!isDateOnly(date)||!description||description.length>1000||!Array.isArray(raw)||raw.length<2||raw.length>50)return res.status(400).json({ok:false,message:'Tanggal, keterangan, dan minimal dua baris jurnal wajib diisi.'});
  const lines=raw.map((x:any)=>({accountId:Number(x.account_id),debit:Number(x.debit||0),credit:Number(x.credit||0),description:String(x.description||description).trim()}));
  if(lines.some(x=>!Number.isInteger(x.accountId)||x.accountId<=0||!Number.isFinite(x.debit)||!Number.isFinite(x.credit)||x.debit<0||x.credit<0||x.debit>1000000000000||x.credit>1000000000000||!hasAtMost2Decimals(x.debit)||!hasAtMost2Decimals(x.credit)||((x.debit>0)===(x.credit>0))||x.description.length>500))return res.status(400).json({ok:false,message:'Baris jurnal tidak valid; setiap baris hanya boleh debit atau kredit, maksimal dua desimal.'});
  const debit=money2(lines.reduce((s,x)=>s+x.debit,0)),credit=money2(lines.reduce((s,x)=>s+x.credit,0));
  if(debit<=0||Math.abs(debit-credit)>0.009)return res.status(400).json({ok:false,message:'Jurnal harus seimbang dan memiliki nilai debit/kredit.'});
  const conn=await pool.getConnection();
  try{
    await conn.beginTransaction();
    await assertAccountingPeriodOpen(conn,date,tenantId);
    const ids=[...new Set(lines.map(x=>x.accountId))].sort((a,b)=>a-b),ph=ids.map(()=>'?').join(',');
    const [accounts]=await conn.execute<RowDataPacket[]>(`SELECT id,account_code FROM accounts WHERE tenant_id=? AND id IN (${ph}) AND is_active=1 ORDER BY id FOR UPDATE`,[tenantId,...ids]);
    if(accounts.length!==ids.length)throw new Error('Akun jurnal tidak aktif atau tidak ditemukan.');if(accounts.some((account:any)=>!manualJournalAccountAllowed(String(account.account_code))))throw new Error('Akun kontrol kas/bank, persediaan, piutang, utang, dan uang muka hanya boleh berubah melalui transaksi khusus agar subledger tetap seimbang.');
    const code=`JRN-MAN-${Date.now()}-${randomUUID().slice(0,6).toUpperCase()}`;
    const [header]=await conn.execute<ResultSetHeader>(`INSERT INTO journal_entries (tenant_id,journal_code,journal_date,source_type,source_id,description,status,created_by_user_id) VALUES (?,?,?, 'MANUAL', 0, ?, 'POSTED', ?)`,[tenantId,code,date,description,(req as any).identity?.id||null]);
    for(const line of lines)await conn.execute(`INSERT INTO journal_lines (tenant_id,journal_entry_id,account_id,debit,credit,description) VALUES (?,?,?,?,?,?)`,[tenantId,header.insertId,line.accountId,line.debit,line.credit,line.description]);
    await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?, 'POST','MANUAL_JOURNAL',?,?)`,[tenantId,(req as any).identity?.id||null,header.insertId,`Jurnal manual ${code}; debit ${debit}; kredit ${credit}`]);
    await conn.commit();return res.status(201).json({ok:true,message:'Jurnal manual berhasil diposting.',journal_code:code,journal_id:header.insertId,debit,credit});
  }catch(e){await conn.rollback();return res.status(400).json({ok:false,message:safeOperationalMessage(e,'Gagal memposting jurnal manual.')});}finally{conn.release();}
});
router.post("/api/accounting-periods/close",async(req,res)=>{
  const tenantId = Number((req as any).tenantId);
  if (!Number.isSafeInteger(tenantId) || tenantId <= 0) return res.status(401).json({ok:false,message:"Tenant tidak valid."});
  const start=String(req.body?.period_start||''),end=String(req.body?.period_end||''),note=String(req.body?.note||'').trim();
  if(!isDateOnly(start)||!isDateOnly(end)||start>end||note.length>1000)return res.status(400).json({ok:false,message:'Rentang periode atau catatan penutupan tidak valid.'});
  const conn=await pool.getConnection();
  try{
    await conn.beginTransaction();
    const [guard]=await conn.execute<RowDataPacket[]>("SELECT id FROM accounting_period_guard WHERE id=1 FOR UPDATE");if(!guard.length)throw new Error('Pengaman periode belum tersedia; jalankan migration 010.');
    const [overlap]=await conn.execute<RowDataPacket[]>(`SELECT id,period_start,period_end,status FROM accounting_periods WHERE tenant_id=? AND period_start<=? AND period_end>=? FOR UPDATE`,[tenantId,end,start]);
    const [pendingReports]=await conn.execute<RowDataPacket[]>(`SELECT COUNT(*) pending_count FROM distributor_sales_reports WHERE tenant_id=? AND status='SUBMITTED' AND report_date BETWEEN ? AND ?`,[tenantId,start,end]);const [pendingPayments]=await conn.execute<RowDataPacket[]>(`SELECT COUNT(*) pending_count FROM distributor_payment_submissions WHERE tenant_id=? AND status='PENDING' AND payment_date BETWEEN ? AND ?`,[tenantId,start,end]);const [pendingReturns]=await conn.execute<RowDataPacket[]>(`SELECT COUNT(*) pending_count FROM distributor_consignment_return_requests WHERE tenant_id=? AND status='PENDING' AND request_date BETWEEN ? AND ?`,[tenantId,start,end]);if(Number(pendingReports[0].pending_count)+Number(pendingPayments[0].pending_count)+Number(pendingReturns[0].pending_count)>0)throw new Error('Masih ada laporan penjualan, pembayaran, atau retur konsinyasi pending dalam periode ini. Selesaikan review terlebih dahulu.');
    if(overlap.length)throw new Error('Rentang bertabrakan dengan periode yang sudah ada; periode tidak diubah.');
    const [result]=await conn.execute<ResultSetHeader>(`INSERT INTO accounting_periods (tenant_id,period_start,period_end,status,closed_by_user_id,closed_at,note) VALUES (?,?,?,'CLOSED',?,CURRENT_TIMESTAMP,?)`,[tenantId,start,end,(req as any).identity?.id||null,note||null]);
    await conn.execute(`INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?, 'CLOSE','ACCOUNTING_PERIOD',?,?)`,[tenantId,(req as any).identity?.id||null,result.insertId,`Periode ${start} s.d. ${end} ditutup`]);
    await conn.commit();return res.status(201).json({ok:true,message:'Periode dikunci dari posting transaksi baru.',period_id:result.insertId});
  }catch(e){await conn.rollback();return res.status(400).json({ok:false,message:safeOperationalMessage(e,'Gagal menutup periode.')});}finally{conn.release();}
});

export default router;
