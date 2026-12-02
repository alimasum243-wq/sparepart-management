import test from "node:test";
import assert from "node:assert/strict";
import { refreshProductAverageCost } from "../src/modules/shared.js";

function mockConnection(responses: unknown[][]) {
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const conn = {
    async execute(sql: string, params: unknown[] = []) {
      calls.push({ sql: String(sql), params });
      const rows = responses.shift();
      if (!rows) throw new Error("Unexpected SQL execution.");
      return [rows, []];
    },
  };
  return { conn, calls };
}

test("average-cost refresh rejects invalid tenant and product IDs before querying", async () => {
  const { conn, calls } = mockConnection([]);
  await assert.rejects(() => refreshProductAverageCost(conn as any, 5, 0), /Tenant produk tidak valid/);
  await assert.rejects(() => refreshProductAverageCost(conn as any, 0, 7), /Produk tidak valid/);
  assert.equal(calls.length, 0);
});

test("average-cost refresh refuses a product outside the authenticated tenant", async () => {
  const { conn, calls } = mockConnection([[]]);
  await assert.rejects(() => refreshProductAverageCost(conn as any, 5, 7), /Produk tidak ditemukan pada tenant aktif/);
  assert.match(calls[0].sql, /WHERE id=\? AND tenant_id=\?/);
  assert.deepEqual(calls[0].params, [5, 7]);
  assert.equal(calls.length, 1);
});

test("average-cost refresh refuses non-finite stock aggregates", async () => {
  const { conn, calls } = mockConnection([[{ id: 5 }], [{ qty: "5", value: "NaN" }]]);
  await assert.rejects(() => refreshProductAverageCost(conn as any, 5, 7), /Saldo kuantitas\/nilai stok tidak valid/);
  assert.equal(calls.length, 2);
});

test("average-cost update is scoped to the locked tenant-owned product", async () => {
  const { conn, calls } = mockConnection([[{ id: 5 }], [{ qty: "2", value: "30000" }], []]);
  await refreshProductAverageCost(conn as any, 5, 7);
  assert.match(calls[0].sql, /WHERE id=\? AND tenant_id=\? LIMIT 1 FOR UPDATE/);
  assert.match(calls[1].sql, /WHERE tenant_id=\? AND product_id=\?/);
  assert.match(calls[2].sql, /WHERE id=\? AND tenant_id=\?/);
  assert.deepEqual(calls[2].params, [15000, 5, 7]);
  assert.equal(calls.length, 3);
});


test("warehouse resolver requires exactly one active warehouse for the tenant", async () => {
  const { getWarehouseLocationId } = await import("../src/modules/shared.js");
  const one = mockConnection([[{ id: 12 }]]);
  assert.equal(await getWarehouseLocationId(one.conn as any, 7), 12);
  assert.match(one.calls[0].sql, /WHERE tenant_id=\? AND location_type='WAREHOUSE' AND is_active=1/);
  assert.deepEqual(one.calls[0].params, [7]);

  for (const rows of [[], [{ id: 12 }, { id: 13 }]]) {
    const invalid = mockConnection([rows]);
    await assert.rejects(
      () => getWarehouseLocationId(invalid.conn as any, 7),
      /Harus ada tepat satu gudang aktif/,
    );
  }
});

test("stock balance query is constrained to the tenant and requested location", async () => {
  const { stockBalanceAtLocation } = await import("../src/modules/shared.js");
  const { conn, calls } = mockConnection([[{ qty: "4", value: "52000" }]]);
  assert.deepEqual(await stockBalanceAtLocation(conn as any, 9, 3, 7), { qty: 4, value: 52000 });
  assert.match(calls[0].sql, /FROM stock_movements WHERE tenant_id=\? AND product_id=\?/);
  assert.deepEqual(calls[0].params, [3, 3, 3, 3, 7, 9, 3, 3]);
});
