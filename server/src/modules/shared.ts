import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { money2 } from "../validation.js";

export const todayJakarta = ():string => {
  const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const part = (type:string) => parts.find(x=>x.type===type)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};

export const getWarehouseLocationId = async (conn:PoolConnection,tenantId:number):Promise<number> => {
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT id FROM stock_locations WHERE tenant_id=? AND location_type='WAREHOUSE' AND is_active=1 ORDER BY id FOR UPDATE`,[tenantId]);
  if(rows.length!==1) throw new Error('Harus ada tepat satu gudang aktif; dukungan multi-gudang belum tersedia.');
  return Number(rows[0].id);
};
export const stockBalanceAtLocation = async (conn:PoolConnection,productId:number,locationId:number,tenantId:number):Promise<{qty:number;value:number}> => {
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT
    COALESCE(SUM(CASE WHEN to_location_id=? THEN quantity ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id=? THEN quantity ELSE 0 END),0) qty,
    COALESCE(SUM(CASE WHEN to_location_id=? THEN quantity*unit_cost ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id=? THEN quantity*unit_cost ELSE 0 END),0) value
    FROM stock_movements WHERE tenant_id=? AND product_id=? AND (to_location_id=? OR from_location_id=?)`,
    [locationId,locationId,locationId,locationId,tenantId,productId,locationId,locationId]);
  return {qty:Number(rows[0]?.qty||0),value:Number(rows[0]?.value||0)};
};
export const refreshProductAverageCost = async (conn:PoolConnection,productId:number,tenantId:number):Promise<void> => {
  if (!Number.isSafeInteger(tenantId) || tenantId <= 0) {
    throw new Error('Tenant produk tidak valid untuk perhitungan HPP rata-rata.');
  }
  if (!Number.isSafeInteger(productId) || productId <= 0) {
    throw new Error('Produk tidak valid untuk perhitungan HPP rata-rata.');
  }

  const [products] = await conn.execute<RowDataPacket[]>(
    `SELECT id FROM products WHERE id=? AND tenant_id=? LIMIT 1 FOR UPDATE`,
    [productId,tenantId],
  );
  if (!products.length) {
    throw new Error('Produk tidak ditemukan pada tenant aktif; perhitungan HPP dibatalkan.');
  }

  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT
    COALESCE(SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity ELSE 0 END),0) qty,
    COALESCE(SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity*unit_cost ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity*unit_cost ELSE 0 END),0) value
    FROM stock_movements WHERE tenant_id=? AND product_id=?`,[tenantId,productId]);
  const qty=Number(rows[0]?.qty||0),value=Number(rows[0]?.value||0);
  if (!Number.isFinite(qty) || !Number.isFinite(value)) {
    throw new Error('Saldo kuantitas/nilai stok tidak valid; perhitungan HPP dibatalkan.');
  }
  await conn.execute(`UPDATE products SET average_cost=? WHERE id=? AND tenant_id=?`,[qty>0?money2(value/qty):0,productId,tenantId]);
};
export const assertAccountingPeriodOpen = async (conn:PoolConnection,date:string,tenantId:number):Promise<void> => {
  const [guard]=await conn.execute<RowDataPacket[]>("SELECT g.id FROM accounting_period_guard g WHERE g.id=1 AND EXISTS (SELECT 1 FROM accounting_periods p WHERE p.tenant_id=? LIMIT 1) FOR UPDATE",[tenantId]);
  if(!guard.length)throw new Error('Pengaman periode akuntansi belum tersedia; jalankan migration 010.');
  const [periods]=await conn.execute<RowDataPacket[]>("SELECT id,status FROM accounting_periods WHERE tenant_id=? AND period_start<=? AND period_end>=? FOR UPDATE",[tenantId,date,date]);
  if(periods.some(p=>p.status==='CLOSED'))throw new Error('Periode akuntansi tanggal ini sudah ditutup. Posting transaksi tidak diperbolehkan.');
};
export const purchaseReturnMigrationStatus = (row:any):{ready:boolean;missing:string[]} => {
  const missing:string[]=[];
  if(Number(row?.purchase_return_columns||0)!==2)missing.push('kolom payable_offset_amount dan supplier_credit_amount pada purchase_returns');
  if(Number(row?.required_tables||0)!==3)missing.push('tabel supplier_credit_notes dan supplier_credit_settlements');
  if(Number(row?.supplier_credit_account||0)!==1)missing.push('akun 1210 Piutang Retur Pemasok bertipe ASSET');
  return {ready:missing.length===0,missing};
};
export const assertCashBalance = async (conn:PoolConnection, ledgerAccountId:number, amount:number, label:string,tenantId:number):Promise<void> => {
  const [ledger]=await conn.execute<RowDataPacket[]>(`SELECT id,account_type FROM accounts WHERE id=? AND tenant_id=? AND is_active=1 FOR UPDATE`,[ledgerAccountId,tenantId]);
  if(!ledger.length)throw new Error(`Akun ledger kas/bank untuk ${label} tidak tersedia.`);
  if(String(ledger[0].account_type).toUpperCase()!=='ASSET')throw new Error(`Akun ledger kas/bank untuk ${label} harus bertipe ASSET.`);
  const [rows]=await conn.execute<RowDataPacket[]>(`SELECT COALESCE(SUM(jl.debit-jl.credit),0) balance FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id AND je.tenant_id=jl.tenant_id AND je.status='POSTED' WHERE jl.tenant_id=? AND je.tenant_id=? AND jl.account_id=?`,[tenantId,tenantId,ledgerAccountId]);
  const balance=Number(rows[0]?.balance||0);
  if(!Number.isFinite(balance)||balance+0.009<amount) throw new Error(`Saldo ${label} tidak mencukupi. Saldo tersedia Rp${Math.max(0,balance).toLocaleString('id-ID')}.`);
};
