import test from "node:test";
import assert from "node:assert/strict";
import { isTenantEnabled } from "../src/modules/sales-canvas/shared.js";

test("tenant 1 remains enabled for current production", () => {
  assert.equal(isTenantEnabled(1), true);
});

test("tenant 2 and other tenants stay blocked until isolation audit passes", () => {
  assert.equal(isTenantEnabled(2), false);
  assert.equal(isTenantEnabled(3), false);
});

test("invalid tenant identifiers are rejected", () => {
  assert.equal(isTenantEnabled(0), false);
  assert.equal(isTenantEnabled(-1), false);
  assert.equal(isTenantEnabled(Number.NaN), false);
  assert.equal(isTenantEnabled(1.5), false);
});
