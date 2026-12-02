import test from "node:test";
import assert from "node:assert/strict";
import {
  assertFeatureForPlan,
  assertMonthlyTransactionQuota,
  assertUserQuota,
  isPlanTier
} from "../src/shared/plan-rules.js";

test("package user and transaction quotas remain dormant during foundation phase", () => {
  assert.doesNotThrow(() => assertUserQuota("FREE", 10_000));
  assert.doesNotThrow(() => assertUserQuota("JURAGAN", 10_000));
  assert.doesNotThrow(() => assertMonthlyTransactionQuota("FREE", 1_000_000));
  assert.doesNotThrow(() => assertMonthlyTransactionQuota("JURAGAN", 1_000_000));
  assert.doesNotThrow(() => assertMonthlyTransactionQuota("DISTRIBUTOR", 1_000_000));
});

test("Sales Canvas remains available to every plan until package rules are approved", () => {
  assert.doesNotThrow(() => assertFeatureForPlan("FREE", "SALES_CANVAS"));
  assert.doesNotThrow(() => assertFeatureForPlan("JURAGAN", "SALES_CANVAS"));
  assert.doesNotThrow(() => assertFeatureForPlan("DISTRIBUTOR", "SALES_CANVAS"));
});

test("only supported plan tiers are accepted", () => {
  assert.equal(isPlanTier("FREE"), true);
  assert.equal(isPlanTier("JURAGAN"), true);
  assert.equal(isPlanTier("DISTRIBUTOR"), true);
  assert.equal(isPlanTier("ENTERPRISE"), false);
});
