import { Router, type Request, type Response } from "express";
import type { Pool } from "mysql2/promise";

// Readiness requires auth schema plus tenant foundation tables and tenant identity columns.
export const authSchemaRequirements: Record<string, string[]> = {
  users: [
    "id", "tenant_id", "username", "email", "phone", "full_name",
    "role", "distributor_id", "password_hash", "is_active"
  ],
  auth_sessions: ["tenant_id", "session_id", "user_id", "expires_at", "revoked_at"],
  audit_logs: ["tenant_id", "user_id", "action", "entity_type", "entity_id", "description"],
  tenants: ["id", "tenant_code", "business_name", "plan_tier", "status", "expires_at"],
  tenant_settings: ["tenant_id", "business_phone", "business_address"]
};

export type DbProbeFailureReason =
  | "NETWORK_UNREACHABLE"
  | "HOST_NOT_FOUND"
  | "ACCESS_DENIED"
  | "UNKNOWN_DATABASE"
  | "TLS_HANDSHAKE_FAILED"
  | "CONNECTION_FAILED";

const reasonByCode: Record<string, DbProbeFailureReason> = {
  ETIMEDOUT: "NETWORK_UNREACHABLE",
  ECONNREFUSED: "NETWORK_UNREACHABLE",
  ENETUNREACH: "NETWORK_UNREACHABLE",
  EHOSTUNREACH: "NETWORK_UNREACHABLE",
  ENOTFOUND: "HOST_NOT_FOUND",
  ER_ACCESS_DENIED_ERROR: "ACCESS_DENIED",
  ER_BAD_DB_ERROR: "UNKNOWN_DATABASE"
};

export function classifyDbProbeFailure(error: unknown): DbProbeFailureReason {
  const code = error && typeof error === "object" && "code" in error
    ? String((error as { code?: unknown }).code ?? "").toUpperCase()
    : "";
  if (reasonByCode[code]) return reasonByCode[code];
  if (/(?:SSL|TLS|CERT|HANDSHAKE)/i.test(code)) return "TLS_HANDSHAKE_FAILED";

  const message = error instanceof Error
    ? error.message
    : error && typeof error === "object" && "message" in error
      ? String((error as { message?: unknown }).message ?? "")
      : String(error ?? "");
  if (/\b(?:SSL|TLS|CERTIFICATE|CERT|HANDSHAKE)\b|ERR_SSL|ERR_TLS/i.test(message)) {
    return "TLS_HANDSHAKE_FAILED";
  }
  return "CONNECTION_FAILED";
}

export function createDbHealthHandler(db: Pick<Pool, "query">, databaseName: string) {
  return async (_req: Request, res: Response) => {
    try {
      await db.query("SELECT 1 AS connected");
      const [rows] = await db.query(
        `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?, ?, ?, ?)`,
        [databaseName, ...Object.keys(authSchemaRequirements)]
      );

      const availableColumns = new Set(
        (rows as Array<{ tableName: string; columnName: string }>).map(
          (row) => `${row.tableName}.${row.columnName}`
        )
      );
      const schemaCompatible = Object.entries(authSchemaRequirements).every(
        ([table, columns]) => columns.every((column) => availableColumns.has(`${table}.${column}`))
      );

      if (!schemaCompatible) {
        return res.status(503).json({
          ok: false,
          database: "connected",
          schema: "incompatible",
          message: "Database terhubung, tetapi struktur tabel autentikasi belum lengkap."
        });
      }

      return res.json({ ok: true, database: "connected", schema: "compatible" });
    } catch (error) {
      const diagnostic = error instanceof Error ? error.message : String(error);
      const reason = classifyDbProbeFailure(error);
      console.error("[health/db] Database probe failed:", diagnostic);
      return res.status(503).json({
        ok: false,
        database: "unavailable",
        reason,
        message: "Koneksi database gagal. Periksa konfigurasi server."
      });
    }
  };
}

export function createDbHealthRouter(db: Pick<Pool, "query">, databaseName: string) {
  const router = Router();
  router.get("/api/health/db", createDbHealthHandler(db, databaseName));
  return router;
}
