export type PlanTier = "FREE" | "JURAGAN" | "DISTRIBUTOR";
export type PlanFeature = "SALES_CANVAS";

const limits: Record<PlanTier, { activeUsers: number | null; monthlyTransactions: number | null; features: PlanFeature[] }> = {
  FREE: { activeUsers: 1, monthlyTransactions: 150, features: [] },
  JURAGAN: { activeUsers: 4, monthlyTransactions: null, features: ["SALES_CANVAS"] },
  DISTRIBUTOR: { activeUsers: null, monthlyTransactions: null, features: ["SALES_CANVAS"] }
};

export function isPlanTier(value: string): value is PlanTier {
  return Object.prototype.hasOwnProperty.call(limits, value);
}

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
