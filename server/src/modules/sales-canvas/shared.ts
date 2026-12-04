import { type Request, type Response, type NextFunction } from 'express';
import { isTenantEnabled } from '../../middleware/tenant-access.js';
export { isTenantEnabled } from '../../middleware/tenant-access.js';
import { createHmac, createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { pool } from '../../db.js';
import { validBankBalanceSequence } from '../../audit-gap-simulation.js';
import { money2, isDateOnly, hasAtMost2Decimals, hasAtMost3Decimals, netChannelAuditMetrics, auditPercentageChange, possibleCannibalizationSignal, detectLappingRiskFlags, channelNetContribution, channelCostAllocationWithinSource, salesQuantityMeetsMoq, expectedPhysicalStockAfterPendingReports, stockOpnameVariance, salesPriceFromStockSnapshots, validUnitCost, validShortageClaimQty, rapidPrintWithinThreshold, validConsignmentReturnLine, consignmentReturnQtyWithinAvailable, safeOperationalMessage, locationAverageUnitCost, cashAccountSourceAllows, validCashLedgerAccount } from '../../validation.js';

export const todayJakarta = ():string => {
 const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const part = (type:string) => parts.find(x=>x.type===type)?.value || '';
 return `${part('year')}-${part('month')}-${part('day')}`;
};
// Basic per-process throttling for sensitive auth endpoints. Production deployments
// should also enforce edge/WAF limits because this map is not shared across instances.
export type RateEntry = { count:number; resetAt:number };
export interface RateLimitStore {
  readonly size:number;
  get(key:string):RateEntry|undefined;
  set(key:string,value:RateEntry):void;
  delete(key:string):boolean;
  entries():IterableIterator<[string,RateEntry]>;
}
export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string,RateEntry>();
  get size():number { return this.buckets.size; }
  get(key:string):RateEntry|undefined { return this.buckets.get(key); }
  set(key:string,value:RateEntry):void { this.buckets.set(key,value); }
  delete(key:string):boolean { return this.buckets.delete(key); }
  entries():IterableIterator<[string,RateEntry]> { return this.buckets.entries(); }
}
export const authRate:RateLimitStore = new InMemoryRateLimitStore();
export const rateLimit = (key:string, max:number, windowMs:number) => {
  const now=Date.now();
  // Bound memory growth from arbitrary client IPs and remove expired buckets.
  if(authRate.size>=2000){for(const [k,v] of authRate.entries())if(v.resetAt<=now)authRate.delete(k);while(authRate.size>=2000){const oldest=authRate.entries().next().value?.[0];if(oldest===undefined)break;authRate.delete(oldest);}}
  const current=authRate.get(key);
  if(!current || current.resetAt<=now){authRate.set(key,{count:1,resetAt:now+windowMs});return false;}
  current.count++;
  return current.count>max;
};
export const rateKey=(req:Request)=>String(req.ip || req.socket.remoteAddress || 'unknown');


export type Identity = { id:number; tenantId:number; role:string; distributorId:number|null; username:string; tenantCode?:string; businessName?:string };
export type AuthedRequest = Request & { identity?: Identity; sessionId?: string; tenantId?: number };
export const tenantIdFromRequest = (req: AuthedRequest): number => { const tenantId=Number(req.tenantId ?? req.identity?.tenantId); if(!Number.isSafeInteger(tenantId)||tenantId<=0) throw new Error('Tenant context tidak valid.'); return tenantId; };
export const secret = process.env.AUTH_TOKEN_SECRET || '';
export const AUTH_COOKIE = 'sparepart_auth';
export const authCookieOptions = `HttpOnly; Path=/; SameSite=Lax; Max-Age=${12*60*60}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
export const setAuthCookie = (res:Response, token:string) => res.setHeader('Set-Cookie', `${AUTH_COOKIE}=${token}; ${authCookieOptions}`);
export const clearAuthCookie = (res:Response) => res.setHeader('Set-Cookie', `${AUTH_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
export const readCookie = (req:Request, name:string) => String(req.headers.cookie || '').split(';').map(v=>v.trim()).find(v=>v.startsWith(`${name}=`))?.slice(name.length+1) || '';
export const refreshProductAverageCost = async (conn:PoolConnection,tenantId:number,productId:number):Promise<void> => {
 const [rows]=await conn.execute<RowDataPacket[]>(`SELECT
  COALESCE(SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity ELSE 0 END),0) qty,
  COALESCE(SUM(CASE WHEN to_location_id IS NOT NULL THEN quantity*unit_cost ELSE 0 END),0)-COALESCE(SUM(CASE WHEN from_location_id IS NOT NULL THEN quantity*unit_cost ELSE 0 END),0) value
  FROM stock_movements WHERE ( product_id=?) AND stock_movements.tenant_id=${tenantId} `,[productId]);
 const qty=Number(rows[0]?.qty||0),value=Number(rows[0]?.value||0);
 await conn.execute(`UPDATE products SET average_cost=? WHERE ( id=?) AND products.tenant_id=${tenantId} `,[qty>0?money2(value/qty):0,productId]);
};
export const dateOnly = (value:unknown):string => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return `${value.getUTCFullYear()}-${String(value.getUTCMonth()+1).padStart(2,'0')}-${String(value.getUTCDate()).padStart(2,'0')}`;
  const match = String(value ?? '').match(/^(\d{4}-\d{2}-\d{2})/);
  if (!match) throw new Error('Tanggal transaksi tidak valid; jurnal tidak dibuat.');
  return match[1];
};
export const hashPassword = (password:string) => {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
};
export const verifyPassword = (password:string, stored:string) => {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(key, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};
export const sign = (identity:Identity, sessionId:string) => {
  // tenantId stays server-side; the signed browser token is not the tenant authority.
  const { id, role, distributorId, username } = identity;
  const payload = Buffer.from(JSON.stringify({ id, role, distributorId, username, sid:sessionId, exp: Date.now() + 12*60*60*1000 })).toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
};
export const authMiddleware = async (req:AuthedRequest,res:Response,next:NextFunction) => {
  if (req.identity && req.tenantId) {
    if (!isTenantEnabled(req.tenantId)) return res.status(403).json({ok:false,message:'Tenant context tidak valid.'});
    try { const [activeTenant]=await pool.execute<RowDataPacket[]>("SELECT id FROM tenants WHERE id=? AND status='ACTIVE' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1",[req.tenantId]); if(!activeTenant.length) return res.status(403).json({ok:false,message:'Tenant tidak aktif atau masa paket telah berakhir.'}); return next(); } catch { return res.status(503).json({ok:false,message:'Validasi tenant gagal.'}); }
  }
  try {
    if (!secret) return res.status(503).json({ok:false,message:'AUTH_TOKEN_SECRET belum diatur di server.'});
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i,'') || readCookie(req, AUTH_COOKIE);
    const [payload,sig] = token.split('.');
    if (!payload || !sig) return res.status(401).json({ok:false,message:'Silakan login kembali.'});
    const expected = createHmac('sha256',secret).update(payload).digest();
    const actual = Buffer.from(sig,'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(actual,expected)) return res.status(401).json({ok:false,message:'Token tidak valid.'});
    const data = JSON.parse(Buffer.from(payload,'base64url').toString());
    const userId=Number(data.id);
    if (!Number.isInteger(userId)||userId<=0||!data.exp||data.exp<Date.now()) return res.status(401).json({ok:false,message:'Sesi berakhir atau tidak valid. Silakan login kembali.'});
    const sessionId=String(data.sid||'');
    if(!/^[a-f0-9]{32}$/.test(sessionId)) return res.status(401).json({ok:false,message:'Sesi tidak valid. Silakan login kembali.'});
    // Tenant identity is authoritative in users; never trust a tenant claim from the browser/token.
    const [users]=await pool.execute<RowDataPacket[]>(`SELECT id,tenant_id,username,role,distributor_id,is_active FROM users WHERE id=? LIMIT 1`,[userId]);
    if(!users.length||Number(users[0].is_active)!==1) return res.status(401).json({ok:false,message:'Akun tidak aktif atau tidak ditemukan. Silakan login kembali.'});
    const user=users[0],tenantId=Number(user.tenant_id);
    if(!Number.isSafeInteger(tenantId)||tenantId<=0) return res.status(401).json({ok:false,message:'Tenant akun tidak valid. Silakan hubungi administrator.'});
    // SAFETY GATE: until every SQL path is tenant-scoped and cross-tenant tests pass,
    // this production codebase deliberately serves tenant 1 only. Never expose
    // tenant 2+ data through legacy queries that do not yet include tenant_id.
    if (!isTenantEnabled(tenantId)) return res.status(403).json({ok:false,message:'Tenant ini belum diaktifkan. Isolasi data lintas tenant masih dalam tahap validasi.'});
    const [tenants]=await pool.execute<RowDataPacket[]>(`SELECT id,tenant_code,business_name FROM tenants WHERE id=? AND status='ACTIVE' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1`,[tenantId]);
    if(!tenants.length) return res.status(403).json({ok:false,message:'Tenant tidak aktif atau masa paket telah berakhir.'});
    const [sessions]=await pool.execute<RowDataPacket[]>(`SELECT session_id FROM auth_sessions WHERE ( session_id=? AND user_id=? AND tenant_id=? AND revoked_at IS NULL AND expires_at>CURRENT_TIMESTAMP ) AND auth_sessions.tenant_id=${tenantId} LIMIT 1`,[sessionId,userId,tenantId]);
    if(!sessions.length) return res.status(401).json({ok:false,message:'Sesi telah berakhir atau dicabut. Silakan login kembali.'});
    if(String(user.role)!==String(data.role)||String(user.username)!==String(data.username)||Number(user.distributor_id||0)!==Number(data.distributorId||0)) return res.status(401).json({ok:false,message:'Data akun berubah. Silakan login kembali.'});
    if(user.role==='DISTRIBUTOR'){
      const [dist]=await pool.execute<RowDataPacket[]>(`SELECT id,is_active FROM distributors WHERE ( id=? ) AND distributors.tenant_id=${tenantId} LIMIT 1`,[user.distributor_id]);
      if(!dist.length||Number(dist[0].is_active)!==1) return res.status(401).json({ok:false,message:'Distributor tidak aktif. Silakan hubungi pemilik.'});
    }
    req.identity = {id:Number(user.id),tenantId,role:String(user.role),distributorId:user.distributor_id == null ? null : Number(user.distributor_id),username:String(user.username),tenantCode:String(tenants[0].tenant_code),businessName:String(tenants[0].business_name)};
    req.tenantId=tenantId;
    req.sessionId=sessionId;
    next();
  } catch { return res.status(503).json({ok:false,message:'Validasi sesi gagal karena layanan autentikasi/database bermasalah.'}); }
};
export const ownerMiddleware = (req:AuthedRequest,res:Response,next:NextFunction) => {
  if (req.identity?.role !== 'OWNER' && req.identity?.role !== 'ADMIN') return res.status(403).json({ok:false,message:'Akses khusus pemilik.'});
  next();
};
export const distributor = (req:AuthedRequest,res:Response,next:NextFunction) => {
  if (req.identity?.role !== 'DISTRIBUTOR' || !req.identity.distributorId) return res.status(403).json({ok:false,message:'Akses khusus distributor.'});
  next();
};
export const code = (prefix:string) => `${prefix}-${new Date().toISOString().replace(/[-:.TZ]/g,'').slice(0,14)}-${randomBytes(3).toString('hex').toUpperCase()}`;
export const assertAccountingPeriodOpen = async (conn:any,tenantId:number,date:string):Promise<void> => {
  const [guard]=await conn.execute("SELECT id FROM accounting_period_guard WHERE id=1 FOR UPDATE");
  if(!(guard as RowDataPacket[]).length)throw new Error('Pengaman periode akuntansi belum tersedia; jalankan migration 010.');
  const [periods]=await conn.execute(`SELECT id,status FROM accounting_periods WHERE period_start<=? AND period_end>=? AND accounting_periods.tenant_id=? FOR UPDATE`,[date,date,tenantId]);
  if((periods as RowDataPacket[]).some(p=>p.status==='CLOSED'))throw new Error('Periode akuntansi tanggal ini sudah ditutup. Posting transaksi tidak diperbolehkan.');
};
export async function accountId(conn:any, tenantId:number, codeValue:string):Promise<number> {
  const [rows] = await conn.execute(`SELECT id FROM accounts WHERE account_code=? AND is_active=1 AND accounts.tenant_id=? LIMIT 1`,[codeValue,tenantId]);
  if (!(rows as RowDataPacket[]).length) throw new Error(`Akun ${codeValue} belum tersedia.`);
  return Number((rows as RowDataPacket[])[0].id);
}
export async function journal(conn:any, tenantId:number, date:string, sourceType:string, sourceId:number, description:string, lines:Array<{account:number;debit:number;credit:number;description:string}>, userId:number) {
  const debit = money2(lines.reduce((s,l)=>s+l.debit,0));
  const credit = money2(lines.reduce((s,l)=>s+l.credit,0));
  if (Math.abs(debit-credit) > 0.01 || debit <= 0) throw new Error('Jurnal tidak seimbang atau bernilai nol.');
  const journalCode = code('JU');
  const [h] = await conn.execute(`INSERT INTO journal_entries (journal_code,journal_date,source_type,source_id,description,status,created_by_user_id, tenant_id) VALUES (?,?,?,?,?,'POSTED',?, ${tenantId})`,[journalCode,date,sourceType,sourceId,description,userId]);
  const journalId = Number((h as ResultSetHeader).insertId);
  for (const line of lines) await conn.execute(`INSERT INTO journal_lines (journal_entry_id,account_id,debit,credit,description, tenant_id) VALUES (?,?,?,?,?, ${tenantId})`,[journalId,line.account,line.debit,line.credit,line.description]);
  await conn.execute(`INSERT INTO audit_logs (user_id,action,entity_type,entity_id,description, tenant_id) VALUES (?,'POST','JOURNAL_ENTRY',?,?, ${tenantId})`,[userId,journalId,`Jurnal ${sourceType} untuk sumber ${sourceId}`]);
  return journalId;
}

// First owner can only be initialized once and requires a server-side setup secret.
