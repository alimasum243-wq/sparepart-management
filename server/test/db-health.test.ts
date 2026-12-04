import test from "node:test";
import express from "express";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Request, Response } from "express";
import type { Pool } from "mysql2/promise";
import { authSchemaRequirements, classifyDbProbeFailure, createDbHealthHandler, createDbHealthRouter } from "../src/modules/system/db-health.js";

type ColumnRow = { tableName: string; columnName: string };

const schemaSql = readFileSync(resolve(process.cwd(), "../database/schema_current.sql"), "utf8");
const migration030 = readFileSync(resolve(process.cwd(), "migrations/030_multi_tenant_foundation.sql"), "utf8");

function schemaRows(): ColumnRow[] {
  return Object.entries(authSchemaRequirements).flatMap(([table, columns]) =>
    columns.map((column) => ({ tableName: table, columnName: column }))
  );
}

async function invokeHealth(
  query: (...args: any[]) => Promise<any>,
  databaseName = "sparepart_db"
): Promise<{ status: number; body: Record<string, unknown> }> {
  let status = 200;
  let body: Record<string, unknown> = {};
  const response = {
    status(code: number) {
      status = code;
      return this;
    },
    json(payload: Record<string, unknown>) {
      body = payload;
      return this;
    }
  };
  const handler = createDbHealthHandler({ query } as unknown as Pick<Pool, "query">, databaseName);
  await handler({} as Request, response as unknown as Response);
  return { status, body };
}

test("GET /api/health/db is registered and reports compatible schema", async () => {
  const router = createDbHealthRouter({ query: async () => [[], []] } as unknown as Pick<Pool, "query">, "sparepart_db");
  const route = (router as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }> }).stack
    .find((layer) => layer.route?.path === "/api/health/db");
  assert.equal(route?.route?.methods.get, true);

  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  const result = await invokeHealth(async (sql: string, values?: unknown[]) => {
    calls.push({ sql, values });
    return sql.startsWith("SELECT 1") ? [[], []] : [schemaRows(), []];
  });

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { ok: true, database: "connected", schema: "compatible" });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1]?.values, ["sparepart_db", "users", "auth_sessions", "audit_logs", "tenants", "tenant_settings"]);
});

test("GET /api/health/db reports incompatible schema when a required column is missing", async () => {
  const rows = schemaRows().filter((row) => !(row.tableName === "users" && row.columnName === "password_hash"));
  const result = await invokeHealth(async (sql: string) => sql.startsWith("SELECT 1") ? [[], []] : [rows, []]);

  assert.equal(result.status, 503);
  assert.equal(result.body.ok, false);
  assert.equal(result.body.database, "connected");
  assert.equal(result.body.schema, "incompatible");
});

test("GET /api/health/db reports unavailable without leaking database errors", async () => {
  const result = await invokeHealth(async () => {
    throw new Error("secret-host.internal access denied");
  });

  assert.equal(result.status, 503);
  assert.equal(result.body.database, "unavailable");
  assert.equal(result.body.reason, "CONNECTION_FAILED");
  assert.equal(JSON.stringify(result.body).includes("secret-host.internal"), false);
});


test("database probe failures receive safe classifications without leaking credentials", async () => {
  const cases: Array<[string, string]> = [
    ["ETIMEDOUT", "NETWORK_UNREACHABLE"],
    ["ECONNREFUSED", "NETWORK_UNREACHABLE"],
    ["ENETUNREACH", "NETWORK_UNREACHABLE"],
    ["ENOTFOUND", "HOST_NOT_FOUND"],
    ["ER_ACCESS_DENIED_ERROR", "ACCESS_DENIED"],
    ["ER_BAD_DB_ERROR", "UNKNOWN_DATABASE"],
    ["CERT_HAS_EXPIRED", "TLS_HANDSHAKE_FAILED"],
    ["ER_UNKNOWN", "CONNECTION_FAILED"]
  ];
  const originalConsoleError = console.error;
  console.error = () => undefined;
  try {
    for (const [code, reason] of cases) {
      const raw = "host=db-secret.example username=admin password=top-secret " + code;
      const error = Object.assign(new Error(raw), { code });
      const result = await invokeHealth(async () => { throw error; });
      assert.equal(result.status, 503);
      assert.deepEqual(result.body, {
        ok: false,
        database: "unavailable",
        reason,
        message: "Koneksi database gagal. Periksa konfigurasi server."
      });
      const payload = JSON.stringify(result.body);
      assert.equal(payload.includes("db-secret.example"), false);
      assert.equal(payload.includes("admin"), false);
      assert.equal(payload.includes("top-secret"), false);
      assert.equal(payload.includes(raw), false);
    }
  } finally {
    console.error = originalConsoleError;
  }
});

test("TLS-related probe messages are safely classified", () => {
  assert.equal(classifyDbProbeFailure(new Error("certificate verify failed")), "TLS_HANDSHAKE_FAILED");
  assert.equal(classifyDbProbeFailure(new Error("TLS handshake failure")), "TLS_HANDSHAKE_FAILED");
});

test("GET /api/health/db uses the configured database name", async () => {
  let metadataValues: unknown[] | undefined;
  const result = await invokeHealth(async (sql: string, values?: unknown[]) => {
    if (!sql.startsWith("SELECT 1")) metadataValues = values;
    return sql.startsWith("SELECT 1") ? [[], []] : [schemaRows(), []];
  }, "custom_sparepart_db");

  assert.equal(result.status, 200);
  assert.equal(metadataValues?.[0], "custom_sparepart_db");
});

test("health-check column requirements exist in the current schema snapshot", () => {
  for (const [table, columns] of Object.entries(authSchemaRequirements)) {
    const tableStart = schemaSql.indexOf(`CREATE TABLE \`${table}\``);
    assert.notEqual(tableStart, -1, `Missing CREATE TABLE definition for ${table} in database/schema_current.sql`);
    const tableEnd = schemaSql.indexOf(") ENGINE", tableStart);
    assert.notEqual(tableEnd, -1, `Malformed CREATE TABLE definition for ${table}`);
    const tableDefinition = schemaSql.slice(tableStart, tableEnd);
    const declaredColumns = new Set(
      tableDefinition.split("\n")
        .map((line) => line.trim())
        .filter((line) => line.startsWith("`"))
        .map((line) => line.slice(1, line.indexOf("`", 1)))
    );

    for (const column of columns) {
      assert.ok(declaredColumns.has(column), `Missing required column ${table}.${column} in database/schema_current.sql`);
    }
  }
});

test("health readiness requires tenant foundation and tenant identity columns", () => {
  assert.equal(Object.hasOwn(authSchemaRequirements, "tenants"), true);
  assert.equal(Object.hasOwn(authSchemaRequirements, "tenant_settings"), true);
  for (const table of ["users", "auth_sessions", "audit_logs"]) assert.equal(authSchemaRequirements[table]?.includes("tenant_id"), true);
  assert.ok(migration030.includes("CREATE TABLE IF NOT EXISTS tenants"));
});


test("GET /api/health/db responds through a real Express HTTP server", async () => {
  let mode: "compatible" | "missing" = "compatible";
  const db = {
    query: async (sql: string) => {
      if (sql.startsWith("SELECT 1")) return [[], []];
      const rows = schemaRows();
      return [mode === "compatible"
        ? rows
        : rows.filter((row) => !(row.tableName === "users" && row.columnName === "password_hash")), []];
    }
  };

  const app = express();
  app.use(createDbHealthRouter(db as unknown as Pick<Pool, "query">, "sparepart_db"));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const address = server.address();
  assert.ok(address && typeof address !== "string");

  try {
    const baseUrl = `http://127.0.0.1:${address.port}/api/health/db`;
    const compatibleResponse = await fetch(baseUrl);
    assert.equal(compatibleResponse.status, 200);
    assert.deepEqual(await compatibleResponse.json(), {
      ok: true,
      database: "connected",
      schema: "compatible"
    });

    mode = "missing";
    const incompatibleResponse = await fetch(baseUrl);
    assert.equal(incompatibleResponse.status, 503);
    assert.deepEqual(await incompatibleResponse.json(), {
      ok: false,
      database: "connected",
      schema: "incompatible",
      message: "Database terhubung, tetapi struktur tabel autentikasi belum lengkap."
    });
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
