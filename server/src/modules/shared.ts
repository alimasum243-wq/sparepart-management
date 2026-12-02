import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { pool } from "../db.js";
import { money2 } from "../validation.js";

export const todayJakarta = ():string => {
  const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const part = (type:string) => parts.find(x=>x.type===type)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};

export const getWarehouseLocationId = async (conn:PoolConnection):Promise<number> => {
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT id FROM stock_locations WHERE location_type='WAREHOUSE' AND is_active=1 ORDER BY id FOR UPDATE`);
  if(rows.length!==1) throw new Error('Harus ada tepat satu gudang aktif; dukungan multi-gudang belum tersedia.');
  return Number(rows[0].id);
};
export const stockBalanceAtLocation = async (conn:PoolConnection,productId:number,locationId:number):Promise<{qty:number;value:number}> => {
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT
    COALESCE(SUM(CASE WHEN to_location_id=? THEN quantity ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id=? THEN quantity ELSE 0 END),0) qty,
    COALESCE(SUM(CASE WHEN to_location_id=? THEN quantity*unit_cost ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id=? THEN quantity*unit_cost ELSE 0 END),0) value
    FROM stock_movements WHERE product_id=? AND (to_location_id=? OR from_location_id=?)`,
    [locationId,locationId,locationId,locationId,productId,locationId,locationId]);
  return {qty:Number(rows[0]?.qty||0),value:Number(rows[0]?.value||0)};
};
const assertValidTenantId = (tenantId:number):number => {
  if (!Number.isSafeInteger(tenantId) || tenantId <= 0) {
    throw new Error("Konteks tenant tidak valid.");
  }
  return tenantId;
};

export const refreshProductAverageCost = async (
  conn:PoolConnection,
  tenantId:number,
  productId:number
):Promise<void> => {
  const tid = assertValidTenantId(tenantId);
  if (!Number.isSafeInteger(productId) || productId <= 0) {
    throw new Error("Produk tidak valid.");
  }
  const [products] = await conn.execute<RowDataPacket[]>(
    `SELECT id FROM products WHERE tenant_id = ? AND id = ? FOR UPDATE`,
    [tid, productId]
  );
  if (!products.length) {
    throw new Error("Produk tidak ditemukan pada tenant aktif.");
  }
  const [rows] = await conn.execute<RowDataPacket[]>(
    `SELECT
      COALESCE(SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity ELSE 0 END),0)
      - COALESCE(SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity ELSE 0 END),0) AS qty,
      COALESCE(SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity * unit_cost ELSE 0 END),0)
      - COALESCE(SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity * unit_cost ELSE 0 END),0) AS value
    FROM stock_movements
    WHERE tenant_id = ? AND product_id = ?`,
    [tid, productId]
  );
  const qty = Number(rows[0]?.qty || 0);
  const value = Number(rows[0]?.value || 0);
  await conn.execute(
    `UPDATE products SET average_cost = ? WHERE tenant_id = ? AND id = ?`,
    [qty > 0 ? money2(value / qty) : 0, tid, productId]
  );
};
export const assertAccountingPeriodOpen = async (conn:PoolConnection,date:string):Promise<void> => {
  const [guard]=await conn.execute<RowDataPacket[]>("SELECT id FROM accounting_period_guard WHERE id=1 FOR UPDATE");
  if(!guard.length)throw new Error('Pengaman periode akuntansi belum tersedia; jalankan migration 010.');
  const [periods]=await conn.execute<RowDataPacket[]>("SELECT id,status FROM accounting_periods WHERE period_start<=? AND period_end>=? FOR UPDATE",[date,date]);
  if(periods.some(p=>p.status==='CLOSED'))throw new Error('Periode akuntansi tanggal ini sudah ditutup. Posting transaksi tidak diperbolehkan.');
};
export const purchaseReturnMigrationStatus = (row:any):{ready:boolean;missing:string[]} => {
  const missing:string[]=[];
  if(Number(row?.purchase_return_columns||0)!==2)missing.push('kolom payable_offset_amount dan supplier_credit_amount pada purchase_returns');
  if(Number(row?.required_tables||0)!==3)missing.push('tabel supplier_credit_notes dan supplier_credit_settlements');
  if(Number(row?.supplier_credit_account||0)!==1)missing.push('akun 1210 Piutang Retur Pemasok bertipe ASSET');
  return {ready:missing.length===0,missing};
};
export const assertCashBalance = async (conn:PoolConnection, ledgerAccountId:number, amount:number, label:string):Promise<void> => {
  const [ledger]=await conn.execute<RowDataPacket[]>(`SELECT id,account_type FROM accounts WHERE id=? AND is_active=1 FOR UPDATE`,[ledgerAccountId]);
  if(!ledger.length)throw new Error(`Akun ledger kas/bank untuk ${label} tidak tersedia.`);
  if(String(ledger[0].account_type).toUpperCase()!=='ASSET')throw new Error(`Akun ledger kas/bank untuk ${label} harus bertipe ASSET.`);
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT COALESCE(SUM(jl.debit-jl.credit),0) balance FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id AND je.status='POSTED' WHERE jl.account_id=?`,[ledgerAccountId]);
  const balance=Number(rows[0]?.balance||0);
  if(!Number.isFinite(balance)||balance+0.009<amount) throw new Error(`Saldo ${label} tidak mencukupi. Saldo tersedia Rp${Math.max(0,balance).toLocaleString('id-ID')}.`);
};
