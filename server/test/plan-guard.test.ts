import test from "node:test";
import assert from "node:assert/strict";
import { assertFeatureForPlan, assertMonthlyTransactionQuota, assertUserQuota, isPlanTier } from "../src/shared/plan-rules.js";

test("FREE plan allows one active user and blocks the next", () => {
  assert.doesNotThrow(() => assertUserQuota("FREE", 0));
  assert.throws(() => assertUserQuota("FREE", 1), /maksimal 1 user aktif/);
});

test("JURAGAN plan allows four active users and blocks the fifth", () => {
  assert.doesNotThrow(() => assertUserQuota("JURAGAN", 3));
  assert.throws(() => assertUserQuota("JURAGAN", 4), /maksimal 4 user aktif/);
});

test("DISTRIBUTOR plan has no user or monthly transaction cap", () => {
  assert.doesNotThrow(() => assertUserQuota("DISTRIBUTOR", 10000));
  assert.doesNotThrow(() => assertMonthlyTransactionQuota("DISTRIBUTOR", 1000000));
});

test("FREE plan enforces 150 transactions per month", () => {
  assert.doesNotThrow(() => assertMonthlyTransactionQuota("FREE", 149));
  assert.throws(() => assertMonthlyTransactionQuota("FREE", 150), /150 transaksi per bulan/);
});

test("Sales Canvas is available to JURAGAN and DISTRIBUTOR only", () => {
  assert.throws(() => assertFeatureForPlan("FREE", "SALES_CANVAS"), /tidak tersedia/);
  assert.doesNotThrow(() => assertFeatureForPlan("JURAGAN", "SALES_CANVAS"));
  assert.doesNotThrow(() => assertFeatureForPlan("DISTRIBUTOR", "SALES_CANVAS"));
});

test("only supported plan tiers are accepted", () => {
  assert.equal(isPlanTier("FREE"), true);
  assert.equal(isPlanTier("JURAGAN"), true);
  assert.equal(isPlanTier("DISTRIBUTOR"), true);
  assert.equal(isPlanTier("ENTERPRISE"), false);
});
