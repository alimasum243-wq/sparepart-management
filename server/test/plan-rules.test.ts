import test from "node:test";
import assert from "node:assert/strict";
import {
  assertFeatureForPlan,
  assertMonthlyTransactionQuota,
  assertUserQuota
} from "../src/shared/plan-rules.js";

test("package quotas remain dormant during the tenant foundation phase", () => {
  assert.doesNotThrow(() => assertMonthlyTransactionQuota("FREE", 1_000_000));
  assert.doesNotThrow(() => assertUserQuota("FREE", 10_000));
});

test("Sales Canvas remains available on every plan until package rules are approved", () => {
  assert.doesNotThrow(() => assertFeatureForPlan("FREE", "SALES_CANVAS"));
  assert.doesNotThrow(() => assertFeatureForPlan("JURAGAN", "SALES_CANVAS"));
  assert.doesNotThrow(() => assertFeatureForPlan("DISTRIBUTOR", "SALES_CANVAS"));
});
