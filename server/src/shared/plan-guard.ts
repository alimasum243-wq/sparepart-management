import type { RequestHandler } from "express";
import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { pool } from "../db.js";

export type PlanTier = "FREE" | "JURAGAN" | "DISTRIBUTOR";
export type PlanFeature = "SALES_CANVAS";

const limits: Record<PlanTier, { activeUsers: number | null; monthlyTransactions: number | null; features: PlanFeature[] }> = {
  FREE: { activeUsers: 1, monthlyTransactions: 150, features: [] },
  JURAGAN: { activeUsers: 4, monthlyTransactions: null, features: ["SALES_CANVAS"] },
  DISTRIBUTOR: { activeUsers: null, monthlyTransactions: null, features: ["SALES_CANVAS"] }
};

export function assertUserQuota(plan: PlanTier, activeUsers: number): void {
  const limit = limits[plan].activeUsers;
  if (limit !== null && activeUsers >= limit) throw new Error(`Paket ${plan} membatasi maksimal ${limit} user aktif.`);
}

export function assertMonthlyTransactionQuota(plan: PlanTier, monthlyTransactions: number): void {
  const limit = limits[plan].monthlyTransactions;
  if (limit !== null && monthlyTransactions >= limit) throw new Error(`Paket ${plan} membatasi maksimal ${limit} transaksi per bulan.`);
}

export function assertFeatureForPlan(plan: PlanTier, feature: PlanFeature): void {
  if (!limits[plan].features.includes(feature)) throw new Error(`Fitur ${feature} tidak tersedia pada paket ${plan}.`);
}

async function loadActivePlan(conn: PoolConnection, tenantId: number): Promise<PlanTier> {
  const [rows] = await conn.execute<RowDataPacket[]>(`SELECT plan_tier,status,expires_at FROM tenants WHERE id=? FOR UPDATE`, [tenantId]);
  if (!rows.length || String(rows[0].status) !== "ACTIVE") throw new Error("Tenant tidak ditemukan atau tidak aktif.");
  if (rows[0].expires_at && new Date(rows[0].expires_at).getTime() < Date.now()) throw new Error("Masa aktif paket tenant telah berakhir.");
  const plan = String(rows[0].plan_tier) as PlanTier;
  if (!(plan in limits)) throw new Error("Paket tenant tidak dikenal.");
  return plan;
}

export async function assertCanCreateUser(conn: PoolConnection, tenantId: number): Promise<void> {
  const plan = await loadActivePlan(conn, tenantId);
  const [rows] = await conn.execute<RowDataPacket[]>(`SELECT COUNT(*) AS active_users FROM users WHERE tenant_id=? AND is_active=1`, [tenantId]);
  assertUserQuota(plan, Number(rows[0]?.active_users || 0));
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
      const plan = String(rows[0].plan_tier) as PlanTier;
      assertFeatureForPlan(plan, feature);
      return next();
    } catch (error) {
      return res.status(403).json({
        ok: false,
        message: error instanceof Error ? error.message : "Fitur tidak tersedia pada paket tenant."
      });
    }
  };
}
