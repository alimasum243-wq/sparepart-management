import type { RequestHandler } from "express";
import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { pool } from "../db.js";

import { assertFeatureForPlan, assertMonthlyTransactionQuota, assertUserQuota, isPlanTier, PlanGuardError } from "./plan-rules.js";
import type { PlanFeature, PlanTier } from "./plan-rules.js";
export { assertFeatureForPlan, assertMonthlyTransactionQuota, assertUserQuota } from "./plan-rules.js";
export type { PlanFeature, PlanTier } from "./plan-rules.js";

async function loadActivePlan(conn: PoolConnection, tenantId: number): Promise<PlanTier> {
  const [rows] = await conn.execute<RowDataPacket[]>(`SELECT plan_tier,status,expires_at FROM tenants WHERE id=? FOR UPDATE`, [tenantId]);
  if (!rows.length || String(rows[0].status) !== "ACTIVE") throw new PlanGuardError("Tenant tidak ditemukan atau tidak aktif.");
  if (rows[0].expires_at && new Date(rows[0].expires_at).getTime() < Date.now()) throw new PlanGuardError("Masa aktif paket tenant telah berakhir.");
  const plan = String(rows[0].plan_tier) as PlanTier;
  if (!isPlanTier(plan)) throw new PlanGuardError("Paket tenant tidak dikenal.");
  return plan;
}

export async function assertCanCreateUser(conn: PoolConnection, tenantId: number): Promise<void> {
  const plan = await loadActivePlan(conn, tenantId);
  const [rows] = await conn.execute<RowDataPacket[]>(`SELECT COUNT(*) AS active_users FROM users WHERE tenant_id=? AND is_active=1`, [tenantId]);
  assertUserQuota(plan, Number(rows[0]?.active_users || 0));
}


/**
 * Locks the tenant row and counts business transaction headers in the
 * transaction's calendar month. Call inside the same DB transaction before
 * inserting the new header; the tenant lock serializes concurrent creates.
 */
export async function assertCanCreateTenantTransaction(
  conn: PoolConnection,
  tenantId: number,
  transactionDate: string
): Promise<void> {
  const plan = await loadActivePlan(conn, tenantId);
  const monthStart = `${transactionDate.slice(0, 7)}-01`;
  const [rows] = await conn.execute<RowDataPacket[]>(`
    SELECT COUNT(*) AS transaction_count FROM (
      SELECT id FROM purchases WHERE tenant_id=? AND purchase_date>=? AND purchase_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM purchase_returns WHERE tenant_id=? AND return_date>=? AND return_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM retail_sales WHERE tenant_id=? AND sale_date>=? AND sale_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM retail_sale_returns WHERE tenant_id=? AND return_date>=? AND return_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM consignment_deliveries WHERE tenant_id=? AND delivery_date>=? AND delivery_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM distributor_sales_reports WHERE tenant_id=? AND report_date>=? AND report_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM distributor_sales_returns WHERE tenant_id=? AND return_date>=? AND return_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM distributor_payment_submissions WHERE tenant_id=? AND payment_date>=? AND payment_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM distributor_consignment_return_requests WHERE tenant_id=? AND request_date>=? AND request_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM distributor_shortage_claims WHERE tenant_id=? AND claim_date>=? AND claim_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM expenses WHERE tenant_id=? AND expense_date>=? AND expense_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM cash_transactions WHERE tenant_id=? AND transaction_date>=? AND transaction_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM inventory_adjustments WHERE tenant_id=? AND adjustment_date>=? AND adjustment_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM supplier_credit_settlements WHERE tenant_id=? AND settlement_date>=? AND settlement_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM opening_balance_batches WHERE tenant_id=? AND balance_date>=? AND balance_date<DATE_ADD(?,INTERVAL 1 MONTH)
      UNION ALL SELECT id FROM journal_entries WHERE tenant_id=? AND source_type='MANUAL' AND journal_date>=? AND journal_date<DATE_ADD(?,INTERVAL 1 MONTH)
    ) monthly_transactions
  `, Array.from({ length: 16 }, () => [tenantId, monthStart, monthStart]).flat());
  assertMonthlyTransactionQuota(plan, Number(rows[0]?.transaction_count || 0));
}

export async function assertTenantTransactionQuota(conn: PoolConnection, tenantId: number, monthlyTransactions: number): Promise<void> {
  const plan = await loadActivePlan(conn, tenantId);
  assertMonthlyTransactionQuota(plan, monthlyTransactions);
}

export async function assertTenantFeature(conn: PoolConnection, tenantId: number, feature: PlanFeature): Promise<void> {
  const plan = await loadActivePlan(conn, tenantId);
  assertFeatureForPlan(plan, feature);
}

export function tenantFeatureMiddleware(feature: PlanFeature): RequestHandler {
  return async (req, res, next) => {
    const tenantId = (req as typeof req & { tenantId?: number }).tenantId;
    if (!tenantId) return res.status(401).json({ ok: false, message: "Konteks tenant belum tervalidasi." });
    try {
      const [rows] = await pool.execute<RowDataPacket[]>(
        `SELECT plan_tier,status,expires_at FROM tenants WHERE id=?`,
        [tenantId]
      );
      if (!rows.length || String(rows[0].status) !== "ACTIVE") {
        return res.status(403).json({ ok: false, message: "Tenant tidak aktif." });
      }
      if (rows[0].expires_at && new Date(rows[0].expires_at).getTime() < Date.now()) {
        return res.status(403).json({ ok: false, message: "Masa aktif paket tenant telah berakhir." });
      }
      const plan = String(rows[0].plan_tier);
      if (!isPlanTier(plan)) return res.status(403).json({ ok: false, message: "Paket tenant tidak dikenal." });
      assertFeatureForPlan(plan, feature);
      return next();
    } catch (error) {
      if (error instanceof PlanGuardError) {
        return res.status(403).json({ ok: false, message: error.message });
      }
      return res.status(503).json({ ok: false, message: "Validasi paket tenant gagal. Coba lagi nanti." });
    }
  };
}
