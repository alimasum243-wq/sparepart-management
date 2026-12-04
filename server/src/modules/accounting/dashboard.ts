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
router.get("/api/dashboard/summary", async (req,res) => {
  const tenantId = Number((req as any).tenantId);
  if (!Number.isSafeInteger(tenantId) || tenantId <= 0) return res.status(401).json({ok:false,message:"Tenant tidak valid."});
  try {
    const today=todayJakarta(),monthStart=`${today.slice(0,7)}-01`;
    const todayDate=new Date(`${today}T00:00:00.000Z`);
    const shiftDate=(date:Date,days:number)=>{const shifted=new Date(date);shifted.setUTCDate(shifted.getUTCDate()+days);return shifted.toISOString().slice(0,10)};
    const yesterday=shiftDate(todayDate,-1);
    const sevenDaysStart=shiftDate(todayDate,-6);
    const previousMonthDate=new Date(Date.UTC(todayDate.getUTCFullYear(),todayDate.getUTCMonth()-1,1));
    const previousMonthStart=previousMonthDate.toISOString().slice(0,10);
    const previousMonthEnd=monthStart;
    const [retail]=await pool.query<RowDataPacket[]>(`SELECT COALESCE(SUM(total),0) total FROM retail_sales WHERE status='POSTED' AND sale_date>=? AND sale_date<DATE_ADD(?,INTERVAL 1 DAY) AND tenant_id=?`,[today,today,tenantId]);
    const [retailYesterday]=await pool.query<RowDataPacket[]>(`SELECT COALESCE(SUM(total),0) total FROM retail_sales WHERE status='POSTED' AND sale_date>=? AND sale_date<DATE_ADD(?,INTERVAL 1 DAY) AND tenant_id=?`,[yesterday,yesterday,tenantId]);
    const [retailMonth]=await pool.query<RowDataPacket[]>(`SELECT COALESCE(SUM(total),0) total FROM retail_sales WHERE status='POSTED' AND sale_date>=? AND sale_date<DATE_ADD(?,INTERVAL 1 MONTH) AND tenant_id=?`,[monthStart,monthStart,tenantId]);
    const [retailSevenDays]=await pool.query<RowDataPacket[]>(`SELECT DATE_FORMAT(DATE(sale_date),'%Y-%m-%d') sale_day,COALESCE(SUM(total),0) total FROM retail_sales WHERE status='POSTED' AND sale_date>=? AND sale_date<DATE_ADD(?,INTERVAL 1 DAY) AND tenant_id=? GROUP BY DATE(sale_date) ORDER BY DATE(sale_date)`,[sevenDaysStart,today,tenantId]);
    const [purchases]=await pool.query<RowDataPacket[]>(`SELECT COALESCE(SUM(grand_total),0) total FROM purchases WHERE status='POSTED' AND purchase_date>=? AND purchase_date<DATE_ADD(?,INTERVAL 1 MONTH) AND tenant_id=?`,[monthStart,monthStart,tenantId]);
    const [supplierCredits]=await pool.query<RowDataPacket[]>(`
      SELECT COALESCE(SUM(remaining_amount),0) total
      FROM supplier_credit_notes WHERE status='OPEN' AND remaining_amount>0 AND tenant_id=?
    `,[tenantId]);
    const [receivable]=await pool.query<RowDataPacket[]>(`
      SELECT GREATEST(COALESCE((SELECT SUM(i.line_total) FROM distributor_sales_reports r JOIN distributor_sales_report_items i ON i.report_id=r.id AND i.tenant_id=r.tenant_id WHERE r.status='APPROVED' AND r.tenant_id=?),0)-
      COALESCE((SELECT SUM(dr.total) FROM distributor_sales_returns dr WHERE dr.status='POSTED' AND dr.tenant_id=?),0)-
      COALESCE((SELECT SUM(a.allocated_amount) FROM distributor_payment_allocations a JOIN distributor_payment_submissions p ON p.id=a.payment_submission_id AND p.tenant_id=a.tenant_id WHERE p.status='VERIFIED' AND a.tenant_id=?),0),0) total`,[tenantId,tenantId,tenantId]);
    const [expenses]=await pool.query<RowDataPacket[]>(`SELECT COALESCE(SUM(amount),0) total FROM expenses WHERE expense_date>=? AND expense_date<DATE_ADD(?,INTERVAL 1 MONTH) AND tenant_id=?`,[monthStart,monthStart,tenantId]);
    const [inventory]=await pool.query<RowDataPacket[]>(`
      SELECT loc.location_type,
        COALESCE(SUM(CASE WHEN sm.to_location_id=loc.id THEN sm.quantity*sm.unit_cost ELSE 0 END),0)-
        COALESCE(SUM(CASE WHEN sm.from_location_id=loc.id THEN sm.quantity*sm.unit_cost ELSE 0 END),0) inventory_value
      FROM stock_locations loc
      JOIN stock_movements sm ON (sm.to_location_id=loc.id OR sm.from_location_id=loc.id) AND sm.tenant_id=loc.tenant_id
      WHERE loc.tenant_id=? AND loc.is_active=1 AND loc.location_type IN ('WAREHOUSE','DISTRIBUTOR','DAMAGED')
      GROUP BY loc.location_type`,[tenantId]);
    const warehouseInventory=Number(inventory.find((x:any)=>x.location_type==='WAREHOUSE')?.inventory_value||0);
    const consignmentInventory=Number(inventory.find((x:any)=>x.location_type==='DISTRIBUTOR')?.inventory_value||0);
    const damagedInventory=Number(inventory.find((x:any)=>x.location_type==='DAMAGED')?.inventory_value||0);
    const inventoryValue=warehouseInventory+consignmentInventory+damagedInventory;
    const [profit]=await pool.query<RowDataPacket[]>(`
      SELECT COALESCE(SUM(CASE WHEN a.account_type='REVENUE' THEN jl.credit-jl.debit
        WHEN a.account_type='EXPENSE' THEN jl.debit-jl.credit ELSE 0 END),0) net_profit
      FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id=je.id AND jl.tenant_id=je.tenant_id
      JOIN accounts a ON a.id=jl.account_id AND a.tenant_id=jl.tenant_id
      WHERE je.tenant_id=? AND je.status='POSTED' AND je.journal_date>=?
        AND je.journal_date<DATE_ADD(?,INTERVAL 1 MONTH)`,[tenantId,monthStart,monthStart]);
    const [previousProfit]=await pool.query<RowDataPacket[]>(`
      SELECT COALESCE(SUM(CASE WHEN a.account_type='REVENUE' THEN jl.credit-jl.debit
        WHEN a.account_type='EXPENSE' THEN jl.debit-jl.credit ELSE 0 END),0) net_profit
      FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id=je.id AND jl.tenant_id=je.tenant_id
      JOIN accounts a ON a.id=jl.account_id AND a.tenant_id=jl.tenant_id
      WHERE je.tenant_id=? AND je.status='POSTED' AND je.journal_date>=?
        AND je.journal_date<?`,[tenantId,previousMonthStart,previousMonthEnd]);
    const retailSales7d=Array.from({length:7},(_,index)=>{
      const date=shiftDate(todayDate,index-6);
      const row=retailSevenDays.find((item:any)=>String(item.sale_day).slice(0,10)===date);
      return {date,total:Number(row?.total||0)};
    });

    res.json({ok:true,as_of:today,retail_sales_today:Number(retail[0].total),retail_sales_yesterday:Number(retailYesterday[0]?.total||0),retail_sales_month:Number(retailMonth[0]?.total||0),retail_sales_7d:retailSales7d,purchases_month:Number(purchases[0].total),supplier_credit_receivables:Number(supplierCredits[0].total),distributor_receivables:Number(receivable[0].total),expenses_month:Number(expenses[0].total),net_profit_month:Number(profit[0]?.net_profit||0),net_profit_prev_month:Number(previousProfit[0]?.net_profit||0),warehouse_inventory_value:warehouseInventory,consignment_inventory_value:consignmentInventory,damaged_inventory_value:damagedInventory,inventory_value:inventoryValue});
  } catch(error) {
    console.error("Gagal memuat ringkasan dashboard:",error);
    res.status(500).json({ok:false,message:"Gagal memuat ringkasan dashboard."});
  }
});


/* RETUR PEMBELIAN DAN RETAIL: seluruh perubahan stok dan jurnal atomik. */

export default router;
