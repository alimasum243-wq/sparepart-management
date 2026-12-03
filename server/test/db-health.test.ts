import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { resolve } from "node:path";
import type { Pool } from "mysql2/promise";
import { authSchemaRequirements, createDbHealthRouter } from "../src/modules/system/db-health.js";

type ColumnRow = { tableName: string; columnName: string };

const schemaSql = readFileSync(resolve(process.cwd(), "../database/schema_current.sql"), "utf8");
const migration030 = readFileSync(resolve(process.cwd(), "migrations/030_multi_tenant_foundation.sql"), "utf8");

function schemaRows(): ColumnRow[] {
  return Object.entries(authSchemaRequirements).flatMap(([table, columns]) =>
    columns.map((column) => ({ tableName: table, columnName: column }))
  );
}

async function requestHealth(
  query: Pool["query"],
  databaseName = "sparepart_db"
): Promise<{ status: number; body: Record<string, unknown>; server: Server }> {
  const app = createDbHealthRouter({ query } as unknown as Pick<Pool, "query">, databaseName);
  const server = createServer(app);
  await new Promise<void>((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const response = await fetch(`http://127.0.0.1:${address.port}/api/health/db`);
  return {
    status: response.status,
    body: await response.json() as Record<string, unknown>,
    server
  };
}

async function closeServer(server: Server): Promise<void> {
  server.closeAllConnections();
  await new Promise<void>((resolveClose, reject) =>
    server.close((error) => error ? reject(error) : resolveClose())
  );
}

test("DB health endpoint reports compatible schema", async () => {
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  const result = await requestHealth(async (sql: string, values?: unknown[]) => {
    calls.push({ sql, values });
    return sql.startsWith("SELECT 1") ? [[], []] : [schemaRows(), []];
  });

  try {
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { ok: true, database: "connected", schema: "compatible" });
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[1]?.values, ["sparepart_db", "tenants", "users", "auth_sessions", "audit_logs"]);
  } finally {
    await closeServer(result.server);
  }
});

test("DB health endpoint reports incompatible schema when a required column is missing", async () => {
  const rows = schemaRows().filter((row) => !(row.tableName === "users" && row.columnName === "password_hash"));
  const result = await requestHealth(async (sql: string) => sql.startsWith("SELECT 1") ? [[], []] : [rows, []]);

  try {
    assert.equal(result.status, 503);
    assert.equal(result.body.ok, false);
    assert.equal(result.body.database, "connected");
    assert.equal(result.body.schema, "incompatible");
  } finally {
    await closeServer(result.server);
  }
});

test("DB health endpoint reports unavailable without leaking database errors", async () => {
  const result = await requestHealth(async () => {
    throw new Error("secret-host.internal access denied");
  });

  try {
    assert.equal(result.status, 503);
    assert.equal(result.body.database, "unavailable");
    assert.equal(String(result.body.message).includes("secret-host.internal"), false);
  } finally {
    await closeServer(result.server);
  }
});

test("DB health endpoint uses the configured database name", async () => {
  let metadataValues: unknown[] | undefined;
  const result = await requestHealth(async (sql: string, values?: unknown[]) => {
    if (!sql.startsWith("SELECT 1")) metadataValues = values;
    return sql.startsWith("SELECT 1") ? [[], []] : [schemaRows(), []];
  }, "custom_sparepart_db");

  try {
    assert.equal(result.status, 200);
    assert.equal(metadataValues?.[0], "custom_sparepart_db");
  } finally {
    await closeServer(result.server);
  }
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

test("migration 030 provisions tenant identity columns and tenant registry required by health check", () => {
  assert.ok(migration030.includes("CREATE TABLE IF NOT EXISTS tenants"));
  assert.ok(migration030.includes("status VARCHAR(20)"));
  assert.ok(migration030.includes("expires_at DATETIME"));

  for (const table of ["users", "auth_sessions", "audit_logs"]) {
    assert.ok(
      migration030.includes(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS tenant_id BIGINT NOT NULL DEFAULT 1`),
      `Migration 030 must add tenant_id to ${table}`
    );
  }
});
