import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  requireShortageClaimsEnabled,
  SHORTAGE_CLAIMS_DISABLED_MESSAGE,
  shortageClaimsEnabled,
} from "../src/modules/sales-canvas/shortage-claims-guard.js";

test("shortage claims feature flag is opt-in and requires exact true", () => {
  assert.equal(shortageClaimsEnabled({}), false);
  assert.equal(shortageClaimsEnabled({ ENABLE_SHORTAGE_CLAIMS: "false" }), false);
  assert.equal(shortageClaimsEnabled({ ENABLE_SHORTAGE_CLAIMS: "TRUE" }), false);
  assert.equal(shortageClaimsEnabled({ ENABLE_SHORTAGE_CLAIMS: "true" }), true);
});

test("disabled mutation guard responds with HTTP 403 and a clear Indonesian message", () => {
  const previous = process.env.ENABLE_SHORTAGE_CLAIMS;
  delete process.env.ENABLE_SHORTAGE_CLAIMS;
  let statusCode = 0;
  let payload: unknown;
  let nextCalled = false;
  const response = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(value: unknown) {
      payload = value;
      return this;
    },
  };
  try {
    requireShortageClaimsEnabled(
      {} as never,
      response as never,
      (() => {
        nextCalled = true;
      }) as never,
    );
    assert.equal(statusCode, 403);
    assert.deepEqual(payload, {
      ok: false,
      enabled: false,
      message: SHORTAGE_CLAIMS_DISABLED_MESSAGE,
    });
    assert.equal(nextCalled, false);
  } finally {
    if (previous === undefined) delete process.env.ENABLE_SHORTAGE_CLAIMS;
    else process.env.ENABLE_SHORTAGE_CLAIMS = previous;
  }
});

test("enabled mutation guard passes control to the route", () => {
  const previous = process.env.ENABLE_SHORTAGE_CLAIMS;
  process.env.ENABLE_SHORTAGE_CLAIMS = "true";
  let nextCalled = false;
  try {
    requireShortageClaimsEnabled(
      {} as never,
      {} as never,
      (() => {
        nextCalled = true;
      }) as never,
    );
    assert.equal(nextCalled, true);
  } finally {
    if (previous === undefined) delete process.env.ENABLE_SHORTAGE_CLAIMS;
    else process.env.ENABLE_SHORTAGE_CLAIMS = previous;
  }
});

test("all shortage-claim mutation routes use the feature-flag guard and GET routes short-circuit", () => {
  const source = readFileSync("src/modules/sales-canvas/routes/operations.ts", "utf8");
  const mutationPaths = [
    "/distributor/shortage-claims",
    "/admin/shortage-claims/:id/approve",
    "/admin/shortage-claims/:id/reject",
    "/admin/shortage-claims/:id/settlement",
  ];
  for (const path of mutationPaths) {
    const routeLine = source.split("\\n").find((line) => line.includes(`router.post('${path}'`));
    assert.ok(routeLine, `POST route exists: ${path}`);
    assert.match(routeLine, /requireShortageClaimsEnabled/);
  }
  const distributorGet = source.match(/router\\.get\\('\/distributor\/shortage-claims'[\\s\\S]{0,180}/);
  const adminGet = source.match(/router\\.get\\('\/admin\/shortage-claims'[\\s\\S]{0,180}/);
  assert.ok(distributorGet);
  assert.ok(adminGet);
  assert.match(distributorGet[0], /shortageClaimsEnabled\\(\\)/);
  assert.match(adminGet[0], /shortageClaimsEnabled\\(\\)/);
});
