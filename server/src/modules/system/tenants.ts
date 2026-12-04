import { randomBytes, scryptSync } from "node:crypto";
import type { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from "mysql2/promise";
import { z } from "zod";

export const tenantProvisionSchema = z.object({
  tenantCode: z.string().trim().min(3).max(30).regex(/^[A-Z0-9-]+$/),
  businessName: z.string().trim().min(3).max(150),
  planTier: z.enum(["FREE", "BASIC", "DISTRIBUTOR", "PRO"]).default("FREE"),
  ownerUsername: z.string().trim().min(3).max(100).regex(/^[a-zA-Z0-9._-]+$/).optional(),
  ownerFullName: z.string().trim().min(3).max(150),
  ownerPassword: z.string().min(12).max(128).optional(),
  ownerEmail: z.string().email().max(190).optional(),
  ownerPhone: z.string().max(50).optional(),
  businessPhone: z.string().max(30).optional(),
  businessAddress: z.string().max(2000).optional()
});
export type TenantProvisionInput = z.infer<typeof tenantProvisionSchema>;
export type OAuthIdentityLink = { provider: "google" | "facebook"; providerUserId: string; email: string };

export const requiredCoaSeed = [
  ["1100","Kas","ASSET"],["1110","Bank","ASSET"],["1200","Piutang Distributor","ASSET"],
  ["1210","Piutang Retur Pemasok","ASSET"],["1300","Persediaan","ASSET"],["2100","Utang Usaha","LIABILITY"],
  ["2200","Uang Muka / Penerimaan Distributor Belum Dialokasikan","LIABILITY"],["3100","Modal Pemilik","EQUITY"],
  ["3200","Prive","EQUITY"],["3900","Ekuitas Saldo Awal","EQUITY"],["4100","Penjualan","REVENUE"],
  ["4200","Retur Penjualan","REVENUE"],["4900","Keuntungan Penyesuaian Persediaan","REVENUE"],
  ["5100","Harga Pokok Penjualan","EXPENSE"],["6100","Beban Operasional","EXPENSE"],
  ["6500","Kerugian Persediaan / Barang Hilang","EXPENSE"]
] as const;

const hashPassword = (password: string) => {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
};

async function nextId(conn: PoolConnection, table: string): Promise<number> {
  const [rows] = await conn.query<RowDataPacket[]>(`SELECT COALESCE(MAX(id),0)+1 AS nextId FROM ${table} FOR UPDATE`);
  return Number(rows[0].nextId);
}

async function uniqueOwnerUsername(
  conn: PoolConnection, tenantId: number, requested: string | undefined, fullName: string, email?: string
): Promise<string> {
  const baseSource = requested || (email ? email.split("@")[0] : fullName);
  const base = baseSource.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9._-]+/g, ".").replace(/^[._-]+|[._-]+$/g, "").slice(0, 72) || "pemilik";
  if (requested) {
    const [rows] = await conn.execute<RowDataPacket[]>(
      "SELECT id FROM users WHERE tenant_id=? AND username=? LIMIT 1", [tenantId, requested]
    );
    if (rows.length) throw new Error("Username pemilik sudah digunakan pada usaha ini.");
    return requested;
  }
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = base + "-" + randomBytes(4).toString("hex");
    const [rows] = await conn.execute<RowDataPacket[]>(
      "SELECT id FROM users WHERE tenant_id=? AND username=? LIMIT 1", [tenantId, candidate]
    );
    if (!rows.length) return candidate;
  }
  throw new Error("Username pemilik tidak dapat dibuat secara unik.");
}

export async function provisionTenant(
  db: Pool, rawInput: TenantProvisionInput, oauthIdentity?: OAuthIdentityLink
) {
  const input = tenantProvisionSchema.parse(rawInput);
  const conn = await db.getConnection();
  let locked = false;
  try {
    const [lock] = await conn.query<RowDataPacket[]>("SELECT GET_LOCK('sparepart_tenant_provision',15) AS acquired");
    locked = Number(lock[0]?.acquired) === 1;
    if (!locked) throw new Error("Provisioning sedang sibuk; coba kembali.");
    await conn.beginTransaction();

    const [existing] = await conn.execute<RowDataPacket[]>(
      "SELECT id FROM tenants WHERE tenant_code=? LIMIT 1", [input.tenantCode]
    );
    if (existing.length) throw new Error("tenant_code sudah digunakan.");

    const [tenantRes] = await conn.execute<ResultSetHeader>(
      "INSERT INTO tenants (tenant_code,business_name,plan_tier,status) VALUES (?,?,?,'ACTIVE')",
      [input.tenantCode, input.businessName, input.planTier]
    );
    const tenantId = Number(tenantRes.insertId);
    await conn.execute(
      "INSERT INTO tenant_settings (tenant_id,business_phone,business_address) VALUES (?,?,?)",
      [tenantId, input.businessPhone ?? null, input.businessAddress ?? null]
    );
    await conn.execute(
      "INSERT INTO audit_rule_settings (tenant_id,id,retail_drop_threshold_percent,sales_rise_threshold_percent,rapid_sales_note_minutes) VALUES (?,1,20.00,20.00,10)",
      [tenantId]
    );

    let accountId = await nextId(conn, "accounts");
    for (const [code, name, type] of requiredCoaSeed) {
      await conn.execute(
        "INSERT INTO accounts (tenant_id,id,account_code,account_name,account_type,is_active) VALUES (?,?,?,?,?,1)",
        [tenantId, accountId++, code, name, type]
      );
    }
    const [cashLedger] = await conn.execute<RowDataPacket[]>(
      "SELECT id FROM accounts WHERE tenant_id=? AND account_code='1100' LIMIT 1", [tenantId]
    );
    const cashId = await nextId(conn, "cash_accounts");
    await conn.execute(
      "INSERT INTO cash_accounts (tenant_id,id,account_code,account_name,account_type,is_active,ledger_account_id,source_type) VALUES (?,?,'CASH-001','Kas Utama','CASH',1,?,'GENERAL')",
      [tenantId, cashId, cashLedger[0].id]
    );
    const locationId = await nextId(conn, "stock_locations");
    await conn.execute(
      "INSERT INTO stock_locations (tenant_id,id,location_code,location_name,location_type,is_active) VALUES (?,?,'WAREHOUSE','Gudang Utama','WAREHOUSE',1)",
      [tenantId, locationId]
    );

    const userId = await nextId(conn, "users");
    const ownerUsername = await uniqueOwnerUsername(conn, tenantId, input.ownerUsername, input.ownerFullName, input.ownerEmail);
    const ownerPassword = input.ownerPassword || randomBytes(32).toString("base64url");
    await conn.execute(
      "INSERT INTO users (tenant_id,id,username,full_name,role,password_hash,is_active,email,phone) VALUES (?,?,?,?,'OWNER',?,1,?,?)",
      [tenantId, userId, ownerUsername, input.ownerFullName, hashPassword(ownerPassword), input.ownerEmail ?? null, input.ownerPhone ?? null]
    );

    if (oauthIdentity) {
      if (!/^[a-zA-Z0-9_-]{1,191}$/.test(oauthIdentity.providerUserId)) throw new Error("ID akun OAuth tidak valid.");
      await conn.execute(
        "INSERT INTO user_oauth_identities (tenant_id,user_id,provider,provider_user_id,email) VALUES (?,?,?,?,?)",
        [tenantId, userId, oauthIdentity.provider, oauthIdentity.providerUserId, oauthIdentity.email]
      );
    }

    const auditId = await nextId(conn, "audit_logs");
    await conn.execute(
      "INSERT INTO audit_logs (tenant_id,id,user_id,action,entity_type,entity_id,description) VALUES (?, ?, ?, 'CREATE','TENANT',?,?)",
      [tenantId, auditId, userId, tenantId, "Tenant provisioned with base COA, warehouse, cash and first OWNER."]
    );
    await conn.commit();
    return {
      tenantId, tenantCode: input.tenantCode, status: "ACTIVE" as const,
      ownerUserId: userId, ownerUsername, seededAccounts: requiredCoaSeed.length
    };
  } catch (error) {
    await conn.rollback().catch(() => undefined);
    throw error;
  } finally {
    if (locked) await conn.query("SELECT RELEASE_LOCK('sparepart_tenant_provision')").catch(() => undefined);
    conn.release();
  }
}
