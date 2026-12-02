import test from "node:test";
import assert from "node:assert/strict";
import { tenantContextMiddleware } from "../src/middleware/tenant-context.js";

function invoke(input: Record<string, unknown>) {
  let statusCode = 200;
  let body: unknown;
  let nextCalled = false;
  const req = input as any;
  const res = {
    status(code: number) { statusCode = code; return this; },
    json(value: unknown) { body = value; return this; }
  } as any;
  tenantContextMiddleware(req, res, () => { nextCalled = true; });
  return { req, statusCode, body, nextCalled };
}

test("accepts only the tenant resolved by authenticated identity", () => {
  const result = invoke({ identity: { tenantId: 7 }, tenantId: 7 });
  assert.equal(result.nextCalled, true);
  assert.equal(result.req.tenantId, 7);
  assert.equal(result.statusCode, 200);
});

test("rejects a request tenant that differs from authenticated identity", () => {
  const result = invoke({ identity: { tenantId: 7 }, tenantId: 8, headers: { "x-tenant-id": "8" } });
  assert.equal(result.nextCalled, false);
  assert.equal(result.statusCode, 401);
  assert.deepEqual(result.body, { ok: false, message: "Konteks tenant tidak valid. Silakan login kembali." });
});

test("rejects missing or invalid authenticated tenant context", () => {
  for (const input of [
    { tenantId: 7 },
    { identity: { tenantId: 0 }, tenantId: 0 },
    { identity: { tenantId: -1 }, tenantId: -1 },
    { identity: { tenantId: Number.NaN }, tenantId: Number.NaN },
    { identity: { tenantId: Number.POSITIVE_INFINITY }, tenantId: Number.POSITIVE_INFINITY },
    { identity: { tenantId: Number.MAX_SAFE_INTEGER + 1 }, tenantId: Number.MAX_SAFE_INTEGER + 1 }
  ]) {
    const result = invoke(input);
    assert.equal(result.nextCalled, false);
    assert.equal(result.statusCode, 401);
  }
});

test("does not trust a client-supplied tenant header over authenticated identity", () => {
  const result = invoke({
    identity: { tenantId: 7 },
    tenantId: 7,
    headers: { "x-tenant-id": "8" }
  });
  assert.equal(result.nextCalled, true);
  assert.equal(result.req.tenantId, 7);
});
